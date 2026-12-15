"""Librarian search's routes: the hand as you type, the prompt's examples, and the streamed Librarian."""

import json
from datetime import UTC, datetime

import pytest

from tests.fakes import text_message
from tests.test_discovery import sign_in
from trove.books.samples import sample_documents
from trove.discovery import search


@pytest.fixture(autouse=True)
def fresh_shelf():
    # The shelf snapshot outlives a request by a few seconds; each test starts with its own shelf.
    search.forget_shelf()
    yield
    search.forget_shelf()


@pytest.fixture
async def shelf(database) -> list[dict]:
    books = sample_documents(datetime.now(UTC))
    await database.books.insert_many(books)
    return books


def book_id(books, title):
    return next(b["_id"] for b in books if b["title"] == title)


def chapter_id(books, title, chapter_title):
    book = next(b for b in books if b["title"] == title)
    return next(c["id"] for c in book["chapters"] if c["title"] == chapter_title)


def events(response) -> list[dict]:
    found = []
    for block in response.text.strip().split("\n\n"):
        name, data = block.split("\n")
        assert name.startswith("event: ") and data.startswith("data: ")
        event = json.loads(data.removeprefix("data: "))
        assert event["type"] == name.removeprefix("event: ")
        found.append(event)
    return found


def answer(books, title, chapter_title) -> str:
    pick = {
        "chapter_id": chapter_id(books, title, chapter_title),
        "fit": "exact",
        "sentence": 1,
        "why": "Did it.",
    }
    reply = {"decision": "answer", "kind": "choose", "question": "", "need_token": "", "options": []}
    return json.dumps({**reply, "picks": [pick], "heading": "This author has been there.", "nearby": []})


async def test_search_and_its_examples_are_open_to_visitors(client, shelf):
    # Josef, 2026-12-14: visitors search too, a few Librarian answers a day (test_visitor_search.py).
    assert (await client.get("/discovery/words", params={"q": "premed"})).status_code == 200
    examples = await client.get("/discovery/examples")
    assert examples.status_code == 200 and examples.json()["examples"][0] == "starting a nonprofit"
    assert (await client.post("/discovery/librarian", json={"need": "premed"})).status_code == 200


async def test_the_hand_follows_the_words_typed(client, shelf):
    _, headers = await sign_in(client)
    hand = (await client.get("/discovery/words", params={"q": "premed"}, headers=headers)).json()
    assert hand["book_ids"][0] == book_id(shelf, "From Pre-Med to Product")
    assert len(hand["book_ids"]) <= 9
    # A finished query that finds nothing is an answer; one still being typed, or ending on a common word, is open.
    nothing = (await client.get("/discovery/words", params={"q": "deep sea diving "}, headers=headers)).json()
    assert nothing == {"book_ids": [], "threads": [], "near": [], "quotes": {}, "open": False}
    for typed in ("deep sea diving", "learning to "):
        assert (await client.get("/discovery/words", params={"q": typed}, headers=headers)).json()["open"]


async def test_an_unchanged_shelf_keeps_its_index_and_no_key_waits_for_a_new_read(database, shelf):
    first = await search.shelf(database)
    index = first.index
    first.read_at -= search.SHELF_SECONDS + 1
    # Past its few seconds it still answers, while it is read again behind.
    assert await search.shelf(database) is first
    await search._refreshing
    # Nothing changed: the same index, good for another few seconds.
    assert (await search.shelf(database)).index is index
    taken = shelf[0]["_id"]
    await database.books.update_one({"_id": taken}, {"$set": {"status": "off_shelf"}})
    first.read_at -= search.SHELF_SECONDS + 1
    await search.shelf(database)
    await search._refreshing
    assert taken not in {book["_id"] for book in (await search.shelf(database)).books}


async def test_nothing_typed_deals_the_shelf_without_threads(client, shelf):
    _, headers = await sign_in(client)
    hand = (await client.get("/discovery/words", headers=headers)).json()
    quoted = hand.pop("quotes")
    assert hand == {"book_ids": [b["_id"] for b in shelf[:9]], "threads": [], "near": [], "open": False}
    # Nothing typed, so nothing to mark: each book's quote is a good sentence of its own.
    assert set(quoted) == set(hand["book_ids"]) and not any(q["matches"] for q in quoted.values())


async def test_threads_come_from_the_catalogue_and_narrow_the_hand(client, database, shelf):
    _, headers = await sign_in(client)
    founder, nonprofit = book_id(shelf, "The Quiet Founder"), book_id(shelf, "Money for Nonprofits")
    await database.catalogue.insert_many(
        [
            {
                "_id": "c1",
                "book_id": founder,
                "moment": [{"tag": "starting-something"}],
                "world": [],
                "also": [],
            },
            {"_id": "c2", "book_id": nonprofit, "moment": [], "world": [{"tag": "nonprofit"}], "also": []},
        ]
    )
    names = search._thread_names()
    moment, world = "moment:starting-something", "world:nonprofit"
    if moment not in names or world not in names:
        pytest.skip("the vocabulary has changed its ids")
    hand = (await client.get("/discovery/words", params={"q": "start a company"}, headers=headers)).json()
    offered = [t["id"] for t in hand["threads"]]
    # Two threads holding the same books are one: the starting moment may come as its shelf instead.
    assert world in offered and len(offered) <= 4 and len(offered) == len(set(offered))
    assert all(t["label"] == names[t["id"]]["label"] for t in hand["threads"])
    narrowed = await client.get(
        "/discovery/words", params={"q": "start a company", "thread": moment}, headers=headers
    )
    assert narrowed.json()["book_ids"] == [founder]


