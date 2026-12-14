"""Arranging one meeting per accepted checkout (docs/trove.md §7).

The author paints when she's free; the reader picks a half-hour inside it, or paints theirs if none works.
Only the two people on the checkout can see or change anything. The meeting is kept in the `meetings`
collection, one document per checkout (its `_id` is the checkout id). An author's free time is hers, not one
checkout's: it's kept in `free_time`, one document per member (`_id` is the member id), and shared across her
checkouts (brief §5). A reader's painted free time stays on the one checkout.
"""

from datetime import UTC, datetime, timedelta

from pymongo import ASCENDING
from pymongo.asynchronous.database import AsyncDatabase

from trove.auth.service import full_names_of, on_account_deleted
from trove.checkouts.service import ACCEPTED, get_checkout_for
from trove.meetings.models import PICK_DAYS, PICK_LEAD_HOURS, SLOT_MINUTES, clean_text
from trove.notifications.service import notify_meeting_reminder

REMINDER_HOURS = 24  # the reminder goes out when the meeting is this close


class MeetingRefused(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


NOT_FOUND = MeetingRefused(404, "Checkout not found.")
# The board's "That time was just taken": confirmed in one of the two people's other checkouts.
TAKEN = "That time was just taken."


async def accepted_checkout(database: AsyncDatabase, checkout_id: str, user_id: str) -> dict:
    """The checkout, if this member is on it and the author said yes. Anything else looks the same."""
    checkout = await get_checkout_for(database, checkout_id, user_id)
    if checkout is None or checkout["status"] != ACCEPTED:
        raise NOT_FOUND
    return checkout


def _offered(meeting: dict | None, user_id: str) -> list[datetime]:
    return [_utc(t) for t in (meeting or {}).get("times", {}).get(user_id, [])]


def _utc(value: datetime) -> datetime:
    # MongoDB hands back naive datetimes; they are always UTC.
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def other_person(checkout: dict, user_id: str) -> str:
    return checkout["author_id"] if user_id == checkout["reader_id"] else checkout["reader_id"]


def view_parts(
    meeting: dict | None,
    checkout: dict,
    user_id: str,
    now: datetime,
    busy: dict[str, set[datetime]] | None = None,
) -> dict:
    """What the meeting page shows this member. A time either person has confirmed in another checkout is
    taken, so it leaves their offered times and free time here (`busy_times`)."""
    busy = busy or {}
    other = other_person(checkout, user_id)
    taken = busy.get(user_id, set()) | busy.get(other, set())
    theirs_shared = stretches_of(meeting, other)
    their_free = free_to_pick(theirs_shared, now, taken)
    earliest, latest = pick_window(now)
    picked_by = (meeting or {}).get("picked_by") if (meeting or {}).get("start") else None
    free_time = {
        "my_free_time": [
            {"start": max(start, now), "end": end}
            for start, end in stretches_of(meeting, user_id)
            if end > now
        ],
        "their_free_time": [{"start": start, "end": end} for start, end in their_free],
        "their_free_time_passed": bool(theirs_shared) and not their_free,
        "picks_from": earliest,
        "picks_until": latest,
        "picked_by": None if picked_by is None else ("you" if picked_by == user_id else "them"),
    }
    mine = [t for t in _offered(meeting, user_id) if t not in busy.get(user_id, set())]
    theirs = [t for t in _offered(meeting, other) if t not in busy.get(other, set())]
    return {
        "my_times": [t for t in mine if t > now],
        "their_times": [t for t in theirs if t > now],
        "shared_times": sorted(t for t in set(mine) & set(theirs) if t > now),
        "start": _utc(meeting["start"]) if meeting and meeting.get("start") else None,
        "video_link": (meeting or {}).get("video_link"),
        "place_note": (meeting or {}).get("place_note"),
        "calendar_stale": calendar_stale(meeting, user_id),
        **free_time,
    }


@on_account_deleted
async def remove_meetings_of(database: AsyncDatabase, user_id: str) -> None:
    """When a member deletes their account, the times they offered, the link and the meeting go too, and so
    does their free time."""
    await database.meetings.delete_many({"$or": [{"reader_id": user_id}, {"author_id": user_id}]})
    await database.free_time.delete_one({"_id": user_id})


async def get_meeting(database: AsyncDatabase, checkout_id: str) -> dict | None:
    meeting = await database.meetings.find_one({"_id": checkout_id})
    if meeting:
        await with_free_time(database, [meeting])
    return meeting


async def meetings_by_checkout(database: AsyncDatabase, checkout_ids: list[str]) -> dict[str, dict]:
    """Contract: the meeting of each of these checkouts that has one, by checkout id, with `start` (the
    confirmed time, if any), `times` and `stretches` (what each person offered), `video_link`, `place_note`
    and `calendar`. For checkouts' index and "Did you meet?"."""
    found = await database.meetings.find(
        {"_id": {"$in": checkout_ids}},
        {
            "start": 1,
            "times": 1,
            "stretches": 1,
            "author_id": 1,
            "video_link": 1,
            "place_note": 1,
            "calendar": 1,
        },
    ).to_list()
    await with_free_time(database, found)
    return {meeting["_id"]: meeting for meeting in found}


async def open_meeting(database: AsyncDatabase, checkout: dict) -> dict:
    """Contract: the meeting of a checkout the author just said yes to, so her free time shows on it at once."""
    return await _ensure(database, checkout, datetime.now(UTC))


async def _ensure(database: AsyncDatabase, checkout: dict, now: datetime) -> dict:
    meeting = await database.meetings.find_one_and_update(
        {"_id": checkout["_id"]},
        {
            "$setOnInsert": {
                "created_at": now,
                "updated_at": now,
                "reader_id": checkout["reader_id"],
                "author_id": checkout["author_id"],
                "book_title": checkout["book_title"],
                "times": {},
            }
        },
        upsert=True,
        return_document=True,
    )
    await with_free_time(database, [meeting])
    return meeting


async def free_time_of(
    database: AsyncDatabase, user_ids: list[str]
) -> dict[str, list[tuple[datetime, datetime]]]:
    """Each of these members' own free time, for those who have shared one."""
    found = database.free_time.find({"_id": {"$in": user_ids}})
    return {
        doc["_id"]: [(_utc(stretch["start"]), _utc(stretch["end"])) for stretch in doc.get("stretches", [])]
        async for doc in found
    }


async def with_free_time(database: AsyncDatabase, meetings: list[dict]) -> None:
    """Put each author's own free time on her meetings (`stretches.<author id>`), where she has shared one, so
    everything that reads a meeting sees it. Meetings from before it was hers keep what they stored."""
    authors = list({meeting["author_id"] for meeting in meetings if meeting.get("author_id")})
    shared = await free_time_of(database, authors) if authors else {}
    for meeting in meetings:
        author = meeting.get("author_id")
        if author in shared:
            meeting["stretches"] = {
                **(meeting.get("stretches") or {}),
                author: [{"start": start, "end": end} for start, end in shared[author]],
            }


def offered_ahead(meeting: dict | None, user_id: str, now: datetime) -> bool:
    """Whether this person has offered a time that can still be picked: free time, or an old-style slot."""
    return any(t > now for t in _offered(meeting, user_id)) or bool(
        free_to_pick(stretches_of(meeting, user_id), now, set())
    )


# Free time (boards Checkout2Time and Checkout3Change, 12-07). Each person can share stretches; the other picks
# a half-hour inside them. Stored on the meeting as `stretches.<member id>`: [{start, end}], merged.
# `picked_from` says whose free time the confirmed half-hour came from, so changing that free time can put it off.


async def ensure_indexes(database: AsyncDatabase) -> None:
    # Reminders scan by start; busy times and the taken check look up each person's confirmed starts.
    await database.meetings.create_index("start", name="meetings_start")
    await database.meetings.create_index(
        [("reader_id", ASCENDING), ("start", ASCENDING)], name="meetings_reader"
    )
    await database.meetings.create_index(
        [("author_id", ASCENDING), ("start", ASCENDING)], name="meetings_author"
    )


HALF_HOUR = timedelta(minutes=SLOT_MINUTES)
UNPICKED = {
    "start": "",
    "picked_by": "",
    "picked_from": "",
    "confirmed_by": "",
    "confirmed_at": "",
    "pick_order": "",
}


def stretches_of(meeting: dict | None, user_id: str) -> list[tuple[datetime, datetime]]:
    stored = (meeting or {}).get("stretches", {}).get(user_id, [])
    return [(_utc(stretch["start"]), _utc(stretch["end"])) for stretch in stored]


def merged(stretches: list[tuple[datetime, datetime]]) -> list[tuple[datetime, datetime]]:
    """Overlapping or touching stretches as one."""
    out: list[tuple[datetime, datetime]] = []
    for start, end in sorted(stretches):
        if out and start <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], end))
        else:
            out.append((start, end))
    return out


