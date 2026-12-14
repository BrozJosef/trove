"""Search evals: fixed searches against the sample books, each with the chapters that answer it (cases.py).

    uv run python -m evals.search                # literal search (today's) vs instant search; free
    uv run python -m evals.search --ask          # also the Librarian, one or two Haiku calls a case (ESTIMATE)
    uv run python -m evals.search --ask --only "start a company" premed
    uv run python -m evals.search --alumni --concepts --ask   # the alumni shelf, with search concepts (concepts.py)

Search runs in two stages (ask.py): the word match deals the hand of nine with no AI, and the Librarian reads the
word match's best books and names the one that fits best. So the word match is scored alone too, as the results a
member sees when the Librarian is away. `--concepts` adds each chapter's search concepts to the word match, written
once by Haiku and kept in evals/out/search/concepts.json (about a tenth of a cent a book; only new or changed
chapters are written again). The catalogue's tags aren't in the eval: they need a Sonnet call a book.

Scores for word search, per kind of search and overall:
- found@1 and found@3: an expected chapter (or, for a name, the book) is first, or in the first three.
- clean: a "none" case returns nothing.
For the Librarian (every case, streamed as a route would; a name costs no call): whether it asks on vague needs, answers
clear ones and says nothing fits on "none"; whether its picks hold an expected chapter, before and after one
reply to its question; pick precision; on "near" cases, a near pick of the expected book under a heading that
says it's near; on names, only that author's book; on `plenty`, no near padding; quotes shown that aren't in
their chapter (must be 0); time to the
decision and to the first verified pick; and cost, from the usage ledger. Output: evals/out/search/<time>.md.
"""

import asyncio
import json
import statistics
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

from evals.run import OUT_DIR
from trove.ai.client import get_claude
from trove.ai.usage import read_ledger
from trove.books.samples import sample_documents
from trove.books.service import chapter_text
from trove.core.config import get_settings
from trove.discovery import ask, concepts, instant, service

from . import alumni
from .cases import CASES

ESTIMATE = "about $0.015 a run: one Haiku call a case, two when it asks, the shelf read from the cache"


def catalog() -> list[dict]:
    return sample_documents(datetime.now(UTC))


def _found(case: dict, picks: list[tuple[str, str | None]], within: int, *, book_only: bool = False) -> bool:
    """Whether an expected (book, chapter) is in the first `within` picks. A None chapter expects the book;
    `book_only` counts the right book with another of its chapters too."""
    for book, chapter in picks[:within]:
        for want_book, want_chapter in case["expect"]:
            if book == want_book and (book_only or want_chapter is None or chapter == want_chapter):
                return True
    return False


def _literal(books: list[dict], query: str) -> list[tuple[str, str | None]]:
    """Today's search: every word must appear. It returns books, so the chapter is the one its excerpt is from."""
    terms = service._query_terms(query)
    matches = [(m[0], b, m[1]) for b in books if (m := service._search_match(b, terms)) is not None]
    matches.sort(key=lambda item: (-item[0], item[1]["title"].casefold()))
    picks = []
    for _, book, excerpt in matches:
        chapter = next(
            (c["title"] for c in book["chapters"] if excerpt.strip("…")[:60] in " ".join(c["text"].split())),
            None,
        )
        picks.append((book["title"], chapter))
    return picks


HAND = 9


async def search_concepts(books: list[dict]) -> dict[str, list[tuple[str, int]]]:
    """{chapter_id: concepts} for the word index, written by Haiku for chapters not yet in the cache file."""
    # One cache a prompt version: a new prompt writes every book's concepts again.
    version = "" if concepts.PROMPT_VERSION == 1 else f"_v{concepts.PROMPT_VERSION}"
    path = OUT_DIR / "search" / f"concepts{version}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    cached = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    todo = [b for b in books if any(concepts.chapter_hash(c) not in cached for c in b.get("chapters", []))]
    if todo:
        print(f"Writing search concepts for {len(todo)} books.", flush=True)
        claude = concepts.on_concepts_model(get_claude())
        limit = asyncio.Semaphore(6)

        async def one(book):
            async with limit:
                found = await concepts.expand_book(claude, book)
            for chapter in book.get("chapters", []):
                if found is not None:
                    cached[concepts.chapter_hash(chapter)] = [list(c) for c in found.get(chapter["id"], [])]

        await asyncio.gather(*(one(b) for b in todo))
        path.write_text(json.dumps(cached, ensure_ascii=False, indent=0), encoding="utf-8")
    # Cached before cites were kept: a bare concept, sentence 0.
    return {
        c["id"]: [
            (x, 0) if isinstance(x, str) else (x[0], x[1]) for x in cached.get(concepts.chapter_hash(c), [])
        ]
        for b in books
        for c in b.get("chapters", [])
    }


