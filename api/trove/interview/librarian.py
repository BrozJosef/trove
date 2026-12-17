"""The Librarian's red pencil: marks on the answer being typed (docs/archive/librarian-plan.md; mechanics from
docs/LIBRARIAN_SPEC.md). There is no notebook: since 2026-12-07 nothing keeps working out of sight, and
the next question is chosen by the question call alone (Josef).

Stateless over what it's given, like the engine. The service keeps the marks on the interview. Every line
the model writes is checked here, because a schema can't check lengths or substrings: a failure gets one
retry with the broken rules listed, and anything still broken is dropped. Nothing here reaches the book.
"""

import copy
import hashlib
import json
import re
import unicodedata
from typing import Literal

from anthropic import transform_schema
from pydantic import BaseModel, Field

from trove.ai.client import Claude, text_of
from trove.ai.prompts import load_prompt
from trove.interview import silence
from trove.interview.engine import Turn

# A cheap, quick model reads over the member's shoulder; Sonnet writes the questions and the book.
# Thinking stays on: off, the notes in Overdue got markedly less sharp and much rarer.
NOTES_MODEL = "claude-haiku-5-5"
NOTES_EFFORT = "low"
NOTES_MAX_TOKENS = 8000
# The look after Send has to land while the next question is still being written (about 3 s), so it
# doesn't think, has a small budget and drops what fails the checks instead of trying again.
QUICK_MAX_TOKENS = 1500
NOTE_CHARS = 32
# A line under or through words covers a phrase; a note or a margin question can sit on a whole sentence.
ANCHOR_WORDS = 8
SENTENCE_WORDS = 40
# Josef, 2026-12-08: each look writes at most one mark, and an answer holds up to ten, so longer writing keeps
# getting read.
MAX_MARKS_PER_ANSWER = 10
# When a look happens: a sentence has ended (or the member paused, which the client reports), there's
# enough new content, and the last look started at least LOOK_GAP_S ago.
NEW_WORDS = 4
NEW_CHARS = 25
LOOK_GAP_S = 5
# Cost controls.
MAX_CALLS_PER_ANSWER = 24
MAX_CALLS_PER_HOUR = 200
# The model sees this many earlier answers, newest last.
EARLIER_ANSWERS = 8

# The red pen's toolbox (Josef, 2026-12-08): the Librarian picks the combination; nothing says when to use
# which. Each stroke may carry a note; a `question` is its words above the anchor over a dotted underline; a
# `note` is an aside on a whole sentence with no stroke. No tick (Josef, 2026-12-08: dropped from the design).
Move = Literal["strike", "circle", "underline", "highlight", "question", "note"]
MOVES = frozenset(Move.__args__)
LINE_MOVES = frozenset({"strike", "circle", "underline", "highlight"})
# Written words with nothing drawn under them, so they need their words.
WORDED_MOVES = frozenset({"note", "question"})


class Mark(BaseModel):
    """A mark on the member's exact words: `anchor` is a substring of the answer, `occurrence` which
    one (1 is the first). The client places it only while the anchor still matches."""

    id: str
    move: Move
    anchor: str
    occurrence: int
    # The handwritten note above the anchor; a strike, circle or underline may go without one.
    note: str | None
    # A note that reaches back to an earlier answer: once per interview.
    callback: bool = False


# What the model returns. Ids and every check are added in code.


class _NewMark(BaseModel):
    move: Move
    anchor: str = Field(
        description="Words copied exactly from the answer: 1-4 for a circle, 1-8 for a strike, underline or highlight; up "
        "to a whole sentence for a note or a question."
    )
    occurrence: int = Field(1, description="Which occurrence of the anchor, 1 being the first.")
    note: str | None = Field(None, description="Lowercase, at most 32 characters.")
    callback: bool = Field(False, description="True if the note reaches back to an earlier answer.")


class _Notes(BaseModel):
    # First, so the model commits before it writes anything (Josef, 2026-12-08).
    opening: bool = Field(
        description="Whether this look has something new worth a reaction. If not, leave `mark` null."
    )
    keep_marks: list[str] = Field(description="Ids of current marks that still fit.")
    mark: _NewMark | None = Field(None, description="At most one new mark per look.")


class Notes(BaseModel):
    """The result of one look at the answer. `marks` is the full set that should show for this answer
    once it's applied; the service works out what the client keeps, adds and erases."""

    silent: bool
    marks: list[Mark]
    added_marks: list[Mark]


# Ids are stable hashes, so the same mark keeps its id across repeated calls.


