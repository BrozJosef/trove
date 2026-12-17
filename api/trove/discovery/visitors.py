"""A signed-out visitor's Librarian searches (Josef, 2026-12-14): the real smart search, a few a day.

A search is one finished fresh answer, as for members (search.py, "count only the calls that finish"): the word match
while typing, a cached answer, a call dropped at the next key and the rerun after a refine question are all free.
The rerun is free only when this browser was really asked that question, and only once (`offer_refine`): a request
that merely carries a `question` is a search like any other.
Each browser gets `visitor_searches_per_day`, kept against a signed visitor cookie, and its day starts at its first
search. Two guards on the bill hold whatever the cookie says, since clearing cookies makes a new browser: one per
address and one across the site. Every count is the server's; the client only hears 429 once one is spent, and shows
the visitor the way to join.
"""

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi import HTTPException, Request, Response
from pymongo.asynchronous.database import AsyncDatabase

from trove.auth.service import client_address, cookie_is_secure
from trove.core.config import get_settings
from trove.discovery import instant
from trove.discovery.search import settings

COOKIE = "trove_visitor"
# Long enough to outlast many days of searches; the day itself is the ledger's, not the cookie's.
COOKIE_SECONDS = 60 * 60 * 24 * 365
DAY = timedelta(hours=24)
# Used only when EMAIL_LINK_SECRET is missing: visitor cookies then stop being recognised after a restart, which
# gives each browser a fresh day but leaves the address and site guards whole.
_FALLBACK_SECRET = secrets.token_hex(32)


def _signature(visitor: str) -> str:
    # The app's one signing secret, kept apart from email links by what is signed.
    secret = get_settings().email_link_secret or _FALLBACK_SECRET
    return hmac.new(secret.encode(), f"visitor:{visitor}".encode(), hashlib.sha256).hexdigest()[:32]


def visitor_of(request: Request) -> str | None:
    """The visitor's id from their cookie, or None for a missing or forged one."""
    visitor, _, signature = request.cookies.get(COOKIE, "").rpartition(".")
    if visitor and hmac.compare_digest(signature.encode(), _signature(visitor).encode()):
        return visitor
    return None


def new_visitor() -> str:
    return str(uuid4())


def set_visitor_cookie(response: Response, visitor: str) -> None:
    response.set_cookie(
        COOKIE,
        f"{visitor}.{_signature(visitor)}",
        max_age=COOKIE_SECONDS,
        path="/",
        secure=cookie_is_secure(),
        httponly=True,
        samesite="lax",
    )


def _address(request: Request) -> str:
    # The address as the attempt limits read it (TRUSTED_PROXY_HOPS); only a digest of it is kept.
    return hashlib.sha256(client_address(request).encode()).hexdigest()[:32]


def _ledgers(request: Request, visitor: str | None, *, rerun: bool) -> list[tuple[str, int]]:
    """Each count this search answers to, with its allowance. A refine rerun is free for the browser, but the bill's
    guards count every fresh call."""
    limits = settings()
    ledgers = [
        (f"address:{_address(request)}", limits["visitor_searches_per_address"]),
        ("site", limits["visitor_searches_site"]),
    ]
    if visitor and not rerun:
        ledgers.insert(0, (f"browser:{visitor}", limits["visitor_searches_per_day"]))
    return ledgers


async def visitor_wait(
    database: AsyncDatabase, request: Request, visitor: str | None, *, rerun: bool = False
) -> int | None:
    """Seconds until this visitor can search again, or None while they can: no count of theirs is spent."""
    now = datetime.now(UTC)
    ledgers = _ledgers(request, visitor, rerun=rerun)
    found = {
        doc["_id"]: doc
        async for doc in database.visitor_searches.find(
            {"_id": {"$in": [key for key, _ in ledgers]}, "expires_at": {"$gt": now}}
        )
    }
    spent = [found[key] for key, limit in ledgers if key in found and found[key]["count"] >= limit]
    if not spent:
        return None
    until = max(_aware(doc["expires_at"]) for doc in spent)
    return max(1, int((until - now).total_seconds()))


async def check_visitor_search(
    database: AsyncDatabase, request: Request, visitor: str | None, *, rerun: bool
) -> None:
    """Raise 429 once any of this visitor's counts is spent: the client then offers joining."""
    wait = await visitor_wait(database, request, visitor, rerun=rerun)
    if wait is not None:
        raise HTTPException(
            status_code=429,
            detail="Join Trove to keep searching.",
            headers={"Retry-After": str(wait)},
        )


async def count_visitor_search(
    database: AsyncDatabase, request: Request, visitor: str | None, *, rerun: bool
) -> None:
    """Count one finished fresh search on each of its ledgers. A ledger whose day is over starts a new one here,
    before the TTL index gets to it."""
    now = datetime.now(UTC)
    live = {"$gt": ["$expires_at", now]}
    for key, _ in _ledgers(request, visitor, rerun=rerun):
        await database.visitor_searches.update_one(
            {"_id": key},
            [
                {
                    "$set": {
                        "count": {"$cond": [live, {"$add": ["$count", 1]}, 1]},
                        "expires_at": {"$cond": [live, "$expires_at", now + DAY]},
                    }
                }
            ],
            upsert=True,
        )


def _refine_key(visitor: str, need: str, threads: list[str], question: str) -> str:
    # The need as the web app compares it (capitals, spaces and punctuation apart), with its threads and question.
    asked = "\n".join([" ".join(instant.words(need)), ";".join(sorted(threads)), " ".join(question.split())])
    return f"refine:{visitor}:{hashlib.sha256(asked.encode()).hexdigest()[:32]}"


async def offer_refine(
    database: AsyncDatabase, visitor: str, need: str, threads: list[str], question: str
) -> None:
    """This browser was asked `question` about this need: its answer is one free rerun. Asked again, a question
    already answered stays answered."""
    await database.visitor_searches.update_one(
        {"_id": _refine_key(visitor, need, threads, question)},
        {"$setOnInsert": {"used": False, "expires_at": datetime.now(UTC) + DAY}},
        upsert=True,
    )


async def has_free_rerun(
    database: AsyncDatabase, visitor: str, need: str, threads: list[str], question: str
) -> bool:
    found = await database.visitor_searches.find_one(
        {
            "_id": _refine_key(visitor, need, threads, question),
            "used": False,
            "expires_at": {"$gt": datetime.now(UTC)},
        }
    )
    return found is not None


async def use_free_rerun(
    database: AsyncDatabase, visitor: str, need: str, threads: list[str], question: str
) -> bool:
    """Spend the free rerun, or False when another request got there first: that one then counts."""
    done = await database.visitor_searches.update_one(
        {"_id": _refine_key(visitor, need, threads, question), "used": False}, {"$set": {"used": True}}
    )
    return done.modified_count == 1


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)
