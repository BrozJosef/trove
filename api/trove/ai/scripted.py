"""A stand-in for Claude for walking through the app: AI_MODE=scripted. No key, no cost.

It has the same `create` as the real client and picks a reply by which prompt is the system prompt.
The questions and chapters come from a real saved interview (the eval persona Theo). Paste the
answers in THEO_ANSWERS and the book reads true. Type anything else and the chapters keep Theo's
titles and summaries but quote what you typed, because quotes must be verbatim from your answers
or the engine drops them.

Answering `qc:fail-next`, `qc:fail-book` or `qc:thin-pool` walks a failure or a thin pool (see below).

A later round of adding has four questions. Its answers become one new chapter and one improved one,
and a round whose answers are all under six words earns no changes, so that case can be walked too.
"""

import asyncio
import json
import re
from collections.abc import AsyncIterator
from typing import NamedTuple
from urllib.parse import urlparse
from uuid import uuid4

from anthropic.types.beta import BetaMessage, BetaTextBlock, BetaUsage

from trove.ai.prompts import prompt_name

DEV_ENVIRONMENTS = {"development", "dev", "local", "test"}
LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
# Sweep this many questions, then Dig, then Shape once this many are answered.
SWEEP_QUESTIONS = 3
SHAPE_AFTER_ANSWERS = 7
# The book steps take longer than a question, as the real ones do.
BOOK_STEP_SLOWER = 2
# The Librarian's search answers faster than a question: a short wait, then its reply in pieces, so picks
# arrive one by one about a quarter of a second apart (at the default 1.5 s delay).
LIBRARIAN_WAIT = 0.4
STREAM_PIECE = 40
STREAM_PIECE_DELAY = 0.02
# A quote needs this many words, or the engine drops it.
QUOTE_WORDS = 5


def scripted_refusal(settings) -> str | None:
    """Why canned replies can't run here, or None when they can (or aren't asked for)."""
    if settings.ai_mode != "scripted":
        return None
    if settings.environment.lower() not in DEV_ENVIRONMENTS:
        return f"AI_MODE=scripted is for development, not ENVIRONMENT={settings.environment}."
    for url in (settings.frontend_url, settings.api_url):
        if urlparse(url).hostname not in LOCAL_HOSTS:
            return f"AI_MODE=scripted only runs on local URLs, not {url}."
    if not settings.mongodb_database.startswith("trove_dev"):
        return f"AI_MODE=scripted only runs on a trove_dev database, not {settings.mongodb_database}."
    return None


def ensure_scripted_allowed(settings) -> None:
    """Raise unless this is plainly a developer's machine. Canned replies must never reach a member."""
    if refusal := scripted_refusal(settings):
        raise RuntimeError(refusal)


class Asked(NamedTuple):
    question: str
    topic: str


