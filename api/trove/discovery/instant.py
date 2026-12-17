"""Instant search: ranked, forgiving matching over the public text of books on the shelf, with no AI call.

A lower-priority prototype (not wired to a route; docs/design/smart-search.md says where it may fit). It finds chapters the way a member types: word forms
("forecasting" finds "forecast"), joined and split words ("premed" finds "Pre-Med"), one or two typos, and a
short list of synonyms ("company" finds "founder"). Chapters are ranked with BM25, so rare words count for
more, and a search must cover most of what it asked for to show anything. Results are books, each with its
best chapter and the sentence that matched.

Everything runs in the app over at most a few hundred books (docs/design/smart-search.md says when that
stops being enough), so it behaves the same on a local MongoDB in tests as on Atlas.
"""

import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from functools import lru_cache
from itertools import pairwise

from trove.books.service import chapter_text
from trove.discovery.sentences import sentences

# Words that say how someone is asking, not what about.
_STOP_TEXT = """
    a about actually after again all also am an and any are as at be because been before being but by can cant
    could did do does doing dont for from get gets getting go going got had has have having he her him his how
    i id if im in into is it its ive just keep let like lot make me more most my myself need needs no not now
    of on one or other our out over own really should so some someone something still such than that the
    their them then there these they this those to too try trying up us very want wants was way we well were
    what when where which while who why will with would you your
    advice help anyone tips talk advise know learn
    grad grads people person members member
    """
STOP_WORDS = frozenset(_STOP_TEXT.split())

# "Alumni" was a stop word while nothing said who had graduated. Search facts now do (facts.py), so it finds the
# authors with a CWRU class year behind them. "Grad" stays one: it means a graduate and grad school alike.

# Groups of words a member might use for the same thing. Kept short and checked against the eval: a loose
# group makes every search match everything.
SYNONYMS = [
    "company startup founder entrepreneur business",
    "doctor medical medicine premed",
    "nervous nerves anxiety anxious fright scared",
    "present presenting presentation poster",
    "investor investors pitch pitching",
    "introvert introverted quiet shy",
    "dad father parent parents",
    "law lawyer attorney court courtroom legal",
    "code coding codebase software programming",
    "burnout burning exhausted",
    "shut shutdown close closing",
    "farm farming grow growing garden",
    "math algebra mathematics",
    "musician music gig gigs concert",
    "weather forecast meteorology rain",
    "supplier suppliers supply logistics",
    "shortage shortages allocation",
    "grant grants funding funded",
    "fundraising donor donors",
    "fundraising fundraise raise raising vc",
    "medtech biomedical healthtech",
    "biotech biotechnology pharma pharmaceutical lifescience",
    "exit acquisition acquired acquire",
    "alumni alumnus alumna alum alums",
    "night nights overnight",
    "professor advisor",
    "degree major",
    "job career",
    "graduate graduating graduation grad",
]
# Short forms of first names, each group one person: "Chris" finds "Christopher". Kept to the common ones.
NICKNAMES = [
    "chris christopher christine christina",
    "ben benjamin",
    "sam samuel samantha",
    "eli elijah elias",
    "dan danny daniel",
    "mike michael",
    "matt matthew",
    "nick nicholas",
    "alex alexander alexandra",
    "kate katie katherine kathryn",
    "liz beth elizabeth",
    "jen jenny jennifer",
    "tom thomas",
    "joe joseph",
    "will bill william",
    "bob rob robert",
]
_NICKNAMES = [frozenset(group.split()) for group in NICKNAMES]
# Two words a member writes for what is one thing, matched as that one: in the books and the facts, and in a
# search, where the pair counts as one word asked ("medical device founder" asks two things, not three).
PHRASES = {
    "medical device": "medtech",
    "medical devices": "medtech",
    "med tech": "medtech",
    "health tech": "healthtech",
    "life science": "lifescience",
    "life sciences": "lifescience",
    "seed round": "fundraising",
    "seed funding": "fundraising",
    "venture capital": "vc",
    "raised money": "fundraising",
    "raise money": "fundraising",
    "raising money": "fundraising",
}
_PHRASES = {tuple(phrase.split()): one for phrase, one in PHRASES.items()}
# An agent noun meets its subject: "researcher" and "research". Only for a stem this long, so "founder" never
# meets "found", "starter" never meets "start" and "later" never meets "late".
AGENT_STEM = 6
# A synonym, a corrected typo or a word still being typed counts for less than the word itself.
SYNONYM_WEIGHT = 0.6
TYPO_WEIGHT = 0.8
# A word this short is forgiven only a dropped or swapped letter (`_short_typo`); longer ones, any one edit.
SHORT_TYPO = 4
PREFIX_WEIGHT = 0.8
# An unfinished word this short ("l") would match nearly everything: it is left out until it grows.
MIN_PREFIX = 2
# A typed word may run a few letters past the stem it is becoming ("learnin" is on its way to "learn").
PREFIX_OVERRUN = 3
# Field weights: a word in a chapter's title says more about the chapter than one in its text. Concepts (other
# words for the chapter, written once per book: concepts.py) and the catalogue's tags and needs (tagging.py) are
# what the chapter is about in a member's words, never the chapter's own, so they count for less than its text.
# A book's search facts (facts.py: its author's companies, field, school and year) are the author's own, as exact as
# a title, and the topics they list under "Ask me about" are their own words for what a call can cover.
FIELD_WEIGHTS = {
    "author": 3.0,
    "book_title": 2.0,
    "chapter_title": 3.0,
    "blurb": 1.0,
    "ask_me_about": 1.5,
    "facts": 1.5,
    "text": 1.0,
    "concepts": 0.6,
    "tags": 0.5,
}
BM25_K1 = 1.2
BM25_B = 0.75
# A search shows a chapter only when the words it matched carry at least this share of the query's weight.
# A question in a sentence has more words than any one chapter shares, so it needs a lower share.
MIN_COVERAGE = 0.5
MIN_COVERAGE_LONG = 0.3
LONG_QUERY = 4
RESULT_LIMIT = 20
EXCERPT_LENGTH = 200


def fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def words(text: str) -> list[str]:
    """Words, with apostrophes dropped ("don't" is "dont") and hyphens splitting ("pre-med" is "pre med")."""
    return re.findall(r"[a-z0-9]+", fold(text).replace("'", "").replace("\u2019", ""))


# Kept: every key typed stems and compares the same few thousand words of the shelf again.
@lru_cache(maxsize=50_000)
def stem(word: str) -> str:
    """A light English stemmer: enough that "forecasting", "forecasts" and "forecast" meet, and "used" and
    "uses" too. Both sides of a search go through it, so stems need only agree, not be words."""
    if len(word) <= 3 or word.isdigit():
        return word
    base = word
    if word.endswith("ies") and len(word) > 4:
        base = word[:-3] + "y"
    elif word.endswith(("ches", "shes", "sses", "xes", "zes")):
        base = word[:-2]
    elif word.endswith("s") and not word.endswith(("ss", "us", "is")):
        base = word[:-1]
    elif word.endswith("ing") and len(word) >= 6:
        base = word[:-3]
    elif word.endswith("ed") and not word.endswith("eed") and len(word) >= 4:
        base = word[:-2]
    if (
        base != word
        and len(base) >= 3
        and base[-1] == base[-2]
        and base[-1] not in "lsz"
        and word.endswith(("ing", "ed"))
    ):
        # "running" -> "runn" -> "run"; "stopped" -> "stopp" -> "stop".
        base = base[:-1]
    # "used" and "uses" both end as "us". A double e stays: "bees" is "bee", never the stop word "be".
    if len(base) >= 3 and base.endswith("e") and not base.endswith("ee"):
        base = base[:-1]
    return base


def terms(text: str) -> list[str]:
    """The stems of a text's words, plus each pair of neighbours joined ("pre med" also gives "premed"), plus
    the one word a known phrase stands for ("medical device" also gives "medtech")."""
    return list(_terms(text))


@lru_cache(maxsize=20_000)
def _terms(text: str) -> tuple[str, ...]:
    split = words(text)
    stems = [stem(w) for w in split]
    joined = [stem(a + b) for a, b in pairwise(split) if len(a) <= 4 or len(b) <= 4]
    phrased = [stem(_PHRASES[pair]) for pair in pairwise(split) if pair in _PHRASES]
    return tuple(stems + joined + phrased)


def _phrased(typed: list[str]) -> list[str]:
    """The words typed, with a known two-word phrase made its one word ("seed round" is "fundraising")."""
    found: list[str] = []
    i = 0
    while i < len(typed):
        if i + 1 < len(typed) and (one := _PHRASES.get((typed[i], typed[i + 1]))):
            found.append(one)
            i += 2
            continue
        found.append(typed[i])
        i += 1
    return found


