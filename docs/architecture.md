# Architecture

How Trove is put together. For what the product is, see [trove.md](trove.md).

## Overview

```
Browser ── web/ (React, Vite) ── /api/* ──► api/ (FastAPI) ──► MongoDB Atlas
                                                  └──────────► Claude (Anthropic API)
                                                  └──────────► Brevo (email)
```

In development, Vite serves the app on `:5173` and forwards `/api/*` to FastAPI on `:8000`,
removing the `/api` prefix. The frontend never talks to MongoDB or Claude directly.

## Backend

- `trove/main.py` builds the app. It lists every feature's router (`ROUTERS`) and index setup
  (`INDEX_SETUPS`).
- `trove/core/database.py` connects to MongoDB in the background when the app starts, retrying
  every 5 seconds. Until it's connected, routes that need the database return 503, and
  `/health` reports `"database": false`.
- `trove/core/config.py` reads settings from the root `.env`; real environment variables win.
- **Sessions:** `POST /auth/login` (and `/auth/verify`) starts a 30-day session: a random token
  in an HttpOnly, SameSite=Lax cookie (`__Host-trove_session`, Secure, over https; `trove_session`
  on http://localhost, where Secure can't hold), also returned in the body for the API docs and
  scripts, which send it as `Authorization: Bearer`. A request signed in by the cookie that changes
  something must carry `X-Trove-CSRF: 1`, which another site can't add. `POST /auth/logout` ends
  the session and clears the cookie. Only the token's SHA-256 hash is stored, in `sessions`, with a
  TTL index for expiry. `get_current_user` checks the session and
  the account on every request, in one database trip (a `$lookup`, so MongoDB 5.0 or later).
- **Speed:** the database is in the cloud, so every trip costs a network delay (tens of
  milliseconds). A route that shows a list reads each kind of related data once for the whole
  list (`$in`), not once per item, and runs independent reads together with `asyncio.gather`. See
  `Lookups` in `trove/checkouts/router.py`.
- **Errors:** validation errors never echo submitted values, and database errors become a
  generic 503. Responses are `Cache-Control: no-store`, except the API docs, `/status`
  and pictures used in emails.

### Data ownership

Each feature's `api/trove/<feature>/__init__.py` describes its collections in full.

| Owner | Collections |
|---|---|
| auth | `users`, `sessions`, `auth_attempts` (attempt limits), `book_claims` (private notes on books made for people who haven't joined) |
| books | `books`, `bookmarks` (private wishlists), `unclaimed_tombstones` (seeded books that must not come back) |
| interview | `interviews`, `resume_texts` (deleted after 30 days), `reading_questions` (the question after a meeting), `sparks` (unused) |
| discovery | `recommendations`, `weekly_picks`, `librarian_answers` (a week's cache), `librarian_calls` and `visitor_searches` (limits), `catalogue`, `search_concepts`, `search_facts`, `match_profiles` (unused) |
| checkouts | `checkouts`, `checkout_reports`, `checkout_blocks` |
| messaging | `messages`, `message_threads` |
| meetings | `meetings`, `free_time` |
| notifications | `notifications` (one per email sent), `email_outbox` (failed sends, retried) |

`api/trove/talks` drafts books from public interviews. It owns nothing and has no routes or screens.
A pull request that adds a collection adds it here and registers its cleanup with `@on_account_deleted`
(`trove.auth.service`) if it holds anything about a member.

### Functions features call on each other

These are in each feature's `service.py`. If you change one, fix its callers in the same pull request.

| Function | What it gives |
|---|---|
| `books.get_public_book(db, book_id)` | The book as readers see it, or `None` if it isn't on the shelf. It includes `author_id` and `copies` for other features' logic; never show either |
| `books.get_book_of(db, user_id)` | That member's own book, whatever its state |
| `books.has_finished_book(db, user_id)` | Whether they may check a book out: theirs is on the shelf, or was |
| `books.list_shelf(db, *, limit, ...)` | Public books, newest first |
| `interview.nothing_open(db, user_id)` | Whether no questions or changes are open on their book |
| `interview.ask_after_reading(db, author_id, checkout_id)` | Queues the author's one question after a meeting. Safe to call twice |
| `auth.first_name_of(db, user_id)` | For greetings. Books show the full name |
| `auth.contact_details_of(db, user_id)` | What they chose to share. Call it only after an accepted checkout |
| `checkouts.get_checkout_for(db, checkout_id, user_id)` | The checkout, if this person is in it |
| `checkouts.fully_checked_out(db, books)` | Which of these books the shelf should hide. Never a label or count |
| `checkouts.past_meets(db, user_id)` | People they've met. Nothing uses it yet; it is for recommending a book to someone |
| `messaging.post_note(db, checkout_id, text, event=None)` | Posts a short app note into an open conversation |
| `messaging.email_new_message(db, message)` | Emails whoever didn't write it, at most every 10 minutes. Run it in the background |
| `messaging.checkouts_with_new_messages(db, user_id, checkouts)` | For the private "New message" marker |

## AI

- All Claude calls go through `trove.ai.client.Claude`. It sets the model (`ANTHROPIC_MODEL`,
  default `claude-sonnet-5-5`; never an Opus model, and Haiku for small steps) and turns on server-side refusal fallback for models that support
  it. A refusal raises `ClaudeRefused` rather than coming back as a normal response.
- Prompts are Markdown files in `trove/ai/prompts/<feature>/`, loaded with `load_prompt`. Keep the
  prompt prefix stable (no dates or member data in it) so prompt caching works.
- `api/evals/` runs a feature's prompts on fixed test personas against the real API, and saves
  the outputs for people to read and compare.

## Frontend

- `src/app/App.tsx` is the route table. Pages live in `src/features/<feature>/`.
- `src/api/client.ts` is an `openapi-fetch` client typed by the generated `src/api/schema.ts`. The
  browser sends the session cookie itself; a middleware adds the `X-Trove-CSRF` header.
- **Every page** names the browser tab with `usePageTitle("…")` (`src/ui/usePageTitle.ts`): "<title> · Trove".
  After a page change, focus moves to the new page's `h1` unless the page placed it itself
  (`src/ui/usePageFocus.ts`). A page that throws shows a short error in place of the page, with the
  top bar still working (`src/ui/ErrorBoundary.tsx`); `main.tsx` has a last one around the whole app.
- `src/features/auth/AuthProvider.tsx` holds the signed-in member. `RequireAuth` guards pages that
  need a session; the page waits for `GET /auth/me` to say who is signed in.
- **Loading:** pages appear whole. A page renders `<PageLoading />` (`src/ui/Loading.tsx`) while it
  fetches what it needs to show, and the `LoadingGate` in `App.tsx` keeps the screen hidden until none
  is left, with a still placeholder after 200ms. Signed-in pages are split out with `lazy` and preloaded
  once the first screen is up.
- Design tokens are CSS variables in `src/ui/styles.css`. The look and how to design with it:
  `docs/design/system.md`.

## Hosting

For going live, the API also serves the built website (`trove/serve.py`), so one service answers both.
See [deploy.md](deploy.md).

## Testing

- **API:** pytest with an async HTTP client against the real app.
  - Database tests use a real MongoDB and a throwaway `trove_test_*` database. Locally, set
    `TROVE_TEST_MONGODB_URI` to one on your own machine (CONTRIBUTING.md, "Tests"); without it they use the far slower
    shared cluster. In CI it's a MongoDB service container.
  - Claude is replaced by `FakeClaude`.
- **Web:** Vitest with jsdom and Testing Library.
- **CI** (`.github/workflows/ci.yml`) runs lint, format, tests, the API-client freshness check,
  type-checking and the production build on every PR. `scripts/check.py` runs the same steps
  locally.
