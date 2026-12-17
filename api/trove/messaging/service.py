"""The message rules (docs/trove.md §6) and the contract functions other features call.

`messages` holds what people wrote and the app's notes, one document each, under the checkout it was written
in (`checkout_id`). One conversation can span several checkouts: Check out again continues it under a "New
checkout" rule (board F7), so a thread is every checkout with the same `checkouts.service.thread_of`.
`message_threads` holds one document per conversation (its `_id` is that thread id, the first checkout's id)
with what it needs to remember: who is on it, when each person last read it, the latest message each person
hasn't written themselves, and when each was last emailed.
"""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

from trove.auth.service import full_names_of, on_account_deleted
from trove.checkouts.service import (
    REQUESTED,
    conversation_open,
    conversation_open_until,
    get_checkout,
    get_checkout_for,
    thread_checkouts,
    thread_kept,
    thread_of,
)
from trove.notifications.service import notify_new_message

RATE_LIMIT = 30  # messages per person per thread...
RATE_WINDOW = timedelta(hours=1)  # ...in this long
EMAIL_GAP = timedelta(minutes=10)  # at most one new-message email per thread per person in this long
MAX_NOTE = 300
THREAD_LIMIT = 500  # messages returned for one thread; threads are short in practice

# Who can read and write a thread, and when, are checkouts' rules (`thread_kept`, `conversation_open`), because
# they follow the checkout's life (docs/trove.md §6, §8).


class MessageRefused(Exception):
    def __init__(self, status_code: int, detail: str, *, retry_after: int | None = None):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.retry_after = retry_after  # seconds, for a 429


# Missing, someone else's, or not accepted yet all look the same, so nothing leaks about a checkout.
NOT_FOUND = MessageRefused(404, "We couldn't find that conversation.")


async def ensure_indexes(database: AsyncDatabase) -> None:
    await database.messages.create_index(
        [("checkout_id", ASCENDING), ("sent_at", ASCENDING), ("_id", ASCENDING)], name="messages_thread"
    )
    await database.messages.create_index("participants", name="messages_participants")
    await database.message_threads.create_index("participants", name="threads_participants")


def _key(user_id: str) -> str:
    # Member ids become field names in `message_threads`. They are UUIDs; refuse anything MongoDB would
    # read as a path or an operator, so a bad id can never touch another field.
    if not user_id or "." in user_id or "$" in user_id:
        raise ValueError("Unexpected member id.")
    return user_id


def as_utc(value: datetime) -> datetime:
    # MongoDB hands back naive datetimes; they are always UTC.
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def other_person(checkout: dict, user_id: str) -> str:
    return checkout["author_id"] if user_id == checkout["reader_id"] else checkout["reader_id"]


async def readable_checkout(database: AsyncDatabase, checkout_id: str, user_id: str) -> dict:
    """The newest checkout of this one's conversation, if this member is on it and its thread is open or kept
    as history. Else 404. Any checkout of a conversation opens all of it, and writing goes to the newest."""
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if checkout is None or not thread_kept(checkout):
        raise NOT_FOUND
    if checkout.get("superseded_by"):
        chain = await thread_checkouts(database, thread_of(checkout))
        newest = await get_checkout_for(database, chain[-1]["_id"], user_id)
        if newest is not None and thread_kept(newest):
            return newest
    return checkout


def can_write(checkout: dict, user_id: str | None = None) -> bool:
    return conversation_open(checkout, user_id)


def open_until(checkout: dict) -> datetime | None:
    """When writing stops, if it's on a clock: 7 days after an end that follows the yes."""
    until = conversation_open_until(checkout)
    return until if until and can_write(checkout) else None


async def thread_of_checkout(database: AsyncDatabase, checkout: dict) -> tuple[list[dict], list[dict]]:
    """A conversation as stored: (its checkouts, oldest first; its messages and notes, up to THREAD_LIMIT,
    oldest first). The checkout notes aren't stored here; the router puts each in its place.

    Fetched newest first, so a very long thread drops its oldest messages rather than its newest.
    """
    chain = await thread_checkouts(database, thread_of(checkout)) or [checkout]
    cursor = database.messages.find({"checkout_id": {"$in": [c["_id"] for c in chain]}}).sort(
        [("sent_at", DESCENDING), ("_id", DESCENDING)]
    )
    return chain, list(reversed(await cursor.limit(THREAD_LIMIT).to_list()))


async def messages_of(database: AsyncDatabase, checkout_id: str) -> list[dict]:
    """One checkout's own messages and notes, oldest first (not the rest of its conversation)."""
    cursor = database.messages.find({"checkout_id": checkout_id}).sort(
        [("sent_at", DESCENDING), ("_id", DESCENDING)]
    )
    return list(reversed(await cursor.limit(THREAD_LIMIT).to_list()))


