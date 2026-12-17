"""The Librarian away: each failure class through the one guard in ai/client.py, the breaker, the alert, the
shared 503, GET /status, request ids, and that nothing a member wrote is lost."""

import asyncio
import json
from datetime import UTC, datetime
from types import SimpleNamespace

import anthropic
import httpx
import pytest

import trove.main as trove_main
from tests.fakes import FakeClaude, send_answer, text_message
from tests.test_interview import SIGNUP, FakeEngine, answer_to_the_end
from trove.ai import client as ai_client
from trove.ai import usage
from trove.ai.client import AIAway, Claude, ClaudeRefused, away_reason, breaker, calling
from trove.books.samples import sample_documents
from trove.core.config import get_settings
from trove.core.errors import AI_AWAY_DETAIL
from trove.discovery import search, tagging
from trove.interview import ahead, engine
from trove.main import app
from trove.notifications import service as notifications

REQUEST = httpx.Request("POST", "https://api.anthropic.com/v1/messages")


def status_error(cls, status: int, message: str = "nope"):
    body = {"type": "error", "error": {"type": "error", "message": message}}
    return cls(message, response=httpx.Response(status, request=REQUEST, json=body), body=body)


def billing():
    return status_error(
        anthropic.BadRequestError, 400, "Your credit balance is too low to access the Anthropic API."
    )


def overloaded():
    return status_error(anthropic.APIStatusError, 529, "Overloaded")


AWAY = [
    (usage.BudgetExceeded("Spent $40.00 of the $40.00 AI budget."), "budget"),
    (billing(), "billing"),
    (status_error(anthropic.AuthenticationError, 401), "auth"),
    (status_error(anthropic.PermissionDeniedError, 403), "auth"),
    (status_error(anthropic.InternalServerError, 500), "outage"),
    (overloaded(), "outage"),
    (anthropic.APIConnectionError(request=REQUEST), "outage"),
    (anthropic.APITimeoutError(request=REQUEST), "outage"),
]
NOT_AWAY = [
    status_error(anthropic.RateLimitError, 429),
    status_error(anthropic.BadRequestError, 400, "max_tokens: too large"),
    status_error(anthropic.NotFoundError, 404),
    ClaudeRefused(),
    ValueError("unusable"),
    TimeoutError(),
]


@pytest.mark.parametrize(("error", "reason"), AWAY)
def test_away_is_decided_in_one_place(error, reason):
    assert away_reason(error) == reason


@pytest.mark.parametrize("error", NOT_AWAY)
def test_a_refusal_a_rate_limit_or_our_own_mistake_is_not_away(error):
    assert away_reason(error) is None


@pytest.mark.parametrize(("error", "reason"), AWAY)
async def test_every_failure_class_becomes_ai_away_with_its_hold(error, reason):
    fake = FakeClaude([error])
    with pytest.raises(AIAway) as raised:
        await fake.create(max_tokens=1, messages=[])
    assert raised.value.reason == reason
    assert raised.value.status_code == 503
    assert raised.value.headers == {"Retry-After": str(int(ai_client.HOLD_SECONDS[reason]))}


async def test_a_rate_limit_and_a_refusal_pass_through_and_keep_the_librarian_in():
    fake = FakeClaude([status_error(anthropic.RateLimitError, 429), text_message("", stop_reason="refusal")])
    with pytest.raises(anthropic.RateLimitError):
        await fake.create(max_tokens=1, messages=[])
    with pytest.raises(ClaudeRefused):
        await fake.create(max_tokens=1, messages=[])
    assert breaker.reason is None and not breaker.is_open()


async def test_the_breaker_holds_calls_back_then_lets_one_probe_through():
    fake = FakeClaude([overloaded(), text_message("Back.")])
    with pytest.raises(AIAway):
        await fake.create(max_tokens=1, messages=[])
    # Held back: the next call fails at once and never reaches Claude.
    with pytest.raises(AIAway) as held:
        await fake.create(max_tokens=1, messages=[])
    assert held.value.reason == "outage" and len(fake.requests) == 1

    breaker.until = 0.0  # The hold is over.
    assert breaker.enter() is True
    # While the probe is out, everyone else still waits.
    with pytest.raises(AIAway):
        breaker.enter()
    breaker.probing = False

    assert (await fake.create(max_tokens=1, messages=[])).content[0].text == "Back."
    assert breaker.reason is None and not breaker.is_open()


