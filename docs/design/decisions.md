# Design decisions

Decisions Josef has made about Trove's look and feel, as a log. Mostly newest first; a few of the newest are at the end. A line
starting "Reversed", "Replaced" or "Changed" under a heading means the entry no longer holds. To build something, read
[system.md](system.md), not this. Files named in entries from before 2026-12-05 may now be in [archive/](archive/).

## 2026-12-16: the design guide is a base, not a fence (Josef)

- "Fill the gaps but still allow for freedom in design and building on top of this, this should serve as a base, it doesnt prohibit other
  designs or unique implementations where the use case demands one."
- `system.md` now lists what is firm in one short section; everything else in it is a default with its reason. New entries: picking
  times, dialogs, menus, files, the cover studio, emails, words, accessibility.

## 2026-12-16: joining, for CWRU only (canvas page "Sign in and join", board JoinCwru; approved by Josef)

- For now, only people who study or studied at CWRU can join (`docs/trove.md` §9.2). Join asks it in one row titled "At CWRU" (Josef): Student,
  Alum or Neither. It comes first. "Neither" replaces the rest of the form, in place, with a short line and the way to the shelf.
- City and state (was "City"), program as a plain field, and class year stay in the résumé box before the interview, all optional.
- The founder checkbox goes everywhere (Josef: "I just wanted the 'founder' checkbox removed").
- The closed 3D book keeps floating on the left, unchanged. On a phone, first and last name share a line.
- On a phone there is no join sheet over a book: asking to check it out opens the regular page, with the book carried through.
- Set aside the same day: "Who are you?" as its own page (its board is removed), and the library-card version of it.

## 2026-12-13: with no book to pick, the Librarian is reading in the pick band (canvas page "Open library", board PickEmpty, A; approved by Josef)

- When no other member's book can be checked out, the pick band keeps its height and rays, with the Librarian's spectacles where the book would be and the line "I’m reading the newest books on the shelf. My next pick will be waiting here." There is no button. On a phone the band hugs its words, with the spectacles small at the top right.
- The short band (B) was set aside. Recommending an unjoined author's book instead (C) was not approved: the Librarian recommends only books that can be checked out (12-07).

## 2026-12-13: a cover name gets a label only where a letter loses its edge or a shape runs through it, and the name is a calmer byline (canvas page "The book", board CoverNamesTune, rounds 1 and 2; approved by Josef)

- A label shows where the paint around a letter is within 1.5:1 of the ink over more than 22% of the two worst letters' edges, or where a shape runs through a letter (its ring's L* spread 10 or more, over 17% within 2:1 of the ink). A gentle tonal sky never earns one (Josef: "a few unnecessary name background blocks"), and threads, petals and surf keep theirs. Labels on the test covers went from 31 to 18. Blossom (Desai) and sea cliffs (Al-Sayed) stay without one, "as is".
- The name is smaller and sits lower: 12px instead of 13, still 700, tracking .13em, 12px under the title, and an even margin inside the label (Josef: "the balance is still not right").

## 2026-12-10: top-bar tabs, polished (board NavTabs)

Josef asked for the tabs to be less cheap; after three rounds of new styles were turned down ("too radical, just polish
the current"), he approved today's tabs polished: each tab a 40px box (the wordmark's height) centred on its line, 5px
corners, 16px/700 caps; hover ink 8%, pressed ink 14%; the current page marked by a short 3px rounded ink bar just under
the word, inside the box, in place of the full-height underline at the bar's foot; focus a 3px ink outline. Only the tabs
are spec; the rest of the bar on the board is a rough redraw.

## 2026-12-07: no red ink on the book; the review is StartRevealOne frame 5

- Josef: "I want the red ink on the book removed from the app". The Librarian's handwritten sign-off under the title
  (approved 2026-11-19 with the notebook, built at the reveal 2026-11-24) is gone from the review, the API and the
  docs. The red-ink exception now covers only the Librarian's pencil in the interview: its marks on the answer and
  its notebook.
- The review after the reveal is StartRevealOne frame 5, "The book opens": no Librarian line above the book (Josef had
  "Here is your book. Edit or remove anything that doesn't sound like you." taken off the frame), the open book, and
  red "Put it on the shelf" under it on the left with no shadow. It replaces StartReveal frame 6 (2026-11-24).
## 2026-12-10: the contents page shows the whole scene under a dot screen, and summaries are gone (canvas page "The book", board ContentsScene, "B without summaries"; approved by Josef)

- The whole painting sits behind the contents page; the words sit on a paper dot screen, with no paper boxes behind titles or numbers. The long soft fade (A) and the narrower contents (C) were set aside, as were the denser screen (B1) and the lighter art (B2).
- Chapter summaries are dropped completely: from the contents page, from the contents beside a chapter, from My book, and the AI stops writing them. Rows are 9px above and 10px below each title.

## 2026-12-10: a hugging label under a blended author's name, only where measured (canvas page "The book", board CoverNames; approved by Josef)

> **Replaced 2026-12-13 by "a cover name gets a label only where a letter loses its edge", above**.

- Where the name lands on busy paint, it sits on a flat label in the cover's ground colour, as wide as its widest line. Everywhere else, no label.
- When it shows is measured per book (more than 2% of the name's area under 3:1 with the ink), so it never appears unnecessarily. The soft wash, dot cloud and letter outline were drawn and set aside.

## 2026-12-09: no mark on the CWRU line; short rules beside The author (canvas page "The book", board CwruMark; approved by Josef)

- The tick goes and nothing replaces it: "nothing before the lower line ever, no dots". Six ornament options (hedera, asterism, diamond, §, shield, dot) were drawn and set aside.
- "The author" gets a short rule on each side: 40px, 1.5px, its own grey, 14px from the words. Short was chosen over long.

## 2026-12-09: several people in search, not chosen; the match in bold (Josef)

- **SearchMany (canvas page "Search: several books") is not chosen.** Josef: "I don't like the 'Three people, three ways in' designs, let's leave what we have today". Today's search stays. When the Librarian finds more than one person (up to three), the second and third picks also get the Librarian's explanation above their quote as you step sideways to them. The board is marked "Not chosen".
- **The match, marked in the quote (board `MatchMark`, canvas page "Librarian search"; approved by Josef):** for a book found by the words you typed rather than by the Librarian, the quote is a sentence from the book that holds those words, and the matched words are set in bold. Three options were drawn on today's search (an ink underline, a dot-tone band in the book's colour, bold). Josef: "option C, just the bolding of the text looks best, approved." Bold only: the rest of the quote stays as it is. The words search returns only book ids today, so the sentence and where the words sit in it are new API data.

## 2026-12-07: when something goes wrong, sitewide (canvas page "When things go wrong", board ErrorPages; approved by Josef)

- **One page, four kinds:** not on the shelf, something broke, no connection, the Librarian is away. Each has one
  line in the Librarian's voice and at most two next steps.
- **The Librarian is the scene,** large, on a full-screen dot floor in the kind's own colour, with a dot shadow.
  The first version (a shelf with covers) was too basic, and used strata covers, which leave the app.
- **On a phone the Librarian sits above the words.**
- **Calmer motion than the interview,** and one pair of spectacles on screen at a time.
- **The Librarian away is mostly not a page:** the interview changes in place; search loses only the note, and
  only the dozing spectacles in the field are new. The board's search page is a sketch, not a redesign.

## 2026-12-07: ending the adding round early (canvas page "Interview, redesigned", board AddingEnough; approved by Josef)

- **Only the adding round can end early.** Once one real answer is in, "That's enough. Write the changes" appears.
- **A button, not a link,** styled like Speak, so the screen has one kind of secondary button. Red stays Send answer.
- **Placement:** the head row's right end on a desktop; full width under the box on a phone.
- **Words aren't lost:** with words in the box it reads "Send this, then write the changes".
- **Pressed:** three dots in the button and everything else waits; a failure shows the error box and keeps the words.

## 2026-12-07: your book and settings, one page (canvas page "My book", board Profile; approved by Josef, with the merger of My book and the profile)

- **Josef:** retire My book as its own page. Your profile (the avatar) opens your book, and the settings sit under
  it. My book looks good; the settings need polish.
- **The page.** The top is My book as it is: the title, On the shelf, the open book, and the Librarian's question.
  Settings starts under a 3px ink rule, 96px below. /settings lands on the same page at Settings.
- **The nav.** "My book" leaves the nav and the phone menu. The avatar carries the nav's 3px underline while you are
  on this page.
- **One block (Josef: no free-floating settings).** All of Settings sits in the interview's setup card: white, the
  heavy ink line, caps labels, and the setup card's chips and outlined buttons. Each part is a row inside it (the
  label and one short line at left, the controls at right), split by 1px rules. The card's sunk foot holds Sign out
  and Delete your account; deleting opens in that foot.
- **The Librarian is alive (Josef).** The question's spectacles are the interview's animated Librarian on its
  resting loop, not a still mark.
- **The question's box takes the book's colour (Josef).** The floor's dots in the cover's colour rise from the box's
  bottom and fade out by about 70% of its height. The answer box stays white over them.
- **No Save buttons.** Settings save themselves, as the book's text does. A box saves when it is ticked; a field
  saves when you leave it or pause for 1s. "✓ Saved" shows by the row's name for 2s.
- **Email** uses the On the shelf switch, so the page has one kind of on/off. The line about account emails goes.
- **Contact details.** The email is a locked field like LinkedIn and Phone: sunk paper, a grey line, and "Always
  shared" in small caps inside it at the right. The black badge goes. (Josef: the email was too loud for its label.)
- **One type scale (Josef: polish the hierarchy).** Row label in caps, 14px, ink; its line 14px, ink-2; field
  labels 14px 500; every value, choice and switch label 16px. Nothing in a row outweighs its label.
