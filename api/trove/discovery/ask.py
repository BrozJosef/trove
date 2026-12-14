"""Ask the Librarian: the retrieval core of the Leaning Shelf with One Question (docs/design/smart-search.md).

A member writes a need. Search runs in two stages:

1. Stage one, in code, with no AI: the word match (instant.py) ranks every book on the shelf, over each chapter's
   own text (forgiving typos and word forms), its search concepts (concepts.py) and its catalogue tags. Its best
   books, at most `librarian_reads` (search.yaml), are the shortlist. Every other result the member sees comes
   from this same word match, so search still works, minus the Librarian's line, when the AI is away.
2. One call to a fast model reads the shortlist in full and answers with the books that fit, best first, each with
   a chapter, its sentence and one line on why, or says nothing fits. Only when the need is too vague to tell which
   situation it means does the same reply end with one question to refine it (Josef, 2026-12-10: books first, one
   call), whose answers tell the books apart.

The fallback: when stage one finds nothing, or only books that share one stray word with the need, the words a
member typed aren't the shelf's words (a vague need, another language, a topic next door). One call then reads the
whole shelf as a compact index, each chapter's title and a few of its search concepts, and may give one pick: exact
when its author lived the need's very situation (concepts name the moments of life a chapter is about, such as
"after graduation" or "feeling stuck"), else near. Its quote is the sentence the chosen concept came from, and its
line on why, written without the text, must be drawn from the chapter's own words (`_grounded`).

The reply is streamed and read as it arrives, so the pick is checked and sent on the moment its last field closes.
It is checked in code, the way the recommendation's evidence is: the chapter is on the shelf and isn't the
member's own, the sentence it names by number is there (so the quote is the chapter's own, word for word), and the
line on why guesses no pronouns. A pick that fails is dropped silently. A choice keeps only books on the shelf.
Answers are cached per need, reply and shelf in `librarian_answers`.

`librarian` yields the events that `POST /discovery/librarian` streams (router.py).
"""

import asyncio
import copy
import hashlib
import json
import logging
import re
from collections import Counter
from collections.abc import AsyncIterator, Iterator
from datetime import UTC, datetime, timedelta
from typing import Literal

from anthropic import APIError, transform_schema
from pydantic import BaseModel, Field, ValidationError
from pymongo.asynchronous.database import AsyncDatabase

from trove.ai.client import AIAway, Claude, ClaudeRefused, text_of
from trove.ai.prompts import load_prompt
from trove.books.service import chapter_text, get_book_of
from trove.discovery import facts as search_facts
from trove.discovery import instant, quotes
from trove.discovery.search import settings as search_settings
from trove.discovery.sentences import sentences
from trove.discovery.service import _normalize, stands_alone

ASK_MODEL = "claude-haiku-5-5"
# The Librarian names up to three books, best first, each with its own line and sentence (Josef, 2026-12-09: "if
# more people found by librarian, when I scroll sideways to those books, they will also have the explanation").
# The rest of the results are the word match's.
MAX_PICKS = 3
# A near pick (an adjacent topic, a call would still help) shows only when nothing exact came. The heading then
# says plainly that it's near.
MAX_NEAR = 1
# A question's answer brings forward up to this many books, and a name up to this many authors by that name.
OPTION_BOOKS = 3
NAME_BOOKS = 3
NEAR_EFFORT = "medium"
# The member adds "Something else" as a last row to a choice, so the Librarian gives at most three. A scale
# and a choose-any set may run to five.
MAX_OPTIONS = {"choose": 3, "scale": 5, "any": 5}
MIN_OPTIONS = 2
# A refine question shows only beside at least this many books on screen (Josef, 2026-12-11): the Librarian's picks
# and the word match's row, each counted once. With fewer, they are the whole answer and there is nothing to narrow.
MIN_REFINE_BOOKS = 4
# A token is what an answer, or the need, folds into in the field: short enough for a phone.
MAX_TOKEN = 24
MAX_NEARBY = 3
MAX_WHY = 160
MAX_HEADING = 110
MAX_QUESTION = 120
MAX_LABEL = 80
MAX_NEED = 300
# The searcher's own book, as the Librarian is told who's asking: its title, back cover and chapter titles.
MAX_SEARCHER = 800
SEARCHER_CHAPTERS = 10
# The word match shown while the Librarian reads: the hand holds nine books.
INSTANT_BOOKS = 9
ANSWER_DAYS = 7
# The chapters the word match found, handed to the Librarian with the need: a side detail one sentence long ("I
# make lassi on Fridays") is easy for a fast read of the whole shelf to miss, and easy for the word match to find.
HINTS = 5
# A call that hasn't finished by then is a failure, never a member left watching the Librarian look. The first call
# takes about 2 s and the look next door about 6 s; both have the SDK's own retries inside this time.
CALL_SECONDS = 15.0
NEAR_SECONDS = 25.0
# Stage one asks a little less of a long need than the hand does: the Librarian reads what it finds and judges.
SHORTLIST_COVERAGE = 0.25
# Places in stage one's shortlist kept for the books whose concepts match the need best (`by_concepts`).
CONCEPT_PLACES = 4
# And this many of their chapters are shown to the Librarian as leads, with the sentence their concept came from.
CONCEPT_HINTS = 3
# The fallback's index: this many concepts a chapter, fewer when the whole shelf would pass COMPACT_CHARS (about
# 100K tokens: 300 real books are about 60K at six).
COMPACT_CONCEPTS = 6
COMPACT_CHARS = 400_000
# When that finds nothing, any book sharing any one word or concept with the need is read: the Librarian may find
# one next door, or searches nearby that the shelf answers.
ANY_WORD = 1e-6
# A heading shorter than this isn't a line ("x").
MIN_HEADING = 12

logger = logging.getLogger(__name__)
# What ends a call quietly: the API, an away Librarian (budget, breaker), a refusal, a reply that doesn't parse, or one
# that ran past its time.
_FAILURES = (APIError, AIAway, ClaudeRefused, ValueError, TimeoutError)

# A line must not guess an author's pronouns, and a pick the model itself calls weak isn't one. Chapters are
# in the first person, so a he or she the chapter itself uses is someone else in it (a professor, a father)
# and may stay.
_GENDERED = frozenset(["he", "she", "his", "her", "hers", "him", "himself", "herself"])
_FILLER = re.compile(r"\b(omitted|less relevant|not relevant)\b", re.I)


class _Option(BaseModel):
    label: str = Field(description="One answer to the question, in the member's voice.")
    token: str = Field(description="The answer in 1 to 3 words, at most 24 characters, for the search field.")
    book_ids: list[str] = Field(description="The 1 to 3 books this answer would bring forward.")


