"""Sending email. Features call the `notify_*` functions; nothing else sends mail."""

import asyncio
import json
import logging
import smtplib
import ssl
import time
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from email.utils import parseaddr
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from uuid import uuid4

from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool

from trove.auth.service import email_recipient, first_name_of, on_account_deleted, time_zone_of
from trove.books.service import (
    book_art,
    cover_url,
    get_book_of,
    welcome_shelf_books,
    welcome_shelf_size,
    welcome_slot,
)
from trove.checkouts.service import get_checkout
from trove.core.config import Settings, get_settings
from trove.meetings.models import SLOT_MINUTES
from trove.notifications import templates
from trove.notifications.email import BookCard
from trove.notifications.links import unsubscribe_url
from trove.notifications.times import clock, day_word, free_time_rows, long_day, short_when, when, zone_name

logger = logging.getLogger(__name__)

BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email"

# Builds (subject, text, html) from the recipient's unsubscribe link.
MakeMessage = Callable[[str], tuple[str, str, str]]

# Most event emails (a checkout request, an acceptance, a new message) are sent once, from a background
# task, and nothing calls again with the same key. So a send that fails for a passing reason (a timeout,
# the provider busy) is tried again here, after these pauses, before it counts as failed.
RETRY_DELAYS: tuple[float, ...] = (2, 10)
# A record left "pending" this long belongs to a send that never finished (the process stopped mid-way),
# so the next call with its key may take it over instead of calling it a duplicate.
STUCK_AFTER = timedelta(minutes=10)

# An email still failing after those tries goes to the outbox with its rendered message, and is tried again
# after each of these waits in turn. After the last it is given up on, and logged.
OUTBOX_WAITS = (timedelta(minutes=1), timedelta(minutes=10), timedelta(hours=1), timedelta(hours=6))
# Requests start a look at the outbox (`send_due_soon`), at most this often per process.
OUTBOX_LOOK_EVERY = timedelta(minutes=1)
# A try taken by one process is not taken by another for this long, even if that process dies mid-send.
OUTBOX_LEASE = timedelta(minutes=5)
# Stored in place of the unsubscribe link, which is a signed token: the outbox keeps message bodies, never
# anything that works as a credential. The real link is put back at send time.
UNSUBSCRIBE_PLACEHOLDER = "trove-unsubscribe-link-placeholder"


async def ensure_indexes(database: AsyncDatabase) -> None:
    await database.notifications.create_index("user_id", name="notifications_user")
    await database.email_outbox.create_index("next_at", name="email_outbox_next")
    await database.email_outbox.create_index("user_id", name="email_outbox_user")


@on_account_deleted
async def forget_member(database: AsyncDatabase, user_id: str) -> None:
    """A deleted account leaves no record of the emails it was sent, and nothing waiting to be sent."""
    await database.notifications.delete_many({"user_id": user_id})
    await database.email_outbox.delete_many({"user_id": user_id})


def clean_header(value: str) -> str:
    # Member-supplied names can end up in subjects; collapse newlines so they cannot add headers.
    return " ".join(value.split())


def _send_sync(settings: Settings, to: str, subject: str, text: str, html: str) -> None:
    message = EmailMessage()
    message["From"] = clean_header(settings.email_from)
    message["To"] = to
    message["Subject"] = clean_header(subject)
    message.set_content(text)
    message.add_alternative(html, subtype="html")
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
        server.starttls(context=ssl.create_default_context())
        if settings.smtp_user:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(message)


def _send_brevo_sync(settings: Settings, to: str, subject: str, text: str, html: str) -> None:
    """Send through Brevo's web API: plain HTTPS, so it works where SMTP ports are blocked."""
    name, address = parseaddr(clean_header(settings.email_from))
    body = {
        "sender": {"email": address, **({"name": name} if name else {})},
        "to": [{"email": to}],
        "subject": clean_header(subject),
        "textContent": text,
        "htmlContent": html,
    }
    request = Request(
        BREVO_SEND_URL,
        data=json.dumps(body).encode(),
        method="POST",
        headers={
            "api-key": settings.brevo_api_key,
            "content-type": "application/json",
            "accept": "application/json",
        },
    )
    with urlopen(request, timeout=10) as response:  # raises HTTPError for a refusal
        response.read()


