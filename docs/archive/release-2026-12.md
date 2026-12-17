# The December release: the batch to live

> **History. Don't build from this.** The December release shipped on 2026-12-14.

Everything since 2026-12-05 ships as one push (Josef's hold). The batch is `josef/batch-12-07`, about 1,000 commits
ahead of `main` (19f5769f). A merge to `main` is a release: Render deploys it (Render owner: Daniel).

## Before the green light

1. Every in-flight fix is merged into the batch, and the batch's own checks pass:
   `python3 scripts/check.py`, the full headless e2e suite, and a regenerated client with no diff.
2. A QC pass, judged as a first-time demo viewer: bugs, and also timing, waits, motion and polish. The QC verdict
   gates the release.
3. Josef says go. Nothing below runs before that.

## The release, in order

Run from the batch worktree, with `MONGODB_DATABASE=trove_prod` for every `--live` script. Do the dry run first and read its counts
before the write. Stop at the first surprise.

1. **Render's settings, before the deploy (Daniel or Josef in Render):**
   - `ANTHROPIC_MODEL` is unset or a Sonnet id. The app must never run on Opus (Josef, 2026-12-09).
   - `AI_ALERT_EMAIL` is set.
2. **Merge to `main` and push.** Render deploys. Wait for the deploy to finish, then load the site once.
**Steps 3–7 in one command:** `python3 scripts/release_data.py` (backup to `~/trove-backups/`, every dry run, one
summary), then `--write`. The production string goes in `.env.prod` (git-ignored); `--restore DIR` undoes a run.
Run on 2026-12-10.

3. **Data migrations** (each one is safe to run again):
   - `python3 scripts/migrate_chapter_text.py --dry-run`, then `--live` (summary and body become one text).
   - `python3 scripts/migrate_designs.py --dry-run`, then `--live` (strata designs become watercolours).
   - `python3 scripts/migrate_facts.py --dry-run`, then `--live` (hidden facts become phrases; this re-reads
     members' answers on Haiku, for cents).
4. **The Veale books:**
   `python3 scripts/seed_unclaimed.py docs/notes/veale-alumni/books --live --write --tag`.
   That's 53 books, one Haiku tagging call each.
5. **Search catalogue and shelves** (the six theme shelves replace the old ones; Josef, 2026-12-09):
   - `python3 scripts/tag_books.py --live` (dry run), then `--live --write`.
   - `python3 scripts/expand_concepts.py --live --write`.
6. **Ask me about topics** for books written before the new book page:
   `python3 scripts/backfill_book_lines.py --live` (dry run), then `--live --write`. It writes topics only;
   chapter summaries are gone.
7. **Old invites data:** drop the unused `invites` collection (auth/__init__.py, 2026-12-07). Count it first.
8. **The hero needs a book:** the weekly pick skips sample and Veale books, so check that prod has at least one
   member book that can be checked out. Otherwise the hero is an empty "The next story is coming" panel.
9. **Smoke test on the live site:**
   - signed out: the shelf, open a book;
   - signed in: search, a book with a label under its name, My book editing, an interview question and Send,
     Checkouts.
10. **Tell Daniel and Alvisa** what changed.

## Spend

The release's AI calls are Haiku (tagging, concepts, topics, facts): expect well under $1. Check it with
`python3 scripts/ai_spend.py` afterwards.
