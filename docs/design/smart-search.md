# Smart search: the Librarian's core

Josef chose the **Leaning Shelf with One Question** (ideas 1 and 2 of the search study, 2026-12-06). A member
types a need. The shelf reacts at once to a word match. Then the Librarian either answers, and up to three books,
best first, lean out, each with a sentence from its chapter and its own line on why, or asks one question whose choices come from the
shelf. It can also say plainly that nothing fits. Members search without a book of their own, and since 2026-12-14 visitors
search too, a few Librarian answers a day (see "Visitors").

**Two stages (Josef, 2026-12-07).** The AI does only two things: it picks the best books (up to three since 2026-12-09) and says why. Every
other result is the word match's, over each chapter's own text, its search concepts and its catalogue tags, with no
AI. So search must be good without the Librarian: when the Librarian is away, the member gets the same results
minus the pick and its line, never "nothing fits" (see "When the Librarian is away").

This note covers the core, the eval, and the API the routes serve (Librarian search, approved 2026-12-07;
the screens are in docs/design/system.md, "Build handoff: Librarian search"). Code:
- `api/trove/discovery/ask.py`: the core, `librarian` and `cached_librarian`
- `api/trove/discovery/search.py` and `search.yaml`: the hand, threads, the prompt's examples, the hourly
  limit
- `api/trove/discovery/router.py`: `/discovery/words`, `/discovery/examples`, `/discovery/librarian`
- `api/trove/ai/prompts/discovery/ask.md`: the prompt
- `api/trove/discovery/instant.py`: the word match
- `api/trove/discovery/concepts.py`, `scripts/expand_concepts.py` and prompt `discovery/concepts.md`: search
  concepts, written once per book
- `api/trove/ai/scripted.py`: `_librarian`, the free demo path
- `api/evals/search/`: the eval
- `api/tests/test_smart_search.py`: the tests

## How the core works

- **The word match first.** Before any call, `instant.py` ranks every book (BM25 with field weights) over each
  chapter's own words (word forms, "premed" = "pre-med", typos, short-word typos like "lasi", a short synonym
  list), its search concepts and its catalogue tags and needs, in about 1 ms at 40 books and 13 ms at 280. Its best
  nine are the hand the member sees at once. It is also what answers a name, on the author's name alone, since the
  Librarian never sees names and concepts never hold them.
- **Search concepts** (`concepts.py`). A member types "food startup" or "hydrogen"; the chapter says "lassi
  company" or "fuel cells". One Haiku call per book writes up to 15 short concepts a chapter: other names, broader
  and narrower topics, the field around it, and the goals it serves, each citing one of its sentences. They count
  for less than the chapter's own words (field weight 0.6, tags 0.5) and are never shown. Each is kept with a hash
  of its chapter, so an edited chapter's concepts stop counting until it's expanded again. Shelving and editing
  expand the book again in the background, at most once a minute a book; a sweep on later searches catches up the
  autosaves in between (`concepts.refresh`, `concepts.sweep`).
- **Stage one, in code: the shortlist.** The word match's best books, at most `librarian_reads` (12, search.yaml),
  at a slightly lower coverage than the hand's, and looser again (any shared word or concept) when that finds
  nothing. No AI call.
- **The look over the shelf** (`ask._fallback`, `prompts/discovery/fallback.md`). When stage one finds nothing, or
  only a weak shortlist the read decides nothing on, one Haiku call reads a compact index of the whole shelf: book
  titles, chapter titles and up to six stored concepts each, no text, sorted so it stays cached (about 60K tokens at
  300 books). It returns at most one near pick, quoting the sentence its concept cites, with an honest heading
  ("Nothing on hurricanes yet, but this book on weather forecasting is close."), or nothing. Any language. Capped at
  15 s.
- **Stage two, one call decides.** Haiku 5.5 gets the shortlist as one block (book ids, titles, chapter titles,
  each chapter's sentences numbered) and the need after it, with the word match's best sentences as a lead. Its structured reply is streamed in this
  field order: `decision` (answer or nothing), then the `picks`, then a one-line `heading`, and last a `refine`
  block: for a vague need only, one question whose options tell the books apart (Josef, 2026-12-10: books first,
  one call; it used to ask *instead of* answering). Thinking is off and effort is low.
- **Read as it streams.** The server reads each field the moment its closing quote or bracket arrives:
  - The decision goes out first.
  - Each pick goes out as soon as it is complete and checked, while the model is still writing the next one.
  - The heading follows, and the refine question after it, so the first pick waits for neither.
- **Only strong picks.** Each pick rates its own fit, and code shows an exact fit at once, a close one only
  when nothing exact came, and a stretch never (see "How precision went from 70% to about 100%").
- **Grounded, checked in code.** A pick names a chapter and a sentence by number, and the quote shown is
  that sentence of the chapter, word for word. It can't be invented or paraphrased.
  - **Picks are dropped silently** when the chapter isn't on the shelf, the book is the member's own or
    already picked, there are more than three picks, the why line is empty or over 160 characters, or the line
    guesses the author's pronouns ("his father", or a he or she the chapter doesn't use for someone else).
  - **Choices keep only books on the shelf.** A choice with no books left is dropped. A question with fewer
    than 2 choices left becomes "nothing".
