import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { components } from "../../api/schema";

// The book a visitor asked to check out, heading the join and code steps so the reason they're here never leaves
// (open browsing, Josef 2026-12-06): it stands on the floor in place of the painting book (AuthBook).

export type RequestedBook = components["schemas"]["PublicBookResponse"];

export function useRequestedBook(bookId: string | null): RequestedBook | null | undefined {
  const [book, setBook] = useState<RequestedBook | null | undefined>(bookId ? undefined : null);
  useEffect(() => {
    if (!bookId) {
      setBook(null);
      return;
    }
    let live = true;
    api
      .GET("/books/{book_id}", { params: { path: { book_id: bookId } } })
      .then(({ data }) => live && setBook(data ?? null))
      .catch(() => live && setBook(null));
    return () => {
      live = false;
    };
  }, [bookId]);
  return book;
}
