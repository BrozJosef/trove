"""The checkout rules (docs/trove.md §6) and the contract functions other features call."""

import asyncio
import json
import logging
import time
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from anthropic import APIError, transform_schema
from pydantic import BaseModel, ValidationError
from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from trove.ai.client import Claude, ClaudeRefused, text_of
from trove.ai.prompts import load_prompt
from trove.ai.scripted import ScriptedClaude
from trove.auth.service import first_name_of, full_names_of, on_account_deleted
from trove.books.service import can_be_checked_out, get_public_book, has_finished_book
from trove.checkouts import ends
from trove.checkouts.ends import ACCOUNT_DELETED, REPORTED

logger = logging.getLogger(__name__)

OPEN_LIMIT = 3  # open checkouts per reader
ANSWER_DAYS = 7  # an unanswered checkout closes quietly after this
ASK_DAYS_WITHOUT_TIME = 14  # "Did you meet?" is asked this long after the yes if no time was confirmed
RETURN_DAYS = (
    7  # an unanswered "Did you meet?" returns the copy this long after the meeting (Josef, 2026-12-07)
)
NOTICE_DAYS = 14  # "this checkout was closed" stays on the index until dismissed, or this long at most

REQUESTED = "requested"
ACCEPTED = "accepted"
DECLINED = "declined"
CANCELLED = "cancelled"
EXPIRED = "expired"
RETURNED = "returned"  # the reading is over: "Did you meet?" was answered, or nobody answered (C4)

# "Did you meet?" answers (docs/trove.md §8). Private: nobody is ever shown another person's answer.
MET = "met"
NOT_YET = "not_yet"
DIDNT = "no"
FINAL_ANSWERS = (MET, DIDNT)

# Why a checkout closed, when it wasn't the usual way (`closed_reason`; absent means the status says it all):
# ends.ACCOUNT_DELETED, the other person deleted their account; ends.REPORTED, a report cancelled it or a block.

# An unclaimed or a sample book can be read but not checked out (books.models.can_be_checked_out). One answer that
# fits both on every route: checking out, the start note and for-book.
CANT_CHECK_OUT = "This book can\u2019t be checked out."
# Shown for every refusal that would otherwise tell the reader about copies, declines or expiries.
UNAVAILABLE = "This book isn\u2019t available right now."
# A reader finishes their own book before checking one out (Josef, 2026-12-08, reversing 2026-12-06); browsing
# needs no book. Finished means put on the shelf: a book taken down since still counts, a draft doesn't. Only new
# checkouts are refused: one already made stays as it is if the reader's book is later deleted.
NEEDS_OWN_BOOK = "Finish your own book before you check one out."
NEEDS_OWN_BOOK_CODE = "needs_own_book"
NEWEST_FIRST = [("created_at", DESCENDING), ("_id", DESCENDING)]
LIST_LIMIT = 100


class CheckoutRefused(Exception):
    """A rule stops this action. The router turns it into an HTTP error with this status and message."""

    def __init__(self, status_code: int, detail: str, code: str | None = None):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        # For a refusal the web routes on (NEEDS_OWN_BOOK_CODE).
        self.code = code


def refusal_error(refusal: str) -> CheckoutRefused:
    """The 409 for a reason `_refusal` gave."""
    return CheckoutRefused(409, refusal, NEEDS_OWN_BOOK_CODE if refusal == NEEDS_OWN_BOOK else None)


async def ensure_indexes(database: AsyncDatabase) -> None:
    # `open` is true while a checkout is requested or accepted. One open checkout per reader and book,
    # even if two arrive at the same moment.
    await database.checkouts.create_index(
        [("reader_id", 1), ("book_id", 1)],
        unique=True,
        partialFilterExpression={"open": True},
        name="checkouts_one_open_per_reader_and_book",
    )
    await database.checkouts.create_index([("reader_id", 1), *NEWEST_FIRST], name="checkouts_reader")
    await database.checkouts.create_index([("author_id", 1), *NEWEST_FIRST], name="checkouts_author")
    await database.checkouts.create_index([("book_id", 1), ("open", 1)], name="checkouts_book_open")
    await database.checkouts.create_index([("status", 1), ("expires_at", 1)], name="checkouts_expiry")
    await database.checkouts.create_index([("status", 1), ("answered_at", 1)], name="checkouts_readings")
    # An author's block on a reader: one per pair (Report a problem, docs/trove.md §6).
    await database.checkout_blocks.create_index(
        [("author_id", 1), ("reader_id", 1)], unique=True, name="checkout_blocks_pair"
    )
    await database.checkout_reports.create_index("checkout_id", name="checkout_reports_checkout")
    # Reports between two members, either way round (reported_between, reported_pairs), read on every Checkouts
    # page and every book's checkout state: each side of their `$or` has its own index instead of a full scan.
    await database.checkout_reports.create_index(
        [("reporter_id", 1), ("other_id", 1)], name="checkout_reports_reporter"
    )
    await database.checkout_reports.create_index(
        [("other_id", 1), ("reporter_id", 1)], name="checkout_reports_other"
    )


async def close_expired(database: AsyncDatabase) -> None:
    """Close unanswered checkouts past their time. Run before every read, so nobody needs a background job."""
    await database.checkouts.update_many(
        {"status": REQUESTED, "expires_at": {"$lte": datetime.now(UTC)}},
        # Closed when it expired, not when someone next looked, so the 30-day wait starts on time.
        [
            {
                "$set": {
                    "status": EXPIRED,
                    "open": False,
                    "closed_at": "$expires_at",
                    "updated_at": "$expires_at",
                }
            }
        ],
    )


def as_utc(value: datetime) -> datetime:
    # MongoDB hands back naive datetimes; they are always UTC.
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _key(user_id: str) -> str:
    # Member ids become field names under `answers`. They are UUIDs; refuse anything MongoDB would read
    # as a path or an operator.
    if not user_id or "." in user_id or "$" in user_id:
        raise ValueError("Unexpected member id.")
    return user_id


def _due(checkout: dict, meeting: dict | None) -> datetime:
    # Imported here because meetings imports this module; a top-level import would be circular.
    from trove.meetings.models import SLOT_MINUTES

    if meeting and meeting.get("start"):
        return as_utc(meeting["start"]) + timedelta(minutes=SLOT_MINUTES)
    return as_utc(checkout["answered_at"]) + timedelta(days=ASK_DAYS_WITHOUT_TIME)