class _Pick(BaseModel):
    chapter_id: str
    fit: Literal["exact", "close", "stretch"] = Field(
        description="exact: the author lived this very situation. close: a near one. stretch: shares a word or mood."
    )
    sentence: int = Field(description="The number of the chapter's sentence that best shows the fit.")
    why: str = Field(description="One short line to the member on why this author fits their need.")


# The fields are in the order they're streamed: the decision first, so the shelf can react to it, then the picks,
# so the first book waits for nothing else. The heading follows, and the refine block comes last of all: a question
# never holds up a book.
_NEARBY = "When nothing fits: up to 3 short searches, at most 24 characters, that the shelf does answer."


class _Refine(BaseModel):
    question: str = Field(
        description="Only when the need is too vague to tell which situation it means: one short question whose "
        "answers tell the books apart. Otherwise empty."
    )
    kind: Literal["choose", "scale", "any"] = Field(
        description="Choose one, a scale whose answers run in order, or choose any that are true."
    )
    need_token: str = Field(description="The need in 2 to 4 of its own words, at most 24 characters.")
    options: list[_Option] = Field(description="The answers, from the shelf; empty with no question.")


class _Reply(BaseModel):
    decision: Literal["answer", "nothing"]
    picks: list[_Pick] = Field(
        description="Up to 3 chapters, one per book, best first; empty when nothing fits."
    )
    heading: str = Field(description="One line for an answer or for nothing.")
    nearby: list[str] = Field(description=_NEARBY)
    refine: _Refine


class _FollowUp(BaseModel):
    """After the member's reply to the refine question, and for the look next door: answer or say nothing fits,
    never refine."""

    decision: Literal["answer", "nothing"]
    picks: list[_Pick] = Field(
        description="Up to 3 chapters, one per book, best first; empty when nothing fits."
    )
    heading: str = Field(description="One line for an answer or for nothing.")
    nearby: list[str] = Field(description=_NEARBY)


def on_ask_model(claude: Claude) -> Claude:
    """The same client, with whatever guards it, on the fast model. The scripted stand-in is kept."""
    if not hasattr(claude, "request"):
        return claude
    moved = copy.copy(claude)
    moved.model = ASK_MODEL
    return moved


def catalog_text(books: list[dict]) -> str:
    """The shelf, in a fixed order so the same shelf is the same cached prefix. Sentences are numbered, so a
    pick names its sentence and the quote shown is the chapter's own. Authors' names are left out: picking
    doesn't need them, and a line without them can't guess anyone's pronouns."""
    shelf = [
        {
            "book_id": book["_id"],
            "book": book["title"],
            "chapters": [
                {
                    "chapter_id": chapter["id"],
                    "chapter": chapter["title"],
                    "sentences": {
                        n: sentence for n, sentence in enumerate(sentences(chapter_text(chapter)), start=1)
                    },
                }
                for chapter in book.get("chapters", [])
            ],
        }
        for book in sorted(books, key=lambda b: b["_id"])
    ]
    return "<shelf>\n" + json.dumps(shelf, ensure_ascii=False, indent=0) + "\n</shelf>"


def catalog_fingerprint(books: list[dict]) -> str:
    return hashlib.sha256(catalog_text(books).encode()).hexdigest()


def _words(text: str) -> set[str]:
    return set(re.findall(r"[a-z]+", text.casefold()))


# "his father" or "her own" is about the author, whatever else the chapter calls he or she. Other nouns
# ("her lab", "his work") are as often about someone in the chapter, so only the pronoun check above applies.
_THEIR_OWN = re.compile(
    r"\b(his|her)\s+(own|father|mother|dad|mom|parents?|family|brother|sister|partner|wife|husband)\b", re.I
)


def _guesses(line: str, text: str = "") -> bool:
    return bool(_FILLER.search(line) or _THEIR_OWN.search(line)) or not (_words(line) & _GENDERED) <= _words(
        text
    )


# Reading a reply as it streams. Structured output arrives as JSON in the schema's field order, so a field
# is ready once its closing quote or bracket has arrived. Only complete values are read; nothing is guessed.


def _string(text: str, name: str) -> str | None:
    found = re.search(rf'"{name}"\s*:\s*"((?:[^"\\]|\\.)*)"', text)
    return json.loads(f'"{found.group(1)}"') if found else None


def _objects(text: str, name: str) -> tuple[list[dict], bool]:
    """The complete objects of the array `name` so far, and whether the array has closed."""
    found = re.search(rf'"{name}"\s*:\s*\[', text)
    if not found:
        return [], False
    objects, depth, start, quoted, escaped = [], 0, 0, False, False
    for i in range(found.end(), len(text)):
        c = text[i]
        if quoted:
            if escaped:
                escaped = False
            elif c == "\\":
                escaped = True
            elif c == '"':
                quoted = False
            continue
        if c == '"':
            quoted = True
        elif c == "{":
            depth += 1
            if depth == 1:
                start = i
        elif c == "}":
            depth -= 1
            if depth == 0:
                objects.append(json.loads(text[start : i + 1]))
        elif c == "]" and depth == 0:
            return objects, True
    return objects, False


# Words of a book's search facts that every author on the shelf shares, so they tell no book apart.
_SAID_OF_EVERYONE = frozenset(
    instant.stem(w) for w in instant.words(f"{search_facts.CWRU_WORDS} alumni student class")
)