QUESTIONS = [
    Asked(
        "What are you studying or working on these days, and what part of it takes up most of your week?",
        "what you're studying or working on right now",
    ),
    Asked(
        "Before you got to campus, what's something you built or fixed that nobody had asked you to touch?",
        "the jammed printer on your floor",
    ),
    Asked(
        "Before campus, was there a job, team, or family situation where people kept handing you the "
        "problem nobody else wanted, and what was it?",
        "the bed frame and printer on your floor",
    ),
    Asked(
        "On a busy night at the fry stand, when the line backed up, what did you do to get it moving again?",
        "the fry stand line at the county fair",
    ),
    Asked(
        "When you split the fry stand line into an order taker and a fryer, who pushed back on it, and what "
        "did they say?",
        "the fry stand line you split in two",
    ),
    Asked(
        "In the creek project for AP Environmental Science, what was the first measurement or step that "
        "didn't go the way you planned, and what did you change?",
        "the creek project",
    ),
    Asked(
        "When you first looked at the guy's bed frame down the hall, what was wrong with it, and what did "
        "you check before you picked up a tool?",
        "the wobbly bed frame down the hall",
    ),
    Asked(
        "What was the last printer you got working on your floor, and how did it end up on your desk?",
        "the printers you fix on your floor",
    ),
    Asked(
        "What was the plan for the creek samples before the 7am Tuesday routine?",
        "the creek project's nitrate readings",
    ),
    Asked(
        "The jammed printer had paper behind the roller, but what did you check first before you opened it up?",
        "the jammed floor printer",
    ),
    Asked(
        "Your mom came around after one night of you running it that way. If a kid at that window watched "
        "the line back up next summer, what would you have them check first?",
        "the fry stand line you split at sixteen",
    ),
    Asked(
        "What did the blank sample catch that the nitrate numbers alone couldn't show you?",
        "the 7am Tuesday sampling routine",
    ),
]
# The thin-answer angle: other ground, and something concrete to stand on.
THIN_ANGLES = [
    Asked(
        "Forget the big picture for a second. What's the last thing somebody asked you for help with, and "
        "what did you do first?",
        "the last time someone asked you for help",
    ),
    Asked(
        "When someone new does this for the first time, what do they usually get wrong?",
        "what people get wrong the first time",
    ),
    Asked(
        "Which repair on your floor has taken you the longest, and what did you try first that didn't work?",
        "the longest repair on your floor",
    ),
]
# More ground for a member who skips a lot, so a skipped question never comes back.
SPARE_QUESTIONS = [
    Asked(
        "How did people on your floor find out you'd fix things, before anyone asked you to?",
        "how people on your floor found you",
    ),
    Asked(
        "When someone on your floor brings you something broken, what do they usually get wrong before they ask you?",
        "what people bring you",
    ),
    Asked(
        "On the creek project, which part of the sampling ended up being yours to handle, and how did that get decided?",
        "your part in the creek project",
    ),
    Asked(
        "What made biology the one you kept coming back to, and was there a point where you almost went another way?",
        "choosing biology",
    ),
    Asked(
        "What was the first thing someone asked you for that you said no to or passed on to someone else?",
        "what you pass on",
    ),
]
LAST_RESORT = Asked(
    "What's one more thing you've worked out that most people haven't?", "what you've worked out"
)

