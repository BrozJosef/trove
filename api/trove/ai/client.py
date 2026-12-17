"""A thin wrapper around the Anthropic SDK so every Claude call shares the same defaults.

It is also the one place that decides the Librarian is *away*: the AI can't answer for a while, for a reason a
retry in a second won't fix. Every Claude call goes through `calling`, which turns those failures into
`AIAway` (a 503 with code `ai_unavailable`, core/errors.py) and holds further calls back for a while.
"""

import asyncio
import contextlib
import logging
import time
from collections.abc import AsyncIterator, Iterator

import anthropic
from anthropic import AsyncAnthropic
from anthropic.types.beta import BetaMessage
from fastapi import HTTPException, Request

from trove.ai import usage
from trove.ai.prompts import prompt_name
from trove.ai.scripted import ScriptedClaude, scripted_refusal
from trove.core.config import get_settings
from trove.core.errors import AIUnavailable

logger = logging.getLogger(__name__)

# On a safety decline, the API re-runs the request on Anthropic's recommended fallback model.
FALLBACK_BETA = "server-side-fallback-2026-07-01"
# Models that accept fallbacks="default". Haiku 5.5 has no server-side fallback and must not get it.
FALLBACK_MODELS = {"claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"}


class ClaudeRefused(Exception):
    """Claude (and its fallback) declined the request. Features decide what the member sees."""


class AIAway(AIUnavailable):
    """The Librarian is away: the budget is spent, the account has no credit or no access, or Anthropic is down
    after the SDK's own retries. `reason` is one of REASONS. A refusal or a rate limit (429) is never away."""

    def __init__(self, reason: str, retry_after: float):
        super().__init__(retry_after=retry_after, reason=reason)


# What each kind of away means, and how long calls are held back after one. An outage (5xx, 529, no
# connection) is usually over in seconds to minutes, and the SDK has already retried it twice with backoff, so
# a minute is long enough not to pile every member's request on an overloaded API and short enough that
# nobody waits long once it's back. Billing, auth and budget need a person (credit topped up, a key fixed, the
# budget raised): ten minutes keeps a dead account from being called on every keystroke, and a failed call is
# free, so one probe every ten minutes costs nothing while finding the fix within ten minutes.
HOLD_SECONDS = {"outage": 60.0, "billing": 600.0, "auth": 600.0, "budget": 600.0}
REASONS = tuple(HOLD_SECONDS)
# The reasons a person has to fix, so the team hears about them (notifications.notify_ai_away).
NEEDS_A_PERSON = {"billing", "auth", "budget"}
# Anthropic's words for an account out of credit, on a 400 invalid_request_error.
BILLING_WORDS = ("credit balance", "billing")


def away_reason(error: BaseException) -> str | None:
    """Which kind of away `error` is, or None if it isn't away at all (a refusal, a rate limit, a bad
    request of our own, a timeout the caller set)."""
    if isinstance(error, usage.BudgetExceeded):
        return "budget"
    if isinstance(error, anthropic.AuthenticationError | anthropic.PermissionDeniedError):
        return "auth"
    if isinstance(error, anthropic.BadRequestError):
        return "billing" if any(word in str(error.message).lower() for word in BILLING_WORDS) else None
    if isinstance(error, anthropic.RateLimitError):
        return None
    if isinstance(error, anthropic.APIStatusError):
        return "outage" if error.status_code >= 500 else None
    if isinstance(error, anthropic.APIConnectionError):  # Timeouts too, after the SDK's retries.
        return "outage"
    return None


class Breaker:
    """Remembers an away for HOLD_SECONDS, so the calls in that time fail at once without reaching Anthropic.
    When the hold is over, one call goes through as a probe while the rest still fail; the probe reaching
    Claude at all (even with a refusal or a 429) closes the breaker, and another away opens it again."""

    def __init__(self):
        self.reset()

    def reset(self) -> None:
        self.reason: str | None = None
        self.until = 0.0
        self.probing = False

    def retry_after(self) -> float:
        return max(self.until - time.monotonic(), 1.0)

    def is_open(self) -> bool:
        """Whether calls are held back right now (a probe being out counts)."""
        return self.reason is not None and (self.probing or time.monotonic() < self.until)

    def enter(self) -> bool:
        """Before a call: raise AIAway while held back. True if this call is the probe."""
        if self.reason is None:
            return False
        if self.is_open():
            raise AIAway(self.reason, self.retry_after())
        self.probing = True
        return True

    def trip(self, reason: str) -> None:
        changed = reason != self.reason
        self.reason, self.until, self.probing = reason, time.monotonic() + HOLD_SECONDS[reason], False
        if changed:
            logger.error(
                "The Librarian is away (%s): holding AI calls for %.0f s.", reason, HOLD_SECONDS[reason]
            )
            # On every change into such a reason, not only from closed: an outage's probe can find the credit
            # gone, and that still needs a person.
            if reason in NEEDS_A_PERSON:
                _alert(reason)

    def reached(self) -> None:
        if self.reason is not None:
            logger.warning("The Librarian is back after %s.", self.reason)
        self.reset()


breaker = Breaker()


@contextlib.contextmanager
def calling() -> Iterator[None]:
    """Around one Claude call: held back while the breaker is open, and an away failure becomes AIAway.
    Every client (and the tests' FakeClaude) calls through this, so away is decided only here."""
    probe = breaker.enter()
    try:
        yield
    except BaseException as error:
        reason = away_reason(error)
        if reason is not None:
            breaker.trip(reason)
            raise AIAway(reason, HOLD_SECONDS[reason]) from error
        if isinstance(error, anthropic.APIStatusError | ClaudeRefused):
            # Claude answered, if not as hoped: it isn't away.
            breaker.reached()
        elif probe:
            # The probe never got an answer (a caller's timeout, a cancel, a stream closed early): let the
            # next call probe instead.
            breaker.probing = False
        raise
    breaker.reached()