class _Shelf:
    """The shelf as the member sees it, for checking picks and choices. A line may say what a book's author told
    the library (`facts`, facts.py) as well as what the book says: that is often why it's the one."""

    def __init__(
        self, books: list[dict], facts: dict[str, str] | None = None, concepts: dict[str, str] | None = None
    ):
        self.books = {b["_id"]: b for b in books}
        self.chapters = {c["id"]: (b, c) for b in books for c in b.get("chapters", [])}
        self.facts = facts or {}
        # A choice's label is in the member's voice ("I'm unsure what to study"), which a chapter's search concepts
        # say far more often than its own words do: a label may use either.
        self.concepts = concepts or {}

    def pick(self, raw: dict, taken: set[str]) -> dict | None:
        """The pick as the member sees it, with its fit, or None when it fails a check."""
        try:
            pick = _Pick.model_validate(raw)
        except ValidationError:
            return None
        if pick.fit == "stretch":
            return None
        found = self.chapters.get(pick.chapter_id)
        if found is None or found[0]["_id"] in taken:
            return None
        book, chapter = found
        text = chapter_text(chapter)
        numbered = sentences(text)
        why = " ".join(pick.why.split())
        known = f"{text} {self.facts.get(book['_id'], '')}"
        if not 1 <= pick.sentence <= len(numbered) or not why or len(why) > MAX_WHY or _guesses(why, known):
            return None
        return {
            "fit": pick.fit,
            "book_id": book["_id"],
            "chapter_id": chapter["id"],
            "chapter_title": chapter["title"],
            # Word for word, cut to a short quote when the sentence runs long (quotes.py).
            "sentence": quotes.clip(numbered[pick.sentence - 1])[0],
            "why": why,
        }

    def _words_of(self, book_ids: list[str]) -> str:
        return " ".join(
            [
                f"{b['title']} {c['title']} {chapter_text(c)}"
                for b in (self.books[i] for i in book_ids)
                for c in b.get("chapters", [])
            ]
            + [self.facts.get(i, "") for i in book_ids]
            + [self.concepts.get(i, "") for i in book_ids]
        )

    def options(self, raw: list[dict], kind: str) -> list[dict]:
        """The answers that hold. Each is one group of books on the shelf, and its words come from those
        books' chapters, so no answer offers a topic the library has no book for. A choice brings books no
        earlier choice brought; a scale's or a choose-any set's answers may share books."""
        kept, seen = [], set()
        for item in raw:
            try:
                # A missing token costs only the short form: the label's first words stand in.
                option = _Option.model_validate({"token": "", **item} if isinstance(item, dict) else item)
            except ValidationError:
                continue
            label = " ".join(option.label.split())
            books = [i for i in dict.fromkeys(option.book_ids) if i in self.books]
            if kind == "choose":
                books = [i for i in books if i not in seen]
            books = books[:OPTION_BOOKS]
            if (
                label
                and len(label) <= MAX_LABEL
                and books
                and not _guesses(label)
                and instant.shares_a_word(label, self._words_of(books))
                and len(kept) < MAX_OPTIONS[kind]
            ):
                seen.update(books)
                kept.append({"label": label, "token": _token(option.token, label), "book_ids": books})
        return kept


def _concepts_of(books: list[dict], index: instant.Index) -> dict[str, str]:
    """Each book's search concepts (concepts.py), as one text."""
    return {
        book["_id"]: " ; ".join(
            concept for c in book.get("chapters", []) for concept, _ in index.concepts.get(c["id"], [])
        )
        for book in books
    }


def facts_text(books: list[dict], index: instant.Index, need: str = "") -> str:
    """The search facts of the books the Librarian reads, for knowing whose book a member is looking for and
    saying why it's theirs. A book
    whose facts hold a word of the need, other than what every author shares ("CWRU", "class"), says so and comes
    first: comparing a class year across a dozen lines is easy for code and easy for a fast model to get wrong."""
    asked = instant.with_synonyms(_content(need)) - _SAID_OF_EVERYONE
    rows = []
    for book in books:
        if not index.described.get(book["_id"]):
            continue
        row = {"book_id": book["_id"], "facts": index.described[book["_id"]]}
        if asked & set(instant.terms(index.facts.get(book["_id"], ""))):
            row["matches_need"] = True
        rows.append(row)
    rows.sort(key=lambda row: not row.get("matches_need"))
    lines = [json.dumps(row, ensure_ascii=False) for row in rows]
    if not lines:
        return ""
    return (
        '<facts about="what these authors told the library so members could find them, beyond what their books say">\n'
        + "\n".join(lines)
        + "\n</facts>"
    )


def _token(token: str | None, fallback: str) -> str:
    """A short form for the field: the one given if it fits, or the fallback's first words that do."""
    token = " ".join((token or "").split()).strip(" .,;:")
    if token and len(token) <= MAX_TOKEN and not _guesses(token):
        return token
    kept = ""
    for word in fallback.split():
        if len(f"{kept} {word}".strip()) > MAX_TOKEN:
            break
        kept = f"{kept} {word}".strip()
    return kept.strip(" .,;:") or fallback[:MAX_TOKEN]


def _clean_line(line: str | None, limit: int) -> str:
    line = " ".join((line or "").split())
    return "" if len(line) > limit or _guesses(line) else line


async def _text(claude, params: dict) -> AsyncIterator[str]:
    """The reply as it streams, or in one piece from a client that doesn't stream (FakeClaude)."""
    if hasattr(claude, "stream"):
        async for chunk in claude.stream(**params):
            yield chunk
    else:
        yield text_of(await claude.create(**params))


def searcher_text(book: dict | None) -> str:
    """Who's asking, as the Librarian is told (Josef, 2026-12-08: search should know the searcher): the member's own
    book, in their own approved words, whatever its status. Never the résumé, the interviewer's questions or the
    raw answers. Empty without a book, and for visitors."""
    if not book:
        return ""
    chapters = [c if isinstance(c, str) else c.get("title", "") for c in book.get("chapters", [])]
    lines = [f"Their book: {book.get('title', '').strip()}"]
    if blurb := (book.get("blurb") or "").strip():
        lines.append(f"Its back cover: {blurb}")
    if titles := [t.strip() for t in chapters if t and t.strip()][:SEARCHER_CHAPTERS]:
        lines.append("Its chapters: " + "; ".join(titles))
    return "\n".join(lines)[:MAX_SEARCHER]


async def searcher_of(database: AsyncDatabase, user_id: str) -> str:
    """Who's asking a search, as the Librarian is told: the member's own book, or nothing."""
    return searcher_text(await get_book_of(database, user_id))


def _said_searcher(searcher: str) -> str:
    return f"\n<searcher>\n{searcher[:MAX_SEARCHER]}\n</searcher>" if searcher else ""


def _request(
    shelf_text: str,
    need: str,
    question: str | None,
    reply: str | None,
    *,
    near_only: bool = False,
    hints: str = "",
    searcher: str = "",
    facts: str = "",
) -> dict:
    said = f"<need>\n{need[:MAX_NEED]}\n</need>" + _said_searcher(searcher)
    if question is not None:
        said += f"\n<question>\n{question[:MAX_QUESTION]}\n</question>\n<reply>\n{(reply or '')[:MAX_NEED]}\n</reply>"
    if near_only:
        # Nothing on the shelf is about the need itself: only a book next door may answer.
        said += "\n<near_only/>"
    if hints:
        said += f"\n{hints}"
    if facts:
        said += f"\n{facts}"
    schema = _FollowUp if question is not None or near_only else _Reply
    return {
        "max_tokens": 6000 if near_only else 1000,
        "system": [
            {"type": "text", "text": load_prompt("discovery/ask"), "cache_control": {"type": "ephemeral"}}
        ],
        # Whether a book is next door is a judgment the first, fast pass gets wrong both ways, so that look
        # thinks first. It runs only after a "nothing".
        "thinking": {"type": "adaptive"} if near_only else {"type": "disabled"},
        "output_config": {
            "effort": NEAR_EFFORT if near_only else "low",
            "format": {"type": "json_schema", "schema": transform_schema(schema)},
        },
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": shelf_text, "cache_control": {"type": "ephemeral"}},
                    {"type": "text", "text": said},
                ],
            }
        ],
    }


