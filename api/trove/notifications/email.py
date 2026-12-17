"""The layout every email shares (docs/design/system.md, "Emails"): the wordmark on paper, a white card with
a 2px ink line, at most one red button, and the footer line. A template is a function that returns an `Email` built
from the blocks below; each block writes its own HTML and its own plain text, so the two say the same words.

For every mail app: one table column, 600 wide and fluid below that, inline styles, lines of 1 to 2px only. Fonts
are the brand's where they load (Apple Mail, iOS) and Georgia, Arial and Arial Narrow at the same sizes elsewhere.
Pictures are PNG at 2x with alt text; the dot bands are PNG backgrounds, which Outlook on Windows drops, leaving the
card plain white there. The button is a padded link in a red cell with a VML fallback for Outlook, never an image.

Three registers (and a quiet one): utility (codes, the team) centred on the one thing; notices, one structured block
each with the book's colour as a band of dots at the card's foot; moments, the band at the top as a hero holding the
cover, the shelf or the hour; quiet (a closed checkout), no band and no red.

Anything a member typed (names, notes, titles) is escaped in the HTML version.
"""

from dataclasses import dataclass, field
from html import escape
from typing import Literal

from trove.notifications.images import asset_url, dots_url

# The design tokens (web/src/ui/styles.css), as values: mail apps don't read CSS variables.
PAPER = "#fafaf7"
WHITE = "#ffffff"
INK = "#111111"
INK_2 = "#55554f"
RULE = "#c9c9c6"
RED = "#d42a27"
RADIUS = "5px"

SERIF = "Newsreader,Georgia,'Times New Roman',serif"
SANS = "'IBM Plex Sans',Arial,Helvetica,sans-serif"
# The code's figures: lining in every fallback (see Code).
CODE_SERIF = "Newsreader,'Times New Roman',Times,serif"
DISPLAY = "'Barlow Condensed','Arial Narrow',Arial,sans-serif"
FONTS = (
    "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700"
    "&amp;family=IBM+Plex+Sans:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,600&amp;display=swap"
)

Register = Literal["utility", "notice", "moment", "quiet"]
Footer = Literal["checkouts", "account", "welcome", "team"]


def _kicker(
    words: str, colour: str = INK_2, size: str = "11px", spacing: str = ".16em", margin: str = "0"
) -> str:
    return (
        f'<p style="margin:{margin};font:700 {size}/1 {DISPLAY};letter-spacing:{spacing};text-transform:uppercase;'
        f'color:{colour}">{words}</p>'
    )


def _link(url: str, words: str, size: str = "15px", colour: str = INK) -> str:
    return (
        f'<a href="{escape(url)}" style="color:{colour};font:500 {size}/1.4 {SANS};text-decoration:underline;'
        f'text-underline-offset:3px">{escape(words)}</a>'
    )


class Block:
    """One piece of the card: its HTML, and its plain text as lines."""

    def html(self, centred: bool) -> str:
        raise NotImplementedError

    def text(self) -> list[str]:
        raise NotImplementedError


@dataclass
class Heading(Block):
    words: str
    big: bool = False  # the welcome's 32px

    def html(self, centred: bool) -> str:
        size, below = ("32px", "12px") if self.big else ("26px", "18px")
        side = "auto" if centred else "0"
        return (
            f'<h1 class="eh{" eh-big" if self.big else ""}" style="margin:0 {side} {below};'
            f"max-width:{'440px' if centred else 'none'};font:600 {size}/1.15 {SERIF};letter-spacing:-.012em;"
            f'color:{INK}">{escape(self.words)}</h1>'
        )

    def text(self) -> list[str]:
        return [self.words, ""]


@dataclass
class Para(Block):
    words: str
    grey: bool = False
    small: bool = False
    margin: str = "0 0 14px"

    def html(self, centred: bool) -> str:
        size, line = ("13px", "1.5") if self.small else ("14px", "1.5") if self.grey else ("16px", "1.6")
        colour = INK_2 if self.grey or self.small else INK
        return f'<p style="margin:{self.margin};font:400 {size}/{line} {SANS};color:{colour}">{escape(self.words)}</p>'

    def text(self) -> list[str]:
        return [self.words, ""]


@dataclass
class Rule(Block):
    def html(self, centred: bool) -> str:
        return f'<hr style="margin:22px 0 16px;border:0;border-top:1px solid {RULE}">'

    def text(self) -> list[str]:
        return []