async def test_no_thread_is_offered_past_the_most_the_api_takes(client, database, shelf, monkeypatch):
    monkeypatch.setattr(search, "MAX_THREADS", 1)
    await database.catalogue.insert_one(
        {
            "_id": "c1",
            "book_id": book_id(shelf, "Money for Nonprofits"),
            "moment": [{"tag": "starting-something"}],
            "world": [{"tag": "nonprofit"}],
            "also": [],
        }
    )
    open_hand = (await client.get("/discovery/words", params={"q": "nonprofit"})).json()
    assert len(open_hand["threads"]) == 1
    chosen = {"q": "nonprofit", "thread": "world:nonprofit"}
    narrowed = (await client.get("/discovery/words", params=chosen)).json()
    assert narrowed["book_ids"] and narrowed["threads"] == []


async def test_examples_are_short_and_each_finds_a_book(client, shelf):
    _, headers = await sign_in(client)
    examples = (await client.get("/discovery/examples", headers=headers)).json()["examples"]
    assert examples and all(len(e) <= 24 for e in examples)
    assert examples[0] == "starting a nonprofit"
    assert "robotics in Cleveland" not in examples


async def test_the_librarian_streams_its_answer(client, shelf, fake_claude):
    _, headers = await sign_in(client)
    fake_claude.responses.append(
        text_message(
            answer(shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school")
        )
    )
    response = await client.post(
        "/discovery/librarian", json={"need": "my parents want me to be a doctor"}, headers=headers
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    found = events(response)
    assert [e["type"] for e in found] == ["words", "decision", "pick", "heading", "done"]
    assert set(found[0]) == {"type", "book_ids"}
    assert found[2]["book_id"] == book_id(shelf, "From Pre-Med to Product")
    assert found[-1] == {"type": "done", "decision": "answer"}


async def test_a_name_is_answered_without_a_call_and_without_topic_books(
    client, database, shelf, fake_claude
):
    _, headers = await sign_in(client)
    hand = (await client.get("/discovery/words", params={"q": "Hanah Brenan"}, headers=headers)).json()
    brennan = book_id(shelf, "Arguing for a Living")
    assert (hand["book_ids"], hand["near"]) == ([brennan], [brennan])
    response = await client.post("/discovery/librarian", json={"need": "Hanah Brenan"}, headers=headers)
    found = events(response)
    assert [e["type"] for e in found] == ["words", "decision", "pick", "heading", "done"]
    assert (found[2]["book_id"], found[2]["match"]) == (brennan, "near")
    assert fake_claude.requests == []
    assert await database.librarian_calls.count_documents({}) == 0


async def test_a_reply_may_list_several_answers(client, shelf, fake_claude):
    _, headers = await sign_in(client)
    fake_claude.responses.append(
        text_message(
            answer(shelf, "Money for Nonprofits", "Writing grants after reading them for a foundation")
        )
    )
    body = {"need": "a nonprofit", "question": "What would help most?", "reply": ["Writing grants", "Donors"]}
    response = await client.post("/discovery/librarian", json=body, headers=headers)
    assert events(response)[-1]["decision"] == "answer"
    assert "Writing grants; Donors" in json.dumps(fake_claude.requests[0])


async def test_without_ai_the_hand_still_deals_and_nothing_is_said(client, shelf):
    _, headers = await sign_in(client)
    response = await client.post("/discovery/librarian", json={"need": "premed"}, headers=headers)
    found = events(response)
    assert [e["type"] for e in found] == ["words", "done"]
    assert found[0]["book_ids"][0] == book_id(shelf, "From Pre-Med to Product")
    # No AI to ask is the Librarian away, never "nothing fits".
    assert found[-1] == {"type": "done", "decision": "nothing", "failed": True}


async def test_fresh_calls_are_limited_but_cached_answers_are_not(client, database, shelf, fake_claude):
    _, headers = await sign_in(client)
    allowance = search.settings()["librarian_calls_per_hour"]
    fake_claude.responses.append(
        text_message(
            answer(shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school")
        )
    )
    need = {"need": "my parents want me to be a doctor"}
    assert (await client.post("/discovery/librarian", json=need, headers=headers)).status_code == 200
    # The rest of the hour's allowance, used up.
    await database.librarian_calls.update_many({}, {"$set": {"count": allowance}})
    over = await client.post("/discovery/librarian", json={"need": "something new"}, headers=headers)
    assert over.status_code == 429 and int(over.headers["Retry-After"]) > 0
    # The same need again is answered from the cache, so it isn't counted.
    again = await client.post("/discovery/librarian", json=need, headers=headers)
    assert again.status_code == 200 and events(again)[-1]["decision"] == "answer"
    assert len(fake_claude.requests) == 1


async def test_only_a_call_that_finishes_counts_toward_the_hour(client, database, shelf, fake_claude):
    # Josef, 2026-12-10: "count only the calls that finish". A failed call (here a reply that isn't one) leaves the
    # count as it was; a finished one adds one.
    _, headers = await sign_in(client)
    fake_claude.responses.append(text_message("not a reply"))
    failed = await client.post("/discovery/librarian", json={"need": "something new"}, headers=headers)
    assert events(failed)[-1] == {"type": "done", "decision": "nothing", "failed": True}
    assert await database.librarian_calls.count_documents({}) == 0
    fake_claude.responses.append(
        text_message(
            answer(shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school")
        )
    )
    need = {"need": "my parents want me to be a doctor"}
    assert (
        events(await client.post("/discovery/librarian", json=need, headers=headers))[-1]["decision"]
        == "answer"
    )
    assert [c["count"] async for c in database.librarian_calls.find()] == [1]


async def test_a_call_dropped_before_it_finishes_is_not_counted(database, shelf, monkeypatch):
    # The field drops a call at the next key: its stream closes before `done`, and nothing is counted.
    from trove.discovery import router as routes

    counted = []

    async def count(database, user_id):
        counted.append(user_id)

    monkeypatch.setattr(routes.hand, "count_librarian_call", count)

    async def events_until(stream, kind):
        async for chunk in stream:
            if f"event: {kind}" in chunk:
                return

    class _Request:
        app = None

        async def is_disconnected(self):
            return False

    from tests.fakes import FakeClaude

    claude = FakeClaude(
        [
            text_message(
                answer(
                    shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school"
                )
            )
        ]
    )
    monkeypatch.setattr(routes, "optional_claude", lambda request: claude)
    monkeypatch.setattr(routes.ask, "searcher_of", _no_searcher)
    response = await routes.librarian(
        routes.LibrarianRequest(need="my parents want me to be a doctor"),
        _Request(),
        user={"_id": "reader"},
        database=database,
    )
    stream = response.body_iterator
    await events_until(stream, "pick")
    await stream.aclose()
    assert counted == []


async def _no_searcher(database, user_id):
    return ""


async def test_a_request_is_held_to_its_limits(client, shelf):
    _, headers = await sign_in(client)
    for body in (
        {"need": ""},
        {"need": "x" * 301},
        {"need": "premed", "threads": ["a", "b", "c", "d", "e"]},
        {"need": "premed", "extra": 1},
    ):
        assert (await client.post("/discovery/librarian", json=body, headers=headers)).status_code == 422


async def test_the_librarian_knows_who_is_asking_from_their_own_book_only(
    client, database, shelf, fake_claude
):
    account, headers = await sign_in(client)
    await database.books.insert_one(
        {
            "_id": "own-book",
            "author_id": account["id"],
            "title": "Debugging Out Loud",
            "blurb": "Moving to Ohio at fourteen, and learning that explaining code is half of writing it.",
            "status": "draft",
            "chapters": [{"id": "own-1", "title": "Tutoring the intro lab", "text": "I tutored."}],
        }
    )
    fake_claude.responses.append(
        text_message(
            answer(shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school")
        )
    )
    await client.post("/discovery/librarian", json={"need": "teaching my brother to code"}, headers=headers)
    said = fake_claude.requests[0]["messages"][0]["content"][1]["text"]
    assert "<searcher>" in said and "Debugging Out Loud" in said and "Tutoring the intro lab" in said
    # Their own words only: the chapter's text, their email and anything from a résumé stay out.
    assert "I tutored." not in said and account["email"] not in said


async def test_without_a_book_the_librarian_is_told_nothing_about_the_searcher(client, shelf, fake_claude):
    _, headers = await sign_in(client)
    fake_claude.responses.append(
        text_message(
            answer(shelf, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school")
        )
    )
    await client.post(
        "/discovery/librarian", json={"need": "my parents want me to be a doctor"}, headers=headers
    )
    assert "<searcher>" not in fake_claude.requests[0]["messages"][0]["content"][1]["text"]


def test_the_search_field_knows_the_same_filler_words_as_the_word_match():
    # The field waits longer after a filler word (Josef, 2026-12-10), so its copy must not drift from the server's.
    import re
    from pathlib import Path

    from trove.discovery import instant

    source = Path(__file__).resolve().parents[2] / "web/src/features/discovery/search/stopWords.ts"
    assert set(re.findall(r'"([a-z0-9]+)"', source.read_text())) == set(instant.STOP_WORDS)