# Paste these, in order, for a book that reads true: the first seven questions, then Shape.
THEO_ANSWERS = [
    "Honestly not a lot yet, I'm just a freshman. I'm probably going into biology, and most of my week is "
    "classes and figuring out the campus. I fix wobbly bed frames and printers on my floor sometimes, which "
    "takes more time than I'd expect.",
    "Honestly not much, I don't think I've really built anything. I guess in high school I did a creek "
    "project for AP Environmental Science, but that was just a class thing.",
    "Honestly my family has a fry stand at the county fair, and I worked there every summer. I guess I was "
    "the one who always got stuck with the line when it backed up, but that's just what happens when you're "
    "the kid working the fair.",
    "Honestly not a lot at first, I just tried to keep up with whoever was at the window. But when I was "
    "about 16 I noticed the fryer person was stopping every time they had to take an order and make change, "
    "so I changed it so one person walks down the line taking orders and money and writes the order on the "
    "paper boat. Then the fryer only has to cook. Waits went from around 25 minutes to under 10, which was a "
    "big deal for us, but it's not really a big thing.",
    "Honestly I don't think anyone really pushed back that much. My mom was the one running the fryer, and "
    "she was skeptical at first, so I just showed her by doing it for a night. After that she didn't really "
    "argue.",
    "Honestly the first couple months of nitrate readings were pretty useless. We were sampling at different "
    "times of day, and some of the samples were taken right after rain, so the numbers jumped around and "
    "didn't mean much. We changed it so we always went to the same spot at 7am every Tuesday, kept a log of "
    "rain, and ran a blank sample each time.",
    "Honestly it was mostly the bolts on one side. The frame would rock when he moved, so I checked whether "
    "the slats were sitting right first, then tightened the bolts by hand before grabbing anything. It was "
    "pretty simple, nothing special.",
]
THEO_LINK = (
    "What does splitting the fry stand line have in common with the 7am Tuesday creek samples, if anything?"
)
LINK = "Which two things you've told me feel like the same move to you, if any?"
TITLES = [
    {
        "title": "Check the slats first",
        "why": "You checked whether the slats sat right before grabbing a tool, and tightened the bolts by hand first.",
    },
    {
        "title": "The fryer only cooks",
        "why": "Once order-taking moved down the line, you said waits went from around 25 minutes to under 10.",
    },
    {
        "title": "Stuck with the line",
        "why": "You were the kid who always got stuck with the line when it backed up at the county fair.",
    },
]
POOL = [
    {
        "title": "Splitting a fry line between two jobs",
        "text": "I was keeping up with the window until I saw the fryer person stopping to take orders and "
        "make change. I had one person walk the line taking orders and money, writing each on the paper boat, "
        "so the fryer only cooked. Waits went from around 25 minutes to under 10.",
        "quotes": [
            "I noticed the fryer person was stopping every time they had to take an order and make change",
            "Waits went from around 25 minutes to under 10",
        ],
    },
    {
        "title": "Checking the simple things before the tools",
        "text": "When a bed frame rocked, I checked whether the slats were sitting right, then tightened the "
        "bolts by hand before grabbing a tool. A jammed printer got the same order: tray seated, jam light, "
        "then the back panel.",
        "quotes": [
            "I checked whether the slats were sitting right first, then tightened the bolts by hand before grabbing anything",
            "I just checked whether the paper tray was seated right and whether there was a jam light on",
        ],
    },
    {
        "title": "Why the creek numbers jumped after rain",
        "text": "The first couple months of nitrate readings were pretty useless, since we sampled at "
        "different times of day and some samples came right after rain. We changed it so we always went to "
        "the same spot at 7am every Tuesday, kept a log of rain, and ran a blank sample each time.",
        "quotes": [
            "We were sampling at different times of day, and some of the samples were taken right after rain, "
            "so the numbers jumped around and didn't mean much",
            "We changed it so we always went to the same spot at 7am every Tuesday, kept a log of rain, and "
            "ran a blank sample each time",
        ],
    },
    {
        "title": "Stuck with the line at the county fair",
        "text": "My family has a fry stand at the county fair, and I worked there every summer. I was usually "
        "the one who got stuck with the line when it backed up.",
        "quotes": [
            "my family has a fry stand at the county fair, and I worked there every summer",
            "I guess I was the one who always got stuck with the line when it backed up",
        ],
    },
    {
        "title": "Running it one night for my mom",
        "text": "My mom was running the fryer and was skeptical of the change, so I showed her by doing it for "
        "one night. After that she didn't really argue.",
        "quotes": [
            "My mom was the one running the fryer, and she was skeptical at first, so I just showed her by doing it for a night",
        ],
    },
]
DRAFT_BLURB = (
    "I worked my family's fry stand at the county fair every summer, and I noticed the fryer kept stopping to take "
    "orders. One person walking the line taking orders and money cut waits from around 25 minutes to under 10. On "
    "my floor I fix bed frames and printers, checking the simple things before I reach for a tool. If you're trying "
    "to get a line moving, I can tell you what I'd watch for first."
)
FINISHED_BLURB = (
    "I fix wobbly bed frames and printers on my floor, and I check the simple things before reaching for a tool: "
    "whether the slats sit right, whether the tray is seated, whether the jam light is on. On my family's fry stand "
    "at the county fair, I found that the fryer was where the time went, and splitting order-taking from frying cut "
    "waits from around 25 minutes to under 10. If you're trying to get something moving again and don't know where "
    "to start, I can tell you where I'd look first."
)
REMOVED_BLURB = (
    "Early nitrate readings from a creek jumped around because we sampled at random times, some right after rain. "
    "We settled on 7am Tuesdays at one spot, a rain log, and a blank sample each time. At my family's county fair "
    "fry stand, I was usually stuck with the line until I had one person take orders and money, so the fryer only "
    "cooked, and waits fell from about 25 minutes to under 10. If you're trying to get a line moving, I can tell you "
    "what to watch first."
)

_TURN = re.compile(
    r"^Q\d+ \[(\w+)\]: (.*?)\nA\d+: (.*?)(?=\n+Q\d+ \[|\n*</interview>|\n*</new_round>)",
    re.DOTALL | re.MULTILINE,
)
SKIPPED = "(skipped)"
# A question the member is still answering, in the transcript of a question written ahead (engine.BEING_ANSWERED).
BEING_ANSWERED = "(being answered now)"


class ParsedTurn(NamedTuple):
    phase: str
    question: str
    answer: str


def _text_of(content: str | list[dict]) -> str:
    return content if isinstance(content, str) else "".join(block["text"] for block in content)


def _turns(text: str) -> list[ParsedTurn]:
    return [ParsedTurn(*match) for match in _TURN.findall(text)]


def _answers(turns: list[ParsedTurn]) -> list[str]:
    """What the member actually said, without the skips."""
    return [turn.answer.strip() for turn in turns if turn.answer.strip() not in (SKIPPED, BEING_ANSWERED)]