async def question_due_at(database: AsyncDatabase, checkout: dict) -> datetime:
    """When "Did you meet?" is asked: once the confirmed meeting is over, or 14 days after the yes."""
    from trove.meetings.service import get_meeting

    return _due(checkout, await get_meeting(database, checkout["_id"]))


async def meetings_of(database: AsyncDatabase, checkouts: list[dict]) -> dict[str, dict]:
    """The meeting of each answered checkout that has one, by checkout id (`start`, `times`, `stretches`), in at most one
    trip."""
    from trove.meetings.service import meetings_by_checkout

    ids = [checkout["_id"] for checkout in checkouts if checkout.get("answered_at")]
    return await meetings_by_checkout(database, ids) if ids else {}


def due_times(checkouts: list[dict], meetings: dict[str, dict]) -> dict[str, datetime]:
    """`question_due_at` for each answered checkout, by id, from meetings already read with `meetings_of`."""
    return {
        checkout["_id"]: _due(checkout, meetings.get(checkout["_id"]))
        for checkout in checkouts
        if checkout.get("answered_at")
    }


async def question_due_times(database: AsyncDatabase, checkouts: list[dict]) -> dict[str, datetime]:
    """`question_due_at` for each accepted or returned checkout, by id, in at most one database trip."""
    return due_times(checkouts, await meetings_of(database, checkouts))


def is_past_meet(checkout: dict) -> bool:
    """Someone said they met and nobody said they didn't (docs/trove.md §8)."""
    answers = [entry["answer"] for entry in (checkout.get("answers") or {}).values()]
    return checkout["status"] == RETURNED and MET in answers and DIDNT not in answers


async def return_overdue(database: AsyncDatabase, scope: dict) -> None:
    """Return the copy of accepted checkouts in `scope` whose "Did you meet?" went unanswered for RETURN_DAYS
    after its meeting.

    Run before reads, like `close_expired`, so nobody needs a background job. Not a Past meet.
    """
    now = datetime.now(UTC)
    # The question is never asked before the yes, so only yeses at least 14 days old can be overdue.
    candidates = await database.checkouts.find(
        {**scope, "status": ACCEPTED, "answered_at": {"$lte": now - timedelta(days=RETURN_DAYS)}}
    ).to_list()
    due = await question_due_times(database, candidates)
    for checkout in candidates:
        returned_at = due[checkout["_id"]] + timedelta(days=RETURN_DAYS)
        if returned_at <= now:
            await database.checkouts.update_one(
                {"_id": checkout["_id"], "status": ACCEPTED},
                {
                    "$set": {
                        "status": RETURNED,
                        "open": False,
                        "met": False,
                        "returned_by": "no_answer",
                        "returned_at": returned_at,
                        "updated_at": now,
                    }
                },
            )


async def _refresh(database: AsyncDatabase, scope: dict) -> None:
    """Bring checkouts in `scope` up to date before reading them: expiries and overdue returns."""
    # Independent (unanswered vs accepted checkouts), so both go to the database at once.
    await asyncio.gather(close_expired(database), return_overdue(database, scope))


# The shelf is the hottest read, so it brings checkouts up to date at most this often per process (speed pass,
# 2026-12-08) rather than writing on every read. Its count of copies out doesn't wait for it: an expired request
# never holds a copy (fully_checked_out). Every other read still brings its own checkouts up to date first.
SHELF_SWEEP_SECONDS = 60
_shelf_swept_at: float | None = None


async def _sweep_for_shelf(database: AsyncDatabase) -> None:
    global _shelf_swept_at
    now = time.monotonic()
    if _shelf_swept_at is not None and now - _shelf_swept_at < SHELF_SWEEP_SECONDS:
        return
    # Claimed before the writes, so shelf reads arriving meanwhile don't sweep again.
    _shelf_swept_at = now
    await _refresh(database, {})


def forget_shelf_sweep() -> None:
    """For tests: the next shelf read sweeps again."""
    global _shelf_swept_at
    _shelf_swept_at = None


async def _open_count(database: AsyncDatabase, field: str, value: str) -> int:
    return await database.checkouts.count_documents({field: value, "open": True})


async def check_out(database: AsyncDatabase, *, reader_id: str, book_id: str, card: str) -> dict:
    """Check out a book with a reader card. Raises CheckoutRefused if a rule stops it, among them a reader
    without a book of their own on the shelf (NEEDS_OWN_BOOK)."""
    await _refresh(database, {"$or": [{"reader_id": reader_id}, {"book_id": book_id}]})
    book = await get_public_book(database, book_id)
    if book is None:
        raise CheckoutRefused(404, UNAVAILABLE)
    if book["author_id"] == reader_id:
        raise CheckoutRefused(409, "This is your own book.")
    if not can_be_checked_out(book):
        raise CheckoutRefused(409, CANT_CHECK_OUT)
    if await database.checkouts.find_one(
        {"reader_id": reader_id, "book_id": book_id, "open": True}, {"_id": 1}
    ):
        raise CheckoutRefused(409, "You\u2019ve already checked out this book.")

    now = datetime.now(UTC)
    before = await _earlier(database, reader_id, book_id)
    refusal = await _refusal(database, reader_id, book, before, now)
    if refusal:
        raise refusal_error(refusal)

    checkout = {
        "_id": str(uuid4()),
        "book_id": book_id,
        "author_id": book["author_id"],
        "reader_id": reader_id,
        # Kept so the checkout still reads well if the book changes or leaves the shelf.
        "book_title": book["title"],
        "author_name": book["author_name"],
        # The reader card. Stored as `message`, its name from before the card, so every checkout reads alike.
        "message": card,
        "status": REQUESTED,
        "open": True,
        "created_at": now,
        "updated_at": now,
        "expires_at": now + timedelta(days=ANSWER_DAYS),
    }
    if before:
        # Check out again: the same page and conversation, under a "New checkout" rule (board F7).
        checkout["thread_id"] = thread_of(before[0])
        checkout["previous_id"] = before[0]["_id"]
    try:
        await database.checkouts.insert_one(checkout)
    except DuplicateKeyError:
        raise CheckoutRefused(409, "You\u2019ve already checked out this book.") from None

    # Check the limits again now that it's saved, so two checkouts at the same moment can't both slip
    # past them. If both lose, the reader just tries again.
    over_reader = await _open_count(database, "reader_id", reader_id) > OPEN_LIMIT
    over_copies = await _open_count(database, "book_id", book_id) > book["copies"]
    if over_reader or over_copies:
        await database.checkouts.delete_one({"_id": checkout["_id"]})
        raise CheckoutRefused(409, TOO_MANY if over_reader else UNAVAILABLE)
    if before:
        await database.checkouts.update_one(
            {"_id": before[0]["_id"]}, {"$set": {"superseded_by": checkout["_id"]}}
        )
    return checkout