- **Never a second question.** The follow-up call (need + question + reply) uses a schema whose decision
  can only be answer or nothing.
- **Failures are quiet.** A refusal, an API error, the Librarian away (budget, outage, breaker), bad JSON or a call
  past its time (15 s, or 25 s for the look next door) ends the stream with "nothing" and `failed: true`, which the
  route passes on. The client shows the word match as the results with the Librarian dozing, never "nothing fits".
- **Cached** for a week per need (and reply), ignoring case and spacing, and per shelf, in
  `librarian_answers` (TTL index). A cache hit replays the stored events at once, after a fresh word match.
  An edited book changes the shelf, and new concepts change the shortlist, so either asks again. A member's own book is never sent, so
  members without a book share one cache. Failures aren't cached.

## Exact and near (Josef, 2026-12-07)

"Loosely related" is allowed for topics, never for names, and never hidden: there is no divider, and the
best book keeps the Librarian's line, which owns up when it's only near.

- **Names** are answered in code, with no call and no topic books: when every word typed is a word of an
  author's name, or a common short form of it ("Chris", "Christopher"), or a close spelling of a word that
  isn't on the shelf ("Hanah Brenan"). A single word that's also a topic on the shelf ("grant") stays a topic.
  The hand deals only those books; `/discovery/words` lists the close spellings in `near`. The Librarian's
  pick is the book's first sentence that stands alone, with "Hannah Brennan's book, if that's who you meant."
- **Topics**: every pick carries `match`, `exact` or `near`. Exact picks come first, and a near pick (a
  genuinely adjacent topic: robotics and circuits, hurricanes and weather forecasting; never robotics and
  baking) shows only when nothing exact did, one book (`MAX_NEAR` = 1). Over near picks only, the heading must
  say so ("Nothing on hurricanes yet, but this book on weather forecasting is close."); one that doesn't is
  replaced in code with a plain line, and a heading over an exact pick may not say nothing fits.
- **The floor.** The fast first call decides before it weighs picks, and it called adjacent books "nothing"
  (suggesting them as nearby searches instead) or padded with stretches. So a first "nothing" gets one more
  call that may only answer with books next door (`<near_only/>`), with thinking on at medium effort, where it
  judged 8 of 8 test topics right. It adds about 5 s, only to searches that would have said nothing; a
  stretch is never shown.
- **Word forms**: "research" now meets "researcher(s)" (an agent noun, for stems of 6 letters or more, so
  "start" never meets "starter").

## Results

39 fixed searches against the 20 sample books (62 chapters):
- 21 clear needs
- 7 vague ones ("I'm a junior and I feel behind")
- 3 keywords, 2 names and 4 misspellings or other word forms
- 2 that nothing on the shelf answers

A few searches where asking or answering are both fair are marked "may" and not scored on the decision:
"I want to start a company", "everyone in my lab seems smarter than me", and the bare words "premed" and
"entrepeneur". When the Librarian asks, the eval replies with its first choice. It then scores the answer
against the case's chapters and against the books that choice promised to bring forward.

    cd api && uv run python -m evals.search          # free: today's literal search and the word match
    cd api && uv run python -m evals.search --ask    # adds the Librarian: about 46 calls, under 2¢

Haiku 5.5. The middle column is the last run; the right column is the spread over the last three runs.

| measure | last run | last three runs |
|---|---|---|
| right decision: asks on vague needs, answers clear ones, nothing when nothing fits | 33/33 | 32–33 |
| clear needs: an expected chapter among the picks | 29/29 | 27–29 |
| vague needs, after one reply: an expected or promised book | 6/6 | 6/6 |
| **pick precision: picks that are an expected or a fair chapter** | **35/35** | 33/34 to 35/35 |
| nothing fits: nothing shown | 2/2 | 2/2 |
| **quotes shown that aren't in their chapter** | **0** | 0 |

The misses in the spread were one-offs: a clear need answered with nothing once, and a need given a
different chapter of the right book once. Repeating each case three times gave the expected chapter every
time.

| time (warm cache, from sending the request) | median | slowest |
|---|---|---|
| decision | 1.21 s | |
| **first verified pick** | **1.61 s** (1.58–1.73 over three runs) | 2.96 s |
| the question with its choices | 2.24 s | |
| whole answer | 1.97 s | |
| first call on a new shelf (writes the cache) | 1.7–4.0 s | |

For comparison, today's literal search finds an expected chapter for 2 of the 37 searches, and the word
match alone for 30 of 37 (3 of 7 vague needs).

### How precision went from 70% to about 100%

An earlier version scored 70%, because a stretched second or third pick leaned out. Three changes fixed it:

