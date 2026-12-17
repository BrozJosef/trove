# Trove

> **Your next chapter, from someone who lived it.**

Trove is where CWRU students and alumni meet the people whose experience matches their story, or who could help with
what comes next. An AI interview, led by the Librarian, turns what a member has lived through into a short book: a
title and a few chapters. Others browse the shelf or ask the Librarian, and check a book out, which means a short
video call with its author. The site is live at https://trovelibrary.com.

## Before you build anything

Nobody is assigned tasks, so each agent is responsible for judging whether its change belongs. **A merge to `main`
goes live by itself.** Work only in `r6vie/senior_capstone`. Never push, commit or open anything in `BrozJosef/trove`:
it is the copy the live site is built from, and only an automatic job writes to it
([how](docs/deploy.md#two-repositories-how-a-change-goes-live)).

1. **Stop and think first.** Who needs this, where does it fit in what they are already doing, and does it already
   exist? Walk that part of the running app before writing code.
2. **Push back.** If the request hurts the idea of the site, adds a step members don't need, or copies something that
   exists, tell your human plainly and suggest something better. Do this before building, not after.
3. **Know whether it needs a yes.** Fixes don't. Anything a member would notice as new needs a short proposal and
   another person's yes. Design rules and what Trove is need more.
4. **For anything visible, read [docs/design/system.md](docs/design/system.md) and look at the real screens** before
   drawing or generating a concept. Never copy a style from an old board or an `archive` folder.

[CONTRIBUTING.md](CONTRIBUTING.md) has the details and is not optional. [docs/trove.md](docs/trove.md) says what is
decided about the product; read the section you're touching. [docs/plan.md](docs/plan.md) says what would help most.

## Stack

- `api/`: Python 3.13, FastAPI, PyMongo (async) on MongoDB Atlas, Anthropic SDK. Managed with **uv**.
- `web/`: React 19, TypeScript, Vite, React Router, openapi-fetch. Lint and format with **Biome**, tests with **Vitest**.

## Commands

Run from the repository root unless noted.

| Task | Command |
|---|---|
| Install everything | `uv sync --directory api && npm --prefix web install` |
| Run the app | `python3 scripts/dev.py` (web on :5173, API docs on :8000/docs) |
| Second copy on free AI | `MONGODB_DATABASE=trove_dev_qc python3 scripts/dev.py --api-port 8100 --web-port 5273 --scripted-ai` |
| See what real AI calls cost | `python3 scripts/ai_spend.py` |
| **All checks (run before every push)** | `python3 scripts/check.py` (`--fix` formats first) |
| Fast tests (about 2 min instead of 15+) | set up a local test MongoDB once: CONTRIBUTING.md, "Tests" |
| API tests only | `cd api && uv run pytest -q` (one file: `uv run pytest tests/test_auth.py`) |
| Web tests only | `npm --prefix web test` |
| Regenerate the typed API client | `python3 scripts/generate_api_client.py` (after any route or model change) |
| Run a prompt's evals | `cd api && uv run python -m evals.<suite>`, such as `evals.search`, `evals.interview` or `evals.librarian` (a folder in `api/evals/`; for a single file, `evals.run <name>`; costs money) |

## Layout

```
api/trove/<feature>/     one folder per feature: router.py, models.py, service.py
api/trove/core/          settings, database, shared models, errors (shared; change carefully)
api/trove/ai/            the Claude client; prompts in ai/prompts/<feature>/<name>.md
api/tests/               mirrors trove/; fixtures in conftest.py, fakes in fakes.py
api/evals/               prompt evals on fixed test personas
web/src/features/<feature>/   pages and components for one feature
web/src/ui/              shared components and design tokens (styles.css)
web/src/api/             client.ts, errors.ts, and schema.ts (generated, never edit by hand)
web/src/app/App.tsx      the route table
docs/                    trove.md (product), plan.md (what's next), architecture.md, deploy.md (the live site)
docs/design/             system.md (the design guide: start here for any UI), decisions.md (the log)
docs/archive/            history; never build from it
```

Features: `auth`, `notifications`, `books`, `interview`, `discovery`, `checkouts`, `messaging`, `meetings`
(and `talks`, backend only).
Each backend feature's `__init__.py` says what it covers and which collections it owns. Features own data, not people.

## Conventions

- **Feature boundaries.** A feature reads and writes only the MongoDB collections it owns. To use
  another feature's data, call that feature's `service.py` functions. Never query another
  feature's collections, and never import another feature's router.
- **Signed-in user:** `user: dict = Depends(get_current_user)` from `trove.auth.service`.
- **Database:** `database: AsyncDatabase = Depends(get_database)` from `trove.core.database`.
  Indexes live in the owning feature's `ensure_indexes`, listed in `INDEX_SETUPS` in `trove/main.py`.
- **Request bodies** subclass `trove.core.models.RequestBody` (strict, no unknown fields).
- **IDs** are `str(uuid4())` in `_id`. Times are `datetime.now(UTC)`.
- **Claude:** take `claude: Claude = Depends(get_claude)` from `trove.ai.client`, and call
  `await claude.create(...)`. It adds the model, the refusal fallback, and raises `ClaudeRefused`.
  Prompt text goes in `api/trove/ai/prompts/`, never inline. Follow `api/trove/ai/prompts/README.md`.
- **Email:** add a template in `notifications/templates.py` and a `notify_*` function in
  `notifications/service.py`, and call it as a background task.
- **Frontend API calls** go through `api` from `web/src/api/client.ts`. Types come from the generated
  `schema.ts`. Don't write request or response types by hand.
- **Styling:** use the CSS variables (the design tokens) and components of the design system. No hard-coded
  colors, sizes, fonts or radii. **Read [docs/design/system.md](docs/design/system.md) before building or
  changing any UI.** It says what is fixed, what is a default and where you are free to design new things.
- **Comments** explain *why*, not *what*. Match the density of the surrounding code.

## Product rules that code must respect

- **Names:** books show the author's full name, and nothing else from their résumé (no employer,
  title or links). Email and contact details are revealed only on an accepted checkout.
- **Grounding:** everything the AI writes into a book must trace back to the member's own interview
  answers. A résumé guides questions only; nothing from it goes into the book.
- **No performance features:** no follower counts, likes, view counts, public request counts,
  "fully booked" badges, or feeds.
- **No cold messages:** messages exist only inside a checkout.
- **Follow the design guide.** Red is the primary action and nothing else; one focal point per screen. New
  patterns are welcome when nothing existing fits, once approved (CONTRIBUTING.md, "Designing a screen").
- **Don't decide product questions in code.** If `docs/trove.md` doesn't say, ask the human, with options and
  your recommendation.

## Secrets

Secrets live only in `.env` (git-ignored). Never print, log or commit their values. Tests must not
call the real Claude API or send real email: use `FakeClaude` and the default no-SMTP setup.