def _first_sentence(answer: str) -> str:
    """The first sentence long enough to count as a quote, or else the whole answer."""
    sentences = re.split(r"(?<=[.!?])\s+", answer.strip())
    return next((sentence for sentence in sentences if len(sentence.split()) >= QUOTE_WORDS), answer.strip())


def _grounded_chapters(text: str) -> list[dict]:
    """Theo's chapters, with quotes that are verbatim from this member's answers whatever they typed."""
    answers = [answer for answer in _answers(_turns(text)) if len(answer.split()) >= QUOTE_WORDS]
    said = " ".join(answers).casefold()
    chapters = []
    for number, chapter in enumerate(POOL):
        quotes = [quote for quote in chapter["quotes"] if quote.casefold() in said]
        if not quotes and answers:
            quotes = [_first_sentence(answers[number % len(answers)])]
        chapters.append({**chapter, "quotes": quotes})
    return chapters


def _next_question(turns: list[ParsedTurn], thin: bool) -> Asked:
    asked = {turn.question for turn in turns}
    order = (
        [*THIN_ANGLES, *QUESTIONS, *SPARE_QUESTIONS] if thin else [*QUESTIONS, *SPARE_QUESTIONS, *THIN_ANGLES]
    )
    return next((option for option in order if option.question not in asked), LAST_RESORT)


def _threads(text: str, topic: str) -> list[dict]:
    """Theo's chapters as threads, each on the member's own words, so the engine's check that the material
    holds a book passes when the answers would make one, and only then."""
    grounded = [
        {"thread": chapter["title"], "has_moment": True, "missing": "Nothing.", "quote": chapter["quotes"][0]}
        for chapter in _grounded_chapters(text)
        if chapter["quotes"]
    ]
    return grounded or [{"thread": topic, "has_moment": False, "missing": "A specific moment.", "quote": ""}]


def _plan(text: str, phase: str, question: str, topic: str, *, ready: bool = False) -> dict:
    return {
        "threads": _threads(text, topic),
        "breadth": [{"name": topic, "kind": "area", "note": "What the question is about."}],
        "area": topic,
        "phase": phase,
        "question": question,
        "topic": topic,
        "ready_for_reveal": ready,
    }


def _interviewer(text: str) -> dict:
    turns = _turns(text)
    if "can't yet make three distinct chapters" in text or "Not a book yet" in text:
        question, topic = _next_question(turns, thin=True)
        return _plan(text, "dig", question, topic)
    if turns and turns[-1].phase == "shape":
        return _plan(text, "shape", "Thanks, I have enough to start your book.", "your book", ready=True)
    answers = _answers(turns)
    if len(answers) >= SHAPE_AFTER_ANSWERS:
        # Shape asks about a link between two threads, and never plays the answers back.
        link = THEO_LINK if "fry stand" in " ".join(answers).casefold() else LINK
        return _plan(text, "shape", link, "what links your stories")
    # Answers ran thin, or the member is skipping: the next question comes from other ground.
    thin = "Answers are running thin" in text
    question, topic = _next_question(turns, thin)
    return _plan(text, "sweep" if len(turns) < SWEEP_QUESTIONS else "dig", question, topic)


def _draft(text: str) -> dict:
    # THIN_POOL thins only the pool, after the titles have passed: a shorter book of two chapters.
    pool = _grounded_chapters(text)
    return {"pool": pool[:2] if THIN_POOL in text else pool, "blurb": DRAFT_BLURB}


def _titles(text: str) -> dict:
    material = [
        {"conversation": chapter["title"], "quote": chapter["quotes"][0]}
        for chapter in _grounded_chapters(text)
        if chapter["quotes"]
    ]
    return {"material": material, "titles": TITLES}


def _finish(text: str) -> dict:
    pool = json.loads(re.search(r"<pool>\n(.*?)\n</pool>", text, re.DOTALL).group(1))
    chapters = [{"pool_id": c["pool_id"], "title": c["title"], "text": c["text"]} for c in pool[:4]]
    return {"chapters": chapters, "blurb": FINISHED_BLURB}


def _book_chapters(text: str) -> list[dict]:
    return json.loads(re.search(r"<book_chapters>\n(.*?)\n</book_chapters>", text, re.DOTALL).group(1))