@dataclass
class Code(Block):
    """Six boxes, as on the confirm screen, larger: the code is the whole email. Each figure is centred on its ink,
    not its line box. Newsreader's figures sit high and Times New Roman's low (Gmail and Outlook load no web font, so
    the fallback is what most members see): 2px more padding on top (3px on a phone) puts both within 2px of the middle.
    Georgia is no fallback here: its figures are old-style (3, 4, 5, 7 and 9 hang below the line), so no padding
    could centre them all."""

    code: str

    def html(self, centred: bool) -> str:
        gap = '<td class="ecode-g" width="9" style="width:9px;font-size:0;line-height:0">&nbsp;</td>'
        cells = gap.join(
            '<td class="ecode-d" width="50" height="62" align="center" valign="middle" '
            f'style="width:50px;height:62px;padding:2px 0 0;border:1.5px solid {INK};border-radius:{RADIUS};'
            f'background:{WHITE};font:600 32px/1 {CODE_SERIF};color:{INK};text-align:center">{escape(digit)}</td>'
            for digit in self.code
        )
        side = "auto" if centred else "0"
        return (
            f'<table role="presentation" class="ecode" {"align=center " if centred else ""}cellpadding="0" '
            f'cellspacing="0" border="0" style="margin:4px {side} 14px;border-collapse:separate"><tr>{cells}</tr>'
            "</table>"
        )

    def text(self) -> list[str]:
        return [f"Your code is {self.code}.", ""]


@dataclass
class Button(Block):
    """The one red action: a padded link in a red cell, with VML for Outlook (square there, round elsewhere)."""

    words: str
    url: str

    def cell(self) -> str:
        url = escape(self.url)
        label = escape(self.words.upper())
        width = round(len(self.words) * 10.5 + 48)
        return (
            f'<td class="ebtn-c" align="center" bgcolor="{RED}" style="border-radius:{RADIUS}">'
            "<!--[if mso]>"
            f'<v:rect xmlns:v="urn:schemas-microsoft-com:vml" href="{url}" '
            f'style="height:46px;v-text-anchor:middle;width:{width}px" fillcolor="{RED}" stroke="f">'
            f'<center style="color:{WHITE};font-family:Arial Narrow,Arial,sans-serif;font-size:15px;'
            f'font-weight:bold;letter-spacing:2px">{label}</center></v:rect>'
            "<![endif]-->"
            "<!--[if !mso]><!-->"
            f'<a class="ebtn" href="{url}" style="display:inline-block;padding:0 22px;background:{RED};'
            f"border-radius:{RADIUS};color:{WHITE};font:700 15px/46px {DISPLAY};letter-spacing:.12em;"
            f'text-transform:uppercase;text-decoration:none">{label}</a>'
            "<!--<![endif]-->"
            "</td>"
        )

    def html(self, centred: bool) -> str:
        side = "auto" if centred else "0"
        return (
            f'<table role="presentation" class="ebtn-t" {"align=center " if centred else ""}cellpadding="0" '
            f'cellspacing="0" border="0" style="margin:4px {side} 0"><tr>{self.cell()}</tr></table>'
        )

    def text(self) -> list[str]:
        return [f"{self.words}: {self.url}", ""]


@dataclass
class Link(Block):
    """A plain action: underlined ink, never red."""

    words: str
    url: str
    margin: str = "14px 0 0"

    def html(self, centred: bool) -> str:
        return f'<p style="margin:{self.margin}">{_link(self.url, self.words)}</p>'

    def text(self) -> list[str]:
        return [f"{self.words}: {self.url}", ""]


@dataclass
class ButtonAndLink(Block):
    """M8: the red action with a plain link beside it (under it on a phone)."""

    button: Button
    link: Link

    def html(self, centred: bool) -> str:
        return (
            '<table role="presentation" class="ebl" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 0">'
            f'<tr>{self.button.cell()}<td class="ebl-l" valign="middle" style="padding:0 0 0 18px">'
            f"{_link(self.link.url, self.link.words)}</td></tr></table>"
        )

    def text(self) -> list[str]:
        return self.button.text() + self.link.text()