def pick_window(now: datetime) -> tuple[datetime, datetime]:
    """The first and last half-hour start that can be picked: from 2 hours ahead (on the next hour or half
    hour) up to 3 weeks out."""
    earliest = now + timedelta(hours=PICK_LEAD_HOURS)
    if earliest.minute % 30 or earliest.second or earliest.microsecond:
        earliest = earliest.replace(minute=0, second=0, microsecond=0) + HALF_HOUR * (
            earliest.minute // 30 + 1
        )
    latest = now + timedelta(days=PICK_DAYS) - HALF_HOUR
    latest = latest.replace(minute=0 if latest.minute < 30 else 30, second=0, microsecond=0)
    return earliest, latest


def free_to_pick(
    stretches: list[tuple[datetime, datetime]], now: datetime, taken: set[datetime]
) -> list[tuple[datetime, datetime]]:
    """The half-hours inside these stretches that can be picked now, joined back into stretches: inside the
    pick window, and not `taken` (confirmed in another checkout)."""
    earliest, latest = pick_window(now)
    halves = []
    for start, end in merged(stretches):
        at = max(start, earliest)
        while at + HALF_HOUR <= end and at <= latest:
            if not overlaps(at, taken):
                halves.append((at, at + HALF_HOUR))
            at += HALF_HOUR
    return merged(halves)