async def test_a_probe_that_is_cancelled_lets_the_next_call_probe():
    breaker.trip("outage")
    breaker.until = 0.0
    with pytest.raises(asyncio.CancelledError), calling():
        raise asyncio.CancelledError()
    assert breaker.reason == "outage" and not breaker.probing
    assert breaker.enter() is True


async def test_billing_and_budget_hold_ten_minutes_an_outage_one():
    assert ai_client.HOLD_SECONDS == {"outage": 60.0, "billing": 600.0, "auth": 600.0, "budget": 600.0}


class _Messages:
    def __init__(self, error):
        self.error = error

    async def create(self, **_):
        raise self.error


async def test_the_real_client_classifies_through_the_same_guard(monkeypatch):
    claude = Claude("test-key", "claude-opus-5-5")
    claude.client = SimpleNamespace(beta=SimpleNamespace(messages=_Messages(billing())))
    with pytest.raises(AIAway) as raised:
        await claude.create(max_tokens=1, messages=[])
    assert raised.value.reason == "billing"

    breaker.reset()

    def spent():
        raise usage.BudgetExceeded("Spent it all.")

    monkeypatch.setattr(usage, "check_budget", spent)
    with pytest.raises(AIAway) as raised:
        await claude.create(max_tokens=1, messages=[])
    assert raised.value.reason == "budget"


# The alert.


async def test_the_team_is_alerted_once_for_billing_auth_or_budget_and_never_for_an_outage(monkeypatch):
    sent = []

    async def record(reason):
        sent.append(reason)
        return "logged"

    monkeypatch.setattr(notifications, "notify_ai_away", record)
    breaker.trip("outage")
    breaker.reset()
    breaker.trip("billing")
    breaker.trip("billing")  # Still away: no second alert.
    await asyncio.gather(*ai_client._alerts)
    assert sent == ["billing"]


async def test_the_alert_is_logged_without_a_recipient_and_rate_limited(monkeypatch, caplog):
    monkeypatch.setattr(get_settings(), "ai_alert_email", "")
    with caplog.at_level("ERROR", logger="trove.notifications.service"):
        assert await notifications.notify_ai_away("budget") == "logged"
    assert "the Librarian is away (budget)" in caplog.text
    assert await notifications.notify_ai_away("budget") == "limited"


async def test_the_alert_emails_each_recipient_when_set_and_never_logs_the_key(monkeypatch, caplog):
    sent = []
    monkeypatch.setattr(get_settings(), "ai_alert_email", "a@example.com, b@example.com")
    monkeypatch.setattr(get_settings(), "brevo_api_key", "brevo-secret-key")
    monkeypatch.setattr(
        notifications, "_send_brevo_sync", lambda _s, to, subject, *_: sent.append((to, subject))
    )
    with caplog.at_level("DEBUG"):
        assert await notifications.notify_ai_away("billing") == "sent"
    assert sent == [
        ("a@example.com", "Trove: the Librarian is away"),
        ("b@example.com", "Trove: the Librarian is away"),
    ]
    assert "brevo-secret-key" not in caplog.text


# Over HTTP.


@pytest.fixture
def ai_key(monkeypatch):
    # GET /status says "away" with no key at all; these tests stand for a configured AI.
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")


@pytest.fixture
async def headers(client):
    await client.post("/auth/signup", json=SIGNUP)
    login = await client.post("/auth/login", json={"email": SIGNUP["email"], "password": SIGNUP["password"]})
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


@pytest.fixture
def fake_engine(monkeypatch, fake_claude):
    fake = FakeEngine()
    for name in ("next_turn", "write_titles", "draft_book", "finish_book", "write_blurb"):
        monkeypatch.setattr(engine, name, getattr(fake, name))
    monkeypatch.setattr(ahead, "still_fits", fake.still_fits)
    return fake


