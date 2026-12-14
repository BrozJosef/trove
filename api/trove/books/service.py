"""The `books` collection and the contract functions other features call (docs/plan.md, "Contracts")."""

import asyncio
import base64
import binascii
import re
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from trove.auth.service import cwru_lines_of, full_names_of, on_account_deleted
from trove.books import bookmarks, covers, tombstones
from trove.books.models import CAN_CHECK_OUT, DEFAULT_COPIES, MyBookResponse, can_be_checked_out  # noqa: F401 (contract)
from trove.books.partners import PARTNER_SHELF_LIMIT, PARTNER_SHELVES

ON_SHELF = "on_shelf"
# Taken down by its author: not on the shelf, not openable by readers, still theirs to work on.
OFF_SHELF = "off_shelf"
PUBLISHED = (ON_SHELF, OFF_SHELF)
DRAFT = "draft"
# Edits closer together than this are one burst: undo goes back to before the first of them, not to the
# half-typed text of the last autosave.
UNDO_BURST = timedelta(minutes=10)
# How often a save is tried again when something else changed the book between reading and writing it.
SAVE_TRIES = 5
# Books have 3 to 5 chapters (docs/trove.md §4), so removing one stops at three.
MIN_CHAPTERS = 3
# Covers are plain white until a cover direction is chosen.
WHITE_COVER = "cover-1"
# Everything a reader-facing caller may receive. Anything else on the document (and anything added
# to it later) stays private unless it is listed here.
PUBLIC_FIELDS = {
    "_id": 1,
    "author_id": 1,
    "title": 1,
    "author_name": 1,
    "cover_style": 1,
    "design": 1,
    "blurb": 1,
    "chapters.id": 1,
    "chapters.title": 1,
    "chapters.text": 1,
    # Chapters from before 2026-12-05, until scripts/migrate_chapter_text.py has run.
    "chapters.summary": 1,
    "chapters.body": 1,
    # The topics an author lists for a call, in their words: searchable, and shown once the book page shows them.
    "ask_me_about": 1,
    # Where an unclaimed book was written from (unclaimed.py), as the parts of one line.
    "source_note": 1,
    "author_cwru": 1,
    "copies": 1,
    "published_at": 1,
    # A book made for someone who hasn't joined yet (unclaimed.py). Its `author_id` is a placeholder, not a member.
    "unclaimed": 1,
    # A made-up sample (samples.py): no member behind it either.
    "is_sample": 1,
}
# A shelf card's fields: PUBLIC_FIELDS without the chapters, which a card never shows and which are most of a book's
# size, so browsing the shelf doesn't read every chapter's text from the database.
CARD_FIELDS = {field: 1 for field in PUBLIC_FIELDS if not field.startswith("chapters.")}
SHELF_SORT = [("published_at", DESCENDING), ("_id", DESCENDING)]


async def ensure_indexes(database: AsyncDatabase) -> None:
    # One book per member (docs/trove.md §3), even if two requests create one at the same moment.
    await database.books.create_index("author_id", unique=True, name="books_author_unique")
    await database.books.create_index([("status", 1), *SHELF_SORT], name="books_shelf_newest_first")
    await database.books.create_index([("shelf", 1), ("status", 1), *SHELF_SORT], name="books_partner_shelf")
    await bookmarks.ensure_indexes(database)


async def get_public_book(database: AsyncDatabase, book_id: str) -> dict | None:
    """The book as readers see it, or None if it isn't on the shelf.

    `author_name` is the author's full name. Includes `author_id` and `copies` for other features' own
    logic; neither may be shown to a reader. Never includes employer, title, links or contact details.
    """
    return await _named(
        database, await database.books.find_one({"_id": book_id, "status": ON_SHELF}, PUBLIC_FIELDS)
    )


async def partner_shelves(database: AsyncDatabase) -> list[dict]:
    """Each partner shelf that has books on the shelf: its key, its title and its books as shelf cards, newest
    first. Shelves with no books are left out."""
    shelves = []
    for key, title in PARTNER_SHELVES.items():
        found = (
            await database.books.find({"shelf": key, "status": ON_SHELF}, CARD_FIELDS)
            .sort(SHELF_SORT)
            .limit(PARTNER_SHELF_LIMIT)
            .to_list()
        )
        if found:
            await with_author_names(database, found)
            shelves.append({"key": key, "title": title, "books": found})
    return shelves


