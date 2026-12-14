"""Partner shelves (Josef, 2026-12-09): books seeded with a partner's shelf key stand on a shelf of their own in the
library, titled "From the Veale Institute" and nothing else. Every person here is invented."""

import copy
from pathlib import Path

from tests.test_unclaimed_books import OTHER, PERSON, folder_of, seed_people
from trove.books import unclaimed

VEALE = {**copy.deepcopy(PERSON), "shelf": "veale"}


async def test_a_seeded_book_with_a_shelf_stands_on_that_partner_shelf(client, database, tmp_path):
    await seed_people(database, tmp_path, VEALE, OTHER)
    response = await client.get("/books/partner-shelves")
    assert response.status_code == 200
    shelves = response.json()["shelves"]
    assert [(shelf["key"], shelf["title"]) for shelf in shelves] == [("veale", "From the Veale Institute")]
    assert [book["title"] for book in shelves[0]["books"]] == ["Keeping a Small Press Alive"]
    # The books are the same shelf cards as anywhere: nothing about the partner is added to them.
    book = shelves[0]["books"][0]
    assert (
        book["author_name"] == "Ines Varga" and book["unclaimed"] is True and book["can_check_out"] is False
    )
    assert set(book) == set((await client.get("/books")).json()["books"][0])


async def test_recently_added_leaves_partner_books_to_their_own_shelf(client, database, tmp_path):
    # QC, 2026-12-10: the newest books were all Veale's, so Recently added opened exactly as the Veale shelf did.
    await seed_people(database, tmp_path, VEALE, OTHER)
    recent = (await client.get("/books")).json()["books"]
    assert unclaimed.book_id_of("ines-varga") not in [book["id"] for book in recent]
    assert recent != [] and all(book["author_name"] != "Ines Varga" for book in recent)


async def test_a_partner_shelf_holds_more_books_than_a_shelf_page(client, database, tmp_path):
    # Search reads partner books through these shelves: one left off could never be found.
    await seed_people(database, tmp_path, VEALE)
    seeded = await database.books.find_one({"_id": unclaimed.book_id_of("ines-varga")})
    await database.books.insert_many(
        [{**seeded, "_id": f"copy-{n}", "author_id": f"author-{n}"} for n in range(80)]
    )
    shelves = (await client.get("/books/partner-shelves")).json()["shelves"]
    assert len(shelves[0]["books"]) == 81


async def test_with_no_partner_books_there_is_no_shelf(client, database, tmp_path):
    await seed_people(database, tmp_path, OTHER)
    assert (await client.get("/books/partner-shelves")).json() == {"shelves": []}


async def test_a_book_off_the_shelf_is_not_on_the_partner_shelf(client, database, tmp_path):
    await seed_people(database, tmp_path, VEALE)
    await database.books.update_one(
        {"_id": unclaimed.book_id_of("ines-varga")}, {"$set": {"status": "taken_down"}}
    )
    assert (await client.get("/books/partner-shelves")).json() == {"shelves": []}


async def test_reseeding_without_the_shelf_takes_the_book_off_it(client, database, tmp_path):
    await seed_people(database, tmp_path, VEALE)
    # The same file, now without the shelf.
    await seed_people(database, tmp_path, PERSON)
    assert (await client.get("/books/partner-shelves")).json() == {"shelves": []}


def test_an_unknown_shelf_is_refused(tmp_path: Path):
    loaded = unclaimed.load_folder(folder_of(tmp_path, {**PERSON, "shelf": "nowhere"}))
    assert loaded.people == [] and any("Unknown shelf 'nowhere'" in problem for problem in loaded.problems)


def test_every_veale_file_is_on_the_veale_shelf():
    folder = Path(__file__).resolve().parents[2] / "docs" / "notes" / "veale-alumni" / "books"
    loaded = unclaimed.load_folder(folder)
    assert loaded.problems == []
    assert len(loaded.people) == 53 and {person.shelf for person in loaded.people} == {"veale"}
