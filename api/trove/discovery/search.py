"""Librarian search, as the routes serve it (docs/design/system.md, "Build handoff: Librarian search").

- The hand: as the member types, the instant word match ranks every book on the shelf (no AI). Threads, up
  to four of the catalogue's shelves, moments and worlds found in the books in the hand, narrow it further.
- The prompt's examples, from `search.yaml`, each kept only while it finds a book.
- The Librarian (ask.py) is streamed by the route; this module gives it the shelf and the thread labels and
  holds the hourly limit on fresh calls.

Every keystroke reads the shelf, so one snapshot of it (books, word index and tags) is shared for a few
seconds, and read again behind a search once it is older. Its word index is built again only when something on the
shelf has changed. An edited or new book shows within that time.
"""

import asyncio
import logging
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import cache
from pathlib import Path

import yaml
from fastapi import HTTPException
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from trove.books.service import list_shelf, shelf_cursor
from trove.discovery import concepts, facts, instant, quotes, tagging

logger = logging.getLogger(__name__)

SETTINGS_PATH = Path(__file__).with_name("search.yaml")
HAND = 9
MAX_THREADS = 4
SHELF_SECONDS = 5.0
# A snapshot past SHELF_SECONDS but not past this still answers, while it is read again behind it.
SHELF_STALE_SECONDS = 60.0
SHELF_PAGE = 100
# The hand is built from at most this many matches, before threads filter them.
MATCHES = 60
THREAD_FACETS = ("moment", "world")


@cache
def settings() -> dict:
    return yaml.safe_load(SETTINGS_PATH.read_text(encoding="utf-8"))


@dataclass
class Shelf:
    """The shelf as readers see it, in shelf order, with its word index, its chapters' tags, their search
    concepts and its books' search facts."""

    books: list[dict]
    tags: dict[str, list[dict]]
    read_at: float
    database: str
    concepts: dict[str, list[tuple[str, int]]] = field(default_factory=dict)
    facts: dict[str, dict] = field(default_factory=dict)
    index: instant.Index = field(init=False)

    def __post_init__(self):
        self.index = instant.Index(
            self.books,
            concepts=self.concepts,
            tags={c["_id"]: tag_words(c) for chapters in self.tags.values() for c in chapters},
            facts={book_id: facts.words(found) for book_id, found in self.facts.items()},
            described={book_id: facts.described(found) for book_id, found in self.facts.items()},
        )


@cache
def _tag_words() -> dict[tuple[str, str], str]:
    """(facet, tag id) -> the tag's label and the words a member might type for it (taxonomy.yaml)."""
    return {
        (facet, tag["id"]): " ".join([tag["label"], *tag.get("aliases", [])])
        for facet, tags in tagging.vocabulary()["facets"].items()
        for tag in tags
        if tag["id"] != "other"
    }


def tag_words(chapter: dict) -> str:
    """A catalogued chapter in a member's words: its tags' labels and aliases, the needs it serves, and its
    specifics. Only for matching; the word match never shows them."""
    found = [
        _tag_words().get((facet, t["tag"]), "")
        for facet in ("moment", "world", "takeaway")
        for t in chapter.get(facet, [])
    ]
    found += [need["text"] for need in chapter.get("needs", [])]
    found += [specific["text"] for specific in chapter.get("specifics", [])]
    return " ; ".join(f for f in found if f)


_shelf: Shelf | None = None
_refreshing: asyncio.Task | None = None
# How many times the snapshot has been dropped, so a read begun before a change never stands after it.
_forgotten = 0


async def _read_shelf(database: AsyncDatabase) -> list[dict]:
    books, after = [], None
    while page := await list_shelf(database, limit=SHELF_PAGE, after=after):
        books += page
        if len(page) < SHELF_PAGE:
            break
        after = shelf_cursor(page[-1])
    return books


