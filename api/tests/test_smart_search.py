"""Instant search and the "Ask the Librarian" prototype (trove/discovery/instant.py and ask.py)."""

import json
from datetime import UTC, datetime

import pytest

from evals.search import CASES, _found, _instant
from tests.fakes import FakeClaude, text_message
from trove.ai.scripted import ScriptedClaude
from trove.books.samples import sample_documents
from trove.discovery import ask, instant
from trove.discovery.search import _open


@pytest.fixture(scope="module")
def books() -> list[dict]:
    return sample_documents(datetime.now(UTC))


@pytest.fixture(scope="module")
def index(books) -> instant.Index:
    return instant.Index(books)


def titles(results: list[dict]) -> list[str]:
    return [r["book"]["title"] for r in results]


def chapter(books: list[dict], book_title: str, chapter_title: str) -> tuple[dict, dict]:
    book = next(b for b in books if b["title"] == book_title)
    return book, next(c for c in book["chapters"] if c["title"] == chapter_title)


# Instant search.


def test_word_forms_meet():
    assert instant.stem("forecasting") == instant.stem("forecasts") == instant.stem("forecast")
    assert instant.stem("used") == instant.stem("uses")
    assert instant.stem("running") == instant.stem("run")


def test_joined_and_split_words_match(index):
    assert titles(index.search("premed"))[0] == "From Pre-Med to Product"
    assert titles(index.search("pre med"))[0] == "From Pre-Med to Product"


def test_a_typo_still_finds(index):
    assert titles(index.search("entrepeneur"))[0] == "The Quiet Founder"
    assert titles(index.search("fundrasing"))[0] == "Money for Nonprofits"


def test_a_synonym_finds_what_the_author_called_it(index):
    # The Quiet Founder never says "company owner"; it says founder and company.
    assert "The Quiet Founder" in titles(index.search("startup"))[:3]


def test_an_author_name_finds_their_book(index):
    assert titles(index.search("Hannah Brennan"))[0] == "Arguing for a Living"


def test_nothing_related_finds_nothing(index):
    assert index.search("deep sea diving certification") == []
    assert index.search("the and of") == []


def test_a_word_still_being_typed_matches_as_the_start_of_a_word(index):
    # QC 2026-12-07: "lea", "learnin" and "start a c" matched nothing, so the wheel emptied at every key.
    for typed in ["lea", "learnin", "learning to cod", "start a c", "start a com", "pre-m", "urban farmin"]:
        assert index.search(typed, typing=True), typed
    assert titles(index.search("pre-m", typing=True))[0] == "From Pre-Med to Product"
    assert titles(index.search("urban farmin", typing=True))[0] == "Growing Food in the City"


def test_a_finished_word_is_matched_whole_and_a_single_letter_waits(index):
    # After a space the word is done, and only whole words (with forms, typos and synonyms) match it.
    assert index.search("pre-m ", typing=True) != index.search("pre-m", typing=True)
    # One letter would match nearly everything, so it counts for nothing until it grows.
    assert titles(index.search("startup f", typing=True)) == titles(index.search("startup"))
    # Searches that aren't typing (the Librarian's) never treat a word as unfinished.
    assert index.search("urban farmin") != index.search("urban farmin", typing=True)


def test_a_query_still_on_its_way_says_so():
    # Common words ask for nothing, so "learning " finds no book; the hand says it is open, and the wheel holds.
    for typed in ("lea", "learning ", "learning to ", "how ", "how to ", "help ", "help with "):
        assert _open(typed), typed
    for typed in ("", "learning to code ", "start a company "):
        assert not _open(typed), typed


def test_each_book_appears_once_with_its_matching_sentence(index):
    results = index.search("urban farming")
    assert len(titles(results)) == len(set(titles(results)))
    assert results[0]["excerpt"] in " ".join(results[0]["chapter"]["text"].split())


def test_instant_search_holds_its_eval_score(index):
    # A guard, not a target: the synonym list was written with these cases in view (see smart-search.md).
    # Vague needs are the Librarian's job; word search isn't expected to read feelings.
    answered = [c for c in CASES if c["expect"] and c["kind"] not in ("vague", "near")]
    hits = sum(_found(c, _instant(index, c), 3, book_only=True) for c in answered)
    assert hits >= len(answered) - 2


# Ask the Librarian.


def say(
    decision="answer",
    *,
    picks=(),
    question="",
    options=(),
    heading="This author has been there.",
    kind="choose",
    need_token="",
    nearby=(),
):
    # In the schema's order, since the reply is read as it streams: the refine block last.
    reply = {"decision": decision, "picks": list(picks), "heading": heading, "nearby": list(nearby)}
    reply["refine"] = {"question": question, "kind": kind, "need_token": need_token, "options": list(options)}
    return text_message(json.dumps(reply))


def pick(
    books,
    book_title,
    chapter_title,
    sentence=1,
    why="Told their parents they were not applying.",
    fit="exact",
):
    found = chapter(books, book_title, chapter_title)[1]
    return {"chapter_id": found["id"], "fit": fit, "sentence": sentence, "why": why}