- **One strong pick is the norm.** The prompt says to stop at the first book that doesn't really fit, and
  that a leaning book that doesn't fit costs more trust than a short answer.
- **Each pick rates its own fit** in the same call: `exact` (lived this very situation), `close` (a near
  one) or `stretch`. Code then decides:
  - An exact pick leans out at once.
  - A stretch is never shown.
  - A close pick is held. It leans out only if no exact pick came, as soon as the list of picks has closed.
    The model sometimes lists a close chapter of a book before that book's exact chapter, and holding the
    close one lets the exact one win.
- **The pronoun check is narrower.** It now drops only "his/her own" and "his/her" + a family word, such as
  "his father". A line like "a professor's lab… her work" had wrongly dropped the only pick.

Clear needs kept their score. Most answers are now one book, and clear needs with two strong matches still
get two. The first pick costs about 0.05–0.1 s more than before: the fit field adds a few tokens, and a held
close pick waits for its list to close.

**Getting under 1.5 s.** About 1.2 s of the time to the first pick is the model's time to first token,
from a cached prompt. The rest is the decision and the first pick's own tokens. What's left to try:
- shorten the system prompt
- fire the request on a typing pause, before Enter
- let the shelf react to the word match and the decision (at about 1.2 s) so the wait reads as the
  Librarian looking

## Cost

- **A search** is one Haiku call over stage one's shortlist (at most 12 books, `librarian_reads` in `search.yaml`),
  so its cost doesn't grow with the shelf: measured $0.0005 on the 44-book alumni fixture and $0.0010 on the 284-book
  one; about $0.003 with 12 real books of five full chapters. Asking adds a second call that reads the same shelf from
  the cache. A cached answer is free. A need with no shared word makes one call over the compact shelf index: about
  $0.007 the first time after the shelf changes (a 60K-token cache write at 300 books), about $0.0006 after.
- **Search concepts** are one Haiku call per book, at write time: about $0.001 a real book, so about $0.30 to backfill
  300 books and about $0.001 for each edited book.
- **Spend:** the use-case work (docs/design/search-usecases.md) used 1,222 Haiku calls, $0.83 by the usage ledger.

## The API

All three routes need sign-in.

**As the member types** (no AI, after a short debounce):

```
GET /discovery/words?q=pre%20med&thread=moment:starting-something
200 {"book_ids": ["…"], "threads": [{"id": "shelf:building-something", "label": "Building something"}]}
```

- `book_ids`: the hand, at most 9, best first, never the member's own book. Nothing typed and no thread
  deals the shelf's first 9 books, with no threads.
- `threads`: at most 4 of the catalogue's shelves, moments and worlds found in the books in the hand,
  weighted toward the front of the hand and toward threads whose words were typed. Two threads that hold the
  same books are offered once.
- `thread` (repeatable, at most 4): each chosen thread filters the hand, counting tags kept aside as `also`.
  Unknown ids are ignored. Threads need the catalogue filled (`scripts/tag_books.py --write`).

**The prompt's examples**, from `api/trove/discovery/search.yaml`:

```
GET /discovery/examples
200 {"examples": ["starting a nonprofit", "I hate pitching", …]}
```

In order, founders first, each at most 24 characters and kept only while the word match finds a book the
member could open. One shows every 5 seconds.

**When they pause or press Enter**, and again after the question:

```
POST /discovery/librarian
{"need": "I want to start a company", "threads": ["shelf:building-something"]}
{"need": "…", "question": "Start what, and how far along are you?", "reply": "Still an idea…"}
{"need": "…", "question": "What would help most right now?", "reply": ["Writing grants", "Finding volunteers"]}
200 text/event-stream
```

`need` is 1 to 300 characters, `threads` at most 4, `question` at most 200. `reply` is one answer, or a list
for a choose-any question. Server-sent events, in this order. Every `data` is JSON and carries its `type`:

```
event: words      {"type": "words", "book_ids": […]}                       at once: the same hand /words deals
event: decision   {"type": "decision", "decision": "answer"|"nothing"}     ~1.2 s
event: pick       {"type": "pick", "book_id", "chapter_id", "chapter_title", "sentence", "why"}
                                                                           answer only, usually 1, at most 3
event: heading    {"type": "heading", "heading"}                           answer or nothing
event: refine     {"type": "refine", "question", "kind": "choose"|"scale"|"any", "need_token",
                   "options": [{"label", "token", "book_ids"}]}           a vague need's answer only, rare
event: try        {"type": "try", "words": ["grant writing", …]}           nothing only, when there are any
event: done       {"type": "done", "decision"}                             the decision as it turned out
```

- **Questions come from the shelf.** Each option is one group of the books that match, and its label must
  use a word from those books' chapters (word forms and the synonym list count), so no choice offers a topic
  the library has no book for. `choose` has 2 to 3 options, each bringing different books (the client adds
  "Something else"); `scale` 2 to 5 in order; `any` 2 to 5, which may share books.