def _edits(a: str, b: str, limit: int) -> int:
    """Edit distance, with two neighbouring letters swapped counting as one edit ("desia" is one from "desai"),
    giving up past `limit`."""
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    before: list[int] = []
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        current = [i]
        for j, cb in enumerate(b, start=1):
            cost = min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca != cb))
            if i > 1 and j > 1 and ca == b[j - 2] and a[i - 2] == cb:
                cost = min(cost, before[j - 2] + 1)
            current.append(cost)
        if min(current) > limit:
            return limit + 1
        before, previous = previous, current
    return previous[-1]


def _short_typo(typed: str, known: str) -> bool:
    """A four-letter word is a typo of a known word only when it drops one of its letters or swaps two
    ("lasi" for "lassi"): a changed letter would make "lasi" mean "last" too."""
    if len(known) == len(typed) + 1:
        return any(known[:i] + known[i + 1 :] == typed for i in range(len(known)))
    return len(known) == len(typed) and _edits(typed, known, 1) == 1 and sorted(typed) == sorted(known)


_SYNONYM_GROUPS = [frozenset(stem(w) for w in group.split()) for group in SYNONYMS]


@dataclass
class Chapter:
    book: dict
    chapter: dict
    text: str
    weights: Counter = field(default_factory=Counter)
    length: float = 0.0


