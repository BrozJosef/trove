"""Personalized discovery rules and the recommendation cache (docs/trove.md §5)."""

import asyncio
import hashlib
import json
import logging
import random
import re
import unicodedata
from datetime import UTC, datetime, timedelta

from anthropic import APIError, transform_schema
from pydantic import BaseModel, Field, ValidationError
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from trove.ai.client import AIAway, Claude, ClaudeRefused, text_of
from trove.ai.prompts import load_prompt
from trove.ai.scripted import ScriptedClaude
from trove.auth.service import cwru_details_of, on_account_deleted
from trove.books.models import BookCard
from trove.books.service import (
    PUBLISHED,
    can_be_checked_out,
    chapter_text,
    get_book_of,
    get_public_book,
    list_shelf,
    random_shelf_books,
    shelf_books_of,
)
from trove.checkouts.service import fully_checked_out
from trove.discovery import concepts, facts
from trove.discovery.facts import Facts, Phrase, School, Source
from trove.discovery.models import LibrarianRecommendation, LibrariansPick, SearchResponse, SearchResult
from trove.interview.service import has_open_interview


async def refresh_search_concepts(database: AsyncDatabase, claude, author_id: str) -> None:
    """After an author's book changed (published, edited, revised, undone): its search concepts are written again,
    in the background, so an edited chapter is found by more than its own words. Without AI, nothing happens now;
    a later edit or search tries again. Never raises."""
    # The search snapshot and the theme shelves read the shelf again at once. Imported here: search imports this
    # module's neighbours.
    from trove.discovery.search import forget_shelf

    forget_shelf()
    if claude is None:
        return
    book = (await shelf_books_of(database, [author_id])).get(author_id)
    if book is not None:
        await concepts.refresh(database, claude, book["_id"])


RECOMMENDATION_DAYS = 7
CANDIDATE_LIMIT = 30
RECOMMENDATION_VERSION = 2
RECOMMENDATION_TIMEOUT_SECONDS = 45
# Room for adaptive thinking before the reply: at 900 tokens, thinking over thirty candidate books could use it
# all and cut the JSON off, which counted as a failure and held the recommendation back for half an hour.
RECOMMENDATION_MAX_TOKENS = 8000
# Choosing one book out of thirty is worth more thought than a short draft, and stays well inside the timeout.
RECOMMENDATION_EFFORT = "medium"
# After a failed Librarian call, the member's recommendation waits this long before Claude is asked again, so a
# failure isn't a paid call on every shelf load (QC 2026-12-07). The shelf shows the week's general pick meanwhile.
RECOMMENDATION_RETRY_AFTER = timedelta(minutes=30)
SEARCH_CATALOG_LIMIT = 200
SEARCH_RESULT_LIMIT = 40
SEARCH_EXCERPT_LENGTH = 180

logger = logging.getLogger(__name__)
_recommendation_locks: dict[str, asyncio.Lock] = {}


class _Choice(BaseModel):
    book_id: str
    own_evidence: str = Field(min_length=1, max_length=240)
    candidate_evidence: str = Field(min_length=1, max_length=240)
    reason: str = Field(min_length=1, max_length=280)


