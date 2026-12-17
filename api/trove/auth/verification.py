"""Proving an email address is the member's (docs/trove.md §9.2).

Anyone can sign up with any address (2026-12-05) and gets a 6-digit code there. Accounts made before
verification existed count as verified.
"""

import hmac
import secrets
from datetime import UTC, datetime, timedelta

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from starlette.concurrency import run_in_threadpool

from trove.auth.service import count_attempt, password_hasher, token_digest

CODE_MINUTES = 15
MAX_ATTEMPTS = 5
RESEND_SECONDS = 60
# However many addresses ask (sign-up again, or "send a new code"), one inbox gets at most this many codes an hour.
CODES_PER_EMAIL = 5
CODES_PER_EMAIL_SECONDS = 3600
# What Join asked, as sign-up stored it: on a contested account it may be a stranger's, and program and class year
# print on the book, so it goes with their password. (`role` is no longer asked; it is still cleared if stored.)
SIGNUP_ANSWERS = dict.fromkeys(("role", "affiliations", "program", "class_year", "city"), "")


def is_verified(user: dict) -> bool:
    return user.get("verified", True)


def code_digest(user_id: str, code: str) -> str:
    return token_digest(f"{user_id}:{code}")


def new_verification(user_id: str, now: datetime) -> tuple[str, dict]:
    """A fresh code and the record to store for it. Only a hash of the code is kept."""
    code = f"{secrets.randbelow(10**6):06d}"
    record = {
        "code_hash": code_digest(user_id, code),
        "expires_at": now + timedelta(minutes=CODE_MINUTES),
        "sent_at": now,
        "attempts": 0,
    }
    return code, record


async def resend_code(database: AsyncDatabase, email: str, now: datetime) -> tuple[str, str] | None:
    """A new code for an unverified account, unless one was sent in the last minute.

    Returns (user_id, code), or None when there is nothing to send. The caller answers the same
    either way, so nobody can use this to find out which emails have accounts.
    """
    user = await database.users.find_one(
        {"email": email, "verified": False, "is_active": True}, {"_id": 1, "verification.sent_at": 1}
    )
    if user is None:
        return None
    sent_at = (user.get("verification") or {}).get("sent_at")
    if sent_at is not None and _aware(sent_at) > now - timedelta(seconds=RESEND_SECONDS):
        return None
    allowed, _ = await count_attempt(database, f"codes:{email}", CODES_PER_EMAIL, CODES_PER_EMAIL_SECONDS)
    if not allowed:
        return None
    code, record = new_verification(user["_id"], now)
    sent = await database.users.update_one(
        {
            "_id": user["_id"],
            "verified": False,
            "$or": [
                {"verification.sent_at": {"$lte": now - timedelta(seconds=RESEND_SECONDS)}},
                {"verification": None},
            ],
        },
        {"$set": {"verification": record}},
    )
    return (user["_id"], code) if sent.modified_count else None


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


async def sign_up_again(
    database: AsyncDatabase, email: str, password: str, now: datetime
) -> tuple[str, str] | None:
    """Someone signed up with the address of an account still waiting for its code. Nothing they sent is kept:
    not the password, not the names. A new code goes to the address (as /auth/verify/resend would), and if
    their password isn't the one the account was made with, the account is marked contested, so whoever proves
    the address with the code must choose a new password (check_code). Returns (user_id, code) to send, or None.

    Without that mark, whoever signed up first with someone else's address would keep their password on it
    once the real owner verified it."""
    user = await database.users.find_one(
        {"email": email, "verified": False, "is_active": True}, {"_id": 1, "password_hash": 1}
    )
    if user is None:
        return None
    stored = user.get("password_hash")
    same = bool(stored) and await run_in_threadpool(password_hasher.verify, password, stored)
    if not same:
        await database.users.update_one(
            {"_id": user["_id"], "verified": False}, {"$set": {"contested": True}}
        )
    return await resend_code(database, email, now)


async def check_code(
    database: AsyncDatabase, email: str, code: str, now: datetime
) -> tuple[str, bool] | None:
    """Verify the account if the code is right. Every try counts; after 5 wrong ones the code is dead
    until a new one is sent. Returns (user_id, password_dropped), or None. The code is checked against the one account it
    was sent for (its hash is bound to that account's id). On a contested account the password set at sign-up
    is dropped: the person verifying is signed in, and sets their own password with a reset."""
    user = await database.users.find_one_and_update(
        {
            "email": email,
            "verified": False,
            "is_active": True,
            "verification.expires_at": {"$gt": now},
            "verification.attempts": {"$lt": MAX_ATTEMPTS},
        },
        {"$inc": {"verification.attempts": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if user is None or not hmac.compare_digest(
        user["verification"]["code_hash"], code_digest(user["_id"], code)
    ):
        return None
    contested = user.get("contested")
    dropped = {"password_hash": "", "contested": "", **SIGNUP_ANSWERS} if contested else {"contested": ""}
    await database.users.update_one(
        {"_id": user["_id"]}, {"$set": {"verified": True}, "$unset": {"verification": "", **dropped}}
    )
    return user["_id"], "password_hash" in dropped


# Password resets use the same kind of code, kept apart from the sign-up one so asking for a reset
# never replaces a code someone is about to enter at /auth/verify.


def reset_digest(user_id: str, code: str) -> str:
    return token_digest(f"reset:{user_id}:{code}")


async def start_password_reset(database: AsyncDatabase, email: str, now: datetime) -> tuple[str, str] | None:
    """A reset code for an active account, unless one was sent in the last minute or the inbox has had its
    codes for this hour.

    Returns (user_id, code), or None when there is nothing to send; the caller answers the same either way.
    """
    user = await database.users.find_one(
        {"email": email, "is_active": True}, {"_id": 1, "password_reset.sent_at": 1}
    )
    if user is None:
        return None
    sent_at = (user.get("password_reset") or {}).get("sent_at")
    if sent_at is not None and _aware(sent_at) > now - timedelta(seconds=RESEND_SECONDS):
        return None
    # Its own count: sign-up codes don't use up the reset ones.
    allowed, _ = await count_attempt(
        database, f"reset-codes:{email}", CODES_PER_EMAIL, CODES_PER_EMAIL_SECONDS
    )
    if not allowed:
        return None
    code, record = new_verification(user["_id"], now)
    record["code_hash"] = reset_digest(user["_id"], code)
    sent = await database.users.update_one(
        {
            "_id": user["_id"],
            "$or": [
                {"password_reset.sent_at": {"$lte": now - timedelta(seconds=RESEND_SECONDS)}},
                {"password_reset": None},
            ],
        },
        {"$set": {"password_reset": record}},
    )
    return (user["_id"], code) if sent.modified_count else None


async def check_reset_code(database: AsyncDatabase, email: str, code: str, now: datetime) -> str | None:
    """Use up the reset code if it's right; every try counts, and 5 wrong ones end it. Returns the user's id."""
    user = await database.users.find_one_and_update(
        {
            "email": email,
            "is_active": True,
            "password_reset.expires_at": {"$gt": now},
            "password_reset.attempts": {"$lt": MAX_ATTEMPTS},
        },
        {"$inc": {"password_reset.attempts": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if user is None:
        return None
    digest = user["password_reset"]["code_hash"]
    if not hmac.compare_digest(digest, reset_digest(user["_id"], code)):
        return None
    # Matching on the hash makes the code single-use even if two right guesses arrive together.
    used = await database.users.update_one(
        {"_id": user["_id"], "password_reset.code_hash": digest}, {"$unset": {"password_reset": ""}}
    )
    return user["_id"] if used.modified_count else None
