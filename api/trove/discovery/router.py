import json

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from pymongo.asynchronous.database import AsyncDatabase

from trove.ai.client import optional_claude
from trove.auth.service import get_current_user, get_reader
from trove.books.models import BookCard
from trove.core.database import get_database
from trove.discovery import ask, concepts, visitors
from trove.discovery import search as hand
from trove.discovery.models import (
    ExamplesResponse,
    LibrarianEvent,
    LibrarianRecommendation,
    LibrarianRequest,
    LibrariansPick,
    SearchResponse,
    ThemeShelf,
    ThemeShelves,
    VisitorSearches,
    WordsResponse,
)
from trove.discovery.service import librarian_recommendation, librarians_pick, search_books

router = APIRouter(prefix="/discovery", tags=["Discovery"])


@router.get("/shelves", response_model=ThemeShelves)
async def theme_shelves(
    user: dict | None = Depends(get_reader),
    database: AsyncDatabase = Depends(get_database),
) -> ThemeShelves:
    """The library's theme shelves (taxonomy.yaml), each with its books as shelf cards, newest first. Only the ones
    holding at least `min_books` books. Open to visitors, like the shelf."""
    return ThemeShelves(
        shelves=[
            ThemeShelf(
                key=shelf["key"],
                title=shelf["title"],
                books=[
                    BookCard.model_validate({**b, "id": b["_id"], "blurb": b.get("blurb")})
                    for b in shelf["books"]
                ],
            )
            for shelf in hand.theme_shelves(await hand.shelf(database))
        ]
    )


