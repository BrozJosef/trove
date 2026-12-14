"""Finding books: Librarian search, "the Librarian recommends", the catalogue and recommending a book to
someone (docs/trove.md §5).

Owns:
- `librarian_answers`: the Librarian search's answers (their streamed events), cached per need, reply,
  threads and shelf for a week (ask.py).
- `librarian_calls`: each member's count of fresh Librarian calls this hour (search.py).
- `visitor_searches`: signed-out visitors' counts of finished Librarian searches, per browser (a signed cookie), per
  address (a digest) and across the site, each for 24 hours from its first; and each refine question a
  browser was asked, which is one free rerun (visitors.py).
- `recommendations`: the signed-in member's short-lived, grounded Librarian pick. Claude chooses among
  eligible books using author-approved public text; discovery validates the choice and evidence. After a
  failed call it keeps a 30-minute wait record instead, so the shelf doesn't ask again on every load.
- `catalogue`: the Librarian's tags for each shelved chapter, each with the sentence that grounds it
  (tagging.py, vocabulary in taxonomy.yaml). Search's threads come from it.
- `search_concepts`: each shelved book's search concepts, the words a member might search with that its chapters
  don't use, one Haiku call a book, kept per chapter with a hash of its text (concepts.py,
  scripts/expand_concepts.py). Matched by the word match, never shown.
- `search_facts`: each book's private facts (companies, field, CWRU school and class year, city, how far a venture
  got), from the seed file or, later, what its member declares (facts.py). Matched by the word match and read by
  the Librarian, who may say them; never printed on the book.
- `weekly_picks`: the library's general pick for everyone without a book on the shelf, one book and quote per ISO
  week (and a runner-up for that book's own author).

Reads book content through `trove.books`; it never reads the books collection directly. Legacy
`match_profiles` records are touched only for account-deletion cleanup.
"""