async def shelf_cards(database: AsyncDatabase, book_ids: list[str]) -> list[dict]:
    """Those books that are on the shelf, as shelf cards (CARD_FIELDS, with the author's name), in the order
    given. A book whose copies are all out is still here: it opens from a direct link."""
    found = await database.books.find({"_id": {"$in": book_ids}, "status": ON_SHELF}, CARD_FIELDS).to_list()
    await with_author_names(database, found)
    by_id = {book["_id"]: book for book in found}
    return [by_id[book_id] for book_id in book_ids if book_id in by_id]


async def get_book_of(database: AsyncDatabase, user_id: str) -> dict | None:
    """That member's own book, whatever its status, or None if they don't have one yet."""
    return await _named(database, await database.books.find_one({"author_id": user_id}))


async def has_finished_book(database: AsyncDatabase, user_id: str) -> bool:
    """Contract: whether that member has finished their book: on the shelf, or taken down since. A draft doesn't
    count, nor a deleted book."""
    found = await database.books.count_documents(
        {"author_id": user_id, "status": {"$in": PUBLISHED}}, limit=1
    )
    return found > 0


async def shelf_books_of(database: AsyncDatabase, author_ids: list[str]) -> dict[str, dict]:
    """Each author's book if it's on the shelf, by author id: `_id`, `title` and `design` only, in one trip."""
    books = database.books.find(
        {"author_id": {"$in": author_ids}, "status": ON_SHELF}, {"title": 1, "author_id": 1, "design": 1}
    )
    return {book["author_id"]: book async for book in books}


async def list_shelf(
    database: AsyncDatabase,
    *,
    limit: int,
    after: str | None = None,
    can_check_out_only: bool = False,
    cards_only: bool = False,
    partner_books: bool = True,
) -> list[dict]:
    """Books on the shelf, newest first, in the same shape as `get_public_book`. `can_check_out_only` leaves out
    unclaimed and sample books (`can_be_checked_out`); `cards_only` leaves out the chapters (CARD_FIELDS);
    `partner_books=False` leaves out the books standing on a partner shelf (partners.py).

    A book whose copies are all out quietly leaves the shelf until one comes back (docs/trove.md §6).
    It still opens from a direct link. `after` is `shelf_cursor(...)` of the last book of the
    previous page. Raises ValueError if it is malformed.
    """
    # Imported here because checkouts already imports this module.
    from trove.checkouts.service import fully_checked_out

    shelf: list[dict] = []
    # Hidden books would leave a page short, so keep reading until it's full or the shelf runs out.
    while len(shelf) < limit:
        query: dict = {"status": ON_SHELF, **(CAN_CHECK_OUT if can_check_out_only else {})}
        if not partner_books:
            query["shelf"] = {"$nin": list(PARTNER_SHELVES)}
        if after is not None:
            published_at, book_id = _decode_cursor(after)
            query["$or"] = [
                {"published_at": {"$lt": published_at}},
                {"published_at": published_at, "_id": {"$lt": book_id}},
            ]
        fields = CARD_FIELDS if cards_only else PUBLIC_FIELDS
        batch = await database.books.find(query, fields).sort(SHELF_SORT).limit(limit).to_list()
        if not batch:
            break
        # Which copies are out, and the authors' names, read at the same time.
        lent, _ = await asyncio.gather(fully_checked_out(database, batch), with_author_names(database, batch))
        shelf.extend(book for book in batch if book["_id"] not in lent)
        after = shelf_cursor(batch[-1])
    return shelf[:limit]


async def all_shelved_books(database: AsyncDatabase) -> list[dict]:
    """Every book on the shelf, in shelf order and the shape of `get_public_book`, including books whose
    copies are all out. For jobs that must cover the whole shelf, such as the Librarian's catalogue;
    readers browse with `list_shelf`, which hides those."""
    return await database.books.find({"status": ON_SHELF}, PUBLIC_FIELDS).sort(SHELF_SORT).to_list()