- **Tokens fit the field.** `token` and `need_token` are at most 24 characters. A missing or long one is
  replaced by the label's first words that fit.
- **A question that doesn't hold** (fewer than 2 options left after the checks) is simply not sent: the books
  stand alone. Nor is one beside fewer than 4 books on screen, counting the verified picks and the word match's row
  (the router's hand, the same `words` event the client shows) each once, or one whose answers all lead to the same
  books (Josef, 2026-12-11). The server decides, since it knows both lists; the client shows any refine it gets.
  There is no second call. The member's reply to a refine question is a new search with `question`
  and `reply`, which never refines again. The client shows the question beside the books and closes it (its × or
  Esc) without touching them.
- **`try`**: up to 3 nearby searches, each at most 24 characters, kept only when the word match finds a
  book for it.
- **Trust `done`.** An answer whose picks all fail the checks ends as "nothing". Picks that already leaned
  out stay, since each is verified before it is sent.
- **Failures** end in `done` "nothing", never an error. Without AI set up, the stream is `words` then `done`
  "nothing".
- **Rate limit:** 30 fresh Librarian calls an hour per member (`search.yaml`). Past it the POST answers 429
  with `Retry-After`, before any stream. A cached answer doesn't count.
- **Abort on new typing.** The client cancels the request (AbortController); the route stops reading the
  model's stream when the client disconnects.
- **Timing for the UI:** start the POST about 300 ms after the last key. The decision lands at about 1.2 s
  and the first pick at about 1.6 s from the request, 3 s at worst. Show the Librarian looking at 1.2 s after
  the last key if nothing has come.
- **Typed client.** `EventSource` can't POST, so the client reads the body as a stream. The route declares
  the union of the event models as its 200 response, so `schema.ts` has `LibrarianEvent`.

## The free demo path (`--scripted-ai`)

`ScriptedClaude` answers the `discovery/ask` prompt from the sample shelf and streams its reply in small
pieces, so picks lean out one by one, about 0.6 s and then a quarter-second apart at the default delay.
- **"I want to start a company"** asks "Start what, and how far along are you?" with three choices: The
  Quiet Founder, Money for Nonprofits (with Growing Food in the City), Small Town, Big Contracts. Each choice
  brings its books forward first.
- **"I feel behind" (or lost, stuck)** asks "Behind on what, mostly?".
- **"I have an idea"** asks a scale, "How far along are you?"; **"starting a nonprofit"** asks a choose-any,
  "What would help most right now?".
- **Any other need** is answered from the word match, with real sentences from the chapters.
- **A need that matches nothing**, such as "deep sea diving certification", gets the honest "Nothing on the
  shelf fits that yet." with nearby searches to try.

For the Veale demo, the live model is better than the script and costs a fraction of a cent.

## When the Librarian is away

The search's `done` event carries `failed: true` when the Librarian couldn't answer: away (the ai-away contract's
budget, outage, billing or breaker), a broken stream, or a call past its cap. The member then sees the word match's
best book up with no line, the rest in the row, and the spectacles dozing at the field's end, with no sentence. The
best is the search's own (the books the member's answer promised, then the word match), never the wheel's front book,
which an unfinished word may have kept. With no match either, the dozing spectacles and, under them, up to three of the
prompt's example searches as chips, each one the server checked finds a book, with no line (Josef, 2026-12-08); with
no such example, the dozing spectacles alone. Known to be away before Enter, the spectacles stay dozing in the field
through the whole search. The search asks again once `GET /status` says the Librarian is back,
or on the next query. A dropped connection reads the same way. Only the Librarian's own "nothing" says nothing fits.

## What the spectacles do, state by state (Josef, 2026-12-08)

The spectacles show only what the Librarian is doing right now. Reading means keys are coming; writing means the
Librarian has been asked and hasn't answered. Neither lasts past the thing it shows.