def _hand(index: instant.Index, query: str) -> list[tuple[str, str | None]]:
    """The hand the member sees: a name's books, or the word match's best nine."""
    named = index.names(query)
    if named is not None:
        return [(book["title"], None) for book, _ in named][:HAND]
    return [(r["book"]["title"], r["chapter"]["title"]) for r in index.search(query, HAND)]


def precision(results: dict[str, list[tuple[str, str | None]]], cases: list[dict], within: int) -> str:
    """Of the first `within` books dealt for answerable cases, how many are an expected or fair book."""
    good = total = 0
    for case in cases:
        if case["kind"] in ("none", "near", "name"):
            continue
        fair = {b for b, _ in [*case["expect"], *case.get("also", [])]}
        dealt = list(dict.fromkeys(b for b, _ in results[case["query"]]))[:within]
        good += sum(b in fair for b in dealt)
        total += len(dealt)
    return f"{good}/{total}"


def _instant(index: instant.Index, case: dict) -> list[tuple[str, str | None]]:
    """The word match as the hand deals it: a name finds only the books by that name."""
    named = index.names(case["query"])
    if named is not None:
        return [(book["title"], None) for book, _ in named]
    return [(r["book"]["title"], r["chapter"]["title"]) for r in index.search(case["query"])]


def score(
    results: dict[str, list[tuple[str, str | None]]], all_cases: list[dict] = CASES
) -> dict[str, dict[str, str]]:
    """found@1, found@3, book@3 (the right book, any chapter) and clean, by kind of search and overall."""
    table: dict[str, dict[str, str]] = {}
    kinds = ["need", "vague", "keyword", "name", "variant", "language", "odd", "none", "all"]
    for kind in kinds:
        # Near topics share no word with their book by definition: only the Librarian is scored on them.
        cases = [c for c in all_cases if (kind == "all" and c["kind"] != "near") or c["kind"] == kind]
        answered = [c for c in cases if c["kind"] != "none"]
        empty = [c for c in cases if c["kind"] == "none"]
        row = {}
        if answered:
            for within in (1, 3):
                hits = sum(_found(c, results[c["query"]], within) for c in answered)
                row[f"found@{within}"] = f"{hits}/{len(answered)}"
            books = sum(_found(c, results[c["query"]], 3, book_only=True) for c in answered)
            row["book@3"] = f"{books}/{len(answered)}"
        if empty:
            row["clean"] = f"{sum(not results[c['query']] for c in empty)}/{len(empty)}"
        if row:
            table[kind] = row
    return table


def _table(name: str, table: dict[str, dict[str, str]]) -> list[str]:
    columns = ["found@1", "found@3", "book@3", "clean"]
    lines = [f"## {name}", "", f"| kind | {' | '.join(columns)} |", "|---" * (len(columns) + 1) + "|"]
    for kind, row in table.items():
        lines.append(f"| {kind} | " + " | ".join(row.get(c, "") for c in columns) + " |")
    return [*lines, ""]


def _quoted(book: dict, chapter_id: str, sentence: str) -> bool:
    chapter = next(c for c in book["chapters"] if c["id"] == chapter_id)
    return service._normalize(sentence) in service._normalize(chapter_text(chapter))


def _spent(since: str) -> float:
    """What the ledger recorded for the Librarian since `since` (an ISO time)."""
    log = get_settings().ai_usage_log
    if not log:
        return 0.0
    entries = read_ledger(Path(log))
    return sum(e["cost_usd"] for e in entries if e["time"] >= since and e["prompt"] == "discovery/ask")


async def _search(claude, books, need, index=None, **reply) -> dict:
    """One streamed search: its events, and when each kind first arrived."""
    started, seen = time.monotonic(), {}
    events = []
    async for event in ask.librarian(claude, books, need, index=index, **reply):
        seen.setdefault(event["type"], time.monotonic() - started)
        events.append(event)
    return {"events": events, "seconds": seen}


def _picks(result: dict, by_id: dict) -> list[tuple[str, str]]:
    return [
        (by_id[e["book_id"]]["title"], e["chapter_title"]) for e in result["events"] if e["type"] == "pick"
    ]