async def with_author_names(database: AsyncDatabase, books: list[dict]) -> list[dict]:
    """Set each book's `author_name` to its author's current full name from their account.

    The name stored on the book is kept only where there's no account behind it (sample books).
    """
    authors = list({book["author_id"] for book in books})
    names, cwru = await asyncio.gather(full_names_of(database, authors), cwru_lines_of(database, authors))
    for book in books:
        book["author_name"] = names.get(book["author_id"]) or book.get("author_name", "")
        # The plate's CWRU line: from the author's account, else what an unclaimed book was seeded with.
        book["author_cwru"] = cwru.get(book["author_id"]) or book.get("author_cwru")
    return books


async def random_shelf_books(
    database: AsyncDatabase, size: int, *, can_check_out_only: bool = False
) -> list[dict]:
    """Up to `size` books picked at random from the shelf, in the same shape as `get_public_book`. Books whose
    copies are all out are left out, as on the shelf; `can_check_out_only` leaves out unclaimed and sample books."""
    from trove.checkouts.service import fully_checked_out

    sample = await (
        await database.books.aggregate(
            [
                {"$match": {"status": ON_SHELF, **(CAN_CHECK_OUT if can_check_out_only else {})}},
                {"$sample": {"size": size}},
                {"$project": PUBLIC_FIELDS},
            ]
        )
    ).to_list()
    if not sample:
        return []
    lent, _ = await asyncio.gather(fully_checked_out(database, sample), with_author_names(database, sample))
    return [book for book in sample if book["_id"] not in lent]


def shelf_cursor(book: dict) -> str:
    """An opaque position on the shelf, for `list_shelf(after=...)`."""
    raw = f"{book['published_at'].isoformat()}|{book['_id']}"
    return base64.urlsafe_b64encode(raw.encode()).decode()


def _decode_cursor(cursor: str) -> tuple[datetime, str]:
    try:
        published_at, book_id = base64.urlsafe_b64decode(cursor.encode()).decode().split("|", 1)
        return datetime.fromisoformat(published_at), book_id
    except (binascii.Error, UnicodeDecodeError, ValueError):
        raise ValueError("Invalid shelf cursor.") from None


STATE_OF_STATUS = {DRAFT: "drafted", ON_SHELF: "shelved", OFF_SHELF: "taken_down"}


async def book_state_of(database: AsyncDatabase, user_id: str) -> str:
    """Where this member is with their own book: one of `models.BookState`."""
    # Imported here because the interview feature imports this module.
    from trove.interview.service import REVEAL_STAGES, open_interview_stage

    book = await database.books.find_one({"author_id": user_id}, {"status": 1})
    if book is not None:
        return STATE_OF_STATUS[book["status"]]
    stage = await open_interview_stage(database, user_id)
    if stage is None:
        return "none"
    # Past the questions, the book is saved only once a title is chosen: until then the reveal waits for them.
    return "at_reveal" if stage in REVEAL_STAGES else "in_progress"


class BookExists(Exception):
    """The member already has a book; there is one per member."""


def my_book_view(book: dict, *, undoable: bool = True) -> MyBookResponse:
    """A member's own book as its author sees it, including the grounding quotes and copies."""
    return MyBookResponse.model_validate(
        {
            **book,
            "id": book["_id"],
            "blurb": book.get("blurb"),
            "chapters": book["chapters"],
            "can_undo": undoable and bool(book.get("previous_version")),
            "revised_at": (book.get("previous_version") or {}).get("applied_at"),
        }
    )


async def create_draft_book(
    database: AsyncDatabase,
    *,
    author_id: str,
    title: str,
    chapters: list[dict],
    blurb: str | None = None,
    design: str | None = None,
) -> dict:
    """Save a finished interview's book as a draft only its author sees, with the cover design chosen at the
    reveal (none: its art comes from its id). Raises BookExists."""
    now = datetime.now(UTC)
    book = {
        "_id": str(uuid4()),
        "author_id": author_id,
        # Shown from the account when the book is read; stored as a fallback.
        "author_name": (await full_names_of(database, [author_id])).get(author_id, ""),
        "title": title,
        "cover_style": WHITE_COVER,
        "design": design,
        "blurb": blurb,
        "chapters": chapters,
        "copies": DEFAULT_COPIES,
        "status": DRAFT,
        "is_sample": False,
        "published_at": None,
        "created_at": now,
        "updated_at": now,
    }
    try:
        await database.books.insert_one(book)
    except DuplicateKeyError:
        raise BookExists() from None
    return book


