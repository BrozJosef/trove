"""Short quotes from a book's own words, for search results (Josef, 2026-12-09: "some are full paragraphs and that's
not what I want to read when searching").

A quote is one sentence of the chapter, word for word, or two when the first is short and both fit. It is at most
`QUOTE_MAX` characters: a longer sentence is cut at a word, after a comma or other pause when one is near, and the
cut is marked with "…". Nothing is ever reworded.

A word-match result explains itself one of three ways (Josef, 2026-12-09), with no AI, so search stays instant:
- `text`: the words are in the book. The sentence holding the most of them, with `matches`, the [start, end)
  character offsets of the first two matched words, so the page sets them in bold.
- `fact`: found only by what its author told the library (facts.py). The fact's own short phrase, with matches; the
  page shows it in the quote's place without quotation marks, since they aren't the author's words.
- `concept`: found only through a related idea (concepts.py, or a catalogue tag). The sentence the best matching
  concept came from, in its chapter, with no matches.
"""

import re
from functools import lru_cache

from trove.books.service import chapter_text
from trove.discovery import instant
from trove.discovery.sentences import sentences
from trove.discovery.service import stands_alone

# About two lines beside a cover on a phone; a sentence of 25 to 35 words.
QUOTE_MAX = 220
# A sentence shorter than this takes the next one along, when both fit: "It worked." says little alone.
SHORT_SENTENCE = 80
# A cut prefers a pause (a comma, a semicolon, a dash) no more than this far before the plain word cut.
PAUSE_REACH = 60
ELLIPSIS = "…"
# The page sets at most this many matches in bold.
MAX_MATCHES = 2

# A word as written, keeping its hyphens and apostrophes so its offsets are the text's own.
_TOKEN = re.compile(r"[^\W_]+(?:['\u2019-][^\W_]+)*")
_PAUSE = re.compile(r"[,;:]\s|\s[\u2014\u2013-]\s")


def marks_in(text: str, matched: set[str]) -> list[list[int]]:
    """The spans of `text` whose words are among the `matched` stems: "pre-med" whole when "premed" matched, and
    "medical device" when its one word, "medtech", did (instant.PHRASES)."""
    tokens = _tokens(text)
    found = []
    i = 0
    while i < len(tokens):
        start, end, whole, parts, phrase = tokens[i]
        if phrase is not None and phrase in matched:
            found.append([start, tokens[i + 1][1]])
            i += 2
            continue
        # A hyphenated word matches whole or by every part: "pre-fill" isn't "pre-med" for sharing "pre".
        if whole in matched or all(part in matched for part in parts):
            found.append([start, end])
        i += 1
    return found


# Kept for the shelf's sentences: every key typed looks through the same ones again.
@lru_cache(maxsize=20_000)
def _tokens(text: str) -> tuple[tuple[int, int, str, tuple[str, ...], str | None], ...]:
    """Each word of a sentence: where it starts and ends, its stem, its hyphenated parts' stems, and the stem of the
    one word it and the next stand for, if they do."""
    tokens = list(_TOKEN.finditer(text))
    folded = [instant.fold(token.group()) for token in tokens]
    found = []
    for i, token in enumerate(tokens):
        one = instant.PHRASES.get(f"{folded[i]} {folded[i + 1]}") if i + 1 < len(tokens) else None
        parts = instant.words(token.group())
        found.append(
            (
                token.start(),
                token.end(),
                instant.stem("".join(parts)),
                tuple(instant.stem(part) for part in parts),
                instant.stem(one) if one else None,
            )
        )
    return tuple(found)


def _cut_end(text: str, limit: int) -> int:
    """Where to end `text` so it and an ellipsis fit in `limit`: after a pause if one is near, else at a word."""
    room = limit - len(ELLIPSIS)
    word = text.rfind(" ", 0, room + 1)
    word = word if word > 0 else room
    pauses = [m.start() + 1 for m in _PAUSE.finditer(text, 0, room + 1) if m.start() + 1 <= room]
    if pauses and word - pauses[-1] <= PAUSE_REACH:
        return pauses[-1] if text[pauses[-1] - 1] in ",;:" else pauses[-1] - 1
    return word