_indexes: dict[str, instant.Index] = {}


def word_match(
    books: list[dict], need: str, limit: int = INSTANT_BOOKS, index: instant.Index | None = None
) -> list[str]:
    """The books a word match finds among `books`, best first: what the shelf shows while the Librarian reads. A
    name finds only the books by that name. `index` is the shelf's, with its concepts, tags and facts; it may hold
    more books than `books`."""
    allowed = {book["_id"] for book in books}
    index = index or _index(books)
    named = index.names(need)
    if named is not None:
        return [book["_id"] for book, _ in named if book["_id"] in allowed][:limit]
    found = index.search(need, limit + len(index.books) - len(books))
    return [r["book"]["_id"] for r in found if r["book"]["_id"] in allowed][:limit]


def stage_one(index: instant.Index, books: list[dict], need: str) -> tuple[list[dict], bool]:
    """Stage one: the books the Librarian reads for a need, best first, at most `librarian_reads`, and whether they
    are strong. The word match over each chapter's text, concepts and tags, a little looser than the hand's, and
    looser again when that finds nothing: books found only that way share a stray word, so they're weak. A few
    places are kept for the books whose concepts match the need best (`by_concepts`). No AI."""
    allowed = {book["_id"]: book for book in books}
    size = search_settings()["librarian_reads"]
    limit = size + len(index.books) - len(books)
    kept = [i for i in by_concepts(index, need) if i in allowed][:CONCEPT_PLACES]
    for coverage in (SHORTLIST_COVERAGE, ANY_WORD):
        found = [r["book"]["_id"] for r in index.search(need, limit, coverage=coverage)]
        found = [i for i in found if i in allowed]
        if found:
            ids = list(dict.fromkeys(found[: size - len(kept)] + kept + found))[:size]
            return [allowed[i] for i in ids], coverage == SHORTLIST_COVERAGE
    return [], False


def by_concepts(index: instant.Index, need: str) -> list[str]:
    """Book ids whose chapters' concepts share the most with the need, best first (`concept_chapters`)."""
    return list(dict.fromkeys(book_id for book_id, _, _ in concept_chapters(index, need)))


def concept_chapters(index: instant.Index, need: str) -> list[tuple[str, str, tuple[str, int]]]:
    """(book id, chapter id, its best concept) for the chapters whose concepts share the most with the need, best
    first. In a vague need one ordinary word can rule the word match ("lost about my career" finds chapters on lost
    trials), while the chapters about it say so only in their concepts ("career change", "changing careers"). A
    chapter counts each concept that holds one of the need's words, by how rare that word is and at most twice a
    word, so a chapter about more of the need comes first."""
    asked = _content(need)
    if not asked:
        return []
    asked |= {other for group in instant._SYNONYM_GROUPS if group & asked for other in group}
    books = {c["id"]: b["_id"] for b in index.books for c in b.get("chapters", [])}
    # A rare word says more than a common one: "graduating" more than "plan".
    rarest = max(index.idf.values(), default=1.0)
    rarity = {term: index.idf.get(term, rarest) for term in asked}
    scored = []
    for chapter_id, found in index.concepts.items():
        if chapter_id not in books:
            continue
        counts: Counter = Counter()
        best, best_weight = None, 0.0
        for concept in found:
            shared = _content(concept[0]) & asked
            counts.update(shared)
            weight = sum(rarity[t] for t in shared)
            if weight > best_weight:
                best, best_weight = concept, weight
        # Each word of the need counts twice at most, so one word repeated in many concepts can't outweigh two.
        score = sum(rarity[t] * min(n, 2) for t, n in counts.items())
        if score and best is not None:
            scored.append((score, books[chapter_id], chapter_id, best))
    scored.sort(key=lambda item: -item[0])
    return [(book_id, chapter_id, best) for _, book_id, chapter_id, best in scored]


def shortlist(index: instant.Index, books: list[dict], need: str) -> list[dict]:
    return stage_one(index, books, need)[0]


def hints(books: list[dict], need: str, index: instant.Index | None = None) -> str:
    """The chapters the word match finds for the need among `books`, as the Librarian is shown them: each
    chapter's id and the number and text of the sentence that matched. Empty when the word match finds nothing."""
    lines = []
    allowed = {book["_id"] for book in books}
    index = index or _index(books)
    found = [r for r in index.search(need, HINTS + len(index.books)) if r["book"]["_id"] in allowed][:HINTS]
    for result in found:
        numbered = sentences(chapter_text(result["chapter"]))
        start = result["excerpt"].rstrip("…")
        number = next((n for n, s in enumerate(numbered, start=1) if s.startswith(start)), None)
        if number is not None:
            lines.append(
                json.dumps(
                    {"chapter_id": result["chapter"]["id"], "sentence": number, "text": numbered[number - 1]},
                    ensure_ascii=False,
                )
            )
    # And the chapters whose search words say what the need means, with the sentence the word came from: a vague need
    # ("I just moved and don't know anyone") shares few words with the chapter that lived it.
    listed = {result["chapter"]["id"] for result in found}
    chapters = {c["id"]: c for b in books for c in b.get("chapters", [])}
    added = 0
    for book_id, chapter_id, (about, number) in concept_chapters(index, need):
        if (
            added >= CONCEPT_HINTS
            or book_id not in allowed
            or chapter_id in listed
            or chapter_id not in chapters
        ):
            continue
        numbered = sentences(chapter_text(chapters[chapter_id]))
        if not 1 <= number <= len(numbered):
            continue
        listed.add(chapter_id)
        added += 1
        lines.append(
            json.dumps(
                {"chapter_id": chapter_id, "about": about, "sentence": number, "text": numbered[number - 1]},
                ensure_ascii=False,
            )
        )
    return "<word_match>\n" + "\n".join(lines) + "\n</word_match>" if lines else ""