def _blurb(_text: str) -> dict:
    return {"blurb": REMOVED_BLURB}


ADDING_QUESTIONS = [
    Asked(
        "The book has the fry stand line but not who ran it after you. When you left, what did the next person "
        "do differently?",
        "the fry stand line after you left",
    ),
    Asked(
        "Which of your floor repairs have you had to teach somebody else, and where did they get stuck?",
        "teaching someone a repair",
    ),
    Asked(
        "Since the creek project, when have you been the one to say a number couldn't be trusted yet?",
        "a number you didn't trust",
    ),
    Asked(
        "What's something you've changed your mind about since you first told me these stories?",
        "what you've changed your mind about",
    ),
]
ADDING_ROUND_ANSWERS = 4
# A round with only answers this short earns nothing, so "no changes" can be walked too.
THIN_ROUND_WORDS = 6
NEW_CHAPTER_TITLE = "What I'd only just worked out"


def _new_round_turns(text: str) -> list[ParsedTurn]:
    found = re.search(r"<new_round>\n(.*?</new_round>)", text, re.DOTALL)
    return _turns(found.group(1)) if found else []


def _adding(text: str) -> dict:
    new = _new_round_turns(text)
    answered = [turn for turn in new if turn.answer != SKIPPED]
    if len(answered) >= ADDING_ROUND_ANSWERS:
        return {"question": "", "topic": "what you've just added", "done": True}
    asked = {turn.question for turn in new}
    # A spark stands in for the next question, asked as the member's own version.
    sparks = re.search(r"<sparks>\n(.*?)\n</sparks>", text, re.DOTALL)
    spark = re.search(r"^- \[(.+?)\] (.+)$", sparks[1], re.MULTILINE) if sparks else None
    if spark:
        return {
            "question": f"You saved {spark[2]!r}. What's your own version? Tell me about one specific time.",
            "topic": "the one you said you have",
            "done": False,
            "spark_id": spark[1],
        }
    question, topic = next((q for q in ADDING_QUESTIONS if q.question not in asked), LAST_RESORT)
    return {"question": question, "topic": topic, "done": False}


def _revise(text: str) -> dict:
    answers = [t.answer.strip() for t in _new_round_turns(text) if t.answer != SKIPPED]
    answers = [answer for answer in answers if len(answer.split()) >= THIN_ROUND_WORDS]
    chapters = _book_chapters(text)
    room = int(re.search(r"<room>(\d+)</room>", text).group(1))
    changes = []
    if answers and room:
        quote = _first_sentence(answers[0])
        changes.append(
            {
                "kind": "new",
                "chapter_id": None,
                "title": NEW_CHAPTER_TITLE,
                "text": answers[0][:600],
                "quotes": [quote],
                "note": "Adds a chapter from what you just told me.",
                "position": None,
            }
        )
    remaining = answers[1:] if room else answers
    if remaining:
        chapter = chapters[0]
        quote = _first_sentence(remaining[0])
        changes.append(
            {
                "kind": "improve",
                "chapter_id": chapter["id"],
                "title": chapter["title"],
                "text": f"{chapter['text'][: 599 - len(quote)]} {quote}",
                "quotes": [quote],
                "note": "Adds what you just said to this chapter.",
                "position": None,
            }
        )
    return {"changes": changes, "blurb": FINISHED_BLURB}


def _between(text: str, tag: str) -> str:
    match = re.search(rf"<{tag}>\n?(.*?)\n?</{tag}>", text, re.S)
    return match.group(1) if match else ""


def _notes(text: str) -> dict:
    """A plain stand-in for the Librarian's red pencil: once an answer has a long enough word in it, an
    underline with a fixed note on it. Never sharp, always grounded."""
    answer = _between(text, "answer")
    words = [w for w in re.findall(r"[A-Za-z]{6,}", answer)]
    current = json.loads(_between(text, "current_marks") or "[]")
    reply = {
        "opening": bool(words) and not current,
        "keep_marks": [mark["id"] for mark in current],
        "mark": None,
    }
    if words and not current:
        word = max(words, key=len)
        reply["mark"] = {
            "move": "underline",
            "anchor": word,
            "occurrence": 1,
            "note": "a number would help.",
        }
    return reply