@pytest.fixture
def failures(monkeypatch, fake_engine):
    """The fake engine's calls go through the same guard as a real Claude call: a failure queued here fails
    the next one the way the SDK would, and an open breaker holds them back."""
    queued: list[BaseException] = []
    for name in ("next_turn", "write_titles", "draft_book", "finish_book", "write_blurb"):
        call = getattr(engine, name)

        async def guarded(claude, *args, _call=call, **kwargs):
            with calling():
                if queued:
                    raise queued.pop(0)
            return await _call(claude, *args, **kwargs)

        monkeypatch.setattr(engine, name, guarded)
    return queued


async def test_status_is_public_and_says_whether_the_librarian_is_in(client, ai_key):
    response = await client.get("/status")
    assert response.status_code == 200 and response.json() == {"librarian": "ok"}
    assert response.headers["Cache-Control"] == "public, max-age=5"
    breaker.trip("outage")
    # Cached for a few seconds.
    assert (await client.get("/status")).json() == {"librarian": "ok"}
    trove_main._status = None
    assert (await client.get("/status")).json() == {"librarian": "away"}


async def test_status_is_away_without_any_ai(client):
    assert (await client.get("/status")).json() == {"librarian": "away"}


async def test_starting_while_away_still_opens_and_the_answer_is_the_shared_503(
    client,
    database,
    headers,
    failures,
):
    # The first question is a fixed one, so it needs no AI: only writing the second one ahead meets the away.
    failures.append(billing())
    started = await client.post("/interview", json={}, headers=headers)
    assert started.status_code == 201 and started.json()["question"]["text"] == "Question 1?"
    assert (await database.interviews.find_one({}))["ahead"]["status"] == "failed"

    # The answer is saved; its question is held back until the hold ends.
    response = await send_answer(client, headers, "Something I'd hate to retype.")
    assert response.status_code == 503
    assert response.json() == {"detail": AI_AWAY_DETAIL, "code": "ai_unavailable", "reason": "billing"}
    assert response.headers["Retry-After"] == "600"
    assert len(response.headers["X-Request-Id"]) == 10
    assert (await database.interviews.find_one({}))["turns"][0]["answer"] == "Something I'd hate to retype."

    breaker.reset()
    state = (await client.post("/interview/question", headers=headers)).json()
    assert state["question"]["text"] == "Question 2?"


async def test_an_answer_sent_while_away_is_saved_before_the_ai_call(
    client,
    database,
    headers,
    failures,
    fake_engine,
):
    await client.post("/interview", json={}, headers=headers)
    fake_engine.fits_next = False  # The question written ahead doesn't fit: a fresh one is needed.
    failures.append(overloaded())
    response = await send_answer(client, headers, "Something I'd hate to retype.")
    assert response.status_code == 503 and response.json()["code"] == "ai_unavailable"
    assert response.headers["Retry-After"] == "60"
    interview = await database.interviews.find_one({})
    assert interview["turns"][0]["answer"] == "Something I'd hate to retype."

    breaker.reset()
    state = (await client.post("/interview/question", headers=headers)).json()
    assert state["question"]["text"] == "Question 2?"


async def test_the_red_pen_says_away_the_same_way(client, headers, fake_claude, fake_engine):
    state = (await client.post("/interview", json={}, headers=headers)).json()
    breaker.trip("auth")
    response = await client.post(
        "/interview/notes",
        json={
            "question_id": state["question"]["question_id"],
            "text": "The form had nine pages nobody read.",
        },
        headers=headers,
    )
    assert response.status_code == 503 and response.json()["code"] == "ai_unavailable"
    assert fake_claude.requests == []