@dataclass
class Bubble(Block):
    """What someone wrote to you, in the conversation's bubble, drawn lighter (M4). Their words, escaped."""

    who: str
    words: str

    def html(self, centred: bool) -> str:
        return (
            f'<div style="margin:0 0 22px;padding:14px 18px 15px;border:1.5px solid {INK};border-radius:18px;'
            f'background:{WHITE};text-align:left">'
            + _kicker(escape(self.who), INK, margin="0 0 6px")
            + f'<p style="margin:0;font:400 16px/1.55 {SANS};color:{INK};white-space:pre-line">'
            f"{escape(self.words)}</p></div>"
        )

    def text(self) -> list[str]:
        return [f"{self.who}:", f"“{self.words}”", ""]


@dataclass
class SealedBubble(Block):
    """A new message (M7): who and when, its words as two rows of grey dots. Never the text (C3)."""

    who: str
    when: str

    def html(self, centred: bool) -> str:
        dots = escape(dots_url(RULE, 5, "none", 1.4))
        row = (
            '<div style="height:5px;margin-top:10px;line-height:5px;font-size:0;'
            f"background:url('{dots}') repeat-x 0 0;background-size:6px 5px;width:{{}}\">&nbsp;</div>"
        )
        when = (
            f'<span style="margin-left:10px;font:400 12px/1 {SANS};letter-spacing:0;text-transform:none;'
            f'color:{INK_2}">{escape(self.when)}</span>'
        )
        return (
            f'<div style="margin:0 0 22px;padding:14px 18px 18px;border:1.5px solid {INK};border-radius:18px;'
            f'background:{WHITE};text-align:left">'
            + _kicker(escape(self.who) + when, INK)
            + row.format("100%")
            + row.format("58%")
            + "</div>"
        )

    def text(self) -> list[str]:
        return [f"{self.who}, {self.when}", ""]


@dataclass
class FreeTime(Block):
    """Free time as rows, day and range, with the zone under them (M5, M6)."""

    title: str
    rows: list[tuple[str, str]]
    zone: str
    change: tuple[str, str] | None = None  # (words, url): M6's "Change my free time"

    def html(self, centred: bool) -> str:
        line = f"border-bottom:1px solid {RULE}"
        rows = "".join(
            f'<tr><td style="padding:9px 0;{line};font:600 16px/1.3 {SERIF};color:{INK}">{escape(day)}</td>'
            f'<td align="right" style="padding:9px 0;{line};font:400 15px/1.3 {SANS};color:{INK};text-align:right">'
            f"{escape(span)}</td></tr>"
            for day, span in self.rows
        )
        change = (
            f'<td align="right" style="padding-top:9px;text-align:right">{_link(self.change[1], self.change[0], "13px")}</td>'
            if self.change
            else ""
        )
        return (
            f'<div style="margin:4px 0 24px;padding:14px 20px 12px;border-radius:{RADIUS};background:{PAPER};'
            'text-align:left">'
            + _kicker(escape(self.title), margin="0 0 6px")
            + f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{rows}</table>'
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
            f'<td style="padding-top:9px;font:400 13px/1.3 {SANS};color:{INK_2}">{escape(self.zone)}</td>{change}'
            "</tr></table></div>"
        )

    def text(self) -> list[str]:
        lines = [f"{self.title}:", *(f"  {day}: {span}" for day, span in self.rows), f"  ({self.zone})"]
        if self.change:
            lines.append(f"{self.change[0]}: {self.change[1]}")
        return [*lines, ""]


@dataclass
class When:
    """A meeting's time as one member reads it."""

    hour: str  # "4:00"
    half: str  # "PM"
    day: str  # "Thursday, December 10"
    end: str  # "4:30 PM"
    zone: str  # "Eastern Time"
    range: str  # "4:00 to 4:30 PM"

    @property
    def until(self) -> str:
        return f"until {self.end}, {self.zone}"


@dataclass
class Hour(Block):
    """A time: the hour large, the day and the zone beside it, between two rules (M8). Faded under "Cancelled"
    (M12)."""

    when: When
    cancelled: bool = False

    def html(self, centred: bool) -> str:
        colour = INK_2 if self.cancelled else INK
        label = _kicker("Cancelled", INK, margin="0 0 5px") if self.cancelled else ""
        return (
            '<table role="presentation" class="ehr" width="100%" cellpadding="0" cellspacing="0" border="0" '
            f'style="margin:2px 0 24px;border-top:1px solid {RULE};border-bottom:1px solid {RULE}"><tr>'
            '<td class="ehr-t" valign="middle" style="width:1%;white-space:nowrap;padding:16px 20px 16px 0;'
            f'border-right:1px solid {RULE};font:600 46px/1 {SERIF};letter-spacing:-.02em;color:{colour}">'
            f"{escape(self.when.hour)}"
            f'<span style="margin-left:5px;font:700 14px/1 {DISPLAY};letter-spacing:.12em">{escape(self.when.half)}'
            "</span></td>"
            f'<td class="ehr-r" valign="middle" style="padding:16px 0 16px 20px;text-align:left">{label}'
            f'<p style="margin:0;font:600 19px/1.25 {SERIF};color:{colour}">{escape(self.when.day)}</p>'
            f'<p style="margin:3px 0 0;font:400 14px/1.35 {SANS};color:{INK_2}">{escape(self.when.until)}</p></td>'
            "</tr></table>"
        )

    def text(self) -> list[str]:
        head = "Cancelled: " if self.cancelled else ""
        return [f"{head}{self.when.day}, {self.when.hour} {self.when.half}, {self.when.until}", ""]