def _why(error: Exception) -> str:
    """What to write in the log for a failed send: the kind of error, plus the provider's own reason when
    it gave one (it never includes our key). Never the recipient."""
    if isinstance(error, HTTPError):
        return f"HTTPError {error.code}: {error.read().decode(errors='replace')[:200]}"
    return type(error).__name__


def _passing(error: Exception) -> bool:
    """Whether trying the same send again soon could work: a timeout, a dropped connection or a busy
    provider, but not a refusal (a bad key or address fails the same way every time)."""
    if isinstance(error, HTTPError):
        return error.code == 429 or error.code >= 500
    return isinstance(error, TimeoutError | URLError | ConnectionError | smtplib.SMTPServerDisconnected)


async def notify_once(
    database: AsyncDatabase,
    dedupe_key: str,
    user_id: str,
    make_message: MakeMessage,
    transactional: bool = False,
    outbox: bool = True,
) -> str:
    """Email one member at most once per dedupe_key.

    Returns "sent", "failed", "duplicate", "skipped" (inactive or unsubscribed) or "logged" (no
    SMTP configured: the email is printed instead). A send that fails for a passing reason is tried
    again after RETRY_DELAYS; one that still fails goes to the outbox and is tried again later
    (OUTBOX_WAITS), unless `outbox` is False. The next call with the same key tries it again too, as it
    does one stuck "pending" for STUCK_AFTER. Transactional emails ignore the unsubscribe choice.
    """
    user = await email_recipient(database, user_id)
    if user is None or (not transactional and user.get("email_notifications", True) is False):
        return "skipped"

    settings = get_settings()
    if not settings.smtp_host and not settings.brevo_api_key:
        subject, text, _ = make_message(unsubscribe_url(user_id))
        print(f"[email not configured] To user {user_id}: {subject}\n{text}\n")
        return "logged"

    now = datetime.now(UTC)
    record = {
        "_id": dedupe_key,
        "user_id": user_id,
        "status": "pending",
        "created_at": now,
        "claimed_at": now,
    }
    try:
        await database.notifications.insert_one(record)
    except DuplicateKeyError:
        stuck = now - STUCK_AFTER
        retry = await database.notifications.find_one_and_update(
            {
                "_id": dedupe_key,
                "$or": [
                    {"status": "failed"},
                    {"status": "pending", "claimed_at": {"$lt": stuck}},
                    # Records from before claimed_at was kept.
                    {"status": "pending", "claimed_at": {"$exists": False}, "created_at": {"$lt": stuck}},
                ],
            },
            {"$set": {"status": "pending", "claimed_at": now}},
        )
        if retry is None:
            return "duplicate"

    status = "failed"
    message = None
    try:
        message = make_message(UNSUBSCRIBE_PLACEHOLDER)
        for pause in (*RETRY_DELAYS, None):
            try:
                await _deliver(settings, user, message)
                status = "sent"
                break
            except Exception as error:
                if pause is None or not _passing(error):
                    raise
                logger.info("Email to user %s will be tried again: %s", user_id, _why(error))
                await asyncio.sleep(pause)
    except Exception as error:  # Email trouble must never break the request that triggered it.
        logger.warning("Email to user %s failed: %s", user_id, _why(error))
    await database.notifications.update_one({"_id": dedupe_key}, {"$set": {"status": status}})
    if status == "sent":
        await database.email_outbox.delete_one({"_id": dedupe_key})
    elif outbox and message is not None:
        await _to_outbox(database, dedupe_key, user_id, transactional, message)
    return status


async def _deliver(settings: Settings, user: dict, message: tuple[str, str, str]) -> None:
    """Send one rendered message, with the member's own unsubscribe link put in."""
    link = unsubscribe_url(user["_id"])
    subject, text, html = (part.replace(UNSUBSCRIBE_PLACEHOLDER, link) for part in message)
    send = _send_brevo_sync if settings.brevo_api_key else _send_sync
    await run_in_threadpool(send, settings, user["email"], subject, text, html)