async def test_writing_stopped_by_an_away_librarian_carries_on_once_it_is_back(
    client,
    database,
    headers,
    failures,
    monkeypatch,
    fake_engine,
):
    await client.post("/interview", json={}, headers=headers)
    # The first interview ends only when the Librarian says it has enough (no early finish).
    await answer_to_the_end(client, headers, fake_engine)
    failures.append(billing())
    response = await client.post("/interview/finish", headers=headers)
    assert response.status_code == 200
    state = (await client.get("/interview", headers=headers)).json()
    assert state["stage"] == "drafting" and state["step_status"] == "away" and state["can_finish"]

    # Back: the member's return carries on, and it isn't the one retry a failure gets.
    breaker.reset()
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "test-key")
    await client.get("/interview", headers=headers)
    state = (await client.get("/interview", headers=headers)).json()
    assert state["stage"] == "choosing"
    assert not (await database.interviews.find_one({})).get("write_retried")


async def test_the_member_can_retry_writing_by_hand_while_it_says_away(
    client,
    headers,
    failures,
    fake_engine,
):
    await client.post("/interview", json={}, headers=headers)
    await answer_to_the_end(client, headers, fake_engine)
    failures.append(status_error(anthropic.InternalServerError, 500))
    await client.post("/interview/finish", headers=headers)
    assert (await client.get("/interview", headers=headers)).json()["step_status"] == "away"
    breaker.reset()
    response = await client.post("/interview/finish", headers=headers)
    assert response.status_code == 200
    assert (await client.get("/interview", headers=headers)).json()["stage"] == "choosing"


# Search and background jobs degrade quietly.


@pytest.fixture
def fresh_shelf():
    search.forget_shelf()
    yield
    search.forget_shelf()


async def test_search_falls_back_to_the_plain_word_matches(client, database, fake_claude, fresh_shelf):
    from tests.test_discovery import sign_in

    books = sample_documents(datetime.now(UTC))
    await database.books.insert_many(books)
    _, signed_in = await sign_in(client)
    fake_claude.responses.append(billing())
    response = await client.post("/discovery/librarian", json={"need": "premed"}, headers=signed_in)
    assert response.status_code == 200
    found = [
        json.loads(block.split("\n")[1].removeprefix("data: "))
        for block in response.text.strip().split("\n\n")
    ]
    assert [e["type"] for e in found] == ["words", "done"]
    assert found[0]["book_ids"] and found[-1] == {"type": "done", "decision": "nothing", "failed": True}
    # Away now: the next search doesn't call, and still deals the words.
    again = await client.post("/discovery/librarian", json={"need": "nonprofit"}, headers=signed_in)
    assert again.status_code == 200 and len(fake_claude.requests) == 1


async def test_tagging_skips_a_book_while_away():
    book = sample_documents(datetime.now(UTC))[0]
    tagged = await tagging.tag_book(FakeClaude([billing()]), book)
    assert tagged.failed and tagged.chapters == []
    assert (await tagging.tag_book(FakeClaude([]), book)).failed


# Request ids.


async def test_every_response_has_a_request_id(client):
    first = await client.get("/health")
    second = await client.get("/health")
    assert len(first.headers["X-Request-Id"]) == 10
    assert first.headers["X-Request-Id"] != second.headers["X-Request-Id"]
    assert (await client.get("/nowhere")).headers["X-Request-Id"]


async def test_an_unhandled_error_is_a_500_with_its_request_id_in_the_log(client, caplog):
    async def boom():
        raise RuntimeError("broken")

    app.add_api_route("/test-boom", boom)
    try:
        with caplog.at_level("WARNING", logger="trove"):
            response = await client.get("/test-boom")
    finally:
        app.router.routes.pop()
    assert response.status_code == 500
    assert response.json() == {"detail": "Something went wrong on our side."}
    assert f"[ref {response.headers['X-Request-Id']}]" in caplog.text


async def test_billing_after_an_outage_still_alerts_the_team(monkeypatch):
    sent = []

    async def record(reason):
        sent.append(reason)
        return "logged"

    monkeypatch.setattr(notifications, "notify_ai_away", record)
    breaker.trip("outage")  # A 529 nobody needs to hear about...
    breaker.until = 0.0
    breaker.enter()  # ...the probe after the hold...
    breaker.trip("billing")  # ...finds the credit gone. Only a person can fix this.
    await asyncio.gather(*ai_client._alerts)
    assert sent == ["billing"]
