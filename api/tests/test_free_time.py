"""Free time (boards Checkout2Time and Checkout3Change, 12-07): the author shares stretches, the reader picks a
half-hour inside them from 2 hours ahead to 3 weeks out, either can move it without a second yes, and a confirmed
half-hour leaves both people's free time in their other checkouts."""

from datetime import UTC, datetime, timedelta

from tests.test_checkouts import check_out, member
from tests.test_meetings import slot
from trove.meetings.service import free_to_pick, pick_window


def stretch(start: datetime, hours: float) -> dict:
    return {"start": start.isoformat(), "end": (start + timedelta(hours=hours)).isoformat()}


def spans(items: list[dict]) -> list[tuple[datetime, datetime]]:
    return [(datetime.fromisoformat(i["start"]), datetime.fromisoformat(i["end"])) for i in items]


async def accepted(client, database, reader="Sam", author="Maya"):
    _, maya = await member(client, database, author)
    _, sam = await member(client, database, reader)
    checkout_id = (await check_out(client, sam, f"book-of-{author.lower()}")).json()["id"]
    await client.post(f"/checkouts/{checkout_id}/accept", headers=maya)
    return checkout_id, maya, sam


async def share(client, headers, checkout_id, *stretches):
    return await client.put(
        f"/meetings/{checkout_id}/free-time", json={"stretches": list(stretches)}, headers=headers
    )


async def pick(client, headers, checkout_id, start: datetime):
    return await client.put(
        f"/meetings/{checkout_id}/pick", json={"start": start.isoformat()}, headers=headers
    )


async def notes(client, headers, checkout_id) -> list[tuple]:
    thread = (await client.get(f"/messages/{checkout_id}", headers=headers)).json()
    return [
        (
            m["event"]["kind"],
            m["event"]["by_me"],
            m["event"]["at"] and datetime.fromisoformat(m["event"]["at"]),
        )
        for m in thread["messages"]
        if m["kind"] == "note"
    ]


