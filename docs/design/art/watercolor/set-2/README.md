# Watercolor art, set 2: ready to implement

Approved by Josef on 2026-12-05: "all book designs are ready and approved". This set is every watercolour book on the
design canvas (page "Covers: Watercolor", https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D): 35 arts, each a cover
(board `WCCover*`) and the matching title-page art for the opened book (board `WCBook*`). The files here are the
canvas images byte for byte (pages), or the same image resized to 2x (covers).

**Strata leaves the app completely** (Josef, 2026-12-05). This set replaces both strata set 1 and watercolor set 1.
After it ships, the app has one category of book art: `watercolor`, 35 arts.

`contact-sheet.png` shows all 35 covers (top) and their title pages (bottom), in manifest order.

## What changes in the app

1. **Replace the art.** `web/src/ui/art/watercolor/{covers,pages}` take this set's `covers/` and `pages/` (35 each).
   `manifest.json` replaces `web/src/ui/art/watercolor/manifest.json`. Delete `web/src/ui/art/strata/` entirely.
2. **One category.** In `web/src/ui/art/bookArt.ts`, drop the strata globs and the strata entries in `BOOK_ARTS`. Since
   every art now has its name on the paint, `knockout` is always false. `ArtCategory` can stay as a one-member type
   or go; keep `category` on each art if the design chooser still groups by it.
3. **Designs a member already chose.** Books store `design` as `"<kind>/<key>"` (`api/trove/books/models.py`,
   `Design`). Every strata art has a watercolour repainting in this set, so map each stored strata design to its
   repainting (`strataToWatercolor` in `manifest.json`):

   | Stored | Becomes |
   |---|---|
   | `strata/lake` | `watercolor/mountain-lake` |
   | `strata/desert` | `watercolor/desert-arch` |
   | `strata/coast` | `watercolor/sea-cliffs` |
   | `strata/valley` | `watercolor/autumn-hills` |
   | `strata/karst` | `watercolor/karst` |
   | `strata/winter` | `watercolor/aurora` |
   | `strata/fields` | `watercolor/long-fields` |
   | `strata/lagoon` | `watercolor/lagoon` |
   | `strata/city` | `watercolor/lakefront` |
   | `strata/forest` | `watercolor/forest` |

   Rewrite stored values once (a migration in the books feature), then make `Design` the 35 `watercolor/<key>`
   values and regenerate the API client. `tests/test_book_editing.py` already checks that `Design` and the manifests
   match.
4. **Books with no chosen design.** These take their art from a hash of the book id modulo the number of arts. With
   strata gone and 25 new arts, most books get a different cover. That is expected (Josef replaced the whole set);
   a book's cover and its opened page still always match, and it stays stable from now on. New sets go on the end
   of the list.
5. **Seeded sample books.** `scripts/` seeds sample books "each with its own cover, watercolours first" (#82). Point
   them at keys in this set; none should name a strata design.
6. **Keys kept from set 1.** `mesa`, `hills`, `lake`, `winter`, `city`, `blossom`, `autumn`, `beach`, `lighthouse-day`
   and `lighthouse-dusk` keep their keys, so anyone who chose one keeps it. Three of their files changed since set 1:
   the inks of `lake` (#182e44), `winter` (#2e1f35) and `beach` (#44201f) went a step darker on 2026-12-05. Take this
   set's manifest, not set 1's.

## Files

| What | Files | Size | Use |
|---|---|---|---|
| Cover art | `covers/<key>.webp` | 472 x 688 (the 236 x 344 cover at 2x) | Every book size: the 176 x 257 shelf book and the 236 x 344 large book |
| Page art | `pages/<key>.webp` | 1140 x 1368 (the 570 x 684 title page at 2x) | The opened book's left page, behind the title, byline, blurb and button |
| Animations | `anim/<key>-quick`, `-loop` (`.webm` and `.mp4`), `-poster.webp` | 472 x 688 | Coming from the animations session, async: see below |

`manifest.json` lists the 35 in order. Each entry has `key`, a human `name`, `coverInk`, `pageInk`,
`coverInkContrast`, `cover` and `page` paths, the `anim` paths, and `canvas` (the board names, plus the sample title and
author shown there, which are not data for real books).

## The inks

- `coverInk`: the colour of the title and the full name on the cover, chosen from the paint behind the title.
  On a dark sky it is cream `#f6efe0`, otherwise a dark ink from the painting's own palette. Every cover was checked
  by eye at shelf size on 2026-12-05.
- `coverInkContrast`: the measured ratio against the mean of the paint behind the title. All are at least 4.5 except
  `umbrellas` (2.66): cream was picked by eye over a dark ink that went murky on its slate rain, at the 29px
  extra-bold title size, in the 2026-12-05 ink check, and flagged to Josef.
- `pageInk`: the dark ink for the opened book's title page, whose text always sits on paper.

None of the inks is the UI red. They are art data and belong with the art, not in the design tokens.

## Unchanged from set 1

Everything else is set 1's spec (`docs/design/archive/art/watercolor/set-1/README.md` on main):

- the book object, the 176 x 257 shelf size and the narrow hinge;
- the padding, and the title in Barlow Condensed 800 caps at 29px;
- the name in 700 caps at 13px, +0.16em, with a 10px gap;
- the name with no knockout, on the paint;
- `alt=""` on the art, and `aria-label="<Title>, by <Full name>"` on the book;
- the page art filling the left page of the opened book, `object-fit: cover; object-position: bottom`.

The page art's upper left (about x 0 to 470, y 0 to 350 of 570 x 684) is kept as paper for the text.

## Animations (async)

The animations session is making the clips for all 35 the same way as set 1. Each art gets:

- `quick`: about 4 s, ending on the finished cover;
- `loop`: 25 s and seamless, used only on the sign-in intro;
- `poster`: the finished cover.

The playback rules are set 1's. Use `quick` for the reveal, the picks and the design studio. Use `loop` for the
sign-in blank book only. On `prefers-reduced-motion`, show the poster and play nothing. Clips are muted and
`playsinline`.

The clips land in `anim/` here when ready and do not block the rest. Until then, `bookArt.ts` already treats a
missing clip as `null`, so a cover without one simply shows the still.

## Source

The images come from the canvas boards. They were rendered by the scripts in `docs/design/art/watercolor/`
(`covers.py`, `abstract*.py`, `still.py`, `metaphor*.py`, `pages*.py`, all seeded) on this branch and the animations
branch. The set was packaged by `package_set2.py` from the live canvas images (`arts.py` holds the key, name and page
ink of each). The reasons for every change are in `docs/design/decisions.md`.