def _normalize(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return " ".join(
        re.findall(
            r"[^\W_]+", "".join(character for character in decomposed if not unicodedata.combining(character))
        )
    )


def _query_terms(query: str) -> list[str]:
    return list(dict.fromkeys(_normalize(query).split()))


def _matches(text: str, term: str) -> bool:
    return any(word.startswith(term) for word in _normalize(text).split())


def _excerpt(text: str, terms: list[str]) -> str:
    compact = " ".join(text.split())
    if len(compact) <= SEARCH_EXCERPT_LENGTH:
        return compact
    folded = compact.casefold()
    positions = [position for term in terms if (position := folded.find(term)) >= 0]
    start = max(0, min(positions, default=0) - 50)
    end = min(len(compact), start + SEARCH_EXCERPT_LENGTH)
    if start:
        start = compact.find(" ", start) + 1
    if end < len(compact):
        end = compact.rfind(" ", start, end)
    return f"{'…' if start else ''}{compact[start:end]}{'…' if end < len(compact) else ''}"


def _searchable_fields(book: dict) -> list[tuple[int, str]]:
    fields = [
        (8, book["title"]),
        (8, f"By {book.get('author_name', '')}"),
    ]
    if book.get("blurb"):
        fields.append((4, book["blurb"]))
    for chapter in book.get("chapters", []):
        fields.append((6, f"{chapter['title']} — {chapter_text(chapter)}"))
        fields.append((3, chapter_text(chapter)))
    return fields


def _search_match(book: dict, terms: list[str]) -> tuple[int, str] | None:
    fields = _searchable_fields(book)
    best_for_term = [
        max((weight for weight, text in fields if _matches(text, term)), default=0) for term in terms
    ]
    if not all(best_for_term):
        return None
    matching = [
        (sum(_matches(text, term) for term in terms), weight, text)
        for weight, text in fields
        if any(_matches(text, term) for term in terms)
    ]
    _, _, text = max(matching, key=lambda field: (field[0], field[1]))
    phrase_bonus = 8 if _normalize(" ".join(terms)) in _normalize(book["title"]) else 0
    return sum(best_for_term) + phrase_bonus, _excerpt(text, terms)


async def search_books(database: AsyncDatabase, query: str) -> SearchResponse:
    """Search every public word in available books. Names are searchable; private book fields never are."""
    terms = _query_terms(query)
    if not terms or len(_normalize(query)) < 2:
        return SearchResponse(results=[])
    books = await list_shelf(database, limit=SEARCH_CATALOG_LIMIT)
    matches = [
        (score, book, excerpt)
        for book in books
        if (match := _search_match(book, terms)) is not None
        for score, excerpt in [match]
    ]
    matches.sort(key=lambda item: (-item[0], item[1]["title"].casefold(), item[1]["_id"]))
    return SearchResponse(
        results=[
            SearchResult(book=_card(book), excerpt=excerpt)
            for _, book, excerpt in matches[:SEARCH_RESULT_LIMIT]
        ]
    )


async def ensure_indexes(database: AsyncDatabase) -> None:
    await database.recommendations.create_index("user_id", unique=True, name="recommendations_user_unique")
    await database.recommendations.create_index(
        "expires_at", expireAfterSeconds=0, name="recommendations_expiry"
    )
    await database.librarian_answers.create_index(
        "expires_at", expireAfterSeconds=0, name="librarian_answers_expiry"
    )
    await database.librarian_calls.create_index(
        "expires_at", expireAfterSeconds=0, name="librarian_calls_expiry"
    )
    # Visitors' searches (visitors.py), each ledger gone 24 hours after its first.
    await database.visitor_searches.create_index(
        "expires_at", expireAfterSeconds=0, name="visitor_searches_expiry"
    )
    # The catalogue (tagging.py): one document per chapter, read and replaced a book at a time.
    await database.catalogue.create_index("book_id", name="catalogue_book")
    await database.catalogue.create_index("author_id", name="catalogue_author")
    await database.search_facts.create_index("author_id", name="search_facts_author")
    await database.weekly_picks.create_index("expires_at", expireAfterSeconds=0, name="weekly_picks_expiry")


@on_account_deleted
async def remove_discovery_data_of(database: AsyncDatabase, user_id: str) -> None:
    await database.recommendations.delete_one({"user_id": user_id})
    await database.catalogue.delete_many({"author_id": user_id})
    await database.search_concepts.delete_many({"author_id": user_id})
    await database.search_facts.delete_many({"author_id": user_id})
    await database.librarian_calls.delete_many({"user_id": user_id})
    # Older D3 builds stored extracted profiles. Keep deleting those until the legacy collection is retired.
    await database.match_profiles.delete_many({"author_id": user_id})


async def save_search_facts(
    database: AsyncDatabase, book_id: str, author_id: str, found: Facts, *, source: Source
) -> None:
    """Keep what a book's author may be found by (facts.py), from one source: the seed file for an
    unclaimed book, what a member declared (auth), or what was read from their résumé (interview). Each source
    replaces only its own part."""
    await facts.save(database, book_id, author_id, found, source=source)


def declared_facts(details: dict) -> Facts:
    """A member's own city, program and class year (auth's `cwru_details_of`) as the facts search finds them by."""
    program, year = details.get("program"), details.get("class_year")
    schools = [School(program=program, year=year)] if program or year else []
    city = details.get("city")
    return Facts(schools=schools, phrases=[Phrase(kind="place", text=city)] if city else [])


async def share_declared_facts(database: AsyncDatabase, author_id: str) -> None:
    """Give the member's declared details to their book's search facts, if they have a book yet (a book made later
    takes them when it is: interview/facts.py)."""
    book = await get_book_of(database, author_id)
    if book is None:
        return
    found = declared_facts(await cwru_details_of(database, author_id))
    await save_search_facts(database, book["_id"], author_id, found, source="declared")


async def forget_books(database: AsyncDatabase, book_ids: list[str]) -> None:
    """Drop the Librarian's tags, search concepts, search facts and weekly picks for books that are being deleted
    (books/unclaimed.py)."""
    await database.catalogue.delete_many({"book_id": {"$in": book_ids}})
    await database.search_concepts.delete_many({"_id": {"$in": book_ids}})
    await database.search_facts.delete_many({"_id": {"$in": book_ids}})
    await database.weekly_picks.delete_many({"book_id": {"$in": book_ids}})


async def forget_chapters(database: AsyncDatabase, chapter_ids: list[str]) -> None:
    """Drop the Librarian's tags for chapters whose text was replaced outside the editor (books/unclaimed.py), so
    search doesn't match a chapter on words it no longer has. The chapter is untagged until it's tagged again."""
    await database.catalogue.delete_many({"_id": {"$in": chapter_ids}})


def _story(book: dict, *, candidate: bool = False) -> dict:
    """Only public story fields may shape a recommendation or be sent to Claude."""
    story = {
        "book_id": book["_id"],
        "title": book["title"],
        "blurb": book.get("blurb"),
        "chapters": [
            {"title": chapter["title"], "text": chapter_text(chapter)} for chapter in book.get("chapters", [])
        ],
    }
    if candidate:
        story["author_name"] = book.get("author_name", "")
    return story


def _fingerprint(book: dict, *, candidate: bool = False) -> str:
    encoded = json.dumps(_story(book, candidate=candidate), sort_keys=True, ensure_ascii=False).encode()
    return hashlib.sha256(encoded).hexdigest()


def _public_text(book: dict) -> str:
    story = _story(book)
    parts = [story["title"], story.get("blurb") or ""]
    for chapter in story["chapters"]:
        parts.extend((chapter["title"], chapter["text"]))
    return " ".join(parts)


def _json_object(text: str) -> str:
    """Accept the requested bare JSON and tolerate a model wrapping it in a Markdown fence."""
    stripped = text.strip()
    if stripped.startswith("```"):
        first_line = stripped.find("\n")
        stripped = stripped[first_line + 1 :] if first_line >= 0 else stripped
        if stripped.endswith("```"):
            stripped = stripped[:-3]
    start = stripped.find("{")
    end = stripped.rfind("}")
    return stripped[start : end + 1] if start >= 0 and end >= start else stripped


def _contains_evidence(book: dict, evidence: str) -> bool:
    normalized = _normalize(evidence)
    return bool(normalized) and normalized in _normalize(_public_text(book))


async def _ask_librarian(
    claude: Claude | ScriptedClaude | None,
    own: dict,
    candidates: list[dict],
) -> tuple[dict, str] | None:
    """Let Claude choose one eligible book, then verify its id and both grounding excerpts."""
    if claude is None:
        return None
    payload = {
        "member_book": _story(own),
        "candidate_books": [_story(book, candidate=True) for book in candidates],
    }
    try:
        async with asyncio.timeout(RECOMMENDATION_TIMEOUT_SECONDS):
            response = await claude.create(
                system=load_prompt("discovery/recommend"),
                max_tokens=RECOMMENDATION_MAX_TOKENS,
                thinking={"type": "adaptive"},
                output_config={
                    "effort": RECOMMENDATION_EFFORT,
                    "format": {"type": "json_schema", "schema": transform_schema(_Choice)},
                },
                messages=[{"role": "user", "content": json.dumps(payload, ensure_ascii=False)}],
            )
        choice = _Choice.model_validate_json(_json_object(text_of(response)))
    # AIAway too: away, the recommendation waits and asks again later, like any failure.
    except (APIError, AIAway, ClaudeRefused, TimeoutError, ValidationError, ValueError) as error:
        logger.warning("Librarian recommendation failed: %s", type(error).__name__)
        return None

    candidate = next((book for book in candidates if book["_id"] == choice.book_id), None)
    if candidate is None:
        logger.warning("Librarian recommendation rejected: candidate id was not eligible")
        return None
    if not _contains_evidence(own, choice.own_evidence) or not _contains_evidence(
        candidate, choice.candidate_evidence
    ):
        logger.warning("Librarian recommendation rejected: evidence was not grounded in both books")
        return None
    return candidate, " ".join(choice.reason.split())


def _card(book: dict) -> BookCard:
    return BookCard.model_validate({**book, "id": book["_id"]})


async def _cached(
    database: AsyncDatabase, cache: dict | None, source_fingerprint: str, user_id: str
) -> dict | None:
    if (
        cache is None
        or cache.get("version") != RECOMMENDATION_VERSION
        or cache.get("source_fingerprint") != source_fingerprint
    ):
        return None
    book = await get_public_book(database, cache.get("book_id", ""))
    if book is None or cache.get("book_fingerprint") != _fingerprint(book, candidate=True):
        return None
    if (
        book["author_id"] == user_id
        or not can_be_checked_out(book)
        or await fully_checked_out(database, [book])
    ):
        return None
    return book


async def librarian_recommendation(
    database: AsyncDatabase,
    user_id: str,
    claude: Claude | ScriptedClaude | None,
) -> LibrarianRecommendation:
    """Return one stable, grounded recommendation, or the member's next book-making step."""
    own = await get_book_of(database, user_id)
    if own is None:
        # Mid-interview, the next step is to carry on, not to start (the interviews feature says which).
        if await has_open_interview(database, user_id):
            return LibrarianRecommendation(state="continue_interview")
        return LibrarianRecommendation(state="create_book")
    if own["status"] not in PUBLISHED:
        return LibrarianRecommendation(state="finish_book")

    source_fingerprint = _fingerprint(own)
    # React development mode and two open tabs can ask at once. Only one paid Librarian call should run;
    # followers re-check the cache after the first request finishes.
    lock = _recommendation_locks.setdefault(user_id, asyncio.Lock())
    async with lock:
        now = datetime.now(UTC)
        cache = await database.recommendations.find_one({"user_id": user_id, "expires_at": {"$gt": now}})
        if book := await _cached(database, cache, source_fingerprint, user_id):
            return LibrarianRecommendation(state="recommendation", book=_card(book), reason=cache["reason"])

        # list_shelf excludes hidden and fully checked-out books. An off-shelf book may still privately
        # shape its owner's recommendation, but it can never appear among these candidates.
        # Recommendations only choose books that can be checked out, so never one whose author hasn't joined
        # (Josef, 2026-12-07). Search still finds those.
        candidates = [
            book
            for book in await list_shelf(database, limit=CANDIDATE_LIMIT, can_check_out_only=True)
            if book["author_id"] != user_id and can_be_checked_out(book)
        ]
        if not candidates:
            return LibrarianRecommendation(state="empty_shelf")
        if cache is not None and cache.get("failed"):
            return LibrarianRecommendation(state="unavailable")

        chosen = await _ask_librarian(claude, own, candidates)
        if chosen is None:
            if claude is not None:
                # Remembered in place of the member's recommendation, and let go by the same expiry.
                await database.recommendations.replace_one(
                    {"user_id": user_id},
                    {
                        "user_id": user_id,
                        "failed": True,
                        "created_at": now,
                        "expires_at": now + RECOMMENDATION_RETRY_AFTER,
                    },
                    upsert=True,
                )
            return LibrarianRecommendation(state="unavailable")
        book, reason = chosen

        expires_at = now + timedelta(days=RECOMMENDATION_DAYS)
        await database.recommendations.replace_one(
            {"user_id": user_id},
            {
                "user_id": user_id,
                "book_id": book["_id"],
                "reason": reason,
                "version": RECOMMENDATION_VERSION,
                "source_fingerprint": source_fingerprint,
                "book_fingerprint": _fingerprint(book, candidate=True),
                "created_at": now,
                "expires_at": expires_at,
            },
            upsert=True,
        )
        return LibrarianRecommendation(state="recommendation", book=_card(book), reason=reason)


# The library's general pick: one book for everyone without a book on the shelf, signed in or not, chosen once
# each ISO week from the shelf and kept with its quote for that week. Chosen without AI (Josef, 2026-12-07).
PICK_SAMPLE = 5
# A week's pick is kept a little past its week, then the database lets it go.
WEEKLY_PICK_KEEP = timedelta(days=14)
# The quote must read on its own on the hero: long enough to say something, ideally a full thought.
QUOTE_MIN = 40
QUOTE_IDEAL = (60, 200)
QUOTE_MAX = 220
_SENTENCE = re.compile(r"[^.!?]+[.!?]+[\"')\u201d\u2019]*")
# Openings that point back to an earlier sentence, so the quote would read as a fragment out of context.
_POINTS_BACK = re.compile(
    r"^[\"'\u201c\u2018(]*(?:that|that's|it|it's|its|this|these|those|both|they|they're|them|then|he|she|his|her|"
    r"so|and|but|or|also|which|such|another|instead|still|yet|plus|otherwise|there|here|"
    r"the (?:next|same|other|first|second|last|latter|former|rest)|after that|even so)\b",
    re.IGNORECASE,
)


def stands_alone(sentence: str) -> bool:
    """Whether a sentence reads on its own as a quote: long enough, and not opening on a word that refers back."""
    return QUOTE_MIN <= len(sentence) <= QUOTE_MAX and not _POINTS_BACK.match(sentence)


def book_quote(book: dict) -> tuple[str, str] | None:
    """A short quote from the book's own chapter text, and its chapter's title: a whole sentence that stands on
    its own (preferring 60 to 200 characters), else the opening words of a chapter. None when the chapters have
    no text."""
    sentences = [
        (" ".join(match.group().split()), chapter["title"])
        for chapter in book.get("chapters") or []
        for match in _SENTENCE.finditer(chapter_text(chapter))
    ]
    standalone = [found for found in sentences if stands_alone(found[0])]
    ideal = [found for found in standalone if QUOTE_IDEAL[0] <= len(found[0]) <= QUOTE_IDEAL[1]]
    if ideal or standalone:
        return random.choice(ideal or standalone)
    for chapter in book.get("chapters") or []:
        text = " ".join(chapter_text(chapter).split())
        if text:
            if len(text) <= QUOTE_MAX:
                return text, chapter["title"]
            return text[:QUOTE_MAX].rsplit(" ", 1)[0] + "\u2026", chapter["title"]
    return None


def week_of(moment: datetime) -> str:
    """The ISO week a moment falls in, as "2026-W49": the general pick's key."""
    year, week, _ = moment.isocalendar()
    return f"{year}-W{week:02d}"


async def _still_pickable(database: AsyncDatabase, book_id: str, *, stand_in: bool = False) -> dict | None:
    """The book if it can still be the pick: on the shelf, a copy free, and its author has joined (the pick leads
    to Ask to check out; Josef, 2026-12-07). A stand-in (a book no one can check out, picked while no book could
    be) holds only while that is still so. A stored pick that fails this is chosen again."""
    book = await get_public_book(database, book_id)
    if book is None or await fully_checked_out(database, [book]):
        return None
    if not can_be_checked_out(book) and (not stand_in or await _any_to_check_out(database)):
        return None
    return book


async def _any_to_check_out(database: AsyncDatabase) -> bool:
    """Whether the shelf holds a book that can be checked out."""
    return bool(await random_shelf_books(database, 1, can_check_out_only=True))


def _quote_still_there(book: dict, quote: str) -> bool:
    """Whether the week's quote is still the book's own words (its author may have edited the chapter)."""
    words = " ".join(quote.rstrip("\u2026").split())
    return any(words in " ".join(chapter_text(chapter).split()) for chapter in book.get("chapters") or [])


async def librarians_pick(
    database: AsyncDatabase, now: datetime | None = None, *, reader_id: str | None = None
) -> LibrariansPick:
    """The library's general pick for this week: the same book, quote and chapter for everyone without a book on
    the shelf, until the week turns or the book leaves the shelf. The reader never gets their own book: when the
    week's pick is theirs, they get the week's runner-up, which is just as fixed. No AI call, and nothing about
    popularity (docs/trove.md: no performance features)."""
    now = now or datetime.now(UTC)
    week = week_of(now)
    pick, book = await _weekly_pick(database, week, now)
    if reader_id is None or book is None or book["author_id"] != reader_id:
        return pick
    runner_up, _ = await _weekly_pick(database, f"{week}-runner-up", now, skip_author=reader_id)
    return runner_up


async def _weekly_pick(
    database: AsyncDatabase,
    key: str,
    now: datetime,
    *,
    skip_author: str | None = None,
    settle: bool = True,
) -> tuple[LibrariansPick, dict | None]:
    """The pick stored under `key`, kept while its book is on the shelf with the quote intact, else chosen again
    from the shelf (never a book by `skip_author`). Returns the pick and its book."""
    stored = await database.weekly_picks.find_one({"_id": key})
    if stored is not None:
        book = await _still_pickable(database, stored["book_id"], stand_in=stored.get("stand_in", False))
        if (
            book is not None
            and book.get("author_id") != skip_author
            and _quote_still_there(book, stored["quote"])
        ):
            pick = LibrariansPick(
                book=_card(book), quote=stored["quote"], chapter_title=stored["chapter_title"]
            )
            return pick, book

    candidates = await random_shelf_books(database, PICK_SAMPLE, can_check_out_only=True)
    # While no book on the shelf can be checked out (a library of only partner books), the pick is one to read
    # instead, so the band never sits empty above books anyone can open (Josef, 2026-12-14).
    stand_in = not candidates
    if stand_in:
        candidates = await random_shelf_books(database, PICK_SAMPLE)
    for book in candidates:
        if (
            book.get("author_id") == skip_author
            or (not stand_in and not can_be_checked_out(book))
            or not (quoted := book_quote(book))
        ):
            continue
        quote, chapter_title = quoted
        chosen = {
            "_id": key,
            "book_id": book["_id"],
            "quote": quote,
            "chapter_title": chapter_title,
            "stand_in": stand_in,
            "chosen_at": now,
            "expires_at": now + WEEKLY_PICK_KEEP,
        }
        try:
            if stored is None:
                await database.weekly_picks.insert_one(chosen)
            else:
                # Only the request that saw the old pick replaces it; one racing it keeps whichever landed.
                replaced = await database.weekly_picks.replace_one(
                    {"_id": key, "book_id": stored["book_id"], "quote": stored["quote"]}, chosen
                )
                if replaced.matched_count == 0 and settle:
                    return await _weekly_pick(database, key, now, skip_author=skip_author, settle=False)
        except DuplicateKeyError:
            # Another request chose this pick first: everyone gets that one.
            if settle:
                return await _weekly_pick(database, key, now, skip_author=skip_author, settle=False)
        return LibrariansPick(book=_card(book), quote=quote, chapter_title=chapter_title), book
    return LibrariansPick(), None
