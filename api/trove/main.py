"""The FastAPI app. Adding a feature = include its router here and list its ensure_indexes."""

import logging
import secrets
import time
from typing import Literal

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from trove.ai.client import describe_ai, librarian_status
from trove.ai.scripted import ensure_scripted_allowed
from trove.auth import service as auth_service
from trove.auth.router import router as auth_router
from trove.auth.verify_router import router as verify_router
from trove.books import service as books_service
from trove.books.router import router as books_router
from trove.checkouts import service as checkouts_service
from trove.checkouts.router import router as checkouts_router
from trove.core.config import get_settings
from trove.core.database import make_lifespan
from trove.core.errors import register_error_handlers
from trove.discovery import service as discovery_service
from trove.discovery.router import router as discovery_router
from trove.interview import service as interview_service
from trove.interview.router import router as interview_router
from trove.meetings import service as meetings_service
from trove.meetings.router import router as meetings_router
from trove.messaging import service as messaging_service
from trove.messaging.router import router as messaging_router
from trove.notifications import service as notification_service
from trove.notifications.router import router as notifications_router

INDEX_SETUPS = [
    auth_service.ensure_indexes,
    notification_service.ensure_indexes,
    books_service.ensure_indexes,
    interview_service.ensure_indexes,
    checkouts_service.ensure_indexes,
    meetings_service.ensure_indexes,
    messaging_service.ensure_indexes,
    discovery_service.ensure_indexes,
]
ROUTERS = [
    auth_router,
    verify_router,
    notifications_router,
    books_router,
    interview_router,
    checkouts_router,
    meetings_router,
    messaging_router,
    discovery_router,
]

# Each must be safe to run twice over: notify_once and the outbox's lease see that no email goes out twice.
JOBS = [meetings_service.send_reminders, notification_service.send_due]

# The app won't start at all with canned AI replies anywhere but on a developer's machine.
ensure_scripted_allowed(get_settings())
# Uvicorn's own logger, so the line shows in the terminal beside its startup messages.
logging.getLogger("uvicorn.error").info(describe_ai(get_settings()))

app = FastAPI(title="Trove API", lifespan=make_lifespan(INDEX_SETUPS, JOBS))
register_error_handlers(app)
for router in ROUTERS:
    app.include_router(router)


logger = logging.getLogger("trove")


@app.middleware("http")
async def private_responses(request: Request, call_next):
    response = await call_next(request)
    # Almost every response is about a signed-in member, so nothing is cached by default. In production the
    # API is mounted under /api, so the path is compared without the mount. A response that says it is public
    # (the pictures in emails) keeps its own rule.
    path = request.url.path.removeprefix(request.scope.get("root_path", ""))
    public = response.headers.get("Cache-Control", "").startswith("public")
    if path not in {"/docs", "/openapi.json", "/redoc", "/status"} and not public:
        response.headers["Cache-Control"] = "no-store"
    return response


@app.middleware("http")
async def email_outbox(request: Request, call_next):
    """Requests keep failed emails moving: each process looks at the outbox at most once a minute, after a
    request, in the background (notifications.service.send_due_soon). JOBS also looks on a timer."""
    response = await call_next(request)
    database = getattr(request.app.state, "database", None)
    if database is not None and getattr(request.app.state, "database_ready", False):
        notification_service.send_due_soon(database)
    return response


REQUEST_ID_HEADER = "X-Request-Id"
# No 0/O or 1/I, so a member can read the last four aloud ("Ref. 7Q2X").
REQUEST_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
REQUEST_ID_LENGTH = 10


def new_request_id() -> str:
    return "".join(secrets.choice(REQUEST_ID_ALPHABET) for _ in range(REQUEST_ID_LENGTH))


@app.middleware("http")
async def request_ids(request: Request, call_next):
    """Every response carries X-Request-Id, and every 5xx is logged with it, so the reference a member quotes
    from the error page finds the log line. Never the request's body or query: only method and path."""
    request_id = new_request_id()
    request.state.request_id = request_id
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Unhandled error on %s %s [ref %s]", request.method, request.url.path, request_id)
        response = JSONResponse(status_code=500, content={"detail": "Something went wrong on our side."})
        response.headers["Cache-Control"] = "no-store"
    if response.status_code >= 500:
        logger.warning(
            "%s %s -> %d [ref %s]", request.method, request.url.path, response.status_code, request_id
        )
    response.headers[REQUEST_ID_HEADER] = request_id
    return response


@app.get("/health", tags=["Health"])
def health(request: Request) -> dict[str, bool]:
    """Is the API up, and is the database connected?"""
    return {"ok": True, "database": bool(request.app.state.database_ready)}


class StatusResponse(BaseModel):
    librarian: Literal["ok", "away"]


# /status is read by every visitor's search field and interview start, so its answer is kept this long.
STATUS_CACHE_SECONDS = 5.0
_status: tuple[float, StatusResponse] | None = None


@app.get("/status", response_model=StatusResponse, tags=["Health"])
def status(response: Response) -> StatusResponse:
    """Public. Whether the Librarian (the AI) can answer: "away" while AI calls are held back after a
    failure (credit, key, budget or an outage), or when no AI is set up. Cached for 5 seconds; never calls
    the AI itself, so the first real call after a hold ends finds out whether it's back."""
    global _status
    now = time.monotonic()
    if _status is None or now - _status[0] >= STATUS_CACHE_SECONDS:
        _status = (now, StatusResponse(librarian=librarian_status()))
    response.headers["Cache-Control"] = f"public, max-age={STATUS_CACHE_SECONDS:.0f}"
    return _status[1]