async def _named(database: AsyncDatabase, book: dict | None) -> dict | None:
    return (await with_author_names(database, [book]))[0] if book else None


def blurb_edited(book: dict) -> bool:
    """Whether the member wrote this back cover themselves. Their words are never rewritten for them.
    Books from before the flag count as unedited."""
    return bool(book.get("blurb_edited"))


async def _set_unedited_blurb(database: AsyncDatabase, book: dict | None, blurb: str | None) -> dict | None:
    """Put the Librarian's new back cover on `book`, unless the member has written their own since.
    Checked in the update itself, so an edit saved meanwhile is never overwritten."""
    if book is None or blurb is None:
        return book
    updated = await database.books.find_one_and_update(
        {"_id": book["_id"], "blurb_edited": {"$ne": True}},
        {"$set": {"blurb": blurb}},
        return_document=ReturnDocument.AFTER,
    )
    # Not updated: the member's own words are there now, so show those, not the copy read before.
    return updated or await database.books.find_one({"_id": book["_id"]}) or book


async def remove_chapter(
    database: AsyncDatabase, author_id: str, chapter_id: str, *, blurb: str | None = None
) -> dict | None:
    """Remove a chapter from the author's draft, if more than MIN_CHAPTERS remain. None if it can't.

    `blurb`, if given, replaces the blurb, since it should match what's left, unless the member wrote
    their own back cover.
    """
    changes: dict = {"updated_at": datetime.now(UTC)}
    book = await database.books.find_one_and_update(
        {
            "author_id": author_id,
            "status": DRAFT,
            "chapters.id": chapter_id,
            # Checked in the same update, so two quick removals can't go below the minimum.
            f"chapters.{MIN_CHAPTERS}": {"$exists": True},
        },
        # The old back cover described a chapter that's gone.
        {"$pull": {"chapters": {"id": chapter_id}}, "$set": changes, "$unset": {"previous_blurb": ""}},
        return_document=ReturnDocument.AFTER,
    )
    return await _named(database, await _set_unedited_blurb(database, book, blurb))


def text_edited(chapter: dict) -> bool:
    """Whether the member wrote this chapter's text themselves.
    `body_edited` is the flag's name on chapters from before 2026-12-05."""
    return bool(chapter.get("text_edited") or chapter.get("body_edited"))


def title_edited(chapter: dict) -> bool:
    """Whether the member wrote this chapter's title themselves: the Librarian never replaces it."""
    return bool(chapter.get("title_edited"))


def chapter_text(chapter: dict) -> str:
    """A stored chapter's text. Chapters from before 2026-12-05 have a `summary` and maybe a `body`."""
    return chapter.get("text") or chapter.get("body") or chapter.get("summary") or ""


def revised_chapters(
    chapters: list[dict], *, improved: list[dict], added: list[dict], removed: list[str]
) -> list[dict]:
    """The chapters after a revision. `improved` replace the ones with their ids, in place. `added`
    each go where their `position` says (1 is first), or at the end without one."""
    # An improved chapter takes the text the member approved, in place of any they wrote before.
    replacements = {chapter["id"]: chapter for chapter in improved}
    result = [
        _kept_title(chapter, replacements.get(chapter["id"], chapter))
        for chapter in chapters
        if chapter["id"] not in removed
    ]
    for chapter in added:
        position = chapter.get("position")
        index = len(result) if position is None else max(0, min(position - 1, len(result)))
        result.insert(index, {key: value for key, value in chapter.items() if key != "position"})
    return result


def _kept_title(old: dict, new: dict) -> dict:
    """A title the member wrote stays, whatever the improved chapter is called."""
    if new is old or not title_edited(old):
        return new
    return new | {"title": old["title"], "title_edited": True}