async def _to_outbox(
    database: AsyncDatabase, dedupe_key: str, user_id: str, transactional: bool, message: tuple[str, str, str]
) -> None:
    subject, text, html = message
    now = datetime.now(UTC)
    # Keyed by the dedupe key, so an email is in the outbox at most once. The address is looked up at each
    # try, so an account deleted or unsubscribed meanwhile is respected.
    await database.email_outbox.update_one(
        {"_id": dedupe_key},
        {
            "$set": {
                "user_id": user_id,
                "transactional": transactional,
                "subject": subject,
                "text": text,
                "html": html,
            },
            "$setOnInsert": {"tries": 0, "next_at": now + OUTBOX_WAITS[0], "created_at": now},
        },
        upsert=True,
    )


async def _send_from_outbox(database: AsyncDatabase, entry: dict, now: datetime) -> str:
    key, user_id = entry["_id"], entry["user_id"]
    user = await email_recipient(database, user_id)
    if user is None or (not entry.get("transactional") and user.get("email_notifications", True) is False):
        await database.email_outbox.delete_one({"_id": key})
        await database.notifications.update_one(
            {"_id": key, "status": "failed"}, {"$set": {"status": "skipped"}}
        )
        return "skipped"
    # The dedupe key keeps this at most once: only a send still marked failed is taken. One already sent
    # (by a later call with the same key) leaves the outbox; one in flight elsewhere is left for that send.
    taken = await database.notifications.find_one_and_update(
        {"_id": key, "status": "failed"}, {"$set": {"status": "pending", "claimed_at": now}}
    )
    if taken is None:
        record = await database.notifications.find_one({"_id": key}, {"status": 1})
        if record is None or record["status"] != "pending":
            await database.email_outbox.delete_one({"_id": key})
        return "duplicate"
    try:
        await _deliver(get_settings(), user, (entry["subject"], entry["text"], entry["html"]))
    except Exception as error:
        await database.notifications.update_one({"_id": key}, {"$set": {"status": "failed"}})
        tries = entry.get("tries", 0) + 1
        if tries >= len(OUTBOX_WAITS):
            logger.error(
                "Gave up on an email to user %s after %d outbox tries: %s", user_id, tries, _why(error)
            )
            await database.email_outbox.delete_one({"_id": key})
            return "given up"
        logger.warning("Email to user %s failed again (outbox try %d): %s", user_id, tries, _why(error))
        await database.email_outbox.update_one(
            {"_id": key},
            {"$set": {"tries": tries, "next_at": now + OUTBOX_WAITS[tries], "lease_until": None}},
        )
        return "failed"
    await database.notifications.update_one({"_id": key}, {"$set": {"status": "sent"}})
    await database.email_outbox.delete_one({"_id": key})
    return "sent"


async def send_due(database: AsyncDatabase, *, limit: int = 20) -> list[str]:
    """Try the outbox emails whose wait is over, each taken by one process only. Returns each one's outcome."""
    settings = get_settings()
    if not settings.smtp_host and not settings.brevo_api_key:
        return []
    outcomes = []
    for _ in range(limit):
        now = datetime.now(UTC)
        entry = await database.email_outbox.find_one_and_update(
            {"next_at": {"$lte": now}, "$or": [{"lease_until": None}, {"lease_until": {"$lte": now}}]},
            {"$set": {"lease_until": now + OUTBOX_LEASE}},
            sort=[("next_at", 1)],
        )
        if entry is None:
            break
        outcomes.append(await _send_from_outbox(database, entry, now))
    return outcomes


_last_outbox_look: datetime | None = None
_outbox_tasks: set[asyncio.Task] = set()