def _expected_decision(case: dict) -> str | None:
    """What the search should end in: "nothing", "answer", or "refine" (books first, then one question)."""
    if case["kind"] == "none":
        return "nothing"
    if case["kind"] in ("near", "name"):
        return "answer"
    if case.get("ask") == "may":
        return None
    return "refine" if case["kind"] == "vague" else "answer"


def _median(values: list[float]) -> str:
    return f"{statistics.median(values):.2f}s" if values else "-"


def _p90(values: list[float]) -> str:
    return f"{statistics.quantiles(values, n=10)[-1]:.2f}s" if len(values) > 1 else _median(values)


async def run_ask(
    books: list[dict], only: list[str], all_cases: list[dict] = CASES, index: instant.Index | None = None
) -> tuple[list[str], list[str], list[str]]:
    """The Librarian on every case: one search, and on a refine question, a second with its first choice. A name is
    answered in code, with no call."""
    claude = ask.on_ask_model(get_claude())
    since = datetime.now(UTC).isoformat()
    by_id = {b["_id"]: b for b in books}
    lines = ["## The Librarian, case by case", ""]
    tally = {"decision": [0, 0], "found": [0, 0], "after_reply": [0, 0], "precise": [0, 0], "nothing": [0, 0]}
    tally |= {"near": [0, 0], "names": [0, 0], "unpadded": [0, 0], "first": [0, 0]}
    # Refining is for vague needs only: how often it comes on the rest, and on vague ones, the books before it.
    tally |= {"refined": [0, 0], "unrefined": [0, 0], "vague_first": [0, 0]}
    missed_musts: list[str] = []
    first_pick, decided, asked_at, totals, unverified, rejected, calls = [], [], [], [], 0, 0, 0
    failed = emptied = 0
    # The first call writes the shelf to the cache; it's timed apart from the rest.
    warm = await _search(claude, books, "a warm-up need about starting something", index)
    calls += 1
    for case in all_cases:
        if only and not any(o.casefold() in case["query"].casefold() for o in only):
            continue
        result = await _search(claude, books, case["query"], index)
        calls += case["kind"] != "name" and any(e["type"] == "decision" for e in result["events"])
        events = result["events"]
        decision = events[-1]["decision"]
        rejected += events[-1]["rejected"]
        failed += events[-1]["failed"]
        first = next(e["decision"] for e in events if e["type"] in ("decision", "done"))
        emptied += first != "nothing" and decision == "nothing"
        # A first "nothing" looks next door with a second call.
        calls += first == "nothing"
        decided.append(result["seconds"].get("decision", result["seconds"]["done"]))
        totals.append(result["seconds"]["done"])
        if "pick" in result["seconds"]:
            first_pick.append(result["seconds"]["pick"])
        question = next((e for e in events if e["type"] == "refine"), None)
        ended = "refine" if question else decision
        expected = _expected_decision(case)
        if expected:
            tally["decision"][1] += 1
            tally["decision"][0] += ended == expected
        if case["kind"] not in ("vague", "none", "name"):
            tally["unrefined"][1] += 1
            tally["unrefined"][0] += not question
        if case["kind"] == "vague":
            tally["refined"][1] += 1
            tally["refined"][0] += bool(question)
        lines.append(f"**{case['query']}** ({case['kind']}): {ended}, {result['seconds']['done']:.1f}s")
        picks = _picks(result, by_id)
        if case["kind"] == "vague":
            # Books first: before any reply, the picks already hold an expected chapter.
            tally["vague_first"][1] += 1
            tally["vague_first"][0] += _found(case, picks, 3)
        promised: set[str] = set()
        if question:
            asked_at.append(result["seconds"]["refine"])
            labels = " / ".join(f"{o['label']} ({o['token']})" for o in question["options"])
            lines.append(
                f"- refines ({question['kind']}, “{question['need_token']}”): {question['question']} [{labels}]"
            )
            choice = question["options"][0]["label"]
            # The choice promised these books, so after it they are a fair answer too.
            promised = {by_id[i]["title"] for i in question["options"][0]["book_ids"]}
            follow = await _search(
                claude, books, case["query"], index, question=question["question"], reply=choice
            )
            calls += 1
            rejected += follow["events"][-1]["rejected"]
            if "pick" in follow["seconds"]:
                first_pick.append(follow["seconds"]["pick"])
            events = events + follow["events"]
            picks = _picks(follow, by_id)
            lines.append(f"- after “{choice}”: {follow['events'][-1]['decision']}")
        for event in events:
            if event["type"] == "pick":
                unverified += not _quoted(by_id[event["book_id"]], event["chapter_id"], event["sentence"])
                title = by_id[event["book_id"]]["title"]
                lines.append(
                    f"  - {title} / {event['chapter_title']}: “{event['sentence']}” — {event['why']}"
                )
        shown = [e for e in events if e["type"] == "pick"]
        heading = next((e["heading"] for e in events if e["type"] == "heading"), "")
        if heading:
            lines.append(f"- heading: {heading}")
        if shown:
            lines.append(f"- matches: {', '.join(e['match'] for e in shown)}")
        if case["kind"] == "near":
            tally["near"][1] += 1
            tally["near"][0] += bool(
                shown
                and all(e["match"] == "near" for e in shown)
                and _found(case, picks, 3)
                and ask._ADMITS.search(heading)
            )
        if case["kind"] == "name":
            tally["names"][1] += 1
            tally["names"][0] += bool(picks) and {p[0] for p in picks} <= {b for b, _ in case["expect"]}
        if case.get("plenty"):
            tally["unpadded"][1] += 1
            tally["unpadded"][0] += bool(shown) and all(e["match"] == "exact" for e in shown)
        if case.get("first"):
            tally["first"][1] += 1
            tally["first"][0] += _found(case, picks, 1, book_only=True)
        # A must-pass case is found when the expected book is in what the member sees: the pick or the hand.
        # Marked `first`, the pick itself must be an expected book.
        seen = picks + (_hand(index, case["query"]) if index is not None else [])
        if case.get("must") and not (
            _found(case, seen, len(seen), book_only=True)
            and (
                not case.get("first")
                or _found(case, picks, 1, book_only=case["kind"] != "vague")
                # After its question, a vague need's pick may be one the member's chosen answer promised.
                or (case["kind"] == "vague" and bool(picks) and picks[0][0] in promised)
                # With no pick after it, the client puts the chosen answer's books forward: one must be expected.
                or (
                    case["kind"] == "vague"
                    and not picks
                    and _found(case, [(t, None) for t in promised], 3, book_only=True)
                )
            )
        ):
            missed_musts.append(case["query"])
        if case["kind"] == "none":
            tally["nothing"][1] += 1
            tally["nothing"][0] += not picks
        elif case["kind"] == "vague" and question:
            tally["after_reply"][1] += 1
            tally["after_reply"][0] += _found(case, picks, 3) or any(p[0] in promised for p in picks)
        elif case["kind"] != "vague" or case.get("ask") == "may":
            tally["found"][1] += 1
            tally["found"][0] += _found(case, picks, 3)
        if case["kind"] != "none":
            fair = {*case["expect"], *case.get("also", [])}
            # A fair (book, None) means any chapter of that book.
            fair |= {(title, None) for title in promised}
            tally["precise"][0] += sum(p in fair or (p[0], None) in fair for p in picks)
            tally["precise"][1] += len(picks)
        lines.append("")
    spent = _spent(since)
    summary = [
        "## The Librarian",
        "",
        "| measure | score |",
        "|---|---|",
        f"| refines vague needs, answers clear ones, nothing on none | {'/'.join(map(str, tally['decision']))} |",
        f"| clear needs: no refine question | {'/'.join(map(str, tally['unrefined']))} |",
        f"| vague needs: a refine question | {'/'.join(map(str, tally['refined']))} |",
        f"| vague needs, books first: an expected chapter before any reply | {'/'.join(map(str, tally['vague_first']))} |",
        f"| clear needs: an expected chapter in the picks | {'/'.join(map(str, tally['found']))} |",
        f"| vague needs, after one reply: an expected chapter | {'/'.join(map(str, tally['after_reply']))} |",
        f"| pick precision: picks that are an expected or fair chapter | {'/'.join(map(str, tally['precise']))} |",
        f"| no answer: nothing shown | {'/'.join(map(str, tally['nothing']))} |",
        f"| near topics: the book next door, shown as near, heading says so | {'/'.join(map(str, tally['near']))} |",
        f"| names: only that author's book | {'/'.join(map(str, tally['names']))} |",
        f"| plenty of matches: no near padding | {'/'.join(map(str, tally['unpadded']))} |",
        f"| best book first, where it must be | {'/'.join(map(str, tally['first']))} |",
        f"| **must-pass cases missed** | {', '.join(missed_musts) or 'none'} |",
        f"| unverified quotes shown | {unverified} |",
        "",
        f"Time to the decision: median {_median(decided)}, p90 {_p90(decided)}. To the refine question: median "
        f"{_median(asked_at)}.",
        f"Time to the first verified pick: median {_median(first_pick)}, p90 {_p90(first_pick)}, slowest "
        f"{max(first_pick, default=0):.2f}s. Whole answer: median {_median(totals)}, p90 {_p90(totals)}.",
        f"Cold first call (writes the shelf to the cache): {warm['seconds']['done']:.2f}s.",
        f"Calls: {calls}, ${spent:.4f} by the ledger (${spent / max(calls, 1):.5f} a call). Picks and choices "
        f"dropped by the checks: {rejected}. Failed calls: {failed}. Decisions the checks turned into nothing: "
        f"{emptied}.",
        "",
    ]
    return summary, lines, missed_musts