| State | When | Spectacles |
|---|---|---|
| Idle | search opens, or the field is emptied (deleted, cut, the last chip out), or reopened, even inside the dissolve | at the hello place over the wheel, a hello once on open, then listening, under the opening line |
| Typing | each key | along the wheel's top, reading (curious on a delete) |
| Paused, nothing asked | 600ms with no key, the words too short or mid-phrase, or the Librarian resting | a nod, then listening |
| Asked | the pause ends in an ask, or Enter | writing, held at least 600ms |
| Question | the Librarian asks one | curious, then listening at the panel's mark |
| Answered | a pick (or the search's own best on Esc) | watching it rise, then listening in its words or at the field's end |
| Nothing fits | the Librarian's own "nothing" | looking along the floor, then listening over the nearby searches |
| Away | the call failed, broke or ran out of time; or `/status` says away | dozing (rest) at the field's end |
| Resting | past the hour's calls (429) | an ask in flight stops writing and listens; after an answer the best comes up as on Esc |
| Visitor, searches spent | signed out, past the day's searches (429) | browsing the wheel until the first key, then a nod and listening; never asks |

A key, a chip added or taken out, or the field emptied stops the ask in flight; its late events are dropped, so a
stale answer can't bring a book up or start the writing again. An answer folding into the field is the question's
own step, not a new search.

## How the wheel's books move (Josef, 2026-12-08)

Josef: deleting "founder" a letter at a time, the last delete looked broken. The front book stayed while the wheel
spun behind it, fast, through other books. He asked for one logic for every change of the results. The art and the
feel stay the same.

### Before: four moves chosen by comparing lists (round 2, `wheel.ts` `chooseMove`)

The wheel was the ranked list, laid round the fan in rank order: rank 0 at the front, 1 to its right, 2 to its left
side's far end, and so on (`stepOf`). Each change of the results compared the list on show with the new one and
picked one move:

| Change | Move | What moves |
|---|---|---|
| more or fewer books, one gone, one new, or fewer than five ranks differ | open, close, out, in, swap | one frame: a book that moves one place on its own side travels there (260ms, on the spring); a book that moves further, or changes side, sinks (200ms) and rises again in its new place (260ms, on the spring), middle first, 40ms apart |
| five or more ranks differ | turn | every book steps one place along the arc per frame (160ms, then 90ms each, the last two on a spring, under 700ms in all); new books are fed in at one edge and old ones go off the other; a delete turns the other way |

Depth: each book's z-index is its place's, set as its move starts.

What the frames showed (Chrome and WebKit, 1440 and 390, "founder" typed and deleted):
- **The last delete.** The turn steps until the new best is at the front (about 420ms). Then one last frame puts
  every book where it belongs. When deleting, that frame takes the whole right side, four books, in from the left
  edge. They fly about 1,400px behind the front book in about 150ms, through the books on the left. The front book
  is already in place and still, so the wheel seems to spin behind it. Any turn whose new books aren't all fed in by
  the time the best reaches the front ends the same way; the last delete was just the most visible case.
- **Depth pops.** A book's depth changes the frame its move starts, so in every turn the book coming to the front
  covers the one leaving the front before it has moved.
- **Ranked places move every book.** With the fan in rank order, one new book near the top shifts every book after
  it, so most keys turn or swap the whole wheel even when the same books are still there.

### Now: one rule for every change (`wheel.ts` `arrange`)

Each change (a key, a delete, a chip, clearing back to the shelf) goes through the same steps. Each book carries its
own place along the fan, and index 0 is always the front book.

1. **The best is at the front.** Rank 0 of the new results takes step 0.
2. **The books still in the results turn together, by one number of places, usually none.** Because they all move
   the same distance at the same time, they keep their order and spacing, so none passes another. The turn chosen
   is the one that moves the fewest places in all, counting a book that sinks and rises again as three places; of
   two equal turns, the smaller. A book sinks where it is and rises in a free place instead of travelling when the
   turn would:
   - take it off the fan;
   - put it on the front, when it isn't the best;
   - carry it across a front that the new best is rising into.

   On a full fan a new best usually rises at the front, and the book that was there sinks and rises in a free
   place. A small fan turns.
3. **New books fill the free places.** If these same results were on show a moment ago, each book goes back to the
   place it had then, if that place is free. That is how a delete, or clearing back to the shelf, returns to the hand
   that was there before. The rest go by rank into the free places nearest the front, right before left. Past the
   front, the fan isn't in rank order: a book's place says it matches, and the front says it's the best.
4. **How each one moves:**
   - a book that stays doesn't move;
   - a book that turns travels along the arc. One place takes 260ms, and each further place adds 90ms, up to 530ms.
     It moves on the wheel's spring (stiffness 260, damping 22), stretched to that time, so a longer turn is slower
     all the way rather than quick with a still tail;
   - a book that goes sinks where it stands (200ms);
   - a new book rises in its place (260ms, on the spring), the nearest the front first, 40ms apart. When books are
     turning, new ones wait until the turn is 85% done, so none rises where one is passing.
5. **Depth follows position.** A turning book always has its nearest place's depth (played as its own short
   animation), so two neighbours swap depth exactly when they are equally far from the front. A book that goes sits
   under the book rising in its place and under the books nearer the front, and stays over the books further out,
   as it was.
6. **Reduced motion:** the same places, with the usual fades and no depth animation.

What changes for the eye: the turn's step-by-step spin is gone. A whole new set of results sinks and rises in
place, middle first, as round 2's swaps did, and the spectacles still lean along the wheel on a big change. With the
same "founder" run, every frame in Chrome and WebKit, at 1440 and 390: no overlapping pair has the wrong depth for its
position, no going book is over a nearer one, and no book moves faster than 8px/ms, where the old last frame moved
books at about 7px/ms through the others.
`npm --prefix web run test:search-wheel` runs that check (web/e2e/search-wheel.mjs); against the old wheel it fails on the first key.

## Fitting the window (Josef, 2026-12-08)