@dataclass
class Where(Block):
    """Where the meeting is, on the day (M9 to M11): the video link, the place, or "No video link yet", muted."""

    icon: Literal["camera", "pin"]
    words: str
    url: str | None = None
    muted: bool = False

    def html(self, centred: bool) -> str:
        colour = INK_2 if self.muted else INK
        words = (
            f'<a href="{escape(self.url)}" style="color:{INK};text-decoration:underline;text-underline-offset:3px;'
            f'word-break:break-all">{escape(self.words)}</a>'
            if self.url
            else escape(self.words)
        )
        icon = f"{self.icon}-muted.png" if self.muted else f"{self.icon}.png"
        return (
            '<table role="presentation" class="ew" align="center" cellpadding="0" cellspacing="0" border="0" '
            f'style="margin:0 auto 22px;min-width:300px;border-radius:{RADIUS};background:{PAPER}" bgcolor="{PAPER}">'
            f'<tr><td align="center" style="padding:12px 20px;font:500 15px/1.3 {SANS};color:{colour};'
            f'text-align:center"><img src="{escape(asset_url(icon))}" width="18" height="18" alt="" '
            f'style="vertical-align:-4px;margin-right:9px;border:0">{words}</td></tr></table>'
        )

    def text(self) -> list[str]:
        return [self.url if self.url and self.words in self.url else self.words, ""]


@dataclass
class Definitions(Block):
    """A plain list of terms and what each says (M15)."""

    rows: list[tuple[str, str]]

    def html(self, centred: bool) -> str:
        line = f"border-bottom:1px solid {RULE}"
        rows = "".join(
            f'<tr><td valign="top" width="110" style="width:110px;padding:11px 0;{line};font:700 11px/1.9 {DISPLAY};'
            f'letter-spacing:.14em;text-transform:uppercase;color:{INK_2}">{escape(term)}</td>'
            f'<td valign="top" style="padding:11px 0;{line};font:400 15px/1.5 {SANS};color:{INK}">{escape(say)}</td>'
            "</tr>"
            for term, say in self.rows
        )
        return (
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
            f'style="margin:0 0 24px;border-top:1px solid {RULE};text-align:left">{rows}</table>'
        )

    def text(self) -> list[str]:
        return [*(f"{term}: {say}" for term, say in self.rows), ""]


@dataclass
class BookCard:
    """The book an email is about: its title, its author's full name, its cover (a PNG URL at 2x) and the cover's
    dot colour."""

    title: str
    author: str
    cover: str
    colour: str


@dataclass
class BookRow(Block):
    """The book as context: a small cover and its title. At a notice's foot under a rule, or in the card (M13)."""

    book: BookCard
    foot: bool = True

    def html(self, centred: bool) -> str:
        width, height = (46, 68) if self.foot else (66, 96)
        top = (
            f"margin:26px 0 0;padding-top:18px;border-top:1px solid {RULE}"
            if self.foot
            else "margin:0 0 20px"
        )
        title, author = ("15px", "13px") if self.foot else ("17px", "14px")
        return (
            f'<div style="{top}">'
            f'<table role="presentation" {"align=center " if centred else ""}cellpadding="0" cellspacing="0" '
            'border="0"><tr>'
            f'<td valign="middle" style="padding-right:14px"><img src="{escape(self.book.cover)}" width="{width}" '
            f'height="{height}" alt="{escape(self.book.title)}, by {escape(self.book.author)}" '
            f'style="display:block;border:0"></td>'
            '<td valign="middle" style="text-align:left">'
            f'<p style="margin:0;font:600 {title}/1.25 {SERIF};color:{INK}">{escape(self.book.title)}</p>'
            f'<p style="margin:3px 0 0;font:400 {author}/1.2 {SANS};color:{INK_2}">{escape(self.book.author)}</p>'
            "</td></tr></table></div>"
        )

    def text(self) -> list[str]:
        return [f"“{self.book.title}”, by {self.book.author}", ""]