def send_due_soon(database: AsyncDatabase) -> None:
    """Called on every request: at most once per OUTBOX_LOOK_EVERY, start a look at the outbox in the
    background. Traffic moves the outbox along sooner than the app's timer (main.py, JOBS) would."""
    global _last_outbox_look
    now = datetime.now(UTC)
    if _last_outbox_look is not None and now - _last_outbox_look < OUTBOX_LOOK_EVERY:
        return
    _last_outbox_look = now

    async def look() -> None:
        try:
            await send_due(database)
        except Exception:  # The outbox must never trouble a request; the next look tries again.
            logger.exception("Looking at the email outbox failed")

    task = asyncio.create_task(look())
    _outbox_tasks.add(task)
    task.add_done_callback(_outbox_tasks.discard)


def checkout_url(checkout_id: str) -> str:
    """A checkout's own page, which holds its whole life: the request, the time, the conversation (brief §3)."""
    return f"{get_settings().frontend_url.rstrip('/')}/checkouts/{checkout_id}"


def calendar_url(checkout_id: str) -> str:
    """The meeting's calendar file. Through the web's own address, as the web reaches the API, so the member's
    sign-in goes with the click."""
    return f"{get_settings().frontend_url.rstrip('/')}/api/meetings/{checkout_id}/invite.ics"


def local_time(moment: datetime, zone) -> str:
    """A moment as one member reads it, in their own zone: "Thursday, December 10 at 4:00 PM EST"."""
    local = moment.astimezone(zone)
    hour = local.hour % 12 or 12
    return f"{local:%A, %B} {local.day} at {hour}:{local:%M} {'AM' if local.hour < 12 else 'PM'} {local.tzname()}"


