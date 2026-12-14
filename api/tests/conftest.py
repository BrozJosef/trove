"""Shared fixtures.

Tests that touch the database use a real MongoDB: a throwaway database named trove_test_<random>
on TROVE_TEST_MONGODB_URI (in .env or the environment; if unset, the MONGODB_URI in .env). It is dropped afterwards.
Without either, database tests are skipped. CI runs a local MongoDB container.
"""

from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

import trove.main as trove_main
from tests.fakes import FakeClaude
from trove.ai.client import breaker, get_claude
from trove.auth.service import CSRF_HEADER
from trove.checkouts import service as checkouts_service
from trove.core.config import get_settings
from trove.core.database import connect, get_database, setup_indexes
from trove.discovery import concepts
from trove.interview import ahead
from trove.main import INDEX_SETUPS, app
from trove.notifications import service as notification_service


@pytest.fixture(autouse=True)
def no_real_email(monkeypatch):
    # Never send real email from tests: without SMTP_HOST, emails are printed instead.
    monkeypatch.setenv("SMTP_HOST", "")
    monkeypatch.delenv("SMTP_HOST")
    get_settings.cache_clear()
    monkeypatch.setattr(get_settings(), "smtp_host", "")
    monkeypatch.setattr(get_settings(), "brevo_api_key", "")
    # Tests never write to the real spending ledger, and never run on the scripted AI by accident.
    monkeypatch.setattr(get_settings(), "ai_usage_log", "")
    # Tests never hold the real key either, so a route that needs Claude fails here as it does on CI,
    # where there is no .env, unless the test installs fake_claude.
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "")
    monkeypatch.setattr(get_settings(), "ai_mode", "real")
    # Most tests sign up with example.com addresses; the verification tests turn this back on.
    monkeypatch.setattr(get_settings(), "verification_required", False)
    # No timed jobs behind a test's back, even one that starts the app.
    monkeypatch.setattr(get_settings(), "background_jobs", False)
    # A failed send is tried again after a pause; tests don't wait for it.
    monkeypatch.setattr(notification_service, "RETRY_DELAYS", (0, 0))
    yield
    get_settings.cache_clear()


@pytest.fixture(autouse=True)
def librarian_in():
    # The AI client's circuit breaker, the cached /status and the alert's rate limit are process-wide; each
    # test starts with the Librarian in.
    def clear():
        breaker.reset()
        trove_main._status = None
        notification_service._last_ai_alert = None
        notification_service._last_outbox_look = None
        checkouts_service.forget_shelf_sweep()

    clear()
    yield
    clear()


@pytest.fixture(autouse=True)
def numbered_first_question(monkeypatch):
    # The interview opens on one of a few fixed questions, at random. Tests number their questions, so here it is
    # always "Question 1?"; the tests of the openers themselves (test_instant_start.py) put the real ones back.
    monkeypatch.setattr(ahead, "pick", lambda: ahead.Opener("t", "Question 1?", "topic 0", "a test area"))
    # A skip on it goes to the interviewer, as on any question; test_instant_start.py tests the bank's own skips.
    monkeypatch.setattr(ahead, "after_skip", lambda shown: None)


@pytest.fixture(autouse=True)
def no_concepts_on_edit(monkeypatch):
    # Writing search concepts after a book changes is one more AI call, which would use up the scripted replies
    # other features' tests count on. Its own tests (test_search_usecases.py) turn it back on.
    monkeypatch.setattr(concepts, "ON_EDIT", False)


@pytest.fixture(scope="session")
async def mongo_database():
    settings = get_settings()
    uri = settings.trove_test_mongodb_uri or settings.mongodb_uri
    if not uri:
        pytest.skip("Set TROVE_TEST_MONGODB_URI (or MONGODB_URI in .env) to run database tests.")
    client = connect(uri)
    database = client[f"trove_test_{uuid4().hex[:12]}"]
    await setup_indexes(database, INDEX_SETUPS)
    yield database
    await client.drop_database(database.name)
    await client.close()


@pytest.fixture
async def database(mongo_database):
    """The test database, emptied after each test."""
    yield mongo_database
    for name in await mongo_database.list_collection_names():
        await mongo_database[name].delete_many({})


@pytest.fixture
def fake_claude():
    claude = FakeClaude(notes=[])
    app.dependency_overrides[get_claude] = lambda: claude
    yield claude
    app.dependency_overrides.pop(get_claude, None)


async def http_client():
    # The header the web app sends with every call (trove/auth/service.py, CSRF_HEADER).
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test", headers={CSRF_HEADER: "1"}
    ) as http:
        yield http


@pytest.fixture
async def client(database):
    """An HTTP client for the app, wired to the test database."""
    app.dependency_overrides[get_database] = lambda: database
    async for http in http_client():
        yield http
    app.dependency_overrides.pop(get_database, None)


@pytest.fixture
async def client_without_database():
    """An HTTP client for the app as it behaves while MongoDB is unreachable."""
    app.state.database = None
    app.state.database_ready = False
    async for http in http_client():
        yield http
