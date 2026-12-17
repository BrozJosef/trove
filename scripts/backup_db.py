#!/usr/bin/env python3
"""Copy the live Trove database to this computer, one gzipped BSON file per collection.

The free Atlas cluster keeps no backups of its own, so a launchd job runs this weekly:

    cd api && uv run python ../scripts/backup_db.py --env-file ../.env.trove --to ~/Backups/trove

The env file holds MONGODB_URI (and optionally MONGODB_DATABASE, default trove_prod). The URI is read,
never printed. Each run writes a dated folder and keeps the newest --keep folders.

To restore one collection, read its file with bson.decode_file_iter and insert_many the documents.
"""

import argparse
import gzip
import os
import shutil
import sys
from datetime import UTC, datetime
from pathlib import Path

import bson
from pymongo import MongoClient


def read_env(path: Path) -> dict[str, str]:
    values = {}
    for line in path.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--env-file", type=Path, required=True)
    parser.add_argument("--to", type=Path, required=True, help="folder that holds the dated backups")
    parser.add_argument("--keep", type=int, default=8, help="how many dated backups to keep")
    args = parser.parse_args()

    env = read_env(args.env_file.expanduser())
    uri = env.get("MONGODB_URI") or os.environ.get("MONGODB_URI")
    if not uri:
        print(f"No MONGODB_URI in {args.env_file}", file=sys.stderr)
        return 1
    name = env.get("MONGODB_DATABASE", "trove_prod")

    root = args.to.expanduser()
    target = root / datetime.now(UTC).strftime("%Y-%m-%d_%H%M%S")
    partial = target.with_name(target.name + ".partial")
    partial.mkdir(parents=True, exist_ok=True)

    client = MongoClient(uri, serverSelectionTimeoutMS=30_000)
    database = client[name]
    total = 0
    for collection in sorted(database.list_collection_names()):
        count = 0
        with gzip.open(partial / f"{collection}.bson.gz", "wb") as out:
            for document in database[collection].find():
                out.write(bson.encode(document))
                count += 1
        total += count
        print(f"{collection}: {count}")
    client.close()

    # Rename only once every collection is written, so a dated folder is always a whole backup.
    partial.rename(target)
    print(f"{total} documents in {target}")

    backups = sorted(p for p in root.iterdir() if p.is_dir() and not p.name.endswith(".partial"))
    for old in backups[: -args.keep]:
        shutil.rmtree(old)
    return 0


if __name__ == "__main__":
    sys.exit(main())