async def apply_revision(
    database: AsyncDatabase,
    author_id: str,
    *,
    improved: list[dict],
    added: list[dict],
    removed: list[str],
    blurb: str | None,
) -> dict | None:
    """Apply approved changes to the author's book on the shelf, in one update, keeping what was
    there so it can be undone. `blurb` None keeps the old one. None if there's no such book, it
    changed meanwhile, or it would fall below MIN_CHAPTERS.

    `published_at` doesn't change: the shelf isn't a feed, and a revision doesn't bump a book.
    """
    book = await database.books.find_one({"author_id": author_id, "status": {"$in": PUBLISHED}})
    if book is None:
        return None
    chapters = revised_chapters(book["chapters"], improved=improved, added=added, removed=removed)
    if len(chapters) < MIN_CHAPTERS:
        return None
    changes: dict = {
        "chapters": chapters,
        "previous_version": {
            "chapters": book["chapters"],
            "blurb": book.get("blurb"),
            "blurb_edited": blurb_edited(book),
            "applied_at": datetime.now(UTC),
        },
        "updated_at": datetime.now(UTC),
    }
    if blurb is not None:
        # The member chose the Librarian's new back cover over their own, on the changes screen.
        changes["blurb"] = blurb
        changes["blurb_edited"] = False
    updated = await database.books.find_one_and_update(
        # Only if the book hasn't changed since it was read, so two approvals can't lose one.
        {"_id": book["_id"], "status": book["status"], "updated_at": book["updated_at"]},
        {"$set": changes},
        return_document=ReturnDocument.AFTER,
    )
    return await _named(database, updated)


async def undo_revision(database: AsyncDatabase, author_id: str) -> dict | None:
    """Put back the chapters and blurb from before the last revision, in one update. None if there's
    nothing to undo. Never reader-facing: `previous_version` isn't in PUBLIC_FIELDS."""
    book = await database.books.find_one({"author_id": author_id, "status": {"$in": PUBLISHED}})
    previous = book.get("previous_version") if book else None
    if not previous:
        return None
    restored = await database.books.find_one_and_update(
        {"_id": book["_id"], "updated_at": book["updated_at"]},
        {
            "$set": {
                "chapters": previous["chapters"],
                "blurb": previous["blurb"],
                # Saved before the flag existed, a version leaves it as it is.
                "blurb_edited": previous.get("blurb_edited", blurb_edited(book)),
                # Edits can change the title too; revisions never do.
                "title": previous.get("title", book["title"]),
                "updated_at": datetime.now(UTC),
            },
            "$unset": {"previous_version": ""},
        },
        return_document=ReturnDocument.AFTER,
    )
    return await _named(database, restored)


async def put_on_shelf(database: AsyncDatabase, author_id: str) -> dict | None:
    """Publish the author's draft. None if they have no draft."""
    now = datetime.now(UTC)
    book = await database.books.find_one_and_update(
        {"author_id": author_id, "status": DRAFT},
        # Earlier versions of chapters are for the review only.
        {
            "$set": {"status": ON_SHELF, "published_at": now, "updated_at": now},
            "$unset": {"chapters.$[].previous": "", "previous_blurb": ""},
        },
        return_document=ReturnDocument.AFTER,
    )
    return await _named(database, book)


# The member's own edits (docs/review/decisions.md, rows 30 to 33).

CONTACT_REFUSED = (
    "Contact details are shared only when you accept a checkout, so they can\u2019t go on your book."
)
_CONTACT = [
    re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"),
    re.compile(r"https?://|\bwww\.", re.IGNORECASE),
    re.compile(r"\b[\w-]+\.(?:com|org|net|edu|io|co|me|dev|app|ly|us|ai|gov|info)\b", re.IGNORECASE),
    # A phone number: ten digits or more in a run of digits and separators, or 555-0134.
    re.compile(r"(?:\+?\d[\s().-]*){10,}"),
    re.compile(r"\b\d{3}[-.]\d{4}\b"),
]
# 216-555-0134 and its spellings. Read before years are set aside, in case its digits look like some.
_PHONE_SHAPE = re.compile(r"(?<!\d)\d{3}[\s.)-]{1,2}\d{3}[\s.-]\d{4}(?!\d)")
# Two or more years in a row ("2015 - 2020 - 2023") have a phone number's digit count but aren't one.
_YEARS = re.compile(r"(?<!\d)(?:19|20)\d\d(?:[\s().-]+(?:19|20)\d\d)+(?!\d)")


class EditRefused(Exception):
    """The edit can't be saved. `detail` is said to the member as it is."""

    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail


def check_text(*texts: str | None) -> None:
    """Refuse contact details: they're shared only on an accepted checkout (CLAUDE.md)."""
    for text in texts:
        if not text:
            continue
        without_years = _YEARS.sub(";", text)
        if _PHONE_SHAPE.search(text) or any(pattern.search(without_years) for pattern in _CONTACT):
            raise EditRefused(422, CONTACT_REFUSED)