class Index:
    """Every chapter of the books given, ready to search. Build one per catalog and reuse it. `tags` is
    {chapter_id: text} of words that find a chapter without being in it; `concepts` the same, as text joined by
    " ; " or as (concept, sentence number) pairs, kept in `self.concepts` for the Librarian's look over the whole
    shelf. `facts` is {book_id: text}, a book's search facts (facts.py), matched in each of its chapters; `described`
    the same facts as the Librarian reads them, kept for it."""

    def __init__(
        self,
        books: list[dict],
        concepts: dict[str, str | list[tuple[str, int]]] | None = None,
        tags: dict[str, str] | None = None,
        facts: dict[str, str] | None = None,
        described: dict[str, str] | None = None,
    ):
        self.facts = facts or {}
        self.described = described or {}
        self.chapters: list[Chapter] = []
        self.concepts: dict[str, list[tuple[str, int]]] = {
            chapter_id: [(t.strip(), 0) for t in found.split(" ; ") if t.strip()]
            if isinstance(found, str)
            else [(t, n) for t, n in found]
            for chapter_id, found in (concepts or {}).items()
        }
        concepts = {
            chapter_id: " ; ".join(t for t, _ in found) for chapter_id, found in self.concepts.items()
        }
        tags = tags or {}
        for book in books:
            for chapter in book.get("chapters", []):
                entry = Chapter(book=book, chapter=chapter, text=chapter_text(chapter))
                fields = {
                    "author": book.get("author_name", ""),
                    "book_title": book["title"],
                    "chapter_title": chapter["title"],
                    "blurb": book.get("blurb") or "",
                    "ask_me_about": " ; ".join(book.get("ask_me_about") or []),
                    "facts": self.facts.get(book["_id"], ""),
                    "text": entry.text,
                    "concepts": concepts.get(chapter["id"], ""),
                    "tags": tags.get(chapter["id"], ""),
                }
                for name, value in fields.items():
                    for term in terms(value):
                        entry.weights[term] += FIELD_WEIGHTS[name]
                entry.length = sum(entry.weights.values())
                self.chapters.append(entry)
        # Every word of a book except its author's name: a word here is a topic, whoever else it names. A company in
        # someone's facts is one too ("Ford" the company, not only Ford the author).
        self.topic_words = {
            w
            for book in books
            for value in [book["title"], book.get("blurb") or "", " ".join(book.get("ask_me_about") or [])]
            + [f"{c['title']} {chapter_text(c)}" for c in book.get("chapters", [])]
            for w in words(value)
        } | {w for text in self.facts.values() for w in words(text)}
        self.books = books
        count = len(self.chapters) or 1
        self.average = sum(c.length for c in self.chapters) / count or 1.0
        frequency = Counter(term for c in self.chapters for term in c.weights)
        self.idf = {term: math.log(1 + (count - n + 0.5) / (n + 0.5)) for term, n in frequency.items()}
        self.vocabulary = set(self.idf) | set().union(*_SYNONYM_GROUPS)
        self._by_letter: dict[str, list[str]] = {}
        for known in self.vocabulary:
            self._by_letter.setdefault(known[0], []).append(known)

    def _alternatives(self, term: str) -> dict[str, float]:
        """What one query term may match, with how much each counts."""
        found = {term: 1.0}
        # "research" finds "researchers" too, and "researcher" finds "research", even when both are on the shelf.
        base = term[:-2] if term.endswith("er") else term
        if len(base) >= AGENT_STEM:
            for other in {base, base + "er"} - {term}:
                if other in self.vocabulary:
                    found.setdefault(other, 1.0)
        if term not in self.vocabulary and len(term) >= SHORT_TYPO and not term.isdigit():
            limit = 1 if len(term) < 8 else 2
            for known in self._by_letter.get(term[0], []):
                if len(term) == SHORT_TYPO:
                    if _short_typo(term, known):
                        found.setdefault(known, TYPO_WEIGHT)
                elif _edits(term, known, limit) <= limit:
                    found.setdefault(known, TYPO_WEIGHT)
        for word, weight in list(found.items()):
            for group in _SYNONYM_GROUPS:
                if word in group:
                    for other in group:
                        found.setdefault(other, weight * SYNONYM_WEIGHT)
        return found

    def _prefixes(self, partial: str) -> dict[str, float]:
        """What an unfinished word may match: the word itself as typed, with its forms and synonyms, and every
        known term it is the start of, or that it has just run past (a stem with an ending begun)."""
        found = self._alternatives(stem(partial)) if stem(partial) in self.vocabulary else {}
        for known in self._by_letter.get(partial[0], []):
            if known.startswith(partial) or (
                len(known) >= 3 and partial.startswith(known) and len(partial) - len(known) <= PREFIX_OVERRUN
            ):
                found.setdefault(known, PREFIX_WEIGHT)
        return found

    def _score(self, chapter: Chapter, term: str) -> float:
        tf = chapter.weights.get(term, 0.0)
        if not tf:
            return 0.0
        norm = BM25_K1 * (1 - BM25_B + BM25_B * chapter.length / self.average)
        return self.idf.get(term, 0.0) * tf * (BM25_K1 + 1) / (tf + norm)

    def search(
        self, query: str, limit: int = RESULT_LIMIT, *, typing: bool = False, coverage: float | None = None
    ) -> list[dict]:
        """Books, best first, each once with its best chapter and the sentence that matched. `typing`: the
        query is what a member has typed so far, so a last word with no space after it is unfinished and
        matches as the start of a word ("lea" finds "leadership"). `coverage` lowers the share of the query a
        chapter must match."""
        raw = words(query)
        partial = raw.pop() if typing and raw and not query[-1:].isspace() else None
        if partial is not None and len(partial) < MIN_PREFIX:
            partial = None
        split = [w for w in _phrased(_joined(raw, self.topic_words)) if w not in STOP_WORDS]
        # Only the typed words are checked against the stop words, never their stems: "bees" stems to "be".
        asked = list(dict.fromkeys(stem(w) for w in split))
        # The unfinished word is one more thing asked for, under a key no whole word can have.
        unfinished = f"{partial}*" if partial is not None else None
        if unfinished:
            asked.append(unfinished)
        if not asked:
            return []
        # A word joined from two neighbours, like "pre med", is one more way to match. It repeats its two
        # words, so it can add to a score but never to the coverage asked for.
        joined = [stem(a + b) for a, b in pairwise(split) if len(a) <= 4 or len(b) <= 4]
        options = {
            term: self._alternatives(term) for term in dict.fromkeys(asked + joined) if term != unfinished
        }
        if unfinished and partial is not None:
            options[unfinished] = self._prefixes(partial) or {unfinished: 1.0}
        # How much each query word matters: a word nobody wrote counts as much as the rarest word there is.
        rarest = max(self.idf.values(), default=1.0)
        importance = {
            term: max((self.idf.get(alt, 0.0) for alt in alts), default=0.0) or rarest
            for term, alts in options.items()
        }
        needed = sum(importance[t] for t in asked) or 1.0
        floor = MIN_COVERAGE_LONG if len(asked) >= LONG_QUERY else MIN_COVERAGE
        if coverage is not None:
            floor = min(floor, coverage)
        scored = []
        for chapter in self.chapters:
            total, covered = 0.0, 0.0
            for term, alts in options.items():
                # Only what the chapter has: an unfinished word may stand for hundreds of terms.
                best = max(
                    (alts[alt] * self._score(chapter, alt) for alt in alts.keys() & chapter.weights.keys()),
                    default=0.0,
                )
                if best:
                    total += best
                    if term in asked:
                        covered += importance[term]
            if total and covered / needed >= floor:
                scored.append((total * covered / needed, chapter))
        scored.sort(key=lambda item: -item[0])
        results, seen = [], set()
        for score, chapter in scored:
            if chapter.book["_id"] in seen:
                continue
            seen.add(chapter.book["_id"])
            matched = {alt for alts in options.values() for alt in alts}
            results.append(
                {
                    "book": chapter.book,
                    "chapter": chapter.chapter,
                    "excerpt": _excerpt(chapter.text, matched),
                    # Every stem that counted, so a quote can mark the words that were searched (quotes.py).
                    "matched": matched,
                    "score": round(score, 3),
                }
            )
            if len(results) >= limit:
                break
        return results

    def names(self, query: str) -> list[tuple[dict, bool]] | None:
        """When the query is a member's name, the books by that name, best first, each with whether its author's
        name matched exactly (or by a common short form) rather than by a close spelling. None when it isn't a
        name: then it's a topic. A name search never brings in a book for its topic.

        A query is a name when every word in it is a word of one author's name. A word that is also a topic on
        the shelf ("grant") makes it a topic search, unless the query has a second name word with it; a close
        spelling counts only for a word that isn't on the shelf at all."""
        asked = [w for w in words(query) if w not in STOP_WORDS]
        if not asked or len(asked) > 4:
            return None
        found = []
        for book in self.books:
            name = set(words(book.get("author_name", "")))
            if not name:
                continue
            exact = all(w in name or any(w in g and g & name for g in _NICKNAMES) for w in asked)
            close = exact or all(
                w in name
                or (
                    len(w) >= 4
                    and w not in self.vocabulary
                    and any(
                        n[0] == w[0] and _edits(w, n, 1 if len(w) < 8 else 2) <= (1 if len(w) < 8 else 2)
                        for n in name
                    )
                )
                for w in asked
            )
            if close:
                found.append((book, exact))
        if not found or (len(asked) == 1 and asked[0] in self.topic_words):
            return None
        return sorted(found, key=lambda item: not item[1])