def book_id(books, title):
    return next(b["_id"] for b in books if b["title"] == title)


async def events(claude, books, need, **kwargs) -> list[dict]:
    return [event async for event in ask.librarian(claude, books, need, **kwargs)]


def of(found: list[dict], kind: str) -> list[dict]:
    return [e for e in found if e["type"] == kind]


async def test_an_answer_streams_its_decision_picks_and_heading_in_order(books):
    claude = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books,
                        "From Pre-Med to Product",
                        "Telling my parents I wasn't going to medical school",
                        sentence=2,
                    )
                ]
            )
        ]
    )
    found = await events(claude, books, "my parents want me to be a doctor")
    assert [e["type"] for e in found] == ["words", "decision", "pick", "heading", "done"]
    _, telling = chapter(
        books, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school"
    )
    assert of(found, "pick")[0]["sentence"] == ask.sentences(telling["text"])[1]
    assert of(found, "pick")[0]["chapter_title"] == "Telling my parents I wasn't going to medical school"
    assert found[-1] == {"type": "done", "decision": "answer", "rejected": 0, "failed": False}
    # The word match comes first, before any call; here it already finds the book.
    assert book_id(books, "From Pre-Med to Product") in found[0]["book_ids"]
    # The shelf is cached and the need comes after it, outside the cache.
    content = claude.requests[0]["messages"][0]["content"]
    assert content[0]["cache_control"] == {"type": "ephemeral"}
    assert "<need>" in content[1]["text"] and "cache_control" not in content[1]


class Streaming(FakeClaude):
    """Sends its reply a few characters at a time and counts what it has sent."""

    sent = 0

    async def stream(self, **params):
        text = (await FakeClaude.create(self, **params)).content[0].text
        for start in range(0, len(text), 7):
            self.sent = start + 7
            yield text[start : start + 7]


async def test_each_pick_is_sent_on_before_the_reply_has_finished(books):
    picks = [
        pick(books, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school"),
        pick(books, "Translating for My Parents", "Entering public health through a clinic front desk"),
    ]
    claude = Streaming([say(picks=picks)])
    total = len(claude.responses[0].content[0].text)
    when = []
    async for event in ask.librarian(claude, books, "my parents want me to be a doctor"):
        when.append((event["type"], claude.sent))
    # Up to three books, each sent on as soon as it's checked.
    assert [kind for kind, _ in when] == ["words", "decision", "pick", "pick", "heading", "done"]
    assert all(sent < total for kind, sent in when if kind in ("decision", "pick"))


@pytest.mark.parametrize(
    "bad",
    [
        {"sentence": 999},
        {"sentence": 0},
        {"why": ""},
        {"why": "x" * (ask.MAX_WHY + 1)},
        {"why": "She told her parents."},
        {"why": "Told his parents."},
        {"why": "Less relevant; omitted."},
    ],
)
async def test_a_pick_that_fails_a_check_is_dropped_and_none_left_is_nothing(books, bad):
    good = pick(books, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school")
    found = await events(
        FakeClaude([say(picks=[{**good, **bad}])]), books, "my parents want me to be a doctor"
    )
    assert of(found, "pick") == []
    assert found[-1]["decision"] == "nothing" and found[-1]["rejected"] == 1


async def test_an_exact_fit_leans_out_at_once_and_a_close_one_only_if_nothing_exact_came(books):
    claude = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books,
                        "From Pre-Med to Product",
                        "Telling my parents I wasn't going to medical school",
                        fit="close",
                    ),
                    pick(
                        books,
                        "Translating for My Parents",
                        "Entering public health through a clinic front desk",
                        fit="close",
                    ),
                    pick(
                        books, "The Quiet Founder", "Starting a second company after a failure", fit="stretch"
                    ),
                    pick(books, "From Pre-Med to Product", "Using clinical experience in health software"),
                ]
            )
        ]
    )
    found = await events(claude, books, "getting into health tech")
    # The exact chapter of a book wins over a close chapter of the same book listed before it.
    assert [e["chapter_title"] for e in of(found, "pick")] == ["Using clinical experience in health software"]
    assert found[-1]["rejected"] == 3
    close = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books,
                        "From Pre-Med to Product",
                        "Telling my parents I wasn't going to medical school",
                        fit="close",
                    )
                ]
            )
        ]
    )
    found = await events(close, books, "my parents want me to be a doctor")
    assert [e["type"] for e in found] == ["words", "decision", "pick", "heading", "done"]
    alone = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books, "The Quiet Founder", "Starting a second company after a failure", fit="stretch"
                    )
                ]
            )
        ]
    )
    assert (await events(alone, books, "start a company"))[-1]["decision"] == "nothing"


