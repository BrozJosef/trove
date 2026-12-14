"""Unclaimed books (Josef, 2026-12-07): books made for people who haven't joined yet. They read like any book, can't
be checked out, and whatever we know about their person stays private. Every person here is invented."""

import argparse
import copy
import json
from pathlib import Path

import pytest

from tests.fakes import text_message
from tests.test_checkouts import PASSWORD, check_out, member
from trove.ai.scripted import ScriptedClaude
from trove.books import seed_unclaimed, unclaimed
from trove.core.config import get_settings

SECRET_NOTE = "Met at an invented alumni panel; prefers mornings."
PERSON = {
    "key": "ines-varga",
    "full_name": "Ines Varga",
    "email": "Ines.Varga@example.com",
    "title": "Keeping a Small Press Alive",
    "blurb": "An invented editor on printing books nobody else would, and paying the rent anyway.",
    "design": "watercolor/hills",
    "chapters": [
        {
            "title": "The first print run",
            "text": "We printed three hundred copies of a poetry book in a borrowed garage and sold them at readings.",
            "quotes": ["We sold every copy out of a canvas bag at readings."],
        },
        {
            "title": "Saying yes to the odd manuscript",
            "text": "Choosing books for a small press means betting on the strange ones that larger houses pass on.",
            "quotes": ["The strange manuscripts are the reason a small press exists."],
        },
        {
            "title": "Paying the rent",
            "text": "Printing jobs for local businesses kept the press open through the years the books did not sell.",
            "quotes": ["Wedding invitations paid for the poetry."],
        },
    ],
    "source": {"note": SECRET_NOTE, "material": ["invented interview notes"]},
}
OTHER = {
    **copy.deepcopy(PERSON),
    "key": "tomas-reyes",
    "full_name": "Tomas Reyes",
    "email": "tomas.reyes@example.com",
    "title": "Night Classes at Forty",
}
BOOK_ID = unclaimed.book_id_of("ines-varga")


def folder_of(tmp_path: Path, *people: dict) -> Path:
    for person in people:
        (tmp_path / f"{person['key']}.json").write_text(json.dumps(person))
    return tmp_path


async def seed_people(database, tmp_path: Path, *people: dict) -> list[dict]:
    loaded = unclaimed.load_folder(folder_of(tmp_path, *people))
    assert loaded.problems == []
    assert await unclaimed.check_against_database(database, loaded.people) == []
    return await unclaimed.seed(database, loaded.people)


def args(folder: Path | None = None, **flags) -> argparse.Namespace:
    return argparse.Namespace(
        **{
            "folder": folder,
            "write": False,
            "remove": None,
            "all": False,
            "tag": False,
            "live": False,
            "unforget": None,
            **flags,
        }
    )


# The seed files


def problems_for(tmp_path: Path, **changes) -> list[str]:
    person = {**copy.deepcopy(PERSON), **changes}
    return unclaimed.load_folder(folder_of(tmp_path, person)).problems


def test_the_example_file_is_valid():
    example = Path(unclaimed.__file__).parent / "unclaimed_example"
    loaded = unclaimed.load_folder(example)
    assert loaded.problems == [] and len(loaded.people) == 1


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"design": "strata/lake"}, "design"),
        ({"design": "watercolor/not-a-design"}, "design"),
        ({"chapters": PERSON["chapters"][:2]}, "chapters"),
        ({"chapters": PERSON["chapters"] * 2}, "chapters"),
        ({"title": "x" * 81}, "title"),
        ({"blurb": "x" * 601}, "blurb"),
        ({"key": "Ines Varga"}, "key"),
        ({"email": "not-an-email"}, "email"),
        ({"full_name": "  "}, "full_name"),
        ({"surprise": "field"}, "surprise"),
        ({"blurb": "Write to ines@example.org for a copy."}, "Contact details"),
    ],
)
def test_a_bad_file_is_refused(tmp_path, changes, expected):
    problems = problems_for(tmp_path, **changes)
    assert problems and any(expected in problem for problem in problems), problems


@pytest.mark.parametrize("quotes", [[], [""], ["x" * 601]])
def test_every_chapter_needs_a_grounding_quote(tmp_path, quotes):
    chapters = copy.deepcopy(PERSON["chapters"])
    chapters[1]["quotes"] = quotes
    assert any("chapters.1.quotes" in problem for problem in problems_for(tmp_path, chapters=chapters))