def overlaps(start: datetime, taken: set[datetime]) -> bool:
    """Whether the half-hour at `start` overlaps any of these confirmed half-hours. Starts can sit a quarter
    hour apart (see meetings.models._as_slot), so equal starts aren't the only clash."""
    return any(abs(start - other) < HALF_HOUR for other in taken)


def can_pick(stretches: list[tuple[datetime, datetime]], start: datetime) -> bool:
    return any(begin <= start and start + HALF_HOUR <= end for begin, end in stretches)


def check_free_time(stretches: list[tuple[datetime, datetime]], now: datetime) -> None:
    """Raise MeetingRefused if these can't be shared. Saying yes checks them first, so a refusal there leaves
    the checkout unanswered."""
    _, latest = pick_window(now)
    if any(start > latest for start, _ in stretches):
        raise MeetingRefused(422, f"Share times up to {PICK_DAYS // 7} weeks ahead.")


async def share_free_time(
    database: AsyncDatabase,
    checkout: dict,
    user_id: str,
    stretches: list[tuple[datetime, datetime]],
    now: datetime,
) -> tuple[dict, dict[str, datetime], bool]:
    """Replace this person's free time: the author's own (all her checkouts), or the reader's on this checkout.
    Returns (this checkout's meeting; the confirmed starts this put off, by checkout id; whether they had
    shared free time before).

    A confirmed half-hour picked from their old free time is off once the new free time no longer holds it
    (board C4, "Ingrid changed her free time"). Stretches already over are dropped.
    """
    from trove.checkouts.service import still_accepted

    check_free_time(stretches, now)
    kept = merged([(start, end) for start, end in stretches if end > now])
    stored = [{"start": start, "end": end} for start, end in kept]
    meeting = await _ensure(database, checkout, now)
    had = bool(stretches_of(meeting, user_id))
    if user_id == checkout["author_id"]:
        await database.free_time.update_one(
            {"_id": user_id}, {"$set": {"stretches": stored, "updated_at": now}}, upsert=True
        )
        # Her free time is in every checkout of hers.
        scope = {"author_id": user_id}
    else:
        await database.meetings.update_one(
            {"_id": checkout["_id"]}, {"$set": {f"stretches.{user_id}": stored, "updated_at": now}}
        )
        scope = {"_id": checkout["_id"]}
    picked = await database.meetings.find(
        {**scope, "picked_from": user_id, "start": {"$gt": now}}, {"start": 1}
    ).to_list()
    on = await still_accepted(database, [m["_id"] for m in picked]) if picked else set()
    off = {
        m["_id"]: _utc(m["start"]) for m in picked if m["_id"] in on and not can_pick(kept, _utc(m["start"]))
    }
    for checkout_id, start in off.items():
        await database.meetings.update_one({"_id": checkout_id, "start": start}, {"$unset": UNPICKED})
    return await get_meeting(database, checkout["_id"]) or meeting, off, had