- **Invite an alum (Josef: simple, it's not a big deal).** One outlined button, "Copy an invite link": it makes a new
  link and copies it. No list of links.
- **The switch (Josef).** Redrawn: 56×32, a 22px knob rounded 3px, exactly 3px in from the edges.
- **No red in Settings:** red is the primary action, and nothing here is.

## 2026-12-06: Librarian search is its own view, small and calm (Josef)

- **Round 1 is scrapped.** The lean, desk and new-shelf boards are gone. Search opens its own view with the
  library hidden, and the books arrange and move on screen.
- **Never the whole library on screen.** A small, pretty arrangement (about a dozen books) holds the search;
  the rest of the collection is a swipe or a few letters away, and the full set is browsable as a list at any
  moment, mid-query included. It must work for libraries of 100 to 300 books.
- **The carousel it is.** Josef dropped the shelf, the room and the gathering, and asked for more ways to build
  the carousel. Three variations drawn for his pick: the ring (SearchCarousel), the wheel (SearchWheel) and the
  spiral (SearchSpiral).
- **Round 3: more shapes, a new kind of question.** Josef kept the ring and the spiral and dropped the wheel. The
  One Question must not be a choice between groups of books: it is a small interactive control of its own, and
  the books re-sort and recycle behind it. New shapes have covers that don't all face you. To save effort, each
  is drawn as one still in the overview (SearchMain): turntable, round bookcase, orbit and two decks, with two
  question controls (turning words; a scale and a switch). Full step-by-step boards only for the ones he picks.
- **Round 4: arrangements, not carousels (Josef).** Round 3's orbit, two decks, turntable and round bookcase are dropped
  (tilted, copied or flat). Books are real 3D objects. A few at a time are set out the way a bookshop would, so where a
  book stands says how well it fits, and the arrangement moves smoothly as the ranks change. Hovering opens any arrangement
  into one browsable row. Drawn: the pile, the file, the table and the ledges, beside the ring and the spiral. The One
  Question's look is on hold until the arrangement is chosen.
- **Round 5: books rising from the bottom edge (Josef's idea).** The results peek up from under the screen. The best fit is
  in the middle, almost whole, and the others sit lower toward the sides. Two versions are drawn: the rise (upright) and the
  hand (fanned like cards, each over the one to its left so every title's corner shows).
  Then nine books instead of five, with gentler height steps. The best fit lies on top of all, and the others are layered
  outward like cards, so its title stays whole.
  The hand refined (Josef): layering symmetric on both sides, every book further out tucked under the one inside it, and a
  shallower bend (the fan turns about a point about twice as far below). The books just right of centre lose the first
  letters of their titles under their neighbours.
- **Picked: the hand (Josef, 2026-12-07).** Worked out in full on a new board, `SearchHand`, eight steps on desktop and
  phone: the hand, typing re-deals it, the pick rises out of the middle, hover opens the row, the list, one question as
  three small hands, answered, dealing on through the collection. On a phone the hand rises from behind the field. The
  other arrangements and the ring and spiral boards are removed; `SearchMain` is now the overview of the hand.
  Open for Josef: on a phone, does a first touch open the row (drawn) or the book?
  Then (Josef): the row is the browse view, so the list and its toggle are gone (seven steps now); the row's books stand
  straight, with no camera tilt; on a phone the hand is held whole in the middle of the screen, not cut off at the field.
  Then (Josef): the pick stays in the hand. It rises a little, and a minimal callout stands above it (the Librarian's
  line, the author's sentence, the way in); a second pick gets a shorter callout with a white button. The three small
  hands for the One Question are dropped: the question now happens in the search bar, which opens into choices, a
  scale or a choose-any set and folds back into a token. The bar has its own board, `SearchBar`, to be polished on its
  own. The scale and choose-any copy is placeholder.
- **The Librarian's symbol, reopened (Josef, 2026-12-07):** the thin pen nib feels generic and off the brand's new
  direction. New board `LibrarianMark`: twelve candidates drawn with the brand's own lettering code (paper face, one
  ink line, block depth, -7deg lean, tone from the foot), each large, small, inline and in place.
- **Picked: the spectacles (Josef, 2026-12-07):** square reading glasses, lettered like the T of TROVE, replace the
  pen nib wherever the Librarian speaks in search: the pick's callout, the question in the search bar, the reading dots.
  Inline they are the plain solid shape in ink, never red; large they take the lettering's depth and tone.
- **The pick opens its page; hover brings up a shelf (Josef, 2026-12-07):** Josef found the pick's callout ugly and
  unbalanced, the hover row bare text on white, and two picks' overlapping bubbles unpolished. Now one component
  serves all three: the book lifts out of the hand, turns square, and its facing page (a white card with an ink line
  and dot shadow) slides out from under its right edge, centred on the book, holding the Librarian's line, the author's
  sentence and the one red button. On hover the books float up onto an ink ledge (the front page's shelf) and the
  hovered book opens the same page. A second pick rises higher in the hand, closed. On a phone the page slides out under the book, full width; two picks show as two dots.
  The spectacles glyph was redrawn from its outline with true bounds, so it centres on the first line of text.
- **Refined (Josef, 2026-12-07):** the pick sits higher, so there is no empty band under the bar. The small spectacles tags
  on closed books are gone. No arrows on the pick: the arrows live on the hover shelf. On a phone the books stand in one
  line across the top, the front one whole, its neighbours behind a paper wash, and the page slides out under the front
  book; steps 3, 4 and 5 keep that same layout. "The rest of the collection" step is removed. Motion is specified:
  books keep their identity between states and travel along one arc, landing with a light overshoot; text never bounces.
- **Choices come from the shelf (Josef, 2026-12-07):** the Librarian's question and its answers are built from the books
  that match, each answer one group of them with at least one book behind it. Never ask about a topic the library has
  no book for. The chosen choice has an even border (no heavier left edge).
- **The scale is a slider (Josef, 2026-12-07):** the staircase took too much room. It is now a slider in the Folio
  style: a boxy channel with a notch at each answer, filled with ink up to the choice, and a square box to drag (white
  face, heavy ink line, dot shadow, two grip lines) that snaps to the nearest answer. The channel runs edge to edge;
  the end labels sit flush with the ends and the ones between are centred on their notches.
- **The search prompt (Josef, 2026-12-07):** “Ask the shelf” is gone. The empty field shows a grey prompt,
  “Ask anything, like “…””, which clears on the first keystroke. The quoted example changes every 5 seconds through
  eight examples, the founder ones first, then a question, a plain keyword, a kind of alum to meet, a place and a worry,
  each one matching a book on the shelf and
  kept to 24 characters so it fits a phone. The list is on the search bar board.
- **Search under the header (Josef asked and approved, 2026-12-07):** the Trove header stays on screen while
  you search. Its own field grows into the search bar, the wordmark and avatar stay, the four links step aside, and the
  hand, pick, question and shelf all happen under it. On a phone the field opens in the header row and the wordmark
  becomes the T. Built as drawn: the phone field in the header at the top, the T, the links stepping aside.
- **Librarian search approved for build (Josef, 2026-12-07):** every search board (header, hand, bar, overview, mark).
  The open questions on the boards are settled as drawn. On a phone the hand keeps its size while typing instead of
  shrinking above the keyboard. The build spec is in system.md, "Build handoff: Librarian search".
- **Interview redesign started (Josef, 2026-12-07; not decided):** the Librarian's notebook goes ("a gimmick"). Board
  `InterviewLibrarian` (page "Interview, redesigned"): the Librarian introduced by its large lettered spectacles, then only
  the small spectacles before each question; one column for the question and the answer; no red marks; when a question
  came from the member's words, those words are quoted above it. Open: keep the notebook's unseen work, the quote, the
  intro book.
- **Interview redesign 2 and the moving spectacles (Josef, 2026-12-07; not decided):** after redesign 1 Josef kept the
  full-screen Librarian, wanted the book back and the glasses smaller, and asked for an expressive, high-quality motion
  identity on the black glyph. Board `InterviewBook`: the open book again (title page with the small spectacles and
  three typed lines, contents; then question and answer pages that turn), full screen only for "That's enough for a book"
  and welcome back. Board `LibrarianExpressions`: the glyph is a spring rig (two lenses that squash, close to a solid lid
  and lift; a bridge whose middle is its own spring, so it bends), nine expressions with anticipation, overshoot,
  squash and stretch and overlap. Rig and timelines: `docs/design/librarian-motion/` (rig.py, motion.py).
- **Interview: no hidden notebook, no quote (Josef, 2026-12-07):** the notebook doesn't keep working out of sight; the
  next question is simply chosen the best way possible (engine work goes to Trove AI once the redesign is approved).
  No quote of the member's words above a question: "they will understand that this is a personalized question."
  `InterviewBook` updated to match.
- **Spectacles: quiet by default (Josef, 2026-12-07):** the expressions approach is liked. Listening (looking at the
  member) is still, with only a random blink every 6-10s; Resting comes after 15 seconds with nothing typed, and the
  first keystroke, word spoken or click plays a new Waking expression back to Listening. The board now maps every
  moment in the app to an expression. Fixed: the bridge poking over the lowered lids in Resting and Noted.
- **Interview: back to today's layout, three directions (Josef, 2026-12-07; waiting for his pick):** the book version
  (InterviewBook) and its empty full-screen moments are dropped; the interview stays as it is today, minus the
  notebook. The red pencil stays, inside the answer box only. Board `InterviewDirections`, one screen three ways, each
  using the screentone ground (dots masked to clear): A the floor (tone rises under the answer box), B the Librarian's
  column (tone column with the spectacles on a white plate where the notebook was), C the caption (question as a
  caption card on a block of tone, the answer laid over it).
  Josef then dropped B; C "has potential". C polished (a framed tone panel the two cards break out of, corner to
  corner) and A and C now have phone views beside the desktop.
  Then: the phone is A, for every direction (Josef: the only one that works spatially). For the desktop, A felt too
  basic and C a little awkward, so a new B: the spotlight, a graded halftone round the screen's edges (coarse to fine to
  clear) with the spectacles, question and answer centred in the light. Waiting for his desktop pick (A, B or C).
  A then lost the dot shadow under its answer box, and no direction labels the box "Your answer" (Josef: obvious).
  Josef picked A for desktop and phone. Board `InterviewA` draws it start to finish on one screen (welcome, first
  question, typing with the red pencil, speaking, sent and reading, next question, resting, enough, the end with the
  chapters filling the box) plus the phone with the keyboard up: no floor, spectacles 34, question 19pt, the box down
  to the keys with Send on top of them; a long answer folds the question to one line. Board `InterviewWelcome` has
  three welcomes for him to pick from: the greeting, question zero, the nameplate.
  Josef: the spectacles float gently while still. Listening now bobs and tilts slowly (4s each way, a few pixels)
  under its blink; the welcome plays Hello once and then floats (new timeline `greet`).
  Josef picked welcome 1 and asked for better type and an entrance. The three centred lines became one serif headline
  ("What you tell me becomes the chapters of your book.") under a small "The Librarian" label, with the other two lines
  as a sans line beneath. New timeline `enter`: drop in from above, squash and blink on landing, eyes wide, sway, Hello
  and wink, then float; first visit only, Hello in place on a return, still under reduced motion. Options 2 and 3 left
  the board. The rig now caps the right lens's lag at 3 units so a fast fall doesn't shear it.
  Josef then dropped the welcome's sans line ("I'll ask you one question at a time. About 10 minutes. Nobody sees
  it until you put it on the shelf."): the welcome is the spectacles, the one headline and the setup card.

## 2026-12-07: sign in and join, in the new language (canvas page "Sign in and join", board AuthUp; approved by Josef)

> **Built**. One line changed since: under "Join Trove." it now says "Your next chapter, from someone who lived it." (2026-12-13).

- **Josef:** polish the login and signup screens to match the new designs.
- **Drawn:** join (with the name filling the cover), sign in and confirm, on desktop and phone.
- **One paper page.** The split, the white form panel and the full dot field go. In their place is the floor of
  dots fading up from the bottom.
- **The book.** It becomes the reveal's 3D book, with no shadow, on the floor in its cover's colour. The floor
  recolours as the paint loop paints each watercolour.
- **The line.** The caption box goes. "You are the author…" sits under the title in plain italic serif.
- **No Librarian on these pages (Josef).** Drawn first with the spectacles before the line; Josef removed them.
- **The email hint is gone (Josef: no longer true).** "Students: your case.edu email. Alumni: ask a Trove member for
  an invite link." is removed from join.
- **Centred.** The book and the form are one group, centred on the page, with the book level with the form's middle
  (Josef: the book was off centre).
- **Motion (Josef).** The book bobs a few px, slowly, as it does elsewhere. Its cover plays the paint loop, and the
  floor eases to each watercolour's colour as it paints.
- **Phone (Josef).** The book gets its own band at the top, apart from the form. Its dots are densest just above
  "Join Trove." and fade up behind the book, which sits in the band's upper part. A heavy ink rule caps the band
  and separates it from the form, which sits on plain paper.
- **Every state (Josef: "design the rest of the states").** Invite used or expired, wrong
  password, session ended, wrong code, busy, and reset (ask, code and new password, new code sent), on desktop and
  phone.
  - **No invite card (Josef).** "Invited by" is hidden, and a good invite has no state of its own: the page is
    plain join.
  - The wrong-code error is "That code isn't right, or it has expired." ("You can ask for a new one." is cut, Josef).
  - **Room under the titles (Josef: too tight).** 24px under the title on desktop and 18px on a phone. The join line
    stays closer, as the title's subtitle.
  - Errors are one white box with the heavy ink line, an ink disc with "!" and semibold text. There is no dot fill,
    because the box can lie over the floor's dots. News, such as a new code being sent, uses the light line and a
    plain ✓.
  - Busy: the button keeps its size and adds three white dots that rise in turn. The other actions dim to 40%.
  - The session-ended line sits under "Welcome back." in the join line's italic.
- **No dots on the cover (Josef).** The mock's 3D book lit its faces with a screen of paper dots, which showed as
  white dots over the watercolour. They are gone: the cover is the watercolour, clean.
- **Code digits centred (Josef).** The serif's line box sat the digits high. Each box trims to cap height
  (`text-box: trim-both cap alphabetic`), so the digit sits on the true middle; checked at 13px above and below.
- **The invite-problem tail is dropped.** "You can still join with a case.edu email." goes with the email hint; Josef
  approved the board as drawn without it. The API's sign-up rule is unchanged.
- **The header.** The manga wordmark and the one link to the other page.
- **Shade.** No dot shadows on the fields, the code boxes or the button.
- **Unchanged:** the copy, the fields and the flows. The invite card and the reset page are not drawn; they keep
  today's design, moved onto the new page.

## 2026-12-07: shelves and book shadows, for search and the library (Josef; waiting for his pick)

- Josef picked **direction 1, tidied** for the search hero. It is not yet approved: he doesn't like the shelf under the
  books or the book shadows, and wants them changed everywhere, the library page included. The 3D hero book loses
  its dot shadow.
- Board `ShelfShadow` on the Librarian search page shows three shelves, each under the hero and on a strip of the
  library page:
  1. **The plank:** a white board face with ink lines, a narrow toned top that the books stand on, and a soft dot
     shade fading down under its lip.
  2. **The floor:** no board, just one fine ink line, with the floor of dots as the ground.
  3. **The bay:** a pale dot-tone back behind the books and a heavy ink ledge under them.
- It also shows two book shadows, close up on the plank, with today's shadow for comparison:
  1. **Contact:** no block behind the book. A short pool of dots on the shelf at the book's foot, densest under it
     and fading out.
  2. **Cast:** a thin strip on the right only, with fine dots thinning to nothing 18px out, instead of the hard 8px
     block.
- **Josef picked the bay for the library.** In search the bay keeps only its ink ledge, with no dot back and no shade
  under it, because search already has its full-screen floor of dots. The search designs now use this. Flow frames 6
  and 7 now show the picked hero (direction 1, tidied) on a floor in the cover's colour, with the row on the bay's
  ledge. The book shadow is still open: the designs show contact (shadow 1) until Josef picks.
- **Rejected designs removed (Josef).** ShelfShadow keeps only the bay and the two shadows: the plank, the floor
  and today's block shadow are gone, and the shadow close-ups now stand in the bay. SearchAI drops direction 1 as
  first drawn; only the tidied version is left.
- **Shadow 3, the wall's own dots (Josef asked).** Instead of a shadow of its own, the dots already behind a book
  (the bay's back in the library, the floor in search) grow and darken beside its right edge, fading back to the
  wall's tone. The patch uses the backdrop's own grid, lined up to it, so there is no second pattern; when a book
  moves, its shadow slides over dots that stay put. A book on plain paper gets none. Cheap to render (one CSS
  gradient and mask per book). Drawn close up, in search and on the library strip; not picked yet.
- **Search hero clears the row (Josef: the gap was too small).** The 3D book is 276 wide (was 300) and its group
  sits at 338 (was 352), so about 40px of floor shows between it and the row.
- **Shadow 3 picked, sitewide (Josef: "love shadow 3").** Not yet approved for build; when it goes over, the rule
  goes with it: **wherever two dot patterns would lie one on the other, the lower one darkens instead**, on its own
  grid (bigger, darker dots), never a second pattern on top. Above all on the library shelf as drawn on ShelfShadow
  (the bay's back). In search the row's books now use it, and the empty place of the book that is up (the slot)
  is the floor's own dots, darker, in place of its own 5px dot tone (which clashed with the floor's 7px grid).
  Build note: the patch's colour must follow the floor's (the cover's colour), since the floor keeps --halo to itself.
- **Shadow 3 redrawn in the dots themselves (Josef: the first version only layered more cleverly).** The shade no
  longer lies over the backdrop: each grid cell it touches gets its own paper and one dot drawn bigger and darker
  (toward ink, and more opaque where the backdrop fades up the screen), so the texture itself darkens. The patch is
  whole cells only, so no dot is ever cut at its edge; the empty slot is the same, its cells inside the slot
  darker. Books with shadow 3 drop the old block shadow. Reference code: `docs/design/shelf/tone.py` (the cell maths
  for the search floor and the bay's back); the build can draw the same thing as an SVG or canvas per shelf.
  Then (Josef): the shade clipped white paper onto the shelf, so it is now drawn under the ledge and never shows on
  it; and the dots grow less (to 39% of a cell, was 46%), with the same darkening.
- **Two more search states (Josef asked; waiting for him), on SearchAI:** *the Librarian asks* (after Enter, only
  when the matches fall into clear groups: the spectacles tilt, curious, then fly up into the bar as the question's
  mark; the wheel stays a shade lighter and hovering an answer lifts its books; the answer folds into a token and
  the best book of that group comes up) and *nothing on the shelf fits* (the fan draws in, the last books sink away,
  the spectacles look along the empty floor and turn back to say "Nothing on the shelf fits that yet." with up to
  three nearby words that have books). To confirm: whether nothing found offers more than nearby words. The
  question's copy ("Where are you thinking of going instead?" and its four answers) is placeholder.
- **Approved for build (Josef, 2026-12-07): SearchAI and ShelfShadow, "everything here is approved".** Spec:
  `system.md`, "Build handoff: Librarian search, round 2". With it, from Josef:
  - **Stepping sideways** (row or chevron): the book is up top at once, with no flight from the shelf. It only turns
    into place, easing round from the side it came from.
  - **One Librarian:** the spectacles move and scale from place to place, never fading out and in. They slide in
    from the left into the question's mark and into the hero's mark.
  - **Timing:** each step waits for the one before. While a question waits, the books do not straighten into the
    row.
  - **Calls:** the implementation session asks the UI design session for anything undefined.
  - **My design calls in the spec:**
    - When the book up top has no note, the spectacles wait small at the end of the search field (Listen).
    - The stepping turn starts 14° further round and runs 480ms.
    - A moving book's shade hides while it travels.
  - Board frame 5 now says that the spectacles park in the hero's words rather than fading behind the book.

## 2026-12-07: search at two speeds, two redesigns (Josef; waiting for his pick)

> **Partly reversed 2026-12-08**: the books move by one rule, not four moves ([smart-search.md](smart-search.md), "How the wheel's books move").

- Josef: the Librarian's AI picks take seconds while only word matching runs, and with one book in the centre a late
  pick swaps out the book you started reading. He asked for two redesigns built around the moving spectacles and the
  floor of dots, one screen each. Board `SearchAI` on the Librarian search page:
  - **1, The desk and the shelf:** word matches stand at once on a shelf on the floor. Picks are set down on the
    Librarian's desk above as they come, where the spectacles sit reading. A pick taken from the shelf leaves its
    place empty in dot tone, so nothing slides.
  - **2, The Librarian walks the shelf:** one shelf on the floor. The spectacles walk along it, reading. A pick rises
    in place, the floor under it takes the cover's colour, and its page opens above it. Books the words missed join at
    the end of the shelf.
  - In both, an open book is never swapped.
- The rest of search (phone, question, hover) gets reworked once Josef picks.
- **Both rejected (Josef).** Search keeps the wheel (the hand) and becomes one flow, now on `SearchAI` in eight
  frames:
  1. The books slide up from under the screen into the wheel.
  2. The spectacles pop up from behind the middle book to the centre and say one sentence (placeholder: "What are you
     trying to figure out?").
  3. Typing runs the quick word match. The spectacles step sideways along the top and the wheel turns with them.
  4. The wheel closes smoothly on just the quick matches.
  5. Enter, or a second's pause, calls the Librarian's long search: the spectacles write. Then they pull the best book
     up out of the wheel (or from under it, if the words missed it).
  6. The rest straighten into one long row on the ledge below. Like the desk redesign, but larger and wider.
  7. Chevrons either side of the big book step through the row, and clicking a row book brings it up. Its place stays
     empty in dot tone. Only the best book carries the Librarian's note.
  8. Open opens the book exactly as it opens from the library, with no change there (Josef). An earlier frame that
     grew the book in place was dropped.
- Josef: the row's books are at least the library's size (176px wide on desktop, as on the shelf). The row runs on
  past the edge as a shelf does. The main book is closer to the row, with no big empty gap.
- Josef: there are no more strata covers, only watercolours. The search mock now uses only the nine watercolours
  (hills, city, blossom, lake, beach, autumn, winter, mesa, lighthouse at dusk), with no two neighbours alike. Older
  boards still show strata as history.
- Josef didn't like the look of the main book (a flat cover beside a white card). There are three hero directions at
  the bottom of `SearchAI`, waiting for his pick:
  1. **On its own floor:** the book turned three-quarters as in the reveal. The floor's dots take the cover's colour,
     and the words sit straight on the paper.
  2. **The open spread:** the book lies open, with the cover art and title on the left page and the words on the
     right, joined by a dot-tone gutter.
  3. **The book in the middle:** the book alone and square on, with the Librarian's note on its left and the
     author's words and Open on its right. There are no boxes.
- **Josef picked direction 1.** Directions 2 and 3 are removed from the board. The 3D book's spine is the cover art
  carried round the edge, as on the reveal page, with no name or white title band. A tidied variant of direction 1
  is beside it, waiting for his look:
  - book and words are centred as one group, with the words centred on the book's height;
  - the spectacles become the small mark beside "The Librarian" above the line, instead of hanging in its margin;
  - the chevrons sit just outside the group.
- Wheel motion (Josef's two moves, plus one): **the turn** happens when five or more of the nine places change. The
  whole wheel turns a step, even for books that come back, and turns back on a delete. **The swap** happens when one
  to four places change: a book slides down and its replacement slides up in the same place, and reordering is two
  swaps. **Opening and closing** happens when the number of matches changes. It is the swap at the ends of the fan.
  Books never slide sideways. The newest target always wins, and keys closer than 90ms apart are gathered into one
  target.
- The Librarian travels only on a turn, along the top of the wheel. On a swap it only glances (the middle three places
  only), it nods once after 600ms still, and it leans back on a delete. It moves at most once every 600ms and at most
  160px at a time. The `glance` expression (the lenses shift toward a place) is new and not yet in the rig.
- **The turn, corrected (Josef).** The two arches don't swap. The books step along the arc together, like the
  circle under the fan turning. Each book takes the next place's size, height and angle. The book to the right of
  the front one slides up over it and becomes the front, and the old front tucks under on the left. There is always a
  front book. On a big change the wheel keeps stepping, feeding the new matches in at the right edge in rank order,
  and the best one stops at the front: the first step takes 160ms, the middle ones 90ms, then it eases out (under
  700ms in all). A single book still never slides past the others. Flow frame 3 is redrawn the same way.
- **Move 4, out and in (Josef).**
  - **Out:** a book sinks and is not replaced. The books beyond it step one place in to close the gap, and the next
    match rises in at the edge.
  - **In:** a book rises between two others. The books beyond it step one place out, and the edgemost one slides off
    the screen.
  - For these to read naturally, the fan is laid out as one ranked list running round the circle: the best book at
    the front, the next best to its right and onward, and the end of the list coming round on the left. This
    replaces the old alternating layout (best in the middle, then left, right, left…). It is a layout call I made
    for Josef to confirm.
- Under the author's sentence, the line is only the name and the chapter's number: "Jonah Weiss · Chapter 2" (Josef),
  on SearchAI, SearchHand, SearchHeader and SearchMain.
- The page's button is just "Open" (was "Open Jonah's book"). This is changed on SearchHand, SearchHeader and the
  generators.

## 2026-12-07: the interview's end runs into the reveal (Josef)

- Josef picked transition options 1 and 2 together. The Librarian holds the wait at the centre (Writing, with
  "That's enough for a book."), steps up to the top and watches the book fly in, then ends as the mark beside
  "Here is your book.". The interview's floor of dots carries into the reveal, so nothing cuts.
- Josef: no waiting line ("The Librarian is finding your titles" is dropped). The wait is only for the three title
  options. The inside of the book is written in parallel and never holds the reveal, since only the cover is
  revealed. **Only one inside is generated, not one per title.** This overrides StartRevealOne's note that "every
  title's book is already being written".
- Board `InterviewEnd` shows two grounds for Josef to choose from. In 1, the floor gathers into the approved halo. In
  2, the floor stays put and its dots take the cover's colour during the paint-in, replacing the halo. New Librarian
  expressions: `write` and `watch` (in `librarian-motion/motion.py`).
- Josef picked **variant 2**, the floor taking the colour. He also asked for a title of your own in the picker, and
  for three options for reaching the cover design, because the Cover slab looked half empty. Board `RevealPick`
  shows the fourth "My own title" row (dashed until used; the cover follows as you type) and three cover options:
  a row like the titles, a secondary button beside Open my book, or a tag under the book.
- Josef picked **cover option 2**: a white "Edit design" button beside Open my book, with no Cover section. The
  own-title row has a grey line instead of a dashed one. The spectacles no longer move out of the way: the book
  rises in front of them and hides them, and they come back with the page as the mark. Variant 1 (the dots
  gathering into a ring) is removed from the board.
- **For implementation:** the reveal's ground is now a floor of dots fading up from the bottom, not a ring around
  the book. The design studio needs a light redesign to sit on the same floor. Not yet sent to the orchestrator:
  Josef will approve everything first.
- **The answer starts at the top (Josef):** the first line had sat about 55px below the box's border. That came from
  the boards: 22px of padding, a 14px paragraph margin and a 58px line height. Now there is a small top padding, no
  paragraph margin and an ordinary line height (1.6). Extra room, a looser line height and a little more top, comes
  only when the red pencil adds a note. The live app's box should match this; don't carry the old gap into the
  build.
- Welcome: "The Librarian" sits just under the spectacles, further from the headline.
- Removed from the "Interview, redesigned" page as rejected: `InterviewLibrarian`, `InterviewBook` and
  `InterviewDirections` (direction A has its own board). RevealPick keeps only the chosen cover option. The page now
  holds LibrarianExpressions, InterviewA, InterviewWelcome, InterviewEnd and RevealPick.

## 2026-12-07: buttons have no dot shadow (Josef)

- Josef: "I actually don't like the buttons with the shadows, let's drop those everywhere … too much." The `.btn`
  dot shadow (`::before`, ink dots offset down and right; white dots on dark heroes) is gone from the board
  generators and from all 17 current-system boards on the canvas. The app change is on `josef/no-button-shadow` with
  system.md's Buttons line. Old pre-system explorations (Ident, Manga, Marble, Scandi, Shadow*, SysShelf) keep their
  own button styles as history. Cards and the answer box are not buttons; their tone shadows are a separate call.
- The K3 system draws the same shadow as `.pbw::before`: removed on its 14 boards too (ElevateK3, ElevateI3, the Lib*
  boards, MyBookD2, StartInterview/Join/Now/Open/Paint/Reveal). The My Book seat did StartRevealOne, StartStudio and
  LibrarianMarkPlaces. Unchosen Elevate A, C and K2 keep theirs as history.
- The header avatar tile loses its dot shadow too (Josef, via the orchestrator). The app change is built on the batch
  (cd8f5f5), with system.md's Header line. On the canvas, `.K3 .av::before` is switched off on the 19 boards that drew
  it: the 14 above, InterviewEnd and RevealPick, and StartRevealOne, StartStudio and LibrarianMarkPlaces (published on
  the canvas only; their repo copies belong to the My Book seat). Unchosen Elevate A, C and K2 keep theirs as history.

## 2026-12-06: a search seeds "Help me write it" (Josef)

> **Reversed 2026-12-08**: there is no reader card and no "Help me write it" (`docs/trove.md`, checkouts).

- **A checkout reached from a search starts from that search.** The reader card still opens empty. "Help me
  write it" shows what the member asked the shelf and asks its one question from there, then drafts the card
  only from the member's answer. Reached any other way, it starts as before. Drawn on the Librarian search
  board (SearchMain, "From a search to a checkout"); the search direction itself is still Josef's to pick.

## 2026-12-06: open browsing, the board's last questions answered (Josef)

> **Partly reversed**: the pick is one weekly pick for everyone without a book, visitors included, and the reader card is gone (2026-12-08).

- **The Librarian's pick for signed-out visitors is a sample.** It shows a different shelved book on each visit,
  chosen without an AI call. Its line is a quote from that book's own chapters, so it stays grounded in what the
  author said.
- **Joining from the search panel lands you back in search,** with the field focused, because search is what you
  came for.
- **The reader card belongs to its checkout.** It is edited nowhere else, and a new checkout starts with an empty
  card.

## 2026-12-06: open browsing approved (Josef), ready to build (board OpenLibrary)

> **Partly reversed**: visitors can search, three a day (2026-12-14). The reader card is gone (2026-12-08).

- **Visitors browse without an account.** They can see the shelf and open books. Search and checking a book
  out need an account. Signed out, the search field opens a Join panel.
- **The signed-out top bar has Join only.** Sign in lives on the Join page; two buttons were one too many.
- **One shelf block per member, by state:** Create your own book, Continue the interview, Finish and shelve,
  Your book, and Put it back.
- **Checking out as a visitor:** Join opens over the book, then the code, then you land back on that checkout.
- **The reader card is the note to the author.** You write on the card directly. Its placeholder reads "Your
  note to Maya. Who you are, and what you're trying to figure out." The separate note box was redundant.
  "Help me write it" asks one question and drafts the card only from your answer.
- **A checkout of another book starts with an empty card.**
- **On the author's request, Accept is the one red button.**
- **The phone interview opens on the stacked introduction,** with "Finish later" for anyone who came from Join.
- **Search is left out of this board.** It will be designed as one Librarian experience, once Josef picks a
  direction from the separate study.

## 2026-12-05: the rebrand is approved (Josef), ready to build

- Josef approved the whole board Brand: the manga-lettering wordmark, the T mark and the burst marketing.
- The spec, sizes and files are in system.md: "Build handoff: the Trove brand".
- The SVGs and their source are in `docs/design/brand/`.

## 2026-12-05: brand approved (Josef): back to round 3's letters, tight spacing and a shallow depth (board Brand)

- **Josef:** the deep extrusion was too much. Go back to the original's shallow depth and tight spacing. The
  original letter shapes were nicer too: the redrawn R's bowl had gone thin.
- The letters are round 3's again (T, R, O, V, E) at round 3's spacing (7). The depth is shallow (6, 7 before
  the lean).
- The construction stays: back face, side faces, then the front face, every edge one line weight, tone on the
  face only.
  - At this depth the open faces read as a narrow paper band. I compared open, solid and dotted depth; open keeps
    Josef's pick of C and stays clean.
  - The edge-on fill rule is gone. It turned straight sides black while curves stayed open.
- Each letter's depth tucks behind the next letter's face, with no paper gaps.
- **Josef, after:** make the lines one step thinner, and fix the ball in the crease.
  - The lines are thinner: 3.4 instead of 4.0, and 7 instead of 8 at small sizes.
  - The ball in the R's notch came from the line's rounded join swelling where two edges meet at a sharp angle.
    A flat top fixed it but looked ugly (Josef). Now the notch is a true point, and the face outline sits outside
    the face: a double-width stroke drawn under the fill. The join falls inside the face and is hidden, so the
    crease ends in a clean point.
- **Josef:** the top bar's wordmark gets the tone gradient too. It uses a coarser screen (pitch 9 instead of 6) so the
  dots still read as dots at 44px. Footers and the small mark stay without tone.

## 2026-12-05: brand, shading C picked; the open extrusion refined (board Brand; not yet approved)

> **Reversed the same day by "brand approved"**: round 3's letters, tight spacing, shallow depth.

- **Josef:** go with C, tone on the face and an open depth, but refine the extrusion; it didn't look professional.
- The depth is now drawn as a real solid, painted back to front: the back face, then each side face that turns
  toward the viewer, then the front face.
  - Sides split only at sharp corners, so a fold line shows where a side turns and curves stay one surface.
  - Every edge (face, folds, back) is one ink line of one weight. Before, the back edges were lighter than the face.
- The depth is deeper than before. The earlier shallow depth filled its faces in with line.
- **Josef:** the paper gaps cut the edges and looked bad. They are gone. The letters are spaced wider instead (22),
  with the depth at 11, 12, so each letter's depth ends in open paper before the next letter. Nothing is cut and
  nothing touches.
- A face seen almost edge-on (the R's leg) is filled ink instead of drawn as two lines a hair apart.
- Small sizes keep a solid ink depth: the top bar, footers and marks up to 48px. At 16px the mark is a plain solid T.
- The six-option grid is gone from the board.

## 2026-12-05: brand, the depth becomes a true extrusion; six shading options (board Brand; waiting for Josef's pick)

> **Reversed the same day by "brand approved"**: the deep extrusion was too much.

- **Josef:** the depth looked unpolished. Rebuild it as a true extrusion, where every corner runs back on a straight
  diagonal. The logo itself stays flat; this is only about the depth. Show options for the dot shading.
- The old depth was six stacked shifted copies. That left notched corners, and on black it stuck out past the
  keyline. It wasn't intentional.
- The depth is now computed as the exact shape each letter sweeps when pushed back (a Minkowski sum, flattened to
  one path). The corners are straight inside the R and O as well.
  - The back edges are 75% of the face outline's weight.
  - Counter walls have no line where dots fill them.
  - On black, the keyline wraps letters and depth as one silhouette.
- The T mark and the small cut use the same geometry with solid depth.
- Shading options, A to F:
  - A: tone on the face, dotted depth.
  - B: tone on the face, solid depth.
  - C: tone on the face, open depth.
  - D: clean face, dotted depth.
  - E: clean face, solid depth.
  - F: clean face, depth toned from the foot.
  - The rest of the board shows A until Josef picks.

## 2026-12-05: brand, manga lettering chosen and refined (canvas page "Brand", board Brand; not yet approved)

- **Josef:** go with round 3's C, manga lettering, and refine it. Remove A, B and rounds 1 and 2 from the canvas.
  Use round 3's burst-on-a-cover marketing (from B) instead of the manga panels, with streaks that don't
  pixelate when zoomed out.
- The Brand page now holds one board. Rounds 1 to 3 are gone from the canvas; their files stay in git history.
- Wordmark: TROVE lettered by hand with paper letters, an ink outline, screentone rising from the foot, and a dot-tone
  extrude drawn as one swept slab, so it doesn't double the outline.
  - Letters redrawn: bigger R and O counters, a real R leg, clear gaps between letters.
  - On black, a paper keyline goes round the letters.
  - Small sizes (top bar, marketing footers) keep the extrude, solid instead of dotted.
- Small mark: the lettered T, which replaces the O (it read as a zero). At 16 and 24px it's a solid leaning T
  with a slab extrude, cut off by a paper gap.
- Marketing: ink panels with a real cover in the Librarian's burst, Barlow caps headlines and the wordmark in the
  footer.
- The streaks are SVG wedges instead of a repeating conic gradient. A conic gradient breaks into dashes when
  scaled down, and wedges stay smooth. Each wedge starts at its own radius, so the centre opens as a soft tunnel.
  There are 50 to 56 wedges at 78% white, fading out before the headlines.
- The shelf hero bursts in the approved mocks still use the conic gradient. They can move to wedges if the same
  pixelation shows there.

## 2026-12-05: the scrim goes lighter, sitewide (Josef; boards MobileRedesign and DesktopFromPhone)

- **Josef:** keep the dots, but instead of making the page behind slightly darker, make it lighter, as the shelf does
  while a book opens. A sitewide change to the fixed tier, at his ask.
- The scrim behind the reader, sheets, the phone menu and dialogs is now a paper wash at 76% with ink dots at 34%
  over it (`.scrim` in `tokens.css`; rule added to system.md's fixed tier). It replaces paper 55% with dots 62%.
- Drawn on both boards: the phone's cover sheet, menu and notebook, and the desktop reader spreads.

## 2026-12-05: brand, round 3 (canvas page "Brand", board Brand3; waiting for Josef)

> **Replaced the same day by the manga lettering ("brand approved")**. The line "the book you haven't written yet" was dropped 2026-12-13.

- **Josef:** "We need a new logo and marketing identity."
- **Starting point:** rounds 1 and 2 were drawn before the product found its look. Round 1 was too basic, and round 2
  brought in type and colour the site has since moved past. Round 3 grows each direction from Trove as it now looks:
  ink on paper, screentone, the Librarian's burst, the book object, the shelf blocks' heavy pen line, and red only
  for the action.
- **Each direction shows:** the lockup on paper and on ink, the mark from 16px to 96px, the app icon and browser
  tab, the top bar, a poster, a square post and a story.
- **The three directions:**
  - **A · The unwritten book.** An open book with wavy, splayed page edges that tapers into a long pen nib. The
    spine is the nib's slit, with a solid breather hole. One page is in screentone. Below 32px it is drawn
    separately: a solid nib with the slit and hole cut out. Lower-case Newsreader wordmark; the tagline "the book
    you haven't written yet".
  - **B · The Librarian's tile.** Today's tilted ink square, filled with the burst converging on a book through a
    soft tunnel. Barlow caps wordmark as today. Marketing is the burst on a real cover.
  - **C · Manga lettering.** TROVE drawn letter by letter in heavy, leaning condensed caps, with screentone rising
    from the foot and a dot-tone extrude. Marketing is drawn as manga panels.
- **Critic round, one (fresh subagent).**
  - What it found:
    - A read as a heart, then as a shield or shirt collar.
    - B's burst reads small as a "sparkle", close to the look of AI tools.
    - C's small mark, the O as a book, reads as a zero.
    - Rays ran under B's headlines.
  - Fixed:
    - A redrawn with splayed, wavy page edges, a longer nib and matching page lines on both pages, plus a separate
      small master.
    - Rays cleared from behind every headline.
    - A's cards rebalanced.
    - C's "Find the trove in yourself" line retired.
    - The stacked O dropped from C on ink.
  - Its pick was A, with C's manga panels as A's marketing.
- **Copy** only says what Trove does today. "For CWRU students and alumni" follows the launch community.

## 2026-12-05: shelf blocks in the mocks, and the hero's burst redrawn (boards MobileRedesign, DesktopFromPhone)

- Josef approved the shelf blocks.
  - Desktop: the shelf's first screen now has the approved pair under the hero. On the left is "Your book" (C, its
    book on a screentone ground, with the square arrow). On the right is the interview (D, a tilted pen on the same
    ground, with "Continue the interview").
  - Phone: the "Your book" block is the same block at 76px tall. The phone had no interview block before and still
    has none.
- Desktop burst: Josef disliked the sharp circle round the book and asked for something closer to today's tunnel
  fade.
  - The rays are today's pattern: a long ray and a short one every 10deg.
  - They converge on the book and fade softly into a dark hole from 70px out to 260px, with no hard ring.
  - They fade out again before the words.
- Phone burst, in three steps:
  - First the streaks came from the hero's top-right corner and faded out naturally over the black block, no longer
    cut into a square panel behind the book.
  - Josef found them too fine, too thin and too many, so they became bold rays (2.4°).
  - He then asked for them centred behind the book and fading sooner. They now converge on the cover's centre, one
    every 10°, and fade out between 62px and 126px from it, clear of the words.
  - The rule above the reason is removed.
- **Josef approved everything on the "Trove on a phone" page on 2026-12-05:** MobileRedesign, DesktopFromPhone,
  ShelfBlocks and the lighter scrim. It is sent for implementation, as "Build handoff: Trove on a phone and desktop"
  in system.md.

## 2026-12-05: shelf blocks (canvas page "Trove on a phone", board ShelfBlocks; picked by Josef)

- Josef likes the two blocks under the recommendation minimal and without a shadow, but they read as placeholders.
  A first round (cover band, page with corner, library card; next question, notebook strip, pen nib) did not match
  Trove's design language, said Josef, and was redrawn from Trove's own parts only. Each option is drawn at 1:1, all
  92px tall so any pair shares a line:
  - Your book: A, Folio's spine card with the square arrow; B, your book on the shelf's ink ledge; C, your book on a
    fading screentone ground.
  - Continue the interview: A, Folio's bookmarked line (hatched spine, notched ink bookmark); B, the Librarian's
    next question in her serif voice; C, your chapters as hatched spines on the ledge with a dashed space for the next.
- Second round, same day:
  - Your book: Josef picked C, with the spine line taken off its little book. A and B were removed.
  - He then asked for one more: D, the book's own cover art across the whole block.
  - Continue the interview: Josef turned down all three. B didn't suit him, C wasted space on the ledge, and A was
    unbalanced. They were replaced by three new graphics:
    - D: an unwritten ink page on C's screentone ground.
    - E: a pen nib over a dotted line.
    - F: a large screentone quote mark.
  - The "On one line" pairs section was removed.
- Picked by Josef:
  - Your book: C, with no spine line.
  - Continue the interview: D, on the same screentone ground.
    - Its blank page is replaced by a fountain-pen nib, tilted as if writing.
    - The nib is drawn as an ink barrel, a white nib and one breather hole. Josef asked for less detail, so the
      shoulder line and slit came off. Its line is the little book's 3px ink edge, with the same rounded corners and a solid
      dot for the hole, so the two blocks are drawn alike.
- The board now shows only these two picks and the pair together.

## 2026-12-05: desktop, from the phone redesign (canvas page "Trove on a phone", board DesktopFromPhone; approved by Josef 2026-12-05)

- Josef liked the phone chat and asked that desktop get it too, along with whatever else from the phone redesign
  improves desktop.
- Each phone change was checked against today's desktop at 1440×900, captured from the local app. Four carry over,
  each drawn beside today:
  - messages as a chat with a book rail;
  - a 300px shelf hero, so the first shelf is on the first screen;
  - the reader's button fixed at the foot of the left page over the scene, plus chapter text (still the open
    product question);
  - My book's growing text field.
- Phone-only: the ☰ menu, the full-screen reader, the bottom sheet, the notebook peek and the sticky join cover.
- Josef's changes (2026-12-05): the reader's button goes back under the content, and the left page gets its peeled
  corner back; under the hero, "Your book" and a "Continue the interview" block share one line; the shelf arrows stay
  on the right; the desktop messages page is refined around the bubbles (sunk rail, one centred column, a search-style
  composer); the composer field takes the search field's radius on the phone too. The spreads keep today's spine
  tabs, inner rule and dot shade at the fold. The hero keeps today's burst, with the book on the right on desktop;
  later redrawn at Josef's ask: on desktop the book is centred in the right 440px on a burst drawn for that space; on
  the phone the hero is rebuilt as words left, the book on its own burst panel right, then the reason and button.
  Covers on both boards now take each art's lettering colour, as in the app.

## 2026-12-05: Trove on a phone (canvas page "Trove on a phone", board MobileRedesign; approved by Josef 2026-12-05)

- From Quality's mobile audit: today's 390-wide screens beside a phone-first redesign for each redesign item.
  - The reader (C1, C2): full screen; the cover opens into a title page carrying its scene; a pager that follows the
    finger; a matching close; "Ask to check out" floating over every page. Drawn as key frames with timings.
  - My book (M1, M2): one page at a time, with a Cover tab, growing fields, sticky tabs and the cover chooser as a
    bottom sheet.
  - The shelf's first screen (M3): a compact hero, with the first shelf above the fold.
  - Messages (M7): a chat that opens at the newest message, with the composer on the keyboard.
  - Join (m3): a sticky mini cover while the member types their name.
  - The interview notebook (m2): a two-note peek, a half sheet while the Librarian writes.
- Josef's changes (2026-12-05): the reader's button floats over the page with no bar under it, and a menu at the top
  (☰) replaces the tab bar on a phone.
- Josef, on the open: a mid-swing frame showed a cover-shaped lid over a page-shaped page, which broke the idea
  that the inside of the book is the page. The cover now grows into the page's exact shape before it swings, and
  the grow and swing overlap so the motion never stops. Same start and end. The board adds a live loop.
- Kept as they are: the interview intro, titles, review, shelf landing, checkouts, meeting times, settings, empty
  states and the painting book.
- **Product question for Josef:** should readers see the chapter text, or only the summary as today? trove.md says
  title and summary; the 11-24 chapter-text decision implies the text.
- Patterns recorded in system.md, Additions, "Trove on a phone".

## 2026-12-05: sign in and join, unified (canvas page "Sign in and join", board AuthUnify; waiting for Josef)

> **Replaced 2026-12-07 by "sign in and join, in the new language"**: the dot floor and the 3D book are back.

- **Josef:** a polished, unified sign up and log in, today beside updated, desktop and phone, with shadows that don't
  look weird or noisy, led by the page's purpose.
- **Board:** today's screens (captured from a local copy at 1440 and 390) beside the redesign for join, the typed
  name, an invite, confirm, sign in and the reset.
- **Proposed:** the dot field goes (clean paper, one ledge with the shelf's light hatch, one book). One shade rule: only
  things standing on paper cast a shadow, all the same dot tone down and to the right (the book, the red button). No
  caption-box outline. Join leads with the line set large as type and the path in four steps beside the book (new
  copy, needs a yes). Sign in and reset: the book alone, centred. Phone: the heading sits in the band beside a 112px
  book, so the first field is above the fold. Confirm and Send me a code stay red and check on the press.

## 2026-11-23: My book, a calmer page and a design studio (canvas page "My book"; waiting for Josef's approval)

Josef rejected concepts A and B (the notebook does not belong on My book; it felt blocky, old and unbalanced) and asked for a more airy, considered page with the interview as an important block, and a design studio that is
satisfying and adapts to categories (Strata first, then Watercolour and others, about ten designs each). Boards: how it is now, "a calmer page" (one column, the book alone on the left with its design named, the Librarian's black
panel with the one red button as the one important block, hairlines instead of cards), "the design studio" (a page of its own: stage on a ledge, a shelf preview, category tabs, a grid of designs, Shuffle, Use this design), and
every stage in the new look. The notebook is not on My book. New copy: "Change design", "Design", "Use this design", "Continue with the Librarian". Open product questions: whether the design can change at any time and whether it
changes a book already on the shelf; the red button's label.

## 2026-11-23: five logo options (canvas page "Logo"; waiting for Josef's choice)

> **Replaced 2026-12-05 by the manga lettering ("brand approved")**.

Five ink-only logo options for the website, chosen from twelve ideas against the mission (a book and a person, not a social network), the feel (printed, calm, literary) and the job (16px favicon, 26px header, avatar, one colour, on paper and black):
A Ribbon (the T is a notched bookmark), B Open V (the V is an open book), C Stacked T (the T is two books), D The book (the product's book object with a T), E Stamp (a library date stamp, "Checked out"). An independent critic
reviewed the first render; its fixes are applied (kerning, drawn wordmarks so none depends on a loaded font, true cut-outs, a small master for the book and the stamp). Its ranking: Ribbon, The book, Stacked T, Stamp, Open V.

## 2026-11-19: strata, finished (canvas page "Final designs"), waiting for Josef

> **Reversed 2026-12-05**: strata left the app completely. Every cover is a watercolour. This holds for every strata entry below.

- **Josef:** strata has potential but the execution felt unpolished, game-like, and the arrangement not thoughtful.
  An engraved-line evolution was tried and rejected ("much closer to the original blocky strata").
- **Done** (`docs/design/art/strata/final.py`): the same slabs, finished. No bevel; a hairline paper seam between
  courses; little colour jitter. One muted family of inks, the sun the only warm note. Composed: one hero peak on the
  right third with shoulders, the sun set against its flank, sage framing the left, stone and haze stepping back,
  mist between planes, a calm lake with a glint path under the sun, firs built from courses in a varied cluster.
  Boards `FinalCover` and `FinalBook` (book screen B with the art).
- **Round 2 (Josef: sloppy, pyramids, prefers round 3's colours; then: keep the style, improve only the scene).**
  A masonry rewrite of the blocks was tried and rejected. Kept the round 1 finish; round 3's inks are back; the
  massif is a broad summit with a rounded shoulder and a second summit, the sun in the notch, a coral peak in the
  middle distance; firs laid without ragged ends.
- **Round 3, the cover first (Josef: members pick a cover; the inside scenery follows it, so the cover must be loved).**
  The cover is now composed for its own shape: one big centred massif with a notched summit and a stone cap, a large
  sun behind it like a halo, haze low on both sides, a still lake mirroring the peak, two small firs. Drawn at 2x.
  The book's inside pages are to follow from the cover (not yet redone to match).
- **Josef's rule: blocks touch by default.** No paper seam between courses and no holes where two forms meet (they
  share one boundary in the renderer, `render(touch=True)`). Spacing is allowed only as a design choice: the sparse
  river or lake, mist between ridges, an edge against open sky.
- **Then: slabs stay slightly 3D, with small uniform joints.** Each slab has a faint lit top edge, a soft underside
  and a faint end shade, and a uniform hairline joint (1px at 2x, half a CSS px) under every course and at the end of
  every slab, so each reads as its own piece. Holes and uneven gaps stay out; the joint is the same everywhere.
  Then (Josef: too much white) the joint is no longer bare paper but the slab's own ink lightened 45% toward paper.
- **Round 4 (Josef: preferred the Fresh directions strata).** The finish experiments (touching blocks, joints, tinted
  seams, muted inks) are set aside for this art: `final.py` now draws with round 3's renderer settings, inks and
  elements exactly (bevelled slabs, jitter, ragged ends, groves, `render(touch=False)`), and only the scenes are
  new: the cover's single clean summit with the sun beside it, and the title page's massif, coral peak, sage slope
  and groves. The renderer options added along the way stay available but off for this art.
- **Round 5, laid clean (Josef: messy, weird shapes; plan it properly).** Same look and inks; a `clean` mode in the
  renderer: no slab shorter than a slab and a half, touching forms share one boundary (no holes, no slivers of the
  form behind), tiny leftovers merge into a neighbour and lone specks are dropped, ragged steps only against open
  sky. Skylines from smooth noise (`Ridge(smooth=True)`), calmer tone flicker, the snow cap a snowline under the
  summit, no stripe on the small peaks, clean feet (the cover's art ends on a straight line, the page's runs off
  the page). Checked by zoom on the summit, sun edge, middle peak and foot before publishing.
- **Cover typography (Josef):** the title set left, the full name right under it at the top (class `cov-final`), so
  the art fills the rest of the cover and runs off its foot. The art is recomposed for the taller space. Fixed-tier
  flag as before: the system sets the name at the foot; this moves it under the title.
- **Three more strata covers (Josef: start building variety).** Same style and type, each its own terrain and palette,
  each cover ink taken from its art: desert mesas at dusk (terracotta, sand, plum, gold sun), sea cliffs by
  moonlight (chalk, indigo, teal sea, pale moon), an autumn terraced valley (gold, olive, rust, violet haze, a
  river). Boards `FinalCoverDesert`, `FinalCoverCoast`, `FinalCoverValley`. A long name that meets the art sits on
  the system's white knockout (seen at shelf size on the desert cover).
- **Josef: sea cliffs good; desert and valley reworked. New process rule:** after every art round a fresh critic
  subagent reviews the new art against the approved strata cover and book-screen art, its fixes are implemented,
  and only then is the art placed on the canvas. Round 1 of that: desert ("ship after fixes"): a flat-capped butte
  with sheer walls and a talus skirt, a stepped near-black aubergine shadow edge, a coral sun behind its upper
  shoulder, rose dusk light on the cap, a joined violet back plane, sand only at the foot in broken courses.
  Valley ("needs a rethink"): now autumn terraces as the hero, a stepped hillside with one colour per terrace from
  olive to rust and a pale lip on each, a near-black pine ridge with an amber sun behind its shoulder, the river in
  broken courses at the foot, no lilac hills. New renderer pieces: `River`, `Mesa(talus, top_tint, shadow_slope)`,
  `Terraces(beds, lip)`.
- **Josef: the terraced valley is unusable; rethink it.** Now "autumn hills". A first rolling-hills attempt went to a
  fresh critic ("needs a rethink": the sun merged into the ochre hill, too many inks, flat bands, poplars like
  ladders, holes, a third disc in the set). Rebuilt to its brief: no disc; three rounded domes on one value ladder
  (pale gold at the back as the glow, its crest at half the cover's height; rust running off the left in one face;
  deep forest in front); a clump of four tapering dark poplars on the front crest as the focal point; the title in
  forest green. Renderer: `Ridge(round=True)` for domes; a layer can allow narrower pieces (`min_run`) so trees
  taper to a tip.
- **Desert refinement (Josef: one more pass; no purple).** The violet back plane is now warm peach haze. A fresh
  critic then asked for polish: sheer walls with one ledge, a clean three-step maroon shadow side, no speckle on the
  lit face, a lighter coral-gold sun raised and set behind the right wall, full-width peach haze mesas behind with
  the small butte pushed into them, calm sand over a dark umber base, the picture lifted to meet the type. Done,
  then rebalanced by eye (a broad butte, not a tower). Renderer: `Mesa(wall_ledge, wobble, speckle, shadow_steps,
  ragged)`, `render(jitter)` per cover.
- **Desert, back to the tilt (Josef: the block was worse; wants more of the earlier tilt, plus a smaller foreground
  cliff).** The butte leans right (`Mesa(lean)`), walls stepping out gently down to a four-ledge scree skirt, the
  shade edge a stepped diagonal; a smaller darker cliff in the right foreground. A critic's polish (told to keep the
  tilt): cap no wider than the body, pale gold sun as a clean disc, the foreground cliff at 70% height with three
  clean shade steps, no pink sliver, darker bedding courses on the lit face, warm haze in place of the last mauve,
  a thinner umber base and warmer sand slabs.
- **Book pages follow each cover (Josef: "make the book screen pages follow these covers").** Desert, coast and
  autumn hills each get title-page and contents art (`art/strata/pages_more.py`): the cover's place seen wider at
  the cover's slab size, the hero on the right third, the text over open paper. A fresh critic then asked for more
  presence and framing: heroes raised, a low cliff framing the desert's left, the headland running off the edge with
  bigger stacks and a dark rock at the foot, the gold hill flattened so it reads as a hill and not a rising sun.
  Board `FinalBookMore`: each book opened and on a chapter, the cover's ink on the boards.
- **Pages are full scenes, not zooms of the cover (Josef: the reference page adds far more scenery; one page is
  enough; much more elaborate, cooler environments; redo the desert, its hero not a tower).** Only the title page
  gets art now. Coast: a lighthouse and keeper's cottage on the headland, an arch, a broken line of stacks and a
  misted far stack, headlands receding left, foam at the feet, the moon low under cloud with its path on the sea,
  cloud banks, rocks in both lower corners. Autumn hills: two lilac tiers in mist, a striped gold field beside a
  smaller gold hill, an olive slope with an orange grove, a river with poplars winding out between the rust hill
  and the forest, a cumulus and streaks of cloud. Desert, rebuilt: a wide low mesa and its bench with the sun
  setting behind the right shoulder under cloud streaks, the stepped haze cliff, buttes, pinnacles, an arch, a dry
  wash between dunes, scrub. A fresh critic reviewed the first draft (too few planes, a tower, flat fields); its
  fixes are in. Board `FinalBookMore`: one opened book per cover. The covers are unchanged.
- **The canvas page is now "Covers: Strata", one page per art direction.** Each row is a cover with its book
  screen to the right (`FinalCover`/`FinalBook`, then desert, coast, autumn hills). One book screen per book: the
  title-page art is reused inside the chapters, so no second variant (the contents band) is drawn. `FinalBookMore`
  is gone. Desert page: no clouds. Autumn page: clouds lower and on both sides, clear of the text.
- **Four new strata places, covers only for now (Josef picked all four of the proposed sceneries; book screens
  later).** `art/strata/covers_new.py`, boards `FinalCoverKarst`, `FinalCoverAurora`, `FinalCoverTerraces`,
  `FinalCoverLagoon` on "Covers: Strata", one row each under the autumn hills, the book-screen slot to the right
  left empty. Karst: one tall rounded tower, paler towers stepping back by value, a sampan on a calm river. Winter
  night: the night sky starts exactly at the aurora's upper edge, plain paper above it (Josef), a tall snow peak, a
  frozen lake, a cabin with the one warm window, firs. Rice terraces, rethought after Josef rejected the striped
  ridge: shelves seen from the front, each a flooded pool holding the dawn sky (rose high up, gold low down) with a
  thin dark bank below, the banks bending in a slow wave like contour lines, the low sun on the left. Volcanic
  lagoon: a green cone lit from the left with a short plume clear of the title, a muted teal lagoon, a sandbar and
  two palms. Each round went through a fresh critic with every approved cover and page as reference (Josef: show it
  all the approved pieces, not only the original strata).
- **Winter and lagoon revised, and the karst book screen (Josef).** Winter: the hills lower and soft-shouldered but
  uneven (not domes, "so they don't look like igloos"); the aurora one smooth curve whose curtain and the sky beneath
  it dissolve upward into paper; a log cabin built of level blocks (lit gable wall, dark side wall, shingle roof with
  snow along its top and eave steps, chimney, the one warm window, a door). Lagoon: a lopsided cone with a dark
  barren summit over green skirts, ravines, a small amber vent and a plume clear of the title; palms drawn as blocks
  in the manner of the desert page (a trunk stepping sideways a slab at a time, a crown of level courses). Karst book
  screen (`art/strata/pages_new.py`, board `FinalBookKarst` beside its cover): towers in five planes into haze with
  thin stepped clouds, three tall towers right of the text stepping darker toward us, the water mirroring them with
  their shade broken on it, stepped paddies, a two-tier pavilion, bamboo, a sampan with its boatman and a far boat.
  Each went through a fresh critic.
- **Karst page and volcano fixed (Josef).** Karst page: every back plane's foot runs down behind the paddies over a
  continuous haze floor, so no paper shows under the towers. Volcano redone lower and less sharp: a blunt summit
  on bulging slopes with a shoulder on each side, so its outline steps in and out instead of running straight.
- **Rice terraces, third composition; winter cabin redone (Josef).** The terraces were too uniform; a version
  borrowing the autumn hills' three domes was rejected as a copy ("the cover must still be deeply original"). Now a
  terraced valley seen head on: level flooded terraces step down from both edges into a V, each slope with its own
  uneven heights and reach, the left slope (facing away from the light) darker with deep green banks, the right lit;
  the low sun sits in the notch over a pale blue-grey lake with its path down the water; a hut on the right slope, a
  tree on the left (`StepValley`). Winter: the aurora lower, its upper edge fraying into paper through long
  horizontal gaps, the night a step lighter; the cabin rebuilt larger on a 6 px cell grid (log courses in two tones,
  a snow-edged gable, a snow roof plane against a stand of dark firs, a stone chimney with grey smoke, a lit window,
  a door with a snow step, a dimmer side window, a woodpile of pale log ends, drifts).
- **Terraces texture, cabin roof (Josef).** The stepped valley's shape stays; the terraces "looked like cake", so each
  pool is now water, not a layer: pale sky blue in long runs with openings through it, rose and gold glints gathering
  near the sun, a single green bank under each. The cabin's roof vanished, white snow on white snow: it is now a dark
  shingle gable with only a thin line of snow along its top, on walls laid as log beds, so the whole roof reads.
- **Terraces after two critic rounds (Josef: "too bland, too thin lines", send to the critic twice).** The V stays.
  Round 1: one value band and pencil-thin banks; fixed with deep terraces (a flooded pool of 2 to 5 courses, a dark
  lip, a 2-course earth riser), a near-black anchor, a butter sun half behind two violet ridges, a deep ink-teal lake
  with the sun broken across it. Round 2: it still read as a lake with striped banks; fixed by closing the V partway
  down so the foreground is paddies, the lake a small wedge in the notch, every terrace bowed down toward the middle
  like a contour line and deeper as it nears, the shaded slope violet-grey water on moss risers and the lit slope
  butter and peach water on olive, seedling rows and a bent planter in a straw hat in the near paddies, a stilted
  thatch hut and a dark tree on the crests (`Paddies`).
  Then (Josef: "getting there"): the planter removed, the seedling rows dropped, and each slope's inner edge run as
  one smooth diagonal through the terraces' edges, so the V's profile no longer steps terrace by terrace.
- **Autumn book page (Josef).** The orange grove on the olive slope is scattered, five trees at different heights and
  sizes instead of a line; the river now leaves the hills at the valley floor and winds down toward us with a gentler
  bend, instead of starting up on the slope. The poplars are unchanged.
- **Winter without the cabin; terraces lower with bushes (Josef).** The cabin is gone from the winter cover (the firs
  stay). The rice terraces sit 34 px lower, and clumps of leafy bushes stand on the terraces to break the stripes: a
  broad clump across the shaded left slope, smaller ones on both sides.
- **Desert cover: the butte lowered (Josef: more space for the author).** The butte's top and the sun behind it sit
  16 px lower (world units), leaving a clear band of white under the name.
- **Book screens for the winter, terraces and lagoon covers (Josef: build them out).** `art/strata/pages_new.py`,
  boards `FinalBookAurora`, `FinalBookTerraces`, `FinalBookLagoon` beside their covers. Winter: the aurora lying low
  under the text and sweeping up beside it on the right, hung as separate curtains, night and a few pale stars
  beneath; a tall snow peak and a long range of soft, uneven hills; a frozen lake with the aurora faint in the ice
  and two cracks; far firs along the shore, dark groves in both lower corners. Terraces: the left slope low under
  the text, the right climbing high to the stilted hut; three violet ridges and the sun in the notch over the lake,
  mist across the left; lips lighter and broken so they read as banks; the slopes meet on a stepped diagonal;
  bushes and dark trees on the terraces. Lagoon: the volcano on the right (dark summit, glowing vent, plume leaning
  away), an older island and a small far one, clouds, deep water past a broken line of surf on the reef, pale
  shallows with coral heads, a sandbar with block palms and an outrigger canoe. A fresh critic reviewed the drafts;
  its main fixes are in.
- **The three pages reworked (Josef: none great; every main peak lower).** Winter: the tallest peak and the spike
  on the right are gone, the aurora is one smooth curtain lying low with no gaps, and the lake is now a fjord, dark
  calm water winding back between steep snow walls through a bright snowfield. Terraces: a whole country of hills,
  not two striped slopes: far ridges and the sun, two small finely terraced hills, a lake, three more small hills in
  sage, ochre and peach, a big left hill broken by a forested gully, a right hill of large wide terraces with the
  hut and a waterfall, broad paddies and coconut palms in front. Lagoon: a lower volcano, misty far islands and a
  low jungle island, the reef closing the lagoon in an arc of sand and surf with two palm motu on it, a sand shoal,
  a dense palm forest on the near beach with the canoe. A fresh critic reviewed them; its main fixes are in.
  Then (Josef: the lagoon "so much better"; no critic pass): the palm forest broken up into two loose, staggered
  rows on uneven ground, irregular gaps, each palm its own height, crown and lean, undergrowth between.
- **Rice page: hills meet the ground (Josef: they looked like eggs).** Every terraced hill now has a bell profile
  (a round hill with power 2.2, a third wider) whose flanks flare into the ground instead of dropping straight; the
  coconut palms are replaced by broad shade trees on dark trunks; the waterfall on the right hill is gone; the hut
  sits on the crest.
  Then (Josef: the bottom too straight) the foreground paddies are fields whose edges swell and dip across the page
  (`FieldRows`), each field its own depth, its bank following the wave.
- **Covers keep room for a one-line name at shelf size (Josef, a rule for every new cover from now on).** Measured
  on the boards: at shelf size a three-line title and a one-line name reach world y ~171 of the 236 x 344 cover,
  left of x ~200, so there the art stays below y ~180; only the right edge may rise higher. The rice terraces cover
  is rebuilt to it and to match its book page, still minimal: two bell-shaped terraced hills spreading into the
  ground (peach on the left, a taller gold one on the right with the stilted hut), the sun between violet ridges over
  a small dark lake, wavy fields in front. The volcano cover is lowered for it: the summit, shoulders and bands sit
  32 units lower, the plume starts at the vent and bends right under the name line.
  Then the rice cover tightened (Josef): drawn through a slightly smaller window of the scene (`VIEW`, the cover's
  proportions, about 13% closer); the two hills closer together; less of the fields at the foot; the sun higher and
  larger; the lake's yellow glints and sun path replaced by a paler teal. The name line still clears at shelf size.
- **Three fixes (Josef).** Winter cover: the aurora no longer trails off on the left (one even depth edge to edge);
  "Long Nights, Clear Skies" wraps to four lines at shelf size, so the curtain sits just under that name line and the
  snow hills come down to leave the night between. Mountain lake page: pale lake water lies behind the mountains'
  misty feet, so no paper shows between them and the lake. Desert cover: low sage-olive scrub clumps on the sand, as
  on its book page.
- **Purple in the aurora (Josef), cover and page.** The curtain runs green at the hem, teal, then violet and a soft
  purple in its upper body before it dissolves; the colours climb faster than the height and fade less toward paper,
  so the purple reads.
- **Desert cover: an arch (Josef).** The tilted butte is replaced by a great rock arch of the same rock, the low sun
  seen through its opening (drawn in front of the haze cliff and behind the arch), with one thin spire beside it;
  both stay under the shelf-size name line.
  Then recomposed for balance (Josef): the arch narrower and taller with a tall slim opening, as on the book page, in
  the deeper terracotta, on the left third; the sun setting in the middle; one thin spire on the right; a dry wash
  winding from the foot up toward the sun, scrub along its banks; the near cliff gone.
  Then layered (Josef): the spire moved left and forward, standing on the sand in front of the haze and the sun's
  edge; a blocky cliff in the right foreground running off the edge, so arch, spire and block step toward us.
  Then rebalanced after a critic pass (Josef: still unbalanced). The critic: three equal dark verticals read as a
  fence, the sun was wedged between arch and spire, the weight tipped like a seesaw. Now the arch is the one dark
  focal mass on the left; the spire a lighter, smaller partner close beside it; the sun moved right and set low in a
  pale haze band that rises from left to right to cradle it; a low, darker umber block with a stepped top anchors the
  lower right; the dry wash ends under the arch's opening; three lighter scrub clumps.
  Then (Josef: arch better): the arch throws a shadow right across the sand, darker slabs; the foreground cliff is a
  step lighter and wider.
- **Three relatable covers to finish the collection (Josef picked them: lakefront city at dusk, prairie farm at
  harvest, bay bridge at sunset).** `art/strata/covers_us.py`, boards `FinalCoverCity`, `FinalCoverPrairie`,
  `FinalCoverBay` on "Covers: Strata" under the lagoon, covers only for now. Josef asked for a faster polish loop with
  a critic that judges as he does: his preferences are written down in `art/strata/CRITIC.md` (every rejection made
  in this collection, as rules), each cover was self-checked against it and then went through two rounds with a
  critic briefed as Josef. City: one dominant tower with a setback crown on the right, the rest uneven, a pale far
  skyline with the sun half set into it, warm-lit and slate faces, a warm reflection under the tower, a dark shore
  wedge. Prairie: the low sun half behind a windbreak in irregular groups, a gambrel barn (rust, never the UI red)
  with a domed silo, both throwing shadow right, crop rows and furrow lines converging on the barn, a curving road,
  fence posts at uneven intervals as the dark anchor. Bay: a suspension bridge in muted rust at an angle, the near
  tower tall on the right, a solid deck, the main cable a clean curve dipping below the sun, soft dark hills, a warm
  reflection, a low dark bluff in the corner.
  Then (Josef: city good; barn needs detail, fix the fence; bridge wonky), with a Josef-eye check: the barn larger,
  a gambrel with one continuous cream trim along its roof, a plain framed double door with a dark seam, a small
  hayloft, side windows, board seams; the fence a near run along the lower left, four posts and two continuous rails;
  the bridge rebuilt clean: a level deck with a dark underside, one continuous cable from a shore anchor over the far
  tower, sagging below the sun and easing up to land on the near tower's top, even hangers, one low continuous shore.
  Then (Josef, 2026-11-21: doesn't like the farm and the bridge; remove them, do a forest instead): the prairie and
  bay covers and their boards are gone; `FinalCoverForest` ("Room to Grow", Noah Bergstrom, ink #283d2e) takes the
  slot under the city. A fir forest on a bright morning seen from a trail across a meadow: the trail, an opening in
  the trees and the low sun in it on one axis; one old fir on the right edge, the only thing above the name line,
  with uneven tiers, a missing and a long bough, its trunk and shadow showing; a mid stand in uneven clumps with one
  tall fir leading; small pale firs in the opening; a fir pair and ferns as the lower-left anchor; the meadow edge
  undulating. Two Josef-eye critic rounds. (A first try of bare trunks dissolving into haze read as poles.)
  Then (Josef: build the book screens for city and forest): `art/strata/pages_us.py`, boards `FinalBookCity` and
  `FinalBookForest` right of their covers. City: a long skyline across the lake, the main tower with setbacks and a
  dark spire on the right, the rest in three groups of uneven width built as clean blocks (lit two thirds, slate
  third, shade its own layer so the edge runs straight), a pale far skyline with the sun half set into it, a
  breakwater and lighthouse, three sailboats, the lakefront park with promenade, lamps and trees. Forest: a snow-capped
  ridge far off on the right, haze firs in clumps, the forest in three groups with an opening where the sun sits, the
  meadow with the trail, a meandering creek under a plank footbridge, a copse out in the meadow, the old fir on the
  right edge, young firs, a boulder and ferns in the lower left. Two Josef-eye critic rounds. Pages render a little
  past both edges and are cropped, so no slab start jitters off the page edge.
  Then (Josef: more detail on the city's buildings): facades as a detail layer over each tower's faces: punched
  window grids on most (the shaded face's windows one value darker than its wall), ribbon windows on two with a
  blank spandrel every fourth floor and a base band, vertical fins on the main tower and two others, a sky-lobby band
  and a podium on the main tower, rooftop boxes and masts, and lit windows only in a few groups of two or three in a
  muted warm ink. One Josef-eye critic pass (it caught noisy shaded faces, cake-like ribbons, a jagged overlap and
  stray yellow specks).
- **Book pages flush to the page edge (Josef: apply the city and forest fix to all book screens).** The renderer
  used to jitter where a run starts and ends, also at the page's sides, which left small uneven paper notches along
  the left and right edges. `render(..., flush=True)` stretches a run's outermost column to the edge after the row
  is laid, so it consumes the same random draws: the lake, desert, coast, valley, karst, winter, terraces and lagoon
  pages are pixel-identical inside and only their side edges changed (checked by diff).
- **Cover type trials at true shelf size (Josef: unsure the typography does the art justice; wants three approaches on
  a shelf at the real in-app scale, will pick one).** Board `TypeTrials` on "Covers: Strata" (`shelf/type_trials.py`):
  the app's desktop shelf book (122 x 178 CSS px), shelf name, rule and ledge, at 1:1. A first shelf has three arts
  with one approach each, then one shelf per approach across five covers. A Poster: Barlow Condensed 800 caps 20px,
  the name in Barlow 700 9px under it. B Literary: Newsreader 600 16.5px (the app's book-title face), the name in
  Plex Sans 600 caps 8.5px. C Label: the title in a thin framed label (Newsreader 600 14px), the name on a paper tab
  cut into the foot of the art. A and B put a paper knockout behind the name where older art rises into it. Not a
  decision yet: Josef picks.
  Then (Josef: drop B and C): B and C are now A with the name moved. B: the name in the bottom left corner, on a paper
  knockout over the art. C: the name above the title (three-line titles then run into the taller older art).
- **Shelf book size trials (Josef: the books are so pretty they should be larger in the app, which also helps
  legibility).** Board `SizeTrials` on "Covers: Strata" (`shelf/size_trials.py`): a 1440 px desktop page at actual
  size with three shelves of the strata covers: today's `.book` 122 x 178 (gap 28), 150 x 219 (gap 32) and 176 x 257
  (gap 36), the poster type scaled with the book. Book size is fixed tier (system.md "Book"); not changed until Josef
  picks a size, then the change goes to the design system and the app through the orchestrator.
  Then (Josef, 2026-11-21: "Let's go with largest"): the shelf book is 176 x 257 with a 36px gap (system.md "Book",
  fixed tier, changed with his yes). The type on the cover scales with it (poster type: title 29px, name 13px). Phone
  and the smaller sizes are not decided yet. The hinge (spine) is being reconsidered next.
- **Spine options at 176 x 257 (Josef: should the spine take so much space on the left? three options).** Board
  `SpineTrials` (`shelf/spine_trials.py`), actual size: today's hinge scaled (line at 17px, type at 29px); A narrow
  hinge (a thinner line at 8px, type at 18px); B ink spine (no line, a solid 8px strip of the cover's ink along the
  left edge, type at 18px); C no hinge (outline and dot shadow carry the book, type at 14px). Not decided yet.
  Then (Josef picked A): the narrow hinge. On the 176 x 257 shelf book, a 1.5px ink line 8px in from the left edge,
  the type starting 18px in (system.md "Book", fixed tier, changed with his yes).
- **Strata cover type: A, the name under the title (Josef, 2026-11-21).** From the type trials: the poster type with
  the name right under the title, at the new shelf size: title Barlow Condensed 800 caps 29px, line-height 0.92,
  +0.01em; the name Barlow Condensed 700 caps 13px, +0.16em, 10px under the title, on a white knockout where the art
  rises into it (system.md type roles). Name at the foot and name on top were not chosen.
  Then (Josef: update the cover boards): every cover board on "Covers: Strata" shows the new shelf book (176 x 257,
  the narrow hinge, the new type) under a large cover that is the same book scaled x2.68 (title 78px, name 35px, the
  hinge 21px in), so the large cover previews the shelf exactly. The small book uses the large render to stay crisp.
- **Long fields replace the rice terraces (Josef, 2026-11-21: "not a fan of the rice terraces actually, can we turn
  them into long fields instead?").** `art/strata/fields.py`, same boards (`FinalCoverTerraces`, `FinalBookTerraces`,
  now labelled "long fields at harvest"), same book. The land is a height field seen from above its near edge, so
  long strips of crops (wheat, sage, green, ochre, pale; ploughed earth on the page only) run across it in perspective
  and drape over the swells, shaded where they fall away to the right; a few field boundaries converge on the
  horizon; hedgerows on some strip edges only, never in shade; a low warm sun over a lilac range on the left. Cover:
  one broad swell on the right with a lone tree, a deep green near field. Page: three swells, a lane winding to a
  white farmhouse with a low brown gable roof, trees along the hedgerows, a big tree on the right crest, a deep green
  near field with a tree group. Two Josef-eye critic rounds. The sample blurb still mentions terraces.
- **Comparison shelves removed (Josef).** The type, size and spine trial boards and their scripts are gone now that
  the choices are made (176 x 257 book, narrow hinge, poster type with the name under the title); they stay in git
  history (commits fc05fa5, d22d257, b1882e5).
- **Fields cover: one clear identity (Josef: the page is better, the cover has no clear identity).** The cover is now
  one long field of ripe wheat (golds only) running from the near edge back over the green land to a hedge just
  below a lone dark tree on the crest of the swell; its crop rows converge on the tree; the low sun sits just left of
  the tree, so the two are one focal point; greens either side in strips of uneven width, darkest in the near left.
  The page is unchanged. One Josef-eye critic pass (it found the first version read as a dirt road).
  Then (Josef: no, take the book page as the inspiration: fields clearly separated, bushes in the lines): the single
  wheat field is gone. The cover is the page's farmland kept small: every near field closed by dark hedges on all
  sides, three boundaries converging on the horizon, bushes standing where hedgerows meet, one smooth swell on the
  right with a big tree on its crest, the low sun over the lilac range on the left, a deep green near field. One
  Josef-eye critic pass (it found the fields read as stripes until the boundaries were drawn wide enough to render).
  Then (Josef: polish the book page: a nicely curving road, refined fields, the hill's tree too large, maybe add
  another): the lane is one smooth S-curve (a Catmull-Rom curve through four points) widening from 8 at the house to
  32 at the near edge; the fields are broader and closed by hedges like the cover, four boundaries converging, bushes
  where hedgerows meet; the crest carries three trees of clearly different sizes in a dark ink, each with a short
  shadow; the farmhouse sits a little nearer, whiter, with a broad overhanging rust-brown roof, one door, and a dark
  tree behind its shaded side. One Josef-eye critic pass.
  Then (Josef: the house smaller with slightly more detail): about half its old size (36 x 24 world px), built row
  by row on the page's 4 px slab grid so every piece survives: ridge and chimney, roof, a dark eave overhanging both
  walls, then the lit gable with a two-row door and a window and the shaded side with a small window. Each part is
  its own layer, because within one layer a slab takes a single colour and swallowed the door and windows.
- **Strata art set 1 approved for the app (Josef, 2026-11-21: "this is officially the first set of art ready to be
  implemented into the app, each book should get one at random so that the sample test libraries have some varying
  art").** Ten places, each a cover and a title page: lake, desert, coast, valley, karst, winter, fields, lagoon, city,
  forest. Packaged in `art/strata/set-1/`: the exact canvas files (`covers/`, `pages/`), `manifest.json` (key, name,
  cover ink, files), a contact sheet, and a README with the implementation spec (176 x 257 shelf book, narrow hinge,
  poster type with the name under the title, page art behind the opened book's title page). Each book picks its art
  deterministically from its id, so its cover and page always match and stay the same across reloads.
- **Watercolor covers, first three (Josef, 2026-11-21: a new page, 10 watercolour books over time, the first three
  obsessed over, covers only).** New canvas page "Covers: Watercolor", boards `WCCoverLighthouse` ("Keeping the
  Light", Maren Holt), `WCCoverHarbor` ("Harbor Season", Sofia Marchetti), `WCCoverAutumn` ("The Long Way Home",
  Emmett Clarke); `art/watercolor/` (engine `paint.py`, scenes `covers.py`). Illustrated watercolour, not photographic
  (rejected before) and not abstract: glazes, wet-in-wet, pooled edges, granulation, bare paper as white. Every object
  is painted "loose", built from overlapping wet patches the way foliage is, because clean shapes under a paper
  texture read as clip-art. Lighthouse: a white tower on a grassy point, surf lifted round three rock groups, a pale
  sky with clouds left as paper. Harbor: two wooden boats close in the foreground, a white village on its own
  headland behind with a small campanile. Autumn: a river under a stone arch bridge, golden crowns flowered at their
  edges, the big tree on the right. Same cover object and type as strata. Two Josef-eye critic rounds, their fixes
  applied but not re-reviewed; the critics found the objects stiffer than the washes, so this is round 1 for Josef.
  Then (Josef: "all look pretty, push all, but this time, we wont make the top of the cover white, it can be some
  light (or even dark) color and title will adjust by itself so that there is some variety in the library"; and keep
  round 1 on the board): round 2 is painted edge to edge, on new boards `WCCover{Lighthouse,Harbor,Autumn}2` in a row
  under round 1, which stays as it was (its code is in commit 5813d6b). The lighthouse at dusk (indigo melting to
  rose and gold, the lantern glowing), the harbor under a light morning sky (smaller boats on their reflections,
  muted roofs, a masthead and stay), the autumn river in a golden haze (it now meanders, reflects the sky and runs
  under a real stone arch). **The title adjusts by itself:** `art/watercolor/ink.py` measures the paint behind the
  title (world x 18-200, y 20-175) and picks cream (#f6efe0) on a dark top or the book's dark ink on a light one,
  whichever contrasts more (here 7.2, 6.1 and 6.7 to 1); the name has no knockout, it sits on the paint. This changes
  the fixed cover type's colour rule for these covers, with Josef's yes. One Josef-eye critic round on round 2, its
  fixes applied.
  Then (Josef: "rework the autumn cover, the bridge is kinda half there and half not, cut off, and trees are lazy,
  polish it all up"): a new board `WCCoverAutumn3` beside round 2's autumn, which stays. The glazes are transparent,
  so the old bridge let the trees behind show through half of it; the bridge is now lifted back to paper first and
  built over it: a humped stone bridge with splayed ends sunk into bushes, coursed and single stones, a coping and a
  ring of voussoirs, the river and its far bank seen through the arch, and the arch's ring closed in its reflection.
  Trees are built by `tree()`: a tapering trunk forking into curved limbs that split again, the crown dabbed as
  clumps at and along the limbs with sky between them, the whole crown glazed darker toward its lower right, the
  limbs showing only below the crown; each throws its shadow right. Two unequal firs behind the bridge's left end
  are the cool dark. The river widens toward us with soft wet edges and darker water under the banks; a low rose
  cloud band sits under the title. `paint.rough` now replicates the edge instead of pulling in paper, which left a
  row of white dashes along the cover's bottom edge (the lighthouse has it too; it is fixed there only when that
  cover is re-rendered). Two Josef-eye critic rounds; the second still asked for more (fewer stain-ring edges in
  the oak's clumps, a darker overall value range); its main points were applied and not re-reviewed.
  Then (Josef: river edges "more smooth and not jagged"): both banks are Catmull-Rom curves through the river's
  points, with only a slow wobble and no fine ragging on the water's edge.
  Then (Josef, 2026-11-23: "remove the two older autumn covers"): `WCCoverAutumn` and `WCCoverAutumn2` are off the
  canvas; `WCCoverAutumn3` takes round 2's place in its row.
  Then (Josef, 2026-11-23: "remove the full screen harbor"): `WCCoverHarbor2` is off the canvas; round 1's
  white-top harbor stays, and the autumn moves left to close the row.
- **Lighthouse lantern (Josef: "fix the yellow square in the lighthouse").** The dusk sky skipped a 16 x 12 rectangle
  round the lantern, larger than the lantern, so a square of paper stood there and the glow glazed it yellow. The sky
  now skips only the lantern's own shape (lamp room, gallery, roof). The cap and gallery are a dark Payne's grey,
  and the lamp room is lit from inside, with two glazing bars and a lifted lamp. The re-render also carries the
  `paint.rough` edge fix, so the white dashes along the bottom edge are gone. Board `WCCoverLighthouse2` updated.
- **Watercolour goes abstract (Josef, 2026-11-23: "going forward, prioritize abstraction with the watercolors like
  seen here", the round 1 lighthouse headland, "much nicer than the full detail in the autumn. Produce 4 completely
  new feeling covers").** The rule for watercolour covers from here on: every region is a few large wet patches side
  by side and over each other, each with a pooled rim; flat fills; objects as single silhouettes; no stonework, limbs,
  leaf dabs or ripple marks; where planes meet, a hair of paper rather than glazes stacking to mud. Four new covers
  in `art/watercolor/abstract.py`, a new row on "Covers: Watercolor":
  `WCCoverMesa` ("The High Desert", Lucia Navarro: a deep cobalt dusk over a terracotta butte in uneven strata, one
  violet shade face, cream title at 7.4:1), `WCCoverHills` ("Slow Harvest", Tomas Rinaldi: a pale lemon morning over
  patchwork hills in sage, ochre, apricot and mauve, three cypresses and a small house; olive title at 7.6:1),
  `WCCoverLake` ("Above the Tree Line", Ingrid Solberg: a cerulean sky, a massif with two summits on the right, the
  forest as three dark masses, the mountain mirrored loose in teal water; blue title at 5.4:1), `WCCoverWinter`
  ("First Snow", Hannah Lindqvist: a mauve dusk with a low pale sun, firs as loose glazes, the snow carried by big
  pale violet and blue patches; plum title at 5.6:1). Two Josef-eye critic rounds; the second round's fixes are
  applied and not re-reviewed.
  Then (Josef: "not a fan of the color rectangles on the snow"): the snow's patches are gone. The snow now takes one
  soft cool glaze that deepens toward us with no edge at all, and two long arched drift shadows that swell in the
  middle and lift to nothing at both ends, crisp along the top and melting below.
  Then (Josef: "now they're too jagged, I want some more gentle splotches"): the drift strokes are gone. Over the
  soft glaze, seven rounded splotches of lavender, mauve and blue are dropped in wet, soft-edged with no pooled rim,
  overlapping and of different sizes; the lone fir's shadow is a soft splotch too.
- **Book screens for the abstract watercolours (Josef: "the more elaborate book screens for these 4 new designs, same
  principles as the book screen for the strata covers").** Boards `WCBook{Mesa,Hills,Lake,Winter}` on "Covers:
  Watercolor", built like the strata book screens (`shelf/watercolor_book.py` reuses `final_book_more.py`): the book
  opened on its title page, the page art from `art/watercolor/pages.py` (570 x 684, 1140 x 1368 px). Same principles
  as strata: the same place as the cover as a much richer scene, the text corner (x 0-470, y 0-350) left as paper,
  the art climbing on the right. In watercolour the sky has no top edge: it is a wet wash bleeding out into the paper
  on a gentle diagonal toward the text (the paint engine now renders at page size, `paint.configure`). Mesa: a
  second butte and a spire, talus skirts, a broad pale dry wash, sage clusters, a juniper and a dark rock shelf in
  front. Hills: a hill town with a short campanile, a pale road widening toward us lined with cypresses in groups,
  olive trees, lavender rows, a dark near field. Lake: a broad massif with a shoulder, a cabin and jetty, a canoe,
  the mountains mirrored loose in the water, boulders and a dark fir in front. Winter: the low sun, a dark forest
  band, one dominant fir with smaller ones behind, a cabin with a lit window on the rise, a few fence posts, a big
  spruce and rocks in front, the snow in soft splotches. The text on the page takes each book's dark ink. Two
  Josef-eye critic rounds; the second round's fixes are applied and not re-reviewed. Kept against the critic: the
  hair of paper between the hills' bands, the trait of the headland Josef pointed to.
  Then (Josef: "the houses are too blocky", and the hill town "these too"): every house is now `cottage()` in
  `pages.py`, a small house seen three-quarter on and painted by hand: the gable end toward us and lit, the side
  wall turning away into shade, one roof plane, a dark verge, wobbling edges, each part a couple of loose patches.
  The lake cabin, the winter cabin (snow on the roof, a lit window) and the farmhouse use it; the hill town is a
  huddle of five small pale cottages with tiled roofs and a campanile with a pointed cap. And (Josef: "arranged
  like the strata board, with book and book screen next to each other"): one row per book, the cover at x 0 and its
  book screen at x 680, mesa, hills, lake, winter; the earlier covers without book screens in one row beneath.
  Then (Josef: the winter cabin "still floating over the edge, move it to the right"): it moved right onto the
  rise and sits at the lowest snow under its whole footprint, so no corner hangs over the slope.
- **Four more abstract watercolour covers (Josef: "create 4 new gorgeous original covers").** In
  `art/watercolor/abstract2.py`, each a feeling the set did not have, on a row under the paired books on "Covers:
  Watercolor" (the earlier covers moved one row down): `WCCoverCity` ("After Hours", Marcus Bell: an indigo night
  over a skyline of uneven towers with setbacks and one spire, warm windows lifted out in clusters, the tallest tower
  catching the last glow, its lights broken in the river; cream title 5.0:1), `WCCoverBlossom` ("Second Spring", Aiko
  Tanaka: a blush sky, one blossom tree leaning in from the right, its crown soft pink and mauve clouds of patches, a
  pond with an uneven shore holding the pink; plum title 8.6:1), `WCCoverPrairie` ("Weather the Season", Caleb Hart:
  a dark storm sky, one billowing storm mass on the right over a band of low gold light, a barn under a gambrel roof
  and a windbreak, a pale track into golden fields; cream title 6.0:1), `WCCoverBeach` ("Off the Clock", Leilani
  Cruz: a coral sunset, a large sinking sun crossed by a cloud bar, a gold path on the violet sea, warm sand cooling
  toward us, one palm in a single curve with broad drooping fronds; brown title 5.9:1). Two Josef-eye critic rounds;
  the second round's fixes are applied and not re-reviewed. Kept against the critic: the city's dark navy top, where
  the title turns cream by itself.
  Then (Josef: city good; the blossom "needs some more volume, it's like weirdly L-shaped"; the storm field okay but
  "weird yellow shine behind the barn on the field"; the beach palm "looks ugly", "at least 2 palm trees", the trunk
  "too straight", the top "weirdly shaped", the light on the water not under the sun): the blossom crown is one full
  rounded mass, lit on its upper left and turning mauve to its lower right; the prairie's low light is a band in the
  sky only, nothing on the field; the beach has two palms, a big one curving in from the right and a smaller one on
  the left, each trunk one strong curve tapering upward, each crown a fan of fronds that rise and droop to fine tips;
  the path of light now runs straight down from the sun.
  Then (Josef: "a little more mass to the sides of the cherry blossom", "the palm trees still don't look great"):
  the crown has four more patches at its sides; each palm leaf is now a long crescent, broad in the middle and
  drooping to a fine tip, its leaflets hanging below, the lower leaves in shade, on a thicker bowed trunk.
  Then (Josef: the palms "still looking a little weird", "nice and abstract and pretty", "both of them on the right
  side"): both palms stand on the right, the tall one bowing left over the beach and a smaller one leaning right
  behind it; each leaf is one tapered brushstroke that rises, arches and droops to a point, the crown one dark wet
  silhouette with lighter green in the upper leaves.
- **Autumn simplified into the abstract language (Josef: "simplify the autumn cover so that it uses the abstract
  painting methods ... a little better and isn't so overly detailed ... I do like the color scheme ... the river is
  very defined as opposed to the nice abstract blotches ... I do like the trees").** `WCCoverAutumn3` keeps its
  colours and every tree; the river is an uneven wet shape filled with loose gold, violet and blue-grey patches; the
  banks are one warm wash with a few large patches; the bridge is a few washes with a shaded right side, without the
  stone courses, single stones, coping, voussoirs or ripple lines; its reflection and the trees' reflections are soft
  blotches.
- **Winter page: even aurora, lake back (Josef).** The aurora keeps one depth from edge to edge (the cover's taper
  toward the left end is switched off on the page) and dissolves upward through a much taller zone, a slower
  gradient into paper. The fjord is gone: a lake of dark night ice lies between the hills again, the back hills
  mirrored in it, the aurora faint in the ice, the snow hills in front on either side and a near snow shore.
- **Lagoon page: water filled (Josef: too much white on the right edge).** The reef and lagoon rows now run well past
  both edges and leave no open gaps, so only the pale glints remain.
  Then shade under the palm forest (Josef): darker sand slabs pooled at each palm's foot, thrown a little right, away
  from the light.
- **Cover typography follows the gouache poster, set left (Josef: "redo the cover typography everywhere to match
  closer to 4 · Gouache poster, keep it left justified and name right under").** A fixed-tier change with Josef's
  yes: on the strata covers (`cov-final`, all eight boards on "Covers: Strata") the title is Barlow Condensed 800 in
  caps, +0.025em, line-height 0.95 (58 px on the large cover, 19 px on the shelf), set left in the cover's ink on the
  white knockout; the full name sits right under it in Barlow Condensed 600 caps, +0.24em, as a chip of the cover's
  ink with white letters (16 px large, 7.5 px shelf). The gouache cover's own rules stay as they were. The design
  system's type roles note the exception.
  Follow-up (Josef: lower edges of some titles clipped; no names in blocks): the clipping came from the title's white
  knockout, whose box is taller than the 0.95 line, so each line's box covered the foot of the line above. The title
  has no knockout now (the art never reaches it). The name is plain Barlow Condensed 700 caps, +0.24em, in the
  cover's ink, on the white knockout only.
- **Book screens for the city, blossom and autumn covers (Josef: "do the book screens for blossom, city and
  autumn").** Boards `WCBook{City,Blossom,Autumn}` on "Covers: Watercolor", built like the first four
  (`shelf/watercolor_book.py`), the page art from `art/watercolor/pages2.py`. Each sits to the right of its cover:
  city, blossom and autumn now take the paired rows under winter; prairie and beach (no book screens) one row below,
  the round 1 and lighthouse covers in the last row. City: the indigo night climbing the right with a pale moon, a
  few overlapping towers rising to one spire, soft lights only near it, a long low bridge on broad arches with an
  uneven string of lamps, broken streaks in the river, a deep violet embankment in front. Blossom: grouped blossom
  and green trees on the far bank, a pond with an irregular shore holding the pink, a small footbridge as one solid
  arc between grassy banks, the great tree's crown climbing the right side and reaching out low over the water,
  petals drifting. Autumn: the same golden haze and violet wood, a long flat stone arch in the middle distance with
  a dark fir beyond, the river winding wide toward us in loose gold and violet patches, a broken reflection, trees on
  both banks and the great oak rising on the right. One Josef-eye critic round; its fixes are applied (fewer towers
  and lights, no black quay or lamps, clustered far trees, no railings on the footbridge, a flatter arch, the house
  removed) and not re-reviewed.
  Then (Josef: one part of the blossom tree "unusually faded", "looks like a mistake"; the grass "a little too dark in
  places"; the autumn bridge "less steep at the ends"): the crown no longer fades out softly where it nears the text
  corner (the patches are placed clear of it instead), the grass patches are lighter and fewer with no dark near
  corner, and the bridge is a flat crown easing down into long low ramps at both ends.
- **The daytime lighthouse with the harbor's boats (Josef: "a new version of the day lighthouse that takes the boats
  from harbor and put the cover next to the existing ones (not replace)").** Board `WCCoverLighthouse3` at the end of
  the lighthouse row, the same book ("Keeping the Light", Maren Holt). `art/watercolor/lighthouse_boats.py`: round
  1's lighthouse as it was (commit 5813d6b), plus the round 1 harbor's two wooden fishing boats in the open water on
  the left, kept out of the sea's glazes. After one Josef-eye critic round (the boats at full size pulled focus and
  looked pasted in), they are smaller and step back into depth, the big one near with a shorter mast and no stay, the
  small one beyond it; the hulls are a solid weathered blue-grey and a faded ochre, each with a soft shadow at the
  waterline. Fixes not re-reviewed.
  Then (Josef: "I think I liked the pre-critic pass on the boats"): the boats are back at the harbor's size and
  colours, with the mast's stay; and (Josef: "refine the house ... to be more like the harbor houses") the keeper's
  cottage is painted like the harbor's houses: a pale lit front, a cool shaded side, a terracotta tile roof in
  patches, an eave shadow, two small windows and a door. Round 1's lighthouse board is unchanged.
- **Beach recoloured (Josef: "less all-orange and more gorgeous", then "add some sunset illuminated clouds", then "a
  little less dark, a little more light and orange in the sky ... keep some violet but less night").** The sky now
  stops at the horizon (its washes had been running down over the sea and sand, which is what made everything
  orange): a soft violet top warming through coral to a high peach glow, a cream sun with a peach halo, and five
  long cloud banks of soft puffs, violet on top and lit coral and peach underneath, under the title on the left and
  higher only at the right edge. Below the horizon the light comes from the sky: deep blue at the horizon, slate
  blue, muted aqua only in the shallows, blush beside the sun's path, the path itself broken peach and rose-gold
  dashes; pale cream and pink sand with lavender shadows; the palms (same shapes) dark violet silhouettes. The title
  now takes the dark ink, 4.8:1. One Josef-eye critic round on the first recolour (the sea read as midday, the path
  khaki, the palms translucent), all applied; the clouds and the lighter sky came after it and were not reviewed.
- **Book screens for the beach and the daytime lighthouse (Josef: "now make the book screen for the beach and the
  updated lighthouse").** Boards `WCBookBeach` and `WCBookLighthouse`, each beside its cover in a paired row under the
  autumn row; the prairie cover (no book screen) one row below, the round 1, harbor and dusk lighthouse covers in the
  last row. Page art in `art/watercolor/pages2.py`. Beach: the soft violet dusk warming to coral and peach, two long
  cloud banks lit coral underneath and one higher on the right, a big half-sunk sun, a far mauve point of land, a
  small sailboat, the sea in slate-blue patches with the sun's path broken peach dashes, foam in broken runs, pale
  sand with lavender shade under two palms. Lighthouse: the cover's day scene wider, a pale cerulean sky with clouds
  left as paper, the headland climbing on the right with the white tower and its lantern (only its own shape kept
  from the sky, no paper box), the keeper's cottage and a shed painted like the harbor's houses, rocks and soft surf
  at the cliff's foot, the harbor's two boats at the cover's proportions, gulls, deeper water in front. One Josef-eye
  critic round, the boats and palms held as Josef set them; its fixes are applied (the far point made clearly land,
  the grass tufts replaced by soft shade, one cloud strip dropped; the surf soft and wet and clear of the small
  boat's bow, fewer ripples, a deeper near plane) and not re-reviewed.
- **Five covers in a new theme, still lifes (Josef, 2026-12-05: "5 more new designs, this time in a new theme other
  than environments ... in the same watercolor style").** Everyday objects in the abstract watercolour language,
  each a few wet patches on a wall painted to the top, the objects low or on the right so the title corner stays
  calm. `art/watercolor/still.py`; boards `WCCoverTeapot` ("The Tea Shop Years", Mei Lin Okada), `WCCoverBooks`
  ("Notes in the Margins", Clara Montgomery), `WCCoverFruit` ("Lemons, Mostly", Sofia Marchetti), `WCCoverCello`
  ("Practice, Daily", Daniel Osei) and `WCCoverCranes` ("A Thousand Folds", Hana Mori), sample books, in a new row
  under the dusk lighthouse. Titles at 5:1 or better. One Josef-eye critic round; its fixes are applied and not
  re-reviewed: the cello rebuilt (cello proportions, leaning right, the fingerboard stopping partway, a scroll, the
  window light a warm slant onto it, the bow on the wall); the cranes repainted as wet patches with no drop
  shadows, in varied poses, two overlapping, the coral made rust; the books' even stripes and labels broken up and
  the plant's leaves fewer and larger; the lemons simplified; paper halos removed; darker table fronts and cast
  shadows thrown right. Shadows no longer wrap round the page edge. Still open from the critic: four of the five
  share the wall, table and object-low-right layout.
- **Teapot and fruit replaced by two concepts off the table (Josef, 2026-12-05: "I like the cranes, the books and
  the cello ... I was looking for more varied layouts too, not just items on table").** `WCCoverUmbrellas` ("Under
  One Roof", Owen Gallagher): three open umbrellas seen from straight above on wet slate paving, mustard, teal and
  plum, cropped by the right and bottom edges, each a ring of panels lit on the upper left, shadows thrown right, a
  few rain rings in the puddles; the paving one soft wet gradient so nothing reads as a horizon. `WCCoverKite` ("Let
  Out the Line", Priya Raman): a rust, mustard and cobalt diamond kite riding on the right of a wide pale sky
  warming to apricot, its string a long slack curve to the bottom left corner, its tail of small bows swinging down.
  They take the teapot's and fruit's places in the row; those two boards are removed. Checked by eye at shelf size;
  no critic round on these two.
- **Umbrellas cleaned; the kite replaced by light alone (Josef, 2026-12-05: "love the umbrellas but there is a weird
  white smudge at the bottom ... I don't like the kite, it's too empty, redo another direction for it, focus less
  on items and something else").** The umbrellas lose their rain rings, the only lifted paper on that cover.
  `WCCoverWindow` ("Late Afternoon", Nadia Haddad) has no object: low sun through a four-paned window falls across a
  shaded violet wall as a slanting warm patch (a true parallelogram, the frame's cross left as shade), leaf shadows
  in clusters along a branch dapple the light, and a soft rose bounce warms the wall around it. It takes the kite's
  place; the kite board is removed. Checked by eye at shelf size; no critic round.
- **Five covers for the shape of a story, not a job (Josef, 2026-12-05: "really think about what the app is about and
  what covers people really want", then "do the first 5 ... think about how each one can stand out").** A member's
  book is about a turn, a slow build, a long road, untangling something, helping others or starting out, so these
  covers are metaphors for those shapes rather than objects of a trade. Each owns a signature no other cover has.
  `art/watercolor/metaphor.py`; a new row under the still lifes:
  - `WCCoverDoor` ("The Door Left Open", Jonah Whitfield): the darkest cover. A dim indigo room, a door swung in
    on its right hinge (cut by the page's edge) onto sky, round trees and a gold lawn, its light warming the jamb
    and falling across broad floorboards as a wedge toward the lower left. Its light comes from the right: the
    door is the subject, the one knowing exception to light from the left. Title cream.
  - `WCCoverThread` ("Pulling the Thread", Ana Lucía Ortega): the palest. Linen from above with soft folds; one
    deep blue thread snarled in big loops at the lower left, darker where it crosses itself, leaves the knot in one
    smooth taut curve and winds tangent onto a wooden spool at the right.
  - `WCCoverStair` ("The Long Climb", Kwame Mensah): a spiral stair from straight above on cool grey-blue stone,
    warm treads winding inward, each turn half the last, the seams between turns one continuous wet spiral, riser
    shade always on one side, a pool of warm light at the bottom. No outlines.
  - `WCCoverRipple` ("Small Stones", Grace Okafor): full-bleed teal to indigo water, broad rings widening and fading
    from a bright point low on the left (a lifted ring and droplets), stilled in the title's corner; a ginkgo leaf
    riding a crest at the lower right.
  - `WCCoverBoat` ("Setting Out", Theo Lindgren): a puddle holding the evening sky upside down, peach to violet,
    varied reflected clouds; one small white paper boat low on the right, a darker broken reflection, a soft wake;
    a corner of granular wet pavement at the lower left.
  Titles at 5:1 or better. One Josef-eye critic round, fixes applied and not re-reviewed: the stair rebuilt as a
  true spiral (it read as a dartboard) and moved off the ripple's spot; the door widened to real proportions with
  a leaf and a saturated view; the thread thicker, smoother and larger; the ripple's impact made the brightest
  note and its rings broad wet bands; the boat's pavement made pavement, not a cliff, and its reflection solid.

## 2026-11-19: the book screen is B, the book opens (approved)

- **Josef approved book screen B** (`FreshReaderOpen`) and asked for it to go to implementation **without art**: the art
  inside the book and on the covers is still to be decided. The build spec is in `docs/design/system.md`,
  "Handoff: the open book (book screen B)".
- **Josef: opening is 3D.** Clicking a book on the shelf zooms in on it and opens it up in 3D. He wants a demo before
  anything is pushed, and will likely workshop it with the implementation session.

## 2026-11-19: three ways to show one book (the book screen)

> **Partly reversed 2026-12-10**: no summaries under chapter titles.

- **Josef:** not yet sure how the book focus screen should work. Besides the full book page, two more UI approaches,
  one of them the current app's mechanic (the book opens to its pages) optimised and polished.
- **Canvas page "Fresh directions",** to the right of the strata row, under the note "Book screen":
  - **A, the book page** (`FreshBookStrata`): a page of its own with the book's landscape, the cover as a window
    onto it, the chapters below. Linkable and shareable.
  - **B, the book opens** (`FreshReaderOpen`): the current `BookReader` mechanic rebuilt. Title page with the art
    on the left, contents with one-line summaries on the right; choosing a chapter turns the page and moves the
    contents to the left page. Chapter tabs in the top bar, arrow keys, a lifted page corner. Ask to check out sits
    under the book, the same on every page. Round 2: the open book sits over the shelf shaded in dots, as in C,
    instead of the dark backdrop; the top bar and the button strip are paper.
    Round 3: the page keeps the library's header, and everything for the book is inside the book: Close and the page
    tabs as running heads, page turns at the feet, Ask to check out on the title page and under the contents.
  - **Josef removed "I have one like this" (sparks)** from the book screens (B and C). `docs/trove.md` still plans
    sparks (I5); that product change is the orchestrator's to make in the plan.
  - **Round 4, B built as a book** to be animated as paper: cover boards in the book's own ink, a spine at head and
    foot, stacked page edges, top pages bowing into the gutter (shaded in dots). No page feet (the tabs at the head do
    that job), no redundant page labels, and the shelf behind at 60% opacity.
  - **Josef's rule, from now on:** no explanatory sentences in the UI (such as "A thirty-minute video call, if the
    author says yes."). Good UI should not need a sentence for each interaction. Removed from B and C.
  - **Ask to check out is never under a chapter** (Josef: it reads as checking out that one chapter). In B it sits on
    the title page and under the contents on the left page, so it always belongs to the whole book.
  - **Josef removed C** (pulled from the shelf). The choice is now between A and B.
  - **Round 5, B made minimal for 3D:** each page is one flat plane carrying its own content, so a turn rotates the
    plane about the spine and the content moves with it. Under the pages, one board in the book's ink, the spine at
    head and foot, one sheet of page edge. The round 4 curves and stacked edges are gone.
  - **Round 6, strata art drawn for B** (`docs/design/art/strata/book_b.py`): composed for the title page, not cut from
    A's panorama. The page's text holds the upper left; the teal peak and sun climb the right edge, ranges step back
    to a hazy distance, a lake with reflections and an islet crosses the foot, groves frame both shores. The
    contents spread shows the same place from further back under the list and the button.
  - **C, pulled from the shelf** (`FreshReaderPanel`): a side panel over the shelf, which stays in place shaded in
    dots with the book's slot left open. Previous and Next step along the shelf; chapters open in place; a link to
    the full page (A).
- Generated by `docs/design/archive/boards/reader_boards.py`. Not decided: which one (or which mix) the app uses.

## 2026-11-19: typography for each cover direction, waiting for Josef

- **Josef:** adapt the typography on each cover so it looks polished and well rounded.
- **Done on the canvas page "Fresh directions"** (boards `Fresh`, `FreshLand`, `FreshNew`), in CSS on the live
  title and name, still only the three house faces. Each cover has its own setting:
  marbled paper, one bookbinder's label holding the centred title and the name under a short rule; letterpress, the
  name now tracked rule to rule under a heavy and a hairline rule (`press2.py`), so it reads on the shelf;
  block print, title and name centred on the block; gouache, the title in Barlow Condensed caps in the poster's navy
  and the name reversed out of a navy strip; coloured pencil, a lighter Newsreader in graphite with the name under the
  title; watercolour, Newsreader italic in the indigo of the washes, centred, name under it; cut paper, centred navy
  title and the name in cream on the dark paper at the foot; stipple, the title in spaced caps and three gold dots
  above the name. Titles use balanced line breaks.
- **Fixed-tier flag:** the book title is fixed as Newsreader 600 in ink, top left, and the name as Plex caps at the
  foot. These covers change face, weight, case, colour, alignment and the name's place. Needs Josef's yes before any
  of it goes into the app. The cover inks are art colours taken from each picture; none is the UI red.

## 2026-11-19: two more directions (cut paper, stipple) and three touch-ups, waiting for Josef

- **Josef:** the watercolour is too realistic, like a photograph, so it reads cheap; the coloured pencil is too
  simple; the gouache poster is too childish and its shapes too simple. Two new polished directions, and touch up
  those three.
- **Touch-ups, board `FreshLand`:** gouache round 2 (`gouache2.py`: an alpine lake drawn like a travel poster, with
  shaded peaks, streak clouds and framing pines); pencil round 3 (`pencil3.py`: deeper tones, a cabin and jetty, a
  far shore of firs, reeds, two more pencils); watercolour round 2 (`wash2.py`: the scene as single brushstrokes
  with bare paper between them, not a rendered view).
- **New, board `FreshNew`:** 7. **Layered cut paper** (`papercut.py`): the white cover is the top sheet of a stack,
  cut away to show the layers; moon, stars and window are holes to a glow. 8. **Stippled ink** (`stipple.py`): dots
  only, in two inks, the site's dot shading taken all the way.
- **Flag:** the cut-paper cover uses soft shadows between sheets. The system rule is dot tone for shade, never
  blur; that rule is about the UI, but Josef should decide whether cover art may break it.

## 2026-11-19: two landscape covers that clear to white (gouache, coloured pencil), waiting for Josef

- **Josef:** two more directions with environment art in different styles, edge to edge, that fade or cut to white
  so the title sits on white uninterrupted.
- **Canvas page "Fresh directions"**, board `FreshLand`, at 472 and 122 px wide:
  4. **Gouache poster** (`gouache.py`): dawn over a river town; the sky's top band ends in a hard cloud line (the cut).
  5. **Coloured pencil** (`pencil.py`): a farm road to a lit house; strokes thin out to bare paper (the fade).
- **Pencil, round 2 (`pencil2.py`):** Josef found round 1 interesting but childlike. Redrawn with four muted
  pencils, one hatching direction, tone from line density, crisp ridgelines that dissolve into paper, and one warm
  mark (a lamp and its reflection). The scene is now a lake at dusk. Round 1 (`pencil.py`) is kept for reference.
- **6. Loose watercolour (`wash.py`), added at Josef's request:** one wet-in-wet dusk sky over still water, its top
  edge drying ragged on bare paper. Unlike direction G (sun, three ridges, SVG filters) the sky is the subject and
  the paint is modelled as pigment on paper (pooled edges, granulation, backruns, dry-brush sparkle).
- **Title and name:** the title is the standard Newsreader title on plain white. The name at the foot sits on a
  white knockout over the art, as on the Strata covers.
- **Fixed-tier flag, waiting for Josef:** art on the white book object, as with every cover direction so far.

## 2026-11-19: three fresh cover directions (marbled paper, letterpress, block print), waiting for Josef

- **Josef:** pause the voxel covers. Three other directions tied to paper, books, drawing or painting, one cover
  each, each going somewhere different, thinking about what the site should feel like and what the visuals are for.
- **What the covers are for (my reading, for Josef to correct):** make what a person knows feel like a made object
  worth picking up; tell books apart on a shelf at 122 px; let a member express themselves by choice, never by
  status; stay calm beside the white UI and its one red action.
- **Canvas page "Fresh directions"**, board `Fresh`, each at 472 and 122 px wide on "The Night Shift Knows":
  1. **Marbled paper** (`marble.py`): a full sheet with the title and name on pasted labels. No two sheets match.
  2. **Letterpress** (`press.py`): the title in wood type is the picture, in two inks. Art comes only from the
     author's own words, which fits the grounding rule.
  3. **Block print** (`block.py`): a carved night scene in black and one second colour.
- **Fixed-tier flags, waiting for Josef:** all three put art on the white book object. Marbled paper covers the
  whole cover and moves the title onto a label. Letterpress replaces the Newsreader title with printed display
  type (the live title stays for screen readers). No cover ink is the UI red.
- **Open product question:** who picks what (palette, inks, scene), unchanged from direction H.

## 2026-11-18: cover direction H, round 3: back to Strata, solid and detailed, waiting for Josef

> **Reversed 2026-12-05**: strata left the app.

- **Josef:** the 3D voxel look doesn't work well. Go back to the Strata slabs and refine them with more detail and a
  more solid feel. The voxel page stays on the canvas for reference only.
- **Now (`docs/design/art/strata/`):** courses sit tight with no paper between them; each slab has a lit top edge, a
  shaded underside and occasional seams, so it reads as laid stone. Courses are finer (2px on the shelf, 1.5px on
  small books). New detail: strata bands on a peak, a pale far ridge for depth, water that mirrors the peaks above it,
  and groves standing on trunks. Mist pales slabs toward paper before any go missing.
- **Shown:** canvas page "Strata covers", board `StrataCover2`: design 1 ("the lake", `cover_lake.py`) at four sizes,
  and the seven other designs redrawn with the same renderer.
- **Still open:** the Fixed-tier yes for art on the book object, and who picks a design.

## 2026-11-18: cover direction H, round 2: voxel scenes (replaces the 2D Strata look), waiting for Josef

> **Reversed 2026-11-18**: not voxels. Later, not strata either.

- **Josef on round 1:** too rough and basic. These are book covers, not page art: eventually dozens of designs
  members pick from, each leaving room for the title. Make it much closer to the reference, a 3D scene of small
  cubes, polish it, present a book design, and iterate until it is as good as the original.
- **Now:** the art is a real voxel scene rendered in Blender (`docs/design/art/voxel/`): about 96,000 slab cubes,
  a raking sun from the left, white sky, rendered on white. Design 1, "the valley", is on the canvas page "Voxel
  covers", board `VoxelValley`, at 472, 236, 122 and 92 px wide and on a shelf beside white books.
- **Cover layout:** the top third is empty sky for the title, the art sits in the middle, and the foot is white for
  the full name. Title and name keep white knockouts for long text at small sizes.
- **Still open:** everything listed under round 1 (the Fixed-tier yes for art on the book object, who picks a
  design). The Strata page stays on the canvas for reference.

## 2026-11-18: cover direction H, Strata (stacked-slab landscapes), waiting for Josef

> **Reversed 2026-12-05**: strata left the app.

- **Josef:** experiment with the stacked-slab landscape art from his references (mountains, water and trees built
  from horizontal bars), refined, on the cover and inside the book too, so the white UI lets the art be the hero.
- **Canvas page "Strata covers"**, boards `StrataBook` (one book opened: the cover is a window onto its landscape,
  which runs across the top of the book page), `StrataShelf` (nine covers on a shelf, one book at three sizes, how
  the art is made) and `StrataPlaces` (phone book page, the interview reveal, the checkout once the author says yes,
  the meeting waiting room). Source: `docs/design/art/strata/`.
- **Refined from the reference:** one course height per size (4px book page, 2px shelf) instead of mixed noise; seven
  ink families; light from the left with a clean shadow face; mist made by leaving bricks out, never blur.
- **Needs Josef's yes (Fixed tier):** the book object is "white, outlined, a dot shadow, title and full name only".
  Strata keeps all of that and adds art on the cover, so it changes a Fixed rule. Title and name sit on white
  knockouts where they meet the art.
- **Product questions for Josef, not decided:** who picks a book's landscape (the member, Trove, or the member from
  a short set); whether the reveal's three titles share one landscape or each gets its own; whether the art appears
  beyond the book page (checkout, meeting) at all.
- **Cover art is not UI:** coral (`#E87457` family) is the warm note and is not the UI red.

Pending Josef's feedback.
## 2026-11-19: Kit 3 "Folio" APPROVED by Josef and sent for implementation, without the interview (the interview is the Librarian's notebook)

> **Partly reversed**: its hatching, card shadows and button shadows are gone (2026-12-07 and after). Its small corners and square search field stay.

Josef asked for the polished Kit 3 direction to be sent for implementation. The Kit 3 board now holds only the parts sheet and the shelf front page; its interview frames are removed, because the interview is the
Librarian's notebook (canvas page "Librarian notebook"). Approved by Josef on 2026-11-19 ("I approve all six", relayed by the orchestrator). The six changes to the fixed tier this look makes: cross-hatch shade on card spines and under shelf ledges (dots stay for cast shadows); a 5px corner radius
(8px on the black cover, 3 to 5px on the book cover) in place of square corners; a square search field and avatar; a notched ribbon bookmark on the one line that needs you; shelf arrows that scroll each
shelf in place instead of "See the whole shelf"; the black cover's book has no dot shadow. The genre tabs and filter chips are gone from the front page. Record: docs/design/system.md, Additions, "Folio".

## 2026-11-19: the Librarian's notebook, round 2 (Interview 4; APPROVED by Josef, 2026-11-19, canvas v127)

> **Reversed 2026-12-07**: the notebook is gone. The interview is one question and one answer box; only the red pencil stayed.

Scope answers came from Josef through the orchestrator: red ink (approved as an exception to "red is the primary action and nothing else"), a commentary notebook (chapter, connection, saving,
clip, note), the next question circling or ticking its source, the notebook hidden after the reveal and returning trimmed when the author reopens the interview, and the extras: pasted and
résumé-speak highlight, idle lines, the handwritten sign-off (removed 2026-12-07). Out: doodles, swear strikes, the self-correcting question, the short-answer hold.
Josef then asked, directly: red marker, no bullets in the notebook, text starting just after the spine, a messier and more human notebook (things underlined and rewritten above), and no footer line,
"Only you see this" or "Command and Return sends".
- Canvas page "Librarian notebook": `LibDesktop` (five moments), `LibPhone`, `LibParts`, `LibMore` (idle, paste, sign-off), `LibReopened`. The red exception is recorded in `docs/design/system.md`.
- Approved with the screen: red ink for the Librarian (exception to the red rule), the handwriting face Caveat (a fourth typeface, Librarian's hand only), and the notebook, marks and phone sheet as new components. Josef approved the screen as drawn; he did not list these separately.

## 2026-11-19: one interview redesign, as a conversation (replaces the two earlier ones; waiting for Josef's choice)

Josef removed "The thread" and "Question and answer pages" and asked for a third that is more UX friendly and familiar. Board "Interview 3 · The conversation": the Librarian's
question is a message on the left, your answers are messages on the right (each with Edit), the thread scrolls, and a composer is docked at the bottom with the field, Speak and one
red Send. Skip is a quiet "Skip this question" under the question. Phases stay as index tabs.
- Needs Josef's yes: Return sends and Shift and Return starts a new line (the earlier boards had Command and Return send); the current question at 26px with no leading letter;
  earlier messages stay on the page, which hints at progress (decision 26); a square ink "L" tile for the Librarian.

## 2026-11-19: Folio front page: shelves out of the folder, "My book" beside the bookmark (Josef: no large folder)

On Kit 3's example page the two shelves no longer sit in a tabbed folio card. They are Kit 1's shelf: a name, a rule and "See the whole shelf" over a
row of books standing on one ink ledge with a hatch cast, straight on the page. The genre tabs are gone from this page. Under the hero are two equal
blocks: the bookmarked "Review request" and a new "Your book" block (small cover, title, Open), as in Kit 2. Waiting for Josef's choice.

## 2026-11-18: two new complete interview redesigns on Folio v4 (waiting for Josef's choice)

Boards "Interview 1 · The thread" and "Interview 2 · Question and answer pages" on the Elevate page, each with the question, sending, the next
question setting in, and a phone. Also: the ribbon bookmark on the front page now has a notched, two-triangle bottom (needs Josef's yes: a diagonal cut).
- **1, the thread:** earlier questions and answers stack above as plain cards (with Edit); the open question is the one focal folio at the bottom, with the
  phases as its index tabs and Speak, Skip and Send in its footer. Needs Josef's yes: a growing thread hints at progress (decision 26); 60px leading letter.
- **2, question and answer pages:** a two-page card, black page with the Librarian's question in Newsreader italic and "Skip this question", white page with a tall
  answer box, Speak and Send; earlier answers in a row of plain cards below. Needs Josef's yes: a black page inside a card (the system allows black for the
  Librarian's band only); a growing row of answers hints at progress.

## 2026-11-18: Folio v4: new header, plain list rows, interview rebuilt (Josef: rows, header and interview did not look right)

- **Corners (Josef: not so sharp):** Kit 3 now has a small corner radius, 5px on cards, buttons, fields, tabs, the avatar and the search; 8px on the black cover; 3 to 5px on book covers (first tried at 8px, 12px, 4 to 8px; Josef asked for smaller). Needs Josef's yes: the fixed tier says square corners.
- **Header:** the search field and the avatar are square, 44px, 2px ink, like the buttons (the avatar is an ink tile with white initials and a dot
  shadow; the search has an icon and a "/" key hint). Needs Josef's yes: the system allows a pill for both today.
- **List rows:** plain ruled rows (title, one line of the answer), no square markers, no dotted rules; the selected row has a full-height bar at the left edge.
- **Interview question, rebuilt from scratch:** one composed card (the question with a smaller two-line leading letter, an ordinary answer box, a footer
  strip with Speak, Skip, the hint and the one red Send), phases as index tabs, earlier answers in a plain card beside it. Frames: ask, sending,
  next question setting in, and a phone. Needs Josef's yes: the 68px leading letter (type table stops at 22).

## 2026-11-18: Folio v3 (Josef: too busy, no stripes, shade with cross-hatching)

> **Reversed**: no hatching anywhere (last piece gone 2026-12-07, with the shelf's dot shade).

Folio was too busy and its secondary buttons were unreadable. v3: no stripes anywhere (including under buttons); page thickness and the spine are
shaded with diagonal cross-hatching and dots stay only for cast shadow; tabs are low and the open tab is the page's own paper; the cover is plain
black with one book on a ledge and a compact burst; shelves are one ink ledge with a light hatch below; the dashboard tiles became one bookmarked line.
Then Josef: the paper plate under the Librarian's book looked worse and was dropped. Three ways to stand the book are drawn under the interview (A on the black with a clear halo, B stepping out over the bottom edge, C an open two-page cover). Josef then chose A with Kit 2's full burst and no shadow on the book as the decision for Kit 3; options B and C were removed. The shelf page has the book on the black with the burst converging on a point to its right (as in Kit 2, with a dark faded hole and slightly fewer rays), without its dot shadow (needs Josef's yes: the book object without its dot shadow, on the Librarian's black only). Then Josef: a card is only the card and its dot shadow (the hatched page-thickness layers were removed; hatching stays for the spine and under ledges). Secondary buttons now have a white face and invert on hover (also fixed on Kits 1 and 2). Needs Josef's yes: cross-hatching as the shade
(replaces "dots for shade" in the fixed tier), index tabs, the ribbon bookmark, the large letter.

## 2026-11-18: Folio chosen to refine (Josef: "looks promising")

Kit 3 on the Elevate page is now "Folio, refined", with the shelf front page and the interview question built from it. Added: a stitched
spine, a hatched page edge that wraps the corner, a ribbon bookmark on the one request waiting for the author (no number), a library slip for
that request, a bookend at the end of each shelf, the pick standing on its own ledge, and the phases as index tabs on the interview folio.
Still not decided; fixed-tier flags are listed on the board (hatched edge, tabs, stitched spine, ribbon, bookend, printed cover frame, large letter).

## 2026-11-18: three depth kits for C (Josef: flat and boring, rectangles read as placeholders, drop the diagonal)

Boards "Kit 1 · Stacked sheets", "Kit 2 · Relief" and "Kit 3 · Folio" on the Elevate page. Each is a small UI kit (buttons with hover, press and
disabled, fields, filters or tabs, list rows, surfaces, shelf and books) plus the shelf front page built from it. The Librarian's band is a
plain rectangle in all three; the diagonal is gone. Nothing is decided and no app code changed.

- **Kit 1, stacked sheets:** each important surface and button is the top sheet of a stack of outlined sheets with dot tone beneath; the pick's
  book steps out over the band's top edge. Needs Josef's yes: outlined stacked sheets as a depth cue (7px and 14px offsets); a book overlapping a frame.
- **Kit 2, relief:** raised surfaces and keycap buttons with a solid ink edge and a growing dot shadow; shelves and fields are recessed wells.
  Needs Josef's yes: the hard ink edge (5 to 6px) and recessed paper-sunk wells with inner dot shade.
- **Kit 3, folio:** thick folios with a hatched fore-edge, spine shade, index tabs and a hardcover pick with a printed frame. Needs Josef's yes:
  the hatched fore-edge (line art), tabs in place of filter chips, the printed frame inside the black cover.

## 2026-11-17: direction C, Reading Room (Josef: A's details, but a usable, professional layout)

Josef liked A's details (the page shading, the large letter) and found its cards and lined text box confusing, and wanted a UI that is fast
to use and feels like a professional network, not a game. Board "C · Reading Room" on the Elevate page. Nothing is decided and no app code changed.

- **Layout:** every screen is a top bar, a main column and a side column. The answer is an ordinary text box with Speak, Skip and one red Send.
  Earlier answers are a plain list at the side (reread or fix one there). Titles are a radio list beside one large suggested title. The review
  keeps the red Put it on the shelf in the side card so it is always in view. The shelf has a side column (your book, waiting on you), the
  Librarian's band, topic filters and the shelves.
- **Kept from A, used once each:** screentone falling from the header; a binding shade on the one focal card; the large letter on the question
  and the back cover; the red button pressing into its dot shadow; the ink date stamp; the library checkout card for contact details.
- **Dropped from A:** facing pages, index cards, the ruled-paper text box, the page-turn.
- **Needs Josef's yes:** dot shadow under the focal card and the red button; the binding shade; the large letter (76 to 118px, type table stops
  at 22); the 40px caps stamp word; dotted 2px list rules; and the answers list implying progress (decision 26), shown without a number.
- **Placeholder copy:** "Skip any you like", "Reading what you said…", "Waiting on you / Sam Okafor asked to check out your book", the topic filters.

## 2026-11-17: two ways to elevate the Manga screentone look (waiting for Josef's choice)

Boards "A · Bound" and "B · Inked" on the Elevate page. Each draws the interview question (desktop and phone), the wait after Send, the title
reveal, the book review (and the book being written), "on the shelf" (the moment and at rest), the shelf front page, the checkout contact
details, and hover, press and busy states. Nothing here is decided and no app code changed.

- **A · Bound (print craft):** an open book on a desk; question and answer are facing pages, answers are filed on index cards, titles are
  turned like pages, the shelved date is stamped on the back-cover slip. Needs Josef's yes: the book's dot shadow under pages, cards, slips
  and the red button; a black page inside a white spread for the Librarian's pick; hairline ruled lines on the answer sheet.
- **B · Inked (graphic novel):** every screen is a comic page; the question is a black panel, the answer a panel, filed answers small panels,
  titles wipe in along a diagonal, the shelved moment opens the burst. Needs Josef's yes: black panels beyond the band, the band's slant
  reused, a second burst on the shelved moment, display-size Newsreader italic, a 62px caps stamp word.
- **Both need a decision on progress:** a stack of cards (A) or a strip of panels (B) grows with each answer. That shows progress without a
  number, which decision 26 limits to one late sign.

## 2026-11-09: close-out of the quality notes for the frames

- **Closed (R5-12):** the line under Chapters on the review and on My book now reads "“Show what you said” opens your own words behind
  each chapter. Only you see those." on every frame that carries it, matching the build. The old line called the public summaries private.
- **Everything else tagged Design in rounds 1 to 6 was already applied** to the frames (rounds 1, 2 and 4) or fixed in the build (round 5
  re-check); round 6 has no Design items.
- **Copy the build still owes, written here so it is built from one place** (both are UI items, not frame work):
  - R6-03: when words were left out for a name, say which ones: "I left this out because it named someone or somewhere: Geauga,
    County, Fair. Change those and I'll try again." "Say it again" opens the field with the member's words in it. My book uses the
    same sentence above the question panel.
  - R6-08: the undo question is one sentence for both kinds of change: "Undo these changes? Your book goes back to how it was."
    Add "I won't suggest them again" only when the changes were additions.

## 2026-11-08: quality round 4 applied to the frames (T40)

- **Interview A:** Shape now has two frames (field empty: the red Yes alone; correction typed: red "Send my correction" and a quiet "Yes,
  that's me, ignore this"); the exit link has a words-in-the-field frame ("Send this, then show me my book"); "Back to the question"
  replaces Continue / Continue later; "Saved" no longer sits beside an empty field. New board "A · Other states" draws not enough
  material, writing after a return, a failed load, answer saved but next question missing, the review after rewriting (go back to
  the last version; a rewrite that came back too close) and the other two titles. New board "A · Phone" draws start, reveal (title
  clear of the radio) and review (title, then book at small size, then back cover and stacked quiet links).
- **My book and the rest:** sparks list under the red button when no book exists (R4-06); finding titles and writing book states; undo
  copy with the date (R4-05); the reading caption is Plex 14px sentence case (R4-11); the wait and failed panels lose their headings
  (R4-12); a new chapter hides Now on phones (R4-13); "Nothing from these questions changes your book" (R4-08); a removal's back cover
  card says "Rewritten without this chapter" (R4-10); the back cover is always open and never underlined (R4-03); G4 note fixed (R4-15).
- **Samples (R4-18):** the back cover no longer ends "If you're…, I can tell you…", and sample questions ask one thing without "first".
- **CoverDirections:** it never held the old persona; its sample authors now show full names.

## 2026-11-08: quality round 2 applied to the frames (T39)

- **Applied:** R2-01 (a Removing change type; a back cover that fails says so on its own card, the old one stays, they can still
  confirm), R2-03 (a quiet "Undo these changes" on the done screen and on My book after an update; the book stores its previous
  version until the next change), R2-04, R2-05 (no "round" on screen: "For your next questions", "questions in progress"), R2-06 (the
  reading question is hidden on My book while questions or changes are open), R2-07 (the reason sits under the chip; on a phone
  Proposed only, with "See what's there now"), R2-08 (sparks listed in the interview-in-progress state; the start screen's extra
  line only when sparks exist), R2-09 (the spark control is a 14px sentence-case text link, no plus or tick), R2-10, the copy sheet
  (Changed chapter, "That's enough. Write the changes", a frame for words still in the field, shorter bands, the reading-question
  variant of "nothing came of it"), R2-11 to R2-15, R2-18, R2-23. R2-16 and R2-17 are in `system.md` Additions.
- **Not frame work:** R2-19 (slant on the built interview band), R2-20 to R2-22 are UI or API; nothing drawn changes. R2-02 is code.
- **Judgment:** the shelf line sits once in the proposed-changes note rather than twice; the plus mark on the spark control is
  dropped at that weight.

## 2026-11-08: the sample member is fully invented

- The earlier sample member was modelled on a real alum's news story. Replaced everywhere in the frames (`GrowingG1`, `G3`, `G5`,
  `InterviewA`) by Nora Valdez, an invented person with invented material of the same length: first-person chapters, a back cover,
  the three titles. Nothing in the frames comes from a real person.

## 2026-11-08: growing books and interview frames revised after quality round 1 (T37)

- **Applied from `qc/round-1.md`:** R1-04 (the back cover is a change like any other, written before the confirm step, with its own
  failed state), R1-32 (Remove this chapter on My book, confirm step), R1-33 (the note under the reading answer), R1-34 (the
  reading names the reader, to the author only), R1-36 (writing and failed states on My book and in the round), R1-39 (interview in
  progress and titles waiting), R1-40 (real-length text from a finished book, added words underlined), R1-41, R1-42 (Skip only
  while the answer is empty, with its own frame), R1-44, R1-45 (44px targets), R1-59, R1-60, R1-61, R1-62, R1-64.
- **Interview A also:** start screen (R1-18), review screen (R1-19, R1-21, R1-22, with Remove in place per R1-20), phase names
  First look, Deeper, Check (R1-28), done screen (R1-30). The sample member is now Nora Valdez, a fully invented person (pinball restoration, invented text of real length) so every frame uses real text.
  Directions B and C are left as drawn.
- **Design calls:** undecided changes count as not approved and are listed as "Not decided" under "Stays as it is"; "Not now" on the
  question screen goes back, "No thanks" on My book dismisses; one exit per screen; "the shelf has not changed" once in the band and
  once on confirm. Route is `/my-book`.

## 2026-11-08: growing books frames (T33), under the suspended gate

- **I4 frames go to build as they stand** (`InterviewA2`: Skip, sharper angle). Josef suspended frame approval for the
  unattended run, so this is not an approval of the frames. He reviews the built screens afterwards.
- **T33 frames drawn** on the new canvas page "Growing books", five boards, desktop and phone: My book (no book, draft, on the
  shelf, a round open, changes waiting), adding to your book (reopen, a question with Skip, the wait), proposed changes
  (decide, confirm, confirm with nothing approved, done, nothing came of it), "I have one like this" (every state, in three
  unrelated rows), the reading question (ask, the wait, one proposed change). New patterns in `system.md` Additions.
- **Design calls:** Approve/Decline is a toggle pair that fills ink, never red. The confirm step lists titles by group with no
  numbers. The reading question sits beside the book on My book as a quiet panel; Answer is secondary so the one red action
  stays the book's next step. The wait has no spinner or bar. A round that yields nothing says so and returns to My book.

## 2026-11-07: I4, Skip idea approved; frames under review

- **Josef approved the Skip idea only.** The `InterviewA2` frames (Skip, CHEM 223 angle, student-org angle) are drafts under
  his review and are not approved yet.

## 2026-11-07: "Skip" replaces "Ask me another way"

- **Josef (spec b0aa08d):** the button is "Skip". It goes straight to the next question, for one the member would rather not
  answer or has nothing to say to. Quiet, beside Speak, never red. Skips are never shown or counted: no "skipped" state and
  no tally. Frame 1 of `InterviewA2` shows it; the change-of-angle frames stay, with Skip in the action row.

## 2026-11-07: the interview adapts (I4), revised after Josef's review

- **First draft dropped (e46fe34, six frames):** the mirror ("feels like flattery"), the situation cards and "Help me find
  it" with its "last Saturday" question. Josef: don't design for scared people; these are professionals; help them with
  better questions, not easier ones. Spec: trove.md §4 and §9.9 (7289adb).
- **Now three frames on `InterviewA2`:** "Ask me another way" (quiet, beside Speak, on every question; red stays on Send
  answer), and two frames of the change of angle: a sharper question on the band anchored in a real context ("In your CHEM
  223 project, what did you have to figure out that the lab manual didn't tell you?"), then the same pattern in another
  context (a student org). The screen is identical whether the member pressed the button or the answers ran thin, so
  nothing marks them as struggling. No reassurance or praise anywhere.
- **Copy check of direction A:** removed "Take a moment with each" (reveal) and "as you would to a friend" (recording).
  Everything else is plain and direct. Not approved yet.

## 2026-11-07: books show the full name

> **Changed 2026-11-15**: a long name may run to four lines.

- **Orchestrator, after Josef talked to the advisor (ce8f005, trove.md §3 and §9.1):** a book shows the author's full name,
  not just the first name. Nothing else from the résumé (no headline, employer, genre or count).
- **Fit:** the name stays Plex 600, 9.5px, caps, +0.12em, now at line-height 1.3. It wraps (also at a hyphen) and stops at
  3 lines with an ellipsis. "ALEXANDRA OKONKWO-BRENNAN" takes 3 lines on the shelf and small books, 2 on the large one
  (measured in the app with real fonts; the first canvas check said 2, 3, 1). The aria-label carries the whole name. Updated in system.md, tokens.css and the design-system boards.

## 2026-11-06: interview screens (T5), three directions

- **Orchestrator T5:** static desktop screens for the interview in the manga system, three directions, nothing on hold
  drawn (no margin notes, bursts, card drawer, bookmark tabs, pencil-to-ink spine, stamp or live filler cleanup).
- **New canvas page "Interview"**, boards `InterviewA`, `InterviewB`, `InterviewC`. Each shows nine frames: start,
  question (typing, recording, transcript, later in the Dig with the exit link), shape moment, reveal (three white-cover
  titles), book review, coming back. A: the question on a black band. B: a literal comic page (see below). C: speech bubble on a screentone ground, phase as a top rail.
- **Rules kept:** first names only, no counts or percentages, phase as a label (Sweep, Dig, Shape), "Saved" tiny and
  silent, one red action per screen (Stop while recording), halo dots never behind running text.

- **Josef: replace B with something more literally comic.** B is now "Comic page": every screen is a page of
  heavy-bordered panels on white gutters, narration caption boxes (The Librarian, You, What I heard, Previously), the
  Librarian's question in a speech balloon on a screentone panel, the member answering from a balloon. Phase is a
  tag in the page header, the reveal is three cover panels, chapters are panels.

**Chosen: direction A (the question band).** B (comic page) and C (speech bubble) stay on the canvas for reference.
Build spec: `docs/design/shelf/project/InterviewA.dc.html`, ten frames at 1280x800.
- **Done frame approved as drawn** ("Your book is on the shelf.", "Go to the shelf", quiet "See my book").
- **Resume frame:** "Start that part again" is removed. It now has "Continue" (red) and a quiet "Continue later", which
  leaves the interview.

## 2026-11-06: cover direction G, watercolor landscapes (from Josef's reference)

- **Josef:** use the reference (red watercolor sun, blue misty ridges, reflection) as the art style for the book
  covers, three covers, and not only Japanese.
- **Board `CoverLandscape`** on the Covers page: `Alpine lake` (vermilion sun, blue ridges, pines), `Headland`
  (amber sun, teal sea, lighthouse, sailboat), `Mesa` (gold moon, terracotta mesas, rain pool, saguaros). No torii,
  bamboo or characters. Same system for all: title on white at the top, a large sun or moon, three layered ridges
  that thin into mist, a rippled reflection, a gradient mask to white under the title, paper grain.
- **Personalization:** the member picks the place and palette, never the topic. The scene set can grow.
- **Cost note:** SVG filters again; render each cover once to a 244x356 WebP.
- **Cover art is not UI:** the lake sun is a vermilion (`#E4442E`) close to, but not, the UI red.

Pending Josef's feedback.

## 2026-11-06: cover direction F, cherry blossom watercolor

- **Josef:** a cherry blossom watercolor cover: paint over the white cover that fades upward with no cut between the
  title area and the picture. Polished and beautiful.
- **Board `CoverWatercolor`** on the Covers page. A pastel two-color wash, a plum branch, layered blossoms and
  drifting petals, masked to white by the title; five palettes (sakura, wisteria, apricot, rain, matcha), mirrored
  branches and a seed per cover. Build steps are shown. Titles take each palette's dark color (AA on white).
- **Cost note:** the art uses SVG filters, so render each cover once to a 244x356 WebP instead of live on the shelf.


## 2026-11-06: cover directions, round 1

> **Reversed 2026-11-07 and after**: the full name, under the title.

- **Josef:** explore the book cover. White ground for contrast, title at the top, titles can carry color, art
  from Japanese art forms, personalized by choice (not by what the book says), designed for the size it shows at.
- **New canvas page "Covers"**, board `CoverDirections`: five directions, each shown at 236x344, 122x178 (five
  variants) and 92x136: A seigaiha waves, B sumi-e bamboo wash, C sashiko stitched cloth (asanoha, shippo, kikko,
  yabane, uroko), D kamon crest, E ukiyo-e Fuji with bokashi sky.
- **Cover rules in the exploration:** title top in Newsreader 600 in the cover color (all cover colors have AA
  contrast on white and avoid the UI red); art in the lower 36%; first name at the foot; vector art so it is sharp
  at 2x (244x356); no Japanese characters. Cover art needs a Fixed-tier decision before joining system.md.

Pending Josef's pick (one, or a mix).

## 2026-11-06: the design system (Manga screentone), and the docs enforce it

> **Partly reversed**: corners are 5px, not square; the search field and avatar are not pills (2026-11-18). The live tokens are `web/src/ui/styles.css`.

- **Chosen:** manga B2 (top navigation, B's banner and shelves, the red framed button) is the reference screen.
  Black ink on white paper, dot tone for shade, one burst, one red for the primary action only.
- **New canvas page "Design system":** the reference shelf and a sign-in screen, then Foundations, Components
  (actions and forms; content and structure) and How to use it. Authoritative rulebook: `docs/design/system.md`.
  Reference CSS: `docs/design/archive/tokens-2026-12-05.css`.
- **Red changed to `#D42A27`** so white text passes AA (5.0:1).
- **Balance:** rules sit in three tiers: fixed (human's yes), defaults (follow or explain), free (design new
  things, record them under Additions). CLAUDE.md, CONTRIBUTING.md, architecture.md and plan.md now point to it.
- **Not done:** `web/src/ui/styles.css` still has the old placeholder tokens. UI Implementation ports
  `tokens.css` into it (the old `--color-*` and `--space-*` names are aliased, so it is a drop-in).

## 2026-11-06: identities, pick a craft idea before the layout

- **Josef:** C (circulation desk) has a real identity but feels too simple. Decide the material, pattern and
  craft idea first, then the layout. Explore printed media across eras and art styles (text, cartography,
  literature) as small mood boards.
- **New canvas page "Identities"**, six boards (`Ident1`..`Ident6`), each with a plate, what we borrow,
  palette, type and a shelf fragment with white books: 01 four-colour pulp (comic halftone), 02 survey
  chart (nautical cartography), 03 banded paperback (1930s-60s Penguin-style grid), 04 wood-type
  broadside (letterpress), 05 riso zine (two-ink overprint), 06 engraved plate (natural history).

- **Round 2 (Josef: 03 too basic, 04 ugly):** replaced 03 with bookcloth and foil (woven navy cloth, gold
  foil stamping, ribbon marker, marbled endpaper) and 04 with cyanotype blueprint (drawing sheet, dimension
  lines, title block, one amber). Polished 01 (comic panels and gutters), 02 (soundings, shallows, cartouche,
  scale bar), 05 (registration marks, test strip, halftone) and 06 (second row of specimens, scale bar).
  Every board now has a Textures row, a layer to mix and match across identities.

- **Round 3 (Josef: not 03 and 04):** replaced them with other countries' comic textures: 03 manga
  screentone (Japan: dot tones, focus lines, slanted gutters, one red hanko seal) and 04 ligne claire
  (Franco-Belgian: even line, flat colour, brick and roof-tile patterns, flat shadows). Bookcloth and
  cyanotype are dropped.

- **Round 4 (Josef: 04 ligne claire looks like kindergarten):** replaced 04 with Bauhaus primer (1920s German
  design school: circle, square and triangle in vermilion, ochre and Prussian blue, overprint, lowercase
  Jost, one diagonal black bar for the call to action, a visible grid). Textures: overprint, concentric arcs,
  quarter tiles, rule and bar. Ligne claire is dropped.

- **Manga screens (Josef: pick manga screentone, no Japanese letters):** new canvas page "Manga screens",
  three desktop layouts of the shelf page, all Latin type only (Barlow Condensed, Newsreader, Plex), no
  hanko character, one red square used only for the main action: `MangaA` the page (slanted-gutter panels,
  focus lines behind the Librarian pick), `MangaB` the strip (black rail, one dark band, long shelves on
  inked ledges), `MangaC` the spread (open book: pick and contents left, two shelves right, index tabs).

- **Manga B polish and B2 (Josef: polish B, add a version under it with navigation up top like A):** B's banner
  is now a black band with a slanted lower edge and a double rule, a dotted halo and fanned lines behind the
  book, a larger title, a ruled reason line and a "thirty-minute video call" note. `MangaB2` keeps B's banner
  and long shelves but moves the navigation to the top bar, as in A, so the shelves get the full width
  (nine books a row). B's side rail stays on `MangaB` for comparison.

- **"Ask to check out" button (Josef: too decorative, red at rest):** `MangaBtn` shows four flat red buttons with
  rest, hover and pressed on the dark band and on paper: flat red, red with an ink frame, red with a plain
  arrow, and red with Plex sentence-case type. No shadows, tilt or texture. Red stays reserved for this one
  action on any screen.

- **Button chosen:** option 2 (red, thin ink frame; white frame on the dark banner) is now on `MangaB2`.

Pending Josef's pick (one, or a blend).

## 2026-11-06: direction 5, working tool (a clean break from the material looks)

> **Reversed the same day**: black ink on paper, with one red.

- **Feedback:** the marble, cloth, shadow and daylight directions all read as games or toys. Trove is
  professional software and should feel mature and considered. Start over.
- **Now:** a neutral white and gray interface with one deep blue (#17406B) for the single main action,
  IBM Plex Sans for the interface and Newsreader only for book titles. Left sidebar (Shelf, My book,
  Checkouts, Past meets), a small topic search in the top bar, a quiet Librarian recommendation row,
  shelves as rows of books standing on a thin ledge, and a persistent detail panel on the right
  (chapters, Ask to check out). No decoration, no texture.
- **Books are plain white** (spine hinge, page edge, soft shadow) until Josef settles the cover design.
- New canvas page "Working tool": `ToolShelf` (interactive), `ToolPhone`.
- Josef: "structure and layout are right, but boring and basic." Two static desktop options added to the
  page for character, energy and warmth: `ToolDark` (B, after hours: dark ink room, amber lamplight on
  white books, a 3D-tilted Librarian pick) and `ToolCirc` (C, circulation desk: ink rules, highlighter
  yellow, stamp blue, mono labels, index-card recommendation).

Pending Josef's review.

## 2026-11-06: direction 4, daylight library (from Josef's photo of a Scandinavian library)

- **Reference:** a pale-wood Scandinavian public library: curved ribs overhead, tall arched windows
  with slender slats, low slanted display units with books face out, sun striping the room.
- **Feedback on the first attempt:** it copied nothing of the photo (stepped blocky units, huge empty
  areas), had no real light, and the brown read greenish. Rebuilt.
- **Now:** honey and peach birch (never beige or olive), gold-white daylight, a vault of diagonal
  ribs as the header, two arched windows (the Librarian's pick stands in the first), full-width
  slanted shelf units with six books each, and diagonal stripes of sun across the whole page. Dense
  by default: no staggered empty steps.
- **Search is a small field in the ceiling.**
- Artboards on the Designs page, row 5: `ScandiPage` (interactive), `ScandiPhone`, `ScandiNotes`.

Pending Josef's review.

## 2026-11-05: back to layout, in black and white

- **None of the Carrara, light-and-shadow or cloth-and-oak looks is the one.** They stay on the
  canvas's first page ("Designs") for reference.
- **Start from form only.** New canvas page "Wireframes": four black-and-white layouts of the shell
  homepage, plain shapes, no material or color: `WireA` (feature, then shelves), `WireB` (side
  rail), `WireC` (bookcase), `WireD` (black split).

Pending Josef's pick.

## 2026-11-05: direction 3, the Carrara page

- **Chosen: option A, the polished white Carrara ledge.** B and C stay on the canvas for reference.
- **Keep the marble shiny and thick,** a little thinner than the study (front edge 50px down to
  42px). Thickness is a tweak on the artboard (slim, regular, thick) for Josef to try.
- **Experiment with reflections:** the books mirror into the polished top, and a lifted book's
  reflection drops away from it. Strength is a tweak (off, soft, mirror).
- **Bring in the light and shadow work from direction 2:** one light from the upper left, depth
  with meaning (carved nav and search, raised buttons, the open book held over the wall), and
  window light only on the Librarian's pick.
- **Search lives in the header,** small. The page opens on the Librarian's pick.
- Artboard: `MarblePage.dc.html`, row 4 of the canvas.

Pending Josef's review.

## 2026-11-05: direction 3 (marble)

- **Search is never the main element of the shelf page.** Making the search bar the hero repeated
  FoundersCircle, which the team disliked. Search stays available but secondary.
- **Direction 2 (light and shadow) is not the one** either; it stays on the canvas for reference.
- **New idea: marble is the material of the shelves.** First step: one shelf with a few books, in
  three options, before any full page. Third row of the canvas: `MarbleA` (polished Carrara
  ledge), `MarbleB` (green marble niche), `MarbleC` (honed pink slab with arch and cube bookends).

Pending Josef's pick.

## 2026-11-05: the shelf page, direction 2 (light and shadow)

> **Reversed 2026-11-06 by the design system**: ink on paper and screentone, not warm colours.

- **Direction 1 (cloth and oak) is not the one.** It stays on the canvas for reference.
- **Avoid the tells of AI-made design.** The list is in `docs/design/ai-tells.md`. It guides
  choices without banning basic elements.
- **New direction: shadow is the star.** Very minimal, mostly warm whites; light and shadow
  carry the structure. Slightly retro, slightly Bauhaus, sparing with color. Functional, not a
  gimmick: every depth means something (carved, wall, resting, lifted, held, pressed).
- Built as the second row of the same canvas: `ShadowShelf`, `ShadowPhone`, `ShadowSystem`.

Pending Josef's review.

## 2026-11-05: the shelf page

- **Rejected:** the three poster-style directions from T1 (flat SVG-like covers, layouts designed to
  be looked at rather than used). Removed from `docs/design/`; they're in git history at `bc87a6f`.
- **Start from the user and the interface,** then the look. The shelf is a working screen: search a
  topic, browse, open a book to see its chapters, ask to check it out.
- **One direction only,** polished, built as a canvas of screens rather than a single HTML page:
  `docs/design/shelf/` (published at https://claude.ai/artifact/33uQU8UKZ4gtxcv4ZNof1D).
- **Books are objects, between 2D and 3D.** They have depth, light and shadow and must run efficiently in a
  browser. The design fakes the depth in CSS; the 3D build belongs to UI Implementation, using the
  book object artboard as the spec.
- **Feel:** modern, but serif and library-like, in warm colors.

Pending Josef's review of the new canvas.

## 2026-11-23: brand, round 1 (logo and identity)

> **Replaced 2026-12-05 by the manga lettering**.

- **Josef asked** for a logo and the whole brand identity on a new canvas page, starting from the mission and the
  feeling, then ideas, critique, and three kept. New page **Brand**: `BrandThink` (mission, feeling, what any mark
  must do, twelve ideas with a verdict each) and three identities, each with hero lockups on paper and ink, the mark
  from 220px to 16px, app icons, browser tabs, construction, colour and type, the top bar, and marketing (poster,
  Instagram post and story, email header, a handout or merch) plus three headlines.
  - **A · Bookmark:** a book's edge with a ribbon hanging from it, which is also the T. Wordmark Trove in Newsreader
    600 on a rule with the ribbon slipping out under it.
  - **B · Facing pages:** an open book whose inner page edges are two profiles face to face; the spine is the gap.
    Wordmark lowercase italic Newsreader.
  - **C · The blank cover:** the app's own book object (outline, hinge, dot shadow) with an untitled cover; below
    48px the shadow drops and the hinge and title bar thicken. Wordmark Barlow Condensed 800 caps.
- **Rules the marks keep:** ink only, never red (red is the one action); square; dot tone for shade; the brand is ink
  and paper, and marketing borrows colour from real covers rather than inventing a brand hue.
- **Critic round** (fresh subagent): fixed the clipped Voice rows, C's copy-icon look at small sizes, the speed lines
  in C's story (now a dot field), harsher B profiles (redrawn softer), the gap under A's ribbon, a deeper swallowtail,
  C's shelf post now uses the mark's own cover, a smaller red swatch, and copy that invented product (a bookmark
  feature, a call length, naming two members who met). Not taken: the critic wanted the search pill and round avatar
  squared, but the system allows exactly those two pills; it wanted C's wordmark in Newsreader, kept in Barlow so the
  three directions differ in voice. Its pick was B, after a hand-drawn pass on the profiles.
- Source: `docs/design/archive/boards/brand_boards.py`.

## 2026-11-23: brand, round 2

> **Replaced 2026-12-05 by the manga lettering**.

- **Josef:** none of round 1 ("all of them are too basic"); new fonts are welcome, and the site's fonts may switch to
  move away from the AI-generated look. Round 2 sits under round 1 on the Brand page: `Brand2Think` (why round 1
  was basic, the faces we'd leave: Inter, Space Grotesk, Fraunces, Instrument Serif, and today's Plex and Barlow)
  and three identities, each with a made thing at the centre, its own typefaces, and the shelf retyped in them.
  - **A · The Magpie:** Trove as the publisher of unwritten books, with a colophon: a linocut magpie (wedge tail,
    gouge cuts) on a closed book, in an oval with TROVE and CLEVELAND · MMXXVI. On dark grounds the bird stays black
    on a cream plate. Gloock, Literata, Hanken Grotesk; ink, warm paper, a blue-green tail sheen.
  - **B · Overprint:** riso teal and yellow; two books leaning together overprint green, and the wordmark is printed
    in both inks so the overlap shows. Big Shoulders Display (Chicago civic signage) and Libre Franklin. The
    Librarian's band is newsprint so the red button sits on a calm ground.
  - **C · Wet Ink:** an open book of two watercolour washes, painted with the cover engine
    (`art/watercolor/brandmark.py`, transparent PNGs), the overlap a darker lens at the spine; a flat two-colour
    version at 32px and below. Libre Caslon Display/Text and Schibsted Grotesk; blue-black ink. **Product question,
    shown only as a proposal:** a mark painted per member from their own cover.
- Every site mock keeps red only for "Ask to check out".
- **Critic rounds:** two. Fixed a percentage-padding bug that stretched the shelf covers; bylines now match the
  covers; the colophon's lettering got its own channel; the magpie was redrawn (wedge tail, cuts, chunkier book)
  and small sizes cropped tight; B moved off Bricolage (itself a startup default) and off blue-and-yellow (a flag);
  C's mark was repainted as a gull-wing open book; invented features and job titles were taken out of the copy.
  The critics split: the first picked C, the second A.
- Source: `docs/design/archive/boards/brand2_boards.py`.

## 2026-11-23: the dusk lighthouse's beam and book screen; the city bridge; the winter firs

- **Beam (Josef: "add a beam of light from the lighthouse at dusk").** `covers.lighthouse`: the beam is lifted out of
  the wet sky (paper showing through, not yellow laid on blue), a narrow core in a wider glow, broken in patches,
  dipping toward the sea and fading before the left edge, just under the title; warm only near the lamp; a short stub
  on the right. Cream title still 6.1:1.
- **Book screen ("then make a book screen for it").** `WCBookLighthouse2` beside the cover, both moved to a new row
  (y 13200); page art `pages2.lighthouse_dusk`: the cover's dusk wider, night gathered round the tower so the beam
  has a dark sky to cut through, the beam at the cover's angle and spent inside the blue, stars, lit cottage, flat
  bottomed rocks lit top-left. Same book text as the daytime lighthouse.
- **City page ("make the bridge go all the way to the right side").** The deck, piers, arches and lamps run edge to
  edge; the spans widen toward the right so it isn't a picket fence.
- **Winter cover ("the bottom of the trees are kind of weirdly translucent").** Each fir is lifted to paper and given
  one even dark ground before its patches, so it is as deep in the snow as against the sky; snow lifted over each
  foot and a violet shadow thrown right.
- Critic round: one (beam airbrushed and muddy, page beam a stain, a star on the beam, smudge rocks, even arches,
  skirt-like bottom tiers); all fixed. Checked in local renders, not on the live canvas.

## 2026-11-23: brand 2C (Wet Ink), typography and marketing refined

> **Replaced 2026-12-05 by the manga lettering**.

- **Josef: "refine the typography and marketing for 2C, keep the logo".** The painted mark is unchanged.
- **Wordmark tuned:** the T–r gap closed by 5.5% and the word tracked −1.2%; a stacked lockup with the tagline "the
  book you haven't written yet" in Caslon italic under a hairline as wide as the word; rules for clear space
  (the o's height), smallest sizes and colour.
- **Type system:** seven jobs (Display 72, Page title 44, Section 30 in Caslon Display; Voice 21 italic and Reading 17
  in Caslon Text; Interface 15 and Label 12 caps in Schibsted Grotesk), plus book-typography rules: old-style
  figures on, real quotes and dashes, italic not bold for emphasis, caps only for short tracked labels.
- **Marketing as one campaign:** three posters on one grid (headlines anchored up from a shared footer, each in a
  different colourway of the mark), a three-slide carousel, a 9:16 story, an email, a bookmark, a launch invitation
  with placeholders, and a tote. The per-member mark is no longer shown as a proposal; the colourways are campaign
  colourways.
- **Critic round:** one; fixed folios, the slide-3 rules, the quote's attribution, the bookmark rag, the invitation's
  missing wordmark, the email's ground and body face, the tagline's width, poster double branding. Kept against it:
  "A thirty-minute video call" beside the button in the site mock, as the design system's shelf spec has it.

## 2026-11-23: dusk lighthouse, stars on the cover and a lighter page top

- **Josef (relayed by the stipple session):** "like the dots in the night sky. Add them to the book cover as well a
  little bit, but reduce the amount of darkness up in the top part of the book screen for the lighthouse, since the
  text is then hard to read." Cover: nine lifted pinpricks of stars, clear of the title, the name and the beam
  (cream title still 6.1:1). Book screen: the sky climbs less high on the right (bleed climb 320 → 250), its top
  wash is lighter, the dark round the tower smaller and lower, and the stars moved down into what dark remains.
  Checked in local renders only.

## 2026-11-23: watercolor art set 1 approved for the app

> **Replaced**: set 3, forty arts, and no strata (2026-12-05, 12-07).

- **Josef:** "all the books that you have book screens for in the watercolor section, so that's the 10 books, you may
  send those to UI implementation to get them into the app." Not the three covers without a book screen (round 1
  lighthouse, harbor, prairie).
- **Categories:** they are their own category, `watercolor`, beside strata set 1 (`strata`). A new book's art is a
  flat draw over every art in every category (all twenty equally likely); the category matters only on the "choose
  your own design" screen Josef is designing now, where arts are grouped by it.
- Packaged in `art/watercolor/set-1/` like strata set 1: covers 472 x 688, pages 1140 x 1368, `manifest.json` (with
  `category`, `coverInk` chosen from the paint, `pageInk` for the title page), a contact sheet and a README with
  what differs from strata (painted to the top, two inks, no knockout behind the name). Cover inks checked against
  the published boards: all ten match.

## 2026-11-23: the blank book paints itself (test, Getting started page)

- **Request (via the My Book Screen session):** a moving watercolour for the blank cover on the Getting started
  screens. A first abstract version (drops blooming and washing out, `art/watercolor/blank_loop.py`) was set aside
  when **Josef** asked instead to "animate the art that we already have being drawn on ... one of the colors starts
  slowly being drawn in, dropping in, like watercolor art would look like. And then in the end, just like fades, and
  then a new cover comes to life", as a test on one cover (the alpine lake suggested).
- `art/watercolor/paint_anim.py` runs a cover's own scene with every wash and lift recorded, then lays the 46 glazes
  back down in painting order: each lands near the top of its shape and spreads along a broad, lobed wet front, big
  washes slowly and small patches quickly, paler while still wet. 0–22 s painting, 5 s rest, 5 s wash back to paper,
  1.5 s clean paper; the loop's last frame is the first. 472 x 688, 12 fps: MP4 0.55 MB, WebM 0.47 MB, a poster of the
  finished cover for reduced motion.
- New board `StartPaint` ("The blank book painting itself · test") on the Getting started page, drawing StartJoin's
  left half (dot ground, caption box, the book on the shelf bar) with the video in the cover at 270px and 150px.
  StartJoin itself is untouched. Not yet: the chain to the next cover, a critic round.
- **Timing reworked (Josef: no "weird empty gaps", the spreading speed is good, "shorten the time between the
  individual ones so that more are running at the same time").** The big ground washes (sky, the lake's ground, the
  far range) are pulled to the front so no stretch of paper waits empty; the rest keep painting order, lifts after
  what they lift; starts packed into 10 s (was ~19 s) with the same spread durations, so several glazes spread at
  once. All land by ~12.3 s; rest 13.5–18.5 s, wash back to 23.5 s, loop at 25 s. MP4 0.44 MB, WebM 0.43 MB.

## 2026-11-23: watercolor animations for all ten, and where they play

- **Josef:** "do it for all the watercolor." Only watercolour animates on the sign-in page; covers also paint in
  when a new book's picks appear and in the book reveal (the same timing as the test), and in the design studio
  "it should animate in quicker because you don't want to wait to see the design".
- `paint_anim.py` now renders every set 1 cover (it also records `fade_top`), in three versions: `loop` (sign-in,
  25 s, seamless), `reveal` (picks and the reveal, 13.5 s, ends on the cover) and `quick` (the studio, 0.3 of the
  time, ~4 s at 24 fps). Fixed on the way: the last frame was not quite the cover (the far corners of big washes were
  never reached, the last glazes were still wet, and the paper grain was another seed's); now each finished frame
  matches its cover to under 0.1 levels on average. `encode_anim.sh` writes `set-1/anim/` (MP4 + WebM + poster,
  0.12–0.63 MB each, 19 MB in all) and the manifest and README say which plays where.

## 2026-11-23: strata builds itself (demo, the lake), following the terrain

> **Reversed 2026-12-05**: strata left the app.

- **Josef:** strata covers animate too, for picks and in the design studio (never sign-in), on the watercolours'
  clock; then, of the first try (layers far to near, each bottom-up): "understand the terrain and the layout of the
  image ... the layering, the timing doesn't make sense."
- `art/strata/strata_anim.py` records every slab the renderer lays and replays them, each dropping into its course,
  on a per-cover choreography that follows the terrain. The lake: the far haze rises from the horizon; the massif
  rises from its foot to the stone cap while the lake's reflection grows down row for row, each reflected row
  landing just after the mountain row it mirrors; the sage hill; the sun climbs behind the peak once the mountain
  stands; a cloud drifts in; the near shore, then its trees. All in by ~12.5 s, ends on the cover pixel for pixel at
  13.5 s; quick (studio) at 0.3 of the time. Demo board `StudioPaint` beside the watercolour lake. Only the lake so
  far, as Josef asked.
- **Then (Josef): "just going from the bottom to the top, nice and smooth. But just them appearing is a little
  boring ... settle slightly down into position slowly."** The terrain choreography is gone: one sweep up the
  cover, course by course, the slabs of a course a little out of step. Each slab appears 1.6 courses above its
  place, fades in over the first third of 1.2 s and drifts down, easing out to a stop. Last slab settled by
  ~12.4 s; still ends on the cover pixel for pixel; quick at 0.3 of the time.
- **Then (Josef): a faster spread at first, slowing, "the last one settle in more slower", and as long as the
  watercolours ("right now it's a little too long").** The front reaches the top over 9 s on an ease-out (most of
  the cover is up within ~5 s), and each slab's settle lengthens from 0.8 s at the foot to 2.2 s at the top. Last
  slab settled at ~11.7 s; still ends on the cover pixel for pixel at 13.5 s; quick at 0.3 of the time.

## 2026-11-23: fast everywhere but the intro; strata animations for all ten

> **Reversed 2026-12-05**: strata left the app.

- **Josef:** "the slower animation is only going to be used for watercolor in the intro screen, and then even at
  the reveal of your books and in the design studio, it's going to be the fast animations ... drop the slow Strata
  animation, only fast Strata animations ... render the rest of Strata and send everything over for
  implementation."
- Strata: `strata_anim.py` renders only the quick build (24 fps, ~4 s, every slab settled by 3.5 s) for all ten set 1
  covers, each matching its `set-1/covers/<key>.webp` pixel for pixel; `strata/set-1/anim/<key>-quick.{mp4,webm}`
  (2.2 MB in all), manifest (`category: strata`, `anim`) and README updated.
- Watercolour: the `reveal` clips are removed from `watercolor/set-1/anim/`; the reveal, the picks and the studio
  use `quick`; `loop` (sign-in intro only) is the one slow animation. Manifest, README and `encode_anim.sh` follow.
- Board `StudioPaint` shows the two styles' quick versions side by side and all ten strata covers at shelf size.
**2026-12-05 · Watercolor: thread, stair and boat reworked; five more story covers.** Josef: the thread was "just
an item on the page", the stair "too sharp", the boat's paved corner had to go; build the other five ideas, trying
"subtle full screen stuff like patterns". So the thread is now a pile of wavy strands filling the cover, fading out
in the title's corner, with one gold strand pulled free into a loose curl at the lower right. The spiral stair kept
reading as a wheel from above, so it became soft side-on flights of steps, layered like hills, rounded wet corners,
climbing to warm light off the right edge. The boat lost its pavement. The new five each fill the cover:
a dry-stone wall that thins to paper in the title's corner with one gold slab set proud (Stone by Stone); a navy
desk with one warm pool of lamplight, a loose notebook, a pencil and a coffee ring (Midnight Oil); a dusk sky with a
faint Milky Way leading to seven stars joined by broken gold lines (Connecting the Dots); furrowed soil from above,
seeds becoming seedlings becoming one big plant at the lower right (What Grows); a pale contour map with a
translucent compass rose and a slim needle 35° off its N tick (True North). One critic round: no cut-paper rims or
drop shadows, slabs not pebbles, fewer and wetter leaves, softer star lines, no rose-coloured rim round the lamp's
pool. Titles all clear 4.5:1 (lowest: What Grows, 6.4:1); Midnight Oil and Connecting the Dots are lettered cream.
The live canvas had lost the first story row's entries (another write over it), so they were put back at y 15600;
the new five sit at y 16800.

**2026-12-05 · Watercolor: thread, lamp and map brought back to wet paint.** Josef: the thread read as pencil, and
he didn't like the gold strand; the lamp was pretty but didn't look like the rest; the contour map needed some
watercolour too. The thread is now broad wavy ribbons of blue and teal glaze, a darker strand settling inside each,
deeper where they overlap; the gold strand is gone. The lamp's night is three big overlapping navy glazes with wet
edges laid round a flat apricot pool, the coffee ring moved into the light. The map is tinted in wet bands between
its contour lines, sage low to ochre high, faded in the title's corner. He liked the seedlings and the map; he
doesn't like the door, the stair or the stone wall (left on the canvas pending his call).
Josef then asked for the lamp's original soft light edge back (the hard wet edge round the pool was ugly): the pool is soft again, the navy glazes keep their wet edges away from the light.

**2026-12-05 · Watercolor: flock, fold and ink replace the door, stair and stone wall; thread and ripple revised.**
Josef didn't like the door, the stair or the stone wall and asked for new ideas in their place. Changing Course is a
murmuration at dusk, one tilted fold of soft grey-violet birds over apricot and lavender. Unfolding is a sheet opened
flat, five uneven creases meeting low on the right, the facets overlapping glazes with darker wet edges (no white
crease lines) and the title's corner one big pale facet. Drop by Drop is ink blooming in clear water, teal, plum and
indigo clouds with soft plumes, a last gold drop falling in. He also asked for one more colour and more strings in
the thread (terracotta added, ribbons closer, each wave its own period) and a softer, wetter ripple (looser rings,
uneven spacing, no stray droplets, the ginkgo's edge softened). One critic round on all five; its land strip under
the flock was tried and dropped as too heavy. Titles all clear 4.5:1 (lowest: the ripple, 5.0:1).

**2026-12-05 · Watercolor: the flock, the ripple's centre and the boat's lines.** Josef: the murmuration looked
"dirty and random" and needed more; no ground under it, subtle clouds, birds with small wings. It is now a ribbon of
small winged birds over a soft violet body of wash, thick where it curls and thinning to strays, with long faint
cloud streaks and a pale low sun. The ripple's sharp white centre became a soft wet bloom of light and the ginkgo
moved in from the corner onto a ring. The paper boat's fine fold lines broke the style: its facets are now flat
wet washes with pooled edges, the folds only a soft shade, the reflection softer and more broken.

**2026-12-05 · Watercolor: lamp, flock and ink.** Josef: the lamp still looked like a pencil drawing; a weird yellow
straight line in the ink; change the flock's shape. The lamp's night is now clear blue and violet glazes (ultramarine,
indigo, violet) with wet edges and almost no grain, still fading softly into the light; the notebook's writing is a
few broad pale bands, the pencil one broad ochre stroke, the coffee ring's edge pooled and soft. The gold drop's
falling trail is gone. The flock is now one long wave across the lower sky, rising off the right edge, the low sun
moved out from under it.

**2026-12-05 · Watercolor: a radical lamp, a fuller cello, books and window removed.** Josef asked for a more radical
watercolour Midnight Oil: it is now side-on, the night wet-in-wet ultramarine, indigo and violet, a lampshade coming
in off the right edge throwing one wide cone of warm light onto the desk, an open book and a terracotta mug with a
wisp of steam in it. The cello got more of a room: the window thrown on the wall as two warm panes, a wooden chair,
a music stand with its score as soft bands, pages fallen on the floor, a rose rug. The stack of books and the late
sun through a window are off the canvas; the cello and the cranes moved left to close the row.
Josef then dropped the cello too (via the orchestrator); the cranes moved left beside the umbrellas.

**2026-12-05 · Watercolor: three more directions; the lamp's book redone.** Josef asked for three new directions:
Coming into Bloom (a big peony from above, petals as overlapping wet glazes deepening to plum at the heart, a pale
second flower half off the lower left), Choosing a Path (a meadow from above, two sandy paths wide near us and
narrowing as they cross low on the right, a deeper grass wash inside the crossing), and Waiting It Out (rain on a
window at dusk, the street's lights blurred into soft wet discs over a warm glow, a few large flat drops, none in
the title's corner). One critic round: no vein lines, no yellow specks, no beaded drops or stem-like trickles. He
also asked to take the cup off the lamp cover and make the book larger and better: it is now one big open book,
pages rising in two curves with fanned pages beneath, a terracotta cover showing. The three new covers fill the
places on the still-life row left by the books, window and cello.

## 2026-12-05 · Watercolour: tulips replace the paths

Josef asked to replace "Choosing a Path" with a new, original flower bloom from a different angle than the peony seen from above. "Late Bloomer" (Ravi Menon) shows tulips side-on. One big coral cup sits low and close, with a deeper wet pool where its petals fold. A gold tulip stands behind it and a pale one is cut off by the right edge. Broad leaves rise from a wet green bed, under a pale blue-green sky with a faint blush. A critic round moved the big tulip in from the edge, deepened the ground, removed a lone far-left bud, softened the pink sky patch and widened the stems. Title contrast is 10.9:1.

## 2026-12-05 · Watercolour: flock without its dark wash

At Josef's request, the violet and Payne's grey wash that sat behind the birds is gone. The flock is now just the winged birds against the dusk sky. Title contrast is 8.5:1.

## 2026-12-05 · Watercolour: a looser flock; lamp removed

The flock is no longer a clean M. Now a thin tail trails in from the left and swells into a lopsided body that bulges low and leans up to the right, with a loose lobe breaking off the top. At Josef's request, "Midnight Oil" (a desk lamp's cone of light) is off the canvas; its code stays in metaphor2.py.

## 2026-12-05 · Watercolour: first lighthouse and harbour covers removed

At Josef's request, "Keeping the Light" (the first lighthouse on the headland) and "Harbor Season" (hillside harbour town) are off the canvas, because neither has a book page to go with it. The second lighthouse and its book page stay.

## 2026-12-05 · Watercolour: book screens for prairie, umbrellas, cranes, bloom and tulip

At Josef's request, the five watercolour covers that had no book screen now each have one, with title-page art in art/watercolor/pages3.py. Each page went through two critic rounds. Each is the cover's place or idea opened up into a richer scene:

- **Weather the Season:** a supercell over the prairie, with rain veils, gold light low on the left, a farmstead with a barn, silo and windbreak, a curving road, a stock pond and overlapping fields.
- **Under One Roof:** a rainy square from above, with two streams of umbrellas, a zebra crossing, a plane tree's crown, a café awning with tables and puddles.
- **A Thousand Folds:** paper cranes over a valley folded from paper at sunrise, with four ranges of lit and shaded facets, mist, a sun, a folding river and dark facet anchors.
- **Coming into Bloom:** a peony bed from above, with a carpet of leaves, peonies at every stage, buds and a stone path curving toward the great peony. The paper is lifted to each flower's own outline, so the petals sit clean on the leaves with no halo.
- **Late Bloomer:** a tulip farm side-on, with converging colour bands, a canal, a farmhouse and poplars, close tulips with one great coral cup, and the late closed bud leaning in.

The prairie book sits beside its cover. The story row has no room beside each cover, so those four books sit to the right of the row (x 3400 to 7960, y 14400). The sample books' blurbs and chapters are in shelf/watercolor_book.py.

## 2026-12-05 · Watercolour book screens: Josef's first notes

- **Tulip:** a longer line of tulips with thinner stems. The row no longer stands in the lane. It runs back along the lane's edge as soft blooms on a green mound, and they lose shape with distance, the way watercolour loses detail.
- **Peony:** the leaf carpet is much lighter and no longer overpowering, and the stepping stones are gone.
- **Cranes:** each mountain's foot now dissolves into the mist, so no straight, see-through base edges remain. The cranes sit lower and are spread across the valley.
- **Umbrellas:** the puddles, the zebra crossing and the tree are gone, and the grey fades out sooner. The umbrellas are packed close at the bottom and thin out going up.

## 2026-12-05 · Watercolour page laid out in columns of 10, numbered

At Josef's request, the Covers: Watercolor page now reads in columns of 10 covers, top to bottom and then left to right. Each column is 2240 wide and each row 1200 tall. Every book screen sits directly to the right of its cover, and covers without a book screen stand alone. Each design is numbered in its board names, 1-35, with the cover and its book screen sharing a number. This includes the strata watercolour boards from the other art session.

- 2026-12-05, watercolour book screens (Josef's notes on the peony and the tulips). Peony: the greens are lighter,
  larger and lower in contrast and fade out much earlier; the flowers spread across the bed (left, middle and right)
  with no overlaps; the buds are gone. Tulips: redone as one long row seen from beside it, in perspective, sharp and
  open close by, softening into blurred blobs toward the horizon; busier than the peony on purpose.

- 2026-12-05, watercolour book screens 16-18 (art/watercolor/pages4.py), two critic rounds each. Rain, expanded:
  the whole street beyond the rainy window at dusk, one big near lamp and the rest receding, car lights with soft
  reflections on the wet road, a lit shop, a dark frame on the left, the sill with a steaming mug. Murmuration, kept
  simple: a wide dusk over the marsh, the flock one big ribbon folding over on the right, a small group breaking away,
  the sun on the water, reeds in two planes. Thread, expanded: a corner of woven cloth fraying into loose ribbons that
  rise up the right side, the rust one pulled highest.

- 2026-12-05, book screens 16-18 redone (Josef: thread "just ugly", 17 "not interesting", 16 "too dark, busy, and
  ugly ... dont like the mug"); two critic rounds each. Rain: light and calm, a pale blue-hour wash, a few big soft
  lights low on the right with warm reflections, three faint drops; no buildings, sill or mug. Starlings: his idea,
  birds on two power wires by a pole at dusk, painted one by one in clusters, growing toward the pole, a few lifting
  off and the murmuration sweeping left above the wires. Thread: a dyer's workshop, hanks of yarn dip-dyed in two
  colours hanging from a rod, a paler row behind, indigo the darkest; no cloth, no ribbons.

## 2026-12-05 · Watercolor book screen 17: a small loose flock of large starlings

Josef: "remove the flock of small birds all together, only have the larger ones ... a small, more distributed flock
of birds from the larger designs". The tiny-bird murmuration is gone. In its place are about 34 of the large flying
starlings, spaced out on one sweep from the pole across both wires down toward the sun. They get only a little smaller
along the sweep, and none are tiny. Following the critic, none sit high above the pole, the pole top is thinned, the
flock ends to the upper left of the sun without touching it, and the perched birds sit in clusters of 2 to 4 with
uneven bare wire between them. The board is WCBookFlock (art: art/watercolor/pages4.py flock).

## 2026-12-05 · Watercolor book screen 20 smoothed to match its cover

Josef: "cover 20 is nice and smooth with the ripples, and I dont see that in the book screen ... smoothen out the
bookscreen so it looks more like the cover". This session took the screen over from the animations session, which
agreed. It is repainted in art/watercolor/pages4.py ripple(). The water is the cover's smooth teal-to-indigo gradient
in big unblotched washes with no hard glaze edges, so the clouds in it are only deeper or paler. There is one stone's
broad, continuous, blurred rings spreading from a soft bright point, plus an older set's last faint rings off the right
edge. One ginkgo leaf rides a crest. It is only water, no shore, as Josef asked earlier. Following the critic, the edge
of the water stays out of the title block (left of x 470, down to y 350). The board is WCBookRipple, built from the
"ripplewc" entry in shelf/watercolor_book.py.

## 2026-12-05 · Watercolor book screen 20: the three-stone layout back, restyled smooth

Josef: "I still wanted the three ripples, just smoothened out, I wanted a re-styling of the previous layout, not the
book cover layout". The earlier page's layout is restored: an old set of rings on the right, a quiet set on the left,
the newest bright set low in the middle, three ginkgo leaves in their old places, and the darker pools below. It is
painted the cover's way, with big unblotched washes and every ring one continuous blurred band. Following the critic,
the right set reaches up the right edge again, the left set is a step darker, and the newest set is the strongest,
with a larger bright core.

## 2026-12-05 · Title inks checked on every watercolour cover

Josef: "do a comprehensive check that the correct title color is picked for each design, dark/light and color, so
that all look the best they can". All 35 watercolour covers were measured behind the title (mean and 5th/95th
percentile luminance, the paint's hue) and mocked at shelf size in their live ink, cream and a dark ink of the
paint's own hue, then judged by eye and by a fresh critic. Every cover had the right light/dark choice. Five changed:
Umbrellas to cream (a dark ink went murky on the slate rain; cream reads clean and picks up the umbrellas' yellows),
and Arch (#4e2418), Beach (#44201f), Lake (#182e44) and Winter (#2e1f35) a step darker in the same hue, so the author
line holds on the mid-tone skies. The other 30 stay as they are.

## 2026-12-05 · Watercolor set 2 for the app; strata leaves

Josef: "all book designs are ready and approved, prepare them for export", and strata designs "are being removed
from the app completely, instead being replaced by all these watercolor designs". Packaged all 35 watercolour books
from the live canvas as `docs/design/art/watercolor/set-2` (covers 472 x 688, title pages 1140 x 1368, manifest with
cover and page inks). Set 1's ten keep their keys. Each retired strata design maps to its own watercolour repainting
so members who chose one keep the same picture. The animations session makes the clips for all 35, async.

## 2026-12-14: visitors search with the real Librarian, a few times a day (Josef)

- **Signed out, search is the member's,** with 3 finished Librarian answers a day per browser, then the visitor's
  line and Join (SearchVisitorA) for the next search. Guards on the bill: 10 a day per address, 300 across the site.
  Reverses 2026-12-06's "search needs an account". Details in smart-search.md, "Visitors".

## 2026-12-16: say why the Librarian is away (Daniel)

- After meeting the away line while creating a book, Daniel asked for "a short, plain explanation of what went wrong
  in smaller text under the message (no stack traces, keys or internal details). The friendly line stays."
  (software-factory#15). Built on the interview's two away screens: an outage clears by itself, anything else is
  ours to fix.