Search was laid out for a 900px-tall window. In a shorter one the wheel, which stands on the bottom edge, rode up over
the line and the spectacles. And after any resize the spectacles stayed where their place had been, because they were
sent to a place once and never told it had moved.

**Height.** Everything above the wheel is a stack hanging from the header: the hello spectacles and the line (a
member's); the line, Join and the spectacles reading over the books (a visitor's). `fit.ts` gives way in one order,
each step only as far as it must, so a 900px window looks as designed:

1. The stack closes up toward the header. The line, Join and the spectacles move up, and their type and size get
   smaller (`squeeze`, 0 to 1). A visitor's lifted book lifts less (96 → 20px), so the spectacles still rest on its
   top edge as the board draws them, up to half their ink on it.
2. Then the books get smaller, the wheel's places with them, down to 120px wide (110 on a phone).
3. Then a member's line goes, and the field's own prompt asks instead, as it does when a phone's keyboard lifts the
   wheel. A visitor's line and Join stay.

Below that (a window under about 330px for a member, 400 for a visitor) the books stay at their smallest. On a
desktop the visitor's line is held to one line by width, its type at most the window's width / 20.2. Computed:

| Window | Member: stack closed up | Member: books | Visitor: stack closed up | Visitor: books |
|---|---|---|---|---|
| 1440×900 | 0 | 300 | 0 | 300 |
| 1280×720 | 0.53 | 300 | 0.65 | 300 |
| 1024×640 | 0.86 | 300 | 0.98 | 300 |
| 900×600 | 1 | 294 | 1 | 274 |
| 800×500 | 1 | 220 | 1 | 199 |
| 844×390 | 1 | 138 | 1 | 120 |
| 390×664 (phone) | 0 | 196 | 0.50 | 196 |

**The Librarian's question** (Josef 2026-12-09: "Yes, fix it"; the order agreed with the search session). While the
question is up, its panel is the stack, and nothing may cover it, since it is where the member acts:

1. Below a 760px-tall window the panel closes up to a phone's sizes (16px padding and gap 12, the line at 19px).
2. Then the books get smaller, so the front book stands 24px under the panel, down to 120px (110 on a phone).
3. Then the wheel sinks below the bottom edge, only as far as it must, and never out of sight: the front book's top
   still shows, at least 12px of it. A hovered choice lifts its books by 46px and by as much as the wheel sank, but
   never closer than 8px under the panel (`fit.ts`, `underPanel`).

| Window (4 choices) | Panel ends | Books | Wheel sinks | Front book's top |
|---|---|---|---|---|
| 1440×900 | 390 | 300 | 0 | 497 |
| 1280×720 | 366 | 245 | 0 | 391 |
| 1024×640 | 366 | 186 | 0 | 390 |
| 900×600 | 366 | 156 | 0 | 390 |
| 800×500 | 366 | 120 | 51 | 390 |
| 844×390 | 366 | 120 | 78 | 378 |
| 390×664 (phone) | 362 | 196 | 0 | 401 |

