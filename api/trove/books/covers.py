"""Book covers drawn as pictures, for email (docs/design/system.md, "Emails"): mail apps show neither webp
everywhere nor the web's lettering, so a book's cover is drawn here as a PNG, the same lettered cover as the web's
shelf book (web/src/ui/styles.css, "The lettered book"), from the same art (web/src/ui/art/watercolor) and fonts
(web/src/ui/fonts). The welcome email's shelf (M3) is drawn from the same covers.

Both folders are read where they are in the repository; the Dockerfile copies them into the image beside the API.
"""

import hashlib
import json
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

UI = Path(__file__).resolve().parents[3] / "web" / "src" / "ui"
ART = UI / "art" / "watercolor"
FONTS = UI / "fonts"

# Bumped whenever the drawing changes, so every cover gets a new address and mail apps fetch it afresh.
DRAWING = "2"
SCALE = 2  # drawn at 2x, as every picture in the emails
INK = "#111111"
WHITE = "#ffffff"
# The shelf book, in CSS px (styles.css: 176 x 257, a 2px outline, the radius 3px at the spine and 5px at the edge).
BOOK_W, BOOK_H = 176, 257
LINE = 2
SPINE_RADIUS, EDGE_RADIUS = 3, 5


# ---------- Which art a book has ----------


@lru_cache(maxsize=1)
def arts() -> list[dict]:
    """Every watercolour art in the web's order (its manifest), which a book's art depends on."""
    return json.loads((ART / "manifest.json").read_text())["arts"]


def art_for(book_id: str, design: str | None) -> dict:
    """The book's art, as the web picks it (web/src/ui/art/bookArt.ts, artFor): the design its author chose, or one
    chosen from its id with FNV-1a, so the email shows the same cover as every screen."""
    every = arts()
    if design and design.startswith("watercolor/"):
        chosen = next((art for art in every if art["key"] == design.removeprefix("watercolor/")), None)
        if chosen:
            return chosen
    value = 0x811C9DC5
    for character in book_id:  # ids are ASCII, so a character is the web's UTF-16 code unit
        value ^= ord(character)
        value = (value * 0x01000193) & 0xFFFFFFFF
    return every[value % len(every)]


def version(title: str, author: str, art: dict) -> str:
    """Short and stable for one drawing of one cover: part of its address, so a changed title, name or design (or
    drawing) is a new picture, and an old one can be cached for good."""
    return hashlib.sha256(f"{DRAWING}|{title}|{author}|{art['key']}".encode()).hexdigest()[:12]


# ---------- Lettering ----------


@lru_cache(maxsize=16)
def _font(weight: int, size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / f"barlowcondensed-{weight}-latin.woff2"), round(size))


def _width(font: ImageFont.FreeTypeFont, text: str, tracking: float) -> float:
    # CSS letter-spacing follows every letter, the last too.
    return font.getlength(text) + tracking * len(text)


def _wrap(text: str, font: ImageFont.FreeTypeFont, tracking: float, width: float) -> list[str]:
    """Words onto lines no wider than `width`, as a browser breaks them (a word too long keeps its own line)."""
    lines: list[str] = []
    for word in text.split():
        if lines and _width(font, f"{lines[-1]} {word}", tracking) <= width:
            lines[-1] = f"{lines[-1]} {word}"
        else:
            lines.append(word)
    return lines


def _title_size(text: str, size: float, tracking: float, room: float) -> float:
    """The title's type: as given, or, when its longest word is wider than the room, just small enough for that word
    to fit whole (Josef, 2026-12-09; web/src/ui/CoverTitle.tsx). Words never break or hyphenate. The tracking is in
    em, so it shrinks with the type."""
    widest = max(_width(_font(800, size), word, tracking * size) for word in text.split())
    if widest <= room:
        return size
    fitted = size * room / widest
    # The face comes in whole pixels: down to the first that fits.
    while (
        fitted > 1
        and max(_width(_font(800, fitted), word, tracking * fitted) for word in text.split()) > room
    ):
        fitted -= 1
    return fitted