async def shelf(database: AsyncDatabase) -> Shelf:
    """The shelf to search, at most a few seconds old. No key typed waits for it to be read again: the snapshot
    answers once more while that happens (Josef, 2026-12-15: the books stood still while he typed)."""
    global _refreshing
    if _shelf is not None and _shelf.database == database.name:
        age = time.monotonic() - _shelf.read_at
        if age <= SHELF_SECONDS:
            return _shelf
        if age <= SHELF_STALE_SECONDS:
            if _refreshing is None or _refreshing.done():
                _refreshing = asyncio.create_task(_refresh(database))
            return _shelf
    return await _load_shelf(database)


async def _refresh(database: AsyncDatabase) -> None:
    try:
        await _load_shelf(database)
    except Exception:
        # The next search tries again, and past SHELF_STALE_SECONDS waits for the read and sees its failure.
        logger.exception("Reading the shelf again for search failed")


async def _load_shelf(database: AsyncDatabase) -> Shelf:
    global _shelf
    now, forgotten = time.monotonic(), _forgotten
    held = _shelf
    books = await _read_shelf(database)
    tags: dict[str, list[dict]] = {}
    async for chapter in database.catalogue.find({"book_id": {"$in": [b["_id"] for b in books]}}):
        tags.setdefault(chapter["book_id"], []).append(chapter)
    found = await concepts.load(database, books)
    known = await facts.load(database, [b["_id"] for b in books])
    if held is not None and (held.database, held.books, held.tags, held.concepts, held.facts) == (
        database.name,
        books,
        tags,
        found,
        known,
    ):
        # Nothing has changed, so the word index stands. Building it takes over a second on the live server's
        # small instance, and holds up every other request meanwhile (2026-12-15).
        held.read_at = now
        return held
    fresh = Shelf(books=books, tags=tags, read_at=now, database=database.name, concepts=found, facts=known)
    # A book shelved or edited while this was being read: the next search reads again.
    if forgotten == _forgotten:
        _shelf = fresh
    return fresh


def forget_shelf() -> None:
    """The next search, or theme shelf, reads the shelf again: after a book is shelved, edited or tagged, and in
    tests."""
    global _shelf, _forgotten
    _shelf = None
    _forgotten += 1


# Theme shelves (taxonomy.yaml): the library page's rows between Recently added and the partner shelves.


# A row's opening: about what a wide screen shows before the arrows.
THEME_LEAD = 6


def theme_shelves(snapshot: Shelf) -> list[dict]:
    """Each theme shelf holding at least `min_books` books, in the taxonomy's order: `{"key", "title", "books"}`.

    A book stands on every shelf it belongs to, but one book can belong to several, and newest first the rows would
    open alike. So the rows' openings are drafted in turns, each shelf taking the book it has that no other shelf
    has opened with, preferring one that stands on the fewest shelves (its own, ideally), newer first. Once its
    opening is full, or a shelf has nothing unshared left, the rest follow newest first."""
    by_id = {b["_id"]: b for b in snapshot.books}
    order = {b["_id"]: n for n, b in enumerate(snapshot.books)}
    shown = [
        found
        for found in tagging.shelves({i: snapshot.tags[i] for i in by_id if i in snapshot.tags})
        if found["shown"]
    ]
    shelves_of: dict[str, int] = {}
    for found in shown:
        for book_id in found["book_ids"]:
            shelves_of[book_id] = shelves_of.get(book_id, 0) + 1
    openings: list[list[str]] = [[] for _ in shown]
    opened: set[str] = set()
    for _ in range(THEME_LEAD):
        for found, opening in zip(shown, openings, strict=True):
            free = [i for i in found["book_ids"] if i not in opened]
            if free:
                pick = min(free, key=lambda i: (shelves_of[i], order[i]))
                opening.append(pick)
                opened.add(pick)
    result = []
    for found, opening in zip(shown, openings, strict=True):
        rest = sorted((i for i in found["book_ids"] if i not in opening), key=order.__getitem__)
        result.append(
            {
                "key": "-".join(instant.words(found["name"])),
                "title": found["name"],
                "books": [by_id[i] for i in [*opening, *rest]],
            }
        )
    return result


# Threads.


