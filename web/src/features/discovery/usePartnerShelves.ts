import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { components } from "../../api/schema";

export type PartnerShelf = components["schemas"]["PartnerShelf"];

// Kept between visits to the page, as the shelf is, so a return draws the shelves at once and nothing moves.
let remembered: PartnerShelf[] | null = null;

/** The partner shelves that have books (Josef, 2026-12-09), each a title and its books. A failed read shows none:
 *  these shelves are extra, and the rest of the library carries on without them. null until the first answer. */
export function usePartnerShelves(): PartnerShelf[] | null {
  const [shelves, setShelves] = useState<PartnerShelf[] | null>(() => remembered);
  useEffect(() => {
    let live = true;
    api
      .GET("/books/partner-shelves")
      .then(({ data }) => {
        if (!live) return;
        if (data?.shelves) remembered = data.shelves;
        setShelves(data?.shelves ?? remembered ?? []);
      })
      .catch(() => {
        if (live) setShelves(remembered ?? []);
      });
    return () => {
      live = false;
    };
  }, []);
  return shelves;
}

/** For tests: forget the shelves read before. */
export function forgetPartnerShelves() {
  remembered = null;
}
