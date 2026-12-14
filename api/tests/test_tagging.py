"""The catalogue: what the checks keep of the model's tags, the shelves built from them, and storage."""

import asyncio
import contextlib
import json
from datetime import UTC, datetime

from tests.fakes import FakeClaude, text_message
from trove.ai.prompts import prompt_name
from trove.ai.scripted import ScriptedClaude
from trove.books.samples import sample_documents
from trove.discovery import tagging
from trove.discovery.service import remove_discovery_data_of
from trove.discovery.tagging import FIXED, sentences

BOOK = {
    "_id": "book-1",
    "author_id": "author-1",
    "title": "Nights on the Unit",
    "blurb": "What a hospital looks like at 3 a.m.",
    "chapters": [
        {
            "id": "book-1-1",
            "title": "Who really assigns the beds",
            "text": "On paper, a bed board decides. In practice, at 2 a.m. it is one charge nurse with two "
            "phones. I learned this when a patient waited four hours. Now I know who to ask, and Dr. Lee "
            "agrees.",
        },
        {
            "id": "book-1-2",
            "title": "Sleeping in daylight",
            "text": "For two years I slept badly. I tried foil on the windows. By the second winter I slept six "
            "hours.",
        },
    ],
}


def tag(name, fit="exact", sentence=1):
    return {"tag": name, "fit": fit, "sentence": sentence}


def chapter(chapter_id, **facets):
    base = {
        "chapter_id": chapter_id,
        "moment": [tag("learning-the-unwritten-rules", sentence=2)],
        "world": [tag("healthcare")],
        "takeaway": [tag("insider-view", sentence=2)],
        "stage": [],
        "needs": [
            {"text": "a new nurse on nights", "sentences": [1, 2]},
            {"text": "someone new", "sentences": [3]},
        ],
        "specifics": [{"text": "charge nurse", "kind": "role", "sentence": 2}],
        "proposed": [],
    }
    return base | facets


async def tagged(*chapters):
    claude = FakeClaude([text_message(json.dumps({"chapters": list(chapters)}))], model=tagging.TAGGING_MODEL)
    return await tagging.tag_book(claude, BOOK), claude


def test_sample_chapters_split_where_a_reader_would():
    night_shift = sample_documents(datetime.now(UTC))[0]
    second = sentences(night_shift["chapters"][1]["text"])
    assert second[1].startswith("In practice, at 2 a.m. it is one charge nurse")


async def test_one_call_tags_the_book_with_the_vocabulary_cached():
    result, claude = await tagged(chapter("book-1-1"), chapter("book-1-2"))
    assert not result.failed
    [request] = claude.requests
    assert request["model"] == tagging.TAGGING_MODEL
    assert prompt_name(request["system"]) == "discovery/tagging"
    vocabulary, book = request["messages"][0]["content"]
    assert vocabulary["cache_control"] == {"type": "ephemeral"}
    assert "learning-the-unwritten-rules" in vocabulary["text"]
    assert "2. In practice, at 2 a.m. it is one charge nurse with two phones." in book["text"]
    first = result.chapters[0]
    assert first["moment"][0]["evidence"] == "In practice, at 2 a.m. it is one charge nurse with two phones."
    assert first["specifics"] == [{"text": "charge nurse", "kind": "role"}]


async def test_checks_drop_what_does_not_hold():
    result, _ = await tagged(
        chapter(
            "book-1-1",
            moment=[
                tag("learning-the-unwritten-rules", sentence=2),
                tag("made-up-tag"),
                tag("burnout", fit="stretch"),
                tag("rejection", sentence=9),
            ],
            specifics=[
                {"text": "charge nurse", "kind": "role", "sentence": 2},
                {"text": "night manager", "kind": "role", "sentence": 2},
                {"text": "Cleveland Clinic", "kind": "employer", "sentence": 1},
            ],
        ),
        chapter("book-1-2", specifics=[]),
    )
    first = result.chapters[0]
    assert [t["tag"] for t in first["moment"]] == ["learning-the-unwritten-rules"]
    assert [s["text"] for s in first["specifics"]] == ["charge nurse"]
    reasons = result.dropped.reasons
    assert reasons["moment: not in the vocabulary"] == 1
    assert reasons["moment: stretch"] == 1
    assert reasons["moment: no such sentence"] == 1
    assert reasons["specifics: employer"] == 1
    assert reasons["specifics: not word for word in the chapter"] == 1


async def test_close_tags_beside_a_sure_one_are_kept_aside_and_caps_hold():
    result, _ = await tagged(
        chapter(
            "book-1-1",
            moment=[tag("burnout", fit="close", sentence=3), tag("learning-the-unwritten-rules", sentence=2)],
            world=[tag("healthcare"), tag("medicine"), tag("science")],
            takeaway=[tag("how-to", fit="close", sentence=4)],
        ),
        chapter("book-1-2"),
    )
    first = result.chapters[0]
    assert [t["tag"] for t in first["moment"]] == ["learning-the-unwritten-rules"]
    assert first["also"] == [
        {
            "facet": "moment",
            "tag": "burnout",
            "sentence": 3,
            "evidence": "I learned this when a patient waited four hours.",
        }
    ]
    # With nothing surer, a close tag stands.
    assert [t["tag"] for t in first["takeaway"]] == ["how-to"]
    assert [t["tag"] for t in first["world"]] == ["healthcare", "medicine"]
    assert result.dropped.reasons["world: over the cap"] == 1