class _Reading:
    """One call's reply, read as it streams: what has been sent so far, and what's left to settle."""

    def __init__(self):
        self.text = ""
        self.decision: str | None = None
        self.picks: list[dict] = []
        self.taken: set[str] = set()
        self.held: list[dict] = []
        self.seen = self.rejected = 0
        self.finished = False
        # The refine block, once its options have closed and held up against the shelf: sent after the heading.
        self.refine: dict | None = None


def _refine(text: str, raw: list[dict], shelf: "_Shelf", reading: _Reading) -> dict | None:
    """The refine block as the member sees it (`text` starts at its key), or None when there is none or it doesn't
    hold up: no question, or fewer than two answers with books behind them."""
    asked = _clean_line(_string(text, "question"), MAX_QUESTION)
    if not asked:
        return None
    kind = _string(text, "kind") or "choose"
    kind = kind if kind in MAX_OPTIONS else "choose"
    options = shelf.options(raw, kind)
    reading.rejected += len(raw) - len(options)
    if len(options) < MIN_OPTIONS:
        return None
    return {
        "type": "refine",
        "question": asked,
        "kind": kind,
        "need_token": _string(text, "need_token") or "",
        "options": options,
    }


async def _read(
    claude, params: dict, shelf: "_Shelf", reading: _Reading, *, near_only: bool = False
) -> AsyncIterator[dict]:
    """The events of one call. A refine block is only kept on `reading`, for `_close` to send last, and only when
    its question and at least two answers hold up. With `near_only`, every pick is near, whatever fit the model gave
    it: nothing exact is on the shelf."""
    async for chunk in _text(claude, params):
        reading.text += chunk
        text = reading.text
        if reading.decision is None:
            reading.decision = _string(text, "decision")
            if reading.decision is None:
                continue
            yield {"type": "decision", "decision": reading.decision}
        if reading.decision == "answer" and not reading.finished:
            raw, reading.finished = _objects(text, "picks")
            for item in raw[reading.seen :]:
                if near_only and isinstance(item, dict) and item.get("fit") == "exact":
                    item = {**item, "fit": "close"}
                pick = shelf.pick(item, reading.taken) if len(reading.picks) < MAX_PICKS else None
                # A book that doesn't fit breaks the search's promise. An exact fit goes out at once. A near
                # one is held, and goes out at the end only if nothing exact came: real matches are never padded.
                if pick is not None and pick.pop("fit") != "exact":
                    held_books = {held["book_id"] for held in reading.held}
                    if len(reading.held) < MAX_NEAR and pick["book_id"] not in held_books:
                        reading.held.append({**pick, "match": "near"})
                    else:
                        reading.rejected += 1
                    continue
                if pick is None:
                    reading.rejected += 1
                    continue
                reading.taken.add(pick["book_id"])
                pick = {**pick, "match": "exact"}
                reading.picks.append(pick)
                yield {"type": "pick", **pick}
            reading.seen = len(raw)
            # Once the list has closed, nothing exact is coming: the held picks go out now, before the
            # heading is written.
            if reading.finished and reading.held:
                if reading.picks:
                    reading.rejected += len(reading.held)
                else:
                    for held in reading.held:
                        reading.picks.append(held)
                        yield {"type": "pick", **held}
                reading.held = []
        if reading.finished and reading.refine is None and '"refine"' in text:
            after = text[text.index('"refine"') :]
            raw, closed = _objects(after, "options")
            if closed:
                reading.refine = _refine(after, raw, shelf, reading) or {}
    if reading.decision is None:
        raise ValueError("The reply ended before its decision.")


class _Fallback(BaseModel):
    decision: Literal["answer", "nothing"]
    chapter: str = Field(
        description="The chapter's code from the index, such as C12; empty when nothing fits."
    )
    fit: Literal["exact", "close"]
    about: str = Field(description="The one search word of that chapter closest to the need, copied exactly.")
    why: str = Field(
        description="One short line on what the chapter is about, from its title and search words."
    )
    heading: str = Field(
        description="One honest line about this book; for a close one, what is missing first."
    )


def compact_text(books: list[dict], index: instant.Index) -> tuple[str, dict[str, tuple[dict, dict]]]:
    """The whole shelf as the fallback reads it, in a fixed order so it stays a cached prefix: each book's title and
    each chapter's title with a few of its search concepts, under short codes (C1, C2, …). No text, no names."""
    ordered = sorted(books, key=lambda b: b["_id"])
    for keep in (COMPACT_CONCEPTS, 3, 0):
        codes: dict[str, tuple[dict, dict]] = {}
        lines = ["<index>"]
        for book in ordered:
            lines.append(book["title"])
            for chapter in book.get("chapters", []):
                code = f"C{len(codes) + 1}"
                codes[code] = (book, chapter)
                about = "; ".join(t for t, _ in index.concepts.get(chapter["id"], [])[:keep])
                lines.append(f"  {code} {chapter['title']}" + (f" | about: {about}" if about else ""))
        lines.append("</index>")
        text = "\n".join(lines)
        if len(text) <= COMPACT_CHARS:
            break
    return text, codes


def _quote(chapter: dict, concept: tuple[str, int] | None, index: instant.Index) -> str:
    """The sentence a fallback pick shows: the one its concept came from, else the one sharing most words with the
    concept and the chapter's title, else the first."""
    numbered = sentences(chapter_text(chapter))
    if concept and 1 <= concept[1] <= len(numbered):
        return numbered[concept[1] - 1]
    wanted = set(instant.terms(f"{concept[0] if concept else ''} {chapter['title']}"))
    best = max(numbered, key=lambda s: len(wanted & set(instant.terms(s))), default="")
    return best


# A why line may use a few words of its own ("worked", "path"), but not a fact the chapter doesn't hold. Only the
# fallback's: it is written from the index alone and told to use only its words. A read's why paraphrases the text
# it read, so a word check would drop good lines (a quarter of them, measured on the eval's picks).
UNGROUNDED_SHARE = 0.34


def _grounded(why: str, book: dict, chapter: dict, found: list[tuple[str, int]], need: str) -> bool:
    """Whether a fallback's why line is drawn from the chapter: its content words are checked against the chapter's
    own words, its title, its search concepts and the need, and at most a third may come from nowhere. That catches
    an invented employer, degree or outcome."""
    # The opening verb is the line's own ("Works on", "Covers"), so it isn't held to the chapter.
    said = _content(why.split(maxsplit=1)[-1])
    if not said:
        return False
    known = _content(" ".join([book["title"], chapter["title"], chapter_text(chapter), need]))
    known |= _content(" ".join(t for t, _ in found))
    return len(said - known) <= UNGROUNDED_SHARE * len(said)