def _utc(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def _now() -> datetime:
    return datetime.now(UTC)


async def _about(database: AsyncDatabase, checkout_id: str) -> tuple[dict, BookCard] | None:
    """The checkout and the book it's about, with the cover every screen shows for that book: as it is now while it
    is still the author's book, else as it was when checked out. None if the checkout is gone."""
    checkout = await get_checkout(database, checkout_id)
    if checkout is None:
        return None
    book_id = checkout.get("book_id") or checkout_id
    own = await get_book_of(database, checkout["author_id"])
    current = own if own and own.get("_id") == book_id else None
    title = (current or {}).get("title") or checkout["book_title"]
    author = (current or {}).get("author_name") or checkout.get("author_name") or ""
    design = (current or {}).get("design")
    book = BookCard(
        title=title,
        author=author,
        cover=cover_url(book_id, title, author, design),
        colour=book_art(book_id, design)["halo"],
    )
    return checkout, book


async def _first_name(database: AsyncDatabase, user_id: str, full_name: str) -> str:
    return await first_name_of(database, user_id) or full_name.split(" ")[0]


async def notify_checkout_requested(
    database: AsyncDatabase, *, checkout_id: str, reader_name: str, message: str
) -> str:
    """M4: tell an author someone checked out their book, and by when to answer. Sample books have no account, so
    nothing is sent."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    checkout, book = about
    zone = await time_zone_of(database, checkout["author_id"])
    reader_first = await _first_name(database, checkout["reader_id"], reader_name)
    answer_by = long_day(_utc(checkout["expires_at"]), zone)
    return await notify_once(
        database,
        f"checkout-requested:{checkout_id}",
        checkout["author_id"],
        templates.checkout_requested(
            reader_name, reader_first, book, message, checkout_url(checkout_id), answer_by
        ).render,
    )


async def notify_checkout_accepted(
    database: AsyncDatabase, *, checkout_id: str, reader_name: str, author_name: str
) -> None:
    """M5 and M6: tell both people the author said yes, each with her free time in their own zone. Each respects
    their own email setting."""
    from trove.meetings.service import free_time_of  # meetings sends reminders through this module

    about = await _about(database, checkout_id)
    if about is None:
        return
    checkout, book = about
    reader_id, author_id = checkout["reader_id"], checkout["author_id"]
    stretches = (await free_time_of(database, [author_id])).get(author_id, [])
    now = datetime.now(UTC)
    url = checkout_url(checkout_id)

    zone = await time_zone_of(database, reader_id)
    author_first = await _first_name(database, author_id, author_name)
    await notify_once(
        database,
        f"checkout-accepted-reader:{checkout_id}",
        reader_id,
        templates.checkout_accepted_for_reader(
            author_name, author_first, book, free_time_rows(stretches, zone, now), zone_name(zone, now), url
        ).render,
    )
    zone = await time_zone_of(database, author_id)
    reader_first = await _first_name(database, reader_id, reader_name)
    await notify_once(
        database,
        f"checkout-accepted-author:{checkout_id}",
        author_id,
        templates.checkout_accepted_for_author(
            reader_name,
            reader_first,
            book,
            free_time_rows(stretches, zone, now),
            zone_name(zone, now),
            url,
            url,
        ).render,
    )


async def notify_new_message(
    database: AsyncDatabase,
    *,
    message_id: str,
    checkout_id: str,
    recipient_id: str,
    sender_name: str,
    sent_at: datetime,
) -> str:
    """M7: tell one member there's something new in a checkout's thread, never what. Messaging decides when
    (a 10-minute gap)."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    _, book = about
    zone = await time_zone_of(database, recipient_id)
    return await notify_once(
        database,
        f"new-message:{message_id}:{recipient_id}",
        recipient_id,
        templates.new_message(
            sender_name or "A member", clock(_utc(sent_at), zone), book, checkout_url(checkout_id)
        ).render,
    )


async def notify_time_picked(
    database: AsyncDatabase,
    *,
    checkout_id: str,
    picker_id: str,
    picker_name: str,
    start: datetime,
    moved: bool,
) -> str:
    """M8: tell the other person a half-hour was picked, or the picked one moved. Once per person and time."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    checkout, book = about
    other = checkout["author_id"] if picker_id == checkout["reader_id"] else checkout["reader_id"]
    zone = await time_zone_of(database, other)
    start = _utc(start)
    first = await _first_name(database, picker_id, picker_name)
    make = templates.time_moved if moved else templates.time_picked
    return await notify_once(
        database,
        f"time-picked:{checkout_id}:{start.isoformat()}:{other}",
        other,
        make(
            first,
            book,
            when(start, start + timedelta(minutes=SLOT_MINUTES), zone),
            short_when(start, zone),
            checkout_url(checkout_id),
            calendar_url(checkout_id),
        ).render,
    )


async def notify_free_time_changed(
    database: AsyncDatabase, *, checkout_id: str, author_id: str, author_name: str, put_off: datetime
) -> str:
    """M8: tell the reader the author's new free time put off the half-hour they'd picked, so they pick again."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    checkout, book = about
    first = await _first_name(database, author_id, author_name)
    return await notify_once(
        database,
        f"free-time-changed:{checkout_id}:{_utc(put_off).isoformat()}",
        checkout["reader_id"],
        templates.free_time_changed(first, book, checkout_url(checkout_id)).render,
    )


async def notify_meeting_reminder(
    database: AsyncDatabase,
    *,
    checkout_id: str,
    user_id: str,
    other_name: str,
    start: datetime,
    video_link: str | None,
    place_note: str | None,
) -> str:
    """M9 to M11: remind one member of a confirmed meeting. A new time earns a new reminder."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    _, book = about
    zone = await time_zone_of(database, user_id)
    start = _utc(start)
    return await notify_once(
        database,
        f"meeting-reminder:{checkout_id}:{start.isoformat()}:{user_id}",
        user_id,
        templates.meeting_reminder(
            other_name,
            book,
            when(start, start + timedelta(minutes=SLOT_MINUTES), zone),
            clock(start, zone),
            checkout_url(checkout_id),
            video_link,
            place_note,
            day_word(start, zone, _now()),
        ).render,
    )


async def notify_meeting_cancelled(
    database: AsyncDatabase,
    *,
    checkout_id: str,
    recipient_id: str,
    canceller_name: str,
    start: datetime | None,
) -> str:
    """M12: tell the other person a meeting was cancelled after the yes (instead of the new-message email), with
    the time it had, if one was picked."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    _, book = about
    zone = await time_zone_of(database, recipient_id)
    hour = when(_utc(start), _utc(start) + timedelta(minutes=SLOT_MINUTES), zone) if start else None
    return await notify_once(
        database,
        f"meeting-cancelled:{checkout_id}:{recipient_id}",
        recipient_id,
        templates.meeting_cancelled(canceller_name, book, hour, checkout_url(checkout_id)).render,
    )


async def notify_checkout_closed(database: AsyncDatabase, *, checkout_id: str, recipient_id: str) -> str:
    """M13: tell the other person a checkout closed after a report, never why. Not sent to a blocked reader:
    they're told nothing, as after a decline."""
    about = await _about(database, checkout_id)
    if about is None:
        return "skipped"
    _, book = about
    return await notify_once(
        database,
        f"checkout-closed:{checkout_id}:{recipient_id}",
        recipient_id,
        templates.checkout_closed(book, checkout_url(checkout_id)).render,
    )


async def notify_welcome(database: AsyncDatabase, user_id: str, first_name: str) -> str:
    """M3: a shelf of two members' books with a space kept for hers; the button opens the Librarian."""
    from trove.notifications.images import welcome_shelf_url

    books = await welcome_shelf_books(database, user_id)
    shelf = welcome_shelf_url(user_id, books)
    start_url = f"{get_settings().frontend_url.rstrip('/')}/interview"
    return await notify_once(
        database,
        f"welcome:{user_id}",
        user_id,
        templates.welcome(
            first_name, start_url, shelf, welcome_shelf_size(len(books)), welcome_slot(len(books))
        ).render,
    )


async def notify_verification_code(database: AsyncDatabase, user_id: str, code: str, email: str) -> str:
    """M1: send an email verification code. Every code is a new email, and it goes out even if the member turned
    notifications off, since they cannot sign in without it."""
    return await notify_once(
        database,
        f"verification-code:{uuid4()}",
        user_id,
        templates.verification_code(code, email).render,
        transactional=True,
        # A code is a secret and lasts 15 minutes: never stored, and the member asks for a new one.
        outbox=False,
    )


async def notify_password_reset_code(database: AsyncDatabase, user_id: str, code: str, email: str) -> str:
    """M2: send a password reset code. Like a verification code, every one is a new email and ignores the
    member's email setting."""
    # The code goes after the #, so it fills the boxes without ever reaching a server's logs.
    reset_url = f"{get_settings().frontend_url.rstrip('/')}/reset-password?email={quote(email)}#code={code}"
    return await notify_once(
        database,
        f"password-reset-code:{uuid4()}",
        user_id,
        templates.password_reset_code(code, reset_url, email).render,
        transactional=True,
        # A code is a secret and lasts 15 minutes: never stored, and the member asks for a new one.
        outbox=False,
    )


# At most one alert this often, however often the AI flaps between away and back.
AI_ALERT_EVERY_SECONDS = 3600.0
_last_ai_alert: float | None = None


async def notify_ai_away(reason: str) -> str:
    """Tell the team the AI is away for a reason a person must fix (billing, auth, budget). Logged always;
    emailed to AI_ALERT_EMAIL when set. Returns "sent", "failed", "logged" or "limited". Never raises."""
    global _last_ai_alert
    now = time.monotonic()
    if _last_ai_alert is not None and now - _last_ai_alert < AI_ALERT_EVERY_SECONDS:
        return "limited"
    _last_ai_alert = now
    settings = get_settings()
    recipients = [address.strip() for address in settings.ai_alert_email.split(",") if address.strip()]
    logger.error("AI alert: the Librarian is away (%s).", reason)
    if not recipients or (not settings.smtp_host and not settings.brevo_api_key):
        return "logged"
    subject, text, html = templates.ai_away(reason, settings.frontend_url).render("")
    send = _send_brevo_sync if settings.brevo_api_key else _send_sync
    status = "sent"
    for address in recipients:
        try:
            await run_in_threadpool(send, settings, address, subject, text, html)
        except Exception as error:  # An alert that can't be sent must not break the call that tripped it.
            logger.warning("The AI alert email failed: %s", _why(error))
            status = "failed"
    return status
