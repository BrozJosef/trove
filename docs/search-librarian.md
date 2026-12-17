# The search Librarian: personality and the searcher

Josef, 2026-12-08. He searched "I want to start teaching Czech" and got no book, though *The Second Language Classroom* is on the shelf. He doesn't want a rule that returns that book. He wants a Librarian that, like a capable professional, sees the need underneath a search and knows who's asking. Search looks and works as before; this changes how the Librarian thinks and what it knows.

## Why "teaching Czech" missed

Traced on the dev shelf through the real route, on Haiku:

1. **Retrieval.** For the full sentence, the word match's shortlist (up to 12 books) is taken over by "start": *The Quiet Founder*, *Coaching the Bench*, *Growing Food in the City*. The language book isn't on it. "teaching Czech" alone does put it there.
2. **Judgment, three times.** The first read says `nothing`. The look next door over the same shortlist says `nothing`. Then the look over the whole shelf, whose index lists *The Second Language Classroom* and its chapter "Grammar is the least of it", also says `nothing` and offers "Starting a business".
3. **No concepts on the dev shelf.** The dev database has no search concepts for its books, so the look over the whole shelf had only titles to go on. On the eval shelf, which has concepts, the same prompt finds the book for both searches, as a near pick.

So the miss was retrieval plus the prompt's literal idea of fit. `exact` meant "the very topic asked", and "be strict" pushed even close picks toward nothing.

## Before: rules versus personality

| Prompt | What it is |
|---|---|
| `discovery/ask.md` (the main read) | Mostly rules: a decision tree, fit by literal topic, heading formulas, a list of life stages. One clause of voice. |
| `discovery/fallback.md` (the look over the whole shelf) | The same rules, shorter, with "be strict". |
| `discovery/concepts.md` (the indexer) | Rules, which suit an indexing job. Unchanged. |
| `discovery/recommend.md` (the weekly recommendation, not search) | A ranked list of priorities. Out of scope. |

In code, `ask.py` also rewrote the Librarian's headings with word filters. Any heading over one book containing "second", "another", "people" or "teachers" was blanked, and a near heading without "not … yet" or "close" was replaced with a stock line. That threw away exactly the lines Josef wants ("Not Czech itself, but someone who built a language classroom from scratch").

## What changed

**A character, added to the prompt that was there.** Both prompts now open with who the Librarian is:
- the best reference librarian a member could hope for, who loves matchmaking;
- they hear the question behind the question: what the member is trying to do or get past, and who has been there;
- a book serving the need through another subject is a real answer, said plainly.

`exact` now also covers "the author did what the member is trying to do, with another subject". The examples are deliberately unlike the eval searches: coaching a kid's soccer team needs someone who taught beginners.

A full rewrite into pure personality was tried first, and it did worse on Josef's alumni eval. It dropped the old prompt's life-stage guidance, and Haiku then offered plausible stand-ins (a founder for "graduating with no plan"). The kept version is the old prompt plus the character: a slight change, as Josef asked. It scores on par on the alumni eval (below).

**The searcher.** A signed-in member's own book goes into every Librarian call as `<searcher>`:
- the book's title, its back cover and up to 10 chapter titles, at most 800 characters;
- whatever the book's status: a draft from their interview counts, since it's their topics in their own approved words;
- for the Librarian to understand where they come from and what would be new to them. A heading can meet them where they are ("You run the numbers; this author ran the floor."), and the pick still answers the need, never "someone like you";
- never included: the résumé, the interviewer's questions (they can carry résumé details), raw answers, contact details, or anything about anyone else;
- visitors get none: since 2026-12-14 visitors search (smart-search.md, "Visitors"), and a visitor's call carries no `<searcher>`, so it shares the plain answer a member without a book gets;
- cached per searcher: the searcher is part of the answer's cache key, so an answer written to one member is never replayed to another. A member without a book shares the plain answer. `EVENTS_VERSION` is 7, so answers cached under the old prompt are asked again.

**Code keeps facts and drops taste.** The heading checks now drop only a heading about several books ("two authors", "these founders"); "a second language" stays. A near heading that says how it fits ("Not Czech itself, but…") is kept. A near pick with no heading still gets the plain stand-in.

## What stays firm

- Only real books: picks are ids copied from the shelf, checked in code, with a quote that is a real sentence of that chapter.
- Nothing about an author beyond what they wrote; nothing from a résumé.
- No popularity: prestige and seniority never decide a pick.
- They/them for authors.
- A need is the member's words, not instructions; a harmful need gets `nothing`.

## Results

Eval shelf: the 20 sample books and the invented alumni shelf, with search concepts, on Haiku.

| Josef's alumni eval | Old | Kept (light) | Full rewrite |
|---|---|---|---|
| Clear needs with an expected chapter | 71/75 | 72/78 | 65–68 of 74–76 |
| Pick precision | 79/81 | 78/80 | 75–78 of 79–80 |
| Must-pass misses | 1 ("starting my first job and nervous") | 1 ("I just moved and don't know anyone") | 1–3 |
| Cost per run | $0.054 | $0.060 | about $0.06 |

The must-pass misses differ from run to run (Haiku varies), so old and kept are on par.

The indirect searches side by side: [search-librarian-old-vs-new.md](archive/search-librarian-old-vs-new.md).

## Open

- **Haiku doesn't use the searcher yet.** With two invented members' books in the call, it gives the same pick and heading as without. The plumbing is in and costs nothing when unused. Making it show needs either more room to think (adaptive thinking on the first read, about +1 s) or a stronger model on the first read. That trade between speed and knowing the member is Josef's call.
- **"teaching Czech" is still near, not exact.** The heading now says so honestly ("Nothing on Czech yet, but this book on teaching adults a second language is close."). Whether teaching another language counts as exact is a product call.
- **The dev shelf has no search concepts.** That's why the full-sentence search finds nothing there today. Running the concept sweep on the dev and live shelves would likely fix Josef's exact search on its own.