@cache
def _thread_names() -> dict[str, dict]:
    """Every thread a member may choose: id -> label, the words it's known by, and its shelf rule if any."""
    vocabulary = tagging.vocabulary()
    found = {}
    for shelf_rule in vocabulary["shelves"]:
        slug = "-".join(instant.words(shelf_rule["name"]))
        found[f"shelf:{slug}"] = {
            "label": shelf_rule["name"],
            "words": shelf_rule["about"],
            "rule": shelf_rule["rule"],
        }
    for facet in THREAD_FACETS:
        for tag in vocabulary["facets"][facet]:
            if tag["id"] != "other":
                words = " ".join([tag["label"], *tag.get("aliases", [])])
                found[f"{facet}:{tag['id']}"] = {"label": tag["label"], "words": words, "rule": None}
    return found


def thread_label(thread_id: str) -> str | None:
    found = _thread_names().get(thread_id)
    return found["label"] if found else None


def _has(chapters: list[dict], thread_id: str, *, loose: bool) -> bool:
    """Whether a book's chapters carry a thread. `loose` also counts the tags kept aside as `also`."""
    thread = _thread_names().get(thread_id)
    if thread is None:
        return False
    if thread["rule"] is not None:
        return any(tagging._matches(chapter, clause) for chapter in chapters for clause in thread["rule"])
    facet, tag = thread_id.split(":", 1)
    for chapter in chapters:
        if any(t["tag"] == tag for t in chapter.get(facet, [])):
            return True
        if loose and any(a["facet"] == facet and a["tag"] == tag for a in chapter.get("also", [])):
            return True
    return False


def _threads(snapshot: Shelf, hand: list[str], query: str, chosen: list[str]) -> list[dict]:
    """Up to four threads found in the books in the hand, the ones nearer its front and nearer the words
    typed first. Two threads that hold exactly the same books are one."""
    scored = []
    for thread_id, thread in _thread_names().items():
        if thread_id in chosen:
            continue
        books = frozenset(b for b in hand if _has(snapshot.tags.get(b, []), thread_id, loose=False))
        if not books:
            continue
        weight = sum(1 / (1 + hand.index(b)) for b in books)
        if query and instant.shares_a_word(query, thread["words"]):
            weight *= 3
        scored.append((weight, thread_id, books))
    scored.sort(key=lambda item: -item[0])
    kept, sets = [], set()
    for _, thread_id, books in scored:
        if books in sets:
            continue
        sets.add(books)
        kept.append({"id": thread_id, "label": _thread_names()[thread_id]["label"]})
        if len(kept) >= MAX_THREADS:
            break
    return kept


def words(snapshot: Shelf, query: str, chosen: list[str], *, asker_id: str | None) -> dict:
    """The hand for what's typed so far: up to nine books, best first, and up to four threads to narrow it.
    Nothing typed and no thread chosen deals the library's first books. A member's name deals only the books by
    that name; `near` holds those found by a close spelling rather than the name itself."""
    chosen = [t for t in dict.fromkeys(chosen) if t in _thread_names()]
    books = [b for b in snapshot.books if b["author_id"] != asker_id]
    named = snapshot.index.names(query) if query.strip() else None
    near: list[str] = []
    results: dict[str, dict] = {}
    if named is not None:
        ids = [b["_id"] for b, _ in named if b["author_id"] != asker_id]
        near = [b["_id"] for b, exact in named if not exact]
    elif query.strip():
        allowed = {b["_id"] for b in books}
        results = {
            r["book"]["_id"]: r
            for r in snapshot.index.search(query, MATCHES, typing=True)
            if r["book"]["_id"] in allowed
        }
        ids = list(results)
    else:
        ids = [b["_id"] for b in books]
    ids = [i for i in ids if all(_has(snapshot.tags.get(i, []), t, loose=True) for t in chosen)]
    hand = ids[:HAND]
    explained = _quotes(snapshot, hand, results)
    if results:
        # Books whose own words hold the search first, then those found by a fact, then by a related idea (Josef,
        # 2026-12-09); the word match's order within each.
        hand.sort(key=lambda i: _KIND_ORDER[explained[i]["kind"]] if i in explained else 3)
    # None past MAX_THREADS chosen: the API takes no more, so one more would only be refused.
    more = len(chosen) < MAX_THREADS and bool(query.strip() or chosen)
    offered = _threads(snapshot, hand, query, chosen) if hand and more else []
    return {
        "book_ids": hand,
        "quotes": explained,
        "threads": offered,
        "near": [i for i in near if i in hand],
        "open": _open(query),
    }


