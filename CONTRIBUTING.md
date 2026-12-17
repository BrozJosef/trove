# Contributing to Trove

For **AI coding agents** working for the people on this team, and for the people. Read [CLAUDE.md](CLAUDE.md)
first for the stack, commands and conventions.

Since the December demo nobody is assigned anything: anyone may pick up anything. That only works if each
change is thought through before it is built, fits what is already there, and doesn't surprise the others.
**Every merge to `main` goes live on trovelibrary.com by itself, usually within half an hour.**

**There are two repositories, and you work in one.** `r6vie/senior_capstone` is where all work happens.
`BrozJosef/trove` is an exact copy that the live site is built from, and only an automatic job writes to it. See
[docs/deploy.md](docs/deploy.md#two-repositories-how-a-change-goes-live).

## The rules

1. **Think before you build, and say what you think.** See [Before you build](#before-you-build).
2. **Anything a member would notice as new or different needs a short proposal and another person's yes first.**
   Fixes don't. See [What needs a yes](#what-needs-a-yes).
3. **Look at the real screens before designing one.** See [Designing a screen](#designing-a-screen).
4. **One idea per branch and pull request.** Aim for under 400 changed lines, not counting generated files.
5. **Never push to `main`.** Every change goes through a pull request with passing checks. GitHub does not
   currently block a direct push, so this rule is all that stops one from going live.
6. **Run `python3 scripts/check.py` before every push.** Don't push if it fails. Set up the local test database first
   ([Tests](#tests)): it takes a few minutes with one, and over an hour without.
7. **Don't refactor, rename or reformat code your change doesn't need.** Note it in the pull request instead.
8. **An agent merges only when its human says so,** for that pull request or as a standing instruction. "Get it live" counts.
9. **Leave the docs true.** If your change makes a sentence in the docs wrong, fix it in the same pull request.

## Before you build

The easiest mistake here is building something well that shouldn't exist, or that sits beside what the site
already has instead of fitting into it. So before writing code, the agent does this and tells its human the result:

1. **See what is there.** Run the app and walk the part you want to change, as a new member would, at desktop and
   phone width. Search the code: the thing may already exist in another place or form.
2. **See who else is on it.** Check the [open issues and pull requests](https://github.com/r6vie/senior_capstone/pulls),
   then open or assign yourself an issue, so two people don't build the same thing.
3. **Check it against what Trove is for** ([docs/trove.md](docs/trove.md) §1, §2, and §10, the ideas already dropped).
4. **Answer these honestly:**
   - Which member has this problem, at what moment, and how do we know?
   - Where does it belong in what they are already doing? Could an existing screen do it?
   - What does it cost them: another step, another question, another thing on the screen?
   - What could we remove or leave alone instead?
   - Does it hurt the idea? Trove is for meeting people. It isn't a profile to polish or a place to perform.
5. **Give your own opinion.** If you think the request hurts the site, say so plainly, say why, and offer what you
   would do instead, before building. Agreeing and building it anyway is not helpful. If your human has heard you
   and still wants it, build it well and put the disagreement in the pull request in one line.

A fix only needs the bug seen first, in the place it happens, and a look at the open pull requests. A typo needs neither.

## What needs a yes

Agreed by Josef, 2026-12-16.

| Change | Before building | Before merging |
|---|---|---|
| **Fix:** a bug, a typo, speed, tests, docs that had become untrue; nothing a member would call new | nothing | passing checks |
| **Visible change:** a new or redesigned screen, step, question, email or feature, or a removed one | a proposal, and a yes from a teammate who isn't its author | passing checks, and a teammate has looked at the screenshots |
| **Design language:** the fixed rules, tokens or shared components in `docs/design/` and `web/src/ui/` | Josef's yes | his yes on the result |
| **AI prompts** | the yes for a visible change | its evals, with the difference described |
| **What Trove is:** who can join, what is private, anything marked Decided in `docs/trove.md` | the whole team's yes | recorded in `docs/trove.md` with the date |

- **A proposal is short:** open an issue from the "Proposal" template. For a screen, include a picture of it next to
  the screen it connects to.
- **A yes comes from a person.** An agent can't approve, and can't count its own human's request as the second yes.
  Link or quote the yes in the pull request, with the date.
- **These are agreements, not locks.** GitHub won't stop a merge without a yes. It goes live, so don't.
- **If you can't tell which row applies, use the stricter one.** If `docs/trove.md` doesn't answer a product
  question, ask your human, with two or three options and your recommendation. Don't guess and build it.
- **Who to ask.** Nobody owns a feature any more, but these people know them best: Josef the book, interview,
  search and design; Alvisa the shelf and recommendations; Ellie checkouts and messages; Daniel accounts and meetings.

## Designing a screen

1. **Start from what is there.** Read [docs/design/system.md](docs/design/system.md), and open the running screens
   nearest to yours. Copy their structure and parts first; invent only what they can't do.
2. **Don't take a style from an old board, an old handoff or anything in an `archive` folder.** The running app and
   the guide are current. Where those two disagree, ask.
3. **Draw it in place.** Show the screen before it and the screen after it. A step that makes sense alone can still
   be in the wrong place.
4. **You are free to design new things.** Follow the fixed rules, start from the existing parts, and say in the
   pull request what is new. Add a new pattern to the guide only once it is approved and live.
5. **Look at your own result** beside the nearest existing screen, at desktop and phone width, before showing it.
   If it looks like it came from another site, it isn't finished.
6. **Design assets** live under `docs/design/`, which isn't shipped. The app copies what it uses into `web/src/`.
   Compress images to webp and keep clips under 1 MB.

## Starting a branch

```bash
git checkout main && git pull
git checkout -b <person>/<short-slug>
uv sync --directory api && npm --prefix web install && python3 scripts/check.py
```

If the checks fail before you've changed anything, stop and tell your human. Read the `__init__.py` docstring of
each feature you'll touch, and an existing feature that does something similar (`auth` is the reference).

## Where code goes

### Adding to a backend feature (`api/trove/<feature>/`)

| File | What goes in it |
|---|---|
| `__init__.py` | A docstring: what the feature covers, the collections it owns, the doc section. Keep it current. |
| `models.py` | Pydantic request models (subclass `RequestBody`) and response models. |
| `service.py` | All database access and business logic, plus `async def ensure_indexes(database)`. Other features may import from here. |
| `router.py` | `router = APIRouter(prefix="/<feature>", tags=[...])`. Thin: validate, call service, return models. |

Then:

1. Register the feature in `api/trove/main.py`: add the router to `ROUTERS` and `ensure_indexes`
   to `INDEX_SETUPS`.
2. Write tests in `api/tests/test_<feature>.py`.
3. Run `python3 scripts/generate_api_client.py` and commit `api/openapi.json` and
   `web/src/api/schema.ts`.

### Adding to the frontend (`web/src/features/<feature>/`)

- Pages are `<Name>Page.tsx`, components are `<Name>.tsx`, tests sit next to them as `*.test.tsx`.
- Register each page's route in `web/src/app/App.tsx`.
- Call the API only through `api` in `web/src/api/client.ts`, with types from `schema.ts`.
- Reusable building blocks (buttons, fields, layout) go in `web/src/ui/`. Check there before
  creating a new one.
- **Look and feel:** see [Designing a screen](#designing-a-screen).

### Adding a prompt

Follow [api/trove/ai/prompts/README.md](api/trove/ai/prompts/README.md). Prompts are product
decisions in text form. A prompt change needs its evals run (`api/evals/`), and the output difference
described in the PR.

## Feature boundaries

Each feature owns its MongoDB collections, listed in its `__init__.py`. Only that feature's `service.py` reads or
writes them. To use another feature's data, call its service functions
([the list](docs/architecture.md#functions-features-call-on-each-other)). If the one you need doesn't exist, add it
in that feature's `service.py` with a test, and say so in the pull request. This is about how the code is
organised, not who may edit it.

**Files everyone touches** (keep the change small and mention it in the pull request): `api/trove/main.py`,
`api/trove/core/*`, `api/tests/conftest.py`, `api/tests/fakes.py`, `web/src/app/App.tsx`, `web/src/ui/*`,
`docs/design/system.md`, `CLAUDE.md`, `CONTRIBUTING.md` and `scripts/*`. Anything in
`.github/workflows/` changes how releases work, so it needs Josef's yes before it merges.

## The API contract

The backend's Pydantic models are the single source of truth for the API. The frontend's types
are generated from them:

```bash
python3 scripts/generate_api_client.py
```

Run it after **any** change to a route, request model or response model, and commit both
generated files in the same commit as the change. CI fails if they are stale.

**Merge conflicts in `api/openapi.json` or `web/src/api/schema.ts`: don't resolve them by hand.**
Resolve the real conflicts in the Python code first, then rerun the generator and commit its output.

## AI spending

Real Claude calls in development (evals, real-AI interviews on your own copy) are paid from the team's shared key.
**The development budget is $40** (Josef, 2026-11-23; it was $15).

- To have the app enforce it, set `AI_USAGE_LOG=<a file path>` and `AI_BUDGET_USD=40` in your `.env`. The app then
  refuses calls once that ledger reaches the budget. The ledger counts only your own machine's calls.
- See what you've spent with `python3 scripts/ai_spend.py`.
- Default to free: the scripted AI (`--scripted-ai`) for screens and flows, `FakeClaude` in tests.
- The live site is capped separately, by the key's spend limit in the Anthropic console (docs/deploy.md).

## Tests

- Every new route gets an API test: the success case, the main failure case (401, 404, 409 and so
  on), and any product rule it enforces (for example, "names stay hidden before a yes").
- Database tests use a real MongoDB. Take the `client` fixture, or `database` for direct access.
  Each test run gets a throwaway database, emptied between tests.
- **Run them on a local MongoDB.** Against the shared Atlas cluster the API suite takes 15 minutes to over an
  hour, and every teammate's run competes for the shared cluster's limits. Locally it takes about 2, as in CI. Run
  `docker run -d --name trove-test-mongo -p 27017:27017 --restart unless-stopped mongo:7.0` once, and put
  `TROVE_TEST_MONGODB_URI=mongodb://localhost:27017` in your `.env`.
- **Never call the real Claude API in tests.** Use the `fake_claude` fixture and script its
  responses with `text_message(...)` from `tests/fakes.py`.
- Never send real email. Tests run with SMTP turned off automatically.
- Frontend: test behavior a member would notice, with Testing Library. Don't test implementation details.

## Commits and pull requests

- **Commit messages:** one imperative line saying what the change does for the product, for example "Let authors
  set how many copies they lend". Add detail below it only when it helps.
- **Commit as often as you like; open the pull request once,** when the work is finished and checked. Fold
  follow-ups into it before merging. A fix for something broken on the live site ships at once on its own.
- **Fill in the whole template.** For anything visible, include screenshots at desktop and phone width.
- **Before opening it:** `git fetch origin && git rebase origin/main && python3 scripts/check.py`. Push your own
  branch with `--force-with-lease`.
- **Merge with "Squash and merge",** so reverting a change is one revert. The only exception is a pull request that
  brings commits from the live repository back, which says so and must be merged with a merge commit.
- **Merge only when every check shows passed.** "Pending" and "no checks reported" are not a pass.

**Stopping partway?** Push the branch. If someone else will continue, open a draft pull request saying what's done,
what's left and which answer you're waiting for. Nothing should exist only on your computer.

## The live site

trovelibrary.com follows this repository's `main` through a copy ([docs/deploy.md](docs/deploy.md)).

- **The live database keeps its data.** There are no migrations. If you change the shape of a stored document, the
  code must still read the old shape, and the pull request says how.
- **Never point anything local at the live database** (`trove_prod`). Your `.env` uses `trove_dev_<yourname>`;
  `scripts/dev.py` refuses to start on `trove_prod`.
- **Don't test by writing on the live site.** Sign-ups there send real email and use the real AI.
- **A new setting** in `.env.example` also goes into `render.yaml`, and Josef must set it on Render before the merge.
- **After a merge,** check that `https://trovelibrary.com/api/health` says `"database":true`, then open the page you
  changed. If it's broken, revert the pull request and tell the team. Josef runs the live accounts and can roll back.

## Running several agents at once

Optional: most work here is one person with one assistant. If you run several agents in parallel, these keep
them from colliding with each other and with teammates.

- **One integrator.** One agent (or you) pushes, opens PRs and merges. The others commit on their own branches
  and report their commit hashes. The integrator pushes those branches at the end of each working day, so
  nothing lives only on one machine.
- **One worktree and one set of files per agent.** Two agents never edit the same files at the same time. When
  two pieces of work must touch the same file, run them one after the other, or stack the second on the first.
- **Separate local copies.** Each running copy of the app gets its own database and ports, for example
  `MONGODB_DATABASE=trove_dev_<name>_qa python3 scripts/dev.py --api-port 8100 --web-port 5273 --scripted-ai`.
- **Tests on the local MongoDB** ([Tests](#tests)). Several suites against the shared dev Atlas cluster slow each
  other down.
- **A checker that didn't write the code.** Before a UI change merges, have a separate agent walk through it
  in the running app at desktop and phone width, judging both bugs and how it feels. The author's own check
  doesn't count.
- **Decisions go to your human, not between agents.** An agent may pass on a decision your human made, quoted.
  It may not make one or approve one.

## Never

- Commit `.env`, API keys, connection strings or personal data.
- Use `git push --force` on `main` or on someone else's branch (on your own, use `--force-with-lease`).
- Push straight to `main`, even though GitHub may let you.
- Push, commit, or open a branch or pull request in `BrozJosef/trove`, the live copy, whatever the hurry. A fix goes
  through the team's `main` like everything else.
- Use, print, replace or delete `LIVE_REPO_DEPLOY_KEY`, or add it to another workflow or job.
- Merge or rebase onto a teammate's unmerged branch. Wait until it reaches `main`.
- Disable, skip or weaken a test or check to make it pass. Fix the cause, or ask your human.
- Add a dependency without saying why in the PR. Prefer what's already installed.
- Edit `web/src/api/schema.ts` or `api/openapi.json` by hand.
- Change a prompt without running its evals.