@router.get("/search", response_model=SearchResponse)
async def search(
    q: str = Query("", max_length=100),
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> SearchResponse:
    """Available books matching public story text or the author's full name."""
    return await search_books(database, q)


@router.get("/recommendation", response_model=LibrarianRecommendation)
async def recommendation(
    request: Request,
    user: dict = Depends(get_current_user),
    database: AsyncDatabase = Depends(get_database),
) -> LibrarianRecommendation:
    """The Librarian's one current pick, based only on this member's own book."""
    return await librarian_recommendation(database, user["_id"], optional_claude(request))


@router.get("/pick", response_model=LibrariansPick)
async def pick(
    user: dict | None = Depends(get_reader),
    database: AsyncDatabase = Depends(get_database),
) -> LibrariansPick:
    """The library's general pick: one book from the shelf for everyone without a book on it (visitors too), the
    same all week, with a quote from its own chapters. Never the signed-in reader's own book: its author gets the
    week's runner-up. Chosen without AI. Open to visitors (rate-limited by address)."""
    return await librarians_pick(database, reader_id=user["_id"] if user else None)


@router.get("/examples", response_model=ExamplesResponse)
async def search_examples(
    user: dict | None = Depends(get_reader),
    database: AsyncDatabase = Depends(get_database),
) -> ExamplesResponse:
    """The search prompt's examples, in order: each at most 24 characters and finding a book this reader can
    open. One shows every 5 seconds. Open to visitors, like the word match."""
    asker_id = user["_id"] if user else None
    return ExamplesResponse(examples=hand.examples(await hand.shelf(database), asker_id=asker_id))


@router.get("/words", response_model=WordsResponse)
async def words(
    q: str = Query("", max_length=300),
    thread: list[str] = Query(default=[], max_length=4),
    user: dict | None = Depends(get_reader),
    database: AsyncDatabase = Depends(get_database),
) -> WordsResponse:
    """The hand as the member types: the instant word match over every book's chapters (no AI), at most nine
    books, best first, and up to four threads from the catalogue to narrow it. Each chosen `thread` filters
    the books. Nothing typed and no thread deals the library's first books. Open to visitors, and never counted
    (Josef, 2026-12-14)."""
    asker_id = user["_id"] if user else None
    return WordsResponse(**hand.words(await hand.shelf(database), q, thread, asker_id=asker_id))


@router.get("/visitor-searches", response_model=VisitorSearches)
async def visitor_searches(
    request: Request,
    user: dict | None = Depends(get_reader),
    database: AsyncDatabase = Depends(get_database),
) -> VisitorSearches:
    """Whether a visitor has searches left today, so search can open on the way to join rather than start a search it
    can't finish (Josef, 2026-12-15). Counts nothing. A member is never out here: theirs is an hourly limit."""
    if user:
        return VisitorSearches(spent=False)
    wait = await visitors.visitor_wait(database, request, visitors.visitor_of(request))
    return VisitorSearches(spent=wait is not None, retry_after=wait)


def _sse(event: dict) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"


@router.post(
    "/librarian",
    response_model=LibrarianEvent,
    responses={200: {"content": {"text/event-stream": {}}, "description": "Server-sent events, in order."}},
)
async def librarian(
    body: LibrarianRequest,
    request: Request,
    user: dict | None = Depends(get_reader),
    database: AsyncDatabase = Depends(get_database),
):
    """Ask the Librarian, streamed as server-sent events: words at once, then decision, the picks (each verified
    as it arrives), a heading, then for a vague need one refine question, nearby searches when nothing fits, and
    done. A failure (the
    Librarian away, a broken or slow call) ends in done "nothing" with `failed`, never an error: the words event's
    books are then the results. 429 before the stream once the hour's finished fresh calls are
    used up; a cached answer, a dropped call and a failed one don't count. Cancel the request when the member types again.

    Open to visitors (Josef, 2026-12-14), who get a few finished searches a day (visitors.py): 429 before the
    stream once one of their counts is spent, which the web app answers with the way to join."""
    snapshot = await hand.shelf(database)
    reply = "; ".join(body.reply) if isinstance(body.reply, list) else body.reply
    thread_ids = [t for t in dict.fromkeys(body.threads) if hand.thread_label(t)]
    labels = [hand.thread_label(t) for t in thread_ids]
    asker_id = user["_id"] if user else None
    # The Librarian knows who's asking (Josef, 2026-12-08): their own book, never their résumé. A visitor has none.
    searcher = await ask.searcher_of(database, asker_id) if user else ""
    asked = {
        "asker_id": asker_id,
        "question": body.question,
        "reply": reply,
        "threads": labels,
        "searcher": searcher,
    }
    claude = optional_claude(request)
    # Books edited a minute ago and since quiet get their search concepts now, in the background.
    concepts.sweep_soon(database, claude)
    shown = [b for b in snapshot.books if b["author_id"] != asker_id]
    # A name is answered in code, with no call to count or to need.
    named = not body.question and not labels and ask.name_search(shown, body.need, snapshot.index) is not None
    fresh = not await ask.has_answer(
        database, ask.answer_key(snapshot.books, body.need, **asked, index=snapshot.index)
    )
    # Counted only once it finishes (below): a call dropped at the next key, or one that failed, is free.
    counted = fresh and claude is not None and not named
    # A visitor's cookie names their browser's count; a new browser gets one with this answer.
    visitor = None if user else visitors.visitor_of(request)
    minted = None if user or visitor else visitors.new_visitor()
    refining = None if body.question is None else (body.need, thread_ids, body.question)
    free = bool(refining and visitor) and await visitors.has_free_rerun(database, visitor, *refining)
    if counted and user:
        await hand.check_librarian_calls(database, user["_id"])
    elif counted:
        await visitors.check_visitor_search(database, request, visitor, rerun=free)
    dealt = hand.words(snapshot, " ".join(filter(None, [body.need, reply])), thread_ids, asker_id=asker_id)

    async def events():
        if claude is None and not named:
            # No AI to ask: the hand still deals, and the Librarian is away, never "nothing fits".
            yield _sse({"type": "words", "book_ids": dealt["book_ids"]})
            yield _sse({"type": "done", "decision": "nothing", "failed": True})
            return
        stream = ask.cached_librarian(
            database,
            ask.on_ask_model(claude),
            snapshot.books,
            body.need,
            **asked,
            index=snapshot.index,
            row=dealt["book_ids"],
        )
        try:
            async for event in stream:
                if event["type"] == "refine" and not user:
                    await visitors.offer_refine(
                        database, visitor or minted, body.need, thread_ids, event["question"]
                    )
                if event["type"] == "words":
                    # The same hand as /words deals, threads and all.
                    event = {"type": "words", "book_ids": dealt["book_ids"]}
                elif event["type"] == "done":
                    # `failed`: the Librarian was away or the call broke. The member sees the word match, never
                    # "nothing fits".
                    if counted and not event.get("failed") and user:
                        await hand.count_librarian_call(database, user["_id"])
                    elif counted and not event.get("failed"):
                        rerun = free and await visitors.use_free_rerun(database, visitor, *refining)
                        await visitors.count_visitor_search(database, request, visitor or minted, rerun=rerun)
                    event = {"type": "done", "decision": event["decision"]} | (
                        {"failed": True} if event.get("failed") else {}
                    )
                yield _sse(event)
                if await request.is_disconnected():
                    break
        finally:
            await stream.aclose()

    response = StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
    if minted:
        visitors.set_visitor_cookie(response, minted)
    return response