async def test_a_pronoun_the_chapter_uses_for_someone_else_may_stay(books):
    _, found = chapter(books, "Small Town, Big Contracts", "Working with my father in the family business")
    assert " him" in found["text"] and " his " in found["text"]
    kept = "Set terms with their father after treating him like a classmate."
    own = "Set terms with his father on the job site."
    for why, count in ((kept, 1), (own, 0)):
        claude = FakeClaude(
            [
                say(
                    picks=[
                        pick(
                            books,
                            "Small Town, Big Contracts",
                            "Working with my father in the family business",
                            why=why,
                        )
                    ]
                )
            ]
        )
        assert len(of(await events(claude, books, "working with my dad"), "pick")) == count


async def test_unknown_chapters_a_book_twice_and_a_fourth_pick_are_dropped(books):
    claude = FakeClaude(
        [
            say(
                picks=[
                    {"chapter_id": "made-up", "fit": "exact", "sentence": 1, "why": "Invented."},
                    pick(books, "The Quiet Founder", "Starting a second company after a failure"),
                    pick(books, "The Quiet Founder", "Shutting down my first company"),
                    pick(
                        books,
                        "From Pre-Med to Product",
                        "Telling my parents I wasn't going to medical school",
                    ),
                    pick(books, "Money for Nonprofits", "Writing grants after reading them for a foundation"),
                    pick(books, "Arguing for a Living", "Recovering from a lost case as a young attorney"),
                ]
            )
        ]
    )
    found = await events(claude, books, "starting over")
    # The made-up chapter, the second chapter of one book and the fourth book.
    assert len(of(found, "pick")) == ask.MAX_PICKS and found[-1]["rejected"] == 3
    assert len({e["book_id"] for e in of(found, "pick")}) == ask.MAX_PICKS


async def test_a_vague_need_gets_its_books_first_then_one_refine_question(books):
    founder, nonprofit = book_id(books, "The Quiet Founder"), book_id(books, "Money for Nonprofits")
    options = [
        {"label": "Still an idea, and I hate pitching", "book_ids": [founder, "made-up"]},
        {"label": "A grant for my neighborhood", "token": "Grants", "book_ids": [nonprofit]},
        {"label": "Nothing real", "book_ids": ["made-up"]},
        {"label": "The same book again", "book_ids": [founder]},
        {"label": "Deep sea diving", "book_ids": [book_id(books, "Arguing for a Living")]},
    ]
    claude = FakeClaude([say(picks=three_picks(books), question="Start what?", options=options)])
    found = await events(claude, books, "I want to start a company", row=[nonprofit])
    # One call, books first (Josef, 2026-12-10): the question comes after the picks and their heading, never instead.
    types = ["words", "decision", "pick", "pick", "pick", "heading", "refine", "done"]
    assert [e["type"] for e in found] == types
    assert len(claude.requests) == 1
    assert of(found, "refine")[0]["options"] == [
        {
            "label": "Still an idea, and I hate pitching",
            "token": "Still an idea, and I",
            "book_ids": [founder],
        },
        {"label": "A grant for my neighborhood", "token": "Grants", "book_ids": [nonprofit]},
    ]
    assert found[-1] == {"type": "done", "decision": "answer", "rejected": 3, "failed": False}


async def test_a_clear_need_has_no_refine_question(books):
    picked = [pick(books, "The Quiet Founder", "Starting a second company after a failure")]
    found = await events(FakeClaude([say(picks=picked)]), books, "I want to start a company")
    assert of(found, "refine") == [] and found[-1]["decision"] == "answer"


async def test_a_refine_question_with_one_choice_left_is_dropped_and_the_books_stay(books):
    options = [
        {"label": "Still an idea, and I hate pitching", "book_ids": [book_id(books, "The Quiet Founder")]}
    ]
    picked = [pick(books, "The Quiet Founder", "Starting a second company after a failure")]
    claude = FakeClaude([say(picks=picked, question="Start what?", options=options)])
    found = await events(claude, books, "a company")
    assert of(found, "refine") == [] and len(of(found, "pick")) == 1 and found[-1]["decision"] == "answer"
    assert len(claude.requests) == 1
    assert claude.requests[0]["output_config"]["format"]["schema"]["properties"]["decision"]["enum"] == [
        "answer",
        "nothing",
    ]


async def test_a_refine_question_without_books_is_never_sent(books):
    founder = book_id(books, "The Quiet Founder")
    options = [
        {"label": "Still an idea", "book_ids": [founder]},
        {"label": "Started on it", "book_ids": [founder]},
    ]
    # Nothing fits, so there are no books to tell apart; the looks next door find nothing either.
    claude = FakeClaude(
        [say("nothing", question="Start what?", options=options, kind="any"), say("nothing"), looked()]
    )
    found = await events(claude, books, "a company")
    assert of(found, "refine") == [] and found[-1]["decision"] == "nothing"


def test_option_counts_follow_the_kind_of_question(books):
    founder = book_id(books, "The Quiet Founder")
    labels = [
        "Just an idea, not started",
        "Started on it",
        "Starting a second company after a failure",
        "Pitching investors",
        "Hiring",
        "Idea",
    ]
    options = [{"label": label, "book_ids": [founder]} for label in labels]
    shelf = ask._Shelf(books)
    # A choose question can't offer one book twice, so one choice is left; a scale and a choose-any keep five.
    for kind, most in (("choose", 1), ("scale", 5), ("any", 5)):
        assert len(shelf.options(options, kind)) == most