def _content(text: str) -> set[str]:
    return {instant.stem(w) for w in instant.words(text) if w not in instant.STOP_WORDS and len(w) > 2}


async def _fallback(
    claude, books: list[dict], need: str, index: instant.Index, reading: "_Reading", searcher: str = ""
) -> AsyncIterator[dict]:
    """The one look over the whole shelf, filling `reading` as `_read` does: at most one pick, exact when its
    author lived the need's very situation (a stage of life, a feeling), else near."""
    text, codes = compact_text(books, index)
    params = {
        "max_tokens": 600,
        "system": [
            {
                "type": "text",
                "text": load_prompt("discovery/fallback"),
                "cache_control": {"type": "ephemeral"},
            }
        ],
        "thinking": {"type": "disabled"},
        "output_config": {
            "effort": "low",
            "format": {"type": "json_schema", "schema": transform_schema(_Fallback)},
        },
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": text, "cache_control": {"type": "ephemeral"}},
                    {
                        "type": "text",
                        "text": f"<need>\n{need[:MAX_NEED]}\n</need>" + _said_searcher(searcher),
                    },
                ],
            }
        ],
    }
    reading.text = text_of(await claude.create(**params))
    reply = _Fallback.model_validate_json(reading.text)
    reading.finished = True
    found = codes.get(reply.chapter.strip())
    if reply.decision != "answer" or found is None:
        reading.decision = "nothing"
        yield {"type": "decision", "decision": "nothing"}
        return
    book, chapter = found
    why = " ".join(reply.why.split())
    found_concepts = index.concepts.get(chapter["id"], [])
    if (
        not why
        or len(why) > MAX_WHY
        or _guesses(why, chapter_text(chapter))
        or not _grounded(why, book, chapter, found_concepts, need)
    ):
        reading.rejected += 1
        reading.decision = "nothing"
        yield {"type": "decision", "decision": "nothing"}
        return
    about = _clean_line(reply.about, MAX_WHY).casefold()
    concept = next((c for c in found_concepts if c[0] == about), None)
    reading.decision = "answer"
    yield {"type": "decision", "decision": "answer"}
    pick = {
        "book_id": book["_id"],
        "chapter_id": chapter["id"],
        "chapter_title": chapter["title"],
        "sentence": quotes.clip(_quote(chapter, concept, index))[0],
        "why": why,
        "match": "exact" if reply.fit == "exact" else "near",
    }
    reading.picks.append(pick)
    reading.taken.add(book["_id"])
    yield {"type": "pick", **pick}


async def _timed(events: AsyncIterator[dict], seconds: float) -> AsyncIterator[dict]:
    """The events of one call, raising TimeoutError if the call as a whole runs past `seconds`. Events already
    sent stay: each was checked on its own."""
    deadline = asyncio.get_running_loop().time() + seconds
    iterator = aiter(events)
    try:
        while True:
            remaining = deadline - asyncio.get_running_loop().time()
            if remaining <= 0:
                raise TimeoutError
            try:
                event = await asyncio.wait_for(anext(iterator), remaining)
            except StopAsyncIteration:
                return
            yield event
    finally:
        await iterator.aclose()


# A heading over near picks only has to say they're near, not exactly what was asked.
_ADMITS = re.compile(
    r"\b(nothing|no one|nobody|none|not|isn'?t|aren'?t|closest|close|near|nearest|nearby|adjacent|"
    r"related|next door|neighbou?r)",
    re.I,
)
NEAR_HEADING = "Nothing on that exactly yet, but this is close."
NEAR_HEADING_MANY = "Nothing on that exactly yet, but these are close."


# The model writes the heading over every pick it listed, and code may have held some back (a close pick behind an
# exact one, a stretch). Over a single book, a line about several would describe books the member can't see.
# Only a plural about the books themselves: "a second language" or "another subject" is about the need (Josef,
# 2026-12-08: the Librarian's own lines were being thrown away by stray words).
_SEVERAL = re.compile(
    r"\b(these|those|both|two|three|several|other)\b(\s+\w+){0,4}?\s+"
    r"(authors|founders|people|members|books|lawyers|engineers|doctors|nurses|teachers|ones|alumni|students|grads)\b"
    r"|\b(each of|one of them|both of them)\b",
    re.I,
)


def _honest_heading(heading: str, picks: list[dict]) -> str:
    """The heading as shown. Over near picks only, it must own up that they're near; a line that doesn't is
    replaced with a plain one. Over an exact pick it must not say nothing fits, and over one book it must not
    speak of several."""
    if len(heading) < MIN_HEADING:
        heading = ""
    # It sits over the first pick and speaks of that one book, however many follow.
    if picks and _SEVERAL.search(heading):
        heading = ""
    if picks and all(p["match"] == "near" for p in picks):
        if heading and _ADMITS.search(heading):
            return heading
        return NEAR_HEADING if len(picks) == 1 else NEAR_HEADING_MANY
    if picks and re.match(r"\s*(nothing|no one|nobody)\b", heading, re.I):
        return ""
    return heading


def _index(books: list[dict]) -> instant.Index:
    key = catalog_fingerprint(books)
    if key not in _indexes:
        _indexes.clear()
        _indexes[key] = instant.Index(books)
    return _indexes[key]


def name_search(
    books: list[dict], need: str, index: instant.Index | None = None
) -> list[tuple[dict, bool]] | None:
    """The books among `books` by a member's name, if the need is one (instant.Index.names): never a book for its
    topic. With the shelf's `index`, a company in someone's search facts is a topic, not a name."""
    allowed = {book["_id"] for book in books}
    found = (index or _index(books)).names(need)
    # Only their own book by that name: then it's a topic search, as it was without it.
    return [(book, exact) for book, exact in found or [] if book["_id"] in allowed] or None


def _name_pick(book: dict, exact: bool) -> dict | None:
    """A book found by its author's name, with the first sentence of its first chapter that stands on its own.
    Made in code: the Librarian never sees names, so it has nothing to add."""
    for chapter in book.get("chapters", []):
        found = next((s for s in sentences(chapter_text(chapter)) if stands_alone(s)), None)
        if found:
            return {
                "match": "exact" if exact else "near",
                "book_id": book["_id"],
                "chapter_id": chapter["id"],
                "chapter_title": chapter["title"],
                "sentence": found,
                "why": "Their book: you asked for them by name.",
            }
    return None