def clip(
    text: str, marks: list[list[int]] | None = None, limit: int = QUOTE_MAX
) -> tuple[str, list[list[int]]]:
    """`text` cut to `limit` characters, keeping the first mark in view, with the marks moved to match. Short text
    is returned whole."""
    marks = marks or []
    if len(text) <= limit:
        return text, marks
    start = 0
    if marks and marks[0][1] > limit - len(ELLIPSIS):
        # The match is late in a long sentence: open on the word (or the pause) before it, so it's in view.
        first = marks[0][0]
        earliest = max(0, marks[0][1] - (limit - 2 * len(ELLIPSIS)))
        pauses = [m.end() for m in _PAUSE.finditer(text, earliest, first) if m.end() >= earliest]
        start = pauses[0] if pauses else text.find(" ", earliest, first) + 1 or first
    body = text[start:]
    prefix = ELLIPSIS if start else ""
    if len(prefix) + len(body) > limit:
        end = _cut_end(body, limit - len(prefix))
        body = body[:end].rstrip(" ,;:\u2014\u2013-") + ELLIPSIS
    shift = len(prefix) - start
    kept = [[a + shift, b + shift] for a, b in marks if a >= start and b + shift <= len(prefix) + len(body)]
    return prefix + body, kept


def _with_next(found: list[str], i: int) -> str:
    sentence = found[i]
    if len(sentence) < SHORT_SENTENCE and i + 1 < len(found):
        both = f"{sentence} {found[i + 1]}"
        if len(both) <= QUOTE_MAX:
            return both
    return sentence


def good_sentence(text: str) -> str:
    """A sentence of the chapter that reads on its own as a quote, preferring one that fits whole; else its first."""
    found = sentences(text)
    fits = [s for s in found if stands_alone(s) and len(s) <= QUOTE_MAX]
    return (fits or [s for s in found if stands_alone(s)] or found or [""])[0]


def _text(chapter: dict, matched: set[str]) -> dict | None:
    text = chapter_text(chapter)
    found = sentences(text)
    scored = [(len(marks_in(s, matched)), -i, i) for i, s in enumerate(found)]
    best = max(scored, default=(0, 0, 0))
    if not best[0]:
        return None
    passage = _with_next(found, best[2])
    shown, marks = clip(passage, marks_in(passage, matched))
    return _found("text", shown, chapter, marks)


def _found(kind: str, shown: str, chapter: dict | None, matches: list[list[int]]) -> dict:
    return {
        "kind": kind,
        "quote": shown,
        "chapter_id": chapter["id"] if chapter else None,
        "chapter_title": chapter["title"] if chapter else None,
        "matches": [[_js(shown, a), _js(shown, b)] for a, b in matches[:MAX_MATCHES]],
    }


def _js(text: str, at: int) -> int:
    """A character offset as the web page counts it (UTF-16), which differs past an emoji or the like."""
    return len(text[:at].encode("utf-16-le")) // 2


def explain(
    book: dict,
    chapter: dict,
    matched: set[str],
    *,
    fact_phrases: list[tuple[str, str]] = (),
    concepts: dict[str, list[tuple[str, int]]] | None = None,
) -> dict:
    """How a word-match result came up, as the page shows it: `{"kind", "quote", "chapter_id", "chapter_title",
    "matches"}`. `chapter` is the one that scored best; `fact_phrases` the book's facts (facts.phrases) and `concepts`
    the shelf's search concepts by chapter id."""
    # The words may be in another chapter than the one that scored best through a concept: the text still wins.
    chapters = [chapter] + [c for c in book.get("chapters", []) if c["id"] != chapter["id"]]
    for each in chapters:
        if found := _text(each, matched):
            return found
    best_fact = max(
        ((len(set(instant.terms(said)) & matched), phrase) for phrase, said in fact_phrases),
        default=(0, ""),
        key=lambda item: item[0],
    )
    if best_fact[0]:
        phrase = best_fact[1]
        return _found("fact", phrase, None, marks_in(phrase, matched))
    for each in chapters:
        for concept, number in (concepts or {}).get(each["id"], []):
            numbered = sentences(chapter_text(each))
            if set(instant.terms(concept)) & matched and 1 <= number <= len(numbered):
                return _found("concept", clip(numbered[number - 1])[0], each, [])
    return _found("concept", clip(good_sentence(chapter_text(chapter)))[0], chapter, [])


def unmatched(book: dict) -> dict | None:
    """A good sentence of the book's first chapter with text, for a hand dealt with nothing typed or by a name."""
    chapter = next((c for c in book.get("chapters", []) if chapter_text(c).strip()), None)
    if chapter is None:
        return None
    passage = good_sentence(chapter_text(chapter))
    found = sentences(chapter_text(chapter))
    if passage in found and len(passage) < SHORT_SENTENCE:
        passage = _with_next(found, found.index(passage))
    return _found("text", clip(passage)[0], chapter, [])
