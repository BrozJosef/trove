import asyncio
from dataclasses import dataclass, field
from datetime import UTC, datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pymongo.asynchronous.database import AsyncDatabase

from trove.ai.client import get_claude
from trove.auth.service import (
    ContactDetailsResponse,
    contact_details_of_many,
    full_names_of,
    get_current_user,
    limit_attempts,
)
from trove.books.service import ON_SHELF, get_book_of, shelf_books_of
from trove.checkouts import service
from trove.checkouts.models import (
    AcceptRequest,
    CancelRequest,
    CheckoutOpening,
    CheckoutPage,
    CheckoutRequest,
    ClosedNotice,
    Contact,
    DidYouMeet,
    LendingCheckout,
    MeetAnswerRequest,
    MyCheckouts,
    PastMeet,
    ReaderBook,
    ReadingCheckout,
    ReportRequest,
    StartNote,
    StartNoteRequest,
)
from trove.checkouts.service import CardNotWritten, CheckoutRefused
from trove.core.database import get_database
from trove.core.errors import CodedError
from trove.interview.service import ask_after_reading
from trove.meetings.service import (
    MeetingRefused,
    calendar_stale,
    check_free_time,
    get_meeting,
    open_meeting,
    send_reminders,
)
from trove.meetings.service import share_free_time as share_author_free_time
from trove.messaging.service import (
    checkouts_with_new_messages,
    event,
    post_closing,
    post_line,
    post_note,
    post_said_yes,
    thread_of_checkout,
)
from trove.notifications.service import (
    notify_checkout_accepted,
    notify_checkout_closed,
    notify_checkout_requested,
    notify_free_time_changed,
    notify_meeting_cancelled,
)

router = APIRouter(prefix="/checkouts", tags=["Checkouts"])

READER_STATUS = {
    service.REQUESTED: "waiting",
    service.ACCEPTED: "accepted",
    service.CANCELLED: "cancelled",
    service.DECLINED: "unavailable",
    service.EXPIRED: "unavailable",
    service.RETURNED: "returned",
}


def refused(error: CheckoutRefused) -> HTTPException:
    if error.code:
        return CodedError(error.status_code, error.detail, error.code)
    return HTTPException(status_code=error.status_code, detail=error.detail)


def reveals(checkout: dict) -> bool:
    """Whether contact details show on this checkout: accepted, a Past meet afterwards (C2, C4), or a meeting
    either person cancelled, so the two can find another time (E3, E4; Josef 2026-12-07). Once it's over, a
    report or block hides them for both (see Lookups.contact for a report made on its own). Never on a checkout
    that wasn't accepted.

    Read fresh each time, so a change in Settings shows up, and nothing is copied onto the checkout.
    After the reading they stay for a Past meet (docs/trove.md §8), and go if the two didn't meet.
    """
    if checkout["status"] == service.ACCEPTED:
        return True
    if checkout.get("reported_by") or checkout.get("conversation_closed"):
        return False
    return service.is_past_meet(checkout) or service.ends.end_of(checkout) == "meeting_cancelled"


def meet_view(checkout: dict, user_id: str, due: datetime | None) -> DidYouMeet | None:
    """This member's side of "Did you meet?": None until it's asked (after the meeting time, `due`)."""
    mine = service.my_answer(checkout, user_id)
    if checkout["status"] == service.RETURNED:
        return DidYouMeet(can_answer=mine not in service.FINAL_ANSWERS, my_answer=mine)
    if not service.is_asking(checkout, user_id, due, datetime.now(UTC)):
        return None
    return DidYouMeet(can_answer=True, my_answer=mine)