def _named(found: list[tuple[dict, bool]]) -> Iterator[dict]:
    picks = [p for book, exact in found if (p := _name_pick(book, exact))][:NAME_BOOKS]
    if not picks:
        yield {"type": "done", "decision": "nothing", "rejected": 0, "failed": False}
        return
    yield {"type": "decision", "decision": "answer"}
    for pick in picks:
        yield {"type": "pick", **pick}
    first = next(book for book, _ in found if book["_id"] == picks[0]["book_id"])
    if len(picks) > 1:
        heading = "Books by that name."
    elif picks[0]["match"] == "exact":
        heading = f"{first['author_name']}\u2019s book."
    else:
        heading = f"{first['author_name']}\u2019s book, if that\u2019s who you meant."
    yield {"type": "heading", "heading": heading}
    yield {"type": "done", "decision": "answer", "rejected": 0, "failed": False}


def _nearby(text: str, books: list[dict], need: str) -> list[str]:
    """The model's nearby searches that the word match agrees find a book, and aren't the need again."""
    found = re.search(r'"nearby"\s*:\s*(\[[^\]]*\])', text)
    try:
        offered = json.loads(found.group(1)) if found else []
    except ValueError:
        offered = []
    kept: list[str] = []
    for item in offered:
        words = " ".join(str(item).split()).strip(" .,;:")
        if (
            words
            and len(words) <= MAX_TOKEN
            and _normalize(words) != _normalize(need)
            and words.casefold() not in {k.casefold() for k in kept}
            and not _guesses(words)
            and word_match(books, words, limit=1)
        ):
            kept.append(words)
        if len(kept) >= MAX_NEARBY:
            break
    return kept


async def librarian(
    claude,
    books: list[dict],
    need: str,
    *,
    asker_id: str | None = None,
    question: str | None = None,
    reply: str | None = None,
    threads: list[str] | None = None,
    index: instant.Index | None = None,
    searcher: str = "",
    row: list[str] | None = None,
) -> AsyncIterator[dict]:
    """The events of one search, in order:

    - `{"type": "words", "book_ids": [...]}`: the word match, at once, before any call.
    - `{"type": "decision", "decision": "answer" | "nothing"}`, as soon as the model has decided. It comes again
      when a "nothing" finds a book next door.
    - for "answer": `{"type": "pick", "match": "exact" | "near", "book_id", "chapter_id", "chapter_title",
      "sentence", "why"}`, each as soon as it's checked. Exact picks first; near ones (an adjacent topic) only
      when nothing exact came, at most MAX_NEAR, and then the heading says they're near.
    - for "answer" or "nothing": `{"type": "heading", "heading": "..."}`, one line, when it's clean
    - for "answer", only when the need is too vague to tell which situation it means: `{"type": "refine",
      "question", "kind": "choose" | "scale" | "any", "need_token", "options": [{"label", "token", "book_ids"}]}`,
      after the heading, so no book ever waits for it
    - for "nothing": `{"type": "try", "words": [...]}`: nearby searches that do find a book, when there are any
    - `{"type": "done", "decision": ..., "rejected": n, "failed": bool}`: the decision as it turned out. An
      answer whose picks all failed is "nothing".

    A failed call ends with a "nothing" done and `failed` true, never an error. `question` and `reply` are
    the member's answer to the refine question; the reply then never refines again. `threads` are the labels of the
    threads the member chose, read as part of the need. A member's name is answered in code, without a call:
    the books by that name (a close spelling is a near pick), and nothing else. `index` is the shelf's word
    index with its concepts and tags (search.Shelf); without one, a plain one is built from `books`. `searcher` is
    who's asking (`searcher_text`): empty for a visitor or a member with no book yet. `row` is the word match the
    member sees beside the picks (the router's hand); without one, it is the words event's.
    """
    shown = [book for book in books if book["author_id"] != asker_id]
    index = index or _index(books)
    asked = need
    if threads:
        need = f"{need.strip()} (about: {'; '.join(threads)})"
    searched = " ".join(filter(None, [need, reply]))
    words = word_match(shown, searched, index=index)
    row = words if row is None else row
    yield {"type": "words", "book_ids": words}
    if not shown or not need.strip():
        yield {"type": "done", "decision": "nothing", "rejected": 0, "failed": False}
        return
    if question is None and not threads and (found := name_search(shown, need, index)) is not None:
        # A name is answered by the name alone, never padded with books on a topic (Josef, 2026-12-07).
        for event in _named(found):
            yield event
        return
    read, strong = stage_one(index, shown, searched)
    reading, failed, rejected = _Reading(), False, 0
    try:
        if not read:
            # Nothing shares a word or a concept with the need: the one look over the whole shelf.
            async for event in _timed(
                _fallback(claude, shown, searched, index, reading, searcher), CALL_SECONDS
            ):
                yield event
            async for event in _close(reading, shown, need, rejected, row=row):
                yield event
            return
    except _FAILURES as error:
        logger.warning("The Librarian's look over the shelf failed: %s", type(error).__name__)
        yield {"type": "done", "decision": "nothing", "rejected": 0, "failed": True}
        return
    shelf = _Shelf(
        read, {book["_id"]: index.described.get(book["_id"], "") for book in read}, _concepts_of(read, index)
    )
    shelf_text = catalog_text(read)
    found = hints(read, searched, index)
    known = facts_text(read, index, searched)
    try:
        request = _request(shelf_text, need, question, reply, hints=found, searcher=searcher, facts=known)
        async for event in _timed(_read(claude, request, shelf, reading), CALL_SECONDS):
            yield event
        if reading.refine:
            reading.refine["need_token"] = _token(reading.refine["need_token"], asked)
        if reading.decision == "nothing":
            # The first call decides before it weighs picks, so a book next door is looked for apart (Josef,
            # 2026-12-07: "some" loosely related books). The first call's nearby searches stay if none is found.
            # A weak shortlist only shared a stray word, so the look next door is over the whole shelf instead.
            near = _Reading()
            near_request = _request(
                shelf_text, need, question, reply, near_only=True, hints=found, searcher=searcher
            )
            looking = (
                _timed(_read(claude, near_request, shelf, near, near_only=True), NEAR_SECONDS)
                if strong
                else _timed(_fallback(claude, shown, searched, index, near, searcher), CALL_SECONDS)
            )
            try:
                async for event in looking:
                    if event["type"] == "decision" and event["decision"] != "answer":
                        continue
                    yield event
            except _FAILURES as error:
                # The honest "nothing" already stands.
                logger.warning("Looking for a book next door failed: %s", type(error).__name__)
            if not near.picks and strong:
                # Nothing next door in the shortlist either: the shortlist shared the need's words but not its
                # situation ("unsure my job is the right fit" found only job words). One look over the whole shelf,
                # where the books whose concepts hold that moment of life are (Josef, 2026-12-08: no low quality gaps).
                rejected += near.rejected
                near = _Reading()
                try:
                    async for event in _timed(
                        _fallback(claude, shown, searched, index, near, searcher), CALL_SECONDS
                    ):
                        if event["type"] == "decision" and event["decision"] != "answer":
                            continue
                        yield event
                except _FAILURES as error:
                    logger.warning("The last look over the shelf failed: %s", type(error).__name__)
            if near.picks:
                rejected += reading.rejected
                reading = near
            else:
                rejected += near.rejected
    # AIAway too: an away Librarian leaves the plain word matches, like any failure.
    except _FAILURES as error:
        logger.warning("Ask the Librarian failed: %s", type(error).__name__)
        failed = True
    async for event in _close(reading, shown, need, rejected, row=row, failed=failed):
        yield event


