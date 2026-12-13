"""The words and shape of each email Trove sends (docs/design/emails-build-2026-12-08.md, boards Emails M1 to M8 and
Emails2 M9 to M15). The words are the boards' own. Each returns an `Email` (email.py), which writes the HTML and the
plain text from the same blocks.

Codes M1 to M15 are the boards'. Times arrive already in the recipient's own zone (`When`, free-time rows): service.py
formats them.
"""

from trove.notifications.email import (
    INK_2,
    BookCard,
    BookRow,
    Bubble,
    Button,
    ButtonAndLink,
    Code,
    Definitions,
    Email,
    FreeTime,
    Heading,
    Hour,
    Link,
    Para,
    Rule,
    SealedBubble,
    When,
    Where,
    hero_cover,
    hero_hour,
    hero_picture,
)

# ---------- Your account (sent whatever the email switch says) ----------


def verification_code(code: str, email: str) -> Email:
    """M1. No button: the confirm screen is already open where it was asked for."""
    return Email(
        subject=f"Your Trove code: {code}",
        preview=f"Your code is {code}. It works for 15 minutes.",
        kicker="Your account",
        blocks=[
            Heading("Confirm your email"),
            Code(code),
            Para("It works for 15 minutes.", grey=True),
            Rule(),
            Para("If you didn\u2019t sign up for Trove, ignore this email.", small=True, margin="0"),
        ],
        register="utility",
        band=INK_2,
        footer="account",
        account_email=email,
    )


def password_reset_code(code: str, reset_url: str, email: str) -> Email:
    """M2. The button opens "Reset your password." for this address."""
    return Email(
        subject=f"Your Trove password code: {code}",
        preview=f"Your code is {code}. It works for 15 minutes.",
        kicker="Your account",
        blocks=[
            Heading("Reset your password"),
            Code(code),
            Para("It works for 15 minutes.", grey=True),
            Button("Choose a new password", reset_url),
            Rule(),
            Para(
                "If you didn\u2019t ask for this, ignore it. Your password stays the same.",
                small=True,
                margin="0",
            ),
        ],
        register="utility",
        band=INK_2,
        footer="account",
        account_email=email,
    )


def welcome(
    first_name: str, start_url: str, shelf_url: str, shelf_size: tuple[int, int], slot: int | None = None
) -> Email:
    """M3. A shelf of members' books with a space kept for hers; the button opens the Librarian. `slot` is the
    width of the slot's opening when it stands at the shelf's centre, so the band's rule stops under it."""
    return Email(
        subject="Welcome to Trove",
        preview="Your next chapter, from someone who lived it.",
        blocks=[
            Heading(f"Welcome to Trove, {first_name}", big=True),
            Para(
                "Here you meet the people who have lived what you\u2019re going through. "
                "Your own book starts with a conversation with the Librarian."
            ),
            Button("Start my book", start_url),
        ],
        register="moment",
        band=INK_2,
        hero=hero_picture(shelf_url, *shelf_size, "A shelf of books, with a space for yours", slot),
        footer="welcome",
    )


# ---------- Checkouts (each respects the one email switch) ----------


def checkout_requested(
    reader_name: str, reader_first: str, book: BookCard, message: str, checkout_url: str, answer_by: str
) -> Email:
    """M4, to the author: her cover, the reader's note in a speech bubble and nothing else about the reader."""
    return Email(
        subject=f"{reader_name} would like to check out your book",
        preview=f"{reader_name} would like to check out “{book.title}”.",
        kicker=f"A checkout of “{book.title}”",
        blocks=[
            Heading(f"{reader_name} would like to check out your book"),
            Bubble(reader_name, message),
            Button(f"Answer {reader_first}", checkout_url),
            Para(f"Answer by {answer_by}, or the checkout closes quietly.", small=True, margin="14px 0 0"),
        ],
        register="moment",
        band=book.colour,
        hero=hero_cover(book),
    )