@dataclass
class Lookups:
    """Everything a list of checkouts shows about the other people in them, read in one go: each kind of
    data is one database trip, and the trips run at the same time, however many checkouts there are."""

    names: dict[str, str] = field(default_factory=dict)
    contacts: dict[str, ContactDetailsResponse] = field(default_factory=dict)
    books: dict[str, dict] = field(default_factory=dict)
    due: dict[str, datetime] = field(default_factory=dict)
    starts: dict[str, datetime] = field(default_factory=dict)
    meetings: dict[str, dict] = field(default_factory=dict)
    # The others this member has a report with, either way: no Check out again between them.
    reported: set[str] = field(default_factory=set)

    @classmethod
    async def load(
        cls,
        database: AsyncDatabase,
        checkouts: list[dict],
        others: list[str],
        *,
        user_id: str | None = None,
        books: bool = False,
        authors: list[str] | None = None,
    ) -> "Lookups":
        if not checkouts:
            # An empty list shows nobody, so there's nothing to look up.
            return cls()
        revealed = list(
            {other for checkout, other in zip(checkouts, others, strict=True) if reveals(checkout)}
        )

        async def nothing() -> dict:
            return {}

        async def no_reports() -> set[str]:
            return set()

        names, contacts, shelf, meetings, reported = await asyncio.gather(
            full_names_of(database, list(set(others))),
            contact_details_of_many(database, revealed) if revealed else nothing(),
            shelf_books_of(database, list({*others, *(authors or [])})) if books else nothing(),
            service.meetings_of(database, checkouts),
            service.reported_pairs(database, user_id, list({o for o in others if o}))
            if user_id
            else no_reports(),
        )
        starts = {
            checkout_id: service.as_utc(meeting["start"])
            for checkout_id, meeting in meetings.items()
            if meeting.get("start")
        }
        return cls(
            names=names,
            contacts=contacts,
            books=shelf,
            due=service.due_times(checkouts, meetings),
            starts=starts,
            meetings=meetings,
            reported=reported,
        )

    def turn(self, checkout: dict, user_id: str, now: datetime) -> dict:
        turn, step, step_at = service.turn_of(
            checkout,
            user_id,
            due=self.due.get(checkout["_id"]),
            meeting=self.meetings.get(checkout["_id"]),
            now=now,
        )
        return {"turn": turn, "step": step, "step_at": step_at}

    def ending(self, checkout: dict, user_id: str, other_id: str | None, now: datetime) -> dict:
        """The end card's fields (ends.py), and the confirmed meeting's link, place and calendar state."""
        meeting = self.meetings.get(checkout["_id"]) if checkout["status"] == service.ACCEPTED else None
        return {
            **service.view_of_end(checkout, user_id, reported=other_id in self.reported, now=now),
            "meeting_link": (meeting or {}).get("video_link"),
            "meeting_place": (meeting or {}).get("place_note"),
            "calendar_stale": calendar_stale(meeting, user_id),
            "meeting_was": self.starts.get(checkout["_id"])
            if checkout["status"] != service.ACCEPTED
            else None,
        }

    def meeting_start(self, checkout: dict) -> datetime | None:
        """The confirmed time, only while the checkout is accepted: after the reading it's history."""
        return self.starts.get(checkout["_id"]) if checkout["status"] == service.ACCEPTED else None

    def contact(self, checkout: dict, other_id: str) -> Contact | None:
        # After the end, any report between the two hides contact for both (Josef, 2026-12-07); while a checkout
        # is on, a report alone changes nothing visible.
        hidden = checkout["status"] != service.ACCEPTED and other_id in self.reported
        details = self.contacts.get(other_id) if reveals(checkout) and not hidden else None
        return Contact.model_validate(details.model_dump()) if details else None

    def design(self, checkout: dict) -> str | None:
        """The checked-out book's cover design, while it's on the shelf."""
        book = self.books.get(checkout["author_id"])
        return book.get("design") if book and book["_id"] == checkout["book_id"] else None

    def book(self, other_id: str) -> ReaderBook | None:
        book = self.books.get(other_id)
        return ReaderBook(id=book["_id"], title=book["title"], design=book.get("design")) if book else None