def shown_to(message: dict, user_id: str) -> bool:
    """A private line ("You said you didn't meet.") is for its one person only; old link notes aren't shown
    (the brief's thread holds actions only)."""
    if message.get("only_for") and message["only_for"] != user_id:
        return False
    return (message.get("event") or {}).get("kind") != "link_added"


def event(kind: str, by: str, at: datetime | None = None) -> dict:
    """What an app note records, so each person's screen can word it for them and in their own time zone
    ("You confirmed Thursday at 4:00 PM"): the kind of step (messaging.models.NoteEventKind), who took it,
    and the time it's about."""
    return {"kind": kind, "by": by, "at": at}


async def _add(
    database: AsyncDatabase,
    checkout: dict,
    *,
    sender_id: str | None,
    text: str,
    event: dict | None = None,
    only_for: str | None = None,
) -> dict:
    """Store a message (or, with no sender, an app note) and mark it new for whoever didn't write it or take
    its step. A private line (`only_for`) is new for nobody: it records that member's own step."""
    # MongoDB keeps milliseconds, so a line and the note written with it could share a time and come back in
    # either order: each message is kept at least a millisecond after the checkout's last.
    now = datetime.now(UTC)
    now = now.replace(microsecond=now.microsecond // 1000 * 1000)
    last = await database.messages.find_one(
        {"checkout_id": checkout["_id"]}, {"sent_at": 1}, sort=[("sent_at", DESCENDING)]
    )
    if last and last["sent_at"].replace(tzinfo=UTC) >= now:
        now = last["sent_at"].replace(tzinfo=UTC) + timedelta(milliseconds=1)
    participants = [checkout["reader_id"], checkout["author_id"]]
    message = {
        "_id": str(uuid4()),
        "checkout_id": checkout["_id"],
        "participants": participants,
        "sender_id": sender_id,
        "text": text,
        "sent_at": now,
    }
    if event:
        message["event"] = event
    if only_for:
        message["only_for"] = only_for
    await database.messages.insert_one(message)
    # Your own step isn't news to you: a line about it is new only for the other person.
    actor = sender_id or (event or {}).get("by")
    new_for = [] if only_for else [person for person in participants if person != actor]
    await database.message_threads.update_one(
        {"_id": thread_of(checkout)},
        {
            "$set": {f"incoming.{_key(person)}": now for person in new_for},
            "$setOnInsert": {"participants": participants},
        },
        upsert=True,
    )
    return message


async def send(database: AsyncDatabase, checkout: dict, sender_id: str, text: str) -> dict:
    """One of the two people writes in the thread. Raises MessageRefused if a rule stops it."""
    if not can_write(checkout, sender_id):
        if checkout["status"] == REQUESTED:
            raise MessageRefused(409, "You can write once you've said yes.")
        raise MessageRefused(409, "This conversation is closed. You can still read it.")
    now = datetime.now(UTC)
    # Counted, not reserved: two messages at the very same moment could both pass at 29. That's fine
    # for a limit that only stops spam, and keeps sending to one insert.
    recent = database.messages.find(
        {"checkout_id": checkout["_id"], "sender_id": sender_id, "sent_at": {"$gt": now - RATE_WINDOW}},
        {"sent_at": 1},
    ).sort("sent_at", ASCENDING)
    sent = await recent.to_list(RATE_LIMIT)
    if len(sent) >= RATE_LIMIT:
        retry_after = as_utc(sent[0]["sent_at"]) + RATE_WINDOW - now
        raise MessageRefused(
            429,
            "You've sent a lot of messages in the last hour. Please wait a little.",
            retry_after=max(1, int(retry_after.total_seconds()) + 1),
        )
    # Writing doesn't mark anything read: a message the other person sent a moment ago may not be on
    # your screen yet. The page marks what it has shown (`mark_read`).
    return await _add(database, checkout, sender_id=sender_id, text=text)


async def post_note(
    database: AsyncDatabase, checkout_id: str, text: str, event: dict | None = None
) -> dict | None:
    """Post a short app note into an accepted checkout's thread, such as a confirmed meeting time.

    For other features (docs/architecture.md). Notes show differently from people's messages and
    count as new for both people. Returns the note, or None (posting nothing) if the thread isn't open.
    To email both people about it, pass the note to `email_new_message` as a background task.

    `event` (made with `event`) lets each person's screen word the note for them. `text` is the plain
    fallback, and must not name a time: each person sees times in their own zone.
    """
    text = " ".join(text.split())[:MAX_NOTE]
    checkout = await get_checkout(database, checkout_id) if text else None
    if checkout is None or not can_write(checkout):
        return None
    return await _add(database, checkout, sender_id=None, text=text, event=event)


async def post_said_yes(database: AsyncDatabase, checkout: dict, author_id: str) -> dict | None:
    """The line for the author's yes: "Ingrid said yes and shared when she's free." (board B1)."""
    return await _add(
        database,
        checkout,
        sender_id=None,
        text="The author said yes and shared when they're free.",
        event=event("said_yes", author_id),
    )


async def post_line(
    database: AsyncDatabase, checkout: dict, *, text: str, event: dict, only_for: str | None = None
) -> dict | None:
    """Post a line for a step that ends or answers something (cancelled, met or didn't, a report), even when
    the step just closed the conversation, so both see what happened. `only_for` makes it private to the
    one who took it. Returns the line, or None if there's no thread."""
    text = " ".join(text.split())[:MAX_NOTE]
    if not text or not thread_kept(checkout):
        return None
    return await _add(database, checkout, sender_id=None, text=text, event=event, only_for=only_for)


async def post_closing(
    database: AsyncDatabase, checkout: dict, *, sender_id: str, line: str, kind: str, note: str | None
) -> dict | None:
    """When one person cancels: the app's line saying so, then their optional note to the other (board E3).
    Posted even if the conversation now reads only, so the other person sees why.

    Returns the last thing posted, for `email_new_message`, or None if there's no thread.
    """
    posted = await post_line(database, checkout, text=line, event=event(kind, sender_id))
    if posted is not None and note and note.strip():
        posted = await _add(database, checkout, sender_id=sender_id, text=note.strip())
    return posted


async def email_new_message(database: AsyncDatabase, message: dict) -> None:
    """Email whoever didn't write `message`, at most once per 10 minutes per thread for each person.

    Run it as a background task, so email trouble never fails the request. Respects the email switch.
    """
    checkout = await get_checkout(database, message["checkout_id"])
    # Before the yes, the new-checkout email already told the author; more emails would nudge her to decide.
    # A private line is that member's own step, so nobody is told about it.
    if checkout is None or checkout["status"] == REQUESTED or message.get("only_for"):
        return
    sender_id = message["sender_id"]
    sender_name = (await full_names_of(database, [sender_id])).get(sender_id, "") if sender_id else ""
    for person in (checkout["reader_id"], checkout["author_id"]):
        if person == sender_id or not await claim_email_slot(database, thread_of(checkout), person):
            continue
        await notify_new_message(
            database,
            message_id=message["_id"],
            checkout_id=checkout["_id"],
            recipient_id=person,
            sender_name=sender_name,
            sent_at=message["sent_at"],
        )


async def mark_read(database: AsyncDatabase, checkout: dict, user_id: str, seen_up_to: datetime) -> None:
    """This member has seen the checkout's conversation up to `seen_up_to` (the newest message the page showed).

    Only ever moves forward, and never past now, so a late or odd request can't hide newer messages.
    """
    await database.message_threads.update_one(
        {"_id": thread_of(checkout), "participants": user_id},
        {"$max": {f"read.{_key(user_id)}": min(as_utc(seen_up_to), datetime.now(UTC))}},
    )


async def checkouts_with_new_messages(
    database: AsyncDatabase, user_id: str, checkouts: list[dict]
) -> set[str]:
    """The ids of the checkouts among these whose conversation has a message or note this member hasn't read.

    For the private "New message" marker on the Checkouts page. Never show it to the other person,
    and never as a count.
    """
    threads_of = {thread_of(checkout): checkout["_id"] for checkout in checkouts}
    threads = database.message_threads.find(
        {"_id": {"$in": list(threads_of)}, "participants": user_id}, {"incoming": 1, "read": 1}
    )
    unread = set()
    async for thread in threads:
        incoming = (thread.get("incoming") or {}).get(user_id)
        read = (thread.get("read") or {}).get(user_id)
        if incoming and (read is None or as_utc(incoming) > as_utc(read)):
            unread.add(threads_of[thread["_id"]])
    return unread


async def claim_email_slot(database: AsyncDatabase, checkout_id: str, user_id: str) -> bool:
    """True, and remembered, if this person may be emailed about this thread now (10-minute gap).

    Claimed in one atomic update, so two messages at the same moment can't both send an email.
    """
    now = datetime.now(UTC)
    claimed = await database.message_threads.find_one_and_update(
        {
            "_id": checkout_id,
            "participants": user_id,
            "$or": [
                {f"emailed.{user_id}": {"$exists": False}},
                {f"emailed.{user_id}": {"$lte": now - EMAIL_GAP}},
            ],
        },
        {"$set": {f"emailed.{_key(user_id)}": now}},
        return_document=ReturnDocument.AFTER,
    )
    return claimed is not None


@on_account_deleted
async def remove_messages_of(database: AsyncDatabase, user_id: str) -> None:
    """When a member deletes their account, every thread they were in goes too, for both people."""
    await database.messages.delete_many({"participants": user_id})
    await database.message_threads.delete_many({"participants": user_id})