def _hash(*parts: object) -> str:
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()[:16]


def mark_id(move: str, anchor: str, occurrence: int) -> str:
    return f"m_{_hash(move, anchor.casefold(), occurrence)}"


def anchor_limit(move: str) -> int:
    return ANCHOR_WORDS if move in LINE_MOVES else SENTENCE_WORDS


# Text helpers.

_PUNCT = str.maketrans(
    {"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-"}
)


def _fold(text: str) -> str:
    return re.sub(r"\s+", " ", text.translate(_PUNCT)).strip().casefold()


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9][a-z0-9'-]*", _fold(text))


def occurrences(text: str, anchor: str) -> int:
    """Whole-word occurrences of `anchor` in `text`, ignoring case and curly punctuation."""
    needle = _fold(anchor)
    if not needle:
        return 0
    # "van" is in "the van's battery": a possessive still counts, a contraction ("don" in "don't") doesn't.
    return len(re.findall(rf"(?<![\w']){re.escape(needle)}(?!\w)(?!'(?!s\b)\w)", _fold(text)))


def anchor_holds(text: str, anchor: str, occurrence: int, limit: int = ANCHOR_WORDS) -> bool:
    return 1 <= len(_words(anchor)) <= limit and 1 <= occurrence <= occurrences(text, anchor)


def word_count(text: str) -> int:
    return len(text.split())


def _sentences_ended(text: str) -> int:
    # A line break ends a sentence too, for those who don't punctuate.
    return len(re.findall(r"[.!?](?=\s|$)|\n", text))


def new_content(seen: str, text: str) -> tuple[int, int]:
    """Words in `text` not among the words already read in `seen`, and their characters: "hello. hello."
    adds nothing after the first, and text pasted again adds nothing at all."""
    known = set(_words(seen))
    fresh = {w for w in _words(text) if w not in known}
    return len(fresh), sum(len(w) for w in fresh)


def nothing_to_read(previous: str, text: str, *, paused: bool = False) -> bool:
    """The no-model shortcut (Josef, 2026-12-08). A look needs a trigger, a sentence ended since the last
    look or a pause the client reports, and enough new content: NEW_WORDS new words or NEW_CHARS of them."""
    if _fold(previous) == _fold(text):
        return True
    ended = _sentences_ended(text) > _sentences_ended(previous) or (
        text.rstrip().endswith((".", "!", "?")) and not previous.rstrip().endswith((".", "!", "?"))
    )
    words, chars = new_content(previous, text)
    return not ((ended or paused) and (words >= NEW_WORDS or chars >= NEW_CHARS))


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]


# The checks on every line the Librarian writes: the product facts and the format, nothing of taste
# (Josef, 2026-12-08: the model's own judgment, not a stack of filters, keeps the pen kind).

_LEET = str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s"})
_CONTACT = [
    re.compile(r"(?:\+?\d[\s().-]*){7,}"),  # phone numbers
    re.compile(
        r"[\w.+-]+\s*(?:@|\(at\)|\[at\]|\s+at\s+)\s*[\w-]+\s*(?:\.|\(dot\)|\[dot\]|\s+dot\s+)\s*[a-z]{2,}",
        re.I,
    ),
    re.compile(r"https?://|www\.", re.I),
    re.compile(r"\b[\w-]+\.(?:com|org|net|edu|io|co|me|app|dev|ai|gg|ly|us|uk)\b", re.I),
    re.compile(r"(?<![\w.])@\w{2,}"),
]


