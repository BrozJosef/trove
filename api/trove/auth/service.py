"""Sessions, password hashing and rate limits. Other features import `get_current_user` from here."""

import hashlib
import secrets
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, HTTPException, Request, Response, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from trove.auth.claims import ensure_claim_indexes
from trove.auth.models import (
    ContactDetailsResponse,
    ContactDetailsUpdate,
    CwruDetailsUpdate,
    MemberContextUpdate,
    UserResponse,
)
from trove.core.config import get_settings
from trove.core.database import get_database

# Signing in lasts about a month, so a new tab or an emailed link finds the member still signed in.
SESSION_SECONDS = 30 * 24 * 3600
# The web app's session: an HttpOnly cookie, out of reach of the page's scripts. The bearer token is still
# accepted, for the API docs, scripts and tests, and for browser tabs opened before the cookie existed.
bearer = HTTPBearer(auto_error=False, description="The access_token returned by POST /auth/login.")
SESSION_COOKIE = "trove_session"
# Over https the name carries the __Host- prefix, which browsers accept only on a Secure cookie for the
# exact host at path /: nothing on another subdomain can set or shadow it.
SECURE_SESSION_COOKIE = f"__Host-{SESSION_COOKIE}"
# Cookies go along with requests by themselves, so a request signed in by the cookie must also carry this
# header. A page on another site can't add it: a custom header needs a CORS preflight, and the API allows
# none. SameSite=Lax already keeps the cookie off other sites' POSTs; this covers old browsers and same-site
# pages that aren't Trove's.
CSRF_HEADER = "X-Trove-CSRF"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
password_hasher = PasswordHash.recommended()
# Unknown emails still run a password check, so response timing doesn't reveal which accounts exist.
DUMMY_HASH = password_hasher.hash("Not a real account password.")
USER_FIELDS = {
    "_id": 1,
    "first_name": 1,
    "last_name": 1,
    "email": 1,
    "email_notifications": 1,
    "time_zone": 1,
    "affiliations": 1,
    "founder": 1,
    "city": 1,
    "program": 1,
    "class_year": 1,
    "created_at": 1,
}


async def ensure_indexes(database: AsyncDatabase) -> None:
    # Unique indexes prevent duplicates even when requests arrive at the same moment.
    await database.users.create_index("email", unique=True, name="users_email_unique")
    await database.sessions.create_index("token_hash", unique=True, name="sessions_token_unique")
    await database.sessions.create_index("expires_at", expireAfterSeconds=0, name="sessions_expiry")
    await database.auth_attempts.create_index("expires_at", expireAfterSeconds=0, name="attempts_expiry")
    await ensure_claim_indexes(database)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def unauthorized() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail="Please sign in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def public_user(user: dict) -> UserResponse:
    return UserResponse(
        id=user["_id"],
        first_name=user["first_name"],
        last_name=user.get("last_name"),
        full_name=full_name(user),
        email=user["email"],
        email_notifications=user.get("email_notifications", True),
        affiliations=user.get("affiliations"),
        founder=user.get("founder"),
        city=user.get("city"),
        program=user.get("program"),
        class_year=user.get("class_year"),
        verified=user.get("verified", True),
        created_at=user["created_at"],
        time_zone=user.get("time_zone"),
    )


def cookie_is_secure() -> bool:
    """Secure wherever the site is served over https. Development on http://localhost can't keep a Secure
    cookie in every browser (Safari refuses it), so there it relaxes."""
    return get_settings().frontend_url.startswith("https://")


def session_cookie_name() -> str:
    return SECURE_SESSION_COOKIE if cookie_is_secure() else SESSION_COOKIE


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        session_cookie_name(),
        token,
        max_age=SESSION_SECONDS,
        path="/",
        secure=cookie_is_secure(),
        httponly=True,
        # Lax, not Strict: a member opening an emailed link arrives signed in.
        samesite="lax",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        session_cookie_name(), path="/", secure=cookie_is_secure(), httponly=True, samesite="lax"
    )


def require_csrf_header(request: Request) -> None:
    """Refuse a state-changing request that a page on another site could have sent."""
    if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != "1":
        raise HTTPException(status_code=403, detail="Please reload the page and try again.")


def find_session_token(request: Request, credentials: HTTPAuthorizationCredentials | None) -> str | None:
    """The session token this request carries, or None. A bearer token wins over the cookie."""
    if credentials is not None:
        token = credentials.credentials
    else:
        token = request.cookies.get(session_cookie_name())
        if token:
            require_csrf_header(request)
    return token if token and len(token) <= 256 else None


