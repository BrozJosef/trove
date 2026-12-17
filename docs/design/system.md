# Trove design guide

Read this before you build or change any screen. It describes the app **as it looks now** (checked against it on
2026-12-16), as a base to build on. Use what fits. When your case calls for something of its own, design that: a screen
shaped by its task beats one poured into an existing layout. If this guide and a screen disagree, ask, then fix
whichever is wrong.

- The tokens and shared styles: [`web/src/ui/styles.css`](../../web/src/ui/styles.css). It is the only source.
- What the finished app looks like: the pictures in [`reference/`](reference/). **Open them first.**
- A blank screen with the real parts laid out, to start from: board
  [StarterScreen](https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D#artboard-StarterScreen) on the canvas (its file:
  [`shelf/project/StarterScreen.dc.html`](shelf/project/StarterScreen.dc.html)).
- Why a thing was decided: [`decisions.md`](decisions.md). Signs of a default, generic design:
  [`ai-tells.md`](ai-tells.md).
- [`archive/`](archive/) is history. **Never build from it.** A code comment that names a section not found here ("Build
  handoff: …", "round 2, 1.4") means [`archive/system-2026-12.md`](archive/system-2026-12.md).

## The idea

Trove is a library where every person is a book. The look is a **printed page**: black ink on white paper, dots of
screentone for shade, and painted books as the only things in full colour. People and their stories bring the colour;
the interface stays quiet around them.

1. **The books are the colour.** Covers and their page scenes are watercolours. The interface is ink and paper, and
   borrows one colour at a time from the book in front of you, as dots. So a page with a book feels like that book.
2. **One thing to do.** Each screen has one focal point (a book, a question, the Librarian) and at most one red button.
   Red means "this is the next step", so it only works if nothing else is red.
3. **Say it once, plainly.** A label, a value, a button. If a control needs a sentence under it, redesign the control.
4. **Show it, don't explain it.** On Join, your name letters onto a book cover as you type. Nobody has to be told where
   the name will appear. Look for that kind of answer first.
5. **No performance.** No counts of likes, views or followers, no "popular", no rankings. A student's book and a vice
   president's book look the same.
6. **The Librarian is a character, not a logo.** The spectacles appear when the Librarian is speaking or working.

## What is firm

Josef decided these, or someone would be shut out without them:

- Red is only the one next step. Ink, paper and dots make the interface; colour comes from books. The three typefaces.
- No shadows, blur, glow or hatching on the interface, and no stamps, tape or other fake paper objects.
- Covers are the watercolours, with title and full name. The painted scene sits at the foot of its page.
- The spectacles appear only with the Librarian's own words or work.
- No sentence that explains a control. What is edited in place saves by itself. No counts of popularity.
- Everything works by keyboard, is at least 44px to the finger, has working text at 4.5:1, never relies on colour alone,
  and has a still version for people who ask for less motion.

**Everything else here is a default**: what works today, usually with its reason. Leave one when the reason doesn't hold
for your case, and say so in the pull request.

## Look at these first

Open the two or three nearest your task and take from each what helps. If none has the shape of your task, take the
voice and find the shape yourself ([Designing something new](#designing-something-new)). Phone versions:
`<name>-phone.webp`.

| Screen | What to learn from it | Code |
|---|---|---|
| ![](reference/join.webp) **Join** [big](reference/join.webp) · [phone](reference/join-phone.webp) · [error](reference/join-error.webp) | A form with an object beside it. Book left, 500px form column right, centred as a pair, on a floor of dots in the cover's colour. On a phone the book gets a band on top, closed by an ink line. Use for anything in joining or signing in. The book is the same floating 3D book on every setup step. It paints itself a new cover every half minute or so, which is why the pictures differ; only the form changes. The other way in ("Sign in") sits top right until the account exists. | `features/auth/AuthLayout.tsx`, `Auth.css` |
| ![](reference/welcome.webp) **Interview welcome** [big](reference/welcome.webp) · [phone](reference/welcome-phone.webp) | The Librarian speaks, then one white card with a sunk foot that holds the red button. All centred, ink dots rising from below. | `features/interview/Welcome.tsx` |
| ![](reference/question.webp) **A question** [big](reference/question.webp) · [phone](reference/question-phone.webp) | One question in the serif, one box to answer it, every control in the box's foot: quiet things left, red right. | `features/interview/InterviewPage.tsx`, `AnswerPanel.tsx` |
| ![](reference/settings.webp) **Settings** [big](reference/settings.webp) · [phone](reference/settings-phone.webp) | Many small controls without clutter: one card, rows split by thin grey lines, caps label left, controls right. No red, because nothing here is the next step. | `features/account/Settings.tsx`, `Settings.css` |
| ![](reference/checkouts.webp) **Checkouts** [big](reference/checkouts.webp) · [phone](reference/checkouts-phone.webp) | A list of things in progress: title on a rule, then cards with the cover, what it is, what's next, one arrow. The whole card is the link. | `features/checkouts/CheckoutsPage.tsx`, `Checkout.css` |
| ![](reference/room.webp) **One checkout** [big](reference/room.webp) · [phone](reference/room-phone.webp) | A working page: context in a narrow left rail (the book on its floor), the work on the right, in full height. | `features/checkouts/CheckoutRoom.tsx`, `Rail.tsx` |
| ![](reference/shelf.webp) **The shelf** [big](reference/shelf.webp) · [phone](reference/shelf-phone.webp) | The only dark band in the app, and how books stand on a ledge. Shelf names in caps on a rule. | `features/discovery/ShelfPage.tsx` |
| ![](reference/book.webp) **An open book** [big](reference/book.webp) · [chapter](reference/book-chapter.webp) · [phone](reference/book-phone.webp) | Reading. The double-ruled author plate, dotted leaders, the painted scene at the foot of the page. | `features/discovery/BookReader.tsx`, `BookPages.tsx` |
| ![](reference/my-book.webp) **My book** [big](reference/my-book.webp) · [phone](reference/my-book-phone.webp) · [no book](reference/my-book-empty.webp) | The same book, edited in place. Saves by itself. With no book: the Librarian in a white box and one step. | `features/book/MyBookPage.tsx`, `OwnBook.tsx` |
| ![](reference/search.webp) **Search** [big](reference/search.webp) · [answer](reference/search-answer.webp) · [phone](reference/search-phone.webp) | The Librarian asks in italic, then shows one book large with its own words, the rest on a ledge. | `features/discovery/search/` |
| ![](reference/nothing-yet.webp) **Nothing here yet** [big](reference/nothing-yet.webp) · [phone](reference/nothing-yet-phone.webp) | An empty state: a short true sentence and one way on, in the frame the real thing would fill. | `features/checkouts/CheckoutsPage.tsx` |
| ![](reference/lost.webp) **Something went wrong** [big](reference/lost.webp) · [phone](reference/lost-phone.webp) | A whole-page problem, said by the Librarian, with two ways out. | `ui/ErrorPage.tsx` |

## Tokens

Feature code uses variables from `styles.css`, not raw colours or radii, so one change reaches every screen. A drawing
of its own (a calendar's rows, a book) can have its own measures.

| For | Use |
|---|---|
| The page | `--paper` #fafaf7 |
| Something you pick up or type in: cards, fields, books | `--white` |
| A card's foot, a disabled field, the selected row | `--paper-sunk` #f0f0eb |
| Text, outlines, selected states | `--ink` #111 |
| Second-rank text | `--ink-2` #55554f |
| Borders of disabled things. Never for text people need to read | `--ink-3` |
| Thin lines between rows | `--rule`, 1px |
| The one next step | `--red`, only through `.button-primary` |
| The Librarian's pencil, in the interview's answer box only | `--lib`, `--font-hand` |
| Space | `--s-1` to `--s-8`: 4, 8, 12, 16, 24, 32, 44, 64 |
| Outlines | `--line` 2px on fields, buttons, chips; `--line-heavy` 3px on cards, messages |
| Corners | `--r` 5px on everything; `--r-book` on books |
| Heights | `--control` 48px for buttons and fields; nothing pressable under `--tap` 44px |

Errors, success and selection are **ink**, not colour: a heavier line, a filled box, a "!" disc. State that only colour
carries is lost on many people, and it would spend the red.

A colour from a book comes from the app's own data (the cover's `halo` in `ui/art/bookArt.ts`, or the colour
`AuthLayout` reads off the painting), not from a hex you pick.

## Type

Three faces, and each has a job. If you are unsure, the job decides.

| Role | Setting | Where to see it |
|---|---|---|
| Page title | Newsreader 600, 40–52px, line 1.02–1.05, tracking −.01em. Phone 27–36px | `.page-title`, `.auth-title`, `.set-title`, `.ix-h` |
| A question, a card's title, a book's title on a page | Newsreader 600, 24–46px | `.iv-say`, `.cd-t` |
| A voice: the Librarian in search, a quote, the line under Join | Newsreader italic 400, 19–30px | `.auth-line`, `.voice` |
| Reading text in a book or the legal pages | Newsreader 400, 17–19px, line 1.5–1.6 | `BookPages.css` |
| Working text, values, messages | IBM Plex Sans 400, 15–17px, line 1.4–1.5 | default |
| A field's label | IBM Plex Sans 500, 14–15px, sentence case, above the field | `.field > span` |
| Buttons, nav, shelf names, covers | Barlow Condensed 700–800 in caps, tracking .04–.14em | `.button`, `.nav`, `.shelf-name` |
| Small label over a thing | Barlow Condensed 700, 11–14px caps, tracking .16–.2em, `--ink-2` or ink | `.set-k`, `.wl-name`, `.cd-e` |

Sentences are never in caps. Titles end in a full stop when they are sentences ("Join Trove."), not when they are names
("Settings"). Use real text: titles 2 to 6 words, buttons that name what happens.

## Layout

- **The wordmark never moves between pages.** Every top bar is `--bar-height` tall with `--bar-inline` at its sides:
  80px tall and 36px at the sides from 1100px wide, 80 and 24 from 720, 56 and 16 on a phone. Don't give a bar its own
  height. Inside the app, `AppShell` draws it.
- Content is as wide as it needs: 760px for a task, up to 1176px for lists, 1268px for an open book today. Often one
  centred column; two sides when one thing is worked on while another is looked at (a checkout, the studio).
- White space does the grouping. A card holds things you act on together; around every block, or inside another card, it
  stops meaning that.
- Left-aligned, because it scans. Centred suits a moment with one thing in it: the Librarian speaking, an email's hour.
- Title, card edge and buttons share a left edge.
- The usual rhythm: 72px between two big parts of a page, 24–32px between blocks, 12–18px between fields, 6–8px from
  label to field. Another rhythm is fine if it is one.

## Dots

Dots are the only shade on the interface. A dot pattern is a flat radial gradient with a hard edge, faded by a mask.

- **A floor** rises from the bottom edge and fades out upwards. Behind the content, never behind running text. In ink
  under the Librarian (`ui/Floor.tsx`); in the book's colour under a book (`.auth-floor`, 1.7px dots on a 7px grid;
  `.rl-floor` in a rail).
- **A book's cast shadow** comes with the book. Don't add one to anything else.
- **The scrim** (`.scrim`) lightens the page behind a menu or dialog. Never darker.
- Two dot patterns never overlap; they make moiré. Let one stop where the other starts.
- The shelf's ledge is solid ink with dots under it.

## Parts

They exist, they are tested, and members know them. Start here, and bend a part to its task: a chip can hold two lines,
or need a state nobody has drawn yet (allowed but not advised, say). Make such states in ink, with a fill, a line or a
word. When no part does the job, make a new one. Class names are in `web/src/ui/styles.css` unless another file is
given.

**Button** (`ui/Button.tsx`). Primary is red, once per screen, with words that say what happens: "Ask to check out",
"Send answer". "Continue" is right for a middle step of a longer path, like joining. In a form it stays red when
something is missing, and pressing it says what. Where it repeats a choice ("Confirm Sunday at 3:00"), it is grey until
there is one. Secondary is white with an ink line and fills with ink on hover. Quiet is underlined text. While busy it
keeps its size and shows three dots. The red button usually comes first in a form column, or at the right end of a
card's foot. A destructive action is never red: quiet, then asked again in place.

**Field** (`ui/TextField.tsx`, `.field`). White, 2px ink, label above. An optional field needs no word about it unless
the fields beside it are required. Helper text only for a rule people can't guess ("At least 12 characters."). Grey text
inside a field looks like an answer already given, so it is kept for a lone box that has no label ("Write to Rowan"). A
short answer people know by heart (program, city and state) is a plain field, with no list of suggestions.

**Choices** (`.choice`; as chips in `features/account/MemberContextFields.tsx`). 44px boxes with a 2px line and a 22px
tick box, the ticked one filled with ink, the words in IBM Plex Sans 500, 16px (not the caps face). They suit about five
answers, all in view at once. In a narrow column lay them out in equal parts, so no chip is left alone on a line.

**Switch** (`.set-switch` in `Settings.css`). On or off right now, saved at once. 56 × 32, square knob.

**Card** (`.wl-card`, `.set-card`, `.cd`). White, 3px ink, `--r`, no shadow. When it has actions, they sit in a foot:
`--paper-sunk`, a 3px ink line above it, quiet left, main right. In a short window the foot sticks to the bottom.

**Row in a card** (`.set-row`). Caps label left (300px), controls right, 30px above and below, a 1px `--rule` between.

**Message.** Directly under the thing it is about (under the chips, not down by the button); about the whole form, just
above the button: white box, 3px ink, an ink "!" disc, one semibold sentence (`AuthMessage` in `AuthLayout.tsx`). News
is the same with a 2px line and a ✓. Say what to do ("Enter your first and last name."). A failed page uses
`ui/ErrorPage.tsx`; a failed action never takes the page away.

**Empty state.** One short sentence and one next step. Either the frame the real thing will fill (Checkouts), or the
Librarian in a white box if the Librarian can help (My book).

**Waiting.** Pages appear whole (`ui/Loading.tsx`: render `<PageLoading />` until you have what you need). Never
spinners, grey blocks or a page that jumps as it fills.

**Book** (`features/discovery/BookObject.tsx`). Always the real component with the member's own art, title and full
name, and nothing else on the cover. Sizes come from `--bs`.

**Dialog** ([picture](reference/dialog.webp), [phone](reference/dialog-phone.webp); `.rp` in `checkouts/Report.tsx`).
There is one today, Report a problem: it can be opened from anywhere in a checkout, and the page has to stay as it was.
Most tasks do better in place or on a page of their own, where nothing is covered. White, 3px ink, up to 520px wide, on
a screen of dots that lightens the page; serif title, quiet left of red at the bottom right. On a phone it rises from
the foot, full width. "Are you sure?" is asked in the page, beside the work (Cancel the meeting).

**Menus.** The phone's ☰ ([picture](reference/menu-phone.webp); `PhoneMenu` in `ui/AppShell.tsx`) drops from the top bar
over the scrim: places large in caps, the current one on `--paper-sunk` with an ink bar, then Settings and Sign out in
plain text. The avatar is a link to My book, not a menu. The ••• in a checkout (`MoreMenu`) is a small white box, 2px
ink, plain items, for things people rarely need. Anything they need often stays in view.

**File** (`interview/Welcome.tsx`). A dashed box that takes a drop, with a "Choose a PDF" button in it for everyone
else. Chosen, the box shows the file's name and Remove. A wrong file is answered under the box, with the way on: "That
isn't a PDF. Choose a PDF, or start without one."

**Picking times** ([painting your own](reference/calendar.webp), [picking](reference/calendar-pick.webp),
[phone](reference/calendar-phone.webp); `checkouts/WeekGrid.tsx`). A week of half-hours, 7 AM to 11 PM, opened at the
first free time, with its time zone named. Your own free time is painted in ink by dragging down a day, or a press per
half-hour. The other person's free time is in the book's colour, the half-hour you pick an ink chip with a ✓, a time
already agreed a dashed box, "Now". Past hours are grey. A phone has no room to drag: seven day tabs, then that day's
half-hours as chips, three across. The card's foot holds the way out on the left and, in red, the time itself.

**Cover studio** ([picture](reference/studio.webp); `book/studio/DesignStudio.tsx`). The member's book large in 3D on
its floor; beside it every design as *their* cover, the one tried on in full colour and the rest faded. Choosing one
repaints the big book and the floor. Nothing is kept until "Use this design". Borrow it when a choice can be tried on.

**The Librarian** (`ui/rig`, `LibrarianRig`; small mark `ui/Spectacles.tsx`). Solid ink spectacles, one pair on screen.
With the Librarian's own first-person words or work, not on a form, a heading or an empty corner. Give it one expression
that fits (`hello`, `listen`, `curious`…), and "The Librarian" in small caps under it.

**Links and hover.** Quiet links are underlined all the time. Chapter titles and rows don't grow an underline on hover;
the row is tinted instead. Hover styles sit inside `@media (hover: hover)`, and nothing is reachable by hover alone.

**Saving.** In place and by itself, with "Saved" for a moment beside it.

## Emails

[Picture](reference/email.webp). Built from blocks in `api/trove/notifications/email.py`; the words are in
`templates.py`, the covers drawn by `books/covers.py`. The wordmark on paper, one white card with a 2px ink line, at
most one red button, a footer line. The card's content decides its shape: **a code or a notice** states one thing, with
a band of dots at the card's foot; **a moment** (a checkout, a yes, the day of a meeting) opens with the cover or the
hour large on a band in the book's colour; **a closed checkout** is quiet, with no band and no red, and never says why.
The note that asks for a book is in its email; after that, messages and contact details never are. Mail apps limit the
craft: one 600px table column, inline styles, PNG pictures at 2x with alt text, Georgia and Arial when the fonts don't
load, under 102 KB. The plain-text part says the same words.

## Words

Plain, short and specific, the way a good librarian talks. Sentences, with "you", and no praise, hype or exclamation.
Name the person and the thing. A refusal says what happened, then what to do, and that nothing was lost if so.

| Trove says | Not |
|---|---|
| Ask to check out · Confirm Sunday at 3:00 | Submit · Get started |
| That didn't send. Try again. | Oops! Something went wrong. |
| That didn't reach the Librarian. Your answer is still here. | Error: request failed |
| Enter your first and last name. | This field is required |
| No free time this day. | No results found |
| Answer by Tuesday, December 23, or the checkout closes quietly. | Hurry, this request expires soon! |
| Only the Trove team reads this. | We value your privacy and safety |

The last one earns its place: it tells people something they need and can't see, not how to use the control. The words
for things are book, author, reader, chapter, shelf, checkout, the Librarian; not profile, user, match, request or AI.

## Accessibility

- **Contrast.** Ink on paper is about 18:1, `--ink-2` 7.2, white on red 5.0. `--ink-3` is 3.2, so it never carries text.
  Lettering on a painting is checked per cover (`ui/art/nameLabel.ts`).
- **Focus.** A 3px ink ring, 3px off (`:focus-visible`). None on touch, or on a book given its focus back after a press.
  A new view moves focus to its heading, which draws no ring.
- **On top of a page:** the page behind is inert, Esc closes, and focus returns to the button that opened it. The ☰ menu
  does all three; copy it.
- **What is heard.** Icon buttons and book covers have names. A failure is `role="alert"`; progress, "Saved" and new
  messages are polite. The Librarian's line is read once, whole, not letter by letter. Dots, scenes and hour lines are
  hidden. A half-hour says its day and time, and whether it is picked.
- **Another way in.** Whatever can be dragged, dropped or swiped can also be pressed.

## Motion

- Motion answers what someone did, or shows where something went: the book you press flies forward and opens.
- **A book** lifts and opens a little under the pointer. Pressed, it comes off the shelf and opens in one move (850ms);
  a page turns about the spine (700ms), several for a long jump; closing puts it back where it came from. On a phone it
  fills the screen and pages follow the finger. Never cut this into two steps or let another book do it differently
  (`BookReader.tsx`, `PhoneReader.tsx`).
- Ordinary things arrive with a quiet fade (150–400ms, at most 8px of travel); a rare moment, like a finished book, can
  take seconds. Hover and press change colour in 120ms (`--ease`).
- Two things move by themselves: the Librarian (small, calm, alive) and the painting book on Join. A third needs Josef's
  yes, because each one takes the eye.
- Bounce, page-wide slide-ups and counting numbers make it feel like a template. Nothing already on screen jumps when
  something else loads.
- Write the `prefers-reduced-motion` version with the motion: the end state, at most a short fade.
- Play it through in Safari and in Chrome, at every position, before you call it done.

## Phone

Under 720px. Design it as its own screen, not a squeezed desktop.

- Content sits 16px from the sides on working pages and 20px on joining; the top bar is always 16. Usually one column,
  with the red button the full width.
- An object (a book, the spectacles) goes on top, smaller, so the task still starts in the top half.
- What needs a mouse gets its own phone form: the week becomes days and chips.
- When the task is longer than the screen, its foot sticks to the bottom, so the red button stays in reach.
- Where a label would wrap or crowd a row, show a shorter one (`label-wide` / `label-phone`) and keep the full words in
  `aria-label`.
- Text in fields is 16px or more, or iPhones zoom in. Think about what the keyboard will cover.
- No tab bar. The ☰ menu, search and the avatar are in the top bar (`AppShell`).

### Short windows

A window can be wide and short: 1280 × 720, or a phone on its side. The main action stays on the first screen. The art
gets smaller first, then the gaps, in `max-height` steps. Below that the page scrolls. Nothing overlaps.
`npm --prefix web run test:resize` walks the pages through eight sizes.

## Retired

Looks Josef has dropped. Don't copy one from an old board, handoff or corner of the code. The table is about these
looks, not about the needs behind them: a new answer to the same need is welcome.

| Gone | Instead |
|---|---|
| Hatching: on card edges, spines, under the ledge, anywhere | Nothing, or dots |
| Dot shadows behind cards, panels, buttons, fields | A plain ink line |
| Stamps, tilted badges, date slips, ribbons as labels, paper clips | Plain type, a rule, a small outlined label |
| Spectacles as decoration | Only with the Librarian's own words |
| Helper sentences under buttons and controls | A clearer label, or show the result |
| Strata, mosaic and plain white covers | The watercolours in `ui/art/watercolor` |
| Black caption boxes, speech bubbles with tails | Small caps label; messages as plain boxes |
| The slanted black band, a second dark area | Only the shelf's recommendation is dark |
| Dotted frames for empty or error boxes (`.empty`, `.message-error`) | The empty state and message above |
| A bottom tab bar on phones | The ☰ menu |
| Joining in a sheet over the open book, on phones | The regular full page |
| Wide pages with a grey panel per row (`.page-row`, `.page-rail`) | One card with rows, as Settings |
| The Librarian's notebook, the reader card, Save and Cancel | The answer box; editing in place |
| Grey loading blocks, spinners, "Loading…" | `<PageLoading />` |
| Darkening or blurring the page behind a dialog | `.scrim` |
| Chapter summaries under titles | Titles alone |

## Designing something new

Please do. The best screens here were nobody's pattern first: your name lettering itself onto a cover, a week you paint,
a book that opens where it stood. Each came from its own task, and none could have been copied from another screen. What
carries over is the voice: ink, paper, dots, one red step, the books as colour.

1. **Find the job.** One sentence: who is here, what did they just do, what do they need next. Ask whether the screen
   should exist, or whether an existing one could carry it. List every piece of information and drop what nothing uses.
2. **Find its neighbours.** Open the screens before and after yours, running, on desktop and phone. Yours should feel
   like the step between them, usually by the same shell and the same object carried along. It needn't share their
   layout.
3. **Look for the idea.** What could *show* the answer instead of explaining it? Usually it is a book, doing something
   real. It can be a new object or control too, if the task has a shape of its own. Skip this if the screen is plain
   work: Settings has only good order, and that's right.
4. **Try two or three options that truly differ** in structure, not in colour or spacing, at least one of them not based
   on a screen that exists. Keep one recommended, and say in a sentence why the others lost. For a small change, one is
   enough.
5. **Draw every state with real content**: empty, filled, the longest real name and title, error, busy, done. Both
   widths.
6. **Finish it.** Polished here means: edges line up; gaps come from a rhythm you can name; the eye lands on one thing
   first; text is never cramped against a line; nothing jumps between states; and nothing is there only to decorate.
   Take one thing away and see if anyone would miss it.

Build from the real components where they fit, then put a screenshot beside its neighbours. If you can tell which one is
new because it is louder, it is not finished.

**Who says yes** is in [CONTRIBUTING.md](../../CONTRIBUTING.md#what-needs-a-yes). In short: a new or changed screen
needs a proposal with a picture of it between its neighbours, and a teammate's yes. Josef's yes is needed for the design
language: a token, a font, another use of red, another dark area, a new kind of moving thing, or a change to the shelf,
the open book, the Librarian, the brand or anything under [What is firm](#what-is-firm). A product question, such as who may join or what shows on
a book, goes to the team. The rest is yours: decide, and say in the pull request what is new. The yes is for the
finished idea, so don't shrink the sketch to avoid asking.

Once something new is approved and live, and used twice, it gets a short entry under Parts. A choice Josef makes goes in
`decisions.md`. If it replaces a rule here, edit the rule; never add a second one below it. Keep this file under 400
lines.

## Before you ship

Take screenshots at 1440 × 900, 1280 × 720 and 390 × 844, and answer from the pictures:

1. What do I see first? Is it the one thing that matters?
2. Is there exactly one red button, or none, and does it say what happens? Is it on the first screen?
3. Is anything from the Retired table in the picture?
4. Is there a sentence I could delete? A label, icon or line?
5. Is the wordmark exactly where it is on the pages before and after?
6. Do the left edges line up? Is any gap different for no reason? Is a lone item wrapped onto its own line?
7. Does the longest real text fit? Does anything touch an edge?
8. Beside the reference pictures, does it look like the same hand made it? And does it have the shape of its own task,
   or did I fill in an existing screen?
9. Is there a picture of the error, the empty and the busy state?
10. By keyboard: can I see where I am (a 3px ink ring), in order?

Then `python3 scripts/check.py`, and attach the pictures to your pull request.