def cancelled_by(checkout: dict, user_id: str) -> str | None:
    if checkout["status"] != service.CANCELLED or not checkout.get("cancelled_by"):
        return None
    return "you" if checkout["cancelled_by"] == user_id else "them"


async def reading_views(database: AsyncDatabase, checkouts: list[dict]) -> list[ReadingCheckout]:
    authors = [checkout["author_id"] for checkout in checkouts]
    reader = checkouts[0]["reader_id"] if checkouts else None
    found = await Lookups.load(database, checkouts, authors, user_id=reader, books=True)
    now = datetime.now(UTC)
    return [
        ReadingCheckout(
            id=checkout["_id"],
            book_id=checkout["book_id"],
            book_title=checkout["book_title"],
            book_design=found.design(checkout),
            # Authors' current names; the name saved on the checkout covers sample books with no account.
            author_name=found.names.get(checkout["author_id"]) or checkout["author_name"],
            card=service.card_of(checkout),
            # A blocked reader's checkout reads like a decline: never "cancelled" (board E8).
            status="unavailable"
            if service.ends.end_for(checkout, checkout["reader_id"]) == "unavailable"
            else READER_STATUS[checkout["status"]],
            created_at=checkout["created_at"],
            expires_at=checkout["expires_at"] if checkout["status"] == service.REQUESTED else None,
            author_contact=found.contact(checkout, checkout["author_id"]),
            did_you_meet=meet_view(checkout, checkout["reader_id"], found.due.get(checkout["_id"])),
            meeting_start=found.meeting_start(checkout),
            cancelled_by=cancelled_by(checkout, checkout["reader_id"]),
            **found.turn(checkout, checkout["reader_id"], now),
            **found.ending(checkout, checkout["reader_id"], checkout["author_id"], now),
        )
        for checkout in checkouts
    ]


def author_status(checkout: dict) -> str:
    if checkout["status"] == service.ACCEPTED:
        return "accepted"
    return "waiting" if checkout["status"] == service.REQUESTED else "closed"


def unavailable_because(checkout: dict) -> str | None:
    """For the author only: a decline or a lapse, which the reader sees the same way."""
    if service.ends.end_for(checkout, checkout["author_id"]) != "unavailable":
        return None
    return "declined" if checkout["status"] == service.DECLINED else "expired"


async def lending_views(database: AsyncDatabase, checkouts: list[dict]) -> list[LendingCheckout]:
    readers = [checkout["reader_id"] for checkout in checkouts]
    author = checkouts[0]["author_id"] if checkouts else None
    found = await Lookups.load(
        database, checkouts, readers, user_id=author, books=True, authors=[author] if author else []
    )
    now = datetime.now(UTC)
    return [
        LendingCheckout(
            id=checkout["_id"],
            book_id=checkout["book_id"],
            book_title=checkout["book_title"],
            book_design=found.design(checkout),
            reader_name=found.names.get(checkout["reader_id"], ""),
            reader_book=found.book(checkout["reader_id"]),
            card=service.card_of(checkout),
            status=author_status(checkout),
            created_at=checkout["created_at"],
            expires_at=checkout["expires_at"] if checkout["status"] == service.REQUESTED else None,
            reader_contact=found.contact(checkout, checkout["reader_id"]),
            did_you_meet=meet_view(checkout, checkout["author_id"], found.due.get(checkout["_id"])),
            meeting_start=found.meeting_start(checkout),
            cancelled_by=cancelled_by(checkout, checkout["author_id"]),
            **found.turn(checkout, checkout["author_id"], now),
            **{
                key: value
                for key, value in found.ending(
                    checkout, checkout["author_id"], checkout["reader_id"], now
                ).items()
                if key != "can_check_out_again"
            },
            can_unblock=service.can_unblock(checkout, checkout["author_id"]),
            unavailable_because=unavailable_because(checkout),
        )
        for checkout in checkouts
    ]