def _worth_refining(reading: _Reading, row: list[str]) -> bool:
    """Whether a refine question is worth asking (Josef, 2026-12-11): at least MIN_REFINE_BOOKS books on screen, the
    verified picks and the word match's `row` each counted once, and answers that lead to different books."""
    on_screen = {pick["book_id"] for pick in reading.picks} | set(row)
    leads = {frozenset(option["book_ids"]) for option in (reading.refine or {}).get("options", [])}
    return len(on_screen) >= MIN_REFINE_BOOKS and len(leads) >= MIN_OPTIONS


async def _close(
    reading: _Reading,
    shown: list[dict],
    need: str,
    rejected: int,
    *,
    row: list[str],
    failed: bool = False,
) -> AsyncIterator[dict]:
    """The end of a search: its heading when it's clean, nearby searches when nothing fits, and done."""
    if not failed:
        heading = _clean_line(_string(reading.text, "heading"), MAX_HEADING)
        if len(heading) < MIN_HEADING:
            heading = ""
        if reading.decision == "answer":
            heading = _honest_heading(heading, reading.picks)
        if heading and reading.decision in ("answer", "nothing"):
            yield {"type": "heading", "heading": heading}
        # Last of all, and only beside books: a vague need's one question, to tell them apart.
        if (
            reading.refine
            and reading.decision == "answer"
            and reading.picks
            and _worth_refining(reading, row)
        ):
            yield reading.refine
    decision = reading.decision
    if failed or (decision == "answer" and not reading.picks):
        decision = "nothing"
    if decision == "nothing" and not failed and (nearby := _nearby(reading.text, shown, need)):
        yield {"type": "try", "words": nearby}
    yield {
        "type": "done",
        "decision": decision or "nothing",
        "rejected": rejected + reading.rejected,
        "failed": failed,
    }


# Bumped when the events change shape, so an answer stored in the old shape is asked again.
# 7: the Librarian by personality, with the searcher (Josef, 2026-12-08).
# 8: books first, and a vague need's question after them as "refine", never instead of them (Josef, 2026-12-10).
# 9: the refine question only beside four or more books on screen (Josef, 2026-12-11).
EVENTS_VERSION = 9


def answer_key(
    books: list[dict],
    need: str,
    *,
    asker_id=None,
    question=None,
    reply=None,
    threads=None,
    index=None,
    searcher: str = "",
) -> str:
    """The cache key: the need (and reply, and threads) asked of the shelf as this member sees it, never with
    their own book, so members without a book share answers. Who's asking (`searcher`) is part of it, so an answer
    written to one member is never replayed to another. The books stage one gives the Librarian are part of
    it, so new concepts or tags that change what it reads ask again."""
    shown = [book for book in books if book["author_id"] != asker_id]
    asked = "\n".join(
        _normalize(part) for part in (need, question or "", reply or "", "; ".join(sorted(threads or [])))
    )
    if searcher:
        asked += "\n" + hashlib.sha256(searcher.encode()).hexdigest()
    index = index or _index(books)
    found, strong = stage_one(index, shown, " ".join(filter(None, [need, reply])))
    read = ",".join(b["_id"] for b in found)
    if known := facts_text(found, index, " ".join(filter(None, [need, reply]))):
        # What the Librarian is told of their authors is part of what it reads.
        read += "\n" + hashlib.sha256(known.encode()).hexdigest()
    if not strong:
        # The fallback reads the whole shelf's concepts, so new concepts ask again.
        read += "\n" + hashlib.sha256(compact_text(shown, index)[0].encode()).hexdigest()
    return hashlib.sha256(
        f"{EVENTS_VERSION}\n{asked}\n{catalog_fingerprint(shown)}\n{read}".encode()
    ).hexdigest()


async def has_answer(database: AsyncDatabase, key: str) -> bool:
    return (
        await database.librarian_answers.count_documents(
            {"_id": key, "expires_at": {"$gt": datetime.now(UTC)}}
        )
        > 0
    )


async def cached_librarian(
    database: AsyncDatabase,
    claude,
    books: list[dict],
    need: str,
    *,
    asker_id: str | None = None,
    question: str | None = None,
    reply: str | None = None,
    threads: list[str] | None = None,
    index: instant.Index | None = None,
    searcher: str = "",
    row: list[str] | None = None,
) -> AsyncIterator[dict]:
    """`librarian`, replayed from the cache when the same need (and reply) was asked of the same shelf in
    the last week. A changed book changes the shelf, so its answers are asked again. A failed call isn't
    kept."""
    key = answer_key(
        books,
        need,
        asker_id=asker_id,
        question=question,
        reply=reply,
        threads=threads,
        index=index,
        searcher=searcher,
    )
    now = datetime.now(UTC)
    hit = await database.librarian_answers.find_one({"_id": key, "expires_at": {"$gt": now}})
    events = librarian(
        claude,
        books,
        need,
        asker_id=asker_id,
        question=question,
        reply=reply,
        threads=threads,
        index=index,
        searcher=searcher,
        row=row,
    )
    if hit is not None:
        # The word match is free and always fresh; the rest is the stored answer.
        yield await anext(events)
        await events.aclose()
        for event in hit["events"]:
            yield event
        return
    kept = []
    async for event in events:
        if event["type"] != "words":
            kept.append(event)
        yield event
    if not kept[-1]["failed"]:
        await database.librarian_answers.replace_one(
            {"_id": key},
            {"_id": key, "events": kept, "created_at": now, "expires_at": now + timedelta(days=ANSWER_DAYS)},
            upsert=True,
        )
