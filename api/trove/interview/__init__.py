"""Finding the member's book: the AI interview, optional résumé reading, the three-title reveal,
and growing the book afterwards: adding to it, sparks, and the question after a reading (docs/trove.md §4).

Owns the `interviews`, `resume_texts` (deleted after 30 days), `reading_questions` and `sparks` collections.
Sparks were dropped (2026-11-19); their code is unused. The engine (`engine.py`) writes the questions and the book; `service.py` keeps the state and creates the book through `trove.books.service`.
"""