async def _earlier(database: AsyncDatabase, reader_id: str, book_id: str) -> list[dict]:
    """This reader's earlier checkouts of this book, newest first."""
    return (
        await database.checkouts.find(
            {"reader_id": reader_id, "book_id": book_id, "closed_reason": {"$ne": ACCOUNT_DELETED}}
        )
        .sort(NEWEST_FIRST)
        .to_list(LIST_LIMIT)
    )


async def _refusal(
    database: AsyncDatabase, reader_id: str, book: dict, before: list[dict], now: datetime
) -> str | None:
    """Why this reader can't check out this book now (no book of their own, S5 or S6), or None. Open checkouts
    of it are the caller's."""
    # First, as the one reason the reader can do something about right away.
    if not await has_finished_book(database, reader_id):
        return NEEDS_OWN_BOOK
    # The ends table (ends.py) says when each earlier checkout lets the reader back. A blocked reader, or one
    # of two people with a report between them, sees what any turned-away reader sees, and is never told why.
    turned_away = any((ends.check_out_again_from(old) or now) > now for old in before)
    if (
        turned_away
        or await is_blocked(database, author_id=book["author_id"], reader_id=reader_id)
        or await reported_between(database, reader_id, book["author_id"])
    ):
        return UNAVAILABLE
    if await _open_count(database, "reader_id", reader_id) >= OPEN_LIMIT:
        return TOO_MANY
    if await _open_count(database, "book_id", book["_id"]) >= book["copies"]:
        return UNAVAILABLE
    return None


async def opening(database: AsyncDatabase, reader_id: str, book_id: str) -> tuple[dict | None, str | None]:
    """What pressing Check out on this book opens: (this reader's latest checkout of it, so its page and
    conversation continue, or None; why a new one can't start now, or None). Raises CheckoutRefused for a
    book that can never be checked out by them."""
    await _refresh(database, {"$or": [{"reader_id": reader_id}, {"book_id": book_id}]})
    book, _ = await card_book(database, book_id, reader_id)
    before = await _earlier(database, reader_id, book_id)
    latest = before[0] if before else None
    if latest and latest.get("open"):
        return latest, None
    return latest, await _refusal(database, reader_id, book, before, datetime.now(UTC))


def thread_of(checkout: dict) -> str:
    """The conversation this checkout belongs to: its own, or, after Check out again, the first checkout's."""
    return checkout.get("thread_id") or checkout["_id"]


async def thread_checkouts(database: AsyncDatabase, thread_id: str) -> list[dict]:
    """Contract: every checkout in one conversation, oldest first. For messaging's thread and the start note."""
    found = database.checkouts.find({"$or": [{"_id": thread_id}, {"thread_id": thread_id}]})
    return sorted(await found.to_list(LIST_LIMIT), key=lambda c: (as_utc(c["created_at"]), c["_id"]))


async def newest_of(database: AsyncDatabase, checkout_id: str, user_id: str) -> dict | None:
    """For one checkout's page: the newest checkout of its conversation, if this member is on it and it isn't
    gone with an account. None otherwise."""
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if checkout is None or checkout.get("closed_reason") == ACCOUNT_DELETED:
        return None
    if checkout.get("superseded_by"):
        newest = (await thread_checkouts(database, thread_of(checkout)))[-1]
        checkout = await get_checkout_for(database, newest["_id"], user_id) or checkout
    return checkout


async def latest_checkout_of_book(database: AsyncDatabase, reader_id: str, book_id: str) -> dict | None:
    """This reader's latest checkout of this book, if any, so Check out on the book opens its page."""
    await _refresh(database, {"reader_id": reader_id, "book_id": book_id})
    return await database.checkouts.find_one(
        {"reader_id": reader_id, "book_id": book_id, "closed_reason": {"$ne": ACCOUNT_DELETED}},
        sort=NEWEST_FIRST,
    )


def check_out_again_from(checkout: dict) -> datetime | None:
    """For the reader's end card: when Check out again appears (None while open; ends.NEVER for never). A
    report between the two isn't counted here: `again_view` adds it."""
    return ends.check_out_again_from(checkout)


async def reported_between(database: AsyncDatabase, one: str, other: str) -> bool:
    """Whether either of these two members ever reported the other. Then neither can check out the other's
    book again (Josef, 2026-12-07), unless the author lifted hers with an unblock (`unblock`)."""
    return (
        await database.checkout_reports.find_one(
            {
                "$or": [{"reporter_id": one, "other_id": other}, {"reporter_id": other, "other_id": one}],
                "lifted_at": None,
            },
            {"_id": 1},
        )
        is not None
    )


# Board S5: "You have three checkouts open."
TOO_MANY = "You have three checkouts open."


async def get_checkout(database: AsyncDatabase, checkout_id: str) -> dict | None:
    """The checkout by id, whoever is asking. Only for the app acting on its own, like messaging's notes;
    anything done for a member goes through `get_checkout_for`."""
    await _refresh(database, {"_id": checkout_id})
    return await database.checkouts.find_one({"_id": checkout_id})


async def get_checkout_for(database: AsyncDatabase, checkout_id: str, user_id: str) -> dict | None:
    """The checkout if this user is its reader or author, else None. For messaging and meetings."""
    await _refresh(database, {"_id": checkout_id})
    return await database.checkouts.find_one(
        {"_id": checkout_id, "$or": [{"reader_id": user_id}, {"author_id": user_id}]}
    )