# Ask the Librarian: a plain word match over the shelf in the request, so --scripted-ai walks every state of
# Librarian search for free. Four needs ask the one question, one of each kind (and two of choose), with
# answers that name books on the sample shelf; a need that matches nothing gets the honest "nothing fits",
# with nearby searches. Answers: (label, token, books by title).
LIBRARIAN_QUESTIONS = [
    (
        ("start", "company", "startup", "business"),
        ("choose", "Start what, and how far along are you?", "start a company"),
        [
            ("Still an idea, and I hate pitching", "An idea", ["The Quiet Founder"]),
            (
                "For a cause, with grants to win",
                "For a cause",
                ["Money for Nonprofits", "Growing Food in the City"],
            ),
            ("Working for my father's company", "Family company", ["Small Town, Big Contracts"]),
        ],
    ),
    (
        ("behind", "lost", "stuck"),
        ("choose", "Behind on what, mostly?", "feeling behind"),
        [
            ("My research isn't going to plan", "Research", ["Lab Notebooks and Late Buses"]),
            ("I'm leaving the track I planned on", "Leaving a track", ["From Pre-Med to Product"]),
            ("Everyone else seems to know the words", "Out of my depth", ["The Accidental Data Scientist"]),
        ],
    ),
    (
        ("idea", "founder", "launch"),
        ("scale", "How far along are you?", "my idea"),
        [
            ("Just an idea, not started", "Just an idea", ["The Quiet Founder"]),
            ("Started on it, with a first hire", "Started", ["The Quiet Founder"]),
            (
                "Starting again after one failed",
                "Starting a second company after a failure",
                ["The Quiet Founder"],
            ),
        ],
    ),
    (
        ("nonprofit", "cause", "community"),
        ("any", "What would help most right now?", "a nonprofit"),
        [
            ("Writing grants", "Grants", ["Money for Nonprofits"]),
            ("Finding volunteers", "Volunteers", ["The Second Language Classroom"]),
            ("Getting neighbors involved", "Neighbors", ["Growing Food in the City"]),
        ],
    ),
]
LIBRARIAN_NEARBY = ["grant writing", "pitching", "night shifts", "leaving pre-med"]


def _shelf_reply(decision: str, *, picks=(), heading="", nearby=(), refine: dict | None = None) -> dict:
    # In the schema's order, so the reply streams the way the real one does: the refine block last.
    return {
        "decision": decision,
        "picks": list(picks),
        "heading": heading,
        "nearby": list(nearby),
        "refine": refine or {"question": "", "kind": "choose", "need_token": "", "options": []},
    }


def _librarian(text: str) -> dict:
    # Imported here: the discovery feature imports the AI client, which imports this module.
    from trove.discovery import instant

    shelf = json.loads(_between(text, "shelf") or "[]")
    need, reply = _between(text, "need"), _between(text, "reply")
    titles = {book["book"]: book["book_id"] for book in shelf}
    # A vague need gets its books and, after them, one question to tell them apart; a reply never does.
    refine = None
    if not reply and "<near_only/>" not in text:
        said = set(re.findall(r"[a-z]+", need.casefold()))
        for words, (kind, question, need_token), choices in LIBRARIAN_QUESTIONS:
            options = [
                {"label": label, "token": token, "book_ids": [titles[t] for t in named if t in titles]}
                for label, token, named in choices
            ]
            options = [option for option in options if option["book_ids"]]
            if len(options) >= 2 and len(need.split()) <= 8 and said & set(words):
                refine = {"question": question, "kind": kind, "need_token": need_token, "options": options}
                break
    books = [
        {
            "_id": book["book_id"],
            "title": book["book"],
            "chapters": [
                {"id": c["chapter_id"], "title": c["chapter"], "text": " ".join(c["sentences"].values())}
                for c in book["chapters"]
            ],
        }
        for book in shelf
    ]
    found = instant.Index(books).search(f"{need} {reply}", limit=3)
    # A chosen answer brings its book forward first, as the real Librarian's would.
    replied = {part.strip() for part in reply.split(";")}
    chosen = {
        titles.get(t)
        for _, _, choices in LIBRARIAN_QUESTIONS
        for label, _, named in choices
        if label in replied
        for t in named
    }
    # A chosen answer's books come first, each with its chapter nearest the words, even when the word match
    # alone wouldn't have found them.
    first = []
    for book in (b for b in books if b["_id"] in chosen):
        matched = instant.Index([book]).search(f"{need} {reply}", limit=1)
        first += matched or [{"book": book, "chapter": book["chapters"][0], "score": 1}]
    top = max((r["score"] for r in first + found), default=1)
    first = [{**r, "score": top} for r in first]
    found = (first + [r for r in found if r["book"]["_id"] not in chosen])[:3]
    if not found:
        return _shelf_reply("nothing", heading="Nothing on the shelf fits that yet.", nearby=LIBRARIAN_NEARBY)
    picks = []
    wanted = set(instant.terms(f"{need} {reply}"))
    for result in found:
        chapter = next(c for b in shelf for c in b["chapters"] if c["chapter_id"] == result["chapter"]["id"])
        lines = list(chapter["sentences"].items())
        number, _ = max(lines, key=lambda line: len(wanted & set(instant.terms(line[1]))))
        why = f"Wrote “{chapter['chapter']}” from having been there."
        fit = "exact" if not picks else "close" if result["score"] < found[0]["score"] / 2 else "exact"
        picks.append({"chapter_id": chapter["chapter_id"], "fit": fit, "sentence": int(number), "why": why})
    heading = "These authors have been somewhere close to this."
    return _shelf_reply("answer", picks=picks, heading=heading, refine=refine)


