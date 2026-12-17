"""Issue #15: when the Librarian is away because of an error, the API says which kind, so the page can explain it.

Contract: the `ai_unavailable` 503 body gains `reason` ("outage" | "billing" | "auth" | "budget"; no key at all is
"auth"), and GET /interview gains `away_reason`: the same word while `step_status` or `revision_status` is "away",
else null. `detail` and `code` are unchanged.
"""

# The imported fixtures are named again as test arguments.
# ruff: noqa: F401, F811

import anthropic
import pytest

from tests.fakes import send_answer
from tests.test_ai_away import (
    REQUEST,
    billing,
    failures,
    fake_engine,
    headers,
    overloaded,
    status_error,
)
from tests.test_interview import answer_to_the_end
from trove.ai import usage
from trove.ai.client import breaker
from trove.core.errors import AI_AWAY_DETAIL

CASES = {
    "billing": billing,
    "auth": lambda: status_error(anthropic.AuthenticationError, 401, "invalid x-api-key sk-ant-secret"),
    "budget": lambda: usage.BudgetExceeded("Spent $40.00 of the $40.00 AI budget."),
    "outage": overloaded,
    "connection": lambda: anthropic.APIConnectionError(request=REQUEST),
}


@pytest.mark.parametrize("case", CASES)
async def test_the_away_503_says_why_and_nothing_internal(client, headers, failures, fake_engine, case):
    await client.post("/interview", json={}, headers=headers)
    fake_engine.fits_next = False  # The answer needs a fresh question, so it meets the failure.
    failures.append(CASES[case]())

    response = await send_answer(client, headers, "Something I'd hate to retype.")

    assert response.status_code == 503
    reason = "outage" if case == "connection" else case
    # Exactly these three: no upstream message, amount or key comes along.
    assert response.json() == {"detail": AI_AWAY_DETAIL, "code": "ai_unavailable", "reason": reason}


async def test_no_key_at_all_is_reported_as_a_key_problem(client, headers):
    response = await client.post("/interview", json={}, headers=headers)

    assert response.status_code == 503
    assert response.json()["code"] == "ai_unavailable"
    assert response.json()["reason"] == "auth"


async def test_writing_that_stopped_for_an_away_librarian_says_why(client, headers, failures, fake_engine):
    started = await client.post("/interview", json={}, headers=headers)
    assert started.json()["away_reason"] is None
    await answer_to_the_end(client, headers, fake_engine)
    failures.append(billing())
    await client.post("/interview/finish", headers=headers)

    state = (await client.get("/interview", headers=headers)).json()

    assert state["step_status"] == "away"
    assert state["away_reason"] == "billing"


async def test_writing_stopped_before_a_restart_still_has_a_reason(
    client, headers, failures, fake_engine, monkeypatch
):
    await client.post("/interview", json={}, headers=headers)
    await answer_to_the_end(client, headers, fake_engine)
    failures.append(billing())
    await client.post("/interview/finish", headers=headers)
    breaker.reset()  # What a restart does, here with no AI able to answer afterwards.
    monkeypatch.setattr("trove.interview.service.librarian_status", lambda: "away")

    assert (await client.get("/interview", headers=headers)).json()["away_reason"] == "auth"