async def pick(
    database: AsyncDatabase, checkout: dict, user_id: str, start: datetime, now: datetime
) -> tuple[dict, datetime | None]:
    """Confirm a half-hour inside the other person's free time, or move the confirmed one there: no second
    yes either way. Returns (the meeting, the start it replaced). Raises MeetingRefused."""
    earliest, latest = pick_window(now)
    if not earliest <= start <= latest:
        raise MeetingRefused(
            422, f"Pick a time from {PICK_LEAD_HOURS} hours ahead to {PICK_DAYS // 7} weeks out."
        )
    meeting = await get_meeting(database, checkout["_id"])
    if not can_pick(stretches_of(meeting, other_person(checkout, user_id)), start):
        raise MeetingRefused(422, "Pick a half-hour inside their free time.")
    if any(overlaps(start, taken) for taken in (await busy_times(database, checkout, now)).values()):
        raise MeetingRefused(409, TAKEN)
    assert meeting is not None  # can_pick needed their stretches on it
    previous = _utc(meeting["start"]) if meeting.get("start") else None
    taken = await _take(
        database, checkout, meeting, user_id, start, now, picked_from=other_person(checkout, user_id)
    )
    return taken, previous


async def _take(
    database: AsyncDatabase,
    checkout: dict,
    meeting: dict,
    user_id: str,
    start: datetime,
    now: datetime,
    *,
    picked_from: str,
) -> dict:
    """Confirm `start` on this meeting, unless another checkout of either person confirmed the same half-hour
    first: then put the meeting back as it was and raise TAKEN."""
    kept = {key: meeting[key] for key in UNPICKED if key in meeting}
    picked = {
        "start": start,
        "picked_by": user_id,
        "picked_from": picked_from,
        "confirmed_by": user_id,
        "confirmed_at": now,
        "updated_at": now,
    }
    # `pick_order` is the database's own timestamp, unique and in the order the writes happened, so the
    # check below agrees on who was first even when both picks land in the same millisecond.
    meeting = await database.meetings.find_one_and_update(
        {"_id": checkout["_id"]},
        {"$set": picked, "$currentDate": {"pick_order": {"$type": "timestamp"}}},
        return_document=True,
    )
    # Two people picking the same half-hour in two checkouts at once: the earlier pick keeps it.
    if await _picked_first_elsewhere(database, checkout, meeting):
        restore: dict = {"$set": kept} if kept else {}
        missing = {key: "" for key in UNPICKED if key not in kept}
        if missing:
            restore["$unset"] = missing
        await database.meetings.update_one({"_id": checkout["_id"]}, restore)
        raise MeetingRefused(409, TAKEN)
    return meeting