def _joined(typed: list[str], written: set[str]) -> list[str]:
    """The words typed, with two neighbours made one when a book writes them as one word ("start up" and
    "start-up" are "startup"), so a common half like "up" isn't dropped and the other half searched alone."""
    found: list[str] = []
    i = 0
    while i < len(typed):
        # Exactly one half common: two common words ("do i") are never a topic, whatever a book wrote.
        if (
            i + 1 < len(typed)
            and typed[i] + typed[i + 1] in written
            and (typed[i] in STOP_WORDS) != (typed[i + 1] in STOP_WORDS)
        ):
            found.append(typed[i] + typed[i + 1])
            i += 2
            continue
        found.append(typed[i])
        i += 1
    return found


def _excerpt(text: str, matched: set[str]) -> str:
    """The sentence of the chapter that matched most, cut to length at a word."""
    best = max(sentences(text), key=lambda s: len(set(terms(s)) & matched), default="")
    if len(best) <= EXCERPT_LENGTH:
        return best
    return best[: best.rfind(" ", 0, EXCERPT_LENGTH)] + "…"


def _content_terms(text: str) -> set[str]:
    return {stem(w) for w in words(text) if w not in STOP_WORDS} - STOP_WORDS


def with_synonyms(found: set[str]) -> set[str]:
    """Stems, with every stem of a synonym group any of them is in."""
    return found | {other for group in _SYNONYM_GROUPS if group & found for other in group}


def shares_a_word(phrase: str, text: str) -> bool:
    """Whether a short phrase uses at least one of the text's own words, counting word forms and the synonym
    list: how a choice's words are held to the chapters behind it."""
    said, written = _content_terms(phrase), set(terms(text))
    for term in said:
        if term in written or any(term in group and group & written for group in _SYNONYM_GROUPS):
            return True
    return False