async def test_the_author_shares_free_time_and_the_reader_picks(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    tuesday, wednesday = slot(2, 10), slot(3, 14)
    shared = await share(client, maya, checkout_id, stretch(tuesday, 2), stretch(wednesday, 2))
    assert shared.status_code == 200
    assert spans(shared.json()["my_free_time"]) == [
        (tuesday, tuesday + timedelta(hours=2)),
        (wednesday, wednesday + timedelta(hours=2)),
    ]
    view = (await client.get(f"/meetings/{checkout_id}", headers=sam)).json()
    assert spans(view["their_free_time"]) == spans(shared.json()["my_free_time"])
    assert view["their_free_time_passed"] is False

    # Any half-hour inside it, on the hour or the half hour.
    picked = await pick(client, sam, checkout_id, wednesday + timedelta(minutes=90))
    assert picked.status_code == 200
    assert datetime.fromisoformat(picked.json()["start"]) == wednesday + timedelta(minutes=90)
    assert picked.json()["picked_by"] == "you"
    assert (await client.get(f"/meetings/{checkout_id}", headers=maya)).json()["picked_by"] == "them"

    # Every step is a note, worded for each person on their own screen.
    assert await notes(client, sam, checkout_id) == [
        ("said_yes", False, None),
        ("free_time_shared", False, None),
        ("time_confirmed", True, wednesday + timedelta(minutes=90)),
    ]
    assert [by_me for _, by_me, _ in await notes(client, maya, checkout_id)] == [True, True, False]
    # And the checkout says so.
    reading = (await client.get("/checkouts", headers=sam)).json()["reading"][0]
    assert (reading["step"], datetime.fromisoformat(reading["meeting_start"])) == (
        "scheduled",
        wednesday + timedelta(minutes=90),
    )


async def test_picks_must_fit_inside_their_free_time(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    start = slot(2, 10)
    await share(client, maya, checkout_id, stretch(start, 1))
    for outside in (
        start - timedelta(minutes=30),
        start + timedelta(minutes=60),
        start + timedelta(minutes=45),
    ):
        assert (await pick(client, sam, checkout_id, outside)).status_code == 422
    # Your own free time isn't for you to pick from.
    await share(client, sam, checkout_id, stretch(slot(4, 10), 1))
    assert (await pick(client, sam, checkout_id, slot(4, 10))).status_code == 422
    assert (await pick(client, maya, checkout_id, slot(4, 10))).status_code == 200


async def test_picks_start_2_hours_ahead_and_go_3_weeks_out(client, database):
    now = datetime.now(UTC)
    earliest, latest = pick_window(now)
    assert timedelta(hours=2) <= earliest - now < timedelta(hours=2, minutes=30)
    assert earliest.minute in (0, 30) and latest.minute in (0, 30)
    assert (
        timedelta(days=21) - timedelta(hours=1) < latest - now <= timedelta(days=21) - timedelta(minutes=30)
    )

    checkout_id, maya, sam = await accepted(client, database)
    soon = earliest - timedelta(minutes=30)
    await share(client, maya, checkout_id, stretch(soon, 3))
    view = (await client.get(f"/meetings/{checkout_id}", headers=sam)).json()
    # Free time too soon to pick is left out of what they can pick from.
    assert spans(view["their_free_time"])[0][0] == earliest
    assert datetime.fromisoformat(view["picks_from"]) == earliest
    too_soon = await pick(client, sam, checkout_id, soon)
    assert (too_soon.status_code, "2 hours ahead" in too_soon.json()["detail"]) == (422, True)
    # Free time can't be shared past the window.
    assert (
        await share(client, maya, checkout_id, stretch(latest + timedelta(hours=1), 1))
    ).status_code == 422


def test_free_time_splits_around_taken_half_hours():
    now = datetime(2027, 1, 4, 8, 0, tzinfo=UTC)
    day = datetime(2027, 1, 5, 15, 30, tzinfo=UTC)
    stretches = [
        (day, day + timedelta(hours=1, minutes=30)),
        (day + timedelta(hours=1), day + timedelta(hours=2)),
    ]
    taken = {day + timedelta(minutes=30)}
    assert free_to_pick(stretches, now, taken) == [
        (day, day + timedelta(minutes=30)),
        (day + timedelta(hours=1), day + timedelta(hours=2)),
    ]


async def test_bad_free_time_is_refused(client, database):
    checkout_id, maya, _ = await accepted(client, database)
    start = slot(2, 10)
    bad = [
        {
            "start": start.isoformat(),
            "end": (start + timedelta(minutes=15)).isoformat(),
        },  # not on the half hour
        {"start": start.isoformat(), "end": start.isoformat()},  # empty
        stretch(start, 25),  # longer than a day
        {"start": start.replace(tzinfo=None).isoformat(), "end": (start + timedelta(hours=1)).isoformat()},
    ]
    for item in bad:
        assert (await share(client, maya, checkout_id, item)).status_code == 422, item
    assert (await share(client, maya, checkout_id, *[stretch(slot(2, 10), 0.5)] * 41)).status_code == 422
    # Overlapping stretches are joined; past ones dropped.
    shared = await share(
        client, maya, checkout_id, stretch(start, 1), stretch(start + timedelta(minutes=30), 1)
    )
    assert spans(shared.json()["my_free_time"]) == [(start, start + timedelta(minutes=90))]


async def test_moving_the_meeting_needs_no_second_yes(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    thursday, friday = slot(3, 16), slot(4, 10)
    await share(client, maya, checkout_id, stretch(thursday, 1), stretch(friday, 1))
    await pick(client, sam, checkout_id, thursday)
    moved = await pick(client, sam, checkout_id, friday)
    assert datetime.fromisoformat(moved.json()["start"]) == friday
    assert (await notes(client, maya, checkout_id))[-1] == ("time_moved", False, friday)
    # The author can move it too, inside the reader's free time once he has shared some.
    await share(client, sam, checkout_id, stretch(slot(5, 12), 1))
    assert (await pick(client, maya, checkout_id, slot(5, 12))).status_code == 200


async def test_changing_free_time_puts_off_a_time_it_no_longer_holds(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    thursday, friday = slot(3, 16), slot(4, 10)
    await share(client, maya, checkout_id, stretch(thursday, 1))
    await pick(client, sam, checkout_id, thursday)

    # Still inside: it stays.
    kept = await share(client, maya, checkout_id, stretch(thursday - timedelta(hours=1), 2))
    assert datetime.fromisoformat(kept.json()["start"]) == thursday
    assert (await notes(client, sam, checkout_id))[-1] == ("free_time_changed", False, None)

    # Not any more: "Thursday at 4:00 is off", and Sam picks again.
    changed = await share(client, maya, checkout_id, stretch(friday, 1))
    assert (changed.json()["start"], changed.json()["picked_by"]) == (None, None)
    assert (await notes(client, sam, checkout_id))[-1] == ("free_time_changed", False, thursday)
    reading = (await client.get("/checkouts", headers=sam)).json()["reading"][0]
    assert (reading["turn"], reading["step"]) == ("yours", "pick_time")


async def test_a_yes_with_free_time_tells_the_checkouts_it_puts_off(client, database):
    # QC 12-08: a yes painting only tomorrow dropped today's confirmed meetings without a word.
    sam_checkout, maya, sam = await accepted(client, database)
    _, ana = await member(client, database, "Ana")
    thursday, friday = slot(3, 16), slot(4, 10)
    await share(client, maya, sam_checkout, stretch(thursday, 1))
    await pick(client, sam, sam_checkout, thursday)

    ana_checkout = (await check_out(client, ana, "book-of-maya")).json()["id"]
    yes = await client.post(
        f"/checkouts/{ana_checkout}/accept", json={"stretches": [stretch(friday, 1)]}, headers=maya
    )
    assert yes.status_code == 200
    # Sam's time is off, and his conversation says so, as when she changes her free time there.
    assert (await notes(client, sam, sam_checkout))[-1] == ("free_time_changed", False, thursday)
    reading = (await client.get("/checkouts", headers=sam)).json()["reading"][0]
    assert (reading["turn"], reading["step"]) == ("yours", "pick_time")
    # Ana's own conversation only hears the yes.
    assert [kind for kind, _, _ in await notes(client, ana, ana_checkout)] == ["said_yes"]


async def test_an_author_reads_her_own_free_time(client, database):
    # So the yes starts from it: it replaces all of it.
    checkout_id, maya, sam = await accepted(client, database)
    assert (await client.get("/meetings/free-time", headers=maya)).json() == []
    thursday = slot(3, 16)
    await share(client, maya, checkout_id, stretch(thursday, 1))
    mine = (await client.get("/meetings/free-time", headers=maya)).json()
    assert spans(mine) == [(thursday, thursday + timedelta(hours=1))]
    # A reader has none of their own outside a checkout.
    assert (await client.get("/meetings/free-time", headers=sam)).json() == []


async def test_their_times_have_passed(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    start = slot(2, 10)
    await share(client, maya, checkout_id, stretch(start, 1))
    # Her free time is hers, kept apart from the checkout (brief §5).
    await database.free_time.update_one(
        {"_id": (await client.get("/auth/me", headers=maya)).json()["id"]},
        {
            "$set": {
                "stretches": [
                    {
                        "start": datetime.now(UTC) - timedelta(days=1),
                        "end": datetime.now(UTC) - timedelta(hours=23),
                    }
                ]
            }
        },
    )
    view = (await client.get(f"/meetings/{checkout_id}", headers=sam)).json()
    assert (view["their_free_time"], view["their_free_time_passed"]) == ([], True)
    reading = (await client.get("/checkouts", headers=sam)).json()["reading"][0]
    assert reading["step"] == "waiting_for_times"


async def test_a_half_hour_confirmed_elsewhere_is_taken(client, database):
    _, maya = await member(client, database, "Maya")
    _, sam = await member(client, database, "Sam")
    _, ana = await member(client, database, "Ana")
    first = (await check_out(client, sam, "book-of-maya")).json()["id"]
    second = (await check_out(client, ana, "book-of-maya")).json()["id"]
    thursday = slot(3, 16)
    for checkout_id in (first, second):
        await client.post(f"/checkouts/{checkout_id}/accept", headers=maya)
        await share(client, maya, checkout_id, stretch(thursday, 1))
    await pick(client, sam, first, thursday)

    # Ana's view of Maya's free time loses that half-hour ("3:30 to 4, 4:30 to 5" on the board).
    view = (await client.get(f"/meetings/{second}", headers=ana)).json()
    assert spans(view["their_free_time"]) == [
        (thursday + timedelta(minutes=30), thursday + timedelta(hours=1))
    ]
    clash = await pick(client, ana, second, thursday)
    assert (clash.status_code, clash.json()["detail"]) == (409, "That time was just taken.")


async def test_two_picks_at_once_the_first_keeps_it(client, database):
    _, maya = await member(client, database, "Maya")
    _, sam = await member(client, database, "Sam")
    _, ana = await member(client, database, "Ana")
    first = (await check_out(client, sam, "book-of-maya")).json()["id"]
    second = (await check_out(client, ana, "book-of-maya")).json()["id"]
    thursday = slot(3, 16)
    for checkout_id in (first, second):
        await client.post(f"/checkouts/{checkout_id}/accept", headers=maya)
        await share(client, maya, checkout_id, stretch(thursday, 1))
    # Sam's pick landed a moment before Ana's check could see it.
    await database.meetings.update_one(
        {"_id": first},
        {"$set": {"start": thursday, "confirmed_at": datetime.now(UTC) - timedelta(seconds=1)}},
    )
    from trove.meetings import service as meetings_service

    async def nothing_busy(database, checkout, now):
        return {checkout["reader_id"]: set(), checkout["author_id"]: set()}

    original = meetings_service.busy_times
    meetings_service.busy_times = nothing_busy
    try:
        clash = await pick(client, ana, second, thursday)
    finally:
        meetings_service.busy_times = original
    assert (clash.status_code, clash.json()["detail"]) == (409, "That time was just taken.")
    assert (await database.meetings.find_one({"_id": second})).get("start") is None


async def test_a_video_link_posts_no_line(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    url = f"/meetings/{checkout_id}/details"
    await client.put(url, json={"video_link": "https://meet.example.com/abc"}, headers=maya)
    await client.put(url, json={"place_note": "Thwing, by the window"}, headers=maya)
    # The rail shows where; the conversation records actions only (board D1, D2).
    assert await notes(client, sam, checkout_id) == [("said_yes", False, None)]


async def test_the_old_slots_still_work(client, database):
    checkout_id, maya, sam = await accepted(client, database)
    start = slot(2, 15)
    offered = await client.put(
        f"/meetings/{checkout_id}/times", json={"times": [start.isoformat()]}, headers=maya
    )
    assert offered.status_code == 200
    confirmed = await client.put(
        f"/meetings/{checkout_id}/confirm", json={"start": start.isoformat()}, headers=sam
    )
    assert confirmed.status_code == 200
    schema = (await client.get("/openapi.json")).json()["paths"]
    assert schema["/meetings/{checkout_id}/times"]["put"]["deprecated"] is True
    assert schema["/meetings/{checkout_id}/confirm"]["put"]["deprecated"] is True


async def test_a_yes_with_free_time_too_far_off_changes_nothing(client, database):
    _, maya = await member(client, database, "Maya")
    _, sam = await member(client, database, "Sam")
    checkout_id = (await check_out(client, sam, "book-of-maya")).json()["id"]
    url = f"/checkouts/{checkout_id}/accept"

    refused = await client.post(url, json={"stretches": [stretch(slot(30, 10), 1)]}, headers=maya)
    assert (refused.status_code, refused.json()["detail"]) == (422, "Share times up to 3 weeks ahead.")
    assert (await client.get("/checkouts", headers=sam)).json()["reading"][0]["status"] == "waiting"
    assert await notes(client, sam, checkout_id) == []

    # So she can fix the times and still say yes.
    said = await client.post(url, json={"stretches": [stretch(slot(2, 10), 1)]}, headers=maya)
    assert said.status_code == 200