async def _picked_first_elsewhere(database: AsyncDatabase, checkout: dict, mine: dict) -> bool:
    """Whether another checkout of either person confirmed this same half-hour before this one did."""
    from trove.checkouts.service import still_accepted

    people = [checkout["reader_id"], checkout["author_id"]]
    rivals = await database.meetings.find(
        {
            "_id": {"$ne": checkout["_id"]},
            "start": {"$gt": mine["start"] - HALF_HOUR, "$lt": mine["start"] + HALF_HOUR},
            "$or": [{"reader_id": {"$in": people}}, {"author_id": {"$in": people}}],
        },
        {"pick_order": 1},
    ).to_list()
    on = await still_accepted(database, [rival["_id"] for rival in rivals]) if rivals else set()
    # A rival confirmed some other way (the old /confirm) has no pick_order and was there first.
    return any(
        rival.get("pick_order") is None or rival["pick_order"] < mine["pick_order"]
        for rival in rivals
        if rival["_id"] in on
    )


async def busy_times(database: AsyncDatabase, checkout: dict, now: datetime) -> dict[str, set[datetime]]:
    """The half-hours each of this checkout's two people has confirmed in their other checkouts, still ahead.

    A confirmed half-hour leaves the author's free time in her other checkouts (Josef, 2026-12-07); the same
    holds for the reader, since nobody can be in two readings at once. Only checkouts still on count.
    """
    from trove.checkouts.service import still_accepted

    people = [checkout["reader_id"], checkout["author_id"]]
    found = await database.meetings.find(
        {
            "_id": {"$ne": checkout["_id"]},
            "start": {"$gt": now},
            "$or": [{"reader_id": {"$in": people}}, {"author_id": {"$in": people}}],
        },
        {"start": 1, "reader_id": 1, "author_id": 1},
    ).to_list()
    on = await still_accepted(database, [meeting["_id"] for meeting in found]) if found else set()
    busy: dict[str, set[datetime]] = {person: set() for person in people}
    for meeting in found:
        if meeting["_id"] not in on:
            continue
        for person in (meeting["reader_id"], meeting["author_id"]):
            if person in busy:
                busy[person].add(_utc(meeting["start"]))
    return busy


async def offer_times(
    database: AsyncDatabase, checkout: dict, user_id: str, times: list[datetime], now: datetime
) -> dict:
    if any(t <= now for t in times):
        raise MeetingRefused(422, "Pick times that haven't passed yet.")
    return await database.meetings.find_one_and_update(
        {"_id": checkout["_id"]},
        {
            "$set": {f"times.{user_id}": times, "updated_at": now},
            "$setOnInsert": {
                "created_at": now,
                "reader_id": checkout["reader_id"],
                "author_id": checkout["author_id"],
                "book_title": checkout["book_title"],
            },
        },
        upsert=True,
        return_document=True,
    )


async def confirm(
    database: AsyncDatabase, checkout: dict, user_id: str, start: datetime, now: datetime
) -> dict:
    # Deprecated (the web picks inside free time with /pick), but an old open tab can still call it, so it keeps
    # /pick's rules: the 2-hour to 3-week window, and the earlier of two confirms of one half-hour wins.
    meeting = await get_meeting(database, checkout["_id"])
    offered = set(_offered(meeting, checkout["reader_id"])) | set(_offered(meeting, checkout["author_id"]))
    if start not in offered:
        raise MeetingRefused(422, "Choose one of the times you or they offered.")
    earliest, latest = pick_window(now)
    if not earliest <= start <= latest:
        raise MeetingRefused(
            422, f"Pick a time from {PICK_LEAD_HOURS} hours ahead to {PICK_DAYS // 7} weeks out."
        )
    busy = await busy_times(database, checkout, now)
    if any(overlaps(start, taken) for taken in busy.values()):
        raise MeetingRefused(409, TAKEN)
    assert meeting is not None  # it holds the offered times
    # Offered times aren't anyone's free time, so a later change of free time never puts this one off.
    return await _take(database, checkout, meeting, user_id, start, now, picked_from="")


async def calendar_downloaded(
    database: AsyncDatabase, checkout_id: str, user_id: str, start: datetime
) -> None:
    """Remember which time this member's calendar has, so the rail asks to update it after a change (board C2)."""
    await database.meetings.update_one({"_id": checkout_id}, {"$set": {f"calendar.{user_id}": start}})