# Strong references to alert tasks, so they aren't collected before they finish.
_alerts: set[asyncio.Task] = set()


def _alert(reason: str) -> None:
    """Tell the team, once per away (the breaker calls this only on the first trip after the AI last
    answered). Rate-limited again in notifications, in case it flaps."""
    from trove.notifications.service import notify_ai_away

    try:
        task = asyncio.get_running_loop().create_task(notify_ai_away(reason))
    except RuntimeError:  # No loop: a script. The log line above is the alert.
        return
    _alerts.add(task)
    task.add_done_callback(_alerts.discard)


def librarian_status() -> str:
    """ "away" while the breaker holds calls back, or when no AI can answer at all; else "ok"."""
    settings = get_settings()
    if settings.ai_mode == "scripted":
        return "away" if scripted_refusal(settings) else "ok"
    if not settings.anthropic_api_key or breaker.is_open():
        return "away"
    try:
        usage.check_budget()
    except usage.BudgetExceeded:
        return "away"
    return "ok"


class Claude:
    def __init__(self, api_key: str, model: str):
        self.model = model
        self.client = AsyncAnthropic(api_key=api_key)

    def request(self, params: dict) -> dict:
        """The full request body: Trove's defaults plus the caller's parameters."""
        extra = {"betas": [FALLBACK_BETA], "fallbacks": "default"} if self.model in FALLBACK_MODELS else {}
        return {"model": self.model, **params, **extra}

    async def create(self, **params) -> BetaMessage:
        """Send one Messages API request. Raises ClaudeRefused instead of returning a refusal, and
        AIAway when the Librarian is away (the budget spent included)."""
        with calling():
            usage.check_budget()
            response = await self.client.beta.messages.create(**self.request(params))
        # Before the refusal check: a declined request can still cost money.
        usage.record(response, prompt_name(params.get("system")))
        if response.stop_reason == "refusal":
            raise ClaudeRefused()
        return response

    async def stream(self, **params) -> AsyncIterator[str]:
        """The same request as create, streamed: yields text as it arrives, so a caller can act on the start
        of an answer before the end. Usage is recorded once the stream ends, and a refusal raises then.

        A stream cut short is recorded too, with the tokens it had used: search drops its stream whenever the member
        types on or the call runs out of time, and those calls are billed all the same (Quality 2026-12-08: the
        ledger was missing search's calls)."""
        prompt = prompt_name(params.get("system"))
        response = None
        with calling():
            usage.check_budget()
            async with self.client.beta.messages.stream(**self.request(params)) as stream:
                try:
                    async for text in stream.text_stream:
                        yield text
                    response = await stream.get_final_message()
                finally:
                    if response is None:
                        _record_partial(stream, prompt)
        usage.record(response, prompt)
        if response.stop_reason == "refusal":
            raise ClaudeRefused()


def _record_partial(stream, prompt: str | None) -> None:
    """The usage of a stream dropped before its end, if it had started (no message yet means nothing billed)."""
    try:
        partial = stream.current_message_snapshot
    except AssertionError:
        return
    usage.record(partial, prompt)


def text_of(response: BetaMessage) -> str:
    """All text blocks of a response, joined. Thinking and tool blocks are skipped."""
    return "".join(block.text for block in response.content if block.type == "text").strip()


_claude: Claude | None = None


def ai_not_set_up() -> HTTPException:
    # The same 503 as an away Librarian, so the web shows the same page; the detail is for developers.
    return AIUnavailable(detail="AI isn't set up. Add ANTHROPIC_API_KEY to .env and restart.")


def describe_ai(settings) -> str:
    """One line for the API's startup log, so a developer sees at once which AI the interview will use."""
    if settings.ai_mode == "scripted":
        return "AI: scripted (canned replies, no key, no cost)."
    if not settings.anthropic_api_key:
        return (
            "AI: not set up. ANTHROPIC_API_KEY is empty, so starting or answering the interview returns 503. "
            "Add a key to .env, or run python3 scripts/dev.py, which uses the scripted AI without one."
        )
    return f"AI: real ({settings.anthropic_model})."


def get_claude() -> Claude | ScriptedClaude:
    """FastAPI dependency: the shared Claude client, or 503 until ANTHROPIC_API_KEY is set.
    With AI_MODE=scripted, a stand-in that needs no key and spends nothing."""
    global _claude
    settings = get_settings()
    if settings.ai_mode == "scripted":
        # The app refuses to start like this, so this only guards settings changed while it runs. As a
        # 503 it stops the AI call and nothing else: routes that work without AI keep working.
        if refusal := scripted_refusal(settings):
            raise AIUnavailable(detail=refusal)
        return ScriptedClaude(settings.ai_scripted_delay_seconds)
    if not settings.anthropic_api_key:
        raise ai_not_set_up()
    if _claude is None or _claude.model != settings.anthropic_model:
        _claude = Claude(settings.anthropic_api_key, settings.anthropic_model)
    return _claude


def optional_claude(request: Request) -> Claude | ScriptedClaude | None:
    """For a route that works without AI and only sometimes uses it. A test's override of get_claude
    still applies here, so a test can never reach the real client through this."""
    provider = request.app.dependency_overrides.get(get_claude, get_claude)
    try:
        return provider()
    except HTTPException:
        return None
