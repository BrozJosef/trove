#!/usr/bin/env python3
"""The December release's data steps on trove_prod, in one command (docs/archive/release-2026-12.md, steps 3-7).

    python3 scripts/release_data.py             # back up, then every dry run, then one summary; writes nothing
    python3 scripts/release_data.py --write     # back up again, then every write, in order, stopping at a failure
    python3 scripts/release_data.py --restore DIR   # put trove_prod back exactly as a backup left it

The production connection string comes from .env.prod (MONGODB_URI=..., git-ignored), so .env keeps pointing
at the dev cluster. To rehearse on a local copy instead, set MONGODB_URI yourself; the variable wins over the file.
REHEARSAL=trove_dev_<name> runs the same steps on that database instead, without --live, on the free scripted AI.
Backups go to ~/trove-backups/, one folder per run, one JSON-lines file per collection.
"""

import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
BACKUPS = Path.home() / "trove-backups"
VEALE = ROOT / "docs/notes/veale-alumni/books"

# In order. The migrations come first so tagging reads the new chapter text and fact phrases; the Veale books
# go in before the catalogue is tagged and expanded, so they are part of it. Each step is safe to run again.
STEPS = [
    ("Chapter text", "migrate_chapter_text.py", [], ["--dry-run"]),
    ("Watercolour designs", "migrate_designs.py", [], ["--dry-run"]),
    ("Fact phrases", "migrate_facts.py", [], ["--dry-run"]),
    ("Veale books", "seed_unclaimed.py", [str(VEALE), "--write", "--tag"], [str(VEALE)]),
    # Its dry run tags every book for real (a paid call each) only to throw the tags away: the summary's
    # "untagged" count says what the write will do instead.
    ("Catalogue tags", "tag_books.py", ["--write"], None),
    ("Search concepts", "expand_concepts.py", ["--write"], []),
    # Its dry run also previews each shortened summary with a paid call; the "no topics" count stands in.
    ("Ask me about topics", "backfill_book_lines.py", ["--write"], None),
]


REHEARSAL = os.environ.get("REHEARSAL", "")
DATABASE = REHEARSAL or "trove_prod"
if REHEARSAL and not REHEARSAL.startswith("trove_dev"):
    sys.exit("REHEARSAL names a trove_dev_* database.")


def environment() -> dict[str, str]:
    env = dict(os.environ, MONGODB_DATABASE=DATABASE, PYTHONUNBUFFERED="1")
    if REHEARSAL:
        env["AI_MODE"] = "scripted"
    if "MONGODB_URI" not in os.environ:
        prod = ROOT / ".env.prod"
        if not prod.exists():
            sys.exit(
                "No .env.prod. Save the production MONGODB_URI there first (docs/archive/release-2026-12.md)."
            )
        for line in prod.read_text().splitlines():
            key, _, value = line.partition("=")
            if key.strip() == "MONGODB_URI" and value.strip():
                env["MONGODB_URI"] = value.strip().strip("'\"")
        if "MONGODB_URI" not in env:
            sys.exit(".env.prod has no MONGODB_URI.")
    return env


def host(uri: str) -> str:
    """The cluster's address without the user or password, so it can be printed."""
    return uri.split("://")[-1].split("@")[-1].split("/")[0].split("?")[0]


def python(code: str, env: dict[str, str], *args: str) -> subprocess.CompletedProcess:
    """Run a few lines inside the API's environment, where pymongo and the settings live."""
    return subprocess.run(
        ["uv", "run", "--no-sync", "python", "-c", code, *args],
        cwd=ROOT / "api",
        env=env,
        text=True,
        capture_output=True,
    )


BACKUP = """
import asyncio, sys
from pathlib import Path
from bson import json_util
from trove.core.config import get_settings
from trove.core.database import connect

async def main(folder):
    settings = get_settings()
    client = connect(settings.mongodb_uri)
    database = client[settings.mongodb_database]
    folder.mkdir(parents=True)
    counts = {}
    for name in sorted(await database.list_collection_names()):
        documents = [json_util.dumps(d) async for d in database[name].find()]
        (folder / f"{name}.jsonl").write_text("\\n".join(documents))
        counts[name] = len(documents)
    await client.close()
    print(" ".join(f"{name}={count}" for name, count in counts.items()))

asyncio.run(main(Path(sys.argv[1])))
"""

RESTORE = """
import asyncio, sys
from pathlib import Path
from bson import json_util
from trove.core.config import get_settings
from trove.core.database import connect

async def main(folder):
    settings = get_settings()
    client = connect(settings.mongodb_uri)
    database = client[settings.mongodb_database]
    saved = {path.stem: path for path in folder.glob("*.jsonl")}
    # Collections the release created (none should exist, but a half-run seed could add one) go too.
    for name in await database.list_collection_names():
        if name not in saved:
            await database.drop_collection(name)
    for name, path in sorted(saved.items()):
        documents = [json_util.loads(line) for line in path.read_text().splitlines() if line]
        await database[name].delete_many({})
        if documents:
            await database[name].insert_many(documents)
        print(f"{name}={len(documents)}")
    await client.close()

asyncio.run(main(Path(sys.argv[1])))
"""

