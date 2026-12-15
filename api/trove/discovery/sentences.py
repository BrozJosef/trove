"""Sentences as a reader would count them, so the Librarian's search quotes and the catalogue's tag evidence
number a chapter the same way.

A period ends a sentence only when a new one plainly starts after it, so "at 2 a.m. it is" and "Dr. Patel"
stay whole. Closing quotes and brackets stay with the sentence they close.
"""

import re
from functools import lru_cache

_ABBREVIATION_TEXT = "a.m p.m e.g i.e dr mr mrs ms st vs etc no jr sr u.s"
_ABBREVIATIONS = set(_ABBREVIATION_TEXT.split())
# Curly quotes, by code point: a sentence may end inside closing ones and the next may open with them.
_CLOSE = '"\u201d\u2019)'
_OPEN = '"\u201c\u2018('
_END = re.compile(f"(?<=[.!?])[{re.escape(_CLOSE)}]?(?=\\s+[{re.escape(_OPEN)}]?[A-Z0-9])")


def sentences(text: str) -> list[str]:
    return list(_sentences(text))


# Kept for the shelf's chapters: search reads the same ones at every key typed.
@lru_cache(maxsize=4_000)
def _sentences(text: str) -> tuple[str, ...]:
    text = " ".join(text.split())
    found, start = [], 0
    for end in _END.finditer(text):
        sentence = text[start : end.end()]
        if sentence.rsplit(" ", 1)[-1].rstrip(".!?" + _CLOSE).casefold() in _ABBREVIATIONS:
            continue
        found.append(sentence.strip())
        start = end.end()
    found.append(text[start:].strip())
    return tuple(s for s in found if s)
