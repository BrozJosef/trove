# Trove design system

The look is **Manga screentone**: black ink on white paper, screentone dots for shade, one burst of
lines for emphasis, and one red for the one thing to do next. This file is the rulebook. The picture
of it is the **Design system** page of the design canvas (`docs/design/shelf/`, published at
https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D). The code of it is
[`docs/design/system/tokens.css`](system/tokens.css).

Read this before you build or change any UI. Everything here sits beside the product rules in
`CLAUDE.md` and `docs/trove.md`, which come first.

## The one-minute version

- Ink (`--ink`) on paper (`--paper`). White (`--white`) is for things you can pick up: books, fields,
  bubbles, panels.
- **Red is the primary action, and the Librarian's pencil in the interview.** One red button per screen. Errors,
  success and selection are never red. The one exception (2026-11-19, Josef): the Librarian's handwriting and marks
  in the interview, inside the answer box only (the notebook is gone with direction A, 2026-12-07), are red, as thin
  line-work only, never a filled shape, button, tag or state. Never on a book: the handwritten sign-off under the
  title is gone (Josef, 2026-12-07). See Additions, "The interview, direction A".
- Three faces: **Barlow Condensed** (short caps labels), **Newsreader** (book titles, page titles, the
  Librarian's voice), **IBM Plex Sans** (everything you read to do a task).
- A small 5px corner radius (approved 2026-11-19, Folio); the search field and avatar are square; a rounded bubble only for speech.
- Shade is made of dots (tone) for cast shadows and diagonal cross-hatching on spines and under ledges (approved 2026-11-19, Folio), never a blur, a gradient or a glow.
- One focal point and one primary action per screen. Left-aligned.
- Every state is designed: rest, hover, pressed, focus, disabled, busy, error, empty.

## How strictly to follow it: fixed, default, free

A system is a set of decisions, not a cage. Each rule below belongs to one of three tiers.

**Fixed. Change only with a human's yes.** The identity. If these move, the product stops looking like itself.
Fixed isn't frozen: when one of these turns out to be a real limit, raise it with the human and record the change here.

- The palette and the red rule.
- The three faces and their jobs; caps only on short display-face labels.
- 5px corner radius; the search field and avatar are square; the bubble exception as above (Folio, approved 2026-11-19).
- Dot tone for shade; no blur, gradient or glow.
- The scrim lightens, never darkens (Josef, 2026-12-05): behind the reader, a sheet, the menu or a dialog, the page
  under it takes a paper wash at 76% with ink dots at 34% over it (`.scrim` in `tokens.css`).
- The book object: white, outlined, a dot shadow, title and full name only.
- Every product rule in `CLAUDE.md` (names, no counts or ratings, no cold messages, no performance features).

**Defaults. Follow them, or say why not in the PR.** Good answers we already found.

- The component recipes in `tokens.css` and on the canvas, with all their states.
- The screen pattern: top bar, then the Librarian's band, then shelves; 44px gutters.
- The spacing scale and the 48px (`--control`) and 44px (`--tap`) sizes.
- One focal point, one primary action.
- Specific copy: buttons say what they do; anything invented is marked as a placeholder.

**Free. Design it, then add it back.** Screens and parts we have not drawn yet: the interview, checkouts,
the meeting, settings, anything new.

1. Compose from the tokens and the existing recipes first.
2. If no recipe fits the task, design a new pattern. Keep to the tokens, the line language (2px / 3px
   ink) and one focal point.
3. Record it under **Additions** below, with the task it solves and a small snippet, so the next
   person reuses it rather than reinventing it.
4. A new idea earns its place by solving a real task, not by adding flavor.

If you are unsure whether something is fixed, ask the human (see "Product questions" in CONTRIBUTING.md).
Don't decide the identity in code.

## Tokens

Defined in `tokens.css`. In feature code use the variables, never raw values.

| Group | Tokens | Rule |
|---|---|---|
| Color | `--paper` `#FAFAF7`, `--paper-sunk` `#F0F0EB`, `--white`, `--ink` `#111`, `--ink-2` `#55554F`, `--ink-3` `#8C8C89`, `--rule` `#C9C9C6`, `--red` `#D42A27` (`--red-hover`, `--red-press`) | `--ink-3` is for disabled borders only, never text. `--rule` is text only on ink. |
| Context | `--fg`, `--bg`; wrap a dark region in `.dark` and every component follows | Dark regions are for the Librarian's band and the sign-in panel, not whole pages. |
| Type | `--font-display`, `--font-serif`, `--font-sans` | See the type roles below. No monospace in product UI. |
| Space | `--s-1`…`--s-8` = 4, 8, 12, 16, 24, 32, 44, 64px | Page gutter is `--s-7`. A value off the scale is a layout smell. |
| Line | `--line` 2px (controls, book outline), `--line-heavy` 3px (panels, bubbles, dialogs) | |
| Radius | `0` default; `--radius-pill`; `--radius-bubble` | See above. |
| Size | `--control` 48px, `--tap` 44px | Nothing you can press is smaller than `--tap`. |

Allowed text/ground pairs (WCAG AA): ink on paper 18:1; ink-2 on paper 7.2:1; white on red 5.0:1; paper on
ink 18:1; rule on ink 11.4:1.

### Type roles

| Role | Face | Size / line | Case |
|---|---|---|---|
| Page title | Newsreader 600, −0.015em | 48–54 / 1.02 | Sentence |
| Shelf name | Barlow Condensed 800, +0.04em | 30 / 1 | CAPS |
| Nav, buttons | Barlow Condensed 600–700, +0.10–0.14em | 17 / 1 | CAPS |
| Caption chip | Barlow Condensed 600, +0.14em | 14 | CAPS |
| Book title | Newsreader 600 | 13.5 shelf, 27 feature | Sentence |
| Book title on a strata cover (Josef, 2026-11-20; sizes 2026-11-21) | Barlow Condensed 800, +0.01em, line-height 0.92, set left | 29 on the 176 shelf book (78 on the 472 board cover, the same book scaled) | CAPS, no knockout; the full name right under it (10px gap), Barlow Condensed 700 13px caps +0.16em in the cover's ink, on a white knockout where the art rises into it. Watercolour covers (2026-11-23): the same type with no knockout, title and name in the art's cover ink, cream on a dark sky |
| Book author (full name) | Plex Sans 600, +0.12em, line-height 1.3 | 9.5 | CAPS, wraps to 4 lines |
| The Librarian's voice | Newsreader italic | 19–22 / 1.3 | Sentence |
| Body, labels | Plex Sans 400/600 | 15–16 / 1.5 | Sentence |
| Hint, secondary | Plex Sans 400, `--ink-2` | 14 | Sentence |

A sentence is never set in caps.

## Tone and texture

- `.tone-fine`, `.tone-mid`, `.tone-dense`: dot grounds. `.tone-fade` dissolves one. Tone is a ground and a
  shadow, **never behind running text**.
- `.burst`: fanned lines. **Once per screen, behind the Librarian's pick only**, inside `.dark`. With `.halo` behind the feature book.
- The book's shadow is offset dots. The shelf board is `.ledge`. There are no blur shadows anywhere.
- **A book arrives whole** (Josef, 2026-12-16). On the shelf, a book waits for its art, then its cover, spine, lettering
  and shadow fade in together (320ms); the recommended book does the same. After 2.5s it stands there as a paper book
  and its art fades in when it comes.
- A ledge runs 1px up behind the books' feet, so no light line shows between them in a zoomed browser.
- A book opened with the pointer lies flat again once the book screen closes; only keys leave it risen.

## Components

All in `tokens.css`; see the canvas for every state. Markup is in the boards' source files.

- **Buttons:** `.button` + `.button-primary` (red), `.button-secondary` (ink outline), `.button-quiet`
  (text). Add `aria-busy="true"` while sending and `disabled` when unavailable. `React`: `web/src/ui/Button.tsx`
  keeps `variant="primary" | "secondary"` and gains `"quiet"`.
- **Fields:** `.field` with a `<label>`, an input / textarea / select, and an optional `.hint`. Error is
  `data-invalid="true"` on the field: a heavier border and a plain sentence with a "!" block. `.choice` for checkboxes and radios.
- **Navigation:** `.wordmark`, `.nav` (the four items Shelf, My book, Checkouts, Past meets; current page has
  `aria-current="page"`), `.search`, `.avatar`.
- **Content:** `.book` (+ `.book-lg`, `.book-sm`), `.shelf-head` + `.shelf-books` + `.ledge`, `.band` (the Librarian's
  feature), `.caption`, `.bubble`, `.contents` (dotted leaders), `.panel`.
- **Feedback:** `.message`, `.message-error`, `.empty`, `.dialog` on `.scrim`, `.skeleton`.

## Rules that are easy to break

- Buttons say what happens ("Ask to check out", "Save contact details"), never "Submit" or "Continue".
- A book shows its title and the author's full name. Never a headline, employer, genre, count, rating, badge or "popular" mark.
  A student's book and a VP's book are identical.
- Search is small and secondary. It is never the hero.
- Empty states are left-aligned with a dotted frame and one next step. No illustrations.
- A dialog only when the task cannot happen in place.
- Motion answers something the person did: hover, press, a page turn. Nothing animates on load or loops.
  120ms, no bounce. `prefers-reduced-motion` turns transitions off.
- Focus is a 3px ink ring (white on dark), always visible for keyboard use.
- Check new UI against [ai-tells.md](ai-tells.md): did a person choose this, or did a default?
- **The wordmark never moves between pages** (Josef, 2026-12-08). Every bar that carries it is `--bar-height` tall
  with `--bar-inline` side padding (`ui/styles.css`) and centres it: 80 / 36px at 1100 and up (the wordmark at x 36,
  y 18), 80 / 24px from 720, 56 / 16px on a phone (x 16, y 6). A bar that wraps to a second row keeps the first at
  that height. Don't give a bar its own height or padding, and draw a bar's rule as a shadow under it, not a border
  inside it, which would lift the wordmark by half a pixel. The one exception, by design: search on a phone swaps
  the word for the mark in the same place. The sign-in, join, verify and reset pages use the same place and size too
  (Josef, 2026-12-08: one position everywhere); the rest of their StartJoin/AuthUp bar is as approved.

## Before you call a screen done

1. Tokens only: no raw color, size, font or radius in feature code.
2. One focal point and one primary action.
3. Every state designed (rest, hover, pressed, focus, disabled, busy, error, empty).
4. 44px targets, allowed contrast pairs, visible focus, a text label on every control.
5. Product rules hold (names, no counts, no cold messages, no feed).
6. Copy is specific; invented copy is marked as placeholder.
7. Run it past `ai-tells.md`.
8. A new pattern? Add it to Additions below.

## Reference screens

On the canvas: **Reference screen · The shelf** (top bar, Librarian's band, shelves) and **Reference
screen · Sign in** (form screen). Copy their structure for new screens.

## Porting to the app

`tokens.css` is the source until it is merged into `web/src/ui/styles.css`. The `--color-*` and `--space-*`
variables the app already uses are aliased in it, so porting is a drop-in. The fonts ship with the app
(`web/src/ui/fonts/`: Google Fonts' own files, SIL OFL): Barlow Condensed 500–800, Newsreader 400–700 + italic, IBM
Plex Sans 400–600, Caveat 600. When `styles.css` carries
the tokens, this file stays the rulebook and `styles.css` the implementation.

## Handoff: build the shelf page (static, first screen)

**Build this:** Reference screen · The shelf, i.e. manga B2. Source of truth for pixels:
`docs/design/shelf/project/SysShelf.dc.html` (identical to `MangaB2.dc.html`); live at the canvas link above, page
"Design system", board "Reference screen · The shelf". Static for now: no click behavior, "Ask to check out" is
shown but inert (`aria-disabled` is not needed; just don't wire it). Books are white (cover art is undecided).
Seed 18+ sample books (title + full name only; titles are in the board) and let the shelves scroll.

**Setup.** Copy `docs/design/system/tokens.css` into `web/src/ui/styles.css` (the old `--color-*`/`--space-*` names are
aliased). Add to `index.html`:
`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..500&family=IBM+Plex+Sans:wght@400;500;600&display=swap">`
(self-hosting the same three families is fine). Use the classes in `tokens.css` as written.

### Desktop (1440 reference; fluid down to 960)

Page ground `--paper`. Four stacked parts:

1. **Top bar**, 16px from top, 48px high, 36px side padding, `display:flex; align-items:center; gap:36px`:
   `.wordmark` ("Trove"), `.nav` (Shelf, My book, Checkouts, Past meets; Shelf has `aria-current="page"`),
   then right-aligned `.search` (placeholder "Search by topic", 230px) and `.avatar` (initial).
2. **Librarian's band** (`.band.dark`), starts 80px from top, 384px high, full width, slanted bottom edge. A 3px ink
   rule runs parallel 12px below the slant (`transform-origin:0 0; rotate(-atan(28/width))`). Inside:
   `.burst` (`--fx:82%; --fy:46%`, opacity .55) and `.halo` (476×476, left = bookLeft−120, top −40) behind the
   book; a left-to-right fade (`linear-gradient(90deg,#111 0,#111 44%,transparent 70%)`) over them so no line crosses
   the text; text column at left 44px: `.caption` "The Librarian recommends" (top 34px), page title 48px Newsreader
   (2 lines, 18px below caption), "by Hana" (Plex 600 13px, caps, `--rule`), the reason as `.voice` 22px with a
   4px white left rule and 18px padding (max 640px), then at bottom 48px a row with the primary button
   (`.button.button-primary`, label "Ask to check out", white 2px frame on dark) and the note "A thirty-minute
   video call" (display face 14px caps, `--rule`). The feature book (`.book.book-lg`, 236×344, rotated 3deg) sits at
   left = width−374px, top 18px.
3. **Shelf rows**: first row top 500px, second 780px (i.e. 36px under the band's rule, then 28px between rows); left/right
   gutter `--s-7` (44px). Each row: `.shelf-head` (`.shelf-name` + rule + "See all"), `.shelf-books` (flex, gap 28px),
   then `.ledge` that runs full-bleed to the page edge (margin `0 -44px 0 -8px`). Shelf names are placeholders
   ("Changing course", "Starting over").
4. Row of books overflows horizontally with `overflow-x:auto` and scroll-snap when there are more than fit (at 1440
   six to seven 176px books fit per row). Add 36px of space below the last ledge for its dot shadow.

**Book** (`.book` 176×257 on the shelf, `.book-lg` 236×344, `.book-sm` 92×136; the shelf book was 122×178 until
2026-11-21, when Josef chose the larger size so the cover art and its type read better; shelf gap 36px): white cover, 2px ink outline (3px on lg), a narrow hinge:
a 1.5px ink line 8px in from the left edge, with the cover's type starting 18px in (Josef, 2026-11-21: the old
hinge at 12px with type at 21px took too much of the cover), dot shadow offset 8px right and down, title Newsreader 600 13.5px (27px on lg) at top, full name Plex 600
9.5px caps at bottom. A long name wraps (also at a hyphen) and stops at 4 lines with an ellipsis, so a real full name is never cut (it was 3 until 2026-11-15, when long names hit the limit; Josef approved 4); "ALEXANDRA OKONKWO-BRENNAN" takes 3 lines on `.book` and `.book-sm`, 2 on `.book-lg` (measured in the app with the real fonts). Title and full name only; never a headline, employer, genre, count or badge. Make the book an `<a>`
(or `<button>`) with `aria-label="<Title>, by <Full name>"`, a focus ring and the hover lift (`translateY(-4px)`).

**Nav, shelf row and band** have no other states in this slice. Search is a text input styled as `.search`.

### Phone (proposed here; not drawn on the canvas yet)

Breakpoint: below 720px. Same parts, rearranged:

- Gutter 16px (`--s-4`). Top bar 56px: `.wordmark` at 22px, `.search` collapses to a 44px icon button, `.avatar` 36px.
- **Nav moves to a bottom tab bar**: fixed, 64px high, four equal items in the nav style at 14px, paper ground,
  3px ink top rule, the current item has a 3px ink bar on top. Each target at least 44px.
- **Band** stacks: caption, title (34px Newsreader), reason (`.voice` 18px), button full width (min-height 48px), and the
  feature book at `.book-lg` scaled to 168×244 placed below the button, left-aligned, no rotation. Keep the slanted
  edge (20px). Burst and halo stay, centered behind the book, opacity .45.
- **Shelf rows** keep `.shelf-head` (shelf name 24px) and scroll horizontally with scroll-snap; books 104×152 (use
  `.book-sm` proportions), gap 20px, the first book starts at the gutter, the next one peeks in. The ledge spans the full width.
- Page bottom padding 64px so the tab bar never covers the last ledge.

### Tablet (720–1099px)

Desktop layout with 24px gutters, the search shrinks to 180px, band title 40px, the feature book stays on the right
at width−300px, rows scroll horizontally.

## Handoff: the open book (book screen B)

**Approved by Josef, 2026-11-19.** Build this in place of the current `BookReader` look. Source of truth:
`docs/design/shelf/project/FreshReaderOpen.dc.html` (canvas page "Fresh directions", board "Book screen B · the book
opens"). **No art for now:** pages are plain `--paper`; the art inside the book and on the covers is still to be decided,
so leave the art layer out (keep a place for one image under each page's content).

- **Around the book.** The page keeps the shelf's top bar exactly as on the shelf. Below it the shelf stays in place at
  60% opacity under fine ink dots (`.9px` dots on a 5px grid, opacity .4); the opened book's place on the shelf stays
  empty. There is no other toolbar, backdrop or button outside the book.
- **The book.** Centred, 1180 × 724 at 1440 wide. One board in the book's cover colour (use `--ink` until covers are
  decided), radius 4, 8px larger than the pages all round; the spine shows as a 24px tab at head and foot of the
  gutter; one sheet of page edge (white, 1.5px ink) 6px proud of the pages. Two pages, each a flat plane 570 × 684,
  `--paper`, 2px ink outline (1px where they meet at the gutter), and a 36px strip of dot shade down the gutter.
  No curves, blur or stacked layers: each page is one plane that carries all of its own content.
- **Controls live in the book.** Left page head: "✕ Close the book" (Esc too). Right page head: page tabs
  Contents, 1, 2, … (the current one underlined). The lifted corner at the right page's foot turns forward;
  ← → and swipe turn too. No page numbers or turn links at the feet. No helper sentences anywhere.
- **Spread 1:** left, the title page: title (Newsreader 600, 42px), "by" full name (byline), blurb, then
  "Ask to check out" (`.button-primary`). Right, the contents: numbered rows (number, chapter title, one-line summary,
  ›), dotted rules, hover shades the row `--paper-sunk`.
- **Spread 2 (a chapter):** left, the contents again, compact (no summaries), the current chapter reversed in ink,
  and "Ask to check out" under the list. Right, the chapter: a large number (Barlow Condensed 800, 120px), the title
  (Newsreader 600, 38px), the summary (Newsreader 19px). **Never put Ask to check out under a chapter**: it would
  read as checking out that chapter.
- **Motion (Josef, 2026-11-19).** Clicking a book on the shelf is a 3D move: the view zooms in on that book where it
  stands, then the book opens up in 3D, the cover swinging about the spine, into the open spread. A page turn
  rotates a page plane about the spine in 3D (`transform-style: preserve-3d`, the content on the plane turns with
  it). Reduced motion swaps states with a short fade. Built and workshopped with Josef on 2026-11-21: see Additions,
  "The open book in motion", which replaces the zoom with the book itself flying forward.
- **Demo before anything is pushed.** Josef wants to see a working demo of the open and the turns first and will
  likely workshop them with the implementation session. Nothing of this screen goes to main until he has.
- **Removed:** "I have one like this" (sparks) is not on the book screen. `docs/trove.md` still lists sparks; that
  plan change is the orchestrator's.
- **Phone:** not drawn yet. Until it is, show one page at a time at full width with the same head controls.

## Additions

Patterns added after v1. Each entry: name, the task it solves, date, owner, snippet or link.

- **A question beside the answer** (canvas page "Librarian search", board `SearchRefine`; 2026-12-10, Trove UI; approved by Josef 2026-12-11): when the Librarian asks while its books are already shown, the question panel unfolds from the field as before, but its choices sit in a wrapping row (36 high, 14px), and an X at the end of the question line closes it while the books stay. The X is a 40px square with the field's cross, on exactly the same centre as the field's X, so the two stack (Josef 2026-12-11). On desktop the book up top shrinks to at most 0.86 to fit between the panel (+24) and the row (−32), moving down with its words and chevrons; the row stays, and the words never come within 16px of it. On a phone the page below the field moves down by the panel's height. The spectacles sit in the question's mark while it is open and return to the note's mark on X or an answer. The panel doesn't take the focus. Esc closes the question first, then search. Built in `WheelSearch.tsx` (refine) and `QuestionPanel.tsx`.
- **Room around search's book up top** (2026-12-15, Josef: the page was squeezed): on desktop the row's books are a
  fifth of the stage's height wide, from 120 to 176 (were 198 in every window), 20 apart. The book and the
  Librarian's words are centred between the threads (+40, kept whether or not there are any) and the row (−40). Under
  840px tall the words take their compact sizes. They never touch the threads or the row: a window too short for them
  scrolls.
- **Search's fan opens its books** (2026-12-15, Josef): a book pressed in the fan opens with the shelf's own opening,
  starting at its size and tilt there and straightening on the move's curve (`search/fan.ts`); closing goes back to
  the same place and tilt. Its copy fades in and out over it (110ms), so a neighbour's overlap never jumps. The dot
  shade is printed on the cover, the spine and the back board, so it rises and swings with them.
- **A book coming back to search's row lands** (2026-12-15, Josef): when another book goes up, the one that was up
  comes down from 14% of its width above its place over 520ms, slowing as it lands (`Stage.tsx`, `landing`).
- **Covers on the boards are lettered as in the app**: each watercolour cover in its art's `coverInk` (cream on
  city, mesa and lighthouse at dusk), its name on the paint with no knockout; strata covers in ink on a white knockout.
- **Shorter labels on a phone** (2026-12-07, Josef): where a full label would wrap or crowd its row under 720px, the
  control shows a shorter one that keeps the meaning (`<span class="label-wide">Send answer</span><span
  class="label-phone">Send</span>`), and its `aria-label` keeps the full words. Desktop labels never change.
- **No words on the interview's floor** (2026-12-07, UI Design): every answer state keeps its controls in the answer
  box's sunk foot, which never moves. Listening happens inside the box (the words as they come), with Speak turned
  into Stop in its place (Josef, 2026-12-09). No "Listening…" or "This is what I heard" lines; the microphone's own
  news (it stopped, or failed) sits inside the box over the foot.
- **City, Program and Class year** (board `CwruFields`, approved by Josef 2026-12-09; `CwruDetailsFields` in
  `web/src/features/account/MemberContextFields.tsx`): three optional plain text fields in one row under the place
  chips, on the welcome before the interview and in Settings, City first. No "optional", no hints, no suggestions
  list; they stay when Not part of CWRU is ticked. Labels take their setting's style (the welcome card's small caps,
  Settings' 14px field labels). Class year takes four digits only. On a phone City runs the width and Program and
  Class year share the next line. The welcome's short-window step tightens the spectacles and headline a little more
  so Start stays on the first screen at 1280 × 720; `web/e2e/cwru-fields.mjs` checks it at 1440, 1280 × 720 and 390.
  Where the card still runs past the window (a short laptop window, a phone), its sunk foot with Start sticks to the
  window's bottom edge and the fields scroll under it.
- **A shelf that comes and goes moves nothing** (Josef, 2026-12-09; `WishlistShelf.tsx`): the Wishlist, last in
  the library, fades in (280ms) as it arrives; going, it fades out (180ms) and then closes up its height and the space
  above it (420ms), so a page scrolled to its foot glides up rather than jumping. While a book is open nothing leaves:
  a book taken off keeps its place until the book is home. The space between shelves is each shelf's top margin, not
  the grid's gap, so a shelf can take its space with it. Reduced motion: it simply comes and goes.
- **A ribbon steps aside for the opening** (Josef, 2026-12-09; `Bookmarks.css`): a bookmarked cover's ribbon fades
  out in 90ms as its book opens and fades back in (260ms) once the book is home and closed, on shelves, search, the
  hero and the 3D book. `web/e2e/wishlist-motion.mjs` checks both.
- **A screen fits a short window in one order** (2026-12-08, Josef; search): a screen whose art stands on the bottom
  edge under a stack hanging from the header closes the stack up first (it moves toward the header and its type gets
  smaller), then makes the art smaller down to a set minimum, then drops the least needed words (a member's opening
  line, whose question the field's prompt already asks). Nothing overlaps on the way. Something placed over a layout,
  such as the spectacles, is placed by name and goes to its new place at once when the window changes. Search's
  numbers and checks: `docs/design/smart-search.md`, "Fitting the window"; `web/src/features/discovery/search/fit.ts`.
- **Short windows** (2026-12-08, Josef: "books, spectacles and heading pile on top of each other when the books
  should get smaller"). Layouts switch by width (720, 960, 1100), but a window can be wide and short: a laptop
  window at 1024 × 640, a phone on its side at 844 × 390. Screens with large art scale it with the height too:
  - **The rule.** Where the design puts the main action on the first screen (the shelf hero's button, the
    interview's Start and Send, the reveal's Open my book, the done screen's buttons, the no-book card, an error
    page's ways out, the form on sign-in and join), it stays there on a short window, down to the height the
    screen's art allows (600px for the welcome and the reveal, 640px for the done screen, 500px for the rest),
    and the art gets smaller rather than pushing it down. Below that the page scrolls; nothing overlaps.
  - **How.** `max-height` media queries in steps (from `860px` down to `480px`), each taking sizes the
    screen's narrower layouts already use (the phone's spectacles, the tablet's `--k`), so a short window shows
    no new look. Only where the room depends on content (the answer box under a question of any length) is it
    measured, and then again on every resize and change (`useAnswerRoom`).
  - **Below 1100 and short, the reveal stands side by side**, the book beside its page of options as on a desktop,
    rather than stacked with the options a screen below.
  - **Documents scroll.** The review, My book's open book and the legal pages are reading pages at the reader's
    size; they are not scaled to fit (the legal head takes the phone's sizes on a short window).
  - **Anything placed by measuring** (a fixed overlay, a portal, a FLIP's start) measures again on resize, or
    measures at the moment it moves. The phone's ☰ menu closes when the window widens past the phone layout.
  - `web/e2e/resize.mjs` (`npm --prefix web run test:resize`) walks every page through eight windows live, in
    Chrome and WebKit, and checks overlaps, clipping, the first screen, and that a live resize lands where a fresh
    load does.

### Build handoff: the Librarian's new marks (canvas page "Interview, redesigned", board `LibMarks`; approved by Josef 2026-12-08; built 2026-12-08, client side: `Ink.tsx`, `shapes.ts` and `Librarian.css` in `web/src/features/interview/librarian/`)

The server already sends the moves `circle` and `question` (and `tick`); today the client draws circle as an
underline and question as a plain note (`DRAWN_AS` in `web/src/features/interview/apiInterviewClient.ts`). Draw
them as their own marks, in `Ink.tsx` / `Librarian.css`, in `--red` like every other mark.

**Dropped by Josef: no margin, no tick.**
- **Text keeps its ink inside its clip** (2026-12-08, Josef: a search placeholder's "g" and closing quote were cut,
  and the caret sat on the italic "A"; "make sure it doesn't" happen anywhere). Whatever clips text (a field, an
  ellipsis, a clamp, a scrolling row, a cover) leaves room inside the clip for what letters draw outside their line: an
  accent over a capital (Č), descenders, an italic's lean, a T's arm.
  - **How.** Room is inner: padding (or, in a field, line height: a field clips its text to its line) with the same
    negative margin outside, so nothing moves on screen. Never smaller type. `0.2em` and `3px` cover a line of text;
    a field's line is at least 1.4 of its size.
  - **Placeholders** start where the caret stands or right of it: an italic placeholder never leans left of the caret.
  - **Checked by** `web/e2e/text-ink.mjs`: every field (with a probe "Mensah Č “gyj”") and every clipping box (as it
    is and with "Čgj" in front of its words) on every page, in Chrome and WebKit at the resize walk's windows.
- **A cover's title is set whole** (Josef, 2026-12-09). A title whose longest word is wider than the cover's measure
  ("TRANSLATING" in "Translating for My Parents") gets smaller type, just enough for that word to fit, measured on the
  real font in the cover's own type; every other title is exactly as it was. Words never break or hyphenate. The fit is
  a ratio of the cover's type, so it holds wherever a lettered cover is drawn (`web/src/ui/CoverTitle.tsx`, used by
  every `.book-title`), and `api/trove/books/covers.py` draws the emails' covers the same way. `text-ink.mjs` renames
  every book "Translating for My Parents" and checks each word lies whole inside its title at every window.
- **A question is one view** (2026-12-08, Josef). The question, the answer box and its foot stay on one screen however
  long the answer:
  - **The box grows, easing** (220ms), with the words, as tall as the page's own rules make it, until the page would no
    longer fit the window (the visual viewport, so above a phone's keys); from there the words scroll inside the box.
    It is never smaller than its least height (a short window keeps the "Short windows" rule: Send on the first
    screen, the page scrolling below that). A box the layout makes taller than its words (a phone's, which runs down to
    the foot of the screen) is left to that layout. `useCappedBox.ts` in `web/src/features/interview/librarian/`.
  - **The ink scrolls with the words**: the marks, notes and the Librarian's own line are inside the scrolling box,
    and a note over the first line has the line's opened room inside it, never cut.
  - **The words are followed**: new words (typed or dictated) keep the end in view, at once, a line at a time, as a
    textarea does. A member who has scrolled up to read is left where they are until they come back to the end.
  - **Nothing hops**: no scroll runs on into the page (`overscroll-behavior: contain`), the browser's scroll anchoring
    is off, the box's scroll never drops back, the spectacles never move, and the foot only eases. On a phone the
    listening foot's waveform row eases open (320ms) as dictation starts.
  - `web/e2e/librarian-ink.mjs` (`npm --prefix web run test:librarian-ink`) records every painted frame of a long
    answer, typed and dictated, in Chrome and WebKit at 1440 × 900 and 390 × 664, with reduced motion as the exception
    to easing, and checks all of this and the ink (notes apart and nearer their own line, loops clear of their
    neighbours). The resize walk (`resize.mjs`) checks the other windows.
- **No margin.** A question is never written in a side column, and the answer field never narrows to make room
  for one. Narrowing would reflow every line of the answer. A question goes above its words, like any note.
- **No tick.** No checkmark, and no idea of checking a question off when it's answered. Stop sending `tick` from
  the server (remove it from the move list and the prompt's toolbox); until then the client keeps drawing it as a
  plain note. A note that says a question got answered ("there it is. the kids asked") is just a note.

**Circle** (`circle`)
- One loop around the marked words, drawn as a pen would: an ellipse around the words' line box, 7px wider than
  the words on each side and 7px taller above and below, stroke 2.1px, round caps.
- Slightly irregular: the radius wobbles about 2.5% and grows about 3% along the stroke, so the end runs about
  22° past its start, outside it. The whole loop is turned -0.6deg. It may graze the letters on either side; it
  never cuts the circled words.
- Measure only the text line (the words' line box, not the opened `.lib-at` box, which includes the line above).
  Circles are short phrases; if one wraps, draw one loop per line.
- With a note, the note sits above as today. Without one, it's just the loop, and no line opens.
- Writing in: the stroke draws along its path in 0.4s (`stroke-dashoffset`), same easing as `lib-draw`.

**Question** (`question`)
- The question is written above its words exactly like a note (same hand, size, place and opened line).
- Under the words: a row of red dots, 3px across on a 6px pitch, where the underline sits (3px under the
  baseline). The dots are what make it a question rather than a note. Whole dots only: the row ends on the last
  whole dot that fits.
- Writing in: the dots appear left to right in 0.3s (`lib-draw`'s clip), then the question is written.
- Same on desktop and phone.

**Aside on a whole sentence** (a `note` whose anchor is a whole sentence)
- The note sits above the sentence's first words; nothing is drawn under the sentence.
- **Fix needed for this:** today a note opens its line by making the marked words an inline-block
  (`.lib-at[data-open] {display:inline-block; max-width:100%}`). When the words run past one line, the text
  breaks around the block (a line ends early before it). Open only the line above the **first** line of the
  marked words, and leave the words inline. Long question anchors need the same.

**Unchanged:** strike, underline and note as today; with no note, a mark is just its stroke. The highlighter (the
one fill, red at 20%, résumé-speak and long pastes with "in your own words?") stays as it is. An aside never uses
the fill.

**While dictating** (with the approved `DictateInline2` foot)
- Marks land only on settled words: typed words, and dictated words the browser has settled. Interim words
  (`--ink-2`) are never marked, and no line opens inside them. A mark whose anchor isn't in the settled text yet
  waits until it is.

**As built**
- The opened line: an empty inline `::before` at the start of the marked words, `line-height: 1lh` growing to
  `1lh + var(--lib-open)` on `vertical-align: bottom`, so only the line their first words sit on grows, upward. The
  words stay inline, and no line break moves when a line opens (checked in Chrome and WebKit at 1440 and 390).
- The circle's loop (2026-12-08, Josef: tight, flat, one line) is a flat oval, a superellipse of power 3, 5px clear of
  the words at the sides and 3px over and under their line box, so it stays in the line's own leading and never
  reaches the lines above and below; on a long phrase it is a little taller, so the corners of its letters stay inside
  it. It goes round one line only: a circle round more than four words, or round words that wrap, is drawn as a
  highlight (`drawnMove` in `shapes.ts`).
- **A note sits nearer its own line than the line above** (Josef, 2026-12-08), measured on the ink: the line opens
  34px (`--lib-open`), the note sinks 3px (2px on a phone) into the room over its words' capitals
  (`--lib-note-sink`), and it leans -0.8 to -2.2 degrees about its middle, so neither end comes near the line above
  (it leaned -1 to -4 about its left end, which lifted a long note's end up against that line). A circled line opens
  8px more and its note sits over the loop. Measured from the note's ink to its words' ink and to the ink of the line
  above, across strike, underline, circle, question, highlight and aside, with and without descenders, first line,
  consecutive lines, a wrapped anchor and three notes on one line: 2.5 to 10px below and 18 to 43px above, in Chrome
  and WebKit at 1440 and 390 (it was 0.5 to 13.5 below and 0.5 to 25.7 above, closer above than below in a third of
  the cases). Lines with no note keep their spacing.
- **Notes never overlap.** Over one line, in reading order, each goes where its words are, moved right past the note
  before it (14px clear) or left to stay on the page; one that still can't fit waits, unwritten, until there is room,
  its mark drawn meanwhile.
- **A question is underlined as any underline is** (Josef, 2026-12-08): the pen's own red underline, its question
  written above, in place of the row of dots, because "the dotted underline kind of reads like autocorrect instead of
  it actually underlying stuff". The dots above ("Under the words: a row of red dots") are gone.
- **The caret on an opened line is as tall as an ordinary line's.** Safari (and every browser on an iPhone) draws the
  caret as tall as the line box, which on an opened line takes in the note's room (64px). There the field hides it
  (`caret-color: transparent`) and draws its own at the field's line height where the words are (`.lib-caret`,
  AnswerText.tsx); Chrome's caret is already the words' height. The words stay inline: no line break moves.
- A marked phrase's element never leaves the page while the answer changes (AnswerText's `render` replaces only the
  words around the marks): an element taken out and put back loses the easing of its opening line, which then snapped
  open by up to 76px a word while dictating.
- While dictating, a mark on words still being heard isn't drawn and opens no line until they settle (AnswerPanel's
  `.lib-live` span, from the DictateInline2 build).
- Still to do on the server: stop sending `tick` (the move list and the prompt's toolbox). Until then it is drawn as
  a plain note.
- The drawn and resting hand are the same weight and place (Josef, 2026-12-08: the line "becomes all thicker at once"
  when it finished writing). macOS thickened the resting text past Caveat's outline, so the hand is rendered
  `-webkit-font-smoothing: antialiased`, at its outline like the drawn letters. Each drawn letter is an SVG over the
  letter itself, which holds its place unseen, so the line is laid out as the text is; as the pen leaves a letter the
  text takes over. The last frame of writing and the resting line differ in no pixel of the hand in Chrome and WebKit at 1440
  and 390 (was 2,600 to 5,300 changed pixels, 4 to 5% less ink, and the note up to 1.5px off).

### Build handoff: speaking writes into the answer (canvas page "Interview, redesigned", board `DictateInline2`, version 1 "The waveform in the foot"; approved by Josef 2026-12-08; built 2026-12-08, `AnswerPanel.tsx` and `Waveform.tsx` in `web/src/features/interview/`)

Replaces the listening state in `web/src/features/interview/AnswerPanel.tsx` (the `mode === "recording"` branches,
`.iv-rec`, `.iv-ring`, `.iv-live`). Today, Speak swaps the answer for a 150px microphone, and the words already typed
disappear until Stop. Now the answer field stays as it is, and what's said is written into it.

**The answer while listening**
- The field (`LibrarianField` / the textarea) stays mounted and visible, with everything typed before Speak.
- Heard words are added after the typed text, in the same paragraph, joined with one space. They start a new
  paragraph only if the typed text already ended in a line break. They always go on at the **end**, wherever the
  caret is (Josef, 2026-12-08, replacing "at the caret"): while dictating, the member can click back into earlier
  text and fix it, in a pause or mid-sentence, and what's heard next still lands at the end. An edit before the words
  being heard leaves them coming; an edit into them makes the words heard so far the member's, and the words heard
  after them go on at the end.
- Settled words are `--ink`, like typed text. Words still being heard (interim results) are `--ink-2` until the
  browser settles them.
- The caret sits after the last word, as when typing, until the member moves it. Nothing else goes inside the field:
  no microphone.
- Dictation stays on until Stop. The browser ending recognition by itself (Chrome after a few seconds'
  silence, Safari sooner) starts it again quietly, keeping every word; only a recognizer that ends as soon as it
  starts, seven times running, gets "The microphone stopped". Leaving the tab or window pauses listening, and coming
  back picks it up again.
- A note's opened line stays open while words stream in below it: the field keeps each marked phrase's element
  across the words being added, so its line never closes and eases open again.
- The draft keeps saving while listening, as today.

**The foot while listening** (Josef 2026-12-09: no Cancel; Speak toggles to Stop), left to right:
- **Speak becomes Stop:** the same button in the same place (`button-secondary`, never red), its microphone and
  "Speak" turned into a filled square and "Stop", at one width either way (both labels share one grid cell, the
  other hidden), so nothing beside it moves. Press it again to stop. Focus stays on it. A visually hidden
  `role="status"` says "Listening".
- **The waveform** (below), filling the space between Stop and Send, 12px from each.
- **Send answer** where it always is, disabled until Stop (the last words are still on their way).
- No Cancel, and no separate microphone square: dictated words are never thrown away by a button; the member edits
  them like any words ("I don't want a cancel button that loses all my dictated stuff").
- **Phone (≤719px):** the waveform takes its own full-width row at the top of the foot (34px tall, 10px above the
  buttons), easing open; Stop and Send sit under it, where Speak and Send were.

**The waveform: whole dots in columns** (Josef: a set number of dots in each column, never smooth peaks or cut
dots)
- Columns on a 6px pitch. Each dot is a full circle 3.2px across in `--ink` (the screentone dot), on a 6px vertical
  pitch.
- Each column is a **whole number of dots**, stacked symmetrically on the foot's centre line: 1, 3, 5, 7… up to
  the most that fit the height (7 at 48px, 5 in the phone row). Loudness maps to a dot count, rounded. Never draw
  a column by height, never clip or scale a dot, and never use a mask that slices through dots.
- Silence is one dot per column: a single dotted line.
- It moves right to left: every 60ms a new column enters at the right with the current loudness, and the rest
  shift one column left.
- The ends fade by **column opacity**: the outer 14% of columns on each side step down to 0, with every dot in a
  column at the same opacity. No dot is ever cut.
- Loudness comes from the microphone itself: a `getUserMedia` audio stream into a Web Audio `AnalyserNode` (RMS of
  the time-domain data), opened alongside the speech recognition and closed on Stop. If the stream
  can't be had, the waveform stays as the dotted line and dictation works as before.
- Reduced motion: no scrolling. The dotted line stays still, and the Stop button is the sign it's listening.

**After Stop**
- The words stay in the field as typed text, and the foot goes back to Speak, Saved and Send answer, as before
  anything was said.
- So "Record again" / "Again" and "Type instead" / "Type" go, along with the `transcript` mode's notes ("This is
  what I heard…"). The answer is always editable, and Speak again adds at the end.
- Every word heard stays; there is nothing that takes them out but the member's own editing.
- The microphone-stopped, no-words and error messages stay as they are (in `.lib-msgs`).

**Not changed**
- Without the Librarian card (`!librarian`), use the same field, foot and waveform rather than the old `.panel
  iv-rec`.

**As built**
- The Librarian reads only what it may (`looks.ts`): the typed text with the heard words that have stood for 3s
  (`hear`/`steady`). Its marks are moved past the words not yet steady, and the words still being heard are one
  `.lib-live` span in `--ink-2` that is never marked. The field can't be typed in while listening.
- The waveform is a canvas (`.iv-wave`, drawn in `color: var(--ink)`). Loudness: RMS in dB, -50 dB is one dot and
  -12 dB the most that fit.

### Build handoff: My book before your book, the Librarian in a box (canvas page "My book", board `MyBookNoBook`; approved by Josef 2026-12-08; built 2026-12-08, `NoBookYet` in `web/src/features/book/MyBookPage.tsx`)

Replaces the dashed `.empty` box in `NoBookYet` (`web/src/features/book/MyBookPage.tsx`) on every stage before there is
a book. It is the checkout gate's form (`OwnBookGate` in `features/checkouts/Start.tsx`, the `st-blocked` block), set
in a box like Settings' so the page doesn't look empty. Settings stay under it, as in the `Profile` handoff.

**The box**
- Same as Settings' card (`.pf-card` on the board): `--white` face, `--line-heavy` `--ink` border, `--r` radius, no
  shadow, the same width as the Settings card, 40px under the "My book" title.
- Inside, everything centred: padding 56px 40px 64px (phone 36px 20px 24px).
- No "On the shelf" switch next to the title until there is a book.

**Inside, top to bottom** (the checkout gate's sizes)
- The spectacles, `LibrarianRig` with `floor`, 190px wide (phone 130px).
- "The Librarian": `--font-display` 700 13px, .24em, uppercase, `--ink-2`, 4px under the spectacles.
- The line: `--font-serif` 600 34px/1.12 (phone 26px), -.02em, `--ink`, balanced, max 600px, **28px** under
  "The Librarian" (phone 22px). The old 16px was too tight.
- The sentence: `--font-sans` 17px/1.45, `--ink-2`, balanced, max 460px, 12px under the line; 28px under
  "The Librarian" when there is no line.
- One `button button-primary`, 28px under; full width on a phone.
- The words are the Librarian's, so the spectacles sit over them (they're its first-person lines).

**Stages**

| Stage | Spectacles | Line | Sentence | Button (to `/interview`) |
|---|---|---|---|---|
| Not started | `curious` | Your book isn't written yet. | About ten minutes with me. Nobody sees it until you put it on the shelf. | Start the interview |
| `interviewing` | `curious` | Your interview is in progress. | Everything you've said so far is saved. | Continue the interview |
| `titles` | `curious` | Your three titles are ready. | Pick one and I'll write your book. | See your titles |
| `writingTitles` | `write` | none (Josef, 2026-12-07) | Everything you've said is saved. | none |
| `writingBook` | `write` | I'm writing your book. | Everything you've said is saved. | none |

- The busy stages keep `aria-busy="true"` on the box. Their spectacles are `write`, per "Not here" in the loading
  handoff (the board's caption says "Reading"; `write` is right).
- Only one pair of spectacles on screen: if the page's own Librarian block (`mb-lib`) would show before a book, hide it.

### Build handoff: the phone recommendation, a round dot glow (canvas page "The shelf · phone hero", board `HeroNoRays`, third phone; approved by Josef 2026-12-08; built 2026-12-08)

Phone only (`@media (max-width: 719px)` in `features/discovery/ShelfPage.css`). **Desktop and tablet keep the streaks
and the banner's dot shadow exactly as they are.**
- **Gone on a phone:** the white streaks behind the book (`.feature-rays` and its `.burst`), and the banner's dot
  shadow (`.feature::before`).
- **New:** white dots in a soft circle behind the book, under the cover and above the black.
  - Dots: `radial-gradient(circle, #fff 1.7px, transparent 2.1px)` on a 7px grid (the floor's dots, in white).
  - Opacity .5.
  - The circle is centred on the cover, with a radius of 0.95 × the cover's height. It is masked with
    `radial-gradient(closest-side, #000 35%, transparent)`, so it is full strength near the book and gone at its rim.
  - It is clipped to the banner's own rounded edges, not to a box.
- **Words never sit on dots.** On the board the faintest outer dots just reach the end of the quote's first line and
  the title's right edge. Shrink the radius, or stop the fade a gap short of the words using the measured
  `--words-end` / `--words-below` the streaks use, so the dots are gone before any word. Keep the glow as big as
  that allows.

### Wishlist: the ribbon and the button (Josef, 2026-12-09, board ReadingList; built 2026-12-09)

Named **Wishlist** (Josef, later on 2026-12-09; built first as Bookmarks, and the code, the `bookmarks` collection and
the `/bookmark` routes keep that name). Only these pieces were approved; the board's other drawings are not a spec
(decisions.md, 2026-12-09).
- **The ribbon** (`BookRibbon`, `discovery/Bookmarks.css`): a wishlisted book's cover carries a white ribbon outlined
  in ink all round, notch included, standing out of its top edge at the right: 24 x 36 on a 198px cover, its top 17px
  above, its right edge 23px in, as fractions of the book's width so it scales with every cover. Drawn by the cover's
  own components (`BookObject`, the 3D `HeroBook`), inside the swinging board so it rises with it; only the member
  sees it; never interactive. The book's name adds ", on your wishlist".
- **The button** (`BookmarkButton`): in the open book, a square the height of Ask to check out (48px), right beside
  it, 2px ink border, white, the app radius; the ribbon icon outlined, filled ink once on the wishlist; aria-pressed,
  named Wishlist, a tip (Wishlist / On your wishlist) on hover and key focus; sunk paper on hover. The only place to
  add a book or take it off. Not on the member's own book, not for a visitor, never red.
- **The Wishlist shelf**: the library's last shelf, the existing shelf row, newest first, only while it holds a book.
  No tab, page or count.
- **A book that can't be checked out** (unclaimed, or a sample: `can_check_out` false; approved by Josef 2026-12-09):
  no red button and no greyed Ask to check out. The Wishlist stands alone with its word: the ribbon icon and
  "Wishlist" in the buttons' display caps, white, 2px ink border, the buttons' height (48px), the full width on a
  phone as Ask is (`.bookmark-worded`). It adds to and takes off the same list. A visitor sees no button there at all.
  Nothing is ever sent to anyone.
- `web/e2e/bookmarks.mjs`: the button, the ribbon and the shelf, desktop and phone, Chrome and WebKit.

### The recommended book in 3D on a wide screen (Josef, 2026-12-09; built 2026-12-09)

Desktop and tablet only (720px and wider). **The phone's flat book and its round dot glow are unchanged.**
- The book in the shelf's "The Librarian recommends" hero is the search pick's 3D book (`HeroBook` in
  `web/src/features/discovery/search/HeroBook.tsx`, the same component, not a copy): at its rest, yawed 24°, as wide
  as the flat book it replaces (176 × 1.08 = 190px; 144px in a short window), centred where it was, so the rays, the
  layout and the words stay exactly as they were. It arrives with the hero's own fade and doesn't turn as it comes.
- Clicking it (or Ask to check out) opens the book as search does: the book turns square to the screen
  (`settleFlat`), and the book screen's flight starts from its flat cover; once the book is closed it turns back to its
  rest. It stays in its place under the open book, as in search. Its whole face is one button, named for the book.
- `web/e2e/book-open.mjs`, "recommended book": the 3D book at 1440, the flat one at 390, and the book screen's cover
  lands on it within 1px in Chrome and WebKit.

### The 3D book and search's motion, polished (Josef, 2026-12-09; built 2026-12-09)

- **The 3D book turns to face you on hover** (the shelf's recommended book, search's book up top; the shelf's on key
  focus too): square to the screen in 380ms `cubic-bezier(0.45, 0.05, 0.25, 1)`, back to its rest yaw in 300ms
  `cubic-bezier(0.45, 0, 0.55, 1)`, the other books' hover timings (`search/HeroBook.css`). A click opens it straight
  from the front; with no hover (touch, keys) the click turns it first, over the part of the turn left, on the same
  ease. Closed again, it eases back to its rest, or stays facing under the pointer. Search's book opens on a click too.
- **The open starts from the cropped cover.** A 3D front shows its art cropped where the painting runs round the
  spine; the book screen's flying cover starts with exactly that crop and eases out to the whole cover as it flies
  (`discovery/coverCrop.ts`, desktop and phone). `book-open.mjs` checks the art within 1px in the first frame.
- **A swap in search** (a row book chosen, or a step): the row book slides up out of the row and dissolves, the book
  that was up slides down and dissolves, each 240ms `cubic-bezier(0.3, 0, 0.2, 1)`, while the new book turns in as
  before (`Stage.tsx`, `SWAP_OUT_MS`).
- **The spectacles' trips between marks** (into the mark by a book's words, up to the field's end and back): one
  eased glide, size and place in one transform, 640ms plus up to 180 by distance, `cubic-bezier(0.45, 0.05, 0.25, 1)`.
  Into a book's mark the path is a smooth curve that comes in level from the left, never a corner (`Specs.tsx`).

### Build handoff: shelf books an eighth bigger (canvas page "The shelf · scale", board `ShelfScale`, row A; approved by Josef 2026-12-08; built 2026-12-08)

Every book on a shelf row grows by 1.125: art, lettering, spine, crease and padding together, since they all scale
by `--bs` (`ui/styles.css`, the lettered book).
- **Desktop:** `--bs: 1.125` on shelf books, so 198 × 289 (was 176 × 257).
- **Phone (≤719px):** `--bs: 0.7926` (0.7045 × 1.125), so 139 × 204 (was 124 × 181).
- **Where:** every row of books that opens the book screen: the main shelf (`.shelf-row .shelf-books > .book`), the
  search shelf, "past meets" and any other shelf row. Gaps between books stay as they are.
- **Unchanged:** the hero's featured cover, the front-desk blocks' small covers, the reader's book, the studio and the
  reveal.
- The bay (ShelfShadow) and its dot tone already follow the books' measured size; check they still line up.
- The hover handoff (board `BookHover`, row C) gives its lengths for a 150px book. Scale them with the book (the
  hinge sits at 11/150 of the width, the spine copy at 12.5/150). Built: `.book-rise` takes them from `--bs`.

### Build handoff: the pick band with no book, the Librarian reading (canvas page "Open library", board `PickEmpty`, A "The Librarian, reading"; approved by Josef 2026-12-13)

When the shelf's pick band has no book to show (`pickPromotion` with no failure and not busy, today's "The next story is coming" in `web/src/features/discovery/ShelfPage.tsx`), it must never read as an empty black box (Josef: "It should never look like that"). It shows only to members whose book is finished, so they already know the Librarian. The rule of 12-07 stands: the Librarian recommends only books that can be checked out, so no book takes the empty slot (option C, an unjoined author's book, was not approved).

1. **Words.** The title stays **"The next story is coming"** (`.page-title`, as now). The line under it becomes the Librarian's own, in the first person, in `.voice feature-reason`: **"I’m reading the newest books on the shelf. My next pick will be waiting here."** No `feature-mark` chip, no author line, and no button: nothing to act on, so no red. The shelves below are the way on.
2. **Desktop (above the phone breakpoint).** The band keeps the normal pick band's height (it holds its place) and centres its words vertically (`display:flex; flex-direction:column; justify-content:center`). Where the book would be, the Librarian's spectacles: the existing `LibrarianMark` (`web/src/features/discovery/LibrarianMark.tsx`) at **300px** wide, **96px** from the band's right edge, centred vertically, `--mk-face: var(--white)`, `--mk-ink: var(--ink)`, with their own dot tone as in the mark. Behind them, the normal band's rays (the `.burst` repeating-conic gradient, same strokes and colours), centred on the spectacles' centre (`calc(100% - 96px - 150px) 50%`). The ray layer starts 32px after the words' right edge (`--words-end` + 32px, as `.feature-rays`), fades in over 48px from its left edge, and is masked by a ring around the spectacles: clear to **150px**, full from 230px to 300px, gone by **420px**.
3. **Phone.** The band hugs its words (no minimum height; 24px padding below the line). The title wraps in a column of at most **190px**. The spectacles sit top right, **92px** wide, **24px** from the right and **30px** from the top. Small rays sit round them, centred at `calc(100% - 70px) 52px`, masked clear to 50px, full from 58px to 64px, gone by 76px. The line runs the full width under both, **18px** below the title.
4. **Motion.** The spectacles play the rig's `read` expression (`web/src/ui/rig/`, as search plays it) on a slow loop. Under reduced motion they are still. The band arrives as the normal band does, with no flash of an empty state first (the quiet-paper wait stays as it is).
5. **Unchanged.** The busy ("The library is busy") and failed ("The Librarian is still looking") states keep their words and their Try again button.

### Build handoff: the contents page, the whole scene under a dot screen, no summaries (canvas page "The book", board `ContentsScene`, "B without summaries"; approved by Josef 2026-12-10; built 2026-12-10 in `e947ef4d`, Scene's `whole` prop in `BookReader`, `PhoneReader` and `OwnBook`)

**What.** The contents page's scene no longer fades in over a short band under the list. The whole painting fills the
right page behind the words, and the contents sit on a screen of paper-coloured dots. Chapter summaries
(`contents_line`) are dropped from Trove entirely.

**The scene.**
- The page art (`pages/<key>.webp`) fills the whole contents page behind everything: `inset: 0`,
  `object-fit: cover`, `object-position: center bottom`, no mask. It replaces `.bp-scene`'s "room left under the words,
  none under 90px" logic and its short `linear-gradient` mask on this page.
- The dot screen: a layer between the art and the words, from the page top to 90px under the last contents line. Its
  fill is `radial-gradient(circle, var(--paper) 1.95px, transparent 2.25px) 0 0 / 4px 4px`, about 75% paper. Its
  last 150px fade out by `mask-image`, not by a gradient fill. Dot tone only, never blur.
- No paper boxes behind the words. Titles and numbers have no background. The dot leader starts 8px after the title's
  last word (measure the last line box of the title, `getClientRects()`) and runs to the number column as today. This
  replaces the leader-under-a-paper-title trick (`.bp-tl strong { background: var(--paper) }`).
- Phone: the same screen behind the contents, ending 90px under the last line, with the art pinned at the foot as today.

**Spacing, with no summaries.**
- Each contents row: `padding: 9px 0 10px` on the row's button (today 8 and 9 with a summary).
- 18px between the book's title and the first row (`.bp-toc` margin-top; today 14).
- Title type, numbers and leaders are unchanged.

**Summaries, removed everywhere (Josef: "dropped completely").**
1. The contents page: no line under any title.
2. The contents beside a chapter (the left page mid-book): today the current chapter shows its summary. Drop it. The
   current chapter keeps its ink and its filled dot in the margin, and the others stay grey. Row spacing there matches
   the contents page: 9px above, 10px below.
3. The AI stops writing them: remove `contents_line` from the book-writing prompt(s) in `api/trove/ai/prompts/` and from
   the model the AI fills, and update the evals that check it.
4. My book (editing), and My book right after the book is created: no summary field, no summary shown, nothing that
   asks the member to write one.
5. Everywhere else they were shown (search results, the phone book, the reveal after the interview, emails): drop them.
   Search for `contents_line` across `api/` and `web/` and remove each use. Existing stored values may stay in the
   database unused; removing the field from the API models is the builder's call. Regenerate the typed client after.

**Mock code:** `docs/design/shelf/handoff-contents/` (`contents-mock.css` and `contents-mock.js` are what drew the board
on the running app; the approved option is the `fd-bn` class with the `fd-b` rules). Questions go to UI Design.

### Build handoff: a label under the author's name, only where the name blends (canvas page "The book", board `CoverNames`, "The label, hugging the name"; approved by Josef 2026-12-10; built 2026-12-10 in `842dfa51`, `web/src/ui/art/nameLabel.ts`; revised 2026-12-13, rule and balance, on `josef/cover-names-tune` `2700ced8` and round 2 `c6008f34`; approved by Josef 2026-12-13)

**What.** On a few watercolour covers the author's name lands on busy paint and blends in (thread, umbrellas,
sunflowers on the 12-cover test). On those covers only, the name sits on a flat label in the cover's own ground
colour. Every other cover keeps the name on the paint, exactly as today (`--art-knockout: transparent`). Josef: "make
sure we implement good logic on when to show it and when not, so it doesn't appear unnecessarily."

**The label.**
- Fill: the art's ground colour, `nameGround`, a new field per art in `ui/art/watercolor/manifest.json` (below). Flat,
  square like the book, no radius, no border, no shadow, no fade.
- Padding: the name's own `3px 4px 2.5px` (× `--bs`) and `-4px` left margin, so the letters don't move when the label
  turns on. **The name (2026-12-13, CoverNamesTune):** a byline, not a second title. 12px (was 13), weight 700,
  tracking .13em (was .16), 12px under the title (was 8). The readers' cover type (`.br-cover-type > span`) matches.
- Width: hugs the name's **widest line**, never the column. A two-line name ("Elizabeth / Clayborne") ends at
  "Clayborne" + its padding, not at the cover's right edge. CSS alone can't shrink a wrapped box, so set the name's
  `width` to its widest line once fonts are ready: a `Range` over the name's text, `max(getClientRects().width)` +
  both paddings, `box-sizing: border-box`. Re-measure if the name or the book's scale changes.
- Type and colour unchanged: the art's `coverInk`.

**When it shows (the important part).** A label is earned by measurement, never by a per-cover list or a guess.
1. **What's measured:** the art itself (the cover file), not the rendered page, under the rectangle the name's text
   occupies (its line boxes, not the column). Map the rectangle into the image with the same `object-fit: cover`
   crop the cover uses.
2. **The test (revised 2026-12-13, board `CoverNamesTune`; the lost-edge rule and the balance approved by Josef; round 2, the crossed-letter test, approved as is 2026-12-13).** Per letter: the paint in a 1.5px ring around it, which is the letter's own mask dilated by 3 device px at 2x, less every letter's strokes. The letter's edge is lost where that paint is within **1.5:1** of `coverInk`. The name gets a label when its **two worst letters** lose more than **22%** of their edge on average. A soft, even ground keeps every edge, even at about 2.2:1 (cream on a dusk city), while a tree, palm, mountain, skyline or whale under a letter does not. No per-art lists. It replaces the 2026-12-10 rule (more than 2% of the paint under 2.5:1, or an L* spread over 12), which also labelled gentle tonal skies (Josef: "a few unnecessary name background blocks"). **Round 2: a letter crossed by a shape.** A name also gets a label when one letter's ring varies in lightness (L\* standard deviation of **10** or more) and more than **17%** of that ring is within **2:1** of `coverInk`. That is a coloured shape running through the letter at mid contrast, such as threads, petals or surf (Josef wanted sea cliffs, thread and blossom kept). Counts on the 139 named test covers: 31 labels today, 12 after round 1, 18 after round 2 (local shelf 7 to 1). Round 2 adds only blossom (O'Reilly), thread ×2, sea cliffs (Kowalczyk), autumn hills (Ibáñez) and koi (Desai). Blossom (Desai) and sea cliffs (Al-Sayed) stay without a label: only their last letter touches the shape, and the shape is far from the ink (over 4:1).
   **Glyph mask in the browser:** for each character of the name, take its rectangle with a `Range` over that one
   character, and `fillText` the character into an offscreen canvas at that position, in the name's computed font
   (so letter spacing needs no canvas support). Dilate by 1.5px (3 device px at 2x), then read the art's pixels under
   the mask.
   **Sample the bitmap, not the display size:** a shelf cover's picture comes from a srcset, so `naturalWidth`/
   `naturalHeight` are the density-corrected display size (198 × 288), not the bitmap's (472 × 688). Map with the
   bitmap's own size (`createImageBitmap(image)`, or a fresh `Image` of `currentSrc` with no srcset), or the sample
   comes from the wrong part of the painting. On the test set this catches exactly the three blended
   names and none of the nine others (the next highest was 0.4%; values in the mock below).
3. **Same answer at every size.** Measure in the 176 × 257 shelf-book frame (the art and type scale together by
   `--bs`), and use that answer for the shelf book, the large book, the reader's flight and the phone, so a name never
   gains a label at one size and loses it at another.
4. **No flash.** Decide before the cover is shown: the cover is already hidden while its picture loads
   (`img[data-pending]`); run the check on load, set `data-name-label` on `.book-cover`, then reveal. Cache the answer
   per book (art id + title + name) in memory so re-renders don't re-measure.
5. **Animated covers** (video): measure the art's still (`cover` webp, or the poster), the same picture the video starts
   from.
6. **If measuring fails** (canvas unavailable, image error): no label. Never fall back to showing it.
7. Titles and names change the rectangle, so the answer is per book, not per art. Don't precompute a per-art yes/no.

**`nameGround` per art (build time, once).** The colour under the title where the ink already reads best: in the
title area of the 176 × 257 frame, sort the pixels by contrast with `coverInk`, take the best eighth, and use their
per-channel median. Store as a hex in the manifest. On the test set this gives contrast with the ink of 4.7 (umbrellas)
to 10+ (thread, sunflowers). If an art's `nameGround` comes out under 4.5:1 with its ink, move it in OKLCH
lightness only (hue and chroma kept), away from the ink, in small steps until it reaches 4.5:1; it stays the
painting's own colour, only deeper or paler (2026-12-10, from umbrellas: computed #7a8da1 at 3.0:1 becomes
#5c6e81 at 4.6:1). Never change an art's `coverInk` for this.

**Umbrellas gets a label on every book, and that is right.** Its cream ink sits at about 2.7:1 on its whole upper
paint, so the measurement turns the label on wherever the name lands. That is the rule working, not the label
appearing unnecessarily; don't add a per-art exception.

**Mock code:** `docs/design/shelf/handoff-cover-names/` (`covers_mock.py` writes the 12-cover page with the label and
the width fit; `measure_mock.py` computes the 2%/3:1 test and `nameGround` from a render). Questions go to UI Design.

### Build handoff: the Librarian's new marks (canvas page "Interview, redesigned", board `LibMarks`; approved by Josef 2026-12-08; built 2026-12-08 in `b010167a`, `web/src/features/interview/librarian/`; a question is an underline (Josef, 12-08))

The server already sends the moves `circle` and `question` (and `tick`); today the client draws circle as an
underline and question as a plain note (`DRAWN_AS` in `web/src/features/interview/apiInterviewClient.ts`). Draw
them as their own marks, in `Ink.tsx` / `Librarian.css`, in `--red` like every other mark.

**Dropped by Josef: no margin, no tick.**
- **No margin.** A question is never written in a side column, and the answer field never narrows to make room
  for one. Narrowing would reflow every line of the answer. A question goes above its words, like any note.
- **No tick.** No checkmark, and no idea of checking a question off when it's answered. Stop sending `tick` from
  the server (remove it from the move list and the prompt's toolbox); until then the client keeps drawing it as a
  plain note. A note that says a question got answered ("there it is. the kids asked") is just a note.

**Circle** (`circle`)
- One loop around the marked words, drawn as a pen would: an ellipse around the words' line box, 7px wider than
  the words on each side and 7px taller above and below, stroke 2.1px, round caps.
- Slightly irregular: the radius wobbles about 2.5% and grows about 3% along the stroke, so the end runs about
  22° past its start, outside it. The whole loop is turned -0.6deg. It may graze the letters on either side; it
  never cuts the circled words.
- Measure only the text line (the words' line box, not the opened `.lib-at` box, which includes the line above).
  Circles are short phrases; if one wraps, draw one loop per line.
- With a note, the note sits above as today. Without one, it's just the loop, and no line opens.
- Writing in: the stroke draws along its path in 0.4s (`stroke-dashoffset`), same easing as `lib-draw`.

**Question** (`question`)
- The question is written above its words exactly like a note (same hand, size, place and opened line).
- Under the words: a row of red dots, 3px across on a 6px pitch, where the underline sits (3px under the
  baseline). The dots are what make it a question rather than a note. Whole dots only: the row ends on the last
  whole dot that fits.
- Writing in: the dots appear left to right in 0.3s (`lib-draw`'s clip), then the question is written.
- Same on desktop and phone.

**Aside on a whole sentence** (a `note` whose anchor is a whole sentence)
- The note sits above the sentence's first words; nothing is drawn under the sentence.
- **Fix needed for this:** today a note opens its line by making the marked words an inline-block
  (`.lib-at[data-open] {display:inline-block; max-width:100%}`). When the words run past one line, the text
  breaks around the block (a line ends early before it). Open only the line above the **first** line of the
  marked words, and leave the words inline. Long question anchors need the same.

**Unchanged:** strike, underline and note as today; with no note, a mark is just its stroke. The highlighter (the
one fill, red at 20%, résumé-speak and long pastes with "in your own words?") stays as it is. An aside never uses
the fill.

**While dictating** (with the approved `DictateInline2` foot)
- Marks land only on settled words: typed words, and dictated words the browser has settled. Interim words
  (`--ink-2`) are never marked, and no line opens inside them. A mark whose anchor isn't in the settled text yet
  waits until it is.

### Build handoff: speaking writes into the answer (canvas page "Interview, redesigned", board `DictateInline2`, version 1 "The waveform in the foot"; approved by Josef 2026-12-08; built 2026-12-09 in `afdb83cf`, `web/src/features/interview/AnswerPanel.tsx`, `useSpeech.ts`; no Cancel, Speak turns into Stop)

Replaces the listening state in `web/src/features/interview/AnswerPanel.tsx` (the `mode === "recording"` branches,
`.iv-rec`, `.iv-ring`, `.iv-live`). Today, Speak swaps the answer for a 150px microphone, and the words already typed
disappear until Stop. Now the answer field stays as it is, and what's said is written into it.

**The answer while listening**
- The field (`LibrarianField` / the textarea) stays mounted and visible, with everything typed before Speak.
- Heard words are added after the typed text, in the same paragraph, joined with one space. They start a new
  paragraph only if the typed text already ended in a line break. They're added where the caret is when that's
  not the end.
- Settled words are `--ink`, like typed text. Words still being heard (interim results) are `--ink-2` until the
  browser settles them.
- The caret sits after the last word, as when typing. Nothing else goes inside the field: no microphone, no marks.
- The draft keeps saving while listening, as today.

**The foot while listening**, left to right:
- **The microphone:** a 48px square with `--r` corners, `--ink` fill and the white microphone icon (20px), where Speak
  was. Never red. It isn't a button. `role="img"`, `aria-label="Listening"`, plus today's visually hidden
  `role="status"` "Listening".
- **The waveform** (below), filling the space between the microphone and Cancel, 12px from each.
- Cancel (`button-quiet`), then Stop (`button-primary`, red) on the right.
- **Phone (≤719px):** the waveform takes its own full-width row at the top of the foot (34px tall, 10px above the
  buttons). The microphone, Cancel and Stop sit in one row under it.

**The waveform: whole dots in columns** (Josef: a set number of dots in each column, never smooth peaks or cut
dots)
- Columns on a 6px pitch. Each dot is a full circle 3.2px across in `--ink` (the screentone dot), on a 6px vertical
  pitch.
- Each column is a **whole number of dots**, stacked symmetrically on the foot's centre line: 1, 3, 5, 7… up to
  the most that fit the height (7 at 48px, 5 in the phone row). Loudness maps to a dot count, rounded. Never draw
  a column by height, never clip or scale a dot, and never use a mask that slices through dots.
- Silence is one dot per column: a single dotted line.
- It moves right to left: every 60ms a new column enters at the right with the current loudness, and the rest
  shift one column left.
- The ends fade by **column opacity**: the outer 14% of columns on each side step down to 0, with every dot in a
  column at the same opacity. No dot is ever cut.
- Loudness comes from the microphone itself: a `getUserMedia` audio stream into a Web Audio `AnalyserNode` (RMS of
  the time-domain data), opened alongside the speech recognition and closed on Stop or Cancel. If the stream
  can't be had, the waveform stays as the dotted line and dictation works as before.
- Reduced motion: no scrolling. The dotted line stays still, and the square microphone is the sign it's listening.

**After Stop**
- The words stay in the field as typed text, and the foot goes back to Speak, Saved and Send answer, as before
  anything was said.
- So "Record again" / "Again" and "Type instead" / "Type" go, along with the `transcript` mode's notes ("This is
  what I heard…"). The answer is always editable, and Speak again adds at the caret.
- Cancel takes out only what this recording added, and the field goes back to what it held before Speak.
- The microphone-stopped, no-words and error messages stay as they are (in `.lib-msgs`).

**Not changed**
- Without the Librarian card (`!librarian`), use the same field, foot and waveform rather than the old `.panel
  iv-rec`.

### Build handoff: My book before your book, the Librarian in a box (canvas page "My book", board `MyBookNoBook`; approved by Josef 2026-12-08; built 2026-12-08 in `7eab86f3`, `web/src/features/book/MyBookPage.tsx`)

Replaces the dashed `.empty` box in `NoBookYet` (`web/src/features/book/MyBookPage.tsx`) on every stage before there is
a book. It is the checkout gate's form (`OwnBookGate` in `features/checkouts/Start.tsx`, the `st-blocked` block), set
in a box like Settings' so the page doesn't look empty. Settings stay under it, as in the `Profile` handoff.

**The box**
- Same as Settings' card (`.pf-card` on the board): `--white` face, `--line-heavy` `--ink` border, `--r` radius, no
  shadow, the same width as the Settings card, 40px under the "My book" title.
- Inside, everything centred: padding 56px 40px 64px (phone 36px 20px 24px).
- No "On the shelf" switch next to the title until there is a book.

**Inside, top to bottom** (the checkout gate's sizes)
- The spectacles, `LibrarianRig` with `floor`, 190px wide (phone 130px).
- "The Librarian": `--font-display` 700 13px, .24em, uppercase, `--ink-2`, 4px under the spectacles.
- The line: `--font-serif` 600 34px/1.12 (phone 26px), -.02em, `--ink`, balanced, max 600px, **28px** under
  "The Librarian" (phone 22px). The old 16px was too tight.
- The sentence: `--font-sans` 17px/1.45, `--ink-2`, balanced, max 460px, 12px under the line; 28px under
  "The Librarian" when there is no line.
- One `button button-primary`, 28px under; full width on a phone.
- The words are the Librarian's, so the spectacles sit over them (they're its first-person lines).

**Stages**

| Stage | Spectacles | Line | Sentence | Button (to `/interview`) |
|---|---|---|---|---|
| Not started | `curious` | Your book isn't written yet. | About ten minutes with me. Nobody sees it until you put it on the shelf. | Start the interview |
| `interviewing` | `curious` | Your interview is in progress. | Everything you've said so far is saved. | Continue the interview |
| `titles` | `curious` | Your three titles are ready. | Pick one and I'll write your book. | See your titles |
| `writingTitles` | `write` | none (Josef, 2026-12-07) | Everything you've said is saved. | none |
| `writingBook` | `write` | I'm writing your book. | Everything you've said is saved. | none |

- The busy stages keep `aria-busy="true"` on the box. Their spectacles are `write`, per "Not here" in the loading
  handoff (the board's caption says "Reading"; `write` is right).
- Only one pair of spectacles on screen: if the page's own Librarian block (`mb-lib`) would show before a book, hide it.

### Build handoff: the phone recommendation, a round dot glow (canvas page "The shelf · phone hero", board `HeroNoRays`, third phone; approved by Josef 2026-12-08; built 2026-12-08 in `1ad2de3e`, `web/src/features/discovery/ShelfPage.css`)

Phone only (`@media (max-width: 719px)` in `features/discovery/ShelfPage.css`). **Desktop and tablet keep the streaks
and the banner's dot shadow exactly as they are.**
- **Gone on a phone:** the white streaks behind the book (`.feature-rays` and its `.burst`), and the banner's dot
  shadow (`.feature::before`).
- **New:** white dots in a soft circle behind the book, under the cover and above the black.
  - Dots: `radial-gradient(circle, #fff 1.7px, transparent 2.1px)` on a 7px grid (the floor's dots, in white).
  - Opacity .5.
  - The circle is centred on the cover, with a radius of 0.95 × the cover's height. It is masked with
    `radial-gradient(closest-side, #000 35%, transparent)`, so it is full strength near the book and gone at its rim.
  - It is clipped to the banner's own rounded edges, not to a box.
- **Words never sit on dots.** On the board the faintest outer dots just reach the end of the quote's first line and
  the title's right edge. Shrink the radius, or stop the fade a gap short of the words using the measured
  `--words-end` / `--words-below` the streaks use, so the dots are gone before any word. Keep the glow as big as
  that allows.

### Build handoff: shelf books an eighth bigger (canvas page "The shelf · scale", board `ShelfScale`, row A; approved by Josef 2026-12-08; built 2026-12-08 in `97565ae3`, `web/src/features/discovery/BookObject.tsx`)

Every book on a shelf row grows by 1.125: art, lettering, spine, crease and padding together, since they all scale
by `--bs` (`ui/styles.css`, the lettered book).
- **Desktop:** `--bs: 1.125` on shelf books, so 198 × 289 (was 176 × 257).
- **Phone (≤719px):** `--bs: 0.7926` (0.7045 × 1.125), so 139 × 204 (was 124 × 181).
- **Where:** every row of books that opens the book screen: the main shelf (`.shelf-row .shelf-books > .book`), the
  search shelf, "past meets" and any other shelf row. Gaps between books stay as they are.
- **Unchanged:** the hero's featured cover, the front-desk blocks' small covers, the reader's book, the studio and the
  reveal.
- The bay (ShelfShadow) and its dot tone already follow the books' measured size; check they still line up.
- The hover handoff below gives its lengths for a 150px book. Scale them with the book (the hinge sits at 11/150 of
  the width, the spine copy at 12.5/150).

### Build handoff: a book rises and opens on hover (canvas page "The shelf · hover", board `BookHover`, row C "Rises and opens"; approved by Josef 2026-12-08; built 2026-12-08 in `07da6bfe`, `web/src/features/discovery/BookObject.tsx`)

Replaces today's 4px hop (`ui/styles.css`, `.book:is(:hover, .is-hover)`) on every shelf book a member can open:
the main shelf, the search shelf, "past meets" and any other row of books that opens the book screen. Not on covers
that are choices rather than books (the design studio's options, the reveal's title picks): they keep their own hover.
Values are for the 150px desktop shelf book; scale lengths with the book's width.

**The rise.** The whole book lifts 6px: spine, pages and cover together, on one timing, so the spine never runs ahead
of the cover. Use the `translate` property for the rise on all three and keep `transform` for the cover's swing, so
the two never share a transition.
- In: 60ms wait (a pointer passing over the shelf doesn't ripple every book), then 280ms
  `cubic-bezier(.45,.05,.25,1)`.
- Out: 210ms `cubic-bezier(.45,0,.55,1)`.

**The opening.** The board in front of the hinge swings to `rotateY(-27deg)`; the spine stays square to the shelf.
- Hinge 11px in from the left edge: `transform-origin: 11px 50%`, `perspective: 1400px`, `perspective-origin: 11px 50%`
  on the book.
- The spine is a still copy of the cover clipped to the first 12.5px. It overlaps the swinging board by 1.5px (the
  board is clipped from 11px), so no paper shows through at the hinge while it turns.
- In: 60ms wait, then 380ms `cubic-bezier(.45,.05,.3,1.06)`. Out: 250ms `cubic-bezier(.45,0,.55,1)`.
- **Inside:** the first page in warm paper (`color-mix(in srgb, var(--paper) 88%, #d8c79c)`), a 7px fore-edge and a
  3px foot of fine ink lines, text lines from 74% across, and the cover's shade on the page in 4px dots, fading in
  to .42 over 300ms after 80ms.

**The shadow.** The dot shadow beside the book stays on the shelf's grid: its dots never move. As the book rises
they shrink in place from 1.5px to 1.1px while the shadow widens from 44px to 58px, so it pales and spreads.
Animate the dot radius through a registered custom property (`@property --r { syntax: "<length>" }`) and the width,
on the rise's timings. Never `transform` the shadow.

**Opening the book from the hover.** A click starts the book screen's opening (`BookReader.css`, "the book opens")
from exactly where the hover is at that moment, lifted and part-open, even mid-transition, never from a flat book.
Read the book's live rise and cover angle when it is clicked and start the opening's first keyframe from them.
Closing ends in the same hovered state when the pointer is still on the book, and settles flat when it isn't, so
nothing snaps.

**Keys, touch, reduced motion.** Keyboard focus shows exactly the hovered state, plus the focus ring. Phones and
tablets have no hover: a tap opens the book as now. Reduced motion: no rise, no swing; only the shadow's dots change,
over 150ms.

### Build handoff: the Terms of Use and Privacy Policy pages (canvas page "Terms and Privacy", board `LegalPage`; approved by Josef 2026-12-08; built 2026-12-08 in `8f3717e6`, `web/src/features/legal/`)

Pairs with the links handoff below (`LegalLinks`). The page uses the sign-in pages' language: the title on paper, a
band of dots in a colour rising to an ink rule, then one serif column. Lake marks the Terms and green marks Privacy,
so you always know which one you're in. The words are the legal session's. The board's text is a placeholder.

**The top**
- **Title:** serif 600 72/1, -.02em (44 on a phone), on paper, at the column's left edge. On desktop it sits 72 under
  the header; on a phone, 28.
- **Date:** "Updated December 2026", the month and year only, never the day. Display caps 13, .16em, `--ink-2`,
  16 under the title (11px and 12 under on a phone).
- **The band:** 110 tall (80 on a phone), 16 under the date (12 on a phone), across the full window.
  - The dots are the floor's: `radial-gradient(circle, var(--halo) 1.7px, transparent 2.1px)` on a 7px grid, in the
    page's colour.
  - They fade in over the band's whole height with a long, soft start, using the mask
    `linear-gradient(180deg, transparent, rgba(0,0,0,.18) 45%, #000)`.
  - A 3px ink rule closes the band, across the full window.
  - No words sit on the band.
- **Colours:** Terms is lake `#779cc3`, Privacy is green `#94a05a`. Add them as tokens (for example
  `--legal-terms`, `--legal-privacy`) unless a cover-palette token already matches.

**The column**
- One column, 680 wide, centred. On a phone it fills the width, inset 20.
- **The switch** comes first, 28 under the rule (22 on a phone): "Terms of Use" and "Privacy Policy" in display
  caps 15, .14em, 28 apart (13 and 20 apart on a phone).
  - The current page is in ink with a 3px rule under it. The other is `--ink-2` and links to it.
- **Section heads:** serif 600 28/1.2 (22 on a phone), 56 above each (36 on a phone), not uppercased.
- **Body:** serif 19/1.6 (17 on a phone), paragraphs 16 apart. 80 of space at the foot (60 on a phone).

**Gone from the old page:** no contents rail, no numbers, no margin notes, no rules between sections and no footer.
Signed in or out, only the header changes: a visitor sees the visitor header with Join, and a member sees their own.

### Build handoff: loading, the Librarian fetches (canvas page "While Trove fetches", board `LoadingStates`; approved by Josef 2026-12-08; built 2026-12-08 in `2077dced`)

Replaces the slow-load placeholder in `web/src/ui/Loading.tsx` (`LoadingScreen`: the T mark over the word
"Loading", in the **Loading** addition below). Everything else in `Loading.tsx` stays as it is. Pages still appear
whole, a load under 200ms still shows nothing, and the give-up at 10s is unchanged. Only what the slow wait shows is
new: the Librarian's spectacles playing a new expression, Fetch, with no words.

**Fetch, the expression** (add to `web/src/ui/rig/expressions.ts` as `fetch`; same spring rig as the others)
- The spectacles look left, blink, look right, then come back with a small hop. One loop is 3.2s, and it repeats.
- `T: 3.2`. Keys are `[time s, target]`. All are step keys except where noted.
  - `Lx`: `[0,0] [.24,-9] [1.02,-9] [1.26,9] [2.04,9] [2.28,0]`
  - `Rx`: `[0,0] [.27,-9] [1.05,-9] [1.29,9] [2.07,9] [2.31,0]`
  - `x`: `[0,0] [.32,-5] [1.02,-5] [1.36,5] [2.04,5] [2.36,0]`
  - `rot`: `[0,0] [.32,-5] [1.02,-5] [1.36,5] [2.04,5] [2.36,0]`
  - `y`: `[0,0] [2.36,0] [2.44,1.6] [2.56,-5] [2.86,0]`
  - `sq`: `[0,0] [2.44,.08] [2.56,-.04] [2.74,0]`
  - `Lo`: `[0,1] [.66,1] [.74,0] [.84,1] [2.56,1.12] [2.9,1]`
  - `Ro`: `[0,1] [.69,1] [.77,0] [.87,1] [2.56,1.12] [2.9,1]`
  - `Lb`: `[0,0] [.74,2] [.84,0]`
  - `Rb`: `[0,0] [.77,2] [.87,0]`
- **Shadow** under the spectacles, at 56px and up: the paper's dots, `radial-gradient(circle, var(--ink) 1.1px,
  transparent 1.5px)` on a 5px grid. It is masked to a soft ellipse, `radial-gradient(closest-side, #000 40%,
  transparent)`.
  - Size: 0.9 of the spectacles' width wide, 0.13 of it high (at least 8px), and 0.12 of it below them.
  - It narrows with the hop, in time with the loop: scaleX .82 and opacity .7 at 80% of the loop, back to 1 by 90%.

**Where it shows: two waits only**
1. **The first screen** (the top bar isn't up yet).
   - Size: 160 wide on desktop, 120 on a phone.
   - Placement: centred across the screen, at 44% of its height.
2. **A page under the header** (later pages; the top bar stays up).
   - Size: 96 wide on desktop, 80 on a phone.
   - Placement: centred in the space under the header.
   - Your checkouts (`IndexLoading`) and a checkout's room (`CheckoutLoading`) wait this way too. Their grey `sk`
     blocks go, and they render `<PageLoading />`.

**Timing**
- 200ms in: the spectacles fade in over 150ms, already looking left.
- Once shown, they stay at least 600ms, so they never flash. Then they fade out over 120ms, and the page fades in
  whole over 200ms.
- Still waiting at 6s: the spectacles play one Curious, then go back to Fetch.
- At 10s the page shows anyway, as now. A failure is the error page.

**Not here**
- Buttons stay as they are, disabled while busy, with no spectacles.
- "Load more books" stays as it is, and so do pictures.
- The Librarian's own waits keep their own expressions: Write while it decides or writes, the shelf hero's
  "looking", and search.
- Only one pair of spectacles is ever on screen.

**Accessibility**
- `role="status"`, `aria-label="Loading"`.
- Reduced motion: still spectacles with one slow blink every 3.2s, and no shadow pulse.

### Build handoff: search for a visitor, the Librarian browses (canvas page "Librarian search", board `SearchVisitorA`; approved by Josef 2026-12-08; built 2026-12-08 in `177f8375`, `web/src/features/discovery/search/VisitorWheel.tsx`)

Since 2026-12-15 a visitor with no searches left today gets this as search opens, or at the next key after their last
answer, never after a search has started (`GET /discovery/visitor-searches`).

Replaces the old Join panel ("Join Trove to search the library." in a white box). Search still needs sign-in
(12-06). The visitor gets member search's opening, unchanged, and then a Librarian that browses while it waits.

**Kept from member search, unchanged**
- Search opens under the header the same way. The header's own white Join fades with the links, so the red Join is
  the only one.
- The rotating examples stay in the field.
- The books slide up into the wheel: middle first, 40ms apart outwards, on the spring.

**Then**
1. **Line and Join.** 200ms after the last book lands, the line fades up (240ms): "Join, then tell me what you're
   trying to figure out." Join fades up 200ms after it.
   - Desktop line: italic serif 44/1.2, centred, top 196. Join is the red button, top 274, 52 high, min-width 160,
     padding 0 40, label display caps 17 at .12em.
   - Phone line: italic serif 28/1.2, inset 31, `text-wrap: balance`, top 268. Join is full width (inset 24), 48 high,
     top 380.
2. **The spectacles browse.** They pop up from behind the middle book, play Hello, and then drift along the wheel's
   top, reading.
   - Desktop: 150 wide. Phone: 100 wide. Midway between Join and the books' tops at every window size (Josef,
     2026-12-15; hung from the books they stood against Join on a shorter window).
   - Every 4s they glide to the next book (900ms on `cubic-bezier(.2,.8,.2,1)`), leaning toward it (rotate ±8°), and
     play Read.
   - The book they read lifts out of the fan (up to 96px desktop, 64 phone, less where it would cover more than half
     of the spectacles, or any of them on a phone; 240ms on the spring) and sinks back when they
     move on.
   - The floor recolours to that book's cover colour (the reveal's `--halo`, dots 2.1/2.5 on 7px), over 600ms.
   - The range: desktop from the second book left to the second book right of the middle, then back. Phone: only the
     three books fully in view.
3. **Typing stops the browse.** On the first key, or a hover on Join, the spectacles turn to the field and Nod once.
   The wheel doesn't turn, and the line and Join stay.
   - Enter or Join opens the join page. After joining you land back in search with the field focused and your words
     in it, and the wheel turns to them.

**Phone:** the field opens without the keyboard, so the books and Join are in view; a tap on the field brings it up.
With the keyboard up, the floor fades with the wheel (150ms), so no strip of dots shows above the keys.

**Reduced motion:** no drift and no lift. The spectacles stay at the hello place playing Listen, and the books
cross-fade in place (150ms).

### Build handoff: the match in bold, in a words search's quote (canvas page "Librarian search", board `MatchMark`, option C; approved by Josef 2026-12-09; built 2026-12-09 in `66d71d96`, `web/src/features/discovery/search/WheelSearch.tsx`)

When a book comes up from the words typed in search (the words search, `/discovery/words`, not a Librarian pick), the words beside the book up top (`HeroWords` in `WheelSearch.tsx`) show a quote, not the blurb. The quote is a sentence or two from the book that hold the typed words, and the matched words are set in bold.

- **The look:** the matched words in the quote's own serif at weight 700. Same size, same ink. No underline, no colour, no background. The rest of the quote is unchanged (`.sw-sentence`, 22px desktop, 18px on a phone). Under it, as for a pick: "AUTHOR · CHAPTER N".
- **What is marked:** only the words typed, as whole words, so "pitch" marks "pitching". At most the first two matches in the quote. Punctuation next to a word stays regular weight.
- **A Librarian pick** keeps today's quote, unmarked: the Librarian's note already says why.
- **No sentence holds the words** (for example a title or thread match): keep today's fallback, the blurb unquoted.
- **New API data:** the words search returns only book ids today. It needs, per book, the quote (one or two sentences from a chapter), the chapter id, and the character ranges of the matches. That goes to the API seat with the orchestrator. Mark the ranges with `<strong>` in the client, never HTML from the server.

### Build handoff: the book, reading and editing (canvas page "The book", boards `AuthorPage3`, `BookStates`, `MyBookEdit`; approved by Josef 2026-12-09; built 2026-12-10 on `josef/book-build` (`c3af93fa` and before), `web/src/features/book/` and `features/discovery/`; UI Fixes' plate touch-ups still in progress)

This is one design for every open book: a reader's book, an unclaimed book, the example, and your own book in My book. The boards' notes give every measurement. The mock CSS and JS that drew the boards are in `docs/design/shelf/handoff-book/` (see its README). Where they disagree with this handoff, this handoff wins. Questions go to Trove UI Design.

**Opening a book (desktop).**
- **Left page:** the author plate.
  - A double ink rule: 2px, then 7px of white, then 1.5px.
  - Inside, centred:
    - The author (display caps 12), **with a short rule on each side**: 40px, 1.5px, in the label's own `--ink-2`, 14px from the words, centred on the capitals. Desktop and phone (Josef, 2026-12-09, board `CwruMark`).
    - The name in serif italic 42. Names over 22 characters step down to 34 and wrap.
    - The CWRU line: program · year, and **nothing before it, ever**: no tick, no dot, no ornament, for every author, Veale books too (Josef, 2026-12-09, board `CwruMark`).
    - 18px of space, then the summary (serif 17.5, at most 440 wide).
    - 20px of space, then Ask me about (its label 10px) and up to three chips. Chips are not buttons and have no hover.
  - **Spacing (Josef's touch-ups, 2026-12-10, `josef/ui-fixes` c6f11ba7, 9c13499a):** the left page has 40px side padding, 90 at the top (level with the title) and 28 at the foot; the same in My book. Plate padding 30 top, 28 sides, 26 bottom. The CWRU line sits 10px under the name.
  - The plate starts level with the book title.
- **Under the plate:** Ask to check out (red), with the square Wishlist button (50px, the ribbon) beside it. The pair sits 24px under the plate, centred together.
- **The sun, changed at approval:** a halftone disc about 700px across, its centre 170px below the plate, so only a low, wide arc shows.
  - Dots sit on a 7px grid and grow from nothing to 2.1px toward the heart.
  - **One colour: the book's colour (the warm accent taken from its art).** There is no blend to the page ink as on the boards.
  - It prints at 55%, so it can pass under the chips.
  - **With no chips** (Josef, 2026-12-13): it must never reach the summary. It sits 105px lower, prints at 40%, and the plate's foot deepens to 44px (`--s-7`). The phone's author page already keeps it far below the words.
  - Dot tone only: no blur, no gradient fills.
- **Right page:** the contents, set like a printed contents page.
  - The title in serif 44.
  - Each chapter:
    - its title in serif 21, which wraps freely;
    - a dot leader along the title's last line, which stops 26px short of the number;
    - the number in display 22, in a 46px column.
  - Under each chapter, its summary: one line in serif italic 16, ending in an ellipsis. Rows are tight (8px above, 9px below).
  - Past five chapters the summaries are hidden.
  - No paper boxes behind the leader or the number.
  - The scene always starts below the contents. If less than 90px of room is left, there is no scene band.

**Reading a chapter.**
- **Left page:** the book title (serif 40), the author in serif italic, then the contents in the same style.
  - The chapter you're in is in full ink, with its summary and a filled 8px dot hung 19px into the margin.
  - The other chapters are grey, title only.
  - Ask to check out and the square sit under the contents, and the scene at the foot.
- **Right page:** Chapter N (display caps), the title in serif 40, then the text in serif 19. Paragraphs are indented, not spaced.
  - There is no "Next chapter" line at the bottom.
- **Dots:** both the filled current-chapter dot and the hollow hover dot (2px ring) sit at `top: .3em`, centred on the lowercase letters.
- **Hover never underlines.** A contents line is one target, from the title to the number.

**States** (`BookStates`):
- Keyboard focus is always the system ring: 3px ink.
- Ask keeps the app's red hover and press.
- The square and the Wishlist button warm to `--paper-sunk` on hover. A tip (ink, white display caps) names them on hover and focus: "Wishlist" or "On your wishlist".
- **Unclaimed book:** no red button. The white Wishlist button sits centred instead, with one line of sources under it: "Source(s): Name, year · Name, year", ellipsised at the line's end (UI Fixes, 2026-12-10). The partners' names are links.
- **Your own book seen in the reader:** "My book" (secondary) instead of the buttons.
- **The example book:** no buttons, and "Example book" under the plate.
- **Loading, error, missing:** shown inside the plate, using the app's words: "Opening the book…", "Couldn’t open this book." with Try again, and "This book isn’t on the shelf anymore."
- **The loading state should almost never be seen.** Opening a book has always been instant: the book's content is preloaded before the transition, and the page turns with it in place. Keep that.
  - Don't add a fetch or a wait that makes "Opening the book…" show up more often.
  - It exists only for a cold deep link on a slow connection.

**Lengths (text never shrinks to fit).**
- Text sizes stay as the app has them: chapter text 19px on desktop and 18px on a phone; contents titles 21px.
- The caps are lowered instead (API and validation changes):
  - author summary 300 characters (today `MAX_BLURB` 600);
  - book title 60 (today `MAX_BOOK_TITLE` 80);
  - chapter titles 60 (today `MAX_CHAPTER_TITLE` 100).
- **Ask me about topics are new data:** up to three per author, **24 characters each at most**, so two chips always share a row and three topics sit two and one. Don't shrink chips or gaps to make a longer topic fit. They need an API field. Plan it with the orchestrator and the API seat.
- No topics: the Ask me about label is left out and the plate closes up.

**Phone.** One page at a time: the author, the contents, a chapter.
- 16px side margins.
- The author page has no box. The sun runs edge to edge across the foot, under the button.
- Ask and the square stay fixed at the foot, 16px from both edges. The app today insets the right side 7px more; fix that.
- The contents scene is pinned at the foot. Its mask fade starts 12px under the last line of text, so the art never sits behind words. Desktop does not get this follow-the-text fade.

**My book, editing** (`MyBookEdit`). This replaces the title-page AutoField, the pen on the art and the Back cover page of today's OwnBook. The summary on the plate replaces the blurb.
- **The page:** "My book", then on the right **Edit** (secondary: pencil and the word) beside On the shelf. Then the spread, then the Librarian box.
  - Edit is a toggle (`aria-pressed`). Pressed, it fills with ink and reads **Done**.
  - Off, the book reads exactly as readers see it, without Close the book or the buttons.
- **Editing puts a field on everything editable, in place:**
  - the summary;
  - the topics (a × inside each chip; a dashed "+ Add a topic" chip while there are fewer than three, which becomes the input when pressed; Enter adds the topic, Escape or an empty chip drops it);
  - the book title;
  - each chapter's title and text;
  - the design (a 44px brush button in the scene's lower-right corner, with the tip "Change the design", which opens the DesignPicker).
- **Fields:** 2px ink, white, with keyboard focus as the system ring.
  - **Measured to the ink of the letters: 14px above and 14px below in every field.** Sides: 14–16px on desktop, 10–12px on a phone.
  - The title field starts 14px under "Chapter N". The text field starts 22px under the title field. The summary field starts 18px under the CWRU line.
  - The chapter text box shows ten whole lines and scrolls inside. It ends under a whole line, never through one: the scrolling area is inside the padding (see `text-box-fit.js`). On a phone it grows with the text instead.
  - The summary shows a count from 250 characters ("290 / 300", display caps 11, grey, in the lower-right corner of the box) and stops at 300.
- **Autosave as today** (AutoField): no Save and no Cancel.
  - A failed save shows "That didn't save. Try again." under the field, in place of Remove this chapter.
- **Remove this chapter** (quiet button) sits 18px under the text, with its confirm "Remove this chapter?" Remove · Keep it. It is gone when the book is at the minimum number of chapters, or while a save is failing.
- **Phone:** Edit and Done take Close's place in the top bar, at least 44px high and 104px wide.

### Build handoff: where the Terms of Use and Privacy Policy links live (canvas page "Terms and Privacy", board `LegalLinks`; approved by Josef 2026-12-08; built 2026-12-08 in `8f3717e6`)

Three places. Each is the quietest thing where it sits. There is no site footer, and this doesn't add one. The page
itself (`LegalPage`) is not approved yet.

1. **Joining** (the join page and the phone's join sheet): one line under Create account, 16px under the button
   (phone: centred, 14px under the full-width button): "By joining you agree to the Terms of Use and the Privacy
   Policy."
   - Sans 14/1.45, `--ink-2`, max 440 wide, `text-wrap: balance` on a phone.
   - The two names are links in ink, underlined with a 3px offset.
   - No checkbox: joining is the yes. It is the agreement itself, so it is not helper text.
2. **Settings' sunk foot:** after Sign out and Delete your account, "Terms" and "Privacy" are pushed to the foot's
   right end, 20 apart.
   - Sans 14, `--ink-2`, underlined.
3. **The phone menu:** under Settings and Sign out, after a 2px `--rule` line, "Terms" and "Privacy" side by side,
   24 from the menu's left edge.
   - Sans 14, `--ink-2`, underlined, 24 apart.

- A visitor reaches both from the join page and the join sheet. There is nothing on the shelf itself: no footer
  and no banner.
- **Names:** "Terms of Use" and "Privacy Policy" in the agreement line and on the pages; the short "Terms" and
  "Privacy" in the two quiet places.
- The links open `/terms` and `/privacy` in the same tab. From the join form, the typed fields are kept for when
  you come back.

### Build handoff: when something goes wrong, sitewide (canvas page "When things go wrong", board `ErrorPages`; approved by Josef 2026-12-07; built 2026-12-07 in `8060c655`, `ErrorPage` in `web/src/ui/`)

One `ErrorPage` component with a `kind`, under the site's normal header. The backend behaviour it needs (the
"Librarian away" signal, `GET /status`, the request id) is in the orchestrator's notes,
`design-errors-2026-12-07-backend-needs.md`. Ask the UI design session about anything not defined here.

**The kinds.**

| kind | When | Caps label | Line | Buttons (red, then outlined) | Floor | Spectacles |
|---|---|---|---|---|---|---|
| `lost` | unknown route; a book, chapter, checkout or meeting that is gone or not yours (404 and 403 look the same) | Not on the shelf | That page isn't on the shelf. | Browse the shelf · Search the shelf | `#779cc3`, shadow `#4f739b` | Curious |
| `broke` | a 5xx on a page load; the React error boundary | Something broke · Ref. XXXX | Something went wrong on my side. | Try again · Browse the shelf | `#cf9466`, shadow `#a4673c` | Surprise, tilted -14° |
| `offline` | a page load that never reached the API (`NO_CONNECTION`) | No connection | I can't reach the library right now. | Try again (and retries by itself on `online`) | `#bdbdb6`, shadow `#9a9a93`, floor at 55% | Listen, in `--ink-3` |
| `away` | the Librarian is unavailable, only on interview start, reopen and the writing waits | The Librarian is away | I've stepped away from my desk for a little while. | Browse the shelf · Your checkouts | `#6f7fb3`, shadow `#46548a` | Rest |

"Ref. XXXX" is the request id's last 4 characters, in `--ink-3`, after a middle dot in the caps label. A failed
*action* (send, save, accept) never takes the page: it keeps today's in-place error box.

**Desktop (1440 wide).**
- Words: caps label (display 700 13px, .2em, `--ink-2`, 18px below), then the line in serif 600 56/1.08, -.015em,
  max-width 640, at left 120, top 150 of the page body. Buttons 40px under it, 16px apart.
- Floor: dots in the kind's colour on a 9px grid (radius 26% of the grid), the full page under the header, masked
  `linear-gradient(0deg, #000 0, #000 22%, transparent 62%)`. No words sit on dots.
- The Librarian: the animated spectacles, 600px wide (offline 560, away 620), centred at x 1000 (broke 1010), y 500
  (broke 530, away 470) of the 900px page.
- Shadow: the floor's own grid, dots in the darker shadow colour at radius 36% of the grid, an ellipse 1.05× the
  spectacles' width and 0.2× tall, centred under them, its top at the spectacles' centre + 0.31× their width (away
  0.27×, since Rest is slimmer). Mask `radial-gradient(closest-side, #000 55%, transparent)`. Align it to the floor's
  grid so the dots line up.

**Phone (390 wide).** The Librarian above, the words below.
- A floor band from 96px down, 350px tall, on a 7px grid, masked
  `linear-gradient(180deg, transparent 0, #000 42%, #000 72%, transparent 100%)`.
- The spectacles 270px wide (offline 250, away 280), centred at x 195, y about 240, with their shadow as on desktop.
- Words at left and right 16, top 460: caps label 11px, the line in serif 36/1.1, buttons full width, 48px, 13px
  type, 10px apart, 26px under the line.

**Motion.**
- The line types in at the interview's question speed, then the buttons fade up (200ms).
- The spectacles move calmer than in the interview: each loop plays slower (Curious over 9.2s, Surprise over 7.7s,
  Listen over 11.2s; Rest unchanged at 8s).
- Offline: when the browser comes back online, the spectacles and floor return to full ink (300ms) and the page
  reloads where you were.
- Away: when `/status` says the Librarian is back, the spectacles play Wake.
- Reduced motion: everything is simply there; no loops.

**The Librarian away, in place.** One pair of spectacles on screen, always.
- Mid-interview (and reopening to add): the question's place takes the line "I've stepped away for a little while.
  Everything you've said is kept." under the caps label "The interview" (no small spectacles beside it), with one red
  "Browse the shelf". The dozing spectacles (Rest) stand where the answer box was, on a dusk-blue floor: desktop
  420px wide, 200px above the bottom; phone 250px wide in a band at the top, the words under it. The draft in the
  box is kept for when the Librarian is back.
- **Why they're away** (Daniel, 2026-12-16): under the line, here and on the full page, one smaller plain sentence
  (14px, `--ink-2`): an outage "usually clears in a few minutes"; a key, credit or budget problem is "ours to fix".
  No error text, codes or provider names.
- **Search: build only the spectacles.** The one new thing is the Librarian dozing at the end of the open field
  (Rest, 40px wide, just before Esc). The search page on the board is a sketch, not a design: search stays exactly as
  built, the Librarian's note simply doesn't come, and nothing else changes. No message.

### Build handoff: ending the adding round early (canvas page "Interview, redesigned", board `AddingEnough`; approved by Josef 2026-12-07; built 2026-12-07 in `1ebb9b50`, `web/src/features/interview/`)

Replaces the `.iv-exit` text link in the adding round (`AnswerPanel`, `exit`). The first interview has no early
finish. Ask the UI design session about anything not defined here.

**The button.** The answer box's own Speak button, so the screen has one kind of secondary button: white, a
`--line-heavy` ink line, `--r`, display caps 700 15px, .16em, 46px tall, 20px side padding. Hover: ink fill, paper text, like Speak (decided 12-08 to match the build). Press:
`--paper-sunk`. Focus: the `--line-heavy` ink outline, 3px out. Never red: red is Send answer.

**Where.**
- Desktop: at the right end of the head row ("Adding to your book" beside the spectacles), vertically centred on the
  spectacles. It replaces today's absolutely placed link.
- Phone: under the answer box, full width, 46px, 13px type, 12px below the box. The box gives up the height.
- Phone with the keyboard up: it is under the keys with the rest of the page, not moved above them.

**When.** Only in the adding round, and only while the API says `can_finish` (a real answer this round; a skip
doesn't count). It fades in (300ms) once the next question has typed in, never mid-question. No progress line in this
round: "Most of the way there." belongs to the first interview.

**Labels.**
- Empty box: "That's enough. Write the changes".
- Words in the box (typed or spoken): "Send this, then write the changes". The label cross-fades (120ms) on the first
  character and back when the box empties. The button keeps its right edge and grows to the left.

**Pressed.** One press only. The button holds its width, shows the three busy dots (6px, ink at 100/55/25%) on
`--paper-sunk`, and gets `aria-busy`; the screen reader hears "Writing the changes". The question and the answer go a
shade lighter (`--ink-2`), Send answer goes to its off style, Speak and Skip hide, and the spectacles play Read. Words
in the box are sent as an answer first. Then the round's writing screen follows as built ("The Librarian is writing the
changes…", then the changes to look over).

**If it fails.** The sign-in error box (white, `--line-heavy`, `--r`, the ink disc with "!") sits 14px under the answer
box (under the button on a phone): "I couldn't write the changes. Your answers are kept." It rises in (200ms), the
button returns to its label, nothing typed is lost, and a second press tries again.

### Build handoff: your book and settings, one page (canvas page "My book", board `Profile`; approved by Josef 2026-12-07; built 2026-12-07 in `20be5853`, `web/src/features/book/MyBookPage.tsx`)

My book retires as its own nav page, and Settings moves under the book. Source of truth:
`docs/design/shelf/project/Profile.dc.html`. The reasons are in `decisions.md` (2026-12-07, "your book and settings,
one page"). Ask the UI design session about anything not defined here.

**Routes and nav.**
- "My book" leaves the desktop nav and the phone menu.
- The avatar opens `/my-book`. It carries the nav's 3px ink underline while you are on that page.
- `/settings` opens the same page, scrolled to Settings (`#settings`).
- Today's separate Settings page goes. Any link to it lands on the anchor instead.

**The top is My book as built.** The title, On the shelf, the open book and the Librarian's question are unchanged,
except for two things in the question's box:
- **The spectacles are the interview's animated Librarian** on its resting loop: it blinks and glances, 8s a round.
  It holds still under reduced motion. Use the same Librarian component the interview uses, not the still mark.
- **The box takes the book's colour.** The floor's dots (1.7/2.1px on 7px) in the cover's colour rise from the box's
  bottom: opaque over the lowest 16%, gone by 70% of its height. The colour eases with the cover as it does
  elsewhere. The answer box stays white over them.

**Settings.**
- **Placement:** 72px below the question, under "Settings" in serif 600 40px (32px on a phone), 22px above the block.
- **One block:** the interview's setup card. White, `--line-heavy` ink, `--r`, no dot shadow, 8px × 40px padding
  (16px on a phone).
- **Rows** inside it, split by 1px `--rule`, 30px top and bottom (20px on a phone). The left column is 300 wide
  with a 48px gap; on a phone the rows stack.
  - At left: the row's label in display caps 700 14px, `.2em`, ink; then one short line where needed, sans 14px
    ink-2, at most 280 wide.
  - At right: the controls.
- **Type scale:** field labels sans 500 14px. Every value, choice and switch label is 16px (15px for the phone's
  chips and switch label). Nothing in a row outweighs its label.

**The rows.**
1. **Your place at CWRU.** The setup card's chips, in one row that wraps: Current student, Alumni, Not part of CWRU,
   I am a founder. Each chip is 44px tall with a `--line-heavy` border, and its 22px box fills ink with a white
   tick when on.
2. **Contact details**, with the line "Shared only with someone whose checkout you accept, or the author who accepts
   yours. Never on your book."
   - Email is a locked field: the same label and size as the other fields, `--paper-sunk` fill, an `--ink-3` line,
     and "Always shared" in display caps 11px ink-2 inside it at the right.
   - Then LinkedIn (optional) and Phone (optional), side by side on desktop and stacked on a phone. Fields are
     50px tall (48px on a phone).
3. **Email.** The On the shelf switch, with "Email me about checkouts and messages". Today's line about account
   emails goes.
4. **Invite an alum**, with no line under it (Josef, 12-07: an invite is the plain sign-up link; simple, no list of links).
   - One outlined button, "Copy an invite link", full width on a phone. A press copies the sign-up link to the clipboard; the button
     reads "✓ Copied" for 2s, then returns. The link itself is never shown, and open links are not listed.
   - Write the clipboard with a `ClipboardItem` built from the request's promise, so Safari keeps the press's user
     activation across the wait.
   - If the link can't be made (including the API's cap on open links), the sign-in page's error box sits under the
     button with the API's message.
- **The foot:** the card's sunk band, `--paper-sunk` with a `--line-heavy` rule above, as under Start the
  interview. It holds the Sign out outlined button and the quiet link "Delete your account".
  - "Delete your account" opens the confirmation inside the foot, which grows to hold it. It shows the caps label,
    the warning line, "Type your email to confirm", then "Delete my account" (outlined, at 40% until the typed
    email matches) and "Keep my account".
  - On a phone the foot's buttons run full width, with the links centred under them.

**The switch** (On the shelf, and the email switch; Josef, 2026-12-07). It replaces today's `.mb-switch i`, whose
knob sits 3px from the top and 7px from the bottom.
- Track: 56×32, `box-sizing: border-box`, a `--line` ink border, `border-radius: var(--r)`. White when off, ink when on.
- Knob: 22×22 with `border-radius: 3px`, inset exactly 3px from the track's inner edge on every side it touches, so
  it is centred top to bottom. Ink when off (at the left), white when on (at the right: `left: calc(100% - 3px - 22px)`).
- The phone's page title bar: track 48×28, knob 18×18, the same 3px inset and radii.
- The knob slides with `transition: left var(--ease)`. Focus: the `--line-heavy` ink outline, 3px out.

**Saving.**
- There are no Save buttons. A chip or switch saves when it changes. A field saves on blur or after a 1s pause.
- "✓ Saved" in sans 600 13px shows beside the row's label for 2s, then fades.
- On a failure, the sign-in page's error box sits under the control, and the value stays as typed.

**No red** anywhere in Settings. Red is the primary action, and nothing here is.

### Build handoff: sign in and join in the new language (canvas page "Sign in and join", board `AuthUp`; approved by Josef 2026-12-07; built 2026-12-07 in `7f89631e`, `web/src/features/auth/`)

Revises "Build handoff: joining, confirming and signing in" below (built in `web/src/features/auth/`). Where the two
differ, this one wins. It covers join, sign in, confirm and reset, every state, on desktop (1440×900) and phone
(402×874). Source of truth: `docs/design/shelf/project/AuthUp.dc.html`. The reasons are in `decisions.md`
(2026-12-07, "sign in and join, in the new language"). Ask the UI design session about anything not defined here.

**What goes.** The split, the white form panel and the 3px rule between them. The full dot field, the caption box
and the Librarian. The hatched ledge and the flat book. The invite card ("Invited by" is hidden; a good invite
shows plain join). The email hint under Email. Dot shadows on fields, code boxes, buttons and the book.

**Desktop.** One paper page.
- **Header:** 80px tall, 44px side padding, the manga wordmark, and at the right the one link to the other page
  (display caps 700 15px, `.14em`, underlined 2px at 5px).
- **Floor:** the search floor's dots (1.7/2.1px on 7px), in the cover's colour, over the lower 50% of the page and
  fading up. No rule.
- **Book:** the reveal's 3D book, 330 wide, turned 24°, its centre at (414, 479). No shadow.
  No dot tone on any face: the cover shows the watercolour clean, with no white dot screen over it (Josef). The
  early boards lit the faces with paper dots; that was the mock, not the design.
- **Form:** a column 500 wide from x 687, centred top to bottom below the header. The book and the form are one
  group, centred on the page.

**Phone.** The book gets its own band, apart from the form.
- **Header:** 60px tall, 18px side padding, wordmark 84×31.
- **Band:** 0–300px. The floor's dots are densest at its bottom edge and fade up behind the book. A
  `--line-heavy` ink rule caps it at 300px.
- **Book:** 112 wide, turned 18°, its centre at (198, 184), in the band's upper part.
- **Form:** from 326px, 20px side margins, on plain paper. Names stack. Every field and the button run full width.

**Type and parts.**
- **Title:** serif 600, 52px/1.02 (36px on a phone). 24px under it (18px on a phone).
- **The line:** "Your next chapter, from someone who lived it." (Josef, 2026-12-13). Join only, italic serif 24px/1.3 (19px
  on a phone), pulled up 14px (10px) under the title as its subtitle, 30px (20px) under it. Sign in has a line only
  when the session ended: "Your session ended. Sign in to pick up where you left off.", same style.
- **Fields:** label sans 500 15px, 6px above. Input 52px tall (48px on a phone), white, `--line` ink, `--r`.
  Show sits inside the password box. 18px between fields (12px on a phone). Desktop names are two columns with a
  16px gap.
- **Button:** red, at least 220×52 (full width × 50 on a phone), no dot shadow. Quiet actions ("Forgot your
  password?", "Send me a new code") are underlined sans 600 15px, 26px to the button's right (centred under it on
  a phone).
- **Code boxes:** six, 58×70 with a 10px gap and 12px more after the third. On a phone they are 46×58 with a 6px
  gap and 10px more. White, `--line` ink, serif 600 34px (28px), lining figures. Trim each box's text to cap height
  (`text-box: trim-both cap alphabetic`; pad it to match where that isn't supported) so the digit sits on the true
  middle (Josef). The next empty box carries a 3px ink focus ring at 2px.

**Messages.** One box, above the button. The invite problem goes under the line, above the fields.
- **Error:** white, `--line-heavy` ink, `--r`, 12×16px padding, an ink disc (22px) with a white "!", the text in
  semibold 15px. There is no dot fill (unlike `.message-error`) because it can lie over the floor's dots.
- **News**, such as a new code being sent: `--line` ink and a plain ✓, regular weight.
- **Copy:** as the API sends it, with these changes:
  - Wrong code: "That code isn't right, or it has expired." ("You can ask for a new one." is cut.)
  - Invite problem: "This invite link has already been used or has expired.", without today's tail "You can still
    join with a case.edu email."

**Busy.** While a request is out, the button keeps its size and colour. Three white 6px dots follow its label and
rise in turn, 1.2s a round. The other actions dim to 40% and can't be pressed. Under reduced motion the dots sit
still.

**Motion.**
- The book bobs a few px, about 4s each way, eased, as the spectacles float elsewhere. It holds still under reduced
  motion.
- The cover keeps today's paint loop and the name filling in as it is typed. Sign in and reset show the title with
  no name.
- The floor's dot colour eases smoothly to each watercolour's colour as it paints in, and back as it washes out.

**Calls made during the build (UI design session, 2026-12-07):**
- **Joining to ask for a book.** That member's book stands in place of the painting book: the same 3D book and
  turn, with their cover and title. The floor is in their book's colour. There is no paint loop, but the bob stays.
  The title stays "Join Trove to ask."
- **Phone, typing the name.** Keep today's behaviour: the band shrinks to the book alone, held under the header. The
  ink rule travels with the band's bottom edge.
- **The small caption above the title** ("Join", "Sign in") is dropped.
- **The spine and top edge** follow the paint: the current watercolour fades in as the front paints and out as it
  washes.
- **The floor while the cover is back to paper** holds the last colour, then eases straight to the next colour as
  it paints. It never steps through grey: one move, not two.

**States drawn:** join (typing); join with an invite that was used or has expired; sign in; sign in with a wrong
password; sign in after the session ended; confirm; confirm with a wrong code; confirm while checking; reset asking
for the email; reset with the code and a new password; reset after a new code was sent. Phone: join, sign in,
confirm with a wrong code, reset, and sign in while busy.

### Build handoff: Librarian search, round 2: the wheel, then the best book; the bay and shadow 3 (canvas page "Librarian search", boards `SearchAI` and `ShelfShadow`; approved by Josef 2026-12-07; built 2026-12-07 in `2f3cee25`, `web/src/features/discovery/search/WheelSearch.tsx`)

Revises "Build handoff: Librarian search" below, which is already built on `josefbroz/librarian-search`. Where the two
differ, this one wins. Kept from it: opening under the header (1), the prompt (2), the wheel's geometry (3, "the
hand"), the question panel's choices, scale and choose-any (6), and "Kept from the system" (8). The reasons are in
`decisions.md` (2026-12-07, "search at two speeds" and "shelves and book shadows"). Frames are 1440×900.

**The most important thing is timing.** Each step waits for the one before it. Nothing moves on ahead: while the
Librarian asks a question, the books do not straighten into the row and no book comes up. Use one timeline per
transition, sequenced as written here, not separate animations started together. When something is not defined
here, ask the UI design session; don't guess.

**1. The flow** (`SearchAI` frames 1–7)
1. **Search opens.** The books slide up from under the bottom edge into the wheel (the hand's fan). The middle book
   goes first, the rest 40ms apart outwards, each on the spring (stiffness 260, damping 22), about 600ms in all.
2. **The Librarian.** 200ms after the last book lands, the spectacles (150 wide) pop up from behind the middle book
   to the centre (top 228) and play Hello. "What are you trying to figure out?" fades up under them (italic serif
   44, top 366, 240ms). On the first key the line fades out (160ms) and the spectacles go to Read.
3. **Typing turns the wheel.** Every key runs the instant word match and gives the wheel's nine places a new
   target. The move is chosen per key (section 3).
4. **The wheel holds the matches.** On Enter, or 1s with no key, the spectacles glide back to the centre (170 wide,
   top 250) and play Write while the Librarian decides. Write holds for at least 600ms. Then either the best book
   comes up (5) or the Librarian asks a question (section 4).
5. **The best book comes up.** The spectacles play Watch above the wheel (110 wide, top 168). The best book rises
   out of its place in the wheel, or up from under it if the words missed it (520ms on the spring). Once it clears
   the wheel, about 260ms in, the other books straighten into the row: each travels to its row place (380–520ms by
   distance, starting from the front 30ms apart) and loses the wheel's angle and tone. As it lands, the book turns
   from flat to its three-quarter rest (400ms) and the floor recolours (6). Then the spectacles park in the book's
   words (section 2).
6. **Up top, and the row.** The best book stands turned three-quarters, with no shadow of its own, on a floor in its
   cover's colour. Its words sit beside it. The rest stand in one long row on the bay's ledge, best first.
7. **Another book.** A click on a row book or a chevron brings that book up top (section 5).

**2. The book up top** (`SearchAI` "On its own floor, one group")
- **The book:** the reveal's 3D book, 276 wide, yawed 24°. Its spine is the cover's art carried round the edge,
  with no name and no title band. It has no shadow.
- **The group:** book (276 + 40) and words (500 wide), 72px apart, centred together on the page. The words are
  centred on the book's height, which is centred at y 338. The chevrons (56px squares) sit 64px outside the group.
  Leave about 40px of floor between the book's foot and the row's tops.
- **The words, top to bottom:**
  - the spectacles mark (inline, ink) and "THE LIBRARIAN" in display caps 13, tracking .16em;
  - the Librarian's note in italic serif 32/1.22, balanced;
  - a `--rule` line;
  - the author's own sentence in serif 22/1.45;
  - "Jonah Weiss · Chapter 2" in display caps 11.5, `--ink-2`;
  - one red button, "Open". Open opens the book exactly as it opens from the library.
- Only the best book has the note. Every other book drops the mark, the label, the note and the line, and its
  sentence moves up to stay centred.
- **The floor:** the bottom 62% of the screen, dots in the cover's colour (the reveal's `--halo`), 1.7/2.1px on a
  7px grid, fading up the screen as the interview's floor does. While typing, the floor is ink dots 1.1/1.5px on 6px
  over the bottom 48%. Going from one to the other: the dots ease from small ink dots to the colour and size, 600ms.
- **The row:** books at the library's size (176 wide, 196 apart, the first at x 48), standing on the bay's ink ledge
  (16px, its top at y 872). The row runs on past the right edge and scrolls sideways like a shelf. In search the
  ledge has no dot back and no shade under it, because the floor is already the shade. The book that is up leaves
  an empty place in the row (section 6).

**3. The wheel's moves while typing** (`SearchAI` "How the wheel moves as you type")
- Choosing the move: compare each key's new target with what is showing.
  - The count changed: open or close.
  - One book gone: out.
  - One new book: in.
  - Five or more places differ: turn.
  - Otherwise: swap those places.
- **Turn:** every book steps one place along the arc, taking that place's size, height and angle. The book to the
  right of the front one slides up over it and becomes the front, and there is always a front book. New matches feed
  in at the right edge, one per step in rank order, until the best stops at the front. The first step takes 160ms,
  the middle ones 90ms, and the last ones ease out onto a light spring, under 700ms in all. Delete turns it back to
  the earlier hand (cached per word).
- **Swap:** the leaving book sinks (180ms, eased in). The new one rises (260ms, on the spring), starting while the
  old one is still going. Several swaps run middle first, 40ms apart. A book that changes rank is two swaps.
- **Out:** a book sinks (180ms) and is not replaced. The books beyond it step one place in (260ms, starting as it
  sinks), and the next match rises at the edge.
- **In:** a book rises between two (260ms). The books beyond it step one place out, and the edge one slides off.
- **Open and close:** the outermost places sink or rise, and the fan draws in or out (260ms).
- The fan is one ranked list round the circle: the best at the front, the next to its right and onwards, the end of
  the list coming round on the left. So books never pass each other.
- Always the latest target: a running move is never stopped dead. Keys closer together than 90ms are gathered into
  one target.
- The spectacles alongside:
  - Turn: they slide along the top of the wheel the way it turns, leaning (Read).
  - Swap: they glance at the place that changed, for the middle three places only.
  - After 600ms still: one Nod.
  - Delete: Curious.
  - They change place at most once every 600ms, at most 160px at a time, over 420ms.

**4. One Librarian** (Josef: "there is one identity of the librarian")
- There is only ever one pair of spectacles. They never fade out in one place and in at another. They move and scale
  from place to place: a FLIP of one element, translate plus scale, 420–520ms by distance on
  `cubic-bezier(.2,.8,.2,1)`, with no overshoot on the scale.
- Their places and sizes:
  - hello: 150 wide, centre, top 228;
  - typing: 120 wide, along the wheel's top;
  - writing: 170 wide, centre, top 250;
  - watching the rise: 110 wide, top 168;
  - the question's mark (in the bar panel);
  - the hero's mark (beside "The Librarian").
- **Into the question:** after Write, the spectacles tilt (Curious, held about 400ms). The panel unfolds from the
  field (320ms; the choices follow 40ms apart) and the wheel lightens to .1 tone (200ms). The spectacles arrive
  from the left and shrink into the question's mark, landing about 120ms after the panel is open. The question's
  words then reveal left to right from behind them (clip, 260ms).
- **Parking in the hero:** the same move. The spectacles come in from the left into the mark beside "The
  Librarian", then the label and the note reveal left to right from behind them (260ms). The sentence, the chapter
  line and Open fade up after them (200ms each, 60ms apart), and the chevrons come last (200ms).
- **When the book up top has no note** (another book is up): the spectacles leave the words and wait small at the
  end of the search field, where the reading dots sit, playing Listen. Stepping back to the best book brings them
  back into its mark the same way. (A design call, made so they are always somewhere.)
- Reduced motion is the one exception: the spectacles cross-fade to their new place (150ms).

**5. Stepping sideways** (frame 7; Josef: "I don't want the books to fly up from the shelf")
- A click on a row book, or a chevron, puts that book up top at once. It does not fly from the shelf. The book that
  was up is back in its row place at once, and the empty place moves with it.
- The new book only turns into place. It starts 14° further round, toward the side it came from (a book from the
  right starts turned to the right), and eases into its 24° rest over 480ms on `cubic-bezier(.2,.8,.2,1)`. Only the
  rotation animates.
- At the same time the words cross-fade (160ms), and the floor recolours to the new cover over 300ms (the dots'
  colour only).
- Holding a chevron or a key steps once per 300ms, and each step restarts the turn from where it is.

**6. The question, nothing found, and the timing between** (`SearchAI` "A question, and nothing found")
- **When to ask:** only after Enter or the pause, and only when the matches fall into clear groups. At most one
  question per search. The answers are built from the books that matched, as before.
- **While the question waits, nothing else moves on.** The wheel holds as it is, a shade lighter. Hovering or
  arrowing through an answer lifts that answer's books 46px out of the fan (200ms on the spring), and they drop back
  when you leave it.
- **Answered:**
  1. The answer folds into a token (280ms) and the panel closes (240ms).
  2. The spectacles travel out of the bar back to the watching place.
  3. The wheel turns to that group (a turn).
  4. Then step 5 of the flow runs: the best book comes up, the row forms, the spectacles park.
- Esc closes the question and the best book comes up from the matches as they are.
- **Nothing found** replaces the bar's "Nothing fits".
  1. As matches drop away, the fan closes in.
  2. On Enter, when the Librarian also finds nothing, the last books sink under the bottom edge (300ms, outer first,
     40ms apart). The spectacles play Away along the empty floor (about 1.2s).
  3. They travel to the hello place and Listen. "Nothing on the shelf fits that yet." fades up (240ms) in the hello's
     serif. Under it come up to three nearby words, each with books behind it, as white chips with an ink line
     (40ms apart).
  4. Choosing a chip replaces the text, and the books rise as when search opens. Nothing else is offered.
- **The empty place** in the row, where the book that is up stands, is the floor's own dots, darker (section 7). It
  is not a second dot pattern.

**7. The bay and shadow 3, everywhere books stand** (`ShelfShadow`)
- **The rule (Josef):** wherever two dot patterns would lie one on top of the other, the lower one darkens instead,
  on its own grid. Never stack a second pattern. This matters most on the library shelf.
- **The library shelf is the bay:**
  - a pale dot back behind the books: ink dots 1/1.4px on 5px at 16%, fading in over its top 22%, starting 26px
    above the tallest book;
  - a 16px ink ledge under them;
  - 30px of dot shade under the ledge.
  - It replaces the ledge with the hatch.
- **Shadow 3, the book shadow everywhere:**
  - A book has no shadow of its own, so drop the hard 8px dot block (`.book::before`).
  - Instead, in the grid cells beside the book's right edge, the backdrop's own dots are drawn bigger and darker:
    darkest at the edge, fading over 34px, and coming in over the book's top 40px. Toward ink by up to 38%, more
    opaque where the backdrop has faded, growing to 39% of a cell.
  - Each cell gets its own paper and one dot, so the texture itself darkens. The shade is whole cells only, so no dot
    is ever cut at its edge.
  - The shade sits under the ledge (z below it), so nothing of it shows on the ledge.
  - Its colour follows the backdrop's: ink in the library, the cover's colour on the search floor.
  - Reference code: `docs/design/shelf/tone.py` (the cell maths for both backdrops). Build it as one SVG or canvas per
    shelf, worked out from the layout. A book that moves hides its shade while it travels and fades it back in on
    landing (120ms).
- The 3D book up top has no shadow.

**8. Reduced motion:** books cross-fade in place (150ms), with no turning, travel or overshoot. The hero step is a
cross-fade with no turn.

**9. Phone, 402×874** (not drawn; called by the UI design session for the build, 2026-12-07)
- **Kept from the first handoff:** the field in the header row (42px, the T mark), the question panel full width under
  the field, and swipe to step. Enter blurs the field, so the keyboard goes down; the positions below assume it is
  down.
- **Wheel:** cover width 196, with every desktop measure ×196/300, centred at x 201. Its bottom is the screen's
  bottom. With the keyboard up, it rises so the front book's foot sits 12px above the keyboard.
- **Spectacles:**
  - hello: 110 wide, top 150; its line in italic serif 28/1.2, max 340 wide, top 268;
  - typing: 84 wide;
  - writing: 120 wide, top 170;
  - watching: 80 wide, top 92;
  - the question's mark: inline 22;
  - the hero's mark: inline 18;
  - no note: inline 18 at the field's end.
- **Book up top:** 150 wide, yaw 18°, centred, top 88. The words stack 24px under it, inset 24px each side:
  - the label, display caps 12;
  - the note, italic serif 22/1.25;
  - a rule;
  - the sentence, serif 17/1.5;
  - the chapter line, caps 11;
  - Open, full width, 48 high.
  There are no chevrons. A swipe on the book or its words steps, with the same instant swap and turn-in as desktop.
- **Row:** books 120 wide, 132 apart, the first at x 24, on the bare 16px ledge. It scrolls sideways and snaps to
  books. It follows Open 24px below; the ledge is flush with the screen's bottom when everything fits, and otherwise
  the page scrolls. The row is never cut or shrunk.
- **Floor:** while typing, ink over the bottom 40%; with a book up top, the cover's colour over the bottom 52%.
- **Nothing found:** the spectacles at the hello place. The line is in italic serif 26/1.2, max 320 wide, top 268.
  The chips are centred 20px under it, wrapping with 8px gaps, 40px high. If the keyboard is up, the group stays
  16px above it.

**10. Calls during the build** (UI design session, 2026-12-07)
- **A row book that isn't a pick, up top:** its blurb in serif 22/1.45 with no quote marks, then "Name" alone in the
  chapter line's style, then Open. No title, because the cover shows it. Picks 2 and 3 show their sentence and
  "Name · Chapter N", with no note.
- **Threads:** kept. They fade out (120ms) while the Librarian speaks (on Enter or the pause, the question, nothing
  found) and return on the next key. The 429 line is kept.
- **Removed:** round 1's hover-shelf mode and the pager dots.
- **Several picks:** the row runs best first, then picks 2 and 3, then the other matches.
- **Hover lift:** the shade stays put.
- **Where shadow 3 applies:** only where a book stands on a dot backdrop. On plain paper, the 8px dot block stays.
  The rule still holds anywhere a dot block would lie on dots: darken the lower dots instead.
- **The library bay:** the back and the ledge bleed to the window's edges; the same numbers on a phone.
- **Visitors:** round 1's Join panel, unchanged.

### Build handoff: Librarian search (canvas page "Librarian search", boards `SearchHeader`, `SearchHand`, `SearchBar`, `SearchMain`, `LibrarianMark`; approved by Josef 2026-12-07; built on `josefbroz/librarian-search`; revised by round 2 above)

Replaces "Searching the library (D2)" below. The boards are in `docs/design/shelf/project/`; the reasons are in
`decisions.md` (2026-12-06 and 2026-12-07). Phone frames are 402×874, desktop 1440×900. `SearchHand` and `SearchBar`
draw a plain bar so the books read clearly; build everything under the Trove header, as `SearchHeader` draws it.
Search needs sign-in (Open browsing, below); since 2026-12-14 visitors search too, a few Librarian answers a day
(smart-search.md, "Visitors").

**1. Opening search, under the header** (`SearchHeader`)
- The header at rest is unchanged: wordmark, four links, the 330×44 field with its `/` hint, the 44px avatar tile.
- Desktop: a click on the field or `/` opens search. The links fade out (120ms). The field grows from its place to
  720px, centred in the header, with an `Esc` key hint and a × at its end (360ms, `cubic-bezier(.2,.8,.2,1)`). The
  page under the header drops away and the hand is dealt 80ms behind. The header takes a 1px `--rule` bottom line.
- Phone: the header's search button opens the field in the header row, flex 1 and 42px high. The wordmark becomes the
  T mark (`brand/assets/mark-small.svg`, 30px wide) and the avatar steps aside. The × sits at the field's end.
- Esc, the × or the wordmark closes search and returns to the page and scroll position you came from.

**2. The prompt** (`SearchBar`, state 1 and "The prompt's eight examples")
- An empty field shows the caret, then a grey prompt in `--ink-3` italic serif: Ask anything, like "…". The first
  keystroke clears it; it returns when the field is emptied. The resting header field keeps "Search books and people".
- The quoted example changes every 5s, in this order: starting a nonprofit, I hate pitching, how do I leave pre-med?,
  alumni in law, grant writing, taking a year off, first in my family, robotics in Cleveland.
- The swap: the old example rises 6px and fades in 200ms, and the new one rises in over 240ms. "Ask anything, like"
  never moves. The swap pauses while the field has text or the tab is hidden. With reduced motion it is a 150ms
  cross-fade in place.
- Screen readers get the accessible name "Ask anything"; the rotating example is `aria-hidden`.
- Each example must find at least one shelved book and be at most 24 characters long, so it fits a phone. Keep the
  list in config, and drop any example whose search returns nothing.

**3. The hand** (`SearchHand` 1–2, `SearchMain`)
- Nine books are fanned up from the bottom edge.
  - Cover width W is 300 on desktop and 196 on a phone.
  - Out from the middle, the slots scale 1, .96, .92, .88, .85, sit at x 0, 250, 392, 522, 642 (×W/300) and show
    .92, .85, .78, .71, .65 of their height.
  - Every book turns about one point 1900×W/300 below the bottom edge, under a 4° camera tilt.
  - The best fit is in the middle, on top; each outer book tucks under the one inside it. Each step out adds .04 dot
    tone.
- Before typing, the hand shows the library's first books.
- Each key re-ranks from the instant word match over every book's chapters (about 1ms, no AI). Books slide along the
  fan in 260ms, never across it; a book leaving drops by 42% of its height under tone in 200ms.
- Threads: up to four of the catalogue's shelves and moments found in the books on screen, shown under the field once
  a word is complete (160ms fade). Tapping one adds it to the field as a token and filters by it.
- Phone: the hand is held in the middle of the screen. It keeps its size when the keyboard comes up, and rises so the
  front book stays whole above the keyboard.

**4. The Librarian's pick** (`SearchHand` 3)
- About 1.2s after the last key, the Librarian decides. The field ends in the spectacles and three dots breathing at
  900ms a breath. Typing again stops it.
- At about 1.6s (3s at worst), the best fit lifts out of its place in the hand and turns square to you. Its page slides
  out from under its right edge. The hand glides left and down on the same curve, at .08 tone.
  - Pick: 520ms on a spring, with 8px of overshoot.
  - Page: follows 120ms behind, eased, with no overshoot.
- Usually one pick, never more than three.
- Desktop: the cover is 300 wide; the page is 470 wide, 48px shorter than the cover, and tucks 16px under it.
- The page, top to bottom:
  - the Librarian's line: spectacles, italic serif 26;
  - a rule;
  - the author's own sentence: serif 20;
  - the chapter reference: display caps 11, `--ink-2`;
  - the one red button, "Open *Name*'s book", with pager dots when there is more than one pick.
  Book and page share one dot shadow, 10px down and right.
- Phone: the books stand in one line across the top. The front book, 170 wide, is whole; its neighbours sit behind
  the page under a paper wash with dots. The page is full width below, with a full-width button and centred dots.

**5. Hover: onto the shelf** (`SearchHand` 4)
- Moving the pointer onto the hand floats the books up onto a ledge, in the same order. The ledge is a 14px ink bar
  with a 45° hatch fading beneath it.
- The book under the pointer opens the same page beside it; the books after it move along to make room. Arrows sit
  below the ledge on the right, and the wheel or trackpad also moves along.
- Timing: 460ms, the middle book first, the rest 30ms apart outwards, each landing with 4px of overshoot. Moving off
  settles them back into the hand the same way.
- Phone: the line of books is the shelf; a swipe or the arrows bring the next book to the front with its page.

**6. The question** (`SearchBar` 4–8, `SearchHeader` 4)
- When the matching set splits, a panel unfolds from the field's bottom edge, at the field's width (320ms; the
  choices follow 40ms apart). The question carries the spectacles. The hand behind it takes .16 tone. Esc closes the
  panel and keeps the text.
- **The choices come from the shelf.**
  - Each answer is one group of the matching books, grouped by what their chapters are about.
  - Every answer has at least one book behind it, and its words come from those chapters.
  - If the books don't split into distinct groups, no question is asked.
  - Never offer a topic the library has no book for.
- Choices: rows 52px high with an equal 2px ink line on every side and a number key (1–4). The last row, "Something
  else", turns into a field in place. A chosen row fills with `--paper-sunk` and its number fills with ink. There are
  no counts.
- Scale: a slider.
  - The 14px channel runs edge to edge: white, with an ink line, filled with ink up to the choice.
  - Each answer has a notch. The end labels sit flush with the ends; the ones between are centred on their notches.
  - The thumb is a box 45×35 (40×30 on a phone): white face, heavy ink line, two grip lines and a dot shadow offset
    5px, drawn in whole dots.
  - Drag, a tap on a notch, or the arrow keys move it. It snaps in 180ms on a light spring.
- Choose any: answers toggle (120ms, ink fill and a check), then Done. Nothing re-deals until Done.
- Answered:
  - The answer folds into a token in the field (280ms), the panel closes and the hand re-deals. The picks follow
    1.6s later.
  - A token's × takes the answer out again.
- Two picks: the second rises 70px higher in the hand, closed, 160ms after the first. Clicking it swaps the two along
  one arc. On a phone the page shows two dots, and a swipe turns to the second pick.
- Nothing fits: the Librarian says so plainly and offers nearby words to try.

**7. Motion, everywhere**
- Every book keeps its identity from state to state: it travels from where it was to where it goes, and never fades
  out in one place and in at another.
  - Build books as shared elements: measure the first and last place, then animate the difference.
  - Animate transforms and opacity only, at 60fps.
- Travel: one arc per book, `cubic-bezier(.2,.8,.2,1)`, 380–520ms by distance.
- Arrive: books land on a spring (stiffness 260, damping 22), with 4–8px of overshoot, settled within 200ms. Text,
  pages, panels and the field never overshoot.
- 2 → 3: the pick rises from its own place in the hand as the hand glides beneath it on the same curve. There is no
  jump and no re-layout.
- Reduced motion: books cross-fade to their places in 150ms, with no travel, turn or overshoot.

**8. Kept from the system**
- Red is only on the open page's button.
- Shade is dot tone, never blur.
- No counts, scores or popularity, not even how many books are left.
- The spectacles mark the Librarian's words only.
- The member's own book never appears in search.
- A checkout reached from search opens an empty reader card; "Help me write it" starts from the search (decided
  2026-12-06).

### Open browsing (canvas page "Open library", board `OpenLibrary`, 2026-12-06, Trove UI; approved by Josef 2026-12-06; built: `web/src/features/discovery/FrontDesk.tsx` has the five shelf-block states, the shelf and books are open to visitors, and a visitor's search is `SearchVisitorA`)

The library opens to visitors: they can browse the shelf and open books. An account is needed to search and to
check a book out. Every state is drawn at 1440 and at 402. Search itself is left for a separate Librarian design.

- **The shelf block: one per member, by state.** It sits under the hero at full width. Its states:
  - Create your own book: an empty book drawn in a dashed line.
  - Continue the interview: the approved pen block.
  - Finish and shelve: your cover.
  - Your book: as approved.
  - Put it back: your cover under a paper wash in dot tone.

  The desktop block ends in a white button. On the phone, every state ends in the square arrow and the whole
  block is the tap. Signed out, there is no block.
- **The top bar, signed out (Josef, 2026-12-06):** the search field and a white "Join" only; "Sign in" lives on
  the Join page. The field opens the search layer with a Join panel: caption "Search", one serif line, a red
  "Join". After joining from that panel you land back in search, with the field focused (Josef, 2026-12-06).
- **The hero is "The Librarian's pick" until your book is on the shelf.** For signed-out visitors it is a sample
  (Josef, 2026-12-06): a different shelved book on each visit, chosen without an AI call. Its line is a quote from
  that book's own chapters, not a blurb.
- **Joining from a checkout:**
  - Phone: a sheet over the open book.
  - Desktop: the join page, with the requested book standing on the stage's ledge.
  - The book also heads the code step, and you land on that checkout afterwards.
- **The reader card is the note (Josef, 2026-12-06):** one card per checkout, written to the author. There is
  no separate note field. A checkout of another book starts with an empty card, and the card is edited nowhere
  else.
  - Card: white, with a 2px ink line.
  - Head: the caption in display caps and your name in serif.
  - Body: ruled serif lines you write on directly. The placeholder reads "Your note to Maya. Who you are, and
    what you're trying to figure out.", with the author's first name set upright in ink.
  - Sunk foot: "Help me write it".
  - The Librarian's help is one question inside the card. It drafts the card only from your answer.
  - The author sees the card, with "Their book" under it when you have one.

### Build handoff: the Trove brand, manga lettering (canvas page "Brand", board `Brand`; approved by Josef 2026-12-05; built 2026-12-05 in `98637cff`, `web/src/ui/brand/`)

The new logo and marketing identity. They replace the tilted ink square and the Barlow caps wordmark.

**Files**
- `docs/design/brand/assets/`: the SVGs to ship, with the colour tokens already resolved.
- `docs/design/brand/source/`: what generates them. Run `uv run --no-project --with shapely python export.py`
  there to regenerate the SVGs.
  - `lettering.py` holds the letters and every rule below.
  - `extrude.py` holds the extrusion geometry.
- The board's HTML is in `docs/design/shelf/project/Brand.dc.html`.
- The reasons behind each choice are in `decisions.md` (2026-12-05, brand).

**The wordmark**
- **Letters:** TROVE drawn as paths, not typed. These are round 3's letter shapes, set at a 7-unit gap and leaning
  `skewX(-7)`.
- **Colour:** paper letters with one ink line of one weight (3.4 units on a 100-unit cap height).
- **Depth:** an open block extrusion down-right (6, 7 units before the lean).
  - Painted back to front: the back face, then the side faces that turn toward the viewer, then the front face.
  - Fold lines show only where a side turns at a sharp corner. Curves stay one surface.
  - The front face's outline sits outside the face, so sharp creases end in a clean point.
  - Each letter's depth tucks behind the next letter's face. There are no gaps or cuts.
- **Tone:** screentone (ink dots) rises from the foot on the front face only. The depth stays open paper.
- **On black:** a paper keyline wraps the letters and the depth as one silhouette.
- **Variants:**
  | Variant | Treatment | File |
  |---|---|---|
  | Hero, 60px tall and up | open depth, tone | `wordmark.svg`, `wordmark-on-ink.svg` |
  | Top bar, 44px tall | solid ink depth, tone on a coarser screen (pitch 9) so the dots stay dots | `wordmark-bar.svg` |
  | Footers and small uses, under 44px | solid ink depth, no tone | `wordmark-small.svg`, `wordmark-small-on-ink.svg` |

**The mark** (favicon, app icon, anywhere the word won't fit): the lettered T.
| Size | Treatment | File |
|---|---|---|
| 60px and up | open depth and tone | `mark.svg`, `mark-on-ink.svg` |
| 20–59px | solid ink depth, no tone | `mark-small.svg` |
| 16px | a plain solid leaning T | `favicon.svg` |

- **App icon:** a paper tile with `mark.svg`, or an ink tile with `mark-on-ink.svg`.

**Where it goes in the app**
- `web/public/favicon.svg`: replace it with `favicon.svg`.
- The `.wordmark` links:
  - in `web/src/ui/AppShell.tsx`, the top bar: `wordmark-bar.svg`;
  - in `web/src/features/auth/AuthLayout.tsx`: the hero or top-bar wordmark, matching its size;
  - in `web/src/features/interview/InterviewFrame.tsx` (both bars): `wordmark-bar.svg`.
  - Keep `aria-label="Trove home"` on each link.
- `web/src/ui/Loading.css`: the slow-load placeholder used the ink square. It becomes `mark.svg`.
- Use the SVGs as `<img>` or CSS backgrounds. Their pattern and mask ids aren't unique, so two inline copies on one
  page would clash.

**Marketing** (posters, square posts, stories)
- Ink panels with a real cover inside the Librarian's burst.
- Barlow 800 caps headlines, an italic serif line, and the wordmark on ink in the footer.
- Shown on the board: a poster at 420×594, a post at 400×400 and a story at 300×534. The copy says only what Trove
  does.
- The burst is drawn as tapered vector wedges (`burst()` in `lettering.py`; `burst-poster.svg` is the poster's),
  never a `repeating-conic-gradient`. A conic gradient breaks into dashes when scaled down, and the wedges stay
  smooth.
  - Each wedge starts at its own radius, so the centre opens as a soft tunnel.
  - There are 50 to 56 wedges at 78% white, fading out before the headline.

**Rules**
- The brand is ink only. Red stays the one action and never appears in the logo.
- Don't re-type the wordmark in a font, and don't add a blur or a shadow to it.
- The shelf hero bursts in the approved mocks still use the conic gradient. They can move to wedges if the same
  pixelation shows on screen.

### Build handoff: Trove on a phone and desktop (approved by Josef 2026-12-05; built 2026-12-05, merged in `dd926e31`; the notebook peek was later removed on purpose)

Josef approved everything on canvas page "Trove on a phone" on 2026-12-05, and it is ready to build:
- the boards MobileRedesign, DesktopFromPhone and ShelfBlocks;
- the lighter scrim.

The specs are the three entries below this one ("Shelf blocks", "Desktop, from the phone redesign" and "Trove on a
phone"), plus the fixed-tier scrim rule. The boards' HTML is in `docs/design/shelf/project/`, and the decisions,
newest first, are in `decisions.md` (2026-12-05).

What to build, by area:

1. **The scrim, sitewide** (fixed tier, `tokens.css` `.scrim`).
   - Behind the reader, sheets, the phone menu and dialogs: a paper wash at 76% with ink dots at 34% over it.
   - It replaces the darker dot shade and the 94% ink backdrop. Never blur.
2. **The shelf's first screen** (`web/src/features/discovery/ShelfPage.*`, `FrontDesk.tsx`).
   - Desktop: the 300px hero with the tunnel burst centred on the book.
   - Under the hero, the two approved blocks on one line, 92px tall: "Your book" with the cover on screentone and the
     square arrow, and "Your interview" with the tilted pen and a white "Continue the interview" button.
   - The shelf arrows stay at the right end of the rule.
   - Phone: the hero grid (words left, the 84px-tall cover right, no taller than the caption and title) with the bold
     streaks centred on the cover and fading by 76px. Then the reason with no rule above it, the full-width red button, the 76px "Your book" block, and the
     first shelf on the first screen.
   - Covers are lettered in their art's `coverInk` everywhere (no knockout on watercolour).
3. **The reader** (`BookReader.*`).
   - Desktop: "Ask to check out" under the left page's content, and peeled corners on both pages. The spread keeps
     today's spine tabs, inner rule and dot shade at the fold.
   - Phone, under 720px: the full-screen reader, the floating red button over every page with no bar, the pager that
     follows the finger, and the open motion and its close, as specified (cover reshapes to the page's exact
     rectangle, then swings). Chapter pages carry their text; see open question 1.
4. **My book** (`web/src/features/book/`).
   - The chapter text field grows with its content, on both widths.
   - Phone: one page at a time, with sticky tabs (Cover, Contents, 1…n, Back cover). The cover chooser is a bottom
     sheet.
5. **Messages** (`web/src/features/messaging/`).
   - Desktop chat: the sunk 380px rail with the book and the meeting, one 760px column opening at the newest message,
     and the composer pinned to the foot.
   - The composer field is the search field (44px, `--r`) on both widths.
   - Phone: a 62px header and the composer on the keyboard.
6. **The phone shell** (`web/src/ui/` app shell).
   - The top bar holds the wordmark, search and ☰. There is no tab bar.
   - The ☰ panel drops from the top over the scrim.
7. **Interview and join on a phone.**
   - The notebook peek, and the half sheet while the Librarian writes (`web/src/features/interview/`).
   - The sticky 132px mini cover while the member types their name (`web/src/features/auth/`).

Open, not decided by this approval:
1. **Chapter text for readers.** The boards show it. `trove.md` says title and summary only. This needs Josef's
   explicit yes before building the text.
2. **When each shelf block shows.** It depends on whether the member has a book and on the interview state
   (`useRecommendation` already knows `continue_interview`). This was not drawn for every state; ask before deciding.
3. **An interview block on the phone.** It is not drawn and was not decided; the phone shows "Your book" only.
4. **Sign in and join, unified** (board AuthUnify, canvas page "Sign in and join") is a separate page and is not part
   of this approval.

### Shelf blocks: "Your book" and "Your interview" (ShelfBlocks, 2026-12-05, Trove UI; approved by Josef 2026-12-05)

Canvas page "Trove on a phone", board ShelfBlocks. The two blocks under the shelf's hero, drawn from Trove's own parts.

- **Both blocks.**
  - Size and frame: white, a 2px ink line, `--r` radius, no shadow. 92px tall on desktop, 76px on a phone.
  - A screentone ground on the left: `--ink` dots (0.8px on a 5px grid), 300px wide (200px on a phone), masked from
    solid at 30% to clear at its right edge.
  - The graphic sits on the dots. The words sit on a white chip (4px 10px 4px 8px padding) so they never sit on dots.
  - The words are an eyebrow in display caps (12px, `.16em`, `--ink-2`) over a serif name (600, 22px; 18px on a
    phone).
- **Your book.**
  - The member's own cover at 42px wide (34px on a phone), with no lettering at that size and no spine line.
  - Eyebrow "Your book", the book's title.
  - The square 40px arrow button (2px ink, `--r`) at the right opens My book.
- **Your interview.**
  - A fountain-pen nib tilted 32°, drawn in the cover's own edge weight: about a 3px ink line, rounded joins.
  - The nib is a white body and a solid ink barrel with 3px rounded corners. Its one breather hole is a solid ink
    dot. No slit and no shoulder line (Josef: less detail).
  - Eyebrow "Waiting for you", name "Your interview".
  - A white secondary "Continue the interview" button at the right (red stays the hero's).

### Desktop, from the phone redesign (DesktopFromPhone, 2026-12-05, Trove UI; approved by Josef 2026-12-05)

Canvas page "Trove on a phone", board beside the phone one. These phone patterns also apply on desktop:

- **Chat layout on desktop** (at Josef's ask; refined at his second ask, 2026-12-05).
  - Under the nav, a 2px rule. A 380px rail in `--paper-sunk` on the left, right-ruled: back to Checkouts (display
    caps link), the cover (96px) beside "Checking out", the title and "by" the author; under a 2px rule, "Meeting",
    the time in serif, and "Change time".
  - The conversation sits in one 760px column, centred in the rest: an 84px header (the other member's initial in
    an ink square, their name in serif 23px, the book title in caps) over a 2px rule; the day as a thin `--rule`
    line with its date in the middle; bubbles at most 520px wide, opening at the newest.
  - The composer bar is pinned to the foot (88px, 2px rule above), on the same column: **the field is the search
    field** (44px, `--r` radius, white, 2px ink line, 15px sans) with Send (44px) beside it. The phone composer uses
    the same `--r` radius, not a pill.
- **Compact shelf hero.** The hero is 300px tall: the caption, title (Barlow 800, 46px), author, reason and the red
  button on the left; the 150px cover centred in the right 440px.
  - **The burst is a tunnel** (Josef, 2026-12-05: no sharp circle; closer to today's tunnel fade). Today's rays, a
    long one (.8°) and a short one (.5°) every 10°, converge on the book's centre (`calc(100% - 220px) 50%`). A
    radial mask fades them softly into a dark hole: transparent at 70px, full at 260px, held to 320px, gone by
    420px. So there is no hard ring round the book, and the rays fade out again before the words.
  - **Under it, the two approved shelf blocks on one line** (see "Shelf blocks" below), each half the width, 92px
    tall: "Your book" on the left and "Your interview" on the right. Red stays the hero's.
  - The shelf's arrows stay at the right end of its rule, as today.
  - The first shelf's covers sit fully above the fold at 1440×900.
- **Reader's button and corners as today.** "Ask to check out" sits under the content of the left page (the blurb,
  or the contents list). A peeled corner sits at the foot of the right page, and of the left page whenever there is
  a page to go back to.
  The spread keeps today's book: the 2px inner rule inside the board's edge, the spine's two tabs at the top and
  foot of the fold, and dot shade either side of the fold line.
- **Chapter page with its text.** Number (60px), title (30px), the summary as standfirst over a 2px rule, then the
  text at 16.5px/1.58. This is the same product question as on the phone.
- **Growing text field in My book.** The chapter text field grows to its content; the page scrolls.

Phone-only, not carried over:
- the ☰ menu (desktop keeps the nav row);
- the full-screen reader and the bottom sheet;
- the notebook peek;
- the sticky join cover.

### Trove on a phone (MobileRedesign, 2026-12-05, Trove UI; approved by Josef 2026-12-05)

From Quality's mobile audit (`docs/qa/mobile-audit.md`, C1, C2, M1–M3, M7, m2, m3). Canvas page "Trove on a phone".
On a phone, these patterns win over matching desktop ones.

- **Full-screen reader.** Under 720px an open book takes the whole screen. The app's top bar is hidden, and there is
  no inset card.
  - The top row (52px) has close (×, 44px), page marks and Contents. Page marks are 16×3px dashes in `--rule`; the
    current one is 26px wide in `--ink`.
  - The title page carries the cover's page art at its foot. The art clears to paper at the top, where the title sits,
    and its last 112px fade back to paper at the foot (Josef, 2026-12-06), so the paper Safari leaves under its
    floating toolbar (iOS 26) reads as a margin, not as the art cut off.
- **Floating check-out button.** "Ask to check out" floats over the foot of every reader page (Josef, 2026-12-05).
  It is a full-width red button, sitting on the art or the text, with no bar or rule under it.
  Text pages end 120px above the foot, so the last line clears it. It stays the screen's one red thing.
- **A menu at the top, no tab bar** (Josef, 2026-12-05). On a phone the top bar holds the wordmark, search and ☰
  (44px each); there is no tab bar.
  - ☰ drops a panel from under the status bar, with a 3px bottom rule, over a dot-tone shade. ☰ turns to ×.
  - The four places in Barlow 800, 27px caps, 58px rows. The current one has a 6px ink bar on its left and
    `--paper-sunk` behind it.
  - Under a 2px rule: the member (avatar and name), then Settings and Sign out in 17px sans.
- **The phone open.** About 0.7s in all, one unbroken motion (Josef, 2026-12-05: the turning lid must never be a
  different size from the page under it):
  - lift, 90ms;
  - fly and reshape, 240ms, `cubic-bezier(.25,.75,.25,1)`: the cover grows from the tapped cover's rectangle to the
    page's exact rectangle (edge to edge, under the status bar), while the shelf fades to paper. Left, top, width
    and height animate together; the art is re-cropped (object-fit cover, held at its foot), never stretched; the
    lettering is sized to the leaf's width;
  - the leaf swings 0 → −100° on the page's left edge (perspective 1400px, centred), 420ms,
    `cubic-bezier(.45,0,.2,1)`, starting 50ms before the reshape ends so nothing stops. A dot-tone layer on its face
    goes 0 → 70% as it turns from the light. The top row and the button come in over its last 200ms. The title
    page's scene sits where the cover's was.

  Closing runs this backwards: tap × or pull the page down past 120px, and it flies home to its slot in 360ms. With
  reduced motion, open, turn and close are each a 150ms cross-fade.
- **Pager.** A page follows the finger 1:1, and the pages slide with no curl.
  - Release past 33% of the width, or flick faster than 0.3px/ms, and the turn completes in 220ms. Otherwise the page
    springs back in 180ms.
  - A dot band (`--dots`, opacity .6, 12px) shades the seam.
  - A vertical scroll inside a page never turns it.
- **Chapter page.** Number (Barlow 800, 76px), title (serif 30px), the summary as an italic standfirst over a 2px
  rule, then the text in 18px/1.62 serif. The next chapter's title ends the page. Whether readers see the chapter
  text is a product question waiting for Josef.
- **My book, one page at a time.** Tabs: Cover, Contents, 1…n, Back cover, 46px.
  - When the page scrolls, the tabs stick under the status bar.
  - Text fields grow with their content and never scroll inside themselves.
  - The pen (a 44px round button) sits on the cover's lower-right corner.
- **Bottom sheet.** It rises from below with a 3px top rule, a 14px top radius and a 44×5 grab handle.
  - The page behind it gets the scrim: a paper wash with soft ink dots, lighter, never darker, never blur.
  - It closes on a tap on the shade, a drag down or ×.
  - The cover chooser is one: three columns of designs with the member's title lettered on each, the current one
    ringed (3px outline, 4px offset), the rest dimmed as in D2.
- **Compact shelf hero** (redrawn 2026-12-05). The hero is a grid: words on the left (`1fr`), the cover on the right
  (a 104px column). The words are the caption, title (26px) and author.
  - The cover is 58 x 84, its top level with the caption's, so it is no taller than the caption and a two-line title
    (Josef, 2026-12-06). The grid is as tall as the words, with no black gap under them.
  - Under both: the reason across the full width (no rule above it), then the full-width red button.
  - **Streaks** (Josef, 2026-12-05). Bold rays (2.4° every 10°) are centred on the cover's centre and drawn on the
    hero's whole black block, not boxed into a panel.
  - A radial mask keeps them full to 40px from the centre, at 35% by 58px, and gone by 76px. They show just past
    the cover's edges and never reach the words.
  - "Your book" is the approved shelf block (see "Shelf blocks" below) at 76px tall.
  - The phone has no interview block.
  - The first shelf (124px covers) shows on the first screen.
- **Chat layout.** A conversation opens at its newest message.
  - Header (62px): back, the other member's name, the book's title in caps on one line.
  - Bubbles have a 16px radius and a 2px ink border, with a 4px corner on the sender's side. Yours sit right on
    `--paper-sunk`, theirs left on white.
  - The composer (a field with the search field's `--r` radius, and a red Send) rides on the keyboard.
- **Sticky mini cover (join).** While the member types their name, the join band shrinks to the book alone (132px)
  on its ledge, held under the top bar, so the name letters onto the cover in view.
- **Notebook peek (interview).**
  - While the question is read, a peek docks to the screen's foot: the newest note in full, the one before it at
    .55.
  - While the keyboard is up, the peek steps aside.
  - After each Send, the notebook rises to half the screen (a bottom sheet) while the Librarian writes, about 2s,
    then settles.

### Build handoff: My book D2, the shelf's book opened to you (MyBookD2, approved by Josef 2026-11-23; built 2026-11-24, `web/src/features/book/`)

The task: write and look after your own book where readers see it. Source of truth for pixels:
`docs/design/shelf/project/MyBookD2.dc.html` (canvas page "My book", board "My book · D, the shelf's book"). It
replaces today's `MyBookPage` look and the "Editing your own book" entry below wherever they differ. The art
clips and their timings are in `ui/art/bookArt.ts` already.

**Page.** The shelf's top bar, unchanged. Content 1192px wide, padding 28px top, 96px bottom. A head row
(`display:flex; gap:18px; margin:12px 0 30px`): "My book" in Newsreader 600 48px, then the shelf switch at the far
right. No status caption beside the title: the switch says it.

**The shelf switch.** A `role="switch"` button, `aria-checked` true while the book is on the shelf; label "On the
shelf" in display caps 600 14px, `letter-spacing:.14em`, 12px gap, 44px tall target. The track is 52 x 28 with a
2px ink line on white; the knob 18 x 18 ink, 3px in from the left. On: track ink, knob white at the right. Turning it
off takes the book off the shelf at once (no dialog, no confirm line); turning it on puts it back. Phone: track
44 x 24, knob 14, label 12px.

**The book.** The reader's open book exactly (`BookReader.css`, "Handoff: the open book" above), at the same size
and in the same type, with the art behind the left page: 1180 x 724; pages 570 x 684 on `--paper`, 2px ink, 1px at
the gutter; page padding 84px 56px 0 64px (left), 84px 64px 0 56px (right); the 18px gutter dot shade. Heads:
the left page's is empty (there is nothing to close); the right page's holds the tabs Contents, 1, 2, …, Back cover
(display caps 14px, 40px tall, the current one with a 3px ink underline bar, others `--ink-2`). The lifted
corners turn pages as in the reader.

- **Fields by default, on one edge.** On your own copy the title, the back cover, and each chapter's title and text
  are fields from the start (no Edit, no pens per field): white, 2px ink line, no radius, `padding:7px 12px 9px`,
  in the type of what they hold (title Newsreader 600 42px, chapter title 600 38px, text Newsreader 17px/1.6),
  growing with their content (`field-sizing:content`). Focus: a 3px ink outline, 2px offset. The byline ("by <full
  name>", Plex 600 13px caps, `--ink-2`) sits 12px under the title field, 14px in. The left page starts at 64px
  when it holds fields.
- **Autosave.** Every field saves a moment after typing stops (about 600ms) and on blur. There is no Save, Cancel,
  Undo or "go back to the last version" anywhere on My book. A save that fails says so in one `.message` line under
  that field and keeps the text; it retries on the next pause.
- **Contents.** Rows as the reader's: number (display 700 22px), title (Newsreader 600 21px), `›`, and the one-line
  summary under the title (Plex 14px, `--ink-2`, clamped to two lines), `padding:16px 10px 16px 12px`, columns
  `40px 1fr 24px`. **No dotted rules between rows** and **no underline on hover**: hover only shades the row
  `--paper-sunk`. The back cover is the last row, after the chapters, in italics with no number.
- **A chapter.** Left page the compact contents (17px titles, no summaries, the current one reversed in ink). Right
  page: the number (display 800, 96px), then the chapter title field, then the text field, which fills the rest of
  the page and scrolls inside itself (`field-sizing:fixed; overflow-y:auto; white-space:pre-wrap`). "Remove this
  chapter" (quiet) at the foot, asking in place as today. No "What you said", no quotes, no Rewrite chapter.
- **The back cover** opens like a chapter: one text field, no number, no title, and it cannot be removed. It is no
  longer on the title page.
- **The design pen.** One 44px square pen button (2px ink line, white; ink with white icon on hover) at the left
  page's foot, 18px from its left and bottom edges, over the art. `aria-label` "Change the design".

**The Librarian block, under the book.** One black block (`--ink`, white text), 56px below the book,
`padding:34px 40px 36px`, two columns `minmax(0,1fr) auto`, gap 48px: a white `.caption` "The Librarian", the next
question it will ask in Newsreader italic 500 32px/1.2 (at most 640px), and on the right "Continue with the
Librarian" (the page's one red button). With a round already open the button reads "Continue adding to your book".
With no round open there is no question yet, so the line reads "There's more to your story." in the same type
(Josef, 2026-11-24).

**Changing the design.**

1. The pen closes the book: the cover swings shut about the spine as on the shelf, and the closed book slides left
   and shrinks to 0.8 (about 378 x 550), into a 440px column. The picker opens beside it (64px gap).
2. The picker: "Choose a design" (Newsreader 600 34px), then the two kinds as tabs, "Mosaic" and "Watercolour"
   (display caps 15px, 44px tall, the current with a 3px bar). It opens on the kind the book wears now, with its ten
   designs and the current one marked. There is no screen before it to choose the kind.
3. The designs: a 5-column grid (gap 16px 18px), each your own book's cover with your title and name at 0.56 of
   the shelf size. **No names or descriptions under them**: the art speaks for itself. The unchosen ones sit back:
   `opacity:.5; filter:saturate(.45); transform:scale(.92)`. The chosen one: full opacity and colour,
   `scale(1.06)`, no box around it. The change between them is 0.2s.
4. **Choosing paints in.** The closed book's current art fades back to plain paper (0.4s), then the new cover's
   quick clip plays in place on the closed book (about 4s; a watercolour paints itself in, a Mosaic cover builds
   from the bottom up). The book does not rotate. A newer choice during a clip starts over from paper. Reduced
   motion: the cover simply swaps.
5. "Use this design" (red) keeps it and opens the book again with the new scene on the title page; "Back to my
   book" (quiet) opens it again unchanged. The choice is stored on the book (`design`, PATCH /books/me), and every
   screen draws it; a book with none keeps the art its id gives it.

**Names.** The pixel-band style is "Mosaic" wherever its name shows (it was Strata). Code names can stay.

**Removed from My book.** The question from a reading (take it out of the code), the next-questions list (sparks),
Undo changes, What you said, the Take off the shelf link (now the switch), and Rewrite chapter and Rewrite back
cover.

**Everywhere, the shelf's reader included.** A chapter title in any contents list never underlines on hover
(`BookReader.css` `.br-toc button:hover .br-toc-title` loses its underline; the row shade stays), and the reader's
contents drop their dotted rules (`border-top/bottom: 2.5px dotted`) to match.

**Phone (board's phone frame).** One page at a time, as the reader does on a phone: the title page with its fields
and the design pen (14px in from the foot corner; the page keeps 210px under its fields for the art), the contents,
then the Librarian block at full width with its button full width. Gutter 16px, "My book" 34px, the switch beside
it. The contents drop their own heading (the tabs above say Contents) and the rows sit on the page's text edge:
padding 66px 18px 12px, columns `24px 1fr 12px`, gap 10px, row padding 13px 0, titles 18px, summaries 13.5px.
The picker on a phone is not drawn: proposed, a sheet from below (3 columns of designs) over the closed book.

**Not decided here (product, ask Josef):** what My book shows for a member with no book yet, and whether the
avatar should open My book with the My book tab dropped from the nav and Settings moved under the book (Josef
raised it on 2026-11-23; not drawn or approved yet).

### Build handoff: joining, confirming and signing in (StartJoin, approved by Josef 2026-11-24; built 2026-11-24, `web/src/features/auth/`; revised by the AuthUp handoff above)

The task: join, confirm your email or sign in, on a desktop screen, with the book you are about to write in view.
Source of truth: `docs/design/shelf/project/StartJoin.dc.html` (canvas page "Getting started"). It replaces the
card on dots in "Signed-out pages" below at 960px and up; phones keep that entry except where noted.

**Top bar.** 72px, paper, a 2px ink rule under it, 44px side padding: the wordmark, and at the right one link to
the other page ("Sign in" / "Create an account"), display caps 700 15px, `letter-spacing:.14em`, ink, underlined
2px at 5px offset. It isn't repeated under the form.

**Two halves.** A grid `minmax(0,1fr) 560px` filling the window under the bar (728px on the board).

- **Left: the book.** The dot ground (`radial-gradient(circle, var(--ink) 1.3px, transparent 1.7px) 0 0/6px 6px` on
  `--paper`) with a 3px ink rule on its right. At the top, 56px in, the Librarian's line in a caption box (white,
  3px ink line, `padding:18px 24px 20px`, at most 520px, a hard offset shadow `8px 8px 0 -1px var(--paper), 8px
  8px 0 1px var(--ink)`), in Newsreader italic 500 32px/1.2: "Your next chapter, from someone who lived it."
  (join and confirm). Sign in and the reset have no caption box (Josef, 2026-12-02), except sign in's "Your
  session ended" line when that happened. At the foot, the book standing on a shelf, centred: 351px wide at
  236:344 (30% over the board's 270, Josef 2026-12-02), or less where the half's free height asks, so it always
  stands on the shelf with 32px or more above it (at 1280x720 join's is about 268px, sign in's 325px); on a short
  window the 56px over the caption, the 72px under the shelf and the form's 64px top give way first. White, 3px ink line, radius 3px 6px 6px 3px, the hinge a 3px
  line 6.5% in, a 4px dot shadow 7px down-right, three blank title lines (`--paper-sunk` with a 2px `--rule`
  under, 84%, 100% and 62% wide). The shelf is a 14px ink bar with a 14px diagonal hatch under it
  (`repeating-linear-gradient(135deg, var(--ink) 0 2px, transparent 2px 7px)`), full width, 72px above the foot.
- **Right: the form.** White, `padding:64px 72px 40px`. A `.caption` ("Join", "One more step", "Sign in"), the
  title 16px under it in Newsreader 600 52px ("Join Trove.", "Confirm your email.", "Welcome back."), then the
  form 34px under, fields 20px apart. Fields: label Plex 500 15px, the box 52px tall, 2px ink, white, Plex 17px;
  focus a 3px ink outline at 2px. Hints Plex 13.5px `--ink-2`, unchanged in wording. The red button (at least
  220px) is the only boxed control.

**Join.** First and last name side by side (two columns, 16px gap), then Email with its hint, then Password with
"Show" inside the box at the right (display caps 700 13px, underlined; it toggles to "Hide" and the field to plain
text; `aria-pressed`), "At least 12 characters.", then "Create account".

**Your name on the cover.** The book's author line (display 700, 4.6% of the book's width, caps, `.16em`) shows
"Your name" until a name field has text (since the cover paints itself, in the name's own colour rather than
`--ink-2`, which is too faint over the paint), then fills letter by letter from the two fields as they are
typed: the full name, nothing else. No title on the cover; its art is the painting loop (Motion, below).

**From an invite link.** An invite is the plain sign-up link (Josef, 2026-12-07), so there is no "Invited by" card
and no invite message. An old link that still carries `?invite=` opens the ordinary join page.

**Confirm your email.** The same halves; the book keeps the name. Under the title: "We sent a 6-digit code to
<email>. It works for 15 minutes." (Plex 16px `--ink-2`, the email in ink 600). The code is six boxes, 58 x 70,
2px ink, white, Newsreader 600 34px, 10px apart with an extra 12px after the third. One real input underneath
(`inputmode="numeric"`, `autocomplete="one-time-code"`, maxlength 6); typing moves the focus to
the next box, drawn as one heavier 3px border with no ring outside it (Josef, 2026-12-06), Backspace goes back, a pasted code fills all six. Then "Confirm" (red) and "Send me a new code"
(quiet), and at the foot "Wrong address? Start over" (Plex 14px `--ink-2`, the link in ink).

**Sign in.** The same halves, the book with its title and no name. Email, Password with Show, then "Sign in" and
the quiet "Forgot your password?" beside it.

**Resetting a password** (approved by Josef 2026-11-24; `ResetPasswordPage.tsx`, at `/reset-password`, which the
reset email links to with `?email=`). The same halves and line as sign in, caption "Sign in", title "Reset your
password.": the email and "Send me a code"; then "If <email> has a Trove account, we sent it a 6-digit code. It works
for 15 minutes." (the same whether or not it has one; from the email's link, "Enter the 6-digit code we emailed to
<email>."), the six code boxes, "New password" with Show and "At least 12 characters.", "Reset password" (red) and
"Send me a new code" (quiet), and "Wrong address? Start over" at the foot. A reset signs every session out, so the
page signs in with the new password and goes to the shelf (an unconfirmed student goes to confirm their email).

**The title on the cover.** Every book here carries the working title "What Only You Know", lettered as the shelf's
covers are (Barlow 800 caps at 16.5% of the book's width, line-height .92, balanced), top left, with the name 5% under
it on join and confirm. Over the dark paint of mesa, city and lighthouse at dusk (in their loops from about 1 s to
21 s, and on their stills) the title takes the cover's own light ink and the name sits on a white knockout, as on a
Mosaic cover; everywhere else both are in ink. Measured on every loop's frames, the darkest 5% behind each: 4.9:1 or
more on the seven other covers all the way through, and on the three dark ones at rest. On those three, for about a
second and a half as the dark sky lands and as it lifts, the title's ground is half dark and half paper and neither
colour holds (it dips to about 2:1); the switch falls at the crossover to keep that short. The name, on its knockout,
holds throughout.

**Motion: the blank book paints itself** (board StartPaint, approved by Josef 2026-11-23; built 2026-12-02,
`PaintingCover.tsx`). On join, confirm, sign in and the password reset, the white cover plays a watercolour's slow
`loop` clip (25 s: it paints in, rests, washes back to paper) full-bleed under the hinge line and the name, which stays
in ink at the top left. When one ends the next begins: all ten watercolours in a shuffled order with no repeats, and
a new round never opens on the cover that just played. The blank title lines go. Only watercolour plays here. One
clip loads at a time; the next is fetched 4 s into the current one. Reduced motion: no video, one finished cover. The
phone book is 150px wide, as on the board's phone frame.

**Phone.** The book on a short dot band at the top (the caption box 16px in, 12px 16px 14px padding, 21px type;
the book smaller, on the shelf bar 28px above the band's foot, the band's foot a 3px ink rule), then the form full
width under it (`padding:26px 18px 40px`, title 38px, names stacked, fields 16px apart, the button full width). The
code boxes are 46 x 58 at 28px, 7px apart, 6px extra after the third. Top bar: the shared `--bar-height` and `--bar-inline` (the wordmark in its one place, 2026-12-08).

### My book's Librarian: the question, and a page to answer on (LibrarianMarkPlaces I; approved by Josef 2026-12-07; built 2026-12-07)

`web/src/features/book/MyBookPage.{tsx,css}`, `LibrarianSpectacles.tsx`. Replaces the black Librarian block.

- **The block:** paper (white), edge `--line-heavy`, radius `--r`; the screentone in from the right, gone by the
  middle (narrower on a phone); the big drawn spectacles (paper face, heavy ink line, depth down-right) on the left.
- **Asking** (on the shelf, or with a round open): "The Librarian asks" and its next question beside the mark, in
  the italic serif. Under the question, in line with it, a white pad: `--line-heavy` edge, `--r` corners, no shadow
  of any kind; the caret already blinking before "Start typing your answer"; red "Answer →" inside, bottom right
  (across the pad on a phone). Answer goes on to the interview at once, which shows its usual wait ("The Librarian is
  thinking…") while the words and the following question are written; never a grey button. An answer that doesn't go
  comes back to the pad with its words and the reason in a plain white error box (no dot tone on the block's tone).
  The pad's words are kept by the page, so a trip to the Design studio keeps them.
  While the question is drawn (a few seconds, first visit after a round), its two lines' places show in dot tone.
- **Other states** (draft, writing, changes waiting, removing, write failed, nothing to ask) keep their line and
  buttons, to the right of the words, in the same block.

### The interview, direction A (InterviewA, InterviewWelcome, InterviewEnd, LibrarianExpressions; approved by Josef 2026-12-07; built 2026-12-07)

`web/src/features/interview/` (`InterviewFrame` `AskFrame`, `Welcome`, `EndOfInterview`), `web/src/ui/Floor.tsx`,
`web/src/ui/rig/`. Replaces the notebook layout ("The question page" and "The Librarian's notebook" below).

- **One screen:** the spectacles (46px; 30px on a phone) and a "Question n" eyebrow at the head of the serif question,
  the answer box standing on the floor, the red pencil only inside the box. No notebook, no quote of the member's
  words. The foot holds Speak, Skip and red Send answer; "Saved" appears quietly. No progress line and no way to
  finish early: the interview ends when the Librarian has enough (Josef, 2026-12-07). Adding to a book has "That's
  enough. Write the changes" (AddingEnough; built 2026-12-07): the Speak button's kind, never red, at the right of the
  head row on a wide screen and full width 12px under the box on a phone, from the API's `can_finish`.
- **The floor (`Floor`):** ink dots (1.1px, 5px apart) rising from the foot of the window, solid for the first 18%,
  fading out by the top of its height (62%; 44% on the welcome). On a phone it stays at 40%, and the reveal's
  cover-coloured dots at 70%, so it never sits behind words or options (Josef, 2026-12-07). Fixed, behind everything. A `halo` colour turns it
  to the cover's colour (used by the reveal and the Design studio).
- **The spectacles are the Librarian (`LibrarianRig`):** one inline SVG of three paths rebuilt each frame from
  springs (a port of `docs/design/librarian-motion/rig.py`). Solid ink, never red; at rest exactly the approved
  glyph. Quiet by default: hello then listening on arrival; a wink on Start; curious while a question types in and
  until the first key; listening afloat (a 4s bob, a blink every 6 to 10s); resting after 15s with nothing typed,
  waking on a key or a click; noted then reading on Send; looking away on Skip; a wink then reading on "That's
  enough" (adding to a book). Below 32px only listen, read, noted and wake play. A hidden tab stops it. Reduced motion: still.
- **Questions type in** at about 40 characters a second; the box waits empty until the question is whole. Sent, the
  question and the words go a shade lighter (`--ink-2`) and the foot shows three dots in place of its buttons.
- **The answer box:** 18px top padding (12px on a phone), line height 1.6; only a marked word's line opens for a red
  pencil note. On a phone with the keyboard up, the floor goes and the screen packs above the keys.
- **The welcome:** the spectacles (150px; 86px on a phone), "The Librarian" (13px; 11px on a phone) 2px under their
  box, which keeps the rig's clear space under the frames, as on the board (Josef, 2026-12-07), then 30px (18px) to the
  one headline, "What you tell me becomes the chapters of your book.", then the setup card on the floor (your place
  at CWRU, a résumé, red Start in its foot). The entrance plays on the first visit only: the rig's `enter`, the words
  fading up from 0.6s over 400ms, the card 120ms later; Start is live at once. A return gets a hello.
- **Welcome back** (coming back to an unfinished interview after an hour or more): the welcome's language with no
  card. The spectacles say hello in place (no entrance), "The Librarian" under them, one headline, "Welcome back.",
  then where they left off in the sans (19px; 16px on a phone), "Last time you were telling me about …", left out when
  there is no topic yet, then the one way back in, red "Back to the question". No "saved" note.
- **At the limit** (`at_limit`: 18 questions with too little for a book; UI Design, 2026-12-07): the ask screen with
  no question waiting. The eyebrow reads "The interview"; the Librarian's line takes the question's place and types in
  as a question does, the spectacles curious once and then listening: "I need a few more moments, in your own words,
  before I can write your book." No box: 42px under the line (24px on a phone) one red "Keep answering" (full width on
  a phone), three white dots in its label's place while the next question comes. The way out is the header's "Leave
  for now". Coming back to it, the line is simply there.
- **The end:** when the Librarian has enough, the question and the box sink 12px and fade (400ms); the floor stays. The
  spectacles glide to the centre and grow to 230px (0.6s ease-out) and write, with "That's enough for a book." (serif,
  50px) under them. The wait is only for the titles, held at least 1.2s. Then the line fades (200ms), the spectacles
  watch, and the book rises in front of them; they fade unseen while it paints in and the floor eases to the cover's
  colour (about 4s). Reduced motion: still spectacles with the line, then the reveal fades in finished.

### The reveal and the Design studio: one watercolour book (StartRevealOne, StartStudio; approved by Josef 2026-12-07; built 2026-12-07)

`web/src/features/interview/BookReveal.{tsx,css}`, `web/src/features/book/studio/` (`Book3D`, `DesignStudio`).
Replaces the shelf of white titles below for the end of the interview, and `DesignPicker` on My book.

- **The 3D book (`Book3D`):** the app's lettered book as the front face of a 340 x 496 book, 44 deep, at `--k`
  (1 on desktop, .88 tablet, .62 phone), turned `rotateY(26deg) rotateX(3deg)` at 1700px perspective. Back in ink,
  page block and top in the paper's ruled tone, and the cover painting wraps round the spine. No drop shadow.
- **The floor, not a halo (InterviewEnd, 2026-12-07):** the ground is the interview's floor (`ui/Floor.tsx`), dots
  rising from the foot of the screen and fading upward, in the cover's own colour (`halo` per design in the
  watercolour `manifest.json`), 9px apart and a little larger than the ink floor's. It runs under the whole page. A
  typed `--halo` property eases to a new design's colour in 1.2s. The ring halo is gone.
- **Motion, one element the whole way:** it rises from below the screen, turning to three-quarters, fully opaque
  (1.2s ease-out, no bounce; at the interview's end it passes in front of the Librarian's spectacles), the clip
  paints the cover in from white, the title fades in, then it floats (10px over 3.6s). It moves between places
  (centre, beside the page, the studio's stage) by transform only, about 0.6s ease-out, while what is beside it
  fades in. A new title crossfades on the same cover (0.4s); a new design goes back to paper, then its clip paints
  it in. Before opening it eases its float and turn to rest (0.45s), and the reader's one opening takes over in the
  same place and size. Reduced motion: fades only.
- **The reveal (RevealPick, 2026-12-07):** the Librarian's spectacles (46px, listening) and "The Librarian" over
  "Here is your book." beside the book; the three titles as compact options, the lead title (`titles[0]`) chosen,
  and a fourth row for a title of the member's own: "My own title" in italic serif on a grey line
  (`color-mix(in srgb, var(--ink) 32%, var(--white))`, not dashed). Choosing it puts the cursor in; the cover
  follows as they type; left empty, the title chosen before stands. Red "Open my book" and beside it "Edit design ✎",
  a white secondary button (the Cover slab and its fan are gone). If the inside isn't written yet the book holds on
  its cover: the titles grey out, the button stays pressed and a white line fills along its foot (by
  time, as the API reports no progress), then it opens into the review. No "Leave for now".
- **The review (frame 5, "The book opens"; replaces StartReveal's review, below):** no line above the book, only
  the wordmark. The book opens onto its title page with the chosen design's scene, and the full contents, back
  cover last. The title and every chapter are fields that save as you type. Red "Put it on the shelf" under the
  book on the right, its right edge flush with the book's right edge (on a phone, the page's); no shadow (Josef,
  2026-12-07). No
  "Leave for now" and no "See the other titles". A visually hidden "Your book" is the page's heading.
- **The Design studio:** the book large on the floor, recoloured by each design tried, beside it "Design studio", Shuffle, every watercolour as the
  member's own cover in a grid that scrolls inside its panel (5 across, 4 on a tablet, one sideways row on a
  phone), the tried one at full colour and stepped forward, the rest sitting back. Red "Use this design" and a
  quiet "Back to your book" (from the reveal) or "Back to my book" (from My book's pen, where Use saves to the
  shelf at once).

### The reveal: titles on a shelf, the book open while it's written, review in the book (StartReveal, 2026-11-24, Trove UI; approved by Josef; the review, frame 6, replaced by StartRevealOne frame 5 on 2026-12-07)

`RevealParts.tsx`, with the book frame from `IntroBook.css`.

- **Titles:** three white books rise onto a shelf, 120ms apart. Each title types onto its cover (24ms a letter), its
  reason fades up under the shelf, and the next book starts 0.7s later. The whole book is the choice (a pressed
  button). The pick lifts 26px in 0.25s, its outline thickens and its bookmark slides in, with "Your pick" over
  its reason. The other two sit back at 92%, half opacity, desaturated, as in the design picker. On a phone each
  book is a row with its reason beside it.
- **The book opens (Josef, 2026-11-24):** after Choose, the other two books slide away (0.32s), then the chosen
  book comes forward and opens as the reader's does: from about the shelf book's size, its right half where the
  book stood, its cover swings open about the spine (850ms on the reader's open ease) while the board's left
  half appears under it. It lands on review, or, if the book isn't written yet, on the open book with the
  writing line until it is; never a blank page. It opens once per pick, never after a reload. Narrower screens
  and reduced motion crossfade.
- **Writing:** the chosen book stays open on screen for the whole wait: its title page, and a contents page of
  blank places.
- **Review (replaced by StartRevealOne frame 5, above):** the same open book. The title is a field from the start,
  with the name under it (the Librarian's sign-off was removed, Josef 2026-12-07). The contents have no dividers, and each entry's text is clamped to two lines. The back cover is the
  last entry, in italics with no number, and has its own tab. A chapter opens to its title and text as fields;
  the back cover opens to one field. Every field saves a moment after typing stops, and on leaving it. Remove
  chapter is on the chapter's own page and asks in place. "Put it on the shelf" (red) and "See the other
  titles" sit under the book. The contents fill row by row as review opens.
- Reduced motion: everything is there at once.

### The interview's first screen: the book introduces it (StartInterview, 2026-11-23, Trove UI; approved by Josef); replaced by direction A's welcome on 2026-12-07

The task: say what the interview is before it starts, without a band or a form. `IntroBook.tsx`.

- The shelf's open book, empty, under the plain top bar (`IvTop`).
- **The title page:** three lines type in, in Newsreader 600 30px, one letter per 24ms with a breath between lines.
  Skip sits where Close sits on the shelf's book. When the lines are done they settle to 22px.
- **The contents page:** three chapter places draw in, a number and two blank lines each, as the second line types.
- **Under the lines:** the member's place at CWRU (Current student, Alumni, I am a founder; no helper lines) and
  one optional résumé line ("A résumé, if you like", Drop a PDF here, Choose a PDF; then the file's name and
  Remove). The résumé goes with Start. Start stays greyed until an affiliation is ticked, with "About 10
  minutes" beside it, and the wait's line takes that place after Start.
- Skip, and reduced motion, open on the end. On a narrower screen the two pages stack.

### The interview opens on question one (StartOpen, 2026-11-23, Trove UI; approved by Josef); replaced by direction A on 2026-12-07

The task: a new interview should feel like the Librarian greeting you, not a form. After Start, the question
screen itself is the welcome.

- **Layout, every question:** the question runs the content's width across the top, at most 980px. The answer
  card and the notebook sit under it, side by side, their tops level.
- **The welcome (option A, Josef 2026-11-23):** page one of the notebook writes only "hello, <first name>." in the
  Librarian's hand (`Notebook` `welcome`), at 0.35 of the notebook's pen pace (Hand `pace`).
- **The question:** it types in at the top at once, beside the hello, one letter per 28ms (`TypedQuestion`). Its
  place is held at its final size from the first letter, so nothing under it moves. Then the keyboard goes to the
  answer, unless the member has already gone somewhere.
- **The notebook is a fixed sheet:** its height comes from the screen, never its content: from where it starts down
  to 44px above the window's foot. The phone's sheet is unchanged.
- **Reduced motion:** everything is there at once. An interview already under way opens without the welcome.
### A book landing on the shelf (2026-11-24, built from board StartReveal step 7, which Josef approved; `web/src/features/interview/ShelfLanding.{tsx,css}`)

The task: the payoff at the end of the interview. The member's book, still white, goes onto the shelf among other
members' books and its cover arrives. Only the shelf is the component; the interview page keeps the Librarian's
line, the words and the buttons.

- **The still frame.** Books stand on one `.ledge`. The member's book is the large book (236 x 344) in the middle,
  pulled slightly forward: it stands 18px proud of its neighbours (17px on a phone). The neighbours are shelf books
  (176 x 257; 141 x 206 on a phone) under a light dot tone of paper dots, never a blur or fade. 48px of room is kept
  above the books, so a lifted book is never cut off. Neighbours past the edges are cut off
  sideways; the page never scrolls sideways.
- **Landing (1.6s).** The closed white book starts where the open book closed, turns to face the member about
  its spine (from 18°, in its first 0.64s) and travels down on one move. Its neighbours slide apart to open its gap (0.9s). It settles on one soft ease-out
  (`cubic-bezier(0.25, 0, 0.1, 1)`), with no bounce and no overshoot. Its dot shadow comes as it touches the shelf.
  Transforms only, as in the open book.
- **The cover arrives (about 4s).** The art's quick clip (`anim` in `ui/art/bookArt.ts`; Josef chose the quick
  timing over the board's 13.5s) plays muted, inline and without controls, exactly where the cover art sits,
  under the title and name. Those are in ink on the white cover and take the cover's own ink as the paint
  reaches them. The clip's last frame is the cover, so on `ended` the still cover takes its place with no jump.
  If the clip can't start within 2.5s, the still cover fades in (480ms) instead.
- **Reduced motion.** A 200ms crossfade to the finished frame, with the still cover.
- **On a phone** the shelf books keep their desktop look and art for this screen (the board's phone frame), at
  the sizes above.

### Wide pages (2026-11-23, Trove UI, at Josef's ask; `web/src/ui/AppShell.css`)

The task: the plain pages (Settings, Checkouts, the meeting, messages, checking out) sat in a narrow
column against the left edge on a wide screen. They now use the width, still left-aligned, in one of two layouts.
Phones and tablets keep the stacked page.

- **Rows (`.page-row`, from 960px): for settings-like pages.** Each section is a row under a 3px ink rule.
  - Left (`.page-row-head`): the section's heading (Newsreader 26) and what it means, in `--ink-2`, at most 34ch.
  - Right (`.page-row-body`): its controls on a `--paper-sunk` panel (5px radius, `--s-6` padding). White
    fields read clearly on it.
  - A row whose whole content is one checkbox or button adds `.page-row-bare`: no panel, since the rule already
    frames it.
  - A lone field keeps a 36rem measure. Related short fields may pair up (`.settings-pair`).
  - Columns: `minmax(220px, 1fr) minmax(0, 2.2fr)`, gap `--s-8`. The page is `.page-wide`, at most 1320px.
- **Rail (`.page-rail`, from 1100px): for pages about one checkout.** The page's head (way back, caption,
  title) holds the left column under a 3px rule. The title steps down to 32px there, so a long name stays a head
  and doesn't become the page's focal point. It stays in place as the page scrolls. The work reads
  beside it in a column of at most 800px, starting on the same rule line.
  - Columns: `minmax(280px, 1fr) minmax(0, 800px)`, gap `--s-8`, at most 1320px.
  - A form in the work column sits on a `--paper-sunk` panel (the note on Check out, the reply on Messages).
  - Where the page knows its book, the book itself (`BookObject`, shelf size) goes under the head (Check out).
    Otherwise the rail is just the head: no decorative tone in it.
- Checkouts keeps its own two-column card grid, out to the same 1320px. Past meets stays stacked: a rail holding
  only its title doesn't earn the width.
- Links in these pages are ink and underlined, never the browser's blue.

```html
<main class="shell-page page-wide"><h1 class="page-title">Settings</h1>
  <section class="page-row"><div class="page-row-head"><h2>Email</h2><p>…</p></div>
    <div class="page-row-body page-row-bare">…</div></section></main>
<main class="shell-page page-rail"><header class="page-rail-head">…<h1 class="page-title">…</h1></header>
  <div>…the work…</div></main>
```

### Searching the library (D2, 2026-11-22, Alvisa)

Superseded by "Build handoff: Librarian search" above (2026-12-07).

- The square search field in the header is the entrance, not an editable field. Clicking it, focusing it, or
  pressing `/` opens a full-window native modal over the current page. The modal is paper at 94% opacity, so the
  page remains faintly visible but is inert. Escape and the top-right close button return focus to the header field.
- The modal repeats the field at reading width with one Search button. Two characters start a search after 200ms;
  typing further replaces the results live, while Search or Enter runs immediately. Search covers only published
  book text and authors' full names, and does not expose interview quotes or other private source material.
- Results are books, not generic text rows: each one uses the same physical cover as the shelf and has a short
  matching excerpt beneath it. Selecting the cover moves directly into the existing full-screen book reader.
- The result shelf is five columns on a wide screen, three on a tablet and two on a phone. Loading, empty and error
  states stay in the same results area, without counts, filters or suggestions generated by AI.

### A page that broke (2026-11-22, Ellie; `web/src/ui/ErrorBoundary.tsx`)

Task: a bug in one page never blanks the app. The page's place shows the empty-state frame (`.empty`, dotted)
with a Newsreader heading "Something went wrong on this page", one plain line ("It's not something you did. Try it
again, or go back to the shelf."), a secondary "Try again" and a quiet "Go to the shelf". The top bar stays, and
moving to another page clears it. The tab icon is the wordmark's tilted ink square on paper (`web/public/favicon.svg`).

### Opening a reader's book (D1, 2026-11-18, Alvisa)

- A modal book spread covers the whole app, with an ink backdrop at 94% opacity (superseded: the scrim, 2026-12-05). This stronger
  dimming and the slower opening are Alvisa's explicit choices for focusing on the selected book.
- The closed cover starts at the selected book's position. Growth and its leftward hinge rotation
  overlap, settling into a two-page spread. This action-triggered opening is an exception to the
  usual 120ms motion; reduced-motion preferences remove the travel and page turns entirely.
- The left page carries the title and full name. The right page starts with Contents; chapter
  titles are measured at the actual page width and paginated to fit, never truncated to fit more.
  Selecting an entry turns to its summary. Back to contents and previous/next page controls are
  quiet; Ask to check out is the one red action. Escape or Back to shelf closes the reader.
- The spread stays two pages on small screens, with smaller gutters, wrapping text and scrollable
  page content when necessary. Native modal focus containment keeps the background inert.
- Implementation: `web/src/features/discovery/BookReader.tsx` and `BookReader.css`. The static
  Librarian example remains; its preview identifies itself as an example and cannot be checked out.

### The open book in motion (D1, 2026-11-21, Trove UI with Josef)

Task: open, read and close a book as one physical object. Built in `web/src/features/discovery/BookReader.{tsx,css}`,
workshopped with Josef frame by frame. Rules it keeps, for any later change:

- **One object, printed.** The book is a 3D object (`preserve-3d`): cover slab with rims on all four sides, page block
  with fore-edge, head, foot and spine faces, a board and a spine strip. Closed, it is the shelf book exactly: its
  type, hinge, padding and line breaks are measured from the very copy clicked and frozen (`printCover`,
  `.br-line`), its art stretched to the cover. Everything on a page is printed on it: the spine's dot shade
  (`.br-left::after` / `.br-right::after`) and the turned-down corners travel with the paper. Nothing fades,
  scales or reflows on its own, and nothing appears mid-flight: a book's contents and art load when it is pointed
  at, and it waits closed in its place (at most 0.6s) until they are in.
- **Opening (850ms).** It lifts from its shelf place, turns about its upright axis only (head and foot never tip),
  lands a touch large (1.2%) and settles; the cover lifts at once and slows into the spread; the spine strip
  unfolds from the spine line on the cover's curve. Only transforms and opacity animate, so it runs on the
  compositor.
- **Closing (560ms).** Its own curve, not the opening reversed: prompt from the first frame, no swell, slowing onto
  the shelf, back to the copy it came from (a book on two shelves leaves only the clicked copy's place empty).
- **Around it.** The scrim: one full-window layer, a paper wash at 76% with ink dots at 34% over the shelf (changed
  2026-12-05 from paper 55% and dots 62%, at Josef's ask; the shelf itself is never faded separately, which flashed it); the clicked copy's dot shadow dissolves out as it lifts and back as it returns.
- **Turning.** Each leaf is six hinged strips that curl as it turns (edge leading, then trailing); a jump turns a
  leaf per spread passed (up to four, 110ms apart), each stacking above the last. Both pages carry a corner:
  forward at the right page's foot, back at the left's from the first chapter on.
- **Art inside.** The book's page art lies behind every left page, the title page and each contents page alike,
  anchored to the foot.
- **The Librarian's pick** on desktop is 260 x 379 with 33px / 15px cover type, and the words beside it stop 24px
  before the burst at every width.

### Growing books (T33, 2026-11-08, design session)

Frames: canvas page "Growing books" (boards `GrowingG1`..`G5`), each at desktop and phone width.

- **Toggle pair (Approve / Decline).** Two `.button-secondary.sm` joined with a −2px overlap; the chosen one has
  `aria-pressed="true"` and is filled ink with white text (never red). Declined content is struck through, so the
  state shows without colour. Used for one decision per row with no side effect until a later confirm.
  `.button[aria-pressed="true"]{background:var(--ink);color:var(--white);border-color:var(--ink)}`
- **Change card (`.chg`).** A white panel, 3px ink outline: caption chip (New chapter / Improved chapter), status word
  at the right, the one italic line on what changed directly under the chip, two columns "Now" and "Proposed" (Proposed has a 4px ink left rule; a new
  chapter's Now is a dotted "Not in your book yet.", a removal's Proposed is a dotted "Comes out of your book."), then the toggle pair.
  On a phone only Proposed shows, with a quiet "See what's there now" that opens Now in place. Added words are underlined; a declined card strikes
  only its title. The status word is Approved, Declined or Not decided.
- **Author-only quotes (`.quotes`).** A 4px ink left rule and Newsreader italic under a chapter, behind a quiet "Show what
  you said" button. The chapter list says once that only the author sees them.
- **Quiet inline action (`.spk`).** A private margin note, not a reaction: the plain text link (`.button.tl`) at 14px in `--ink-2`,
  sentence case, underlined, 44px tall, no plus or tick mark, no width of its own, −12px left margin so its text lines up with the
  host's text. After the press it becomes a plain sentence with an Undo link. It makes no assumption about the row it sits in, so a
  page owned by someone else can mount it at the end of a chapter's content. Hover or focus shows a small `.tip` panel (2px
  outline, white) with one sentence. Build it with `aria-label` that includes the chapter title, and read the saved state from the
  member's list so it survives a reload.
- **Small buttons are 44px.** `.button.sm` (Approve, Decline, Rewrite, Remove, Try again, Choose a PDF) keeps `--tap` height; only its
  padding and type size shrink. Toggle buttons carry `aria-label="Approve: <chapter title>"`.
- **The wait (`.empty.waitbox`, `aria-busy`).** A dotted panel with one plain sentence and a quiet way out. No spinner and no
  progress bar, because the length is unknown and a bar would imply a count.
- **Plain text link (`.button.tl`).** For a quiet action that reads as a sentence, such as "That is enough. Write the changes"
  or "Add a PDF so my first questions fit you": Plex Sans 400, 15px, sentence case, underlined, 44px tall. Caps are for
  short display-face labels only, so a sentence is never set in caps.
- **Added words (`ins`).** In a Proposed column, words that were not in the Now text are underlined (2px, offset 3px), so the
  difference shows without colour and without a second column to compare.
- **Remove in place.** The row turns into "Remove this chapter?" with quiet "Remove" and "Keep it", on a dot tone with the text
  on a white chip. No dialog.
- **Interview review.** The book object (`.book`) beside its title, "by" line and back cover, then quiet "Rewrite the back cover"
  and "See the other titles"; chapters in the member's first-person words with "Show what you said" under each; quiet Rewrite
  and Remove per row. The page scrolls; the red button ends it.
- **My book layout.** The book object (`.book-lg`, `.book` on a phone) beside its title and blurb; chapters as a ruled list
  with dotted separators; a narrow aside holding the reading question and the sparks list. One red button: the next step
  for the book's current stage (Start the interview, Review your book, Add to your book, Continue adding, Review the
  proposed changes).

### Editing your own book (spec-editing.md, 2026-11-15, Trove UI)

Superseded where they differ by "Build handoff: My book D2" above (fields by default, autosave, the shelf switch).

- **Edit in place (`.ed-form`).** A quiet "Edit" (`.button-quiet.sm`, 44px) under the text it edits; the text becomes
  `.field`s where it stood, labelled ("Title", "Back cover", "Chapter title", "What it's about"), with a secondary
  "Save" and quiet "Cancel" (never red: the screen's red stays its next step). Typing past the limit is allowed and
  says so under the field, and Save waits; nothing is cut. A refusal from the server shows as a `.message` under the
  fields, in its own words, and the fields keep what was typed. The edit is kept as a draft while it's open, so a
  refresh reopens it. Cmd/Ctrl+Enter saves, Escape cancels.
- **Take off the shelf.** A quiet link under the chapters, asking in place (as **Remove in place** and Undo do):
  "Take your book off the shelf? …" with quiet "Take it off" and "Keep it on the shelf", focus on keeping it. An
  off-shelf book's caption is "Off the shelf", a plain note says what that means, and "Put back on the shelf" is
  the page's red action.

- **Checkouts page** (2026-11-15, Ellie; regrouped 2026-11-22, `web/src/features/checkouts/Checkouts.css`, `.co-*`).
  Task: see what needs you, then follow the rest, without a feed. Three groups under display-caps headings with a
  rule: **Waiting on you** (a request for your book, a "Did you meet?" to answer; "Nothing needs you right now." when
  empty), **Under way**, and **Earlier** (closed checkouts as one dotted-ruled line each: title, "<name> · <status>",
  and a Past meets link when there is one). Your book and books you've checked out mix within a group. Live
  checkouts are Folio `.surf` cards, two to a row from 820px: the name or title in Newsreader, one meta line, and a
  status label at the top right (above the name on a phone): outlined while it waits on someone ("Asks for your
  book", "Waiting"), solid ink once "Accepted". The other member's note (`.checkout-note`) shows only while it's
  waiting. **No red on this page**: no single action is the next step for everyone. Declining asks once, in place
  ("Decline …? Decline / Keep it"), not in a dialog. The unread sign is a dot and "New message", never a number.
- **Check out form** (2026-11-15, Ellie, `CheckOutPage.tsx`). The book's title, byline and blurb, then one
  textarea and the screen's one red button, "Ask to check out", with the note "A thirty-minute video call, if
  the author says yes."
- **Conversation** (2026-11-18, Ellie, `web/src/features/messaging/MessagesPage.css`). Task: read and write a short
  thread inside a checkout. Each message is a `.bubble` (speech is the one rounded shape) in the working face,
  not the Librarian's italic, because these are people's own words to read. Everything stays left-aligned;
  your own messages get a fine dot-tone fill instead of moving to the right. App notes (a confirmed time) are a
  plain line between dotted rules, never a bubble. One red button, "Send". No read receipts, typing dots or
  counts; the only unread sign is the private "New message" caption on the Checkouts page.
- **"Did you meet?"** (2026-11-18, Ellie, `web/src/features/checkouts/DidYouMeet.tsx`). Task: answer privately
  whether the reading happened. A `--paper-sunk` box with the question in Newsreader ("Did you meet <name>?"), one
  muted line ("Only you see your answer. Yes or No returns the copy."), then secondary "Yes, we met" and quiet "Not
  yet" and "No". A chosen "Not
  yet" is filled ink, as the toggle pair. Never red, and no confirm step: the line says what a final answer does
  before the press. Once the copy is back, "Not yet" isn't offered.
- **Past meets** (2026-11-18, Ellie; cards 2026-11-22, `PastMeetsPage.tsx`). Task: find the people you've met again.
  One column of Folio `.surf` cards (at most 760px, newest first, so a list of people reads top to bottom and no
  card leaves a hole beside another), each with a bookmark hanging from its top edge near the right corner (an ink
  ribbon with a notched tail, `.past-meet-bookmark`, 16 by 64px): the other person's name and their book, which book
  was checked out and when it was returned, a "Did you meet?" box if they haven't answered, the contact line, and
  "Your conversation". No counts and no red.
- **Loading** (2026-11-22, Ellie, `web/src/ui/Loading.tsx`). Task: a page appears whole, never piece by piece.
  A page renders `<PageLoading />` while it fetches what it needs; the screen stays hidden until none is left and
  the fonts are in, then shows at once. A load under 200ms shows nothing in between. A slower one shows one quiet
  word in the middle of the page, "Loading" in `--ink-2` display caps after the wordmark's ink square (being replaced
  by the Librarian fetching: see "Build handoff: loading" above): no
  boxes, no spinner and no loop, since nothing animates on load. The top bar waits with the first page, then stays up while later pages load.
  Something slow and optional (the Librarian's pick) keeps its own placeholder in place instead of holding the
  page.
- **Between pages** (Josef, 2026-12-08, `HeldOutlet` in `web/src/ui/Loading.tsx`). Task: changing page never
  flashes. The page on screen stays while the next one renders out of sight; when it is ready, the old one fades out
  over it where it stood, 220ms (search's dissolve), so the two overlap and no frame shows bare paper. It is cut off at
  the header's foot, so the header and wordmark never move. The new page takes its scroll under the fade: its top, or
  where it was on Back and Forward, or the shelf's own place on coming home. Reduced motion, or a slow wait handed to
  the Librarian, is a plain cut. The shelf keeps what it drew (books, the band's book, the block under it) for the
  visit and draws it at once on coming back, reading it again behind and changing only what changed; a cover seen
  once this visit shows from its first frame.
- **Contact line** (2026-11-22, Ellie, `ContactDetails.tsx`). The reveal as one wrapping line: a small display-caps
  "Reach <name>" in `--ink-2`, then the email, LinkedIn profile and phone as links. Used on Checkouts and Past meets.
- **Date-due slip** (2026-11-22, Ellie, `web/src/features/checkouts/Slips.tsx`). Task: see a checkout's one date at
  a glance. A small white card with a 2px ink line, tilted 1.5°: a display-caps label ("Answer by", "Answer due",
  "Meeting") over one printed rule, then the date in display caps ("FRI, NOV 27", or "THU, DEC 3 · 3:00 PM" with
  "Add to calendar" beside it). A plain sentence under it says what happens. Never red.
- **Met stamp** (2026-11-22, Ellie, `Slips.tsx`). Task: mark the moment two people met. An ink rubber stamp, a 4px
  double rule at −8°, "MET" and the day in display caps, on white. On "Yes, we met" it lands on the card with one
  120ms press (motion that answers the click; none with reduced motion) and stays a moment before the card moves to
  Earlier. On Past meets it sits at the card's lower right, below the text on a phone. Ink, never red.
- **The Librarian's empty states** (2026-11-22, Ellie). An empty Checkouts or Past meets page, and an empty "Waiting
  on you", says what will appear in one Newsreader italic line in `--ink-2`, with the Librarian in the third person
  ("the Librarian sets it out here"), then one next step.

### Folio: the shelf front page look (2026-11-19, design session; screens: canvas page "Elevate", board `ElevateK3` "Kit 3 · Folio, for build")

Task: a more finished, deeper paper look for the shelf front page, replacing the flat Manga-screentone cards and the filter chips. **Approved by Josef on 2026-11-19** ("I approve all six", relayed by the orchestrator). It changes the fixed tier in six ways, all approved: cross-hatch shade, the 5px corner radius, the square search field and avatar, the notched bookmark, no dot shadow on the Librarian's black-cover book, and shelf arrows that replace "See the whole shelf" and the tabs and chips.

- **Card (`.surf`).** A white face with a 2px ink line and a dot shadow under it (offset 12px down-right, `radial-gradient(circle, var(--ink) 1.3px, transparent 1.7px) 0 0/5px 5px`). Nothing else under it: no stacked page edges. The spine is a cross-hatch on the left,
  `repeating-linear-gradient(45deg, ink 0 1px, transparent 1px 6px), repeating-linear-gradient(-45deg, ...)`, 60px wide, masked to fade to nothing. Shade is hatching on spines and under shelf ledges; dots are for cast shadows.
- **Corners.** `--r: 5px` on cards, buttons, fields, the avatar and books (book cover 3px 5px 5px 3px); 8px on the black cover. This replaces the square-corner rule.
- **Buttons.** No dot shadow under any button (Josef, 2026-12-07: "too much"); hover and press change the colour only. A secondary button has a white face and goes ink on hover. No stripes anywhere.
- **Header.** A square search field (icon, "/" key hint) and a square ink avatar tile with white initials (no dot shadow, Josef 2026-12-07), both on the same 2px line and 44px height as the buttons.
- **The Librarian's cover.** Black; the burst from Kit 2 converges on a point to the right of the book (`repeating-conic-gradient(... at 80% 50%)`, masked with a dark faded centre); the book has no dot shadow.
- **Bookmarked line.** A card with a spine and an ink ribbon bookmark (22 x 64px, notched bottom: `clip-path: polygon(0 0,100% 0,100% 100%,50% 78%,0 100%)`) for the one thing waiting for you, with an eyebrow, a name and one secondary button. A "Your book" block sits beside it. No number.
- **Shelf.** The shelf name, a 2.5px rule and two square arrow buttons (40px, `aria-label` "Earlier books on <shelf>" and "More books on <shelf>"; the start arrow is disabled at the start of the row), then books standing on one ink ledge (14px) with a light diagonal hatch below.
  The next book peeks in at the right edge. Arrows scroll the row in place; there is no "See the whole shelf" and no extra page.
- **Not part of it.** Index tabs and filter chips were dropped from the front page. The interview is the Librarian's notebook (below), not this kit.

### The Librarian's notebook (2026-11-19, design session; screens: canvas page "Librarian notebook", `LibDesktop`, `LibPhone`, `LibParts`, `LibMore`, `LibReopened`) (the notebook replaced by direction A on 2026-12-07; the marks in the answer box stay)

Task: while a member types an answer in the interview, the Librarian marks it and keeps a notebook. Approved scope is in `docs/librarian-plan.md`.

- **Ink exception.** The Librarian writes in `--red` (white ground 5.0:1). This is an approved exception to "red is the primary action and nothing else": handwriting
  and marks in the interview only (the answer and the notebook), never on a book; thin line-work only, never a filled shape, button, tag or state. The one fill is the paste highlight (red at 20%, multiplied). `--lib: var(--red)`.
- **The hand.** Caveat 600, 23px, tilted -2 degrees, lowercase, ending in a full stop; at most 32 characters on the answer and 60 in the notebook. A fourth face,
  used only for the Librarian's writing (needs Josef's yes). Marks are masks of hand-drawn SVG strokes, so they take the ink colour: `mask: url(wobbly-underline.svg) 0 0/100% 100%`.
- **Marks on the answer (`.mk`).** Anchored to exact words: underline, double underline, strike with a replacement above, loose circle, note only, and the highlight.
  A mark is written (stroke clips in left to right), rests, and is rubbed out (the clip closes from the left), never faded. Only the marked word's line opens (about 30px, 0.35s); the cursor's line, the question and the buttons never move.
- **The notebook (`.nbook`).** A card like the others, with the cross-hatch spine. Text starts just after the spine, with no bullets. Entries: chapter, connection, saving, clip, note.
  Each sits a little off-level (rotation, left offset and size vary per entry) and may carry its own underline or a word rewritten above. A revised entry is struck with a line and rewritten;
  an erased one is rubbed out. A question built on an entry circles it, or ticks a saving.
- **Phone.** The notebook is a sheet that lifts from a one-line peek above the composer; the dot scrim sits behind it.

### Signed-out pages (2026-11-22, Ellie; `web/src/features/auth/AuthLayout.tsx`, `Auth.css`)

From 960px up this is replaced by "Build handoff: joining, confirming and signing in" above once that is built.

Task: sign in, join or confirm your email. The form side of "Reference screen · Sign in" (`SysSignIn.dc.html`), set as
one card in the middle of a comic dot ground:

- **Top:** a plain paper strip with a 3px ink rule under it, holding the wordmark and one quiet link to the other page
  ("Create an account" / "Sign in"). The strip keeps the tone from running behind them.
- **Card:** Folio's `.surf` (white face, ink line, dot shadow), centred, at most 30rem wide. Inside, left-aligned as
  always: a caption, a Newsreader page title, one line in the Librarian's voice (`--ink-2`), then the form with one red
  button. Errors use `.message-error`.
- **Ground:** 7px screentone dots, full strength at the page edges and fading to clean paper around the card, so no
  text sits on tone.

Centred, not left-aligned (a default): a sign-in page has one task and nothing to read beside it, so the card is the
focal point. The reference's dark panel with a book was left out: it needed a sample book.

### The Librarian's mark: the spectacles (canvas page "search", board `LibrarianMark`, 2026-12-07, Trove UI; chosen by Josef 2026-12-07; built: `web/src/ui/Spectacles.tsx`, used by the rig, the search lines and `ErrorPage`; shown only on the Librarian's own first-person lines, per Josef's later rule)

Marks everything the Librarian says, so its words never read as the member's or an author's.

- **Inline (18–24px):** square reading glasses as one solid shape in `--ink`, leaning -7deg like the lettering, set
  before the Librarian's line on a pick, its question in the search bar, and its reading dots. Never red.
- **Large:** drawn with the brand lettering (`docs/design/brand/source/lettering.py`): paper face, one ink line, block
  depth down-right, screentone rising from the foot. For where the Librarian is introduced, not inline.
- Replaces the thin pen nib used on the search boards before.
- The inline glyph is the filled outline with its viewBox cut to the true bounds (`spec.py` in the board scripts), set
  at .62em and centred on the first line of the text beside it.

### A highlight under small lines on the dots (Josef, 2026-12-13, Trove UI Fixes; built: `web/src/features/auth/Auth.css`)

The small grey lines of Join that can sit on the floor's dot gradient (the password hint and the line under Create
account) get a tight `--white` band that hugs the words, `--s-1` at the sides, repeated on each wrapped line. It is a
highlight, not a box: no border, no radius, no shadow.