def three_picks(books):
    return [
        pick(books, "The Quiet Founder", "Starting a second company after a failure"),
        pick(books, "From Pre-Med to Product", "Using clinical experience in health software"),
        pick(books, "Weather Is a Business", "Selling forecasts to unexpected customers"),
    ]


async def refined(books, options, row, kind="choose"):
    claude = FakeClaude([say(picks=three_picks(books), question="Start what?", options=options, kind=kind)])
    found = await events(claude, books, "I want to start a company", row=row)
    assert len(of(found, "pick")) == 3 and found[-1]["decision"] == "answer"
    return of(found, "refine")


def two_leads(books):
    return [
        {"label": "Pitching investors", "book_ids": [book_id(books, "The Quiet Founder")]},
        {"label": "A grant for my neighborhood", "book_ids": [book_id(books, "Money for Nonprofits")]},
    ]


# A refine question shows only when the need is vague, at least four books are on screen, and its answers lead to
# different books (Josef, 2026-12-11). On screen: the verified picks and the word match's row, each counted once.
async def test_three_books_on_screen_is_no_refine_question_and_the_books_stay(books):
    picked = [book_id(books, "The Quiet Founder"), book_id(books, "Weather Is a Business")]
    # The row only repeats two of the picks: still three books.
    assert await refined(books, two_leads(books), row=picked) == []


async def test_four_books_on_screen_asks_the_refine_question(books):
    row = [book_id(books, "The Quiet Founder"), book_id(books, "Arguing for a Living")]
    shown = await refined(books, two_leads(books), row=row)
    assert [o["label"] for o in shown[0]["options"]] == ["Pitching investors", "A grant for my neighborhood"]


async def test_four_books_on_screen_with_answers_to_the_same_book_is_no_refine_question(books):
    nonprofit = book_id(books, "Money for Nonprofits")
    options = [
        {"label": "A grant for my neighborhood", "book_ids": [nonprofit]},
        {"label": "A grant for a cause", "book_ids": [nonprofit]},
    ]
    row = [nonprofit, book_id(books, "Arguing for a Living")]
    assert await refined(books, options, row=row, kind="any") == []


async def test_without_a_row_the_word_match_is_what_is_on_screen(books):
    claude = FakeClaude([say(picks=three_picks(books), question="Start what?", options=two_leads(books))])
    found = await events(claude, books, "I want to start a company")
    on_screen = {e["book_id"] for e in of(found, "pick")} | set(of(found, "words")[0]["book_ids"])
    assert bool(of(found, "refine")) == (len(on_screen) >= ask.MIN_REFINE_BOOKS)


def test_a_token_fits_the_field():
    assert ask._token("Grants", "Writing grants") == "Grants"
    assert ask._token(None, "Started on it, with a first hire and a plan") == "Started on it, with a"
    assert len(ask._token("x" * 40, "Writing grants for the reviewer")) <= ask.MAX_TOKEN


async def test_nothing_offers_only_nearby_searches_the_shelf_can_answer(books):
    nearby = ["grant writing", "deep sea diving", "deep sea diving certification", "x" * 40]
    claude = FakeClaude(
        [say("nothing", heading="Nothing on the shelf fits that yet.", nearby=nearby), say("nothing")]
    )
    found = await events(claude, books, "deep sea diving grant")
    assert of(found, "try") == [{"type": "try", "words": ["grant writing"]}]
    assert found[-1]["decision"] == "nothing"


async def test_after_the_question_it_answers_and_can_never_ask_again(books):
    claude = FakeClaude(
        [
            say(
                picks=[
                    pick(books, "Money for Nonprofits", "Writing grants after reading them for a foundation")
                ]
            )
        ]
    )
    found = await events(
        claude,
        books,
        "I want to start a company",
        question="Start what?",
        reply="Something for my neighborhood",
    )
    assert of(found, "pick")[0]["book_id"] == book_id(books, "Money for Nonprofits")
    request = claude.requests[0]
    assert "<reply>\nSomething for my neighborhood\n</reply>" in request["messages"][0]["content"][1]["text"]
    decisions = request["output_config"]["format"]["schema"]["properties"]["decision"]["enum"]
    assert decisions == ["answer", "nothing"]


async def test_nothing_fits_says_so_plainly(books):
    claude = FakeClaude(
        [say("nothing", heading="Nobody on the shelf has written about this yet."), say("nothing")]
    )
    found = await events(claude, books, "deep sea diving grant")
    assert [e["type"] for e in found] == ["words", "decision", "heading", "done"]
    assert found[0]["book_ids"] == [] and found[-1]["decision"] == "nothing"


def looked(decision="nothing", chapter="", about="", why="", heading="", fit="close") -> object:
    """The fallback's reply: its one look over the whole shelf's index."""
    return text_message(
        json.dumps(
            {
                "decision": decision,
                "chapter": chapter,
                "fit": fit,
                "about": about,
                "why": why,
                "heading": heading,
            }
        )
    )


