import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, EmailStr, Field, SecretStr, field_validator, model_validator

from trove.core.models import RequestBody, SingleLineText


def email_key(value: str) -> str:
    """An address as accounts are keyed: lowercased, as claims and lookups do. Not casefolded, which turns "ß"
    into "ss" and so names another mailbox."""
    return value.strip().lower()


class LoginRequest(RequestBody):
    email: EmailStr
    password: SecretStr = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        # Email addresses are case-insensitive account names.
        return email_key(value)


def not_blank(password: SecretStr) -> SecretStr:
    if password.get_secret_value().isspace():
        raise ValueError("Password cannot consist only of spaces.")
    return password


Name = Annotated[SingleLineText, Field(max_length=60)]
Affiliation = Literal["current_student", "alumni", "not_cwru"]
# For members with no CWRU tie (Josef, 2026-12-05), so it can't be combined with the other two.
NOT_CWRU = "not_cwru"


class NameUpdate(RequestBody):
    """Change the name on the account. Leave out a field to keep it."""

    first_name: Name | None = None
    last_name: Name | None = None

    @model_validator(mode="after")
    def require_a_change(self) -> "NameUpdate":
        if self.first_name is None and self.last_name is None:
            raise ValueError("Send a first_name, a last_name or both.")
        return self


# A profile address as people write it: with or without https:// and www. Stored in one form.
LINKEDIN_PROFILE = re.compile(r"^(?:https?://)?(?:www\.)?linkedin\.com/in/([A-Za-z0-9%_\-]{2,100}/?)$")
PHONE_CHARACTERS = re.compile(r"^\+?[0-9 ()\-.]+$")


class ContactDetailsUpdate(RequestBody):
    """What a member shares once an author says yes.

    The sign-in email is always shared. LinkedIn and phone are optional: send null or leave one out
    to stop sharing it. Both are replaced together, so the settings form sends the whole picture.
    """

    linkedin_url: Annotated[str, Field(max_length=200)] | None = None
    phone: Annotated[str, Field(max_length=30)] | None = None

    @field_validator("linkedin_url", "phone", mode="before")
    @classmethod
    def blank_means_unset(cls, value: object) -> object:
        # An emptied form field clears the detail instead of failing validation.
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator("linkedin_url")
    @classmethod
    def check_linkedin(cls, value: str | None) -> str | None:
        if value is None:
            return None
        profile = LINKEDIN_PROFILE.match(value)
        if not profile:
            raise ValueError("Use the link to your LinkedIn profile, like linkedin.com/in/your-name.")
        return f"https://www.linkedin.com/in/{profile.group(1)}"

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        digits = sum(character.isdigit() for character in value)
        if not PHONE_CHARACTERS.match(value) or not 7 <= digits <= 15:
            raise ValueError("Enter a phone number with 7 to 15 digits. Spaces, dashes and + are fine.")
        return value


class ContactDetailsResponse(BaseModel):
    email: EmailStr
    linkedin_url: str | None
    phone: str | None


class NotificationSettingsUpdate(RequestBody):
    """The one email switch. Account emails, like the welcome message, are sent either way."""

    email_notifications: bool


def _known_zone(value: str) -> str:
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Unknown time zone.") from None
    return value


class TimeZoneUpdate(RequestBody):
    """The browser's IANA time zone, sent by the web when it changes. Not a visible setting (Josef, 2026-12-07)."""

    time_zone: Annotated[str, Field(min_length=1, max_length=64), AfterValidator(_known_zone)]


class MemberContextUpdate(RequestBody):
    """How the member relates to CWRU (student, alumni, both, or not part of CWRU). It doesn't limit who they can
    meet. Founder is optional: left out, a stored value stays."""

    affiliations: list[Affiliation] = Field(min_length=1, max_length=2)
    founder: bool | None = None

    @field_validator("affiliations")
    @classmethod
    def affiliations_are_unique(cls, value: list[Affiliation]) -> list[Affiliation]:
        if len(value) != len(set(value)):
            raise ValueError("Choose each affiliation only once.")
        if NOT_CWRU in value and len(value) > 1:
            raise ValueError("Not part of CWRU can\u2019t be combined with student or alumni.")
        return value


def _blank_is_none(value: str | None) -> str | None:
    """One line of text, or None for an empty field (clearing it)."""
    value = value.strip() if value is not None else None
    if value and any(mark in value for mark in "\r\n"):
        raise ValueError("Keep this to one line.")
    return value or None


class CwruDetailsUpdate(RequestBody):
    """Where the member lives now, and what and when they studied at CWRU, in their own words: each optional, and an
    empty one clears it (board CwruFields, Josef 2026-12-09). Only search uses them for now; the author page will
    show program and class year once its design is approved."""

    city: Annotated[str | None, Field(max_length=120), AfterValidator(_blank_is_none)] = None
    program: Annotated[str | None, Field(max_length=120), AfterValidator(_blank_is_none)] = None
    class_year: Annotated[int | None, Field(ge=1900, le=2100)] = None


class WhoAreYou(CwruDetailsUpdate):
    """What Join asks before there's an account: "At CWRU", Student, Alum, or both. For now only people who study or
    studied at CWRU can join (docs/trove.md §9.2), so there is no "not part of CWRU" to send."""

    affiliations: list[Literal["current_student", "alumni"]] = Field(min_length=1, max_length=2)

    @field_validator("affiliations")
    @classmethod
    def affiliations_are_unique(cls, value: list[str]) -> list[str]:
        if len(value) != len(set(value)):
            raise ValueError("Choose each affiliation only once.")
        return value


class SignupRequest(LoginRequest):
    first_name: Name
    last_name: Name
    password: SecretStr = Field(min_length=12, max_length=128)
    # Optional so a page loaded before this shipped can still join; the interview's welcome asks them instead.
    who: WhoAreYou | None = None

    @field_validator("password")
    @classmethod
    def reject_blank_password(cls, value: SecretStr) -> SecretStr:
        return not_blank(value)


class DeleteAccountRequest(RequestBody):
    """Deleting an account cannot be undone, so the member types their email to confirm."""

    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return email_key(value)


class UserResponse(BaseModel):
    id: str
    first_name: str
    # Null for accounts made before last names were collected, until the member sets one.
    last_name: str | None
    # What books show (trove.md §3): first and last name, or the first name alone.
    full_name: str
    email: EmailStr
    email_notifications: bool
    # Null until an existing member supplies the one-time context. A member can be both.
    affiliations: list[Affiliation] | None
    founder: bool | None
    # Optional details a member gives (CwruDetailsUpdate); null until they do.
    city: str | None = None
    program: str | None = None
    class_year: int | None = None
    # False until the member enters the code sent to their email.
    verified: bool
    # The browser's IANA zone, last sent by the web; null until then (emails then use UTC).
    time_zone: str | None = None
    created_at: datetime


class LoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int


class VerifyResponse(LoginResponse):
    # The password chosen at sign-up was dropped (verification.check_code), so the member sets one now.
    needs_password: bool


class VerifyRequest(RequestBody):
    email: EmailStr
    code: Annotated[str, Field(pattern=r"^[0-9]{6}$")]

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return email_key(value)


class ResendRequest(RequestBody):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return email_key(value)


class PasswordForgotRequest(ResendRequest):
    pass


class PasswordResetRequest(VerifyRequest):
    # The same rules as at sign-up.
    new_password: SecretStr = Field(min_length=12, max_length=128)

    @field_validator("new_password")
    @classmethod
    def reject_blank_password(cls, value: SecretStr) -> SecretStr:
        return not_blank(value)
