import { useEffect, useState } from "react";
import { api } from "../../../api/client";
import type { BookCard } from "../BookReader";
import { loadOwnBook } from "../bookPreload";

// Every book on the shelf, so whatever the word match or the Librarian names is already in hand: a pick carries
// only ids. Fetched once per page load, in shelf order, without the member's own book (it never appears in search).

/** Enough pages for any shelf a single Librarian call can read (about 150 books). */
const MAX_PAGES = 4;

let kept: Promise<BookCard[]> | null = null;
/** The last shelf read, shown at once when search opens while a fresh read replaces it. */
let last: BookCard[] = [];

async function fetchCatalog(): Promise<BookCard[]> {
  const books: BookCard[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await api.GET("/books", {
      params: { query: { limit: 50, ...(after ? { after } : {}) } },
    });
    if (!data) break;
    books.push(...data.books);
    if (!data.next) break;
    after = data.next;
  }
  // /books leaves out the books standing on a partner shelf, but search reaches every book: without them a library
  // of only partner books opened search on an empty hand.
  const { data: partners } = await api.GET("/books/partner-shelves");
  const seen = new Set(books.map((book) => book.id));
  for (const shelf of partners?.shelves ?? [])
    for (const book of shelf.books) if (!seen.has(book.id) && seen.add(book.id)) books.push(book);
  const own = await loadOwnBook();
  return books.filter((book) => book.id !== own?.id);
}

export function loadCatalog(): Promise<BookCard[]> {
  if (!kept) {
    kept = fetchCatalog();
    kept.then(
      (books) => {
        last = books;
      },
      () => {
        kept = null;
      },
    );
  }
  return kept;
}

/** Reads the shelf afresh next time (each search sees new books), still showing the last one meanwhile. */
export function forgetCatalog(): void {
  kept = null;
}

/** For tests: nothing read yet. */
export function clearCatalog(): void {
  kept = null;
  last = [];
}

export function useCatalog(active: boolean): BookCard[] {
  const [books, setBooks] = useState<BookCard[]>(last);
  useEffect(() => {
    if (!active) return;
    if (last.length) setBooks(last);
    let live = true;
    loadCatalog()
      .then((found) => {
        if (live) setBooks(found);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [active]);
  // A shelf already read is there in search's first render, not one render later: the hand is dealt before search's
  // first frame rather than in the middle of the search field's glide (WheelSearch).
  return active && !books.length ? last : books;
}
