"""Partner shelves: a shelf in the library for books made with a partner (Josef, 2026-12-09). A shelf is a key on
the book, set by the seed (unclaimed.py, `shelf`), and a title here. Nothing else about a partner is shown: no logo,
description, link or badge. A second partner is one more line."""

PARTNER_SHELVES: dict[str, str] = {
    "veale": "From the Veale Institute",
}
# A partner shelf shows at most this many books. Search reads its books through the partner shelves, so this stays
# well above a shelf's size: a book past it could not be found.
PARTNER_SHELF_LIMIT = 200