def get_session_token(
    request: Request, credentials: HTTPAuthorizationCredentials | None = Security(bearer)
) -> str:
    token = find_session_token(request, credentials)
    if token is None:
        raise unauthorized()
    return token


async def _user_of(database: AsyncDatabase, token: str) -> dict | None:
    # The session and its account in one database trip: this runs before every signed-in request.
    # The account is checked every time, even if the session has not expired yet.
    found = await (
        await database.sessions.aggregate(
            [
                {"$match": {"token_hash": token_digest(token), "expires_at": {"$gt": datetime.now(UTC)}}},
                {"$limit": 1},
                {
                    "$lookup": {
                        "from": "users",
                        "localField": "user_id",
                        "foreignField": "_id",
                        "pipeline": [{"$match": {"is_active": True}}, {"$project": USER_FIELDS}],
                        "as": "user",
                    }
                },
                {"$project": {"_id": 0, "user": 1}},
            ]
        )
    ).to_list()
    return found[0]["user"][0] if found and found[0]["user"] else None


async def get_current_user(
    token: str = Depends(get_session_token),
    database: AsyncDatabase = Depends(get_database),
) -> dict:
    """FastAPI dependency: the signed-in user's account document, or 401."""
    user = await _user_of(database, token)
    if user is None:
        raise unauthorized()
    return user


# Signed-out visitors can read the shelf and open books (docs/design/system.md, "Open browsing"). All of
# their reads share one limit per address: generous for a person, a brake on scraping. High enough for a
# classroom or a demo behind one campus address.
VISITOR_LIMIT = 1200
VISITOR_SECONDS = 300


async def get_reader(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Security(bearer),
    database: AsyncDatabase = Depends(get_database),
) -> dict | None:
    """FastAPI dependency for pages anyone may read: the signed-in user, or None for a visitor.

    A missing, expired or revoked session reads as a visitor rather than a 401, so a stale cookie never
    breaks a public page. Visitors are rate-limited by address; members are not.
    """
    token = find_session_token(request, credentials)
    user = await _user_of(database, token) if token else None
    if user is None:
        await limit_attempts(request, database, "visitor-read", limit=VISITOR_LIMIT, seconds=VISITOR_SECONDS)
    return user


async def create_session(database: AsyncDatabase, user_id: str) -> str:
    """Store a new session and return its bearer token. Only the token's hash is saved."""
    token = secrets.token_urlsafe(32)
    await database.sessions.insert_one(
        {
            "token_hash": token_digest(token),
            "user_id": user_id,
            "expires_at": datetime.now(UTC) + timedelta(seconds=SESSION_SECONDS),
        }
    )
    return token


def client_address(request: Request) -> str:
    """Who is calling, for attempt limits.

    X-Forwarded-For is a list that each proxy adds to on the right, and a caller can write anything on the
    left. So with N trusted proxies the address to believe is the Nth from the right, which only our own
    proxy wrote. With none (the default) the header is ignored.
    """
    hops = get_settings().trusted_proxy_hops
    forwarded = [
        part.strip() for part in request.headers.get("x-forwarded-for", "").split(",") if part.strip()
    ]
    if hops > 0 and len(forwarded) >= hops:
        return forwarded[-hops]
    return request.client.host if request.client else "unknown"


async def limit_attempts(request: Request, database: AsyncDatabase, action: str, limit: int, seconds: int):
    """A fixed-window limit per caller's address, kept in the database so it holds across workers and restarts."""
    allowed, expires_at = await count_attempt(database, f"{action}:{client_address(request)}", limit, seconds)
    if not allowed:
        raise too_many_attempts(expires_at)


async def forgive_attempt(request: Request, database: AsyncDatabase, action: str, seconds: int) -> None:
    """Take back the attempt `limit_attempts` counted, once it turned out right, so only failures add up: a
    classroom signs in from one campus address. Counted first and refunded, so guesses sent together can't
    all slip under the limit."""
    key, _ = _window(f"{action}:{client_address(request)}", seconds)
    await database.auth_attempts.update_one({"_id": key, "count": {"$gt": 0}}, {"$inc": {"count": -1}})


# Wrong passwords for one account, from anywhere, before it waits out the window: the per-address limit alone
# lets many addresses guess at one account. High enough that a member mistyping never meets it.
LOGIN_FAILURES_PER_ACCOUNT, LOGIN_FAILURE_SECONDS = 20, 900


def _window(subject: str, seconds: int) -> tuple[str, datetime]:
    window = int(datetime.now(UTC).timestamp()) // seconds
    return token_digest(f"{subject}:{window}"), datetime.fromtimestamp((window + 1) * seconds, UTC)