def cited_storms(books) -> instant.Index:
    """The forecasting chapter with a concept that cites its second sentence: a Spanish need shares no word."""
    _, wrong = chapter(books, "Weather Is a Business", "Communicating forecast probabilities to the public")
    return instant.Index(books, concepts={wrong["id"]: [("severe storms", 2), ("meteorology", 1)]})


async def test_a_need_that_shares_no_word_gets_one_look_over_the_whole_shelf(books):
    index = cited_storms(books)
    _, wrong = chapter(books, "Weather Is a Business", "Communicating forecast probabilities to the public")
    _, codes = ask.compact_text(books, index)
    code = next(c for c, (_, ch) in codes.items() if ch["id"] == wrong["id"])
    claude = FakeClaude(
        [
            looked(
                "answer",
                code,
                "severe storms",
                "Works on forecasts, storms included.",
                "Nothing on hurricanes yet, but this book on weather forecasting is close.",
            )
        ]
    )
    found = await events(claude, books, "huracanes", index=index)
    assert [e["type"] for e in found] == ["words", "decision", "pick", "heading", "done"]
    picked = of(found, "pick")[0]
    assert picked["chapter_id"] == wrong["id"] and picked["match"] == "near"
    # The quote is the sentence the concept came from, word for word.
    assert picked["sentence"] == ask.sentences(ask.chapter_text(wrong))[1]
    assert of(found, "heading")[0]["heading"].startswith("Nothing on hurricanes yet")
    assert found[-1]["decision"] == "answer" and not found[-1]["failed"]
    # One call, over titles and concepts only: no chapter's text is sent.
    assert len(claude.requests) == 1
    sent = claude.requests[0]["messages"][0]["content"][0]["text"]
    assert "Communicating forecast probabilities to the public" in sent and "severe storms" in sent
    assert ask.sentences(ask.chapter_text(wrong))[0] not in sent


def code_of(books, index, book_title, chapter_title) -> tuple[str, dict]:
    _, found = chapter(books, book_title, chapter_title)
    _, codes = ask.compact_text(books, index)
    return next(c for c, (_, ch) in codes.items() if ch["id"] == found["id"]), found


async def test_a_stage_of_life_gets_the_author_who_lived_it_as_an_exact_pick(books):
    # "After graduation" shares no word with the shelf; a concept names the moment the chapter is about.
    _, parents = chapter(
        books, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school"
    )
    index = instant.Index(books, concepts={parents["id"]: [("after graduation", 1), ("leaving premed", 1)]})
    code, _ = code_of(
        books, index, "From Pre-Med to Product", "Telling my parents I wasn't going to medical school"
    )
    claude = FakeClaude(
        [
            looked(
                "answer",
                code,
                "after graduation",
                "Told their parents they were not applying to medical school.",
                "This author changed course instead of applying to medical school.",
                fit="exact",
            )
        ]
    )
    found = await events(claude, books, "卒業後に何をすればいいか分からない", index=index)
    picked = of(found, "pick")[0]
    assert picked["chapter_id"] == parents["id"] and picked["match"] == "exact"
    assert picked["sentence"] == ask.sentences(ask.chapter_text(parents))[0]
    assert of(found, "heading")[0]["heading"].startswith("This author changed course")


async def test_a_look_over_the_shelf_whose_why_the_chapter_does_not_hold_is_dropped(books):
    # Written without the text, a why line could invent an employer or an outcome: it is checked against the
    # chapter's own words, its search concepts and the need.
    index = cited_storms(books)
    code, _ = code_of(
        books, index, "Weather Is a Business", "Communicating forecast probabilities to the public"
    )
    invented = (
        "Spent a decade at NOAA predicting Atlantic hurricane landfalls for Florida emergency managers."
    )
    claude = FakeClaude([looked("answer", code, "severe storms", invented, "Nothing on hurricanes yet.")])
    found = await events(claude, books, "huracanes", index=index)
    assert of(found, "pick") == [] and found[-1]["decision"] == "nothing" and found[-1]["rejected"] == 1


async def test_the_look_over_the_shelf_may_find_nothing_and_never_invents_a_book(books):
    for reply in (
        looked(),
        looked("answer", "C9999", "x", "Works on something.", "Nothing on it, but close."),
    ):
        claude = FakeClaude([reply])
        found = await events(claude, books, "deep sea diving certification")
        assert of(found, "pick") == [] and len(claude.requests) == 1
        assert found[-1]["decision"] == "nothing" and not found[-1]["failed"]


async def test_a_failed_look_over_the_shelf_says_failed(books):
    found = await events(FakeClaude([text_message("not json")]), books, "deep sea diving certification")
    assert found[-1] == {"type": "done", "decision": "nothing", "rejected": 0, "failed": True}