def _start(text: str) -> dict:
    """A checkout note's start, built only from the two books' own titles: nothing invented."""
    data = json.loads(text)
    chapters = data.get("author_chapters") or []
    if not chapters:
        return {"note": "", "chapter_id": None}
    # Asked again: the next chapter along.
    chapter = chapters[len(data.get("avoid") or []) % len(chapters)]
    mine = data.get("reader_book")
    lead = f"I wrote {mine['title']}, and " if mine else ""
    if data.get("last_time"):
        lead = "Since we last talked, " + lead
    note = (
        f"{lead}your chapter {chapter['title']} is the one I'd like to talk through. What would you do first?"
    )
    note = note[:1].upper() + note[1:]
    return {"note": note[:400], "chapter_id": chapter["id"]}


# Tags for the catalogue. Free local runs get a believable spread of shelf moments, the same each time, and
# every tag cites a real sentence so the checks keep it.
_CHAPTER = re.compile(r'<chapter id="([^"]+)">\nChapter title: (.*?)\n(.*?)</chapter>', re.S)
_SCRIPTED_MOMENTS = [
    "leaving-a-path",
    "first-job",
    "getting-buy-in",
    "handling-a-crisis",
    "nerves-and-pressure",
    "earning-trust",
    "learning-what-people-need",
    "fixing-a-broken-system",
    "money-decisions",
    "coming-back",
]


def _tagging(text: str) -> dict:
    chapters = []
    for chapter_id, title, body in _CHAPTER.findall(text):
        last = len(re.findall(r"^\d+\. ", body, re.M)) or 1
        moment = _SCRIPTED_MOMENTS[sum(map(ord, chapter_id)) % len(_SCRIPTED_MOMENTS)]
        chapters.append(
            {
                "chapter_id": chapter_id,
                "moment": [{"tag": moment, "fit": "exact", "sentence": 1}],
                "world": [{"tag": "campus-life", "fit": "close", "sentence": 1}],
                "takeaway": [{"tag": "how-to", "fit": "exact", "sentence": last}],
                "stage": [],
                "needs": [
                    {"text": f"someone curious about {title.lower()}", "sentences": [1]},
                    {"text": "someone facing the same thing for the first time", "sentences": [last]},
                ],
                "specifics": [],
                "proposed": [],
            }
        )
    return {"chapters": chapters}


def _concepts(text: str) -> dict:
    """Search concepts: each chapter's title words, as if they were other words for it."""
    chapters = re.findall(r'<chapter id="([^"]+)">\n([^\n]*)', text)
    return {
        "chapters": [
            {"chapter_id": chapter_id, "concepts": [{"text": title.casefold(), "sentence": 1}]}
            for chapter_id, title in chapters
        ]
    }


def _ahead_check(_text: str) -> dict:
    """A question written ahead always still fits: the code itself drops one after a short or unsure answer."""
    return {"fits": True, "reason": "A full answer that reached its end."}