@router.post("", response_model=ReadingCheckout, status_code=201)
async def check_out(
    data: CheckoutRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> ReadingCheckout:
    """Check out a book with a reader card: who you are and what you're trying to figure out. Your own book
    must be finished first (on the shelf, or taken down since): without it, 409 with `code` "needs_own_book". You can have 3 open checkouts at
    a time."""
    await limit_attempts(request, database, f"check-out:{user['_id']}", limit=10, seconds=3600)
    try:
        checkout = await service.check_out(
            database, reader_id=user["_id"], book_id=data.book_id, card=data.card
        )
    except CheckoutRefused as error:
        raise refused(error) from None
    if await service.asked_again_soon(database, checkout):
        # Checking out, cancelling and checking out again mustn't become a stream of emails to the author: the
        # new checkout waits on her Checkouts page.
        return (await reading_views(database, [checkout]))[0]
    reader_name = (await full_names_of(database, [user["_id"]])).get(user["_id"], user["first_name"])
    background_tasks.add_task(
        notify_checkout_requested,
        database,
        checkout_id=checkout["_id"],
        reader_name=reader_name,
        message=service.card_of(checkout),
    )
    return (await reading_views(database, [checkout]))[0]


@router.post("/start-note", response_model=StartNote)
async def start_note(
    data: StartNoteRequest,
    request: Request,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
    claude=Depends(get_claude),
) -> StartNote:
    """The Librarian's start for your checkout note, written only from your own book and the author's chapters, and on Check out again from what the two of you said last time. Nothing is
    saved or sent. When the reader asks for a start again ("Ask the Librarian for a start"), pass the starts
    already offered in `avoid` to get a different one. 502 when the Librarian couldn't write one just now."""
    await limit_attempts(request, database, f"start-note:{user['_id']}", limit=20, seconds=3600)
    try:
        book, first_name = await service.card_book_to_check_out(database, data.book_id, user["_id"])
    except CheckoutRefused as error:
        raise refused(error) from None
    own = await get_book_of(database, user["_id"])
    reader_book = own if own and own.get("status") == ON_SHELF else None
    last_time = await earlier_talk(database, user["_id"], data.book_id)
    try:
        note, chapter_title = await service.write_start(
            claude,
            book=book,
            first_name=first_name,
            reader_book=reader_book,
            last_time=last_time,
            avoid=data.avoid,
        )
    except CardNotWritten:
        raise HTTPException(status_code=502, detail="I couldn\u2019t write a start just now.") from None
    return StartNote(
        note=note,
        chapter_title=chapter_title,
        from_your_book=reader_book is not None,
        from_last_time=last_time is not None,
    )


async def earlier_talk(database: AsyncDatabase, reader_id: str, book_id: str) -> list[dict] | None:
    """What the two said in their earlier checkouts of this book, for a Check out again start: each person's
    words, oldest first, marked as the reader's or the author's. None the first time."""
    latest, _ = await service.opening(database, reader_id, book_id)
    if latest is None or latest.get("open"):
        return None
    chain, stored = await thread_of_checkout(database, latest)
    said = [
        {"by": "reader", "text": checkout["message"], "at": service.as_utc(checkout["created_at"])}
        for checkout in chain
    ]
    said += [
        {
            "by": "reader" if message["sender_id"] == reader_id else "author",
            "text": message["text"],
            "at": service.as_utc(message["sent_at"]),
        }
        for message in stored
        if message.get("sender_id")
    ]
    said.sort(key=lambda entry: entry["at"])
    return [{"by": entry["by"], "text": entry["text"]} for entry in said] or None


@router.get("", response_model=MyCheckouts)
async def my_checkouts(
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> MyCheckouts:
    """Books you've checked out, and checkouts of your book, each with whose turn it is; your private turn
    figures; and checkouts closed because the other person left Trove (until dismissed, 14 days at most)."""
    # Meeting reminders have no scheduled job; the page most members open is where they go out.
    background_tasks.add_task(send_reminders, database)
    reading, lending = await service.checkouts_page_of(database, user["_id"])
    reading_list, lending_list, unread, notices = await asyncio.gather(
        reading_views(database, reading),
        lending_views(database, lending),
        checkouts_with_new_messages(database, user["_id"], [*reading, *lending]),
        service.closed_notices(database, user["_id"]),
    )
    items = [*reading_list, *lending_list]
    for item in items:
        item.new_messages = item.id in unread
    scheduled = [item for item in items if item.meeting_start]
    return MyCheckouts(
        reading=reading_list,
        lending=lending_list,
        your_turn=sum(item.turn == "yours" for item in items),
        their_turn=sum(item.turn == "theirs" for item in items),
        closed=[
            ClosedNotice(
                id=notice["_id"],
                book_title=notice["book_title"],
                other_name=notice.get("other_name", ""),
                you_were="reader" if notice["reader_id"] == user["_id"] else "author",
                closed_at=service.as_utc(notice["closed_at"]),
            )
            for notice in notices
        ],
        next_reading=min(scheduled, key=lambda item: item.meeting_start).id if scheduled else None,
    )


@router.get("/for-book/{book_id}", response_model=CheckoutOpening)
async def for_book(
    book_id: str,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> CheckoutOpening:
    """What Check out on this book opens: your latest checkout of it (the new one continues its page and
    conversation), and whether a new one can start now (no finished book of your own, S5 three open, S6 not
    available). Nothing is saved."""
    try:
        latest, refusal = await service.opening(database, user["_id"], book_id)
    except CheckoutRefused as error:
        raise refused(error) from None
    reasons = {
        service.NEEDS_OWN_BOOK: "needs_own_book",
        service.TOO_MANY: "too_many",
        service.UNAVAILABLE: "unavailable",
    }
    return CheckoutOpening(
        checkout_id=latest["_id"] if latest else None,
        open=bool(latest and latest.get("open")),
        refused=reasons.get(refusal) if refusal else None,
    )


async def end_by_cancel(
    database: AsyncDatabase,
    background_tasks: BackgroundTasks,
    checkout_id: str,
    user: dict,
    note: str | None,
) -> None:
    """Cancel for either person, with the line the ends table gives (ends.py): before the yes "Bea cancelled the
    checkout.", after it "Ingrid cancelled the meeting." and their optional note, with an email to the other."""
    checkout = await service.cancel_any(database, checkout_id, user["_id"])
    name = (await full_names_of(database, [user["_id"]])).get(user["_id"]) or user["first_name"]
    if not checkout.get("answered_at"):
        await post_line(
            database,
            checkout,
            text=f"{name} cancelled the checkout.",
            event=event("checkout_cancelled", user["_id"]),
        )
        return
    await post_closing(
        database,
        checkout,
        sender_id=user["_id"],
        line=f"{name} cancelled the meeting.",
        kind="meeting_cancelled",
        note=note,
    )
    other = checkout["author_id"] if user["_id"] == checkout["reader_id"] else checkout["reader_id"]
    meeting = await get_meeting(database, checkout["_id"])
    background_tasks.add_task(
        notify_meeting_cancelled,
        database,
        checkout_id=checkout["_id"],
        recipient_id=other,
        canceller_name=name,
        start=(meeting or {}).get("start") or None,
    )


@router.post("/{checkout_id}/cancel", status_code=204, response_class=Response)
async def cancel(
    checkout_id: str,
    background_tasks: BackgroundTasks,
    data: CancelRequest | None = None,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """Cancel a checkout. Before the yes, the reader withdraws it, and the conversation closes. After the yes,
    either of you can: it ends, the copy returns, the conversation gets a line saying so and your optional
    note, and stays open 7 days, then reads only."""
    try:
        await end_by_cancel(database, background_tasks, checkout_id, user, data.note if data else None)
    except CheckoutRefused as error:
        raise refused(error) from None
    return Response(status_code=204)


@router.post("/{checkout_id}/report", status_code=204, response_class=Response)
async def report(
    checkout_id: str,
    data: ReportRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """Report a problem to the Trove team. Only the team sees it. With `cancel`, or an author's `block`, the
    checkout closes for both at once and the copy returns; only you get a line saying so. After any report,
    neither of you can check out the other's book again."""
    await limit_attempts(request, database, f"checkout-report:{user['_id']}", limit=10, seconds=86400)
    checkout = await service.get_checkout_for(database, checkout_id, user["_id"])
    if checkout is None or checkout.get("closed_reason") == service.ACCOUNT_DELETED:
        raise HTTPException(status_code=404, detail="We couldn\u2019t find that checkout.")
    try:
        closed = await service.report(
            database,
            checkout,
            user["_id"],
            reason=data.reason,
            details=data.details,
            cancel=data.cancel,
            block=data.block,
        )
    except CheckoutRefused as error:
        raise refused(error) from None
    if data.cancel or data.block:
        await post_line(
            database,
            closed,
            text="You reported a problem. The conversation is closed.",
            event=event("reported", user["_id"]),
            only_for=user["_id"],
        )
        other = closed["author_id"] if user["_id"] == closed["reader_id"] else closed["reader_id"]
        # A blocked reader is told nothing, as after a decline.
        if other and not (data.block and other == closed["reader_id"]):
            background_tasks.add_task(
                notify_checkout_closed, database, checkout_id=closed["_id"], recipient_id=other
            )
    return Response(status_code=204)


@router.post("/{checkout_id}/unblock", status_code=204, response_class=Response)
async def unblock(
    checkout_id: str,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """Undo your block on this checkout's reader. The usual rules apply again: they can check out your book 30
    days after this checkout closed. The conversation stays closed. 409 if they aren't blocked."""
    try:
        await service.unblock(database, checkout_id, user["_id"])
    except CheckoutRefused as error:
        raise refused(error) from None
    return Response(status_code=204)


@router.post("/{checkout_id}/hide", status_code=204, response_class=Response)
async def hide(
    checkout_id: str,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """Remove a closed checkout or a Past meet from your own index. The other person keeps theirs."""
    try:
        await service.hide(database, checkout_id, user["_id"])
    except CheckoutRefused as error:
        raise refused(error) from None
    return Response(status_code=204)


@router.post("/{checkout_id}/accept", response_model=LendingCheckout)
async def accept(
    checkout_id: str,
    background_tasks: BackgroundTasks,
    data: AcceptRequest | None = None,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> LendingCheckout:
    """Say yes to a checkout of your book, with the free time you painted ("Say yes and send these"). Your free
    time is yours, so it's the same in all your checkouts. Both of you now see each other's contact details,
    and the conversation says you said yes."""
    now = datetime.now(UTC)
    stretches = [(s.start, s.end) for s in data.stretches] if data else []
    try:
        # Before the yes: a refusal afterwards would leave it said, with no emails and no line about it.
        check_free_time(stretches, now)
        checkout = await service.accept(database, checkout_id, user["_id"])
    except CheckoutRefused as error:
        raise refused(error) from None
    except MeetingRefused as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail) from None
    await open_meeting(database, checkout)
    off: dict[str, datetime] = {}
    if stretches:
        _, off, _ = await share_author_free_time(database, checkout, user["_id"], stretches, now)
    await post_said_yes(database, checkout, user["_id"])
    names = await full_names_of(database, [checkout["reader_id"], checkout["author_id"]])
    # Her free time is hers in all her checkouts, so a yes can put off a time picked in another one: that
    # conversation hears it as the free-time route says it (board C4).
    author_name = names.get(checkout["author_id"]) or user["first_name"]
    for changed, start in off.items():
        await post_note(
            database,
            changed,
            f"{author_name} changed their free time. The time you'd picked is off.",
            event("free_time_changed", user["_id"], start),
        )
        background_tasks.add_task(
            notify_free_time_changed,
            database,
            checkout_id=changed,
            author_id=user["_id"],
            author_name=author_name,
            put_off=start,
        )
    background_tasks.add_task(
        notify_checkout_accepted,
        database,
        checkout_id=checkout["_id"],
        # Fallbacks so a subject line never starts with an empty name.
        reader_name=names.get(checkout["reader_id"]) or "A reader",
        author_name=names.get(checkout["author_id"]) or checkout["author_name"] or "The author",
    )
    return (await lending_views(database, [checkout]))[0]


@router.post("/{checkout_id}/decline", status_code=204, response_class=Response)
async def decline(
    checkout_id: str,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> Response:
    """Say no to a checkout of your book. The reader sees "this book isn't available right now"."""
    try:
        await service.decline(database, checkout_id, user["_id"])
    except CheckoutRefused as error:
        raise refused(error) from None
    return Response(status_code=204)


@router.post("/{checkout_id}/met", response_model=DidYouMeet)
async def did_you_meet(
    checkout_id: str,
    data: MeetAnswerRequest,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> DidYouMeet:
    """Answer "Did you meet?" for yourself. Your answer is never shown to the other person."""
    try:
        checkout = await service.answer_did_you_meet(database, checkout_id, user["_id"], data.answer)
    except CheckoutRefused as error:
        raise refused(error) from None
    await post_line(database, checkout, **service.answer_line(checkout, user["_id"], data.answer))
    if service.is_past_meet(checkout):
        # Each reading grows the book (I6): the author gets one quick question. Safe to call again.
        await ask_after_reading(database, checkout["author_id"], checkout["_id"])
    due = (await service.question_due_times(database, [checkout])).get(checkout["_id"])
    view = meet_view(checkout, user["_id"], due)
    return view or DidYouMeet(can_answer=False, my_answer=service.my_answer(checkout, user["_id"]))


@router.get("/past-meets", response_model=list[PastMeet])
async def past_meets(
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> list[PastMeet]:
    """The people you've met through checkouts, newest first, with their contact details."""
    checkouts = await service.past_meet_checkouts(database, user["_id"])
    others = [c["author_id"] if c["reader_id"] == user["_id"] else c["reader_id"] for c in checkouts]
    found = await Lookups.load(database, checkouts, others, user_id=user["_id"], books=True)
    meets = [
        PastMeet(
            checkout_id=checkout["_id"],
            book_title=checkout["book_title"],
            you_were="reader" if checkout["reader_id"] == user["_id"] else "author",
            other_name=found.names.get(other)
            or (checkout["author_name"] if other == checkout["author_id"] else ""),
            other_book=found.book(other),
            contact=found.contact(checkout, other),
            met_on=service.as_utc(checkout["returned_at"]),
            did_you_meet=meet_view(checkout, user["_id"], found.due.get(checkout["_id"])),
        )
        for checkout, other in zip(checkouts, others, strict=True)
    ]
    return meets


@router.get("/{checkout_id}", response_model=CheckoutPage)
async def checkout_page(
    checkout_id: str,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> CheckoutPage:
    """One checkout's page, from either side. Any checkout of a conversation opens its newest (Check out again);
    a closed one or a Past meet opens read-only. 404 if it isn't yours or is gone."""
    checkout = await service.newest_of(database, checkout_id, user["_id"])
    if checkout is None:
        raise HTTPException(status_code=404, detail="We couldn\u2019t find that checkout.")
    # The page draws its NEW rule from this, so it is read here before the page marks the conversation read.
    unread = checkout["_id"] in await checkouts_with_new_messages(database, user["_id"], [checkout])
    if checkout["reader_id"] == user["_id"]:
        reading = (await reading_views(database, [checkout]))[0]
        reading.new_messages = unread
        return CheckoutPage(you_are="reader", reading=reading)
    lending = (await lending_views(database, [checkout]))[0]
    lending.new_messages = unread
    return CheckoutPage(you_are="author", lending=lending)