async def test_a_weak_shortlist_looks_next_door_over_the_whole_shelf(books):
    # "forecast" is one word of five: the read over that shortlist says nothing, and the look next
    # door is then the fallback over the whole shelf, not the same few books again.
    read, strong = ask.stage_one(instant.Index(books), books, "zorbly quaxing flurbing glimpet forecast")
    assert read and not strong
    claude = FakeClaude([say(decision="nothing", picks=[]), looked()])
    found = await events(claude, books, "zorbly quaxing flurbing glimpet forecast")
    assert found[-1]["decision"] == "nothing" and len(claude.requests) == 2
    assert ask.load_prompt("discovery/fallback") in claude.requests[1]["system"][0]["text"]


async def test_when_the_shortlist_and_next_door_find_nothing_the_whole_shelf_gets_one_last_look(books):
    # A strong shortlist can share every word of the need and none of its situation: before nothing stands, one
    # look over the whole shelf, whose concepts name the moment of life.
    index = storms(books)
    read, strong = ask.stage_one(index, books, "hurricanes")
    assert read and strong
    code, found_chapter = code_of(
        books, index, "Weather Is a Business", "Communicating forecast probabilities to the public"
    )
    last = looked(
        "answer", code, "severe storms", "Forecasts severe storms for a living.", "Nothing on it yet."
    )
    claude = FakeClaude([say("nothing"), say("nothing"), last])
    found = await events(claude, books, "hurricanes", index=index)
    assert ask.load_prompt("discovery/fallback") in claude.requests[2]["system"][0]["text"]
    assert [(p["chapter_id"], p["match"]) for p in of(found, "pick")] == [(found_chapter["id"], "near")]
    assert found[-1]["decision"] == "answer"


def test_the_shelf_index_stays_small_and_keeps_its_order(books):
    index = cited_storms(books)
    text, codes = ask.compact_text(books, index)
    assert text == ask.compact_text(list(reversed(books)), index)[0]
    assert len(codes) == sum(len(b["chapters"]) for b in books)
    assert not any(b.get("author_name", "") in text for b in books if b.get("author_name"))


async def test_a_heading_that_guesses_a_pronoun_is_left_out(books):
    claude = FakeClaude(
        [
            say(
                picks=[pick(books, "The Quiet Founder", "Starting a second company after a failure")],
                heading="He did it.",
            )
        ]
    )
    assert of(await events(claude, books, "start a company"), "heading") == []


async def test_the_askers_own_book_is_never_shown_or_picked(books):
    own, own_chapter = chapter(books, "The Quiet Founder", "Starting a second company after a failure")
    claude = FakeClaude(
        [say(picks=[pick(books, "The Quiet Founder", "Starting a second company after a failure")])]
    )
    found = await events(claude, books, "start a company", asker_id=own["author_id"])
    assert of(found, "pick") == [] and own["_id"] not in found[0]["book_ids"]
    assert own_chapter["id"] not in claude.requests[0]["messages"][0]["content"][0]["text"]


async def test_a_failed_call_ends_with_nothing_never_an_error(books):
    for response in (text_message("", stop_reason="refusal"), text_message("not json")):
        found = await events(FakeClaude([response]), books, "anything")
        assert found[-1] == {"type": "done", "decision": "nothing", "rejected": 0, "failed": True}


async def test_an_empty_need_asks_nothing(books):
    claude = FakeClaude()
    assert (await events(claude, books, "   "))[-1]["decision"] == "nothing"
    assert claude.requests == []


async def test_the_same_need_is_answered_from_the_cache(database, books):
    claude = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books,
                        "From Pre-Med to Product",
                        "Telling my parents I wasn't going to medical school",
                    )
                ]
            )
        ]
    )
    first = [
        e async for e in ask.cached_librarian(database, claude, books, "My parents want me to be a doctor")
    ]
    again = [
        e async for e in ask.cached_librarian(database, claude, books, "  my parents want me to be a DOCTOR ")
    ]
    assert first == again and len(of(first, "pick")) == 1
    assert len(claude.requests) == 1


async def test_a_reply_or_a_changed_shelf_asks_again(database, books):
    claude = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books,
                        "From Pre-Med to Product",
                        "Telling my parents I wasn't going to medical school",
                    )
                ]
            )
        ]
        * 3
    )
    asked = [ask.cached_librarian(database, claude, books, "doctor parents")]
    asked.append(
        ask.cached_librarian(database, claude, books, "doctor parents", question="Which?", reply="Mine")
    )
    changed = [*books[1:], {**books[0], "title": books[0]["title"] + " (revised)"}]
    asked.append(ask.cached_librarian(database, claude, changed, "doctor parents"))
    for search in asked:
        [e async for e in search]
    assert len(claude.requests) == 3


async def test_nothing_is_cached_but_a_failure_is_not(database, books):
    # "nothing" takes three calls (the need, a look next door, a last look over the shelf), once: the second ask
    # is cached.
    claude = FakeClaude(
        [say("nothing"), say("nothing"), looked(), text_message("not json"), text_message("not json")]
    )
    for need in ("deep sea grant", "deep sea grant", "flaky grant", "flaky grant"):
        [e async for e in ask.cached_librarian(database, claude, books, need)]
    assert len(claude.requests) == 5