async def _close_requested(
    database: AsyncDatabase, checkout_id: str, owner: dict, changes: dict
) -> dict | None:
    """Move a still-unanswered checkout on. Raises CheckoutRefused if it's missing or already answered."""
    await close_expired(database)
    now = datetime.now(UTC)
    updated = await database.checkouts.find_one_and_update(
        {"_id": checkout_id, "status": REQUESTED, **owner},
        {"$set": {**changes, "updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is not None:
        return updated
    if await database.checkouts.find_one({"_id": checkout_id, **owner}, {"_id": 1}) is None:
        raise CheckoutRefused(404, "We couldn\u2019t find that checkout.")
    raise CheckoutRefused(409, "This checkout has already been answered or closed.")


async def accept(database: AsyncDatabase, checkout_id: str, author_id: str) -> dict:
    # The copy was taken when the reader checked out, so accepting never goes over the author's copies.
    now = datetime.now(UTC)
    return await _close_requested(
        database,
        checkout_id,
        {"author_id": author_id},
        {"status": ACCEPTED, "answered_at": now, "expires_at": None},
    )


async def decline(database: AsyncDatabase, checkout_id: str, author_id: str) -> dict:
    now = datetime.now(UTC)
    return await _close_requested(
        database,
        checkout_id,
        {"author_id": author_id},
        {"status": DECLINED, "open": False, "answered_at": now, "closed_at": now, "expires_at": None},
    )


async def cancel(database: AsyncDatabase, checkout_id: str, reader_id: str) -> dict:
    """The reader withdraws an unanswered checkout. Unlike a decline, they can check it out again right away."""
    now = datetime.now(UTC)
    return await _close_requested(
        database,
        checkout_id,
        {"reader_id": reader_id},
        {"status": CANCELLED, "open": False, "closed_at": now, "expires_at": None, "cancelled_by": reader_id},
    )


async def cancel_any(database: AsyncDatabase, checkout_id: str, user_id: str) -> dict:
    """Cancel this checkout for one of its two people: before the yes only the reader can (`cancel`); after
    it, either can, which ends the checkout and returns the copy (Josef, 2026-12-07)."""
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if checkout is None or checkout.get("closed_reason") == ACCOUNT_DELETED:
        raise CheckoutRefused(404, "We couldn\u2019t find that checkout.")
    if checkout["status"] == REQUESTED:
        if checkout["reader_id"] != user_id:
            raise CheckoutRefused(409, "Decline it instead.")
        return await cancel(database, checkout_id, user_id)
    now = datetime.now(UTC)
    updated = await database.checkouts.find_one_and_update(
        {"_id": checkout_id, "status": ACCEPTED},
        {
            "$set": {
                "status": CANCELLED,
                "open": False,
                "closed_at": now,
                "cancelled_by": user_id,
                "updated_at": now,
            }
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise CheckoutRefused(409, "This checkout has already ended.")
    return updated


# The conversation's rules, all here so they're easy to change (docs/trove.md §6, §9; the ends table in ends.py):
#   - it starts with the checkout: the reader's note is its first message (Josef, 2026-12-07, board CheckoutStart);
#   - before the yes only the reader writes, and the author reads it with the request;
#   - from the yes both write; after an end that follows the yes, for 7 more days, then it reads only;
#   - a cancel before the yes, a decline or a lapse closes it at once, and so does a report that closed it or a block;
#   - Check out again continues the same conversation (`thread_of`);
#   - a checkout closed by an account deletion has none (the departed member's messages went with them).


def thread_kept(checkout: dict) -> bool:
    """Whether this checkout has a conversation to read. For messaging."""
    return checkout.get("closed_reason") != ACCOUNT_DELETED


def conversation_open_until(checkout: dict) -> datetime | None:
    """Until when the two can still write after an end that follows the yes (ends.py). For messaging."""
    return ends.conversation_open_until(checkout)


def conversation_open(checkout: dict, user_id: str | None = None, now: datetime | None = None) -> bool:
    """Whether `user_id` can write in it now; with no user, whether anyone can (for the app's notes)."""
    if checkout.get("closed_reason") in (REPORTED, ACCOUNT_DELETED) or checkout.get("conversation_closed"):
        return False
    if checkout["status"] == REQUESTED:
        return user_id is not None and user_id == checkout["reader_id"]
    if checkout["status"] == ACCEPTED:
        return True
    until = conversation_open_until(checkout)
    return until is not None and (now or datetime.now(UTC)) < until


async def is_blocked(database: AsyncDatabase, *, author_id: str, reader_id: str) -> bool:
    return (
        await database.checkout_blocks.find_one({"author_id": author_id, "reader_id": reader_id}) is not None
    )


def can_unblock(checkout: dict, user_id: str) -> bool:
    """Whether this member blocked this checkout's reader from her book, and can still undo it."""
    return (
        checkout["author_id"] == user_id
        and bool(checkout.get("blocked"))
        and checkout.get("reported_by") == user_id
        and not checkout.get("unblocked_at")
    )


async def unblock(database: AsyncDatabase, checkout_id: str, user_id: str) -> None:
    """Undo an author's block on a reader (Josef, 2026-12-07). The usual rules apply again: the reader can check
    out her book 30 days after the blocked checkout closed, as after a decline. Her own reports on that reader
    stop counting too, since they came with the block; the reader's on her still count. The conversation stays
    closed."""
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if (
        checkout is None
        or checkout["author_id"] != user_id
        or checkout.get("closed_reason") == ACCOUNT_DELETED
    ):
        raise CheckoutRefused(404, "We couldn\u2019t find that checkout.")
    reader = checkout["reader_id"]
    removed = await database.checkout_blocks.delete_one({"author_id": user_id, "reader_id": reader})
    if removed.deleted_count == 0:
        raise CheckoutRefused(409, "This reader isn\u2019t blocked.")
    now = datetime.now(UTC)
    await database.checkouts.update_many(
        {"author_id": user_id, "reader_id": reader, "blocked": True, "unblocked_at": None},
        {"$set": {"unblocked_at": now, "updated_at": now}},
    )
    await database.checkout_reports.update_many(
        {"reporter_id": user_id, "other_id": reader, "lifted_at": None}, {"$set": {"lifted_at": now}}
    )


async def _store_report(
    database: AsyncDatabase,
    checkout: dict,
    user_id: str,
    role: str,
    other: str,
    reason: str,
    details: str | None,
    cancel: bool,
    block: bool,
    now: datetime,
) -> None:
    await database.checkout_reports.insert_one(
        {
            "_id": str(uuid4()),
            "checkout_id": checkout["_id"],
            "reporter_id": user_id,
            "reporter_role": role,
            "other_id": other,
            "book_id": checkout["book_id"],
            "status_then": checkout["status"],
            "reason": reason,
            "details": details,
            "cancelled": cancel,
            "blocked": block,
            "created_at": now,
        }
    )


async def report(
    database: AsyncDatabase,
    checkout: dict,
    user_id: str,
    *,
    reason: str,
    details: str | None,
    cancel: bool,
    block: bool,
) -> dict:
    """Store a report for the Trove team (nobody else ever sees it), and close the checkout if asked to.

    With Also cancel the meeting, or an author's block, the checkout closes for both at once and the copy returns
    (board E8). After any report, neither person can check out the other's book again (`reported_between`).
    What the team does with a report isn't designed yet (docs/design/decisions.md, 12-07); for now it's kept.
    Returns the checkout as it is now.
    """
    if block and checkout["author_id"] != user_id:
        raise CheckoutRefused(422, "Only the author can stop a reader from checking out their book.")
    now = datetime.now(UTC)
    role = "author" if checkout["author_id"] == user_id else "reader"
    other = checkout["reader_id"] if role == "author" else checkout["author_id"]
    # A double press stores one report.
    repeat = await database.checkout_reports.find_one(
        {
            "checkout_id": checkout["_id"],
            "reporter_id": user_id,
            "reason": reason,
            "created_at": {"$gte": now - timedelta(minutes=5)},
        },
        {"_id": 1},
    )
    if repeat is None:
        await _store_report(database, checkout, user_id, role, other, reason, details, cancel, block, now)
    if block and other:
        await database.checkout_blocks.update_one(
            {"author_id": user_id, "reader_id": other},
            {"$setOnInsert": {"_id": str(uuid4()), "checkout_id": checkout["_id"], "created_at": now}},
            upsert=True,
        )
    if not (cancel or block):
        return checkout
    closing = {"reported_by": user_id, "blocked": block, "updated_at": now}
    if checkout["status"] in (REQUESTED, ACCEPTED):
        closing |= {
            "status": CANCELLED,
            "open": False,
            "closed_reason": REPORTED,
            "closed_at": now,
            "expires_at": None,
        }
        query = {"_id": checkout["_id"], "status": checkout["status"]}
    else:
        # Already over (a Past meet, say): it keeps its end, and its conversation closes at once.
        closing["conversation_closed"] = True
        query = {"_id": checkout["_id"]}
    updated = await database.checkouts.find_one_and_update(
        query, {"$set": closing}, return_document=ReturnDocument.AFTER
    )
    if updated is None:  # it moved on a moment ago; close what it is now
        return await report_closing(database, checkout["_id"], user_id, block)
    return updated


async def report_closing(database: AsyncDatabase, checkout_id: str, user_id: str, block: bool) -> dict:
    """Close a checkout that changed while a report was being sent: whatever it is now, its conversation closes."""
    now = datetime.now(UTC)
    updated = await database.checkouts.find_one_and_update(
        {"_id": checkout_id},
        {"$set": {"reported_by": user_id, "blocked": block, "conversation_closed": True, "updated_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise CheckoutRefused(404, "We couldn\u2019t find that checkout.")
    return updated


def view_of_end(checkout: dict, user_id: str, *, reported: bool = False, now: datetime | None = None) -> dict:
    """How this checkout ended, for this member's rail card: `ended`, `ended_at`, `you_reported`, and for the
    reader `can_check_out_again` (Check out again shows only once allowed, with no countdown; never after a
    report between the two, which `reported` says)."""
    now = now or datetime.now(UTC)
    end = ends.end_for(checkout, user_id)
    again = False
    if end and checkout["reader_id"] == user_id and not reported and not checkout.get("superseded_by"):
        from_when = ends.check_out_again_from(checkout)
        again = from_when is not None and from_when <= now
    return {
        "ended": end,
        "ended_at": ends.ended_at(checkout) if end else None,
        "you_reported": bool(end)
        and checkout.get("reported_by") == user_id
        and bool(checkout.get("closed_reason") == REPORTED or checkout.get("conversation_closed")),
        "can_check_out_again": again,
    }


async def reported_pairs(database: AsyncDatabase, user_id: str, others: list[str]) -> set[str]:
    """Which of `others` this member has a report with, either way (`reported_between`, for many at once)."""
    if not others:
        return set()
    found = database.checkout_reports.find(
        {
            "$or": [
                {"reporter_id": user_id, "other_id": {"$in": others}},
                {"other_id": user_id, "reporter_id": {"$in": others}},
            ],
            "lifted_at": None,
        },
        {"reporter_id": 1, "other_id": 1},
    )
    return {
        report["other_id"] if report["reporter_id"] == user_id else report["reporter_id"]
        async for report in found
    }


async def hide(database: AsyncDatabase, checkout_id: str, user_id: str) -> None:
    """Take a closed checkout or a Past meet off this member's own index. The other person still sees theirs."""
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if checkout is None:
        raise CheckoutRefused(404, "We couldn\u2019t find that checkout.")
    if checkout.get("open"):
        raise CheckoutRefused(409, "Only a closed checkout can be removed.")
    if checkout.get("closed_reason") == ACCOUNT_DELETED:
        # Nothing of it is worth keeping once the member has seen the line.
        await database.checkouts.delete_one({"_id": checkout_id})
        return
    await database.checkouts.update_one({"_id": checkout_id}, {"$addToSet": {"hidden_by": user_id}})


async def closed_notices(database: AsyncDatabase, user_id: str) -> list[dict]:
    """Checkouts closed because the other person deleted their account, for the index's one line each.

    Each stays until the member dismisses it (`hide`) or NOTICE_DAYS after it closed, whichever comes first, so
    a member who isn't online for a while still learns of it. Then it's deleted.
    """
    now = datetime.now(UTC)
    mine = {
        "closed_reason": ACCOUNT_DELETED,
        "$or": [{"reader_id": user_id}, {"author_id": user_id}],
    }
    await database.checkouts.delete_many({**mine, "closed_at": {"$lte": now - timedelta(days=NOTICE_DAYS)}})
    return await database.checkouts.find(mine).sort(NEWEST_FIRST).limit(LIST_LIMIT).to_list()


async def checkouts_of_reader(database: AsyncDatabase, reader_id: str) -> list[dict]:
    """Every checkout this member made, newest first."""
    await _refresh(database, {"reader_id": reader_id})
    cursor = database.checkouts.find({"reader_id": reader_id}).sort(NEWEST_FIRST).limit(LIST_LIMIT)
    return await cursor.to_list()


async def open_checkouts_of_author(database: AsyncDatabase, author_id: str) -> list[dict]:
    """Open checkouts of this member's book, newest first."""
    await _refresh(database, {"author_id": author_id})
    cursor = database.checkouts.find({"author_id": author_id, "open": True}).sort(NEWEST_FIRST)
    return await cursor.limit(LIST_LIMIT).to_list()


async def checkouts_page_of(database: AsyncDatabase, user_id: str) -> tuple[list[dict], list[dict]]:
    """The Checkouts page's two lists, after one refresh, read at once. Leaves out what this member removed
    and checkouts closed by an account deletion (those are `closed_notices`).

    Reading: every checkout this member made. Lending: open checkouts of their book, and ones the reader
    cancelled, cancelled after the yes, closed by a report, or a reading that wasn't a Past meet, shown closed
    until removed. Either way, only the newest checkout of each conversation (Check out again).
    """
    await _refresh(database, {"$or": [{"reader_id": user_id}, {"author_id": user_id}]})
    # After Check out again, only the newest checkout of a conversation is on the index.
    shown = {
        "hidden_by": {"$ne": user_id},
        "closed_reason": {"$ne": ACCOUNT_DELETED},
        "superseded_by": None,
    }
    reading = database.checkouts.find({"reader_id": user_id, **shown}).sort(NEWEST_FIRST).limit(LIST_LIMIT)
    lending = (
        database.checkouts.find(
            {
                "author_id": user_id,
                **shown,
                # Not declines or lapses: those were hers. Past meets have their own section.
                "$or": [
                    {"open": True},
                    {"status": CANCELLED},
                    {"status": RETURNED, "met": {"$ne": True}},
                ],
            }
        )
        .sort(NEWEST_FIRST)
        .limit(LIST_LIMIT)
    )
    reading_list, lending_list = await asyncio.gather(reading.to_list(), lending.to_list())
    return reading_list, lending_list


async def fully_checked_out(database: AsyncDatabase, books: list[dict]) -> set[str]:
    """The ids of the books whose copies are all out. Each book needs its `_id` and `copies`.

    For the shelf: a book with no copies left quietly leaves it (docs/trove.md §6). Never show the
    result to a reader as a label or a count.
    """
    await _sweep_for_shelf(database)
    # A request past its time is closed even if the sweep hasn't reached it yet.
    expired = {"status": REQUESTED, "expires_at": {"$lte": datetime.now(UTC)}}
    counts = {
        row["_id"]: row["open"]
        async for row in await database.checkouts.aggregate(
            [
                {
                    "$match": {
                        "book_id": {"$in": [book["_id"] for book in books]},
                        "open": True,
                        "$nor": [expired],
                    }
                },
                {"$group": {"_id": "$book_id", "open": {"$sum": 1}}},
            ]
        )
    }
    return {book["_id"] for book in books if counts.get(book["_id"], 0) >= book["copies"]}


async def answer_did_you_meet(database: AsyncDatabase, checkout_id: str, user_id: str, answer: str) -> dict:
    """Record this member's private answer to "Did you meet?" (docs/trove.md §8).

    The first "met" or "no" from either person returns the copy. "Not yet" keeps the checkout open to
    reschedule. After the return, the other person can still give their own final answer once.
    Raises CheckoutRefused if it can't be answered (yet). Returns the updated checkout.
    """
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if checkout is None or checkout["status"] not in (ACCEPTED, RETURNED):
        raise CheckoutRefused(404, "We couldn\u2019t find that checkout.")
    now = datetime.now(UTC)
    if checkout["status"] == ACCEPTED and now < await question_due_at(database, checkout):
        raise CheckoutRefused(409, "You can answer once the meeting time has passed.")
    key = f"answers.{_key(user_id)}"
    entry = {"answer": answer, "at": now}

    if checkout["status"] == ACCEPTED:
        changes: dict = {key: entry, "updated_at": now}
        if answer in FINAL_ANSWERS:
            changes |= {"status": RETURNED, "open": False, "returned_by": "answer", "returned_at": now}
        # Only while still accepted, so two first answers at the same moment can't both return it.
        updated = await database.checkouts.find_one_and_update(
            {"_id": checkout_id, "status": ACCEPTED},
            {"$set": changes},
            return_document=ReturnDocument.AFTER,
        )
        if updated is None:  # the other person's answer returned it a moment ago
            return await answer_did_you_meet(database, checkout_id, user_id, answer)
    else:
        if answer == NOT_YET:
            raise CheckoutRefused(409, "This reading is over, so there\u2019s nothing to reschedule.")
        # One final answer each after the return; "not yet" from before can still become final.
        updated = await database.checkouts.find_one_and_update(
            {"_id": checkout_id, "status": RETURNED, f"{key}.answer": {"$nin": list(FINAL_ANSWERS)}},
            {"$set": {key: entry, "updated_at": now}},
            return_document=ReturnDocument.AFTER,
        )
        if updated is None:
            raise CheckoutRefused(409, "You\u2019ve already answered.")

    if updated["status"] == RETURNED:
        await recompute_met(database, checkout_id)
        updated = await database.checkouts.find_one({"_id": checkout_id}) or updated
    return updated


async def recompute_met(database: AsyncDatabase, checkout_id: str) -> None:
    """Set `met` (a Past meet, kept so Past meets are one query) from the answers stored right now.

    Worked out by the database in one update, so when both people answer at the same moment the flag
    always matches the answers, whichever lands last: a "met" and no "no" (`is_past_meet`).
    """
    answers = {
        "$map": {
            "input": {"$objectToArray": {"$ifNull": ["$answers", {}]}},
            "as": "entry",
            "in": "$$entry.v.answer",
        }
    }
    await database.checkouts.update_one(
        {"_id": checkout_id, "status": RETURNED},
        [
            {
                "$set": {
                    "met": {
                        "$let": {
                            "vars": {"given": answers},
                            "in": {
                                "$and": [{"$in": [MET, "$$given"]}, {"$not": [{"$in": [DIDNT, "$$given"]}]}]
                            },
                        }
                    }
                }
            }
        ],
    )


def turn_of(
    checkout: dict, user_id: str, *, due: datetime | None, meeting: dict | None, now: datetime
) -> tuple[str | None, str, datetime | None]:
    """Whose move it is on this checkout, for this member: (turn, step, step_at), as in checkouts.models.Step.

    Private: it only ever describes this member's own checkouts. `due` is when "Did you meet?" is asked and
    `meeting` the checkout's meeting (from `meetings_of`).
    """
    from trove.meetings.service import offered_ahead

    status = checkout["status"]
    author = checkout["author_id"] == user_id
    if status == REQUESTED:
        if author:
            return "yours", "answer", as_utc(checkout["expires_at"]) if checkout.get("expires_at") else None
        return "theirs", "asked", as_utc(checkout["created_at"])
    if status != ACCEPTED:
        return None, ("past_meet" if is_past_meet(checkout) else "closed"), None
    start = as_utc(meeting["start"]) if meeting and meeting.get("start") else None
    if is_asking(checkout, user_id, due, now):
        return "yours", "did_you_meet", due + timedelta(days=RETURN_DAYS) if due else None
    if start and (due is None or now < due):
        return None, "scheduled", start
    # Choosing a time (again, after "Not yet").
    other = checkout["reader_id"] if author else checkout["author_id"]
    if offered_ahead(meeting, other, now):
        return "yours", "pick_time", None
    if offered_ahead(meeting, user_id, now):
        return "theirs", "shared_times", None
    return ("yours", "share_times", None) if author else ("theirs", "waiting_for_times", None)


def answer_line(checkout: dict, user_id: str, answer: str) -> dict:
    """The conversation's line for an answer to "Did you meet?" (board F): private to the one who answered,
    except "You both said you met." once both have. For `messaging.service.post_line`."""
    from trove.messaging.service import event

    others = [
        entry["answer"] for person, entry in (checkout.get("answers") or {}).items() if person != user_id
    ]
    if answer == MET and MET in others:
        return {"text": "You both said you met.", "event": event("both_met", user_id)}
    text, kind = {
        MET: ("You said you met.", "said_met"),
        NOT_YET: ("You said you haven\u2019t met yet.", "said_not_yet"),
        DIDNT: ("You said you didn\u2019t meet.", "said_didnt_meet"),
    }[answer]
    return {"text": text, "event": event(kind, user_id), "only_for": user_id}


def is_asking(checkout: dict, user_id: str, due: datetime | None, now: datetime) -> bool:
    """Whether "Did you meet?" is up for this member on an accepted checkout: its time (`due`) has come, and
    they haven't said "Not yet" since. After "Not yet" they pick a new time (board F2), and it's asked again
    once that one is over."""
    if checkout["status"] != ACCEPTED or due is None or now < due:
        return False
    mine = (checkout.get("answers") or {}).get(user_id) or {}
    return not (mine.get("answer") == NOT_YET and as_utc(mine["at"]) >= due)


def my_answer(checkout: dict, user_id: str) -> str | None:
    """This member's own answer to "Did you meet?", if any. Never show it to the other person."""
    return ((checkout.get("answers") or {}).get(user_id) or {}).get("answer")


async def past_meet_checkouts(
    database: AsyncDatabase, user_id: str, *, include_hidden: bool = False
) -> list[dict]:
    """The returned checkouts that are Past meets for this member, as reader or author, newest first.

    Ones this member removed from their list are left out unless `include_hidden` (removing hides it from
    your own list only; it's still a Past meet).
    """
    mine = {"$or": [{"reader_id": user_id}, {"author_id": user_id}]}
    await _refresh(database, mine)
    hidden = {} if include_hidden else {"hidden_by": {"$ne": user_id}}
    cursor = database.checkouts.find({**mine, **hidden, "status": RETURNED, "met": True}).sort(
        [("returned_at", DESCENDING), ("_id", DESCENDING)]
    )
    return await cursor.limit(LIST_LIMIT).to_list()


async def past_meets(database: AsyncDatabase, user_id: str) -> list[dict]:
    """Contract (docs/architecture.md): the people this member has met, newest first.

    Each is `{"checkout_id", "other_id", "other_name", "book_id"}`, where `book_id` is the book that was
    checked out. For discovery (D4: recommend a book to someone you've met).
    """
    checkouts = await past_meet_checkouts(database, user_id, include_hidden=True)
    others = [c["author_id"] if c["reader_id"] == user_id else c["reader_id"] for c in checkouts]
    names = await full_names_of(database, list(set(others)))
    return [
        {
            "checkout_id": checkout["_id"],
            "other_id": other,
            "other_name": names.get(other, ""),
            "book_id": checkout["book_id"],
        }
        for checkout, other in zip(checkouts, others, strict=True)
    ]


@on_account_deleted
async def remove_checkouts_of(database: AsyncDatabase, user_id: str) -> None:
    """When a member deletes their account, their checkouts go, both ways, and the copies they held return.

    An open checkout closes instead, for the other person: one line on their index says so, once
    (`closed_notices`): "A checkout with <name> was closed." What's left of it is only what that line needs:
    their own id, the book's id and title, and the departed member's full name (board CheckoutsPast, Josef
    2026-12-07). The departed member's id and card go. Their blocks and reports go too.
    """
    now = datetime.now(UTC)
    name = (await full_names_of(database, [user_id])).get(user_id, "")
    for role, other_role in (("reader_id", "author_id"), ("author_id", "reader_id")):
        await database.checkouts.update_many(
            {role: user_id, "open": True, other_role: {"$ne": None}},
            {
                "$set": {
                    "status": CANCELLED,
                    "open": False,
                    "closed_reason": ACCOUNT_DELETED,
                    "closed_at": now,
                    "updated_at": now,
                    "expires_at": None,
                    role: None,
                    "other_name": name,
                    "message": "",
                    "author_name": "",
                    "answers": {},
                }
            },
        )
    await database.checkouts.delete_many({"$or": [{"reader_id": user_id}, {"author_id": user_id}]})
    await database.checkout_blocks.delete_many({"$or": [{"reader_id": user_id}, {"author_id": user_id}]})
    await database.checkout_reports.delete_many({"$or": [{"reporter_id": user_id}, {"other_id": user_id}]})


# No second "requested" email to the author for the same reader and book within a day.
REQUEST_EMAIL_HOURS = 24


async def asked_again_soon(database: AsyncDatabase, checkout: dict) -> bool:
    """Whether this reader checked out this book once before in the last REQUEST_EMAIL_HOURS."""
    since = checkout["created_at"] - timedelta(hours=REQUEST_EMAIL_HOURS)
    earlier = await database.checkouts.find_one(
        {
            "_id": {"$ne": checkout["_id"]},
            "reader_id": checkout["reader_id"],
            "book_id": checkout["book_id"],
            "created_at": {"$gte": since},
        },
        {"_id": 1},
    )
    return earlier is not None


async def still_accepted(database: AsyncDatabase, checkout_ids: list[str]) -> set[str]:
    """Which of these checkouts are still accepted. For meetings: a confirmed time only counts while its
    checkout is on."""
    await _refresh(database, {"_id": {"$in": checkout_ids}})
    found = database.checkouts.find({"_id": {"$in": checkout_ids}, "status": ACCEPTED}, {"_id": 1})
    return {checkout["_id"] async for checkout in found}


def card_of(checkout: dict) -> str:
    """The reader card sent with a checkout (stored as `message`, its name from before the card)."""
    return checkout["message"]


async def card_book(database: AsyncDatabase, book_id: str, reader_id: str) -> tuple[dict, str]:
    """The book a card is being written for, and its author's first name. Raises CheckoutRefused if the
    reader couldn't check it out anyway."""
    book = await get_public_book(database, book_id)
    if book is None:
        raise CheckoutRefused(404, UNAVAILABLE)
    if book["author_id"] == reader_id:
        raise CheckoutRefused(409, "This is your own book.")
    if not can_be_checked_out(book):
        raise CheckoutRefused(409, CANT_CHECK_OUT)
    # Sample books have no account behind them; their stored name still gives a first name.
    first_name = await first_name_of(database, book["author_id"]) or book["author_name"].split(" ")[0]
    return book, first_name


async def card_book_to_check_out(database: AsyncDatabase, book_id: str, reader_id: str) -> tuple[dict, str]:
    """As card_book, and also refused (no book of the reader's own, S5, S6) when a new checkout couldn't start
    now, so no Librarian call is spent on a start that can't be sent."""
    _, refusal = await opening(database, reader_id, book_id)
    if refusal:
        raise refusal_error(refusal)
    return await card_book(database, book_id, reader_id)


class CardNotWritten(Exception):
    """The Librarian couldn't write a start for the note. `empty` means it wrote nothing."""

    def __init__(self, empty: bool = False):
        super().__init__("empty" if empty else "failed")
        self.empty = empty


# The Librarian's start for a checkout note (board CheckoutStart, Josef 2026-12-07): drawn only from the reader's
# own book, when it's on the shelf, and the author's chapters.
START_TIMEOUT_SECONDS = 30
MAX_START = 600
MAX_LAST_TIME = 40  # messages from earlier checkouts sent with a Check out again start; the latest are kept
# Room for adaptive thinking before the reply: at 600 tokens the thinking used the budget and cut the JSON off.
START_MAX_TOKENS = 4000
# A short note the reader is waiting for.
START_EFFORT = "low"


class _StartReply(BaseModel):
    note: str
    chapter_id: str | None = None


def _chapters(book: dict) -> list[dict]:
    # Titles and text only: never the grounding quotes or anything else stored with a chapter.
    return [
        {"id": chapter["id"], "title": chapter["title"], "text": chapter["text"]}
        for chapter in book.get("chapters", [])
    ]


async def write_start(
    claude: Claude | ScriptedClaude,
    *,
    book: dict,
    first_name: str,
    reader_book: dict | None,
    last_time: list[dict] | None = None,
    avoid: list[str] | None = None,
) -> tuple[str, str | None]:
    """A start for the checkout note, and the title of the author's chapter it draws on. Raises CardNotWritten.

    `last_time` is what the two said in their earlier checkouts of this book (Check out again, board F7): each
    `{"by": "reader" | "author", "text"}`, oldest first, the latest kept if it's long. `avoid` holds the starts
    already offered when the reader asks for one again."""
    chapters = _chapters(book)
    payload: dict = {
        "author_first_name": first_name,
        "book_title": book["title"],
        "author_chapters": chapters,
    }
    if reader_book:
        payload["reader_book"] = {
            "title": reader_book["title"],
            "chapters": [{"title": c["title"], "text": c["text"]} for c in _chapters(reader_book)],
        }
    if last_time:
        payload["last_time"] = last_time[-MAX_LAST_TIME:]
    if avoid:
        payload["avoid"] = avoid
    try:
        async with asyncio.timeout(START_TIMEOUT_SECONDS):
            response = await claude.create(
                system=load_prompt("checkouts/start"),
                max_tokens=START_MAX_TOKENS,
                thinking={"type": "adaptive"},
                output_config={
                    "effort": START_EFFORT,
                    "format": {"type": "json_schema", "schema": transform_schema(_StartReply)},
                },
                messages=[{"role": "user", "content": json.dumps(payload, ensure_ascii=False)}],
            )
        reply = _StartReply.model_validate_json(_json_object(text_of(response)))
    except (APIError, ClaudeRefused, TimeoutError, ValidationError, ValueError) as error:
        logger.warning("Start note failed: %s", type(error).__name__)
        raise CardNotWritten() from None
    note = reply.note.strip()
    if not note:
        raise CardNotWritten(empty=True)
    if len(note) > MAX_START:
        logger.warning("Start note failed: too long")
        raise CardNotWritten()
    # Only a chapter that's really in the book is named; an unknown id names none.
    title = next((c["title"] for c in chapters if c["id"] == reply.chapter_id), None)
    return note, title


def _json_object(text: str) -> str:
    # The reply is one JSON object, sometimes inside a code fence.
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise ValueError("No JSON object in the reply.")
    return text[start : end + 1]
