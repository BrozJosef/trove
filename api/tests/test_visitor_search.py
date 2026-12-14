"""A signed-out visitor's Librarian search (Josef, 2026-12-14): three finished searches a day per browser, guards
per address and across the site, and the word match free throughout."""

from datetime import UTC, datetime, timedelta

import pytest

from tests.fakes import text_message
from tests.test_discovery import sign_in
from tests.test_librarian_search import answer, events
from trove.books.samples import sample_documents
from trove.core.config import get_settings
from trove.discovery import search, visitors


@pytest.fixture(autouse=True)
def fresh_shelf():
    search.forget_shelf()
    yield
    search.forget_shelf()


@pytest.fixture
async def shelf(database) -> list[dict]:
    books = sample_documents(datetime.now(UTC))
    await database.books.insert_many(books)
    return books


NEEDS = [
    "my parents want me to be a doctor",
    "leaving medicine for software",
    "telling family I quit pre-med",
    "a doctor's career I don't want",
    "changing my major away from biology",
]


def answers(fake_claude, shelf, n):
    for _ in range(n):
        fake_claude.responses.append(
            text_message(
                answer(
                    shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school"
                )
            )
        )


async def ask(client, need, **extra):
    return await client.post("/discovery/librarian", json={"need": need, **extra})


async def test_a_visitor_gets_three_searches_then_the_join_prompt(client, database, shelf, fake_claude):
    answers(fake_claude, shelf, 4)
    first = await ask(client, NEEDS[0])
    assert first.status_code == 200 and events(first)[-1]["decision"] == "answer"
    # The browser's count is kept against a signed, HttpOnly, Lax cookie.
    cookie = first.headers["set-cookie"]
    assert (
        cookie.startswith(f"{visitors.COOKIE}=") and "HttpOnly" in cookie and "samesite=lax" in cookie.lower()
    )
    for need in NEEDS[1:3]:
        assert events(await ask(client, need))[-1]["decision"] == "answer"
    fourth = await ask(client, NEEDS[3])
    assert fourth.status_code == 429 and int(fourth.headers["Retry-After"]) > 0
    assert len(fake_claude.requests) == 3
    # The word match still follows what they type.
    words = await client.get("/discovery/words", params={"q": "premed"})
    assert words.status_code == 200 and words.json()["book_ids"]


async def test_a_cached_answer_is_free_even_past_the_limit(client, database, shelf, fake_claude):
    answers(fake_claude, shelf, 3)
    for need in NEEDS[:3]:
        assert (await ask(client, need)).status_code == 200
    again = await ask(client, NEEDS[0])
    assert again.status_code == 200 and events(again)[-1]["decision"] == "answer"
    assert len(fake_claude.requests) == 3


async def test_a_failed_call_and_a_refine_rerun_do_not_spend_the_browsers_searches(
    client, database, shelf, fake_claude
):
    fake_claude.responses.append(text_message("not a reply"))
    assert events(await ask(client, NEEDS[0]))[-1]["failed"]
    answers(fake_claude, shelf, 4)
    reply = {"question": "What would help most?", "reply": "Telling my parents"}
    assert (await ask(client, NEEDS[1], **reply)).status_code == 200
    for need in NEEDS[2:5]:
        assert (await ask(client, need)).status_code == 200
    browser = await database.visitor_searches.find_one({"_id": {"$regex": "^browser:"}})
    assert browser["count"] == 3
    # The bill's guards count the rerun too: every fresh call that finished.
    assert (await database.visitor_searches.find_one({"_id": "site"}))["count"] == 4


async def test_a_new_browser_on_the_same_address_stops_at_the_address_guard(
    client, database, shelf, fake_claude, monkeypatch
):
    monkeypatch.setitem(search.settings(), "visitor_searches_per_address", 4)
    answers(fake_claude, shelf, 5)
    for need in NEEDS[:3]:
        assert (await ask(client, need)).status_code == 200
    # Cookies cleared: a new browser, the same address.
    client.cookies.clear()
    assert (await ask(client, NEEDS[3])).status_code == 200
    client.cookies.clear()
    assert (await ask(client, NEEDS[4])).status_code == 429


async def test_the_site_wide_guard_stops_every_visitor(client, database, shelf, fake_claude):
    await database.visitor_searches.insert_one(
        {
            "_id": "site",
            "count": search.settings()["visitor_searches_site"],
            "expires_at": datetime.now(UTC) + timedelta(hours=5),
        }
    )
    answers(fake_claude, shelf, 1)
    refused = await ask(client, NEEDS[0])
    assert refused.status_code == 429 and fake_claude.requests == []


async def test_a_day_that_is_over_starts_again(client, database, shelf, fake_claude):
    answers(fake_claude, shelf, 4)
    for need in NEEDS[:3]:
        assert (await ask(client, need)).status_code == 200
    # Before the TTL index removes them, ledgers whose 24 hours are over no longer hold.
    await database.visitor_searches.update_many(
        {}, {"$set": {"expires_at": datetime.now(UTC) - timedelta(seconds=1)}}
    )
    assert (await ask(client, NEEDS[3])).status_code == 200
    browser = await database.visitor_searches.find_one({"_id": {"$regex": "^browser:"}})
    assert browser["count"] == 1


async def test_a_forged_cookie_is_a_new_browser(client, database, shelf, fake_claude):
    answers(fake_claude, shelf, 1)
    client.cookies.set(visitors.COOKIE, "someone-else.0000")
    response = await ask(client, NEEDS[0])
    assert response.status_code == 200 and "someone-else" not in response.headers["set-cookie"]


async def test_the_cookie_is_secure_over_https(client, shelf, fake_claude, monkeypatch):
    monkeypatch.setattr(get_settings(), "frontend_url", "https://trove.example")
    answers(fake_claude, shelf, 1)
    assert "Secure" in (await ask(client, NEEDS[0])).headers["set-cookie"]


async def test_members_are_not_held_to_the_visitor_limits(client, database, shelf, fake_claude):
    _, headers = await sign_in(client)
    answers(fake_claude, shelf, 4)
    for need in NEEDS[:4]:
        response = await client.post("/discovery/librarian", json={"need": need}, headers=headers)
        assert response.status_code == 200 and "set-cookie" not in response.headers
    assert await database.visitor_searches.count_documents({}) == 0
    assert [c["count"] async for c in database.librarian_calls.find()] == [4]