# The scripted Librarian, for --scripted-ai.


async def test_the_scripted_librarian_walks_refine_answer_and_nothing(books):
    claude = ScriptedClaude()
    asked = await events(claude, books, "I want to start a company")
    assert of(asked, "pick")
    question = of(asked, "refine")[0]
    assert len(question["options"]) == 3
    choice = question["options"][1]
    answered = await events(
        claude, books, "I want to start a company", question=question["question"], reply=choice["label"]
    )
    picks = of(answered, "pick")
    assert picks and picks[0]["book_id"] == choice["book_ids"][0]
    for pick_event in picks:
        _, found = next((b, c) for b in books for c in b["chapters"] if c["id"] == pick_event["chapter_id"])
        assert pick_event["sentence"] in ask.sentences(found["text"])
    assert (await events(claude, books, "deep sea diving certification"))[-1]["decision"] == "nothing"
    clear = await events(claude, books, "I can't sleep since I started working night shifts")
    assert of(clear, "pick")[0]["chapter_title"] == "Adjusting to sleeping by day on night shift"


def test_search_numbers_sentences_as_the_catalogue_does():
    # "at 2 a.m. it is" is one sentence, so a quoted pick and a tag's evidence name the same number.
    shelf = ask.catalog_text(sample_documents(datetime.now(UTC))[:1])
    assert '"2": "In practice, at 2 a.m. it is one charge nurse' in shelf


# Exact and near (Josef, 2026-12-07): names stay names, and a near topic says so.


def test_research_finds_the_researcher_but_start_never_finds_the_starter():
    docs = [
        {
            "_id": "a",
            "author_name": "A B",
            "title": "T",
            "chapters": [{"id": "c", "title": "Lab", "text": "Researchers keep notebooks."}],
        },
        {
            "_id": "b",
            "author_name": "C D",
            "title": "U",
            "chapters": [{"id": "d", "title": "Mine", "text": "I did research."}],
        },
        {
            "_id": "e",
            "author_name": "E F",
            "title": "V",
            "chapters": [{"id": "f", "title": "Bench", "text": "I was never a starter."}],
        },
    ]
    index = instant.Index(docs)
    assert sorted(titles(index.search("research"))) == ["T", "U"]
    assert sorted(titles(index.search("researcher"))) == ["T", "U"]
    assert titles(index.search("start")) == []


def test_a_name_finds_only_books_by_that_name(index):
    assert [(b["title"], exact) for b, exact in index.names("Hannah Brennan")] == [
        ("Arguing for a Living", True)
    ]
    # A close spelling, or a common short form of a first name.
    assert [(b["title"], exact) for b, exact in index.names("Hanah Brenan")] == [
        ("Arguing for a Living", False)
    ]
    assert [b["title"] for b, _ in index.names("Christopher")] == ["Coaching the Bench"]
    # A word that's a topic on the shelf is a topic, and so is anything that isn't all name.
    assert index.names("grant") is None
    assert index.names("Kofi parents") is None


async def test_a_name_is_answered_in_code_with_no_topic_books(books):
    claude = FakeClaude([])  # Never called.
    found = await events(claude, books, "Hanah Brenan")
    assert of(found, "words")[0]["book_ids"] == [book_id(books, "Arguing for a Living")]
    picks = of(found, "pick")
    assert [(p["book_id"], p["match"]) for p in picks] == [(book_id(books, "Arguing for a Living"), "near")]
    _, chapter_found = chapter(books, "Arguing for a Living", picks[0]["chapter_title"])
    assert picks[0]["sentence"] in ask.sentences(chapter_found["text"])
    assert of(found, "heading")[0]["heading"] == "Hannah Brennan\u2019s book, if that\u2019s who you meant."
    assert found[-1]["decision"] == "answer"
    assert claude.requests == []


def storms(books) -> instant.Index:
    """The sample shelf with search concepts that put storms next to the weather and fire books, as concepts.py
    writes them: the books themselves never say "hurricanes"."""
    weather, _ = chapter(books, "Weather Is a Business", "Communicating forecast probabilities to the public")
    fire, _ = chapter(books, "Running Toward the Fire", "Running my first real evacuation")
    found = {c["id"]: "hurricanes ; severe storms" for b in (weather, fire) for c in b["chapters"]}
    return instant.Index(books, concepts=found)


async def test_concepts_bring_a_book_the_need_never_names_to_the_librarian(books):
    assert ask.shortlist(instant.Index(books), books, "hurricanes") == []
    read = ask.shortlist(storms(books), books, "hurricanes")
    assert {b["title"] for b in read} == {"Weather Is a Business", "Running Toward the Fire"}