def calendar_stale(meeting: dict | None, user_id: str) -> bool:
    """Whether this member downloaded the invite for a time that has since changed ("Update my calendar")."""
    had = ((meeting or {}).get("calendar") or {}).get(user_id)
    start = (meeting or {}).get("start")
    return bool(had and start and _utc(had) != _utc(start))


async def set_details(
    database: AsyncDatabase, checkout: dict, video_link: str | None, place_note: str | None, now: datetime
) -> dict:
    return await database.meetings.find_one_and_update(
        {"_id": checkout["_id"]},
        {
            "$set": {"video_link": video_link, "place_note": place_note, "updated_at": now},
            "$setOnInsert": {
                "created_at": now,
                "reader_id": checkout["reader_id"],
                "author_id": checkout["author_id"],
                "book_title": checkout["book_title"],
                "times": {},
            },
        },
        upsert=True,
        return_document=True,
    )


def _escape(text: str) -> str:
    # Also here, for links and notes saved before they were cleaned on the way in.
    return clean_text(text).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _fold(line: str) -> list[str]:
    """Calendar files wrap lines at 75 bytes; continuation lines start with a space."""
    encoded, parts = line.encode(), []
    while len(encoded) > 75:
        cut = 75
        while encoded[cut] & 0xC0 == 0x80:  # don't split a character
            cut -= 1
        parts.append(encoded[:cut].decode())
        encoded = b" " + encoded[cut:]
    parts.append(encoded.decode())
    return parts


def calendar_invite(checkout: dict, meeting: dict, other_name: str) -> str:
    """An .ics file for the confirmed meeting."""
    start = _utc(meeting["start"])
    stamp = "%Y%m%dT%H%M%SZ"
    details = [f"Trove: {checkout['book_title']}"]
    if meeting.get("video_link"):
        details.append(f"Video link: {meeting['video_link']}")
    if meeting.get("place_note"):
        details.append(f"Where: {meeting['place_note']}")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Trove//Meeting//EN",
        "BEGIN:VEVENT",
        f"UID:{checkout['_id']}@trove",
        f"DTSTAMP:{_utc(meeting['updated_at']).strftime(stamp)}",
        f"DTSTART:{start.strftime(stamp)}",
        f"DTEND:{(start + timedelta(minutes=SLOT_MINUTES)).strftime(stamp)}",
        f"SUMMARY:{_escape(f'Trove: {checkout["book_title"]} with {other_name}')}",
        f"DESCRIPTION:{_escape(chr(10).join(details))}",
    ]
    where = meeting.get("video_link") or meeting.get("place_note")
    if where:
        lines.append(f"LOCATION:{_escape(where)}")
    lines += ["END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(part for line in lines for part in _fold(line)) + "\r\n"


async def due_reminders(database: AsyncDatabase, now: datetime) -> list[dict]:
    """Confirmed meetings that start within the next REMINDER_HOURS, while their checkout is still on: a
    cancelled or reported one keeps its start for its history, and gets no reminder."""
    from trove.checkouts.service import still_accepted

    cursor = database.meetings.find({"start": {"$gt": now, "$lte": now + timedelta(hours=REMINDER_HOURS)}})
    meetings = [meeting async for meeting in cursor]
    on = await still_accepted(database, [meeting["_id"] for meeting in meetings]) if meetings else set()
    return [meeting for meeting in meetings if meeting["_id"] in on]


async def send_reminders(database: AsyncDatabase) -> None:
    """Remind both people about meetings starting within a day; each reminder goes out once.

    Runs on a timer in the app (main.py), and also when anyone opens a meeting page or their Checkouts page.
    """
    meetings = await due_reminders(database, datetime.now(UTC))
    for meeting in meetings:
        names = await full_names_of(database, [meeting["reader_id"], meeting["author_id"]])
        for person, other in (
            (meeting["reader_id"], meeting["author_id"]),
            (meeting["author_id"], meeting["reader_id"]),
        ):
            await notify_meeting_reminder(
                database,
                checkout_id=meeting["_id"],
                user_id=person,
                other_name=names.get(other, "a former member"),
                start=meeting["start"].replace(tzinfo=UTC),
                video_link=meeting.get("video_link"),
                place_note=meeting.get("place_note"),
            )