def checkout_accepted_for_reader(
    author_name: str,
    author_first: str,
    book: BookCard,
    free_time: list[tuple[str, str]],
    zone: str,
    checkout_url: str,
) -> Email:
    """M5, to the reader. Contact details are never copied into an email (C2)."""
    blocks = [Heading(f"{author_name} said yes"), Para("Pick half an hour in their free time.")]
    if free_time:
        blocks.append(FreeTime(f"{author_first}\u2019s free time", free_time, zone))
    blocks.append(Button("Pick a time", checkout_url))
    return Email(
        subject=f"{author_name} said yes",
        preview="Pick half an hour in their free time.",
        kicker=f"Your checkout of “{book.title}”",
        blocks=blocks,
        register="moment",
        band=book.colour,
        hero=hero_cover(book),
    )


def checkout_accepted_for_author(
    reader_name: str,
    reader_first: str,
    book: BookCard,
    free_time: list[tuple[str, str]],
    zone: str,
    checkout_url: str,
    free_time_url: str,
) -> Email:
    """M6, to the author. No red: there's nothing she has to do."""
    blocks = [
        Heading(f"You said yes to {reader_name}"),
        Para("You\u2019ll hear when they pick half an hour."),
    ]
    if free_time:
        blocks.append(
            FreeTime(
                f"{reader_first} picks from your free time",
                free_time,
                zone,
                change=("Change my free time", free_time_url),
            )
        )
    blocks += [Link("Open the checkout", checkout_url, margin="0"), BookRow(book)]
    return Email(
        subject=f"You said yes to {reader_name}",
        preview=f"{reader_first} picks half an hour in your free time next.",
        kicker="A checkout",
        blocks=blocks,
        band=book.colour,
    )


def new_message(sender_name: str, sent_at: str, book: BookCard, checkout_url: str) -> Email:
    """M7. The bubble is sealed: who and when, never the text (C3)."""
    return Email(
        subject=f"{sender_name} sent you a message",
        preview=f"{sender_name} sent you a message about “{book.title}”.",
        kicker="A conversation",
        blocks=[
            Heading(f"{sender_name} sent you a message"),
            SealedBubble(sender_name, sent_at),
            Button("Read it", checkout_url),
            BookRow(book),
        ],
        band=book.colour,
    )


def time_picked(
    who_first: str, book: BookCard, when: When, short: str, checkout_url: str, calendar_url: str
) -> Email:
    """M8. The hour large with the day beside it; the calendar file is the red action. `short` is "Thursday at
    4:00 PM", for the subject."""
    return _meeting_time(f"{who_first} picked a time", book, when, short, checkout_url, calendar_url)


def time_moved(
    who_first: str, book: BookCard, when: When, short: str, checkout_url: str, calendar_url: str
) -> Email:
    """M8, when the confirmed half-hour moved."""
    return _meeting_time(f"{who_first} moved the meeting", book, when, short, checkout_url, calendar_url)


def _meeting_time(
    heading: str, book: BookCard, when: When, short: str, checkout_url: str, calendar_url: str
) -> Email:
    return Email(
        subject=f"{heading}: {short}",
        preview=f"{when.day}, {when.range}.",
        kicker="A checkout",
        blocks=[
            Heading(heading),
            Hour(when),
            ButtonAndLink(
                Button("Add to my calendar", calendar_url), Link("Open the checkout", checkout_url)
            ),
            BookRow(book),
        ],
        band=book.colour,
    )


def free_time_changed(who_first: str, book: BookCard, checkout_url: str) -> Email:
    """M8, to the reader, when the author's new free time put off the half-hour they'd picked."""
    heading = f"{who_first} changed their free time"
    return Email(
        subject=heading,
        preview=f"{heading}. Pick a time again.",
        kicker="A checkout",
        blocks=[Heading(heading), Button("Pick a time", checkout_url), BookRow(book)],
        band=book.colour,
    )


# ---------- The meeting ----------