def _snapshot(book: dict) -> dict:
    """What undo puts back. `kind` says an edit made it, so undo doesn't treat it as a declined change.
    During a burst of edits it stays the book as it was before the burst."""
    now = datetime.now(UTC)
    previous = book.get("previous_version")
    if previous and previous.get("kind") == "edit" and now - previous["applied_at"] < UNDO_BURST:
        return {**previous, "applied_at": now}
    return {
        "chapters": book["chapters"],
        "blurb": book.get("blurb"),
        "blurb_edited": blurb_edited(book),
        "title": book["title"],
        "applied_at": now,
        "kind": "edit",
    }


async def _own_book(database: AsyncDatabase, author_id: str) -> dict:
    book = await database.books.find_one({"author_id": author_id})
    if book is None:
        raise EditRefused(404, "You don\u2019t have a book yet.")
    return book


async def _save(database: AsyncDatabase, author_id: str, changes_for: Callable[[dict], dict]) -> dict:
    """Write `changes_for(book)` onto the author's book. Only if nothing changed it since it was read, so an edit
    can't undo another change; when something did (another field saving), it's read and tried again."""
    for _ in range(SAVE_TRIES):
        book = await _own_book(database, author_id)
        changes = changes_for(book)
        updated = await database.books.find_one_and_update(
            {"_id": book["_id"], "updated_at": book["updated_at"]},
            {"$set": {**changes, "updated_at": datetime.now(UTC)}},
            return_document=ReturnDocument.AFTER,
        )
        if updated is not None:
            return await _named(database, updated)
    raise EditRefused(409, "Your book changed while you were editing. Look at it again, then save.")


async def edit_book(
    database: AsyncDatabase,
    author_id: str,
    *,
    title: str | None = None,
    blurb: str | None = None,
    design: str | None = None,
    ask_me_about: list[str] | None = None,
) -> dict:
    """Save the member's own title, summary or topics, or the cover design they chose. On a published book,
    saved means live, and undo takes back the title and summary (a design is a choice and the topics are chips, so
    undo leaves them). `published_at` stays."""
    check_text(title, blurb, *(ask_me_about or []))
    changes: dict = {}
    if design is not None:
        changes["design"] = design
    if ask_me_about is not None:
        # In their order, without repeats. [] is kept: a member who cleared them doesn't get new ones written.
        topics: dict[str, str] = {}
        for topic in (" ".join(each.split()) for each in ask_me_about):
            topics.setdefault(topic.casefold(), topic)
        changes["ask_me_about"] = list(topics.values())
    if title is not None:
        changes["title"] = title
    if blurb is not None:
        changes["blurb"] = blurb
        # The member's own words now: nothing the Librarian does later writes over them.
        changes["blurb_edited"] = True

    def changes_for(book: dict) -> dict:
        if (title is None and blurb is None) or book["status"] == DRAFT:
            return changes
        return {**changes, "previous_version": _snapshot(book)}

    return await _save(database, author_id, changes_for)


async def edit_chapter(
    database: AsyncDatabase,
    author_id: str,
    chapter_id: str,
    *,
    title: str | None = None,
    text: str | None = None,
) -> dict:
    """Save the member's own chapter title or text. Its quotes stay. On a published book, undo takes it
    back."""
    check_text(title, text)

    def changes_for(book: dict) -> dict:
        index = next((n for n, c in enumerate(book["chapters"]) if c["id"] == chapter_id), None)
        if index is None:
            raise EditRefused(404, "That chapter isn\u2019t in your book.")
        changes: dict = {}
        if title is not None:
            changes |= {f"chapters.{index}.title": title, f"chapters.{index}.title_edited": True}
        if text is not None:
            changes |= {f"chapters.{index}.text": text, f"chapters.{index}.text_edited": True}
        if book["status"] != DRAFT:
            changes["previous_version"] = _snapshot(book)
        return changes

    return await _save(database, author_id, changes_for)


async def take_off_shelf(database: AsyncDatabase, author_id: str) -> dict | None:
    """Take the book down: readers can't find or open it, so no new checkouts. What's already
    arranged goes ahead. None if the book isn't on the shelf."""
    return await _named(
        database,
        await database.books.find_one_and_update(
            {"author_id": author_id, "status": ON_SHELF},
            {"$set": {"status": OFF_SHELF, "updated_at": datetime.now(UTC)}},
            return_document=ReturnDocument.AFTER,
        ),
    )