# ---------- Heroes: what a moment's band at the top holds ----------


@dataclass
class Hero:
    html: str
    text: list[str] = field(default_factory=list)
    # The width (CSS px) of a gap in the band's rule, centred: the welcome's slot opens into the card through it.
    opening: int | None = None


def hero_cover(book: BookCard) -> Hero:
    """The cover standing on the band's rule (M4, M5)."""
    return Hero(
        f'<img class="ehb" src="{escape(book.cover)}" width="115" height="168" '
        f'alt="{escape(book.title)}, by {escape(book.author)}" style="display:block;margin:0 auto;border:0">'
    )


def hero_picture(url: str, width: int, height: int, alt: str, opening: int | None = None) -> Hero:
    """A picture standing on the band's rule: the welcome's shelf (M3), whose slot (`opening` wide, at the
    picture's centre) has no rule under it."""
    return Hero(
        f'<img class="ehi" src="{escape(url)}" width="{width}" height="{height}" alt="{escape(alt)}" '
        'style="display:block;margin:0 auto;max-width:100%;height:auto;border:0">',
        opening=opening,
    )


def hero_hour(when: When, day: str = "Today") -> Hero:
    """The day (M9 to M11): "Today" (or "Tomorrow"), the hour large, then the day and until when."""
    return Hero(
        _kicker(day, INK, "12px", ".2em")
        + f'<p class="eday-t" style="margin:8px 0 6px;font:600 64px/1 {SERIF};letter-spacing:-.02em;color:{INK}">'
        f"{escape(when.hour)}"
        f'<span style="margin-left:6px;font:700 18px/1 {DISPLAY};letter-spacing:.12em">{escape(when.half)}</span></p>'
        f'<p style="margin:0;padding:6px 14px 22px;font:400 14px/1.4 {SANS};color:{INK}">'
        f"{escape(when.day)} · {escape(when.until)}</p>",
        [f"{day}, {when.hour} {when.half}", f"{when.day}, {when.until}", ""],
    )


# ---------- The email ----------


