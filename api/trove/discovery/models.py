from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from trove.books.models import BookCard
from trove.core.models import RequestBody

RecommendationState = Literal[
    "create_book",
    "continue_interview",
    "finish_book",
    "recommendation",
    "empty_shelf",
    "unavailable",
]


class LibrarianRecommendation(BaseModel):
    """What the shelf's Librarian cover shows for this signed-in member."""

    state: RecommendationState
    book: BookCard | None = None
    reason: str | None = None


class LibrariansPick(BaseModel):
    """The library's general pick for everyone without a book on the shelf: one book for the ISO week, with a
    quote from its own chapter text, fixed for the week. All null when the shelf is empty."""

    book: BookCard | None = None
    # One sentence (or the opening words) of the book's own chapter text, and the title of its chapter.
    quote: str | None = None
    chapter_title: str | None = None


class SearchResult(BaseModel):
    book: BookCard
    excerpt: str


class SearchResponse(BaseModel):
    results: list[SearchResult]


# Librarian search (docs/design/system.md, "Build handoff: Librarian search").


class SearchThread(BaseModel):
    """A shelf, moment or world from the catalogue, found in the books in the hand. Chosen, it joins the field
    as a token and narrows the hand. `id` looks like "moment:leaving-a-path"."""

    id: str
    label: str


def _optional(schema: dict, *names: str) -> None:
    schema["required"] = [field for field in schema.get("required", []) if field not in names]
    for name in names:
        schema["properties"][name].pop("default", None)


class WordsQuote(BaseModel):
    """How a book in the hand came up (quotes.py), shown beside it."""

    # text: the words are in the book, and `quote` is one or two of its sentences, word for word. fact: found by
    # what its author told the library, and `quote` is that fact's short phrase (not their words: no quotation
    # marks). concept: found through a related idea, and `quote` is the sentence that idea came from.
    kind: Literal["text", "fact", "concept"]
    quote: str
    # The chapter `quote` is from; null for a fact.
    chapter_id: str | None
    chapter_title: str | None
    # [start, end) character offsets in `quote` of at most two matched whole words, to set in bold. Empty for a
    # concept, and for a hand dealt with nothing typed or by an author's name.
    matches: list[list[int]]


class WordsResponse(BaseModel):
    """The hand for what's typed so far: at most nine books, best first, and at most four threads."""

    # `near` and `open` are optional in the schema (not required, no default, which the client generator would read as
    # always there), so a client that doesn't read it needn't mock it.
    model_config = ConfigDict(json_schema_extra=lambda schema: _optional(schema, "near", "open", "quotes"))

    book_ids: list[str]
    threads: list[SearchThread]
    # The books in `book_ids` that are only near what was typed: a member's name by a close spelling. Every other
    # book matched the words themselves. Never drawn apart from the rest.
    near: list[str] = []
    # How each book in `book_ids` came up, by its id. The books are ordered text, then fact, then concept.
    quotes: dict[str, WordsQuote] = {}
    # What's typed may still be on its way to asking something: its last word is unfinished, or a word too common to
    # search on ("learning ", "how to "). A hand that comes back empty then is no answer, and the wheel keeps its books.
    open: bool = False


class ExamplesResponse(BaseModel):
    """The search prompt's examples, in order, each one that finds a book."""

    examples: list[str]


class VisitorSearches(BaseModel):
    """Whether a signed-out visitor's searches for the day are spent, and for how many seconds more."""

    spent: bool
    retry_after: int | None = None


class LibrarianRequest(RequestBody):
    need: str = Field(min_length=1, max_length=300)
    # Thread ids the member chose, read as part of the need.
    threads: list[str] = Field(default=[], max_length=4)
    # After the one question: the question as asked, and the answer. A choose-any answer is a list of labels.
    question: str | None = Field(default=None, max_length=200)
    reply: str | list[str] | None = None


class WordsEvent(BaseModel):
    type: Literal["words"] = "words"
    book_ids: list[str]


class DecisionEvent(BaseModel):
    type: Literal["decision"] = "decision"
    decision: Literal["answer", "nothing"]


class QuestionOption(BaseModel):
    label: str
    # The short form the answer folds into in the field: at most 24 characters.
    token: str
    book_ids: list[str]


class RefineEvent(BaseModel):
    """Only when the need is too vague to tell which situation it means, and after the picks: one question whose
    answers tell the books apart. Answering it asks again with the reply, which never refines again."""

    type: Literal["refine"] = "refine"
    question: str
    # choose: one of 2 or 3 (the member adds "Something else"); scale: 2 to 5 in order; any: 2 to 5, any true.
    kind: Literal["choose", "scale", "any"]
    # The need's short form for its token in the field: at most 24 characters.
    need_token: str
    options: list[QuestionOption]


class PickEvent(BaseModel):
    type: Literal["pick"] = "pick"
    # exact: the book is on what was asked. near: a genuinely adjacent topic, or a name by a close spelling,
    # shown only when nothing exact is on the shelf; the heading then says so.
    match: Literal["exact", "near"] = "exact"
    book_id: str
    chapter_id: str
    chapter_title: str
    # The author's own sentence, word for word from the chapter.
    sentence: str
    why: str


class HeadingEvent(BaseModel):
    type: Literal["heading"] = "heading"
    heading: str


class TryEvent(BaseModel):
    """When nothing fits: nearby searches, each of which finds a book."""

    type: Literal["try"] = "try"
    words: list[str]


class DoneEvent(BaseModel):
    """The last event: the decision as it turned out. Settle on this, not on `decision`."""

    model_config = ConfigDict(json_schema_extra=lambda schema: _optional(schema, "failed"))

    type: Literal["done"] = "done"
    decision: Literal["answer", "nothing"]
    # The Librarian couldn't be asked (away, a broken or slow call). The word match stands as the results; this is
    # never "nothing fits". Sent only when true.
    failed: bool = False


LibrarianEvent = Annotated[
    WordsEvent | DecisionEvent | RefineEvent | PickEvent | HeadingEvent | TryEvent | DoneEvent,
    Field(discriminator="type"),
]


class ThemeShelf(BaseModel):
    """A theme shelf on the library page (taxonomy.yaml `shelves`): its name and the books on it, newest first."""

    key: str
    title: str
    books: list[BookCard]


class ThemeShelves(BaseModel):
    """The theme shelves holding at least `min_books` books, in the taxonomy's order."""

    shelves: list[ThemeShelf]