async def test_a_near_pick_shows_only_when_nothing_exact_came_and_the_heading_owns_up(books):
    near = [
        pick(
            books, "Weather Is a Business", "Communicating forecast probabilities to the public", fit="close"
        ),
        pick(books, "Running Toward the Fire", "Running my first real evacuation", fit="close"),
    ]
    claude = FakeClaude([say(picks=near, heading="This author lives with storms.")])
    found = await events(claude, books, "hurricanes", index=storms(books))
    assert [p["match"] for p in of(found, "pick")] == ["near"]
    # It didn't admit it's near, so a plain line stands in.
    assert of(found, "heading")[0]["heading"] == ask.NEAR_HEADING
    honest = FakeClaude([say(picks=near[:1], heading="Nothing on hurricanes yet, but forecasting is close.")])
    found = await events(honest, books, "hurricanes", index=storms(books))
    assert of(found, "heading")[0]["heading"] == "Nothing on hurricanes yet, but forecasting is close."
    # Real matches are never padded with near ones.
    padded = FakeClaude(
        [
            say(
                picks=[
                    pick(
                        books,
                        "Teaching Kids Who Hate Math",
                        "Setting up a middle-school math class on day one",
                    ),
                    *near[:1],
                ]
            )
        ]
    )
    found = await events(padded, books, "teaching")
    assert [(p["chapter_title"], p["match"]) for p in of(found, "pick")] == [
        ("Setting up a middle-school math class on day one", "exact")
    ]


def test_a_heading_over_an_exact_pick_never_says_nothing_fits():
    assert ask._honest_heading("Nothing on that yet.", [{"match": "exact"}]) == ""
    # The heading sits over the first pick and speaks of it alone.
    assert ask._honest_heading("These authors left.", [{"match": "exact"}] * 2) == ""
    assert (
        ask._honest_heading("This author left the track.", [{"match": "exact"}] * 2)
        == "This author left the track."
    )


async def test_after_nothing_a_book_next_door_is_looked_for_and_shown_as_near(books):
    nearby = ["forecasting"]
    first = say("nothing", heading="Nothing on the shelf fits hurricanes yet.", nearby=nearby)
    # Called exact by the second look, it is still near: the first found nothing on the need itself.
    door = pick(
        books,
        "Weather Is a Business",
        "Communicating forecast probabilities to the public",
        why="Forecasts storms for a living.",
    )
    claude = FakeClaude(
        [first, say(picks=[door], heading="Nothing on hurricanes yet, but forecasting is close.")]
    )
    found = await events(claude, books, "hurricanes", index=storms(books))
    assert "<near_only/>" in json.dumps(claude.requests[1]["messages"])
    assert [(p["chapter_title"], p["match"]) for p in of(found, "pick")] == [
        ("Communicating forecast probabilities to the public", "near")
    ]
    assert of(found, "heading")[0]["heading"] == "Nothing on hurricanes yet, but forecasting is close."
    assert of(found, "try") == [] and found[-1]["decision"] == "answer"


def test_books_whose_concepts_fit_a_vague_need_get_places_in_the_shortlist(books):
    # "Lost" rules the word match (lost trials, lost money); the chapters about a career change say so only in
    # their concepts, so a few places are kept for them.
    teaching, leaving = chapter(
        books, "Teaching Kids Who Hate Math", "Leaving teaching for tech, and going back"
    )
    _, losing = chapter(books, "Arguing for a Living", "Recovering from a lost case as a young attorney")
    index = instant.Index(
        books,
        concepts={
            leaving["id"]: [("career change", 1), ("changing careers", 1), ("leaving a job", 1)],
            losing["id"]: [("losing a case", 1)],
        },
    )
    assert ask.by_concepts(index, "I'm lost about my career")[0] == teaching["_id"]
    read, _ = ask.stage_one(index, books, "I'm lost about my career")
    assert teaching["_id"] in [b["_id"] for b in read]


def test_an_answer_is_cached_for_the_searcher_it_was_written_to(books, index):
    plain = ask.answer_key(books, "teaching", index=index)
    assert ask.answer_key(books, "teaching", index=index, searcher="") == plain
    one = ask.answer_key(books, "teaching", index=index, searcher="Their book: A")
    assert one != plain and one != ask.answer_key(books, "teaching", index=index, searcher="Their book: B")


def test_the_searcher_is_their_book_in_their_own_words():
    book = {
        "title": "Calm in the Back of the Rig",
        "blurb": "Three years as a volunteer EMT.",
        "chapters": [{"title": f"Chapter {n}", "text": "Not shown."} for n in range(14)],
        "author_id": "u1",
    }
    said = ask.searcher_text(book)
    assert said.startswith("Their book: Calm in the Back of the Rig")
    assert (
        "volunteer EMT" in said
        and "Chapter 9" in said
        and "Chapter 10" not in said
        and "Not shown." not in said
    )
    assert ask.searcher_text(None) == ""


def test_a_near_heading_that_says_how_it_fits_is_kept():
    near = [{"match": "near"}]
    assert ask._honest_heading("Not soccer, but someone who has taught beginners.", near).startswith(
        "Not soccer"
    )
    # A stray word about the need isn't a heading about several books.
    kept = "Their defense was in a second language; short answers helped."
    assert ask._honest_heading(kept, [{"match": "exact"}]) == kept
