import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { components } from "../../api/schema";

export type ThemeShelf = components["schemas"]["ThemeShelf"];

// Kept between visits to the page, as the shelf is, so a return draws the shelves at once and nothing moves.
let remembered: ThemeShelf[] | null = null;

/** The library's theme shelves that hold books (taxonomy.yaml; Josef, 2026-12-09), in their order, each a title and
 *  its books. A failed read shows none: Recently added still holds every book. null until the first answer. */
export function useThemeShelves(): ThemeShelf[] | null {
  const [shelves, setShelves] = useState<ThemeShelf[] | null>(() => remembered);
  useEffect(() => {
    let live = true;
    api
      .GET("/discovery/shelves")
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
export function forgetThemeShelves() {
  remembered = null;
}