def _balanced(text: str, font: ImageFont.FreeTypeFont, tracking: float, width: float) -> list[str]:
    """`text-wrap: balance`: as many lines as the full width needs, at the narrowest width that still fits them."""
    lines = _wrap(text, font, tracking, width)
    if len(lines) < 2:
        return lines
    narrow, wide = 0.0, width
    while wide - narrow > 0.5:
        middle = (narrow + wide) / 2
        if len(_wrap(text, font, tracking, middle)) == len(lines):
            wide = middle
        else:
            narrow = middle
    return _wrap(text, font, tracking, wide)


def _letter(
    draw: ImageDraw.ImageDraw,
    x: float,
    top: float,
    lines: list[str],
    font: ImageFont.FreeTypeFont,
    tracking: float,
    leading: float,
    fill: str,
    centre: float | None = None,
) -> float:
    """Draws lines as CSS sets them: each in a line box `leading` tall with the type centred in it. Returns the
    bottom of the last line box."""
    ascent, descent = font.getmetrics()
    for index, line in enumerate(lines):
        baseline = top + index * leading + (leading - ascent - descent) / 2 + ascent
        left = x if centre is None else centre - _width(font, line, tracking) / 2
        for at, character in enumerate(line):
            draw.text(
                (left + font.getlength(line[:at]) + tracking * at, baseline),
                character,
                font=font,
                fill=fill,
                anchor="ls",
            )
    return top + len(lines) * leading


# ---------- The cover ----------


def _book_shape(width: int, height: int, inset: float, spine: float, edge: float) -> Image.Image:
    """The book's outline as a mask: tighter corners at the spine (left) than at the edge."""
    mask = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(mask)
    box = (inset, inset, width - 1 - inset, height - 1 - inset)
    draw.rounded_rectangle(box, radius=max(0.0, edge), fill=255)
    # The spine's corners: the left edge redrawn as a narrow shape with the smaller radius.
    draw.rectangle((inset, inset, inset + edge, height - 1 - inset), fill=0)
    draw.rounded_rectangle(
        (inset, inset, inset + edge * 3, height - 1 - inset), radius=max(0.0, spine), fill=255
    )
    return mask


def _art_picture(art: dict) -> Image.Image:
    # The shelf-size copy: the shelf book at 2x already (every art has one; the image ships only these).
    return Image.open(ART / art["cover"].replace("covers/", "covers/shelf/")).convert("RGB")


@lru_cache(maxsize=64)
def _cover(title: str, author: str, art_key: str) -> Image.Image:
    art = next(each for each in arts() if each["key"] == art_key)
    k = SCALE
    width, height = BOOK_W * k, BOOK_H * k
    outer = _book_shape(width, height, 0, SPINE_RADIUS * k, EDGE_RADIUS * k)
    inner = _book_shape(width, height, LINE * k, max(0, SPINE_RADIUS - LINE) * k, (EDGE_RADIUS - LINE) * k)
    cover = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    # The art fills the book, cropped to it (object-fit: cover), inside the outline.
    cover.paste(ImageOps.fit(_art_picture(art), (width, height), Image.Resampling.LANCZOS), mask=inner)
    ink = Image.new("RGBA", (width, height), INK)
    rim = Image.eval(outer, lambda value: value)
    rim.paste(0, mask=inner)
    cover.paste(ink, mask=rim)
    draw = ImageDraw.Draw(cover)
    # The hinge: 1.5px of ink 8px in from the outline.
    hinge = (LINE + 8) * k
    draw.rectangle((hinge, LINE * k, hinge + 1.5 * k - 1, height - LINE * k - 1), fill=INK)
    # The title: Barlow Condensed 800, 29px on 0.92, tracked 0.01em, upper case, balanced, in the art's ink; the
    # name 10px under it, 700 13px on 1.15, tracked 0.16em. Inside the padding 20px 13px 14px 18px.
    colour = art["coverInk"]
    left, top = (LINE + 18) * k, (LINE + 20) * k
    room = (BOOK_W - 2 * LINE - 18 - 13) * k
    size = _title_size(title.upper(), 29 * k, 0.01, room)
    title_font = _font(800, size)
    lines = _balanced(title.upper(), title_font, 0.01 * size, room)
    below = _letter(draw, left, top, lines, title_font, 0.01 * size, size * 0.92, colour)
    name_font = _font(700, 13 * k)
    names = _wrap(author.upper(), name_font, 13 * 0.16 * k, room - 3 * k)[:4]
    _letter(draw, left, below + 10 * k, names, name_font, 13 * 0.16 * k, 13 * 1.15 * k, colour)
    return cover