def _deleet(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    # "j o h n" is a word spelled out to slip past a filter.
    plain = re.sub(r"\b(?:\w ){3,}\w\b", lambda m: m.group(0).replace(" ", ""), plain)
    return plain.translate(_LEET)


def line_problems(line: str, *, limit: int, member_text: str) -> list[str]:
    """Why a line the Librarian wrote breaks the rules. `member_text` is everything the member has
    said, for the capitals only they may bring up (a name of a place, a language)."""
    problems = []
    text = line.strip()
    if not text:
        return ["it's empty"]
    if len(text) > limit:
        problems.append(f"it's {len(text)} characters, and the limit is {limit}")
    for pattern in _CONTACT:
        if pattern.search(text) or pattern.search(_deleet(text)):
            problems.append("it has contact details, a link or a handle")
            break
    capitals = [
        w for w in re.findall(r"\b[A-Z][\w'-]*", text) if w not in ("I", "I'm", "I'd", "I've", "I'll")
    ]
    if any(not re.search(rf"\b{re.escape(w)}\b", member_text) for w in capitals):
        problems.append("it isn't lowercase")
    return problems


def mark_problems(mark: _NewMark, *, answer: str, member_text: str) -> list[str]:
    problems = []
    limit = anchor_limit(mark.move)
    if not anchor_holds(answer, mark.anchor, mark.occurrence, limit):
        problems.append(
            f"the anchor {mark.anchor!r} isn't 1-{limit} whole words of the answer at that occurrence"
        )
    if mark.move in WORDED_MOVES and not (mark.note or "").strip():
        problems.append(f"a {mark.move} needs its words")
    if mark.note:
        problems += line_problems(mark.note, limit=NOTE_CHARS, member_text=member_text)
    return problems


# The call.


class Context(BaseModel):
    """What the service hands over for one look at the answer."""

    question: str
    question_number: int
    # "the interview" or "a round of adding to their book".
    setting: str
    earlier: list[Turn]
    # Turn numbers of earlier answers that were silent: they're masked, never sent.
    silent_turns: list[int]
    answer: str
    pasted: bool
    # The marks still showing on the answer. A mark whose words the member changed is gone (Josef,
    # 2026-12-07: they addressed it); each look reads the text fresh, with no memory of it.
    marks: list[Mark]
    # Whether the interview's one callback to an earlier answer has been written.
    callback_used: bool = False
    # The member is dictating (Josef, 2026-12-08): speech recognition slips are typos, not writing.
    dictated: bool = False


def _earlier_block(context: Context) -> str:
    first = max(1, len(context.earlier) - EARLIER_ANSWERS + 1)
    lines = []
    for number, turn in enumerate(context.earlier, start=1):
        if number < first:
            continue
        answer = silence.MASKED if number in context.silent_turns else (turn.answer.strip() or "(skipped)")
        lines.append(f"Q{number}: {turn.question}\nA{number}: {answer}\n")
    return "\n".join(lines)


def _prefix(context: Context) -> str:
    """The part that stays the same for every look at one answer, so it's read from the cache."""
    return (
        f"<situation>\nThis is {context.setting}, answer number {context.question_number}.\n</situation>\n\n"
        f"<earlier_answers>\n{_earlier_block(context) or '(none yet)'}</earlier_answers>\n\n"
        f"<question>Q{context.question_number}: {context.question}</question>\n"
    )


def _reactions(marks: list[Mark]) -> int:
    return len(marks)


def _now(context: Context) -> str:
    marks = [m.model_dump(exclude_defaults=True) for m in context.marks]
    room = MAX_MARKS_PER_ANSWER - _reactions(context.marks)
    counts = f"Marks on this answer: {_reactions(context.marks)} of {MAX_MARKS_PER_ANSWER}."
    callback = " Your callback to an earlier answer is used." if context.callback_used else ""
    pasted = "\nThe member pasted some of this text." if context.pasted else ""
    if context.dictated:
        pasted += (
            "\nThe member is dictating this answer. Speech recognition sometimes hears a word wrong: that's "
            "the machine's slip, not their writing, so you read past it from the context, as anyone would."
        )
    return (
        f"<current_marks>\n{json.dumps(marks, indent=1, ensure_ascii=False)}\n</current_marks>\n\n"
        f"<counts>{counts}{' No room for new marks.' if room <= 0 else ''}{callback}{pasted}</counts>\n\n"
        f"<answer>\n{context.answer}\n</answer>"
    )


def _member_text(context: Context) -> str:
    said = [
        t.answer
        for n, t in enumerate(context.earlier, start=1)
        if n not in context.silent_turns and t.answer.strip()
    ]
    return " ".join([*said, context.answer])


def on_notes_model(claude: Claude) -> Claude:
    """The same client, with whatever guards it, on the notes model. The scripted stand-in is kept."""
    if not hasattr(claude, "request"):
        return claude
    notes = copy.copy(claude)
    notes.model = NOTES_MODEL
    return notes


async def _ask(
    claude: Claude, messages: list[dict], effort: str = NOTES_EFFORT, *, quick: bool = False
) -> tuple[_Notes, str]:
    response = await claude.create(
        max_tokens=QUICK_MAX_TOKENS if quick else NOTES_MAX_TOKENS,
        # Cached across every answer of every interview.
        system=[
            {"type": "text", "text": load_prompt("interview/notes"), "cache_control": {"type": "ephemeral"}}
        ],
        thinking={"type": "disabled"} if quick else {"type": "adaptive"},
        output_config={
            "effort": effort,
            "format": {"type": "json_schema", "schema": transform_schema(_Notes)},
        },
        messages=messages,
    )
    raw = text_of(response)
    return _Notes.model_validate_json(raw), raw


def _trimmed(anchor: str, limit: int) -> str:
    return " ".join(anchor.split()[:limit]).rstrip(",;:.!?")


def _trim_anchors(raw: _Notes, context: Context) -> _Notes:
    """Cut an anchor that runs past its limit to its first words, when those still point at the same words:
    the line is usually fine, and without this the look after Send, which has no retry, loses it."""
    marks = []
    for mark in [raw.mark] if raw.mark else []:
        limit = anchor_limit(mark.move)
        short = _trimmed(mark.anchor, limit)
        # Only when the shorter words occur as often as the longer ones, so the occurrence still counts
        # to the same place.
        if word_count(mark.anchor) > limit and occurrences(context.answer, short) == occurrences(
            context.answer, mark.anchor
        ):
            mark = mark.model_copy(update={"anchor": short})
        marks.append(mark)
    return raw.model_copy(update={"mark": marks[0] if marks else None})


def _problems(raw: _Notes, context: Context) -> list[str]:
    """Every broken rule, for the one retry."""
    member = _member_text(context)
    listed = []
    if raw.mark:
        listed += mark_problems(raw.mark, answer=context.answer, member_text=member)
        if context.callback_used and raw.mark.callback:
            listed.append("the interview's one callback to an earlier answer is already used")
    return listed


async def look(claude: Claude, context: Context, *, effort: str = NOTES_EFFORT, quick: bool = False) -> Notes:
    """One look at the answer as it stands: which marks to keep and add. Raises like the
    engine (ClaudeRefused, SDK errors, ValueError); the service degrades to keeping everything.
    `quick` is the look after Send: no thinking and no retry, so it lands during the question wait."""
    messages = [
        {
            "role": "user",
            "content": [
                {"type": "text", "text": _prefix(context), "cache_control": {"type": "ephemeral"}},
                {"type": "text", "text": _now(context)},
            ],
        }
    ]
    raw, text = await _ask(claude, messages, effort, quick=quick)
    raw = _trim_anchors(raw, context)
    if not quick and raw.opening and (problems := _problems(raw, context)):
        retry = [
            *messages,
            {"role": "assistant", "content": text},
            {
                "role": "user",
                "content": load_prompt("interview/notes_retry") + "\n\n- " + "\n- ".join(problems),
            },
        ]
        raw, _ = await _ask(claude, retry, effort)
    return _apply(raw, context)


def _apply(raw: _Notes, context: Context) -> Notes:
    """Keep only what passes every check and fits every cap. The Librarian no longer declares an answer
    silent itself: with nothing worth a reaction it simply writes nothing (Josef, 2026-12-08)."""
    member = _member_text(context)
    keep = set(raw.keep_marks)
    marks = [m for m in context.marks if m.id in keep and mark_holds(m, context.answer)]
    callback_used = context.callback_used
    added_marks = []
    for new in [raw.mark] if raw.opening and raw.mark else []:
        if _reactions(marks) >= MAX_MARKS_PER_ANSWER:
            continue
        if mark_problems(new, answer=context.answer, member_text=member):
            continue
        if new.callback and callback_used:
            continue
        mark = Mark(
            id=mark_id(new.move, new.anchor, new.occurrence),
            move=new.move,
            anchor=new.anchor.strip(),
            occurrence=new.occurrence,
            note=new.note.strip() if new.note and new.note.strip() else None,
            callback=new.callback,
        )
        if any(m.id == mark.id for m in marks):
            continue
        marks.append(mark)
        added_marks.append(mark)
        callback_used = callback_used or mark.callback

    return Notes(silent=False, marks=marks, added_marks=added_marks)


# Keeping marks true to the text as it changes, with no model call.


def stored_marks(saved: list[dict]) -> list[Mark]:
    """Marks as saved on an interview. The back-cover line was dropped (Josef, 2026-12-07); interviews from
    before still hold some, and they simply stop showing. The old running-bit circle comes back as a plain
    circle."""
    return [Mark.model_validate(m) for m in saved if m.get("move") in MOVES]


def mark_holds(mark: Mark, text: str) -> bool:
    return anchor_holds(text, mark.anchor, mark.occurrence, anchor_limit(mark.move))


def marks_that_hold(marks: list[Mark], text: str) -> list[Mark]:
    return [m for m in marks if mark_holds(m, text)]