async def main(args: list[str]) -> int:
    use_ask = "--ask" in args
    only = []
    if "--only" in args:
        only = args[args.index("--only") + 1 :]
    if "--large" in args:
        from . import filler

        books, cases, shelf = await filler.books(), alumni.CASES, "sample, alumni and filler"
    elif "--alumni" in args:
        books, cases, shelf = alumni.books(), alumni.CASES, "sample and alumni"
    else:
        books, cases, shelf = catalog(), CASES, "sample"
    report = [f"# Search eval, {len(cases)} cases, {len(books)} {shelf} books", ""]
    literal = {c["query"]: _literal(books, c["query"]) for c in cases}
    plain = instant.Index(books)
    found_plain = {c["query"]: _instant(plain, c) for c in cases}
    with_concepts = await search_concepts(books) if "--concepts" in args else {}
    started = time.monotonic()
    index = instant.Index(books, concepts=with_concepts)
    built = time.monotonic() - started
    started = time.monotonic()
    found = {c["query"]: _instant(index, c) for c in cases}
    per_search = (time.monotonic() - started) / len(cases)
    report += _table("Literal search (before smart search)", score(literal, cases))
    report += _table("Word match, the chapters' own words", score(found_plain, cases))
    if with_concepts:
        report += _table("Word match with search concepts", score(found, cases))
    hands = {c["query"]: _hand(index, c["query"]) for c in cases}
    # A vague need is the Librarian's to answer: the hand alone isn't held to it.
    musts = [c for c in cases if c.get("must") and c["kind"] != "vague"]
    hand_missed = [c["query"] for c in musts if not _found(c, hands[c["query"]], HAND, book_only=True)]
    report += [
        f"Word match: index built in {built * 1000:.0f} ms, {per_search * 1000:.1f} ms a search.",
        f"Precision of the hand: first book {precision(found, cases, 1)}, first three {precision(found, cases, 3)}"
        f" (expected or fair books; without concepts {precision(found_plain, cases, 1)} and "
        f"{precision(found_plain, cases, 3)}).",
        f"The Librarian away (the hand alone): must-pass found {len(musts) - len(hand_missed)}/{len(musts)}"
        + (f"; missed: {', '.join(hand_missed)}" if hand_missed else "."),
        "",
    ]
    report += ["## Word match, case by case", ""]
    for case in cases:
        picks = found[case["query"]]
        mark = "ok" if (_found(case, picks, 3) if case["expect"] else not picks) else "MISS"
        mark = "(the Librarian's)" if case["kind"] == "near" else mark
        shown = "; ".join(f"{b} / {c}" for b, c in picks[:3]) or "(nothing)"
        report.append(f"- {mark} **{case['query']}** → {shown}")
    report.append("")
    missed: list[str] = []
    if use_ask:
        print(f"Asking the Librarian ({ESTIMATE}).", flush=True)
        summary, lines, missed = await run_ask(books, only, cases, index)
        report += summary + lines
    folder = OUT_DIR / "search"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{datetime.now():%Y-%m-%d_%H%M%S}.md"
    path.write_text("\n".join(report), encoding="utf-8")
    shown = report[: report.index("## Word match, case by case")]
    if use_ask:
        shown += report[report.index("## The Librarian") : report.index("## The Librarian, case by case")]
    print("\n".join(shown))
    print(f"Saved {path}")
    missed = missed or ([] if use_ask else hand_missed)
    if missed:
        print(f"Must-pass cases missed: {', '.join(missed)}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
