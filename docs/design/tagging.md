# The Librarian's catalogue: tagging, shelves and personalization

Status: the direction Josef approved on 2026-12-06, partly built. **What exists is under "As built", near the end.** The rest is the
plan as written then: tagging again after an edit, authors reviewing their tags, and personal ordering (section 6) are not built.
"Today" below means before the catalogue. The live shelves are in `api/trove/discovery/`.

## Why this matters

Search, the theme shelves and personal ordering all depend on one thing: how well the shelf knows what each chapter is about and whom it would help. Today it knows almost nothing.

- **No tags exist.** A book has a title, a back cover and 3–5 chapters (a title, plus a 3–5 sentence summary in the author's voice).
- **The theme shelves were fake** (fixed 2026-12-09: six theme shelves from the catalogue, served by `GET /discovery/shelves`). They were lists of sample-book titles typed into `ShelfPage.tsx`, so a real member's book could never appear on them.
- **Search sees only the words.** Search and the Librarian read the raw text on every call.
- **The plan already rules out genres.** `docs/trove.md` says the shelves will be grouped by categories that are "not genres", because "chapters vary too much for one genre per book".

The catalogue below fixes this. It tags **chapters, not books**. Every tag is **grounded in the author's own sentence**, the author can remove any tag, and the tags feed search, shelves and personalization in the same way.

## 1. Principles

1. **The chapter is the unit.** A book about leaving pre-med may have one chapter on telling your parents and another on learning to code. Each chapter gets its own tags, and a book's tags are the union of its chapters' tags.
2. **No tag without evidence.** Every tag points at the number of a sentence in that chapter's text that supports it. Code checks that the sentence exists and drops any tag that has no evidence, exactly as search checks its quotes. A résumé never feeds a tag.
3. **A fixed vocabulary for structure, the author's words for detail.** Shelves and matching need fixed tags. The specific texture ("orthopaedic surgery", "a co-op in Cleveland") lives in free phrases taken from the text.
4. **Tags describe experiences, not people.** No tag ranks, rates or labels the author: no seniority badges, prestige or employer tiers. It is the same no-performance rule.
5. **Tags are hidden from readers.** Readers meet them only as shelf names and as the Librarian's "why". Book pages show no tag chips. (Decision 1.)
6. **Authors stay in charge.** Tags appear in review and on My book, and the author can remove any of them. A removed tag is remembered and never re-added.

## 2. What a chapter gets tagged with: six facets

| Facet | What it captures | Kind | Example |
|---|---|---|---|
| **Moment** | The situation or turning point the chapter is about. This matters most, because it is what a person in need is living through. | Fixed list, 1–3 per chapter | `leaving-a-path`, `telling-family`, `first-job-search`, `rejection` |
| **World** | The field or setting it happened in | Fixed list, 1–2 | `medicine`, `research-lab`, `startups`, `teaching` |
| **Takeaway** | What a reader gets from the call | Fixed list, 1–2 | `how-to`, `decision-story`, `insider-view`, `recovery` |
| **Stage** | When in a life or career it happened | Fixed list, 0–1 | `early-college`, `late-college`, `first-years-working`, `mid-career` |
| **Needs** | Who this chapter would help, as short phrases | Free text, 2–4 | "someone deciding whether to leave pre-med", "a first-gen student explaining a change of plan to family" |
| **Specifics** | Concrete things named in the text | Free text, 0–5 | "MCAT", "co-op", "Cleveland", "grant writing" |

Notes:

- **Needs is the most useful facet for search.** A member types a need, and the shelf holds needs phrased the same way, so need matches need. Each phrase is written from the chapter's sentences and cites them.
- **Stage enables "ahead of you on the path".** People mostly want someone a step or two further along the same road, not someone identical. Stage is for matching only and is never displayed. (Decision 2.)
- **Specifics are only things the author actually said** in the approved chapter text: places, programs, tools, exams and skills. Employers aren't tags, but search still finds them: if a chapter names an employer and someone searches for it, the word match and the Librarian find that chapter through its text.

### A starter vocabulary (to refine with Trove AI, then for Josef to approve)

**Moment (about 30):**

| Group | Tags |
|---|---|
| Changing direction | choosing-a-major, changing-majors, leaving-a-path, switching-fields, coming-back-after-a-gap |
| Getting started | first-job-search, first-internship, getting-into-research, applying-to-grad-school, starting-a-company |
| Setbacks | rejection, failure-and-recovery, burnout, being-behind, imposter-feelings |
| People | telling-family, first-in-family, caring-for-family, finding-a-mentor, working-with-a-hard-boss |
| Making decisions | negotiating, money-decisions, choosing-between-offers, saying-no |
| Moves and identity | moving-countries, language-and-belonging, building-community |
| Skills | learning-a-skill-fast, teaching-and-explaining, leading-a-team |
| Other | other, which logs a proposal (see §5) |

**World (about 25):** medicine, nursing-and-health, research-lab, engineering, software, data, design, startups, business, finance, law, policy-and-government, nonprofit, education, teaching, arts-and-music, writing-and-media, trades-and-building, food-and-farming, sports, military, science, environment, campus-life, other.

**Takeaway (6):** how-to, decision-story, insider-view, recovery, a-skill, perspective.

**Stage (6):** before-college, early-college, late-college, grad-school, first-years-working, mid-career-and-later.

Every fixed tag carries a one-line definition, aliases ("premed", "pre-med", "MCAT" belong to leaving-a-path and medicine, among others) and one or two worked examples. The aliases also feed instant word search.

## 3. Theme shelves are queries, not tags

A shelf is a named rule over tags, which Josef approves, kept separate from the tags themselves:

```
Changing course   = moment in {changing-majors, leaving-a-path, switching-fields}
Starting over     = moment in {coming-back-after-a-gap, moving-countries, failure-and-recovery}
First in the family = moment in {first-in-family, telling-family}
Building something = moment = starting-a-company OR takeaway = how-to AND world in {startups, engineering, software}
Into the lab      = moment = getting-into-research OR world = research-lab
```

- Shelf names stay editorial and stable, while the tags can grow underneath them.
- A shelf shows only when it holds at least 4 books, so there are never sad, near-empty rows.
- A book can stand on several shelves, which the reader already supports.

## 4. How a book gets tagged

**When:**
- when a book is put on the shelf;
- after an author edits a chapter's text (debounced; only that chapter);
- when the vocabulary changes version (a backfill job).

**How:**
1. One **Sonnet 5.5** call per book. Tagging is rare and quality matters, so the cheaper Haiku isn't worth it here. It costs about 1–2¢ per book. Prompt text goes in `api/trove/ai/prompts/discovery/tagging.md`.
2. **Input:** the vocabulary (definitions, aliases, examples) as a cached block, plus the book's chapters with numbered sentences. No résumé, no interview transcript, only the approved public text.
3. **Output for each chapter:** fixed tags, each with an evidence sentence number and a fit rating (`exact`, `close` or `stretch`), plus the needs phrases and specifics, each with their evidence.
4. **Checks in code:**
   - the tag is in the vocabulary;
   - the evidence sentence exists;
   - a specific appears verbatim in the text;
   - employers aren't made into tags (the model flags them); they stay findable through the text;
   - `stretch` is dropped;
   - each facet is capped at its maximum.
5. **Storage:** in a discovery collection, `catalogue` (`book_id`, `chapter_id`, tags with evidence, needs, specifics, vocabulary and prompt version, model, `tagged_at`). Discovery owns it, and books never reads it. Books tells discovery when a book is shelved or edited, through a new hook that discovery provides.
6. **Author review:** before "Put it on the shelf", and on My book, each chapter shows a quiet line, "The Librarian shelves this under: Changing course · Medicine". Each item can be removed. Removals are stored as `rejected` and respected on every retag.

## 5. Keeping the vocabulary alive

- When nothing in the list fits, the model answers `other` and writes a proposed tag with its evidence.
- A monthly report groups the proposals ("five chapters about caring for a sibling"). Josef approves new tags or shelves, and a backfill retags the affected books.
- **Signals of a bad tag:** a high rate of authors removing it, or a tag that never helps search. The report lists both.

## 6. Personalization: what the member does, not what they glance at

**Members see only titles on the shelf, so opening a book counts for nothing.** Only real interaction counts, and each interaction adds the tags of that chapter to the member's private interest profile:

| Signal | Weight |
|---|---|
| "Yes, we met" on a checkout | 5 |
| Asking to check out a book; the chapter they came through counts double | 4 |
| Reading a chapter: opening the chapter itself, past the title page | 2 |
| Choosing an answer to the Librarian's One Question | 2 |
| The tags of a search need (tagged with the same vocabulary, at query time, free from the word match) | 1 |
| Their own book, if any: its moments and world, plus its stage, used for "ahead of you" | separate, see below |

**How the profile behaves:**
- Interests fade with a half-life of about 30 days, so the profile follows what someone needs now.
- It is stored privately in discovery and deleted with the account.
- There's no AI call per page view: scoring is plain arithmetic in code, so it's fast and free.

**How the profile is used:**
- **Theme shelves**, in order of the member's interest in each shelf's tags.
- **Within each shelf**, chapters ranked by:
  1. fit with the member's interests;
  2. a "path" bonus: same moment or world as the member's own book, at a later stage;
  3. a small freshness bonus;
  4. a daily rotation seeded by the member and the date, so new and quiet authors get seen and the same few never sit at the front.
- **Near your story:** a shelf for members with a book, of chapters that share their moments, a step further along.
- **Recently added** stays last, for everyone, newest first.
- **Always excluded:** your own book. Books whose copies are all lent stay hidden as they do today. Books you've already checked out move to the back.
- **Visitors and new members** with no profile get the theme shelves in a rotating order.
- **No popularity anywhere:** how many people interacted with a book is never stored as a score or shown.

**Transparency:** Settings gets "What the Librarian is keeping in mind for you": the interests as plain words, each removable, plus a Reset. (Decision 4.)

## 7. How search uses the catalogue

- **Word match (instant):** matches the chapter text itself (so a named employer, place or person is found), plus aliases and specifics, so "premed" finds every chapter tagged leaving-a-path and medicine.
- **The Librarian (Leaning Shelf):** the cached shelf block includes each chapter's tags and needs phrases next to its text. Need-to-need matching should lift pick precision and recall on vague needs, which is the measured weak spot.
- **Past about 150 books:** filter by tags first, down to the 40–60 chapters whose tags match the search need, then the Librarian chooses among them. That may delay or remove the need for a meaning-based pre-filter (embeddings).
- **One Question:** its choices come from the tags that split the candidate chapters ("Leaving medicine, or staying in health another way?"). They're grounded because they come from what the shelf actually holds.

## 8. How we know it's good

1. **A gold set.** Hand-tag every chapter of the sample books, about 80 chapters, in a short tagging session. Trove AI drafts it and Josef (or a teammate) corrects it.
2. **A tagging eval** (`api/evals/tagging/`), with targets:

   | Measure | Target |
   |---|---|
   | Precision per facet | ≥ 90% |
   | Recall per facet | ≥ 75% |
   | Evidence | 100% verified |
   | Employers as tags | none |
   | Stability: the same book tagged 3 times | ≥ 90% identical tags |

3. **Downstream:** re-run the search eval with tags in the shelf block. The target is precision held at about 100%, with better recall on vague needs. Add a personalization check on synthetic member histories: does a member who read three "leaving medicine" chapters see that shelf first?
4. **In production:** author removal rate per tag, the share of `other`, and the shelves that fall under 4 books.

## 9. Build order

| Step | Seat | What |
|---|---|---|
| 1 | Trove AI | Draft the vocabulary with definitions, aliases and examples from the sample books, plus the gold set. Josef approves the vocabulary and the shelf rules. |
| 2 | Trove AI | Tagging prompt, eval and backfill script; the scripted path for `--scripted-ai`. |
| 3 | Trove API | The `catalogue` collection, hooks on shelve and edit, the shelves endpoint (server-built, ordered), and signal recording on chapter read, checkout, met and One Question choice. |
| 4 | UI Design → UI build | Tag lines in review and on My book; the shelf page drawn from the endpoint; Settings, "What the Librarian keeps in mind". |
| 5 | Trove AI | Tags folded into the Leaning Shelf call and the word match; the search eval re-run. |
| 6 | Quality | QC everything, including tagging a fresh book live with the real AI. |

Steps 1–2 can run now, alongside the search design. Step 3 waits for Josef's answers below.

## Decided (Josef, 2026-12-06)

- The Librarian assigns tags; the author can remove any of them in review.
- Josef approves a fixed list of shelves and tags; the Librarian proposes new ones and never adds them itself.
- No tracking of opens. Only real interaction counts: reading a chapter, asking to check out, meeting, answering the One Question.
- Searches never become shelves.

Also agreed:

- **Tags are hidden from readers.** Readers meet them only as shelf names and the Librarian's "why". Authors see and edit their tags on My book; UI Design will design that later.
- **Stage is for matching only** and is never displayed.
- **Employers aren't tags, but they're searchable** through the chapter text. Don't make the rules so strict that the product acts weirdly: if it's in the text, search finds it.
- **The interest profile is visible:** members can see and remove what the Librarian keeps in mind for them, in Settings.

## As built (Trove AI, 2026-12-06, steps 1–2)

What changed from the plan above while building it, so step 3 starts from what exists:

- **Files.** Vocabulary and shelves: `api/trove/discovery/taxonomy.yaml` (version 1). Tagging, checks, shelves
  and storage: `api/trove/discovery/tagging.py`. Prompt: `api/trove/ai/prompts/discovery/tagging.md`. Gold set
  and eval: `api/evals/tagging/`. Backfill: `scripts/tag_books.py` (dry run unless `--write`; `--live` only on
  trove_prod). The scripted AI has a `discovery/tagging` reply, so `--scripted-ai` tags for free.
- **The sample shelf has 61 chapters**, not about 80. All 61 are in the gold set, nine calls flagged `check` for
  a human.
- **One Sonnet 5.5 call per book**, thinking off, effort medium. The vocabulary (about 10,000 tokens) is a cached
  block, so a book costs about 1.5 cents once the cache is warm; the first book of a batch writes it alone.
- **Exact and close.** The model rates every tag exact, close or stretch. Stretch is dropped. A close tag stands
  only when its facet has no exact one: beside a sure tag, a fairly-sure one was wrong about half the time and
  was what changed between runs. Those close tags aren't thrown away: they're stored as `also`, with their
  evidence, for matching a need to a chapter (step 5), and never put a book on a shelf.
- **Stored shape** (`catalogue`, one document per chapter, `_id` = chapter id): `book_id`, `author_id`, the four
  fixed facets as `{tag, fit, sentence, evidence}`, `also`, `needs` as `{text, sentences}`, `specifics` as
  `{text, kind}`, `proposed` (only beside an `other` tag), `version`, `model`, `tagged_at`. Indexed on
  `book_id` and `author_id`, deleted with the account.
- **Sentences** are split by `trove/discovery/sentences.py`, shared with the Librarian's search, so "2 a.m." and
  "Dr." stay whole, closing quotes stay with their sentence, and search quotes and tag evidence number a
  chapter the same way.
- **The backfill tags every book on the shelf**, including one whose copies are all out
  (`books.service.all_shelved_books`; readers' `list_shelf` hides those).
- **Vocabulary examples are invented**, never taken from the sample books, so the eval measures tagging and
  not recall of its own examples.
- **"Starting over"** no longer includes failure-and-recovery, which is "When it goes wrong"; with it, half the
  shelf stood on both. It waits for real books.