async def put_back_on_shelf(database: AsyncDatabase, author_id: str) -> dict | None:
    """Put a book that was taken down back. `published_at` stays, so it returns to the same place."""
    return await _named(
        database,
        await database.books.find_one_and_update(
            {"author_id": author_id, "status": OFF_SHELF},
            {"$set": {"status": ON_SHELF, "updated_at": datetime.now(UTC)}},
            return_document=ReturnDocument.AFTER,
        ),
    )


@on_account_deleted
async def delete_books_of(database: AsyncDatabase, user_id: str) -> None:
    """Account deletion: the member's book goes, shelf and all. Safe to run twice. A book they claimed from the
    seeder is remembered as deleted, so a reseed never puts it back."""
    claimed = database.books.find({"author_id": user_id, "unclaimed_key": {"$exists": True}}, {"_id": 1})
    await tombstones.bury(database, [book["_id"] async for book in claimed], "deleted")
    await database.books.delete_many({"author_id": user_id})


# ---------- Covers as pictures, for email (covers.py) ----------


def book_art(book_id: str, design: str | None) -> dict:
    """Contract: the book's watercolour art, as every screen picks it: its `key`, `coverInk` and `halo` (its dot
    colour)."""
    return covers.art_for(book_id, design)


def cover_url(book_id: str, title: str, author_name: str, design: str | None) -> str:
    """Contract: the address of the book's lettered cover as a PNG at 2x. It changes with the title, the name or the
    design, so a mail app never shows an old cover."""
    from trove.core.config import get_settings

    version = covers.version(title, author_name, covers.art_for(book_id, design))
    return f"{get_settings().api_url.rstrip('/')}/books/{book_id}/cover.png?v={version}"


async def cover_picture(database: AsyncDatabase, book_id: str) -> tuple[bytes, str] | None:
    """The book's lettered cover as it is now (on the shelf or taken down since) and its version, or None."""
    book = await _named(
        database,
        await database.books.find_one(
            {"_id": book_id, "status": {"$in": PUBLISHED}},
            {"title": 1, "author_id": 1, "author_name": 1, "design": 1},
        ),
    )
    if book is None:
        return None
    art = covers.art_for(book["_id"], book.get("design"))
    title, name = book.get("title") or "", book.get("author_name") or ""
    return covers.cover_png(title, name, art["key"]), covers.version(title, name, art)


async def welcome_shelf_books(database: AsyncDatabase, user_id: str, size: int = 2) -> list[str]:
    """Contract: up to `size` books on the shelf for a new member's welcome, never their own."""
    books = await database.books.aggregate(
        [
            {"$match": {"status": ON_SHELF, "author_id": {"$ne": user_id}}},
            {"$sample": {"size": size}},
            {"$project": {"_id": 1}},
        ]
    )
    return [book["_id"] async for book in books]


async def welcome_shelf_picture(database: AsyncDatabase, name: str, book_ids: list[str]) -> bytes:
    """Contract: the welcome's shelf (M3), these books either side of a slot with `name` at its foot."""
    found = await with_author_names(
        database,
        await database.books.find(
            {"_id": {"$in": book_ids}, "status": ON_SHELF},
            {"title": 1, "author_id": 1, "author_name": 1, "design": 1},
        ).to_list(),
    )
    by_id = {book["_id"]: book for book in found}
    shelf = tuple(
        (
            book.get("title") or "",
            book.get("author_name") or "",
            covers.art_for(book["_id"], book.get("design"))["key"],
        )
        for book in (by_id.get(each) for each in book_ids)
        if book
    )
    return covers.welcome_shelf_png(name, shelf)


def welcome_shelf_size(count: int) -> tuple[int, int]:
    """Contract: the welcome's shelf's size in CSS px with `count` members' books."""
    return covers.welcome_shelf_size(count)


def welcome_slot(count: int) -> int | None:
    """Contract: the width (CSS px) of the welcome shelf's slot opening when it stands at the shelf's centre (with an
    even number of books either side), else None."""
    return covers.welcome_slot_opening() if count % 2 == 0 else None