def _png(picture: Image.Image) -> bytes:
    # 256 colours, dithered: a sixth of the size, and the paint looks the same.
    out = BytesIO()
    picture.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(
        out, "PNG", optimize=True
    )
    return out.getvalue()


@lru_cache(maxsize=256)
def cover_png(title: str, author: str, art_key: str) -> bytes:
    """The book's lettered cover at 2x (352 x 514), as a PNG."""
    return _png(_cover(title, author, art_key))


# ---------- The welcome's shelf (M3) ----------

SHELF_BOOK_W = 108  # the shelf's books, CSS px: the board's small books
SHELF_GAP = 14
SLOT_W, SLOT_H = 112, 160


@lru_cache(maxsize=64)
def welcome_shelf_png(name: str, books: tuple[tuple[str, str, str], ...]) -> bytes:
    """Members' books (title, author, art key) with a white slot between them, kept for the new member, their name
    at its foot (Emails board M3). Everything stands on the picture's foot, where the email's band begins."""
    k = SCALE
    book_h = round(SHELF_BOOK_W * BOOK_H / BOOK_W)
    left_books, right_books = books[: (len(books) + 1) // 2], books[(len(books) + 1) // 2 :]
    count = len(books)
    width = (count * SHELF_BOOK_W + count * SHELF_GAP + SLOT_W) * k
    height = max(SLOT_H, book_h) * k
    shelf = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    x = 0

    def place(book: tuple[str, str, str]) -> None:
        nonlocal x
        small = _cover(*book).resize((SHELF_BOOK_W * k, book_h * k), Image.Resampling.LANCZOS)
        shelf.alpha_composite(small, (x, height - book_h * k))
        x += (SHELF_BOOK_W + SHELF_GAP) * k

    for book in left_books:
        place(book)
    # The slot: white, outlined at its sides and top (1.5px), open at its foot; 4px and 6px corners at the top.
    slot = Image.new("RGBA", (SLOT_W * k, SLOT_H * k), (0, 0, 0, 0))
    draw = ImageDraw.Draw(slot)
    edge = round(1.5 * k)
    draw.rounded_rectangle((0, 0, SLOT_W * k - 1, SLOT_H * k + 12 * k), radius=6 * k, fill=INK)
    draw.rectangle((0, 4 * k, 6 * k, SLOT_H * k), fill=INK)
    draw.rounded_rectangle(
        (edge, edge, SLOT_W * k - 1 - edge, SLOT_H * k + 12 * k), radius=6 * k - edge, fill=WHITE
    )
    font = _font(700, 10 * k)
    tracking = 10 * 0.16 * k
    label = _wrap(name.upper(), font, tracking, (SLOT_W - 16) * k)[:2]
    leading = 10 * k
    _letter(
        draw,
        0,
        SLOT_H * k - 16 * k - len(label) * leading,
        label,
        font,
        tracking,
        leading,
        INK,
        centre=SLOT_W * k / 2,
    )
    shelf.alpha_composite(slot, (x, height - SLOT_H * k))
    x += (SLOT_W + SHELF_GAP) * k
    for book in right_books:
        place(book)
    return _png(shelf)


def welcome_shelf_size(count: int) -> tuple[int, int]:
    """The shelf's size in CSS px with `count` members' books."""
    book_h = round(SHELF_BOOK_W * BOOK_H / BOOK_W)
    return count * (SHELF_BOOK_W + SHELF_GAP) + SLOT_W, max(SLOT_H, book_h)


def welcome_slot_opening() -> int:
    """The slot's width inside its 1.5px outline (CSS px), where the email's band rule stops."""
    return round(SLOT_W - 2 * 1.5)
