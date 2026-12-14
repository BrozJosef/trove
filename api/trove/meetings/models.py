import re
import unicodedata
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field, field_validator, model_validator

from trove.core.models import RequestBody

SLOT_MINUTES = 30
MAX_TIMES = 5  # the old slot model (deprecated)

# Free time (boards Checkout2Time, Checkout3Change, 12-07): each person can share stretches of free time, and the
# other picks any half-hour inside them, from PICK_LEAD_HOURS ahead up to PICK_DAYS out.
PICK_LEAD_HOURS = 2
PICK_DAYS = 21
MAX_STRETCHES = 40
MAX_STRETCH_HOURS = 24


def _as_slot(value: datetime) -> datetime:
    """A start time to the minute, in UTC. The screen offers half-hour steps, so people's times line up. Quarter
    hours are allowed too: a half-hour on the clock in a :45 zone (Nepal, Chatham) is a quarter hour in UTC."""
    if value.tzinfo is None:
        raise ValueError("Include a time zone.")
    if value.minute % 15 or value.second or value.microsecond:
        raise ValueError("Start on the hour or the half hour.")
    return value.astimezone(UTC)


# Request bodies are strict, which would reject the ISO text a browser sends for a time.
Slot = Annotated[datetime, Field(strict=False), AfterValidator(_as_slot)]


def clean_text(value: str) -> str:
    """Line breaks as "\n", and no other control characters. A bare carriage return would start a new line in
    the other person's calendar file."""
    value = re.sub(r"\r\n?", "\n", value)
    return "".join(c for c in value if c in "\n\t" or unicodedata.category(c) != "Cc")


def _link(value: str | None) -> str | None:
    # A link is one line, so a pasted one that wrapped is joined up again.
    value = clean_text(value or "").replace("\n", "").replace("\t", "").strip()
    if not value:
        return None
    if " " in value or not value.lower().startswith("https://") or len(value) < 12:
        raise ValueError("Enter a full link that starts with https://")
    return value


class TimesUpdate(RequestBody):
    times: list[Slot] = Field(max_length=MAX_TIMES)

    @field_validator("times")
    @classmethod
    def no_duplicates(cls, times: list[datetime]) -> list[datetime]:
        return sorted(set(times))


class ConfirmRequest(RequestBody):
    start: Slot


class StretchIn(RequestBody):
    """A stretch of free time, on the hour or the half hour at both ends."""

    start: Slot
    end: Slot

    @model_validator(mode="after")
    def at_least_half_an_hour(self) -> "StretchIn":
        if self.end - self.start < timedelta(minutes=SLOT_MINUTES):
            raise ValueError("A stretch is at least half an hour.")
        if self.end - self.start > timedelta(hours=MAX_STRETCH_HOURS):
            raise ValueError("A stretch is at most a day.")
        return self


class FreeTimeUpdate(RequestBody):
    # All of your free time for this checkout; it replaces what you shared before. None takes it back.
    stretches: list[StretchIn] = Field(max_length=MAX_STRETCHES)


class PickRequest(RequestBody):
    # The start of a half-hour inside the other person's free time.
    start: Slot


class Stretch(BaseModel):
    start: datetime
    end: datetime


class DetailsUpdate(RequestBody):
    video_link: str | None = Field(default=None, max_length=300)
    place_note: str | None = Field(default=None, max_length=200)

    @field_validator("video_link")
    @classmethod
    def https_link(cls, value: str | None) -> str | None:
        return _link(value)

    @field_validator("place_note")
    @classmethod
    def blank_is_none(cls, value: str | None) -> str | None:
        return clean_text(value or "").strip() or None


class MeetingView(BaseModel):
    checkout_id: str
    book_title: str
    other_name: str
    minutes: int = SLOT_MINUTES
    my_times: list[datetime]
    their_times: list[datetime]
    # Times both people offered, still ahead of us.
    shared_times: list[datetime]
    start: datetime | None
    video_link: str | None
    place_note: str | None
    # Free time (replaces my_times / their_times / shared_times, which stay until the new web replaces them).
    # Yours as you shared it, from now on.
    my_free_time: list[Stretch] = []
    # Theirs as you can pick from it: inside the pick window, without half-hours either of you has confirmed in
    # another checkout. Each stretch holds one or more half-hours starting on the hour or the half hour.
    their_free_time: list[Stretch] = []
    # They shared free time, but none of it can be picked any more ("Their times have passed").
    their_free_time_passed: bool = False
    # The pick window: from 2 hours ahead to 3 weeks out.
    picks_from: datetime | None = None
    picks_until: datetime | None = None
    # Who picked the confirmed half-hour.
    picked_by: Literal["you", "them"] | None = None
    # The time changed since you downloaded the invite: the button reads Update my calendar (board C2).
    calendar_stale: bool = False