def meeting_reminder(
    other_name: str,
    book: BookCard,
    when: When,
    short_time: str,
    checkout_url: str,
    video_link: str | None,
    place_note: str | None,
    day: str = "Today",
) -> Email:
    """M9 to M11, sent up to a day ahead: `day` is "Today" or "Tomorrow" in the reader's zone. The button opens the checkout, where Join the call appears 10 minutes before;
    with no link and no place yet it is "Add a link", which opens the checkout at the field (D5)."""
    if video_link:
        where = Where("camera", _without_scheme(video_link), video_link)
        said = f"{_host(video_link)}."
        action = Button("Open the checkout", checkout_url)
    elif place_note:
        where = Where("pin", place_note)
        said = f"{place_note}."
        action = Button("Open the checkout", checkout_url)
    else:
        where = Where("camera", "No video link yet", muted=True)
        said = "No video link yet."
        action = Button("Add a link", checkout_url)
    return Email(
        subject=f"{day} at {short_time}: you meet {other_name}",
        preview=f"{when.day}, {when.range}. {said}",
        blocks=[Heading(f"You meet {other_name}"), where, action, BookRow(book)],
        register="moment",
        band=book.colour,
        hero=hero_hour(when, day),
    )


def meeting_cancelled(canceller_name: str, book: BookCard, when: When | None, checkout_url: str) -> Email:
    """M12. The same hour as M8, faded, under "Cancelled". Any note they left is in the conversation."""
    blocks = [Heading(f"{canceller_name} cancelled the meeting")]
    if when:
        blocks.append(Hour(when, cancelled=True))
    blocks += [
        Para("Any note they left is in the conversation."),
        Button("Open the conversation", checkout_url),
        BookRow(book),
    ]
    return Email(
        subject=f"{canceller_name} cancelled the meeting",
        preview=f"{canceller_name} cancelled your meeting about “{book.title}”.",
        kicker="Your meeting",
        blocks=blocks,
        band=book.colour,
    )


def checkout_closed(book: BookCard, checkout_url: str) -> Email:
    """M13. Quiet: no band and no red, nothing left to do. Never why (a report is for the Trove team only)."""
    return Email(
        subject=f"Your checkout of “{book.title}” was closed",
        preview="The checkout was closed, and so is its conversation.",
        kicker="A checkout",
        blocks=[
            Heading("This checkout was closed"),
            BookRow(book, foot=False),
            Para("Its conversation is closed too.", margin="0"),
            Link("Open the checkout", checkout_url),
        ],
        register="quiet",
    )


# ---------- The team ----------

AI_AWAY_REASONS = {
    "billing": "Anthropic says the account\u2019s credit balance is too low.",
    "auth": "Anthropic refused the API key (401 or 403): it may have been revoked or lost its access.",
    "budget": "Trove\u2019s own AI budget (AI_BUDGET_USD) is spent.",
}


def ai_away(reason: str, app_url: str) -> Email:
    """M15. To the team, never a member: the AI stopped for a reason a person has to fix."""
    why = AI_AWAY_REASONS.get(reason, reason)
    return Email(
        subject="Trove: the Librarian is away",
        preview=why,
        kicker="For the Trove team",
        blocks=[
            Heading("The AI has stopped answering"),
            Definitions(
                [
                    ("Why", why),
                    ("Members see", "The Librarian is away. Nothing they wrote is lost."),
                    ("Trove", "Tries again every ten minutes and carries on by itself once it works."),
                ]
            ),
            Button("Open Trove", app_url),
        ],
        register="quiet",
        footer="team",
    )


def _without_scheme(url: str) -> str:
    return url.split("://", 1)[-1].rstrip("/")


def _host(url: str) -> str:
    """ "meet.google.com/kfx" → "Google Meet"; any other link → its host."""
    host = _without_scheme(url).split("/", 1)[0].removeprefix("www.")
    known = {"meet.google.com": "Google Meet", "zoom.us": "Zoom", "teams.microsoft.com": "Microsoft Teams"}
    return next(
        (name for domain, name in known.items() if host == domain or host.endswith("." + domain)), host
    )