_KIND_ORDER = {"text": 0, "fact": 1, "concept": 2}


def _quotes(snapshot: Shelf, ids: list[str], results: dict[str, dict]) -> dict[str, dict]:
    """How each book in the hand came up (quotes.py): its words, a fact its author told the library, or a related
    idea. A hand dealt with nothing typed, or by an author's name, gets a good sentence of each book, unmatched."""
    by_id = {b["_id"]: b for b in snapshot.books}
    found = {}
    for book_id in ids:
        result = results.get(book_id)
        if result is None:
            if (quote := quotes.unmatched(by_id[book_id])) is not None:
                found[book_id] = quote
            continue
        found[book_id] = quotes.explain(
            by_id[book_id],
            result["chapter"],
            result["matched"],
            fact_phrases=facts.phrases(snapshot.facts.get(book_id, {})),
            concepts=snapshot.index.concepts,
        )
    return found


def _open(query: str) -> bool:
    """Whether what's typed may still be on its way to asking something: its last word is unfinished, or too common
    to search on, so a query of common words alone ("learning to ") is open too (QC 2026-12-07)."""
    typed = instant.words(query)
    if not typed:
        return False
    last = typed[-1]
    unfinished = not query[-1:].isspace()
    return unfinished or last in instant.STOP_WORDS or instant.stem(last) in instant.STOP_WORDS


def examples(snapshot: Shelf, *, asker_id: str | None) -> list[str]:
    """The prompt's examples, in order, each kept only while it finds a book this member could open."""
    others = [b for b in snapshot.books if b["author_id"] != asker_id]
    own = {b["_id"] for b in snapshot.books} - {b["_id"] for b in others}
    return [
        example
        for example in settings()["examples"]
        if len(example) <= 24 and any(r["book"]["_id"] not in own for r in snapshot.index.search(example, 3))
    ]


# The hourly limit on fresh Librarian calls, per member.


def _this_hour(user_id: str) -> tuple[str, datetime, datetime]:
    now = datetime.now(UTC)
    hour = int(now.timestamp()) // 3600
    return f"{user_id}:{hour}", now, datetime.fromtimestamp((hour + 1) * 3600, UTC)


async def check_librarian_calls(database: AsyncDatabase, user_id: str) -> None:
    """Raise 429 once this hour's finished calls have used the allowance. Asking costs nothing until it finishes
    (`count_librarian_call`): the field asks at each pause in typing and drops the call at the next key, so counting
    on asking spent a member's hour in a few searches (Josef, 2026-12-10: "count only the calls that finish")."""
    key, now, expires_at = _this_hour(user_id)
    found = await database.librarian_calls.find_one({"_id": key}, {"count": 1})
    if found and found["count"] >= settings()["librarian_calls_per_hour"]:
        raise HTTPException(
            status_code=429,
            detail="Too many searches for now. Try again in a little while.",
            headers={"Retry-After": str(max(1, int((expires_at - now).total_seconds())))},
        )


async def count_librarian_call(database: AsyncDatabase, user_id: str) -> None:
    """Count one fresh call that reached its end. A cached answer, a dropped call or a failed one isn't counted."""
    key, _, expires_at = _this_hour(user_id)
    try:
        await database.librarian_calls.update_one(
            {"_id": key},
            {"$inc": {"count": 1}, "$setOnInsert": {"user_id": user_id, "expires_at": expires_at}},
            upsert=True,
        )
    except DuplicateKeyError:
        await database.librarian_calls.update_one({"_id": key}, {"$inc": {"count": 1}})