**Place.** Each place the spectacles go to has a name (hello, typing, writing, watching; for a visitor, the book they
read). When the layout changes (a resize, a zoom, a scrollbar, a turned phone), they go to that name's new place at
once, with no travel. At a mark (the note's, the question's, the field's), they follow the mark once the page has
laid out again, and whenever the mark or the block it sits in changes size.

`npm --prefix web run test:search-resize` (web/e2e/search-resize.mjs) resizes the window live through 1440×900,
1280×720, 1024×640, 900×600, 800×500, 390×664 and 844×390 and back, in Chrome and WebKit. It covers a visitor
(browsing and typed) and a member (idle, a book up, the Librarian's question). After each resize nothing may overlap,
and the spectacles must be within 1px of their anchor.

## Search facts (Josef, 2026-12-09)

The demo has to find a person by the company they built, their field, their CWRU school and class year, their city or
how far their venture got. A book says those only by chance: a company is found only if a chapter happens to name it,
and nothing said who graduated when. So each book may carry a private record of them (`discovery/facts.py`,
`search_facts`): CWRU degrees as {school, degree, year}, and short phrases, each with a kind.

**What is kept** (Josef, 2026-12-09: "Yes let's adopt this rule"): something the member shared about themselves that a
stranger might have in common with them, or might look them up because of: a reason to reach out, or common ground to
open a conversation. Each is a phrase as they'd say it, of one kind: `place` (hometown, cities and countries lived
in), `school` (programs, study abroad, labs, other schools), `organization` (employers, companies founded, teams,
clubs, Greek life, volunteer groups), `activity` ("Varsity swimming", "Formula SAE"), `milestone` (sold a company,
raised money, patents, publications, awards) or `field` (industries, specialties, skills, languages). Never contact
details: those come only with an accepted checkout. One reader (`interview/facts.py`, Haiku) reads résumés, interview
answers and notes on public interviews by this rule; `evals/facts.py` checks it. Facts stored before the rule (the
five fields organizations, fields, city, stage) are read as phrases (`facts.upgraded`), and
`scripts/migrate_facts.py` rewrites them and reads members' answers again.

**An exception to D2, on purpose.** D2 (trove.md) searches only a book's public text. These facts aren't on the book,
but they are the author's own, given to be found, as Josef ruled for employers on 2026-12-06 ("not tags but
searchable"). They aren't printed on the book page or as tags; they find a book, and the Librarian may say them:

- The word match reads them as one more field of every chapter of the book, at 1.5, as exact as a title. A year is
  said every way it's typed ("2009", "class of 2009", "09"), a past year adds "alumni" and a coming one "student", and
  each phrase is matched as said. A company in someone's facts is a topic, so
  "Ford" isn't taken for an author called Ford alone.
- The Librarian is told the facts of the books it reads (`<facts>`, after the cached shelf), to know whose book a
  member is looking for and to say why it's theirs ("Sold their first company to Workday."). The books whose facts hold a word of the need
are marked `matches_need` and listed first, and a year reads "CWRU class of 2015". On the 33 real seeded books, a bare
year among a school's words was misread as any year: "class of 2015" picked a 2004 graduate three times in four,
and four in four were right once marked.
- **No never-shown guard** (Josef, 2026-12-09: "we shouldnt censor, just show the hidden reason, that's part of the magic", and
  "this is a networking site, everything you upload is to sell yourself"). A line held back for naming a fact is
  gone, and with it the neutral pick line. A pick's line and a choice's label may use a book's facts as they use its
  chapters; the quoted sentence must still be one of the chapter's own.

For an unclaimed book the record comes from its seed file (`cwru` and `facts`, books/unclaimed.py). A member's will
come from two places, neither wired yet (Josef, 2026-12-09): the optional program (degree and field, "BS Biomedical Engineering"), class year and city they
give before the interview (owned by auth, editable in Settings), and the companies, school, field and city the AI
extracts from their résumé (never the book; the résumé text is still deleted). Both reach discovery through
`discovery.service.save_search_facts`, as the sources "declared", "interview" (read from their own answers, again after each round of adding) and "resume". Each source keeps its own part of
the record, merged when read (phrases join without repeats, what they declared first). An author can't see or edit their search facts, for now:
they see only their one line and their "Ask me about" topics. When
a seeded book is claimed, its record still names the placeholder author, so the claim flow must move it with the book.

**"Ask me about".** The topics an author lists for a call are public (`ask_me_about` on the book) and searched at
1.5, like a short chapter title.

**Words.** "Alumni" (and alum, alumnus, alumna, alums) is no longer a stop word: it finds the authors with a CWRU
class year behind them. "Grad" stays one, since it means a graduate and grad school alike. New synonym groups cover
medtech, biotech, fundraising and exits, and a few two-word phrases are matched as one word on both sides ("medical
device" is "medtech", "seed round" and "raised money" are "fundraising", "venture capital" is "vc").

## Refining in plain words: a backend sketch (not built)

The reader types "only people who raised money" into the bar and the Librarian narrows the results it last gave.
UI Design is drawing it; the UI isn't approved, so nothing is built. Josef's answers (2026-12-09) are folded in.

1. **The request** is `POST /discovery/librarian` with `refine` (the words) and `within`: the book ids the reader
   sees now, Librarian picks first. Results only ever narrow, so everything returned is in `within`. The server
   keeps no history; the client sends what it shows.
2. **Code first, with no call.** A refinement that names a search fact narrows by the structured record:
   - a stage ("raised money" or "funded" → funded or sold; "sold" or "exited" → sold);
   - a class year or a range ("before 2010", "recent grads");
   - a school or a city.

   This is the same match that marks `matches_need` in the Librarian's `<facts>` today. Anything else is a word
   match over `within` only, at the hand's coverage.
3. **One Haiku call** when code can't tell. It reads `within` as the Librarian reads a shortlist (with `<facts>`) and
   returns the ids that fit and a heading. It is checked like a pick: only ids in `within`, and no line that shows a
   fact.
4. **What comes back.**
   - Up to 3 Librarian picks, first, as the first search now gives (`MAX_PICKS`).
   - Then the rest of `within` that the word match keeps, in its order.
   - A pick from before stays if it is still in; otherwise the Librarian picks again among what's left.
   - The cache key adds `within` and `refine`.
5. **Nobody matches:** the stream says so (`words` empty, done "nothing"), and the reader sees the empty state, not
   the last results (Josef).
6. **Deleting a refinement** back to an earlier query restores that result from a client cache, with no request when
   the query is exactly the same (Josef). That does simplify the backend:
   - No undo route and no server-side history: `within` is all the server needs, and the client already has it.
   - The client keys its cache by the exact chain (the first query, then each refinement) and keeps the whole
     state of each step: hand, picks, heading, a question and its answer.
   - The cache is per tab and goes on reload. The server's answer cache (`librarian_answers`) already makes an exact
     repeat cost no AI; the client cache saves the round trip and the redraw.

   The one thing it can't do is notice a shelf changed meanwhile. That's acceptable for minutes, and a reload
   clears it.

**Hidden facts filter as well as find** (Josef, 2026-12-09: "allow it, don't arbitrarily over complicate the design").
"Only people who sold" may leave just the books of those who sold, and the Librarian may say so.

## Large shelves

The Librarian reads only stage one's shortlist, so a search costs the same at 40, 300 or 1,000 books: the shelf's
size changes only the word match's time (about 13 ms at 280 books, in the app). Embeddings aren't used: the search
concepts give the word match the reach a vague need needs, for a tenth of a cent per book, once, and no new vendor.

## The word match: a short recommendation

Keep `instant.py` in the app; don't use Atlas Search. Tests run on a local MongoDB, which has no Atlas
Search. At this size the in-app index builds in 10 ms and answers in 1 ms. Revisit at a few thousand books:
Atlas Search with `lucene.english`, `fuzzy` and a synonyms collection.

Its synonym list was written with the eval in view, so its scores are optimistic. Grow the list from real
searches that found nothing.

## Josef's search feedback (2026-12-09)

- **Up to three picks** in today's UI (he set the SearchMany design aside: "let's leave what we have today"). Each
  pick has its own line and sentence, best first, and the heading sits over the first and speaks of it alone.
- **Short quotes** (quotes.py). A quote is one sentence of the chapter, word for word, or two when the first is under
  80 characters and both fit, at most 220 characters (`QUOTE_MAX`, the same as the weekly pick's). A longer sentence
  is cut at a word, after a comma or a dash when one is near, and marked "…"; when the match is late in it, the quote
  opens on "…" so the match is in view. A pick's sentence is cut the same way.
- **How a keyword result explains itself** (Josef, 2026-12-09; no AI, so it stays instant and free).
  `GET /discovery/words` returns `quotes`, one per book in the hand: `{kind, quote, chapter_id, chapter_title,
  matches}`, where `matches` are [start, end) offsets in `quote` of at most two matched whole words, set in bold
  (system.md, "the match in bold").
  - `text`: the words are in the book (any chapter). The sentence holding most of them, word for word.
  - `fact`: found only by a search fact. The fact's short phrase ("CWRU class of 2015, BS", "Acera Surgical",
    "Sold their venture"), shown without quotation marks since it isn't the author's words; no chapter.
  - `concept`: found only through a related idea (a search concept, else a tag). The sentence the concept came
    from, with its chapter; no matches.
  - The hand is ordered text, then fact, then concept, the word match's order within each. A hand dealt with
    nothing typed or by a name gets a good sentence of each book as `text` with no matches.
- **Questions asked more often.** The prompt told the Librarian to ask about a feeling with no situation behind it,
  then three times to answer instead; on 8 vague needs on the seeded shelf it asked 2 times. It now says, in
  character, that a good reference librarian asks the one question rather than guess: it then asked 5 times in 8, and 4 of the questions held. A choice's
  label may use its books' search concepts as well as their words, since labels are in the member's voice ("I never
  found what I wanted to study") and concepts say things that way; before, a third of offered choices were dropped.

## Visitors (Josef, 2026-12-14)

Signed out, search is the member's: the word match on every key and the real Librarian on Enter or a pause. It
reverses 2026-12-06, when search needed an account and the field opened a Join panel. Checking a book out still needs
an account.

- **A search is one finished Librarian answer,** counted as members' calls are: only a fresh call that reaches `done`.
  `GET /discovery/words`, a cached answer, a name, a call dropped at the next key, a failed call and the rerun after
  a refine question are free.
- **Three a day per browser** (`visitor_searches_per_day`), its day starting at its first search. The browser is a
  signed visitor cookie (`trove_visitor`: HttpOnly, SameSite=Lax, Secure over https, signed with
  `EMAIL_LINK_SECRET`), set by the first `/discovery/librarian` answer. The count is the server's
  (`visitor_searches`, discovery's, a TTL index on `expires_at`); the client only ever hears 429.
- **Guards on the bill,** whatever the cookie says: `visitor_searches_per_address` (10; clearing cookies makes a new
  browser, not a new address) and `visitor_searches_site` (300). Both count every finished fresh visitor call, refine
  reruns too. The address is `client_address`'s, the one the attempt limits use: the `TRUSTED_PROXY_HOPS`-th entry
  from the right of X-Forwarded-For (1 on Render), since a caller can write anything on its left. Only a digest of
  it is stored.
- **Past any of them,** `/discovery/librarian` answers 429 before the stream; a cached answer still streams. The
  books of the last answer stay on screen. The next search that would ask is the visitor's line and Join
  (`VisitorWheel`, board SearchVisitorA), and Join or Enter carries the words typed into joining.
- **The settings** are in `api/trove/discovery/search.yaml`, beside `librarian_calls_per_hour`.
