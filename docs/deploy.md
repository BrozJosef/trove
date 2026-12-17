# Running Trove live

The manual for https://trovelibrary.com: how a change reaches it, what it runs on, and what to do when it breaks.
Nothing secret is in this file, and nothing secret may be added: this repository is public.

## Two repositories: how a change goes live

| | `r6vie/senior_capstone` | `BrozJosef/trove` |
|---|---|---|
| **What it is** | Where everyone works: branches, issues, pull requests, reviews | An exact copy of the team's `main`, which Render puts live on trovelibrary.com |
| **Who writes to it** | Everyone, through pull requests | Only the copy job. No person and no agent |

```
pull request merged into main (r6vie/senior_capstone)
   -> the checks "api" and "web" pass on main      about 5 to 15 minutes
   -> "copy-to-live" in ci.yml copies it           seconds
   -> Render builds and switches over              1 to 10 minutes
```

A merge into the team's `main` is a release (Josef, 2026-12-16). If the checks fail on `main`, nothing is copied. If
the build fails, the old version keeps running. Nobody presses a button.

**For everyone, and every agent:**

- **Work only in `r6vie/senior_capstone`.** Your clone's `origin` must be it (`git remote -v`). Don't clone the live
  repository to work in, and don't open branches, issues or pull requests there.
- **Never push, merge or commit to `BrozJosef/trove`,** not even a small or urgent fix, and not if GitHub lets you. If
  the two drift apart, copying stops for everyone until the extra commits are in the team's `main` too.
- **Never touch the copy's key.** `LIVE_REPO_DEPLOY_KEY` is a secret in the team's repository that can write to the
  live one. Only the `copy-to-live` job uses it. Don't use it in another job, print it, replace it or delete it.
- **Don't change how releases work without Josef's yes:** the two workflow files, the checks `copy-to-live` waits for,
  `render.yaml`, and the `LIVE_PAUSED` setting.
- **Don't force anything when a copy fails.** Read the job's message and tell your human, who tells Josef.

**For Josef** (these need his account):

- **Copy at once, if the job didn't:** re-run it in the team's **Actions**, or `gh workflow run sync-live.yml -R
  BrozJosef/trove`. That workflow is the backup: it looks every few minutes when GitHub's timer runs, which it often
  doesn't, and it can't copy changes to `.github/workflows/`.
- **Pause releases:** `gh variable set LIVE_PAUSED --body true -R r6vie/senior_capstone` and `gh workflow disable
  sync-live.yml -R BrozJosef/trove`. To resume, set it to `false`, `enable` the workflow, and run it once.
- **If the key may have been seen:** delete it in `BrozJosef/trove` → **Settings → Deploy keys**. Copying then stops
  until a new one is made there, with write access, and stored as `LIVE_REPO_DEPLOY_KEY`.
- **Check it arrived:** `https://trovelibrary.com/api/health` must answer `{"ok":true,"database":true}`, then open the
  page that changed.
- **Undo a change:** revert its pull request and merge the revert. If the site is badly broken, Josef can go back at
  once in Render → **Events** → the last good deploy → **Rollback**. That doesn't change the database.

The older address, trove-q9uy.onrender.com, is Daniel's first deployment. It has its own database, runs December 2
code and doesn't follow `main`. Don't judge the site by it or send anyone there.

## What it runs on

One free Render service, built from the `Dockerfile`, serves the website and the API under `/api`
(`api/trove/serve.py`). It uses MongoDB Atlas (database `trove_prod`), the Anthropic API, and Brevo's web API for email.

| Service | What it does | Limits of the free plan |
|---|---|---|
| **Render** | Hosts the site | 750 hours a month, enough for one service; sleeps when idle; its disk is wiped on every restart |
| **MongoDB Atlas** | The live database | 512 MB |
| **Brevo** | Sends email from librarian@trovelibrary.com | 300 emails a day |
| **Anthropic** | The Librarian and the interview | Costs money per use. The console's monthly limit is the real cap |
| **Cloudflare** | The domain's DNS, and a Worker, `trove-keepawake`, that opens `/api/health` every 5 minutes so the site doesn't sleep | |

All of them are Josef's accounts, and Render's free plan has no room for a second person. So **only Josef can read the
logs, change a setting or key, or roll back.** Everyone else fixes things by merging a change. Josef's Mac backs the
database up every Sunday (`scripts/backup_db.py`).

## Settings

The app reads them from Render → **Environment** (`api/trove/core/config.py`; `.env.example` lists the local ones).
A new setting goes into `.env.example` and `render.yaml`, and Josef sets it on Render **before** the merge.

| Setting | What it is |
|---|---|
| `ENVIRONMENT`, `MONGODB_DATABASE`, `TRUSTED_PROXY_HOPS` | `production`, `trove_prod` and `1`: fixed in `render.yaml` |
| `MONGODB_URI`, `ANTHROPIC_API_KEY`, `BREVO_API_KEY` | Secret. Only in Render. The Brevo one is an API key, not an SMTP key |
| `EMAIL_FROM` | The sender, on the domain verified in Brevo |
| `EMAIL_LINK_SECRET` | Signs unsubscribe links. Changing it breaks every link already sent |
| `FRONTEND_URL`, `API_URL` | `https://trovelibrary.com`, and the same with `/api`. Used in emails |
| `AI_BUDGET_USD` | A backstop only: its ledger is wiped on each restart |
| `AI_ALERT_EMAIL` | Who is emailed when the AI stops for a reason a person must fix. Empty means it is only logged |

## When something breaks

Open `https://trovelibrary.com/api/health` first.

| What you see | What it means |
|---|---|
| It doesn't load | Asleep (wait a minute), stopped, or Render is down. Josef: Render → **Events** |
| A "waking up" page from Render | The keep-awake Worker isn't running. Josef: Cloudflare → Workers → `trove-keepawake` → its schedule and log |
| `"database":false` | The password in `MONGODB_URI` is wrong, or Atlas → **Network Access** lacks `0.0.0.0/0`. `scripts/check_atlas.py` tests a connection string without printing it |
| `"database":true` | The app is fine; the problem is elsewhere |

**The Librarian is away.** `GET /api/status` says `away`. In Render's **Logs**, search `The Librarian is away` for the
reason: `auth` (the key expired or was revoked; it expired once, on 2026-12-16), `billing` (no credit), `budget`
(`AI_BUDGET_USD` was reached) or `outage` (Anthropic's side). The app tries again by itself, after a minute for an
outage and ten for the rest.

**Emails don't arrive.** In the Logs, search `Email to user` for the reason. A 401 is a wrong key, a 400 about the
sender means `EMAIL_FROM` isn't verified. No failure there means it was sent: look in Brevo → **Transactional → Logs**,
then in spam and the school's quarantine.

**Everyone gets "Too many attempts".** The app is seeing one address for everybody, so `TRUSTED_PROXY_HOPS` is wrong.
A shared network, such as a classroom, also counts as one address.

**A merged change isn't live.** Check, in order: the checks and the "copy-to-live" job on the team's
`main` (**Actions**), then Render → **Events**.

## Looking after it

- **Live data is about real people.** Look at `trove_prod` only to debug, and don't copy it anywhere. Never point
  a local run at it.
- **There are no migrations.** The code must read every shape a stored document has had.
- **If a secret may have been seen,** replace it at once: make the new one, put it in Render, then delete the old one.
  Never paste a secret into chat, an issue or a pull request.
- **Setting it up again from nothing:** the steps in
  [the first site's manual](archive/deploy-first-render-site.md#setting-it-all-up-from-nothing) still work, with
  Josef's accounts and `BrozJosef/trove`.