# The shape of the shelf, before and after: what the release should change, counted the same way both times.
SUMMARY = """
import asyncio, sys
from trove.books.migrations import STRATA_TO_WATERCOLOR
from trove.core.config import get_settings
from trove.core.database import connect

async def main(drop):
    settings = get_settings()
    client = connect(settings.mongodb_uri)
    database = client[settings.mongodb_database]
    books = database.books
    ids = set(await books.distinct("_id"))
    counts = {
        "books": len(ids),
        "veale books": await books.count_documents({"unclaimed_key": {"$exists": True}}),
        "old chapters": await books.count_documents({"chapters.summary": {"$exists": True}}),
        "strata covers": await books.count_documents({"design": {"$in": list(STRATA_TO_WATERCOLOR)}}),
        "untagged": len(ids - set(await database.catalogue.distinct("book_id"))),
        "no concepts": len(ids - set(await database.search_concepts.distinct("_id"))),
        "no topics": await books.count_documents({"ask_me_about": {"$in": [None, []]}}),
        "users": await database.users.count_documents({}),
        "invites": await database.invites.count_documents({}),
    }
    print(" | ".join(f"{name} {count}" for name, count in counts.items()))
    if drop and "invites" in await database.list_collection_names():
        await database.drop_collection("invites")
        print(f"Dropped invites ({counts['invites']} documents).")
    await client.close()

asyncio.run(main("--drop-invites" in sys.argv))
"""


def run(code: str, env: dict[str, str], *args: str) -> str:
    result = python(code, env, *args)
    if result.returncode:
        sys.exit(result.stderr.strip() or result.stdout.strip())
    return result.stdout.strip()


def backup(env: dict[str, str]) -> Path:
    folder = BACKUPS / f"{DATABASE}-{datetime.now(UTC):%Y%m%d-%H%M%S}"
    print(f"Backup: {folder}\n  {run(BACKUP, env, str(folder))}", flush=True)
    return folder


def main() -> int:
    write = "--write" in sys.argv
    env = environment()
    print(
        f"Cluster {host(env['MONGODB_URI'])}, database {DATABASE}, {'WRITING' if write else 'dry run'}.\n",
        flush=True,
    )

    if "--restore" in sys.argv:
        folder = Path(sys.argv[sys.argv.index("--restore") + 1]).expanduser()
        if not folder.is_dir():
            sys.exit(f"No backup at {folder}.")
        print(f"Restoring from {folder}:\n  " + run(RESTORE, env, str(folder)).replace("\n", " "))
        return 0

    before = run(SUMMARY, env)
    print(f"Before: {before}", flush=True)
    # A cluster with no books is the wrong one (the dev cluster has an empty trove_prod): stop before writing.
    if before.startswith("books 0 "):
        sys.exit(f"{DATABASE} has no books on this cluster. Is .env.prod the production connection string?")
    backup(env)

    for name, script, write_args, dry_args in STEPS:
        if not write and dry_args is None:
            print(f"\n== {name}: no dry run (see the summary's count)")
            continue
        args = [*(write_args if write else dry_args), *([] if REHEARSAL else ["--live"])]
        print(
            f"\n== {name}: {script} {' '.join(a if a != str(VEALE) else 'docs/notes/veale-alumni/books' for a in args)}"
        )
        for attempt in (1, 2):
            # One retry: an overloaded or dropped AI call stops a whole step, and every step is safe to rerun.
            result = subprocess.run(
                [sys.executable, str(SCRIPTS / script), *args], env=env, text=True, capture_output=True
            )
            if not result.returncode or attempt == 2:
                break
            print(f"(failed, exit {result.returncode}; trying once more)", flush=True)
        output = (result.stdout + result.stderr).strip()
        lines = output.splitlines()
        shown = lines if len(lines) <= 25 else [*lines[:10], f"... {len(lines) - 20} lines ...", *lines[-10:]]
        print("\n".join(shown), flush=True)
        if result.returncode:
            print(
                f"\nStopped: {name} failed (exit {result.returncode}). Earlier steps are saved; each is safe to "
                f"run again. To undo everything: python3 scripts/release_data.py --restore <the backup above>"
            )
            return 1

    after = run(SUMMARY, env, *(["--drop-invites"] if write else []))
    print(f"\nAfter:  {after}")
    if not write:
        print("\nDry run: nothing written. Read the counts above, then run again with --write.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