def test_chapter_text_follows_the_book_rules(tmp_path):
    chapters = copy.deepcopy(PERSON["chapters"])
    chapters[0]["text"] = "x" * 1201
    assert any("chapters.0.text" in problem for problem in problems_for(tmp_path, chapters=chapters))
    chapters[0]["text"] = "Call me on 216 555 0134 about it."
    assert any("Contact details" in problem for problem in problems_for(tmp_path, chapters=chapters))


def test_a_key_or_email_in_two_files_is_refused(tmp_path):
    twin = {**copy.deepcopy(OTHER), "email": "ines.varga@EXAMPLE.com"}
    problems = unclaimed.load_folder(folder_of(tmp_path, PERSON, twin)).problems
    assert any("i***@example.com is in more than one file" in problem for problem in problems)
    (tmp_path / "copy.json").write_text(json.dumps({**OTHER, "key": "ines-varga"}))
    problems = unclaimed.load_folder(tmp_path).problems
    assert any("the key ines-varga is in more than one file" in problem for problem in problems)


def test_broken_json_is_reported_with_its_file(tmp_path):
    (tmp_path / "broken.json").write_text("{not json")
    assert unclaimed.load_folder(tmp_path).problems[0].startswith("broken.json: not valid JSON")


# Seeding


async def test_seeding_writes_an_unclaimed_book_and_a_private_claim(database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    stored = await database.books.find_one({"_id": BOOK_ID})
    assert stored["unclaimed"] is True and stored["is_sample"] is False
    assert stored["author_id"] == f"unclaimed-{BOOK_ID}"
    assert stored["author_name"] == "Ines Varga" and stored["status"] == "on_shelf"
    assert [chapter["quotes"] for chapter in stored["chapters"]][2] == [
        "Wedding invitations paid for the poetry."
    ]
    assert "email" not in stored and "source" not in stored
    claim = await database.book_claims.find_one({"_id": BOOK_ID})
    assert claim["email"] == "ines.varga@example.com"
    assert claim["source"]["note"] == SECRET_NOTE
    assert claim["token_hash"] is None and claim["key"] == "ines-varga"


async def test_seeding_again_updates_instead_of_duplicating(database, tmp_path):
    [first] = await seed_people(database, tmp_path, PERSON)
    await database.book_claims.update_one({"_id": BOOK_ID}, {"$set": {"token_hash": "kept"}})
    await seed_people(database, tmp_path, {**PERSON, "title": "A New Title"})
    assert await database.books.count_documents({}) == 1
    assert await database.book_claims.count_documents({}) == 1
    stored = await database.books.find_one({"_id": BOOK_ID})
    assert stored["title"] == "A New Title"
    assert stored["published_at"] == first["published_at"]
    assert (await database.book_claims.find_one({"_id": BOOK_ID}))["token_hash"] == "kept"


async def test_an_address_with_an_account_or_another_book_is_refused(client, database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    taken = {**copy.deepcopy(OTHER), "email": PERSON["email"]}
    (tmp_path / "ines-varga.json").unlink()
    loaded = unclaimed.load_folder(folder_of(tmp_path, taken))
    problems = await unclaimed.check_against_database(database, loaded.people)
    assert any("already on another unclaimed book" in problem for problem in problems)

    await member(client, database, "Tomas", with_book=False)
    joined = {**copy.deepcopy(OTHER), "email": "tomas@example.com"}
    loaded = unclaimed.load_folder(folder_of(tmp_path, joined))
    problems = await unclaimed.check_against_database(database, loaded.people)
    assert any("already has a Trove account" in problem for problem in problems)


async def test_a_claimed_book_is_left_alone_and_the_rest_are_seeded(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON)
    await database.books.update_one(
        {"_id": BOOK_ID}, {"$set": {"unclaimed": False, "title": "Her Own Title"}}
    )
    folder_of(tmp_path, PERSON, OTHER)
    loaded = unclaimed.load_folder(tmp_path)
    # Her file still being in the folder doesn't hold up everyone else's.
    assert await unclaimed.check_against_database(database, loaded.people) == []
    assert await seed_unclaimed.run(database, args(tmp_path)) == 0
    out = capsys.readouterr().out
    assert "skip   ines-varga: Ines Varga has claimed this book; seeding won't change it" in out
    assert "Add --write to seed 1 book." in out
    assert await seed_unclaimed.run(database, args(tmp_path, write=True)) == 0
    out = capsys.readouterr().out
    assert "Seeded 1 unclaimed book." in out and "Skipped 1 book claimed by its member." in out
    claimed = await database.books.find_one({"_id": BOOK_ID})
    assert claimed["title"] == "Her Own Title" and claimed["unclaimed"] is False
    assert await database.books.count_documents({"unclaimed": True}) == 1


async def test_a_dry_run_writes_nothing(database, tmp_path, capsys):
    assert await seed_unclaimed.run(database, args(folder_of(tmp_path, PERSON, OTHER))) == 0
    printed = capsys.readouterr().out
    assert "add    ines-varga: Ines Varga" in printed and "Dry run" in printed
    assert "ines.varga@example.com" not in printed and SECRET_NOTE not in printed
    assert await database.books.count_documents({}) == 0
    assert await database.book_claims.count_documents({}) == 0


async def test_a_bad_folder_writes_nothing(database, tmp_path, capsys):
    folder_of(tmp_path, PERSON, {**OTHER, "design": "nope"})
    assert await seed_unclaimed.run(database, args(tmp_path, write=True)) == 1
    assert "Nothing written" in capsys.readouterr().err
    assert await database.books.count_documents({}) == 0


async def test_remove_takes_only_what_the_seeder_added(client, database, tmp_path):
    from trove.books.samples import seed_samples

    await seed_people(database, tmp_path, PERSON, OTHER)
    samples = await seed_samples(database)
    _, _maya = await member(client, database, "Maya")
    await database.catalogue.insert_one({"_id": "tag-1", "book_id": BOOK_ID, "author_id": "x"})
    await database.weekly_picks.insert_one({"_id": "2026-W50", "book_id": BOOK_ID})
    before = await database.books.count_documents({})

    assert await seed_unclaimed.run(database, args(remove=[], all=True)) == 0
    assert await database.books.count_documents({}) == before
    assert await seed_unclaimed.run(database, args(remove=[], all=True, write=True)) == 0
    assert await database.books.count_documents({}) == samples + 1
    assert await database.books.count_documents({"unclaimed": True}) == 0
    assert await database.book_claims.count_documents({}) == 0
    assert await database.catalogue.count_documents({}) == 0
    assert await database.weekly_picks.count_documents({}) == 0


async def test_remove_by_key_takes_only_that_persons_book_and_claim(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON, OTHER)
    await database.catalogue.insert_one({"_id": f"{BOOK_ID}-1", "book_id": BOOK_ID, "author_id": "x"})

    assert await seed_unclaimed.run(database, args(remove=["ines-varga"])) == 0
    assert 'remove ines-varga: Ines Varga, "Keeping a Small Press Alive"' in capsys.readouterr().out
    assert await database.books.count_documents({}) == 2
    assert await seed_unclaimed.run(database, args(remove=["ines-varga"], write=True)) == 0
    assert [book["unclaimed_key"] async for book in database.books.find({})] == ["tomas-reyes"]
    assert [claim["key"] async for claim in database.book_claims.find({})] == ["tomas-reyes"]
    assert await database.catalogue.count_documents({}) == 0


async def test_remove_with_an_unknown_key_removes_nothing(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON, OTHER)
    assert await seed_unclaimed.run(database, args(remove=["ines-varga", "ines-vraga"], write=True)) == 1
    assert "ines-vraga" in capsys.readouterr().err
    assert await database.books.count_documents({}) == 2


@pytest.mark.parametrize(
    "argv", [["--remove"], ["--remove", "--all", "ines-varga"], ["--all"], ["folder", "--remove", "x"], []]
)
def test_remove_needs_keys_or_all(argv):
    with pytest.raises(SystemExit):
        seed_unclaimed._arguments(argv)


async def test_the_dry_run_lists_seeded_books_whose_file_is_gone(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON, OTHER)
    (tmp_path / "tomas-reyes.json").unlink()
    assert await seed_unclaimed.run(database, args(tmp_path)) == 0
    printed = capsys.readouterr().out
    assert "tomas-reyes: Tomas Reyes" in printed and "--remove tomas-reyes" in printed
    assert printed.count("has no file") == 1
    assert await database.books.count_documents({}) == 2


async def test_a_name_already_on_trove_is_warned_about_but_not_refused(client, database, tmp_path, capsys):
    # The seed file has the alum's personal address; they joined with another one (edge report P1-8).
    await client.post(
        "/auth/signup",
        json={"first_name": "Inés", "last_name": "VARGA", "email": "ixv12@case.edu", "password": PASSWORD},
    )
    await database.users.update_many({}, {"$set": {"is_active": True}})
    namesake = {**copy.deepcopy(OTHER), "full_name": "Tomas  Reyes"}
    await seed_people(database, tmp_path, OTHER)
    (tmp_path / "tomas-reyes.json").unlink()
    loaded = unclaimed.load_folder(
        folder_of(tmp_path, PERSON, {**namesake, "key": "tomas-reyes-2", "email": "t@example.com"})
    )
    warnings = await unclaimed.name_warnings(database, loaded.people)
    assert warnings == [
        "ines-varga: a member is already called Ines Varga",
        "tomas-reyes-2: a book on Trove is already by Tomas  Reyes",
    ]
    assert await unclaimed.check_against_database(database, loaded.people) == []
    assert await seed_unclaimed.run(database, args(tmp_path)) == 0
    assert "Check these names" in capsys.readouterr().out


async def test_reseeding_the_same_person_is_not_a_name_match(database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    assert await unclaimed.name_warnings(database, unclaimed.load_folder(tmp_path).people) == []


async def tag_every_chapter(database, book_id: str, count: int) -> None:
    # As --tag or scripts/tag_books.py --write saves them: one catalogue document per chapter, keyed by chapter id.
    for n in range(1, count + 1):
        await database.catalogue.insert_one({"_id": f"{book_id}-{n}", "book_id": book_id, "author_id": "x"})


async def tagged_chapters(database) -> list[str]:
    return sorted([document["_id"] async for document in database.catalogue.find({})])


async def test_reseeding_with_fewer_chapters_drops_the_removed_chapters_tags(database, tmp_path):
    four = copy.deepcopy(PERSON)
    four["chapters"].append(
        {
            "title": "Selling at readings",
            "text": "Readings were where the books found their people.",
            "quotes": ["q"],
        }
    )
    await seed_people(database, tmp_path, four)
    await tag_every_chapter(database, BOOK_ID, 4)
    await seed_people(database, tmp_path, PERSON)
    assert await tagged_chapters(database) == [f"{BOOK_ID}-1", f"{BOOK_ID}-2", f"{BOOK_ID}-3"]


async def test_reseeding_a_rewritten_or_moved_chapter_drops_its_tags(database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    await tag_every_chapter(database, BOOK_ID, 3)
    changed = copy.deepcopy(PERSON)
    changed["chapters"][0], changed["chapters"][1] = changed["chapters"][1], changed["chapters"][0]
    await seed_people(database, tmp_path, changed)
    assert await tagged_chapters(database) == [f"{BOOK_ID}-3"]
    await seed_people(database, tmp_path, changed)
    assert await tagged_chapters(database) == [f"{BOOK_ID}-3"]


async def test_samples_removal_never_touches_unclaimed_books(database, tmp_path):
    from trove.books.samples import remove_samples, seed_samples

    await seed_people(database, tmp_path, PERSON)
    await seed_samples(database)
    await remove_samples(database)
    assert await database.books.count_documents({}) == 1


async def test_tag_tags_the_seeded_books_for_search(database, tmp_path, monkeypatch):
    monkeypatch.setattr("trove.ai.client.get_claude", lambda: ScriptedClaude())
    folder_of(tmp_path, PERSON)
    assert await seed_unclaimed.run(database, args(tmp_path, write=True, tag=True)) == 0
    tags = await database.catalogue.find({"book_id": BOOK_ID}).to_list()
    assert len(tags) == 3 and {tag["author_id"] for tag in tags} == {f"unclaimed-{BOOK_ID}"}


def test_the_seeder_runs_only_on_dev_databases_or_live_by_name(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "mongodb_uri", "mongodb://example")
    monkeypatch.setattr(settings, "mongodb_database", "trove_dev_someone")
    assert seed_unclaimed._database_allowed(settings, live=False) is None
    assert seed_unclaimed._database_allowed(settings, live=True) is not None
    monkeypatch.setattr(settings, "mongodb_database", "trove_prod")
    assert seed_unclaimed._database_allowed(settings, live=False) is not None
    assert seed_unclaimed._database_allowed(settings, live=True) is None
    monkeypatch.setattr(settings, "mongodb_database", "trove_test_x")
    assert seed_unclaimed._database_allowed(settings, live=False) is not None


# On the site: reads like any book, can't be checked out, private details stay private


@pytest.fixture
async def seeded(database, tmp_path):
    return await seed_people(database, tmp_path, PERSON)


def assert_private(text: str) -> None:
    for private in (
        "ines.varga@example.com",
        "Ines.Varga@example.com",
        SECRET_NOTE,
        "invented interview notes",
    ):
        assert private not in text, private


async def test_visitors_see_it_with_the_full_name_and_the_unclaimed_flag(client, seeded):
    shelf = await client.get("/books")
    [card] = shelf.json()["books"]
    assert card["author_name"] == "Ines Varga" and card["unclaimed"] is True
    opened = await client.get(f"/books/{BOOK_ID}")
    assert opened.json()["unclaimed"] is True and opened.json()["title"] == "Keeping a Small Press Alive"
    assert_private(shelf.text + opened.text)


SOURCE = {
    "source_line": "Written from their words in an invented magazine (2025)",
    "source_url": "https://example.com/interview",
}


def test_the_source_line_and_link_are_optional_and_checked(tmp_path):
    assert problems_for(tmp_path, **SOURCE) == []
    assert problems_for(tmp_path, source_url="not a link")
    assert problems_for(tmp_path, source_line="Write to ines@example.com")


async def test_an_older_source_line_is_served_plainly_on_the_book_only(client, database, tmp_path):
    await seed_people(database, tmp_path, {**copy.deepcopy(PERSON), **SOURCE})
    stored = await database.books.find_one({"_id": BOOK_ID})
    assert (stored["source_line"], stored["source_url"]) == (SOURCE["source_line"], SOURCE["source_url"])
    opened = (await client.get(f"/books/{BOOK_ID}")).json()
    # Only the stored plain form, which the one-line format can't show: no note.
    assert opened["source_note"] is None
    assert "invented magazine" not in (await client.get("/books")).text


async def test_the_source_note_names_each_source_with_its_link(client, database, tmp_path):
    sources = [
        {
            "name": "an invented magazine",
            "url": "https://example.com/interview",
            "year": 2024,
            "kind": "interview",
        }
    ]
    await seed_people(database, tmp_path, {**copy.deepcopy(PERSON), "sources": sources})
    assert (await client.get(f"/books/{BOOK_ID}")).json()["source_note"] == [
        {"name": "an invented magazine", "url": "https://example.com/interview", "year": 2024}
    ]


async def test_the_plate_shows_the_seeded_cwru_degrees_without_a_tick(client, database, tmp_path):
    cwru = [
        {"school": "Weatherhead School of Management", "degree": "PhD", "year": 2026},
        {"program": "BS Physics"},
    ]
    await seed_people(database, tmp_path, {**copy.deepcopy(PERSON), "cwru": cwru})
    assert (await client.get(f"/books/{BOOK_ID}")).json()["author_cwru"] == {
        "line": "PhD, Weatherhead School of Management \u00b7 2026; BS Physics",
        "verified": False,
    }


def test_at_most_two_sources_each_once_and_a_web_address_named_by_its_kind():
    sources = [
        {"name": "Weatherhead News", "url": "https://example.com/a", "year": 2019, "kind": "interview"},
        {"name": "someone.com blog", "url": "https://someone.com/1", "year": 2020, "kind": "essay"},
        {"name": "someone.com blog", "url": "https://someone.com/2", "year": 2021, "kind": "essay"},
        {"name": "A third one", "url": "https://example.com/c", "kind": "podcast"},
    ]
    person = unclaimed.SeedPerson.model_validate({**copy.deepcopy(PERSON), "sources": sources})
    assert unclaimed.source_note(person) == [
        {"name": "Weatherhead News", "url": "https://example.com/a", "year": 2019},
        {"name": "Personal blog", "url": "https://someone.com/1", "year": 2020},
    ]


async def test_a_members_book_is_not_marked_unclaimed(client, database, seeded):
    await member(client, database, "Maya")
    client.cookies.clear()
    flags = {card["title"]: card["unclaimed"] for card in (await client.get("/books")).json()["books"]}
    assert flags == {"Keeping a Small Press Alive": True, "Maya's book": False}


async def test_nobody_can_check_it_out(client, database, seeded, monkeypatch, fake_claude):
    sent = []

    async def record(*_args, **details):
        sent.append(details)

    monkeypatch.setattr("trove.checkouts.router.notify_checkout_requested", record)
    _, sam = await member(client, database, "Sam", with_book=False)
    response = await check_out(client, sam, BOOK_ID)
    assert response.status_code == 409
    assert response.json()["detail"] == "This book can\u2019t be checked out."
    assert sent == [] and await database.checkouts.count_documents({}) == 0
    # The same answer on every route, and the same as for a sample book.
    for url, body in (("/checkouts/start-note", {"book_id": BOOK_ID}),):
        refused = await client.post(url, json=body, headers=sam)
        assert (refused.status_code, refused.json()["detail"]) == (
            409,
            "This book can\u2019t be checked out.",
        ), url
    opening = await client.get(f"/checkouts/for-book/{BOOK_ID}", headers=sam)
    assert (opening.status_code, opening.json()["detail"]) == (409, "This book can\u2019t be checked out.")


async def test_a_member_is_never_its_author(client, database, seeded):
    _, sam = await member(client, database, "Sam", with_book=False)
    assert (await client.get("/books/me", headers=sam)).json() is None
    assert (await client.get("/books/me/state", headers=sam)).json() == {"state": "none"}
    spark = await client.post(
        "/interview/sparks", json={"book_id": BOOK_ID, "chapter_id": f"{BOOK_ID}-1"}, headers=sam
    )
    assert spark.status_code == 200


async def test_deleting_an_account_leaves_unclaimed_books_and_claims(client, database, seeded):
    _, sam = await member(client, database, "Sam")
    await client.post(
        "/interview/sparks", json={"book_id": BOOK_ID, "chapter_id": f"{BOOK_ID}-1"}, headers=sam
    )
    deleted = await client.request("DELETE", "/auth/me", json={"email": "sam@example.com"}, headers=sam)
    assert deleted.status_code == 204
    assert await database.books.count_documents({"_id": BOOK_ID}) == 1
    assert await database.book_claims.count_documents({"_id": BOOK_ID}) == 1


async def test_it_is_never_recommended(client, database, seeded, fake_claude):
    # Recommendations only choose books that can be checked out (Josef, 2026-12-07).
    sam_id, sam = await member(client, database, "Sam")
    await member(client, database, "Maya")
    await database.books.update_one(
        {"author_id": sam_id}, {"$set": {"blurb": "Printing poetry in a garage, and selling it at readings."}}
    )
    fake_claude.responses.append(text_message("{}"))
    await client.get("/discovery/recommendation", headers=sam)
    sent = json.dumps(fake_claude.requests[0]["messages"])
    assert BOOK_ID not in sent and "Keeping a Small Press Alive" not in sent
    assert_private(sent)


async def test_a_stored_recommendation_of_it_is_dropped(client, database, seeded, fake_claude):
    from trove.discovery import service as discovery

    sam_id, sam = await member(client, database, "Sam")
    own = await database.books.find_one({"author_id": sam_id})
    book = await database.books.find_one({"_id": BOOK_ID})
    now = discovery.datetime.now(discovery.UTC)
    await database.recommendations.insert_one(
        {
            "user_id": sam_id,
            "book_id": BOOK_ID,
            "reason": "Stored before the rule.",
            "version": discovery.RECOMMENDATION_VERSION,
            "source_fingerprint": discovery._fingerprint(own),
            "book_fingerprint": discovery._fingerprint(book, candidate=True),
            "created_at": now,
            "expires_at": now + discovery.timedelta(days=1),
        }
    )
    # Nothing else on the shelf to recommend, so the stored one isn't reused and there's no paid call.
    response = await client.get("/discovery/recommendation", headers=sam)
    assert response.json()["state"] == "empty_shelf"
    assert fake_claude.requests == []


async def test_search_finds_it_by_its_author_s_name(client, database, seeded):
    _, sam = await member(client, database, "Sam", with_book=False)
    response = await client.get("/discovery/search", params={"q": "Varga"}, headers=sam)
    assert [result["book"]["id"] for result in response.json()["results"]] == [BOOK_ID]
    assert_private(response.text)


async def test_search_s_best_match_can_be_unclaimed(client, database, seeded, fake_claude):
    # Unclaimed books stay in search, for the hand and the Librarian's answer (Josef, 2026-12-07).
    from tests.test_librarian_search import answer, events
    from trove.discovery import search

    search.forget_shelf()
    _, sam = await member(client, database, "Sam", with_book=False)
    hand = (await client.get("/discovery/words", params={"q": "poetry"}, headers=sam)).json()
    assert hand["book_ids"][0] == BOOK_ID
    books = await database.books.find().to_list()
    fake_claude.responses.append(
        text_message(answer(books, "Keeping a Small Press Alive", "The first print run"))
    )
    response = await client.post("/discovery/librarian", json={"need": "start a small press"}, headers=sam)
    [best] = [event for event in events(response) if event["type"] == "pick"]
    assert best["book_id"] == BOOK_ID
    search.forget_shelf()


async def test_it_is_never_the_weekly_pick(client, database, seeded):
    # The pick leads to Ask to check out, so it only chooses books that can be (Josef, 2026-12-07).
    maya_id, _ = await member(client, database, "Maya")
    await database.books.update_one(
        {"author_id": maya_id},
        {"$set": {"chapters.0.text": "Short. Pick the lab for the people, not the project."}},
    )
    from trove.discovery.service import week_of

    week = week_of(discovery_now())
    # A pick and a runner-up stored before the rule are chosen again.
    for key in (week, f"{week}-runner-up"):
        await database.weekly_picks.insert_one(
            {
                "_id": key,
                "book_id": BOOK_ID,
                "quote": "We sold every copy out of a canvas bag at readings.",
                "chapter_title": "The first print run",
            }
        )
    client.cookies.clear()
    pick = (await client.get("/discovery/pick")).json()
    assert pick["book"]["id"] != BOOK_ID and pick["book"]["unclaimed"] is False
    assert (await database.weekly_picks.find_one({"_id": week}))["book_id"] != BOOK_ID
    # Maya's own book is the pick, so she gets the runner-up, which is never the unclaimed one either: here
    # there's no other book, so none.
    from trove.discovery.service import librarians_pick

    assert pick["book"]["id"] == (await database.books.find_one({"author_id": maya_id}))["_id"]
    assert (await librarians_pick(database, reader_id=maya_id)).book is None


async def test_it_stands_in_as_the_pick_while_no_book_can_be_checked_out(client, database, seeded):
    # A library of only partner books still has a pick, to read (Josef, 2026-12-14), until a member's book is up.
    from trove.discovery.service import week_of

    week = week_of(discovery_now())
    client.cookies.clear()
    pick = (await client.get("/discovery/pick")).json()
    assert pick["book"]["id"] == BOOK_ID and pick["book"]["can_check_out"] is False and pick["quote"]
    assert (await database.weekly_picks.find_one({"_id": week}))["stand_in"] is True
    maya_id, _ = await member(client, database, "Maya")
    await database.books.update_one(
        {"author_id": maya_id},
        {"$set": {"chapters.0.text": "Short. Pick the lab for the people, not the project."}},
    )
    client.cookies.clear()
    pick = (await client.get("/discovery/pick")).json()
    assert pick["book"]["id"] == (await database.books.find_one({"author_id": maya_id}))["_id"]


def discovery_now():
    from datetime import UTC, datetime

    return datetime.now(UTC)


async def test_the_claim_collection_has_its_indexes(database, tmp_path):
    from trove.auth.service import ensure_indexes

    await ensure_indexes(database)
    indexes = await database.book_claims.index_information()
    index = indexes["book_claims_email_unique_present"]
    assert index["unique"] is True and index["partialFilterExpression"] == {"email": {"$type": "string"}}


async def test_an_older_full_email_index_is_replaced(database):
    from trove.auth.service import ensure_indexes

    await database.book_claims.create_index("email", unique=True, name="book_claims_email_unique")
    await ensure_indexes(database)
    assert "book_claims_email_unique" not in await database.book_claims.index_information()


# A book can be seeded before we have its person's address (Josef, 2026-12-09).


async def test_books_can_be_seeded_without_an_email(database, tmp_path):
    from trove.auth.service import ensure_indexes

    await ensure_indexes(database)
    no_address = {key: value for key, value in PERSON.items() if key != "email"}
    other = {key: value for key, value in OTHER.items() if key != "email"}
    loaded = unclaimed.load_folder(folder_of(tmp_path, no_address, other))
    assert loaded.problems == []
    assert await unclaimed.check_against_database(database, loaded.people) == []
    assert any("no claim email yet" in line for line in await unclaimed.plan(database, loaded.people))
    await unclaimed.seed(database, loaded.people)
    assert await database.books.count_documents({"unclaimed": True}) == 2
    claim = await database.book_claims.find_one({"_id": BOOK_ID})
    assert "email" not in claim and claim["key"] == "ines-varga"


async def test_taking_an_email_out_of_a_file_drops_it_from_the_claim(database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    (tmp_path / "ines-varga.json").unlink()
    await seed_people(database, tmp_path, {key: value for key, value in PERSON.items() if key != "email"})
    assert "email" not in await database.book_claims.find_one({"_id": BOOK_ID})


# Deleted books stay gone for good (Josef, 2026-12-07): a reseed never brings one back, until --unforget.


async def keys_on_shelf(database) -> list[str]:
    return sorted(
        [book["unclaimed_key"] async for book in database.books.find({"unclaimed_key": {"$exists": True}})]
    )


async def test_a_person_removed_by_key_is_skipped_by_every_later_seed(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON, OTHER)
    assert await seed_unclaimed.run(database, args(remove=["ines-varga"], write=True)) == 0
    capsys.readouterr()

    assert await seed_unclaimed.run(database, args(tmp_path)) == 0
    out = capsys.readouterr().out
    assert (
        "skip   ines-varga: Ines Varga was removed with --remove and stays gone (--unforget ines-varga allows it again)"
        in out
    )
    assert "Add --write to seed 1 book." in out
    assert await seed_unclaimed.run(database, args(tmp_path, write=True)) == 0
    assert "Skipped 1 deleted for good." in capsys.readouterr().out
    assert await keys_on_shelf(database) == ["tomas-reyes"]
    assert await database.book_claims.count_documents({"_id": BOOK_ID}) == 0
    # Seeding through the library call, not just the script, skips them too.
    alone = tmp_path / "alone"
    alone.mkdir()
    assert [book["unclaimed_key"] for book in await seed_people(database, alone, PERSON)] == []


async def test_remove_all_keeps_everyone_it_removed_gone(database, tmp_path):
    await seed_people(database, tmp_path, PERSON, OTHER)
    assert await seed_unclaimed.run(database, args(remove=[], all=True, write=True)) == 0
    assert await seed_unclaimed.run(database, args(tmp_path, write=True)) == 0
    assert await keys_on_shelf(database) == []


async def test_a_dry_run_remove_leaves_no_tombstone(database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    assert await seed_unclaimed.run(database, args(remove=["ines-varga"])) == 0
    assert await database.unclaimed_tombstones.count_documents({}) == 0


async def test_a_claimed_book_deleted_with_its_account_is_never_reseeded(client, database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON)
    sam_id, sam = await member(client, database, "Sam", with_book=False)
    # What a claim will do (the flow isn't built yet): the book becomes the member's, and keeps its key.
    await database.books.update_one({"_id": BOOK_ID}, {"$set": {"unclaimed": False, "author_id": sam_id}})
    deleted = await client.request("DELETE", "/auth/me", json={"email": "sam@example.com"}, headers=sam)
    assert deleted.status_code == 204
    assert await database.books.count_documents({"_id": BOOK_ID}) == 0

    assert await seed_unclaimed.run(database, args(tmp_path, write=True)) == 0
    assert "Ines Varga was deleted with its member's account and stays gone" in capsys.readouterr().out
    assert await keys_on_shelf(database) == []


async def test_deleting_an_ordinary_members_account_leaves_no_tombstone(client, database):
    _, sam = await member(client, database, "Sam")
    await client.request("DELETE", "/auth/me", json={"email": "sam@example.com"}, headers=sam)
    assert await database.unclaimed_tombstones.count_documents({}) == 0


async def test_the_tombstone_keeps_no_name(database, tmp_path):
    await seed_people(database, tmp_path, PERSON)
    await unclaimed.remove_seeded(database, ["ines-varga"])
    [stone] = await database.unclaimed_tombstones.find({}).to_list()
    assert stone["_id"] == BOOK_ID and stone["reason"] == "removed"
    assert "ines" not in str(stone).lower()


async def test_unforget_lets_a_removed_person_be_seeded_again(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON)
    await unclaimed.remove_seeded(database, ["ines-varga"])
    capsys.readouterr()

    assert await seed_unclaimed.run(database, args(unforget=["ines-varga"])) == 0
    assert "unforget ines-varga" in capsys.readouterr().out
    assert await database.unclaimed_tombstones.count_documents({}) == 1
    assert await seed_unclaimed.run(database, args(unforget=["ines-varga"], write=True)) == 0
    assert await database.unclaimed_tombstones.count_documents({}) == 0
    # Unforgetting adds nothing by itself; the next seed does.
    assert await keys_on_shelf(database) == []
    assert await seed_unclaimed.run(database, args(tmp_path, write=True)) == 0
    assert await keys_on_shelf(database) == ["ines-varga"]


async def test_unforget_with_a_key_that_was_never_removed_changes_nothing(database, tmp_path, capsys):
    await seed_people(database, tmp_path, PERSON, OTHER)
    await unclaimed.remove_seeded(database, ["ines-varga"])
    assert await seed_unclaimed.run(database, args(unforget=["ines-varga", "tomas-reyes"], write=True)) == 1
    assert "tomas-reyes was never removed or deleted" in capsys.readouterr().err
    assert await database.unclaimed_tombstones.count_documents({}) == 1


@pytest.mark.parametrize(
    "argv",
    [
        ["--unforget"],
        ["folder", "--unforget", "x"],
        ["--remove", "x", "--unforget", "y"],
        ["--unforget", "x", "--tag"],
    ],
)
def test_unforget_takes_only_keys(argv):
    with pytest.raises(SystemExit):
        seed_unclaimed._arguments(argv)


def test_unforget_parses_its_keys():
    arguments = seed_unclaimed._arguments(["--unforget", "ines-varga", "tomas-reyes", "--write"])
    assert arguments.unforget == ["ines-varga", "tomas-reyes"] and arguments.write