async def login_paused_until(database: AsyncDatabase, email: str) -> datetime | None:
    """When sign-in opens again for this account, if too many wrong passwords were tried for it."""
    key, expires_at = _window(f"login-failed:{email}", LOGIN_FAILURE_SECONDS)
    found = await database.auth_attempts.find_one({"_id": key}, {"count": 1})
    return expires_at if found and found["count"] >= LOGIN_FAILURES_PER_ACCOUNT else None


async def count_failed_login(database: AsyncDatabase, email: str) -> None:
    await count_attempt(database, f"login-failed:{email}", LOGIN_FAILURES_PER_ACCOUNT, LOGIN_FAILURE_SECONDS)


async def clear_failed_logins(database: AsyncDatabase, email: str) -> None:
    """Whoever just proved they own the address (a password reset) is not held up by someone else's guesses."""
    key, _ = _window(f"login-failed:{email}", LOGIN_FAILURE_SECONDS)
    await database.auth_attempts.delete_one({"_id": key})


def too_many_attempts(until: datetime) -> HTTPException:
    return HTTPException(
        status_code=429,
        detail="Too many attempts. Please try again later.",
        headers={"Retry-After": str(max(1, int((until - datetime.now(UTC)).total_seconds())))},
    )


async def count_attempt(
    database: AsyncDatabase, subject: str, limit: int, seconds: int
) -> tuple[bool, datetime]:
    """Count one attempt at `subject` in this fixed window. Whether it is within `limit`, and when the window
    ends. Only a hash of the subject is stored, so an email used as one isn't kept in the clear."""
    key, expires_at = _window(subject, seconds)
    try:
        attempt = await database.auth_attempts.find_one_and_update(
            {"_id": key},
            {"$inc": {"count": 1}, "$setOnInsert": {"expires_at": expires_at}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError:
        # Another worker created this exact counter at the same moment.
        attempt = await database.auth_attempts.find_one_and_update(
            {"_id": key},
            {"$inc": {"count": 1}},
            return_document=ReturnDocument.AFTER,
        )
    return attempt["count"] <= limit, expires_at


def full_name(user: dict) -> str:
    """First and last name. Accounts made before last names were collected have only a first name."""
    return " ".join(part for part in (user.get("first_name"), user.get("last_name")) if part)


async def full_names_of(database: AsyncDatabase, user_ids: list[str]) -> dict[str, str]:
    """The full name of each active account among `user_ids`, by id. Books show these (trove.md §3)."""
    users = database.users.find(
        {"_id": {"$in": user_ids}, "is_active": True}, {"first_name": 1, "last_name": 1}
    )
    return {user["_id"]: full_name(user) async for user in users}


async def cwru_lines_of(database: AsyncDatabase, user_ids: list[str]) -> dict[str, dict]:
    """Contract: the CWRU line on each active author's plate, "Program · 2027" or whichever of the two they gave, by
    id; authors who gave neither are left out. `verified` is False for everyone: nothing checks a member's program or
    year yet (sign-up confirms only an email address, and nothing is inferred from it: trove.md §9.2)."""
    users = database.users.find(
        {
            "_id": {"$in": user_ids},
            "is_active": True,
            "$or": [{"program": {"$ne": None}}, {"class_year": {"$ne": None}}],
        },
        {"program": 1, "class_year": 1},
    )
    lines = {}
    async for user in users:
        parts = [str(part) for part in (user.get("program"), user.get("class_year")) if part]
        if parts:
            lines[user["_id"]] = {"line": " \u00b7 ".join(parts), "verified": False}
    return lines


async def active_member_names(database: AsyncDatabase) -> list[str]:
    """Every active member's full name, for the unclaimed-book seeder's dry run to warn about a likely match."""
    users = database.users.find({"is_active": True}, {"first_name": 1, "last_name": 1})
    return [full_name(user) async for user in users]


async def user_id_by_email(database: AsyncDatabase, email: str) -> str | None:
    """For development scripts that take a member's email."""
    user = await database.users.find_one({"email": email.strip().lower()}, {"_id": 1})
    return user["_id"] if user else None


async def email_recipient(database: AsyncDatabase, user_id: str) -> dict | None:
    """The active account's email address and email preference, for the notifications feature."""
    return await database.users.find_one(
        {"_id": user_id, "is_active": True}, {"email": 1, "email_notifications": 1}
    )


async def set_email_notifications(database: AsyncDatabase, user_id: str, enabled: bool) -> None:
    await database.users.update_one({"_id": user_id}, {"$set": {"email_notifications": enabled}})


async def set_time_zone(database: AsyncDatabase, user_id: str, time_zone: str) -> None:
    await database.users.update_one({"_id": user_id}, {"$set": {"time_zone": time_zone}})


DEFAULT_TIME_ZONE = "America/New_York"


async def time_zone_of(database: AsyncDatabase, user_id: str) -> ZoneInfo:
    """Contract: the zone to show this member times in anything rendered on the server, such as emails.
    Cleveland time (DEFAULT_TIME_ZONE, Josef 2026-12-07) until the web has sent their browser's zone."""
    user = await database.users.find_one({"_id": user_id}, {"time_zone": 1})
    try:
        return ZoneInfo((user or {}).get("time_zone") or DEFAULT_TIME_ZONE)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo(DEFAULT_TIME_ZONE)


async def set_member_context(database: AsyncDatabase, user_id: str, context: MemberContextUpdate) -> dict:
    """Save member-supplied context without inferring it from the email address."""
    changes = context.model_dump(exclude_none=True)
    await database.users.update_one({"_id": user_id}, {"$set": changes})
    return changes


async def set_cwru_details(database: AsyncDatabase, user_id: str, details: CwruDetailsUpdate) -> dict:
    """Save the member's city, program and class year as given; an empty one is removed."""
    changes = details.model_dump()
    kept = {key: value for key, value in changes.items() if value is not None}
    gone = {key: "" for key, value in changes.items() if value is None}
    await database.users.update_one(
        {"_id": user_id}, {"$set": kept, "$unset": gone} if gone else {"$set": kept}
    )
    return changes


async def cwru_details_of(database: AsyncDatabase, user_id: str) -> dict:
    """Contract: the member's city, program and class year, each None until given."""
    user = await database.users.find_one({"_id": user_id}, {"city": 1, "program": 1, "class_year": 1}) or {}
    return {key: user.get(key) for key in ("city", "program", "class_year")}


async def first_name_of(database: AsyncDatabase, user_id: str) -> str | None:
    """The active account's first name, for greetings. Books show full names (trove.md §9.1)."""
    user = await database.users.find_one({"_id": user_id, "is_active": True}, {"first_name": 1})
    return user["first_name"] if user else None


async def contact_details_of(database: AsyncDatabase, user_id: str) -> ContactDetailsResponse | None:
    """What this member chose to share once an author says yes: their email, plus a LinkedIn link
    and a phone number if they added them. `None` if there is no active account.

    Call this only after an accepted checkout (trove.md §9.1). Contact details never appear on a
    book, on the shelf, or before a yes.
    """
    return (await contact_details_of_many(database, [user_id])).get(user_id)


async def contact_details_of_many(
    database: AsyncDatabase, user_ids: list[str]
) -> dict[str, ContactDetailsResponse]:
    """`contact_details_of` for several members in one database trip, by id. Same rule: only after a yes."""
    users = database.users.find({"_id": {"$in": user_ids}, "is_active": True}, {"email": 1, "contact": 1})
    found: dict[str, ContactDetailsResponse] = {}
    async for user in users:
        contact = user.get("contact") or {}
        found[user["_id"]] = ContactDetailsResponse(
            email=user["email"], linkedin_url=contact.get("linkedin_url"), phone=contact.get("phone")
        )
    return found


async def set_contact_details(database: AsyncDatabase, user_id: str, details: ContactDetailsUpdate) -> None:
    contact = {key: value for key, value in details.model_dump().items() if value is not None}
    await database.users.update_one({"_id": user_id}, {"$set": {"contact": contact}})


# Other features clean up their own data when an account is deleted (CONTRIBUTING.md: a feature only
# touches its own collections). Each owner registers a function from its own service module, for
# example books removes the member's book. A hook is called with the database and the member's id.
DeletionHook = Callable[[AsyncDatabase, str], Awaitable[None]]
deletion_hooks: list[DeletionHook] = []


def on_account_deleted(hook: DeletionHook) -> DeletionHook:
    """Register a cleanup that runs, before the account goes, when a member deletes their account."""
    deletion_hooks.append(hook)
    return hook


async def delete_account(database: AsyncDatabase, user_id: str) -> None:
    """Remove the account and everything auth keeps about it. Other features' hooks run first, so a
    failing hook leaves the account in place and the member can try again."""
    for hook in deletion_hooks:
        await hook(database, user_id)
    await database.sessions.delete_many({"user_id": user_id})
    await database.users.delete_one({"_id": user_id})