async def test_a_skipped_chapter_has_no_tags_and_a_failed_call_tags_nothing():
    result, _ = await tagged(chapter("book-1-1"), chapter("someone-elses-chapter"))
    assert [c["chapter_id"] for c in result.chapters] == ["book-1-1", "book-1-2"]
    assert all(not result.chapters[1][facet] for facet in FIXED)
    assert result.dropped.reasons["chapter: not tagged"] == 1
    assert result.dropped.reasons["chapter: not in this book"] == 1

    broken = FakeClaude([text_message("not json")])
    failed = await tagging.tag_book(broken, BOOK)
    assert failed.failed and failed.chapters == []


async def test_proposals_count_only_beside_other():
    result, _ = await tagged(
        chapter("book-1-1", proposed=[{"facet": "moment", "name": "night-shift", "sentence": 1}]),
        chapter(
            "book-1-2",
            moment=[tag("other")],
            proposed=[{"facet": "moment", "name": "shift-work", "sentence": 1}],
        ),
    )
    assert result.chapters[0]["proposed"] == []
    assert result.chapters[1]["proposed"][0]["name"] == "shift-work"


def test_shelves_follow_their_rules_and_hide_small_ones():
    def tagged_with(*moments):
        return [{"moment": [{"tag": m} for m in moments], "world": [], "takeaway": [], "stage": []}]

    books = {f"b{n}": tagged_with("getting-buy-in") for n in range(4)} | {"b9": tagged_with("rejection")}
    found = {shelf["name"]: shelf for shelf in tagging.shelves(books)}
    assert found["Getting a yes"]["book_ids"] == ["b0", "b1", "b2", "b3"]
    assert found["Getting a yes"]["shown"]
    assert found["When it goes wrong"]["book_ids"] == ["b9"]
    assert not found["When it goes wrong"]["shown"]


def test_only_the_six_demo_shelves_remain_in_order():
    # Josef, 2026-12-09: "let's go with the new shelves and remove the old shelves".
    assert [shelf["name"] for shelf in tagging.vocabulary()["shelves"]] == [
        "Changing course",
        "Health and medicine",
        "Making physical things",
        "Leading a team",
        "When it goes wrong",
        "Getting a yes",
    ]


async def test_the_theme_shelves_route_shows_full_shelves_to_visitors(client, database):
    from trove.discovery.search import forget_shelf

    await database.books.insert_many(sample_documents(datetime.now(UTC)))
    shelved = (
        await database.books.find({"status": "on_shelf"}).sort([("published_at", -1), ("_id", -1)]).to_list()
    )
    pitched = [b["_id"] for b in shelved[:4]]

    def document(book_id: str, moment: str) -> dict:
        return {"_id": f"{book_id}-1", "book_id": book_id, "author_id": "x", "moment": [{"tag": moment}]}

    await database.catalogue.insert_many(
        [document(i, "getting-buy-in") for i in pitched] + [document(shelved[5]["_id"], "rejection")]
    )
    forget_shelf()
    found = (await client.get("/discovery/shelves")).json()["shelves"]
    # Only a shelf with at least four books shows, and its books come in shelf order, as cards.
    assert [(s["key"], s["title"]) for s in found] == [("getting-a-yes", "Getting a yes")]
    assert [b["id"] for b in found[0]["books"]] == pitched
    assert {"title", "author_name"} <= set(found[0]["books"][0])
    assert "chapters" not in found[0]["books"][0]


def test_a_book_on_several_theme_shelves_opens_only_one_of_them():
    from types import SimpleNamespace

    from trove.discovery.search import theme_shelves

    # Newest first: b0 to b3 stand on both shelves, b4 to b7 only on Getting a yes, b8 only on When it goes wrong.
    books = [{"_id": f"b{n}"} for n in range(9)]
    both, pitched, failed = ["b0", "b1", "b2", "b3"], ["b4", "b5", "b6", "b7"], ["b8"]

    def chapters(book_id: str) -> list[dict]:
        moments = [{"tag": "getting-buy-in"}] * (book_id in both + pitched) + [{"tag": "rejection"}] * (
            book_id in both + failed
        )
        return [{"_id": f"{book_id}-1", "book_id": book_id, "moment": moments}]

    found = theme_shelves(SimpleNamespace(books=books, tags={b["_id"]: chapters(b["_id"]) for b in books}))
    rows = {s["title"]: [b["_id"] for b in s["books"]] for s in found}
    # In turns (the taxonomy's order), each shelf opens with what it alone has, then what no other opened with.
    assert rows["Getting a yes"] == ["b4", "b5", "b6", "b7", "b0", "b1", "b2", "b3"]
    assert rows["When it goes wrong"] == ["b8", "b0", "b1", "b2", "b3"]
    # Getting a yes ran out of books no other shelf opened with, so its shared ones follow, newest first.
    # Nothing is hidden: every book still stands on each shelf it belongs to.
    assert set(rows["Getting a yes"]) == set(both + pitched) and set(rows["When it goes wrong"]) == set(
        both + failed
    )