@dataclass
class Email:
    subject: str
    preview: str  # the line a mail app shows under the subject
    blocks: list[Block]
    register: Register = "notice"
    kicker: str | None = None
    # The colour of the dot band: grey for the bookless utility emails, the cover's colour for notices and moments,
    # none for the quiet and team emails.
    band: str | None = None
    hero: Hero | None = None
    footer: Footer = "checkouts"
    account_email: str | None = None  # the account footer names the address the email was asked for with

    def render(self, unsubscribe_url: str) -> tuple[str, str, str]:
        """Return (subject, plain_text, html)."""
        return self.subject, self._text(unsubscribe_url), self._html(unsubscribe_url)

    def _footer(self, unsubscribe_url: str) -> tuple[str, str]:
        """The footer line, as (html, text)."""
        if self.footer == "checkouts":
            lead = "You get these emails because you have a Trove account."
            return (
                f'{lead} <a href="{escape(unsubscribe_url)}" style="color:{INK_2};text-decoration:underline;'
                'text-underline-offset:3px">Turn off checkout emails</a>',
                f"{lead} Turn off checkout emails: {unsubscribe_url}",
            )
        words = {
            "account": (
                f"You get this email because it was asked for on Trove with {self.account_email}."
                if self.account_email
                else "You get this email because it was asked for on Trove."
            ),
            "welcome": "You get this email because you made a Trove account.",
            "team": "Sent to the Trove team only, never to members.",
        }[self.footer]
        return escape(words), words

    def _text(self, unsubscribe_url: str) -> str:
        lines: list[str] = []
        if self.kicker:
            lines += [self.kicker, ""]
        if self.hero:
            lines += self.hero.text
        for block in self.blocks:
            lines += block.text()
        lines.append(self._footer(unsubscribe_url)[1])
        return "\n".join(lines).strip() + "\n"

    def _html(self, unsubscribe_url: str) -> str:
        centred = self.register in ("utility", "moment")
        align = "center" if centred else "left"
        kicker = _kicker(escape(self.kicker), margin="0 0 10px", spacing=".18em") if self.kicker else ""
        body = "".join(block.html(centred) for block in self.blocks)
        card = f"background:{WHITE}"
        hero = ""
        if self.hero:
            band = (
                f"background:{WHITE} url('{escape(dots_url(self.band, 220, 'down', 1.2))}') repeat-x left top;"
                "background-size:6px 220px;"
                if self.band
                else ""
            )
            if self.hero.opening:
                # The rule in two lengths either side of the opening. On a phone the shelf is drawn smaller (the
                # board's 0.7 books: 262px wide, the opening 80px), the two set together so they stay in line.
                line = f"border-top:1.5px solid {INK};font-size:0;line-height:0;height:0"
                hero = (
                    f'<tr><td class="ehd" align="center" style="{band}padding:40px 0 0;text-align:center">'
                    f"{self.hero.html}</td></tr>"
                    '<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
                    f'<td style="{line}">&nbsp;</td>'
                    f'<td class="eslot-gap" width="{self.hero.opening}" style="width:{self.hero.opening}px;'
                    'font-size:0;line-height:0;height:0">&nbsp;</td>'
                    f'<td style="{line}">&nbsp;</td></tr></table></td></tr>'
                )
            else:
                hero = (
                    f'<tr><td class="ehd" align="center" style="{band}padding:40px 24px 0;'
                    f'border-bottom:1.5px solid {INK};text-align:center">{self.hero.html}</td></tr>'
                )
        elif self.band:
            card = (
                f"background:{WHITE} url('{escape(dots_url(self.band, 34, 'up'))}') repeat-x left bottom;"
                "background-size:6px 34px"
            )
        # A band at the foot sits under the card's last 46px, never under words.
        bottom = "46px" if self.band and not self.hero else "32px"
        top = "28px" if self.hero else "30px"
        preview = escape(self.preview) + "&#847;&zwnj;&nbsp;" * 60
        return f"""<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>{escape(self.subject)}</title>
<link href="{FONTS}" rel="stylesheet">
<style>
:root{{color-scheme:light only;supported-color-schemes:light only}}
body{{margin:0;padding:0;-webkit-text-size-adjust:100%}}
@media (max-width:480px){{
.em-pad{{padding:20px 14px 22px!important}}
.em-wm{{height:22px!important;width:63px!important}}
.eci{{padding:22px 20px 38px!important}}
.ehd{{padding-top:28px!important}}
.eh{{font-size:23px!important;margin-bottom:16px!important}}
.eh-big{{font-size:28px!important}}
.ecode-d{{width:40px!important;height:50px!important;font-size:25px!important;padding-top:3px!important}}
.ecode-g{{width:6px!important}}
.ebtn-t,.ebtn-t tbody,.ebtn-t tr,.ebl,.ebl tbody,.ebl tr,.ebtn-c,.ebl-l{{display:block!important;width:100%!important}}
.ehi{{width:262px!important}}
.eslot-gap{{width:80px!important}}
.ebtn{{display:block!important;text-align:center}}
.ebl-l{{padding:14px 0 0!important;text-align:center}}
.ehr-t{{font-size:38px!important;padding-right:14px!important}}
.ehr-r{{padding-left:14px!important}}
.eday-t{{font-size:54px!important}}
.ew{{min-width:0!important;width:100%!important}}
.ehb{{width:92px!important;height:134px!important}}
}}
</style>
<!--[if mso]><style>body,table,td,p,a,h1,span{{font-family:Arial,sans-serif!important}}</style><![endif]-->
</head>
<body style="margin:0;padding:0;background:{PAPER}" bgcolor="{PAPER}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">{preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{PAPER}" style="background:{PAPER}">
<tr><td class="em-pad" align="center" style="padding:32px 16px 26px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 0 16px 2px" align="left"><img class="em-wm" src="{escape(asset_url("wordmark.png"))}" width="69" height="24" alt="Trove" style="display:block;width:69px;height:24px;border:0;background:{PAPER}"></td></tr>
<tr><td bgcolor="{WHITE}" style="border:2px solid {INK};border-radius:{RADIUS};{card};overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{hero}
<tr><td class="eci" align="{align}" style="padding:{top} 36px {bottom};text-align:{align};font:400 16px/1.6 {SANS};color:{INK}">{kicker}{body}</td></tr>
</table>
</td></tr>
<tr><td style="padding:16px 2px 0;font:400 12.5px/1.5 {SANS};color:{INK_2};text-align:left">{self._footer(unsubscribe_url)[0]}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""