def _fallback(_text: str) -> dict:
    """The look over the whole shelf when no word matched: the demo says nothing fits."""
    return {"decision": "nothing", "chapter": "", "fit": "close", "about": "", "why": "", "heading": ""}


def _facts(_text: str) -> dict:
    """Hidden search facts: the demo finds none, so search behaves as it does for a member who said nothing."""
    return {"schools": [], "phrases": []}


def _short(text: str, limit: int) -> str:
    """`text` cut back to whole words that fit `limit`."""
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",;:")


def _fit(text: str) -> dict:
    """A book's topics (books/lines.py): the first chapters' titles, cut to fit. Only if asked for."""
    chapters = re.findall(r'<chapter number="(\d+)">\nTitle: ([^\n]*)\n(.*?)\n</chapter>', text, re.S)
    asked = text.rsplit("Set:", 1)[-1]
    return {
        "topics": [_short(title, 24) for _number, title, _body in chapters[:3]] if "topics" in asked else []
    }


def _retitle(text: str) -> dict:
    """Chapter titles for old books (books/retitle.py): each keeps its title."""
    chapters = re.findall(r'<chapter number="(\d+)">\nTitle: ([^\n]*)\n(.*?)\n</chapter>', text, re.S)
    return {"chapters": [{"chapter": int(n), "title": title} for n, title, _body in chapters]}


REPLIES = {
    "discovery/ask": _librarian,
    "discovery/fallback": _fallback,
    "discovery/concepts": _concepts,
    "discovery/tagging": _tagging,
    "interview/notes": _notes,
    "interview/adding": _adding,
    "interview/revise": _revise,
    "interview/interviewer": _interviewer,
    "interview/ahead_check": _ahead_check,
    "interview/draft": _draft,
    "interview/titles": _titles,
    "interview/finish": _finish,
    "interview/blurb": _blurb,
    "interview/facts": _facts,
    "books/fit": _fit,
    "books/retitle": _retitle,
    "checkouts/start": _start,
}


# Answers that make the hard states walkable for free. Each is plain text in the transcript.
FAIL_NEXT = "qc:fail-next"  # the next question fails once
FAIL_BOOK = "qc:fail-book"  # each book step fails once
THIN_POOL = "qc:thin-pool"  # the draft finds two chapters: a shorter book
_failed_once: set[tuple[str, str]] = set()


def _triggered_failure(name: str, text: str, asking: bool) -> bool:
    """Fail once per step and transcript, so Try again then works."""
    turns = [*_turns(text), *_new_round_turns(text)]
    last_answer = turns[-1].answer.strip() if turns else ""
    wanted = last_answer == FAIL_NEXT if asking else FAIL_BOOK in text
    key = (name, text)
    if not wanted or key in _failed_once:
        return False
    _failed_once.add(key)
    return True


class ScriptedClaude:
    def __init__(self, delay_seconds: float = 0, model: str = "scripted"):
        self.model = model
        self.delay_seconds = delay_seconds

    async def _reply(self, params: dict) -> str:
        name = prompt_name(params.get("system"))
        if name not in REPLIES:
            raise ValueError(f"The scripted AI has no reply for the prompt {name!r}.")
        asking = name in ("interview/interviewer", "interview/adding", "interview/notes")
        wait = LIBRARIAN_WAIT if name == "discovery/ask" else 1 if asking else BOOK_STEP_SLOWER
        await asyncio.sleep(self.delay_seconds * wait)
        text = _text_of(params["messages"][-1]["content"])
        if _triggered_failure(name, text, asking):
            raise ValueError("A scripted failure, as asked for.")
        return json.dumps(REPLIES[name](text))

    async def create(self, **params) -> BetaMessage:
        return BetaMessage(
            id=f"msg_scripted_{uuid4().hex}",
            type="message",
            role="assistant",
            model=self.model,
            content=[BetaTextBlock(type="text", text=await self._reply(params))],
            stop_reason="end_turn",
            stop_sequence=None,
            usage=BetaUsage(input_tokens=0, output_tokens=0),
        )

    async def stream(self, **params) -> AsyncIterator[str]:
        """`create`, sent in small pieces the way a real stream arrives, so streamed answers are walkable."""
        reply = await self._reply(params)
        for start in range(0, len(reply), STREAM_PIECE):
            await asyncio.sleep(self.delay_seconds * STREAM_PIECE_DELAY)
            yield reply[start : start + STREAM_PIECE]