def test_every_shelf_and_example_uses_known_tags():
    data = tagging.vocabulary()
    for shelf in data["shelves"]:
        for clause in shelf["rule"]:
            for facet, wanted in clause.items():
                assert set(wanted) <= set(tagging.tag_ids(facet)), shelf["name"]
    for facet in FIXED:
        ids = tagging.tag_ids(facet)
        assert len(ids) == len(set(ids))


async def test_scripted_ai_tags_the_sample_shelf_for_free():
    books = sample_documents(datetime.now(UTC))
    for book in books[:3]:
        result = await tagging.tag_book(ScriptedClaude(), book)
        assert not result.failed
        assert all(c["moment"] and c["world"] and c["takeaway"] for c in result.chapters)


async def test_catalogue_is_replaced_per_book_and_leaves_with_the_account(database):
    result, _ = await tagged(chapter("book-1-1"), chapter("book-1-2"))
    documents = tagging.catalogue_documents(BOOK, result.chapters, model=tagging.TAGGING_MODEL)
    await tagging.save_catalogue(database, BOOK, documents)
    assert await database.catalogue.count_documents({"book_id": "book-1"}) == 2

    shorter = BOOK | {"chapters": BOOK["chapters"][:1]}
    await tagging.save_catalogue(database, shorter, documents[:1])
    stored = await database.catalogue.find({"book_id": "book-1"}).to_list()
    assert [d["_id"] for d in stored] == ["book-1-1"]
    assert stored[0]["version"] == tagging.tagging_version()

    await remove_discovery_data_of(database, "author-1")
    assert await database.catalogue.count_documents({}) == 0


async def test_the_backfill_covers_lent_books_but_not_books_off_the_shelf(database):
    from trove.books.service import all_shelved_books, list_shelf

    lent, open_book, off = sample_documents(datetime.now(UTC))[:3]
    lent["copies"] = 1
    off["status"] = "off_shelf"
    await database.books.insert_many([lent, open_book, off])
    # One open checkout takes the lent book's only copy, so readers don't see it on the shelf.
    await database.checkouts.insert_one({"_id": "c1", "book_id": lent["_id"], "open": True})
    assert {b["_id"] for b in await list_shelf(database, limit=10)} == {open_book["_id"]}
    assert {b["_id"] for b in await all_shelved_books(database)} == {lent["_id"], open_book["_id"]}


async def test_the_backfill_saves_each_book_as_it_goes_and_missing_picks_up_the_rest(database, monkeypatch):
    from trove import tag_books

    books = sample_documents(datetime.now(UTC))[:3]
    await database.books.insert_many(books)
    called = []
    stop_on_call = [3]
    others_saved = asyncio.Event()
    save_catalogue = tagging.save_catalogue

    async def save_and_count(database, book, documents):
        await save_catalogue(database, book, documents)
        if await database.catalogue.count_documents({}) >= len(books) - 1:
            others_saved.set()

    async def tag_book(claude, book):
        called.append(book["_id"])
        if len(called) in stop_on_call:
            # The run stops only once the others are saved, however long the database takes.
            await asyncio.wait_for(others_saved.wait(), timeout=30)
            raise RuntimeError("the run stopped here")
        return tagging.Tagged(chapters=[], dropped=tagging.Dropped())

    class Client:
        def __getitem__(self, name):
            return database

        async def close(self):
            pass

    settings = tag_books.get_settings()
    monkeypatch.setattr(settings, "mongodb_uri", "mongodb://test")
    monkeypatch.setattr(settings, "mongodb_database", database.name)
    monkeypatch.setattr(tag_books, "connect", lambda uri: Client())
    monkeypatch.setattr(tag_books, "_claude", lambda: object())
    monkeypatch.setattr(tagging, "tag_book", tag_book)
    monkeypatch.setattr(tagging, "save_catalogue", save_and_count)
    # Every saved book leaves one catalogue document here, so what was saved can be counted.
    monkeypatch.setattr(
        tagging,
        "catalogue_documents",
        lambda book, chapters, model: [{"_id": book["_id"], "book_id": book["_id"]}],
    )

    with contextlib.suppress(RuntimeError):
        await tag_books.main(["--write"])
    stopped = called[2]
    saved = set(await database.catalogue.distinct("book_id"))
    assert saved == {b["_id"] for b in books} - {stopped}, "what finished before the stop is kept"

    stop_on_call[:], called[:] = [], []
    assert await tag_books.main(["--write", "--missing"]) == 0
    assert called == [stopped]
    assert set(await database.catalogue.distinct("book_id")) == {b["_id"] for b in books}
