import { type RefObject, useLayoutEffect } from "react";

/**
 * Keeps the Librarian's rays off the words (the handoff: they "never reach the words"). A fixed mask can't promise
 * that: where the words end depends on the title's length, its wrap and the width. So the hero measures its words and
 * hands the CSS two edges, both in px from the hero's top left: `--words-end`, the right edge of the words beside the
 * cover, and `--words-below`, the top of the first words under it (the reason and the button on a phone). The rays'
 * layer starts a gap past the first and stops a gap above the second (ShelfPage.css, .feature-rays).
 */
export function useRaysClearOfWords(feature: RefObject<HTMLElement | null>, content: unknown) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: measure again whenever the words change
  useLayoutEffect(() => {
    const hero = feature.current;
    const book = hero?.querySelector(".feature-book, .feature-empty-art");
    // Without layout (a test's DOM) there is nothing to measure; the CSS keeps its widest-words fallback.
    if (!hero || !book || typeof Range.prototype.getClientRects !== "function") return;
    const measure = () => {
      const box = hero.getBoundingClientRect();
      const cell = book.getBoundingClientRect();
      let end = 0;
      let below = Number.POSITIVE_INFINITY;
      for (const rect of wordRects(hero)) {
        // Words wholly left of the cover's column and starting above its foot are beside it; the rest run under it.
        // A short last line of the reason can end left of the column too: it is still under the cover.
        if (rect.right <= cell.left + 1 && rect.top < cell.bottom) end = Math.max(end, rect.right - box.left);
        else below = Math.min(below, rect.top - box.top);
      }
      hero.style.setProperty("--words-end", `${Math.round(end)}px`);
      // Nothing under the cover (the desktop hero): the layer runs to the hero's foot.
      if (below === Number.POSITIVE_INFINITY) hero.style.removeProperty("--words-below");
      else hero.style.setProperty("--words-below", `${Math.round(below)}px`);
    };
    measure();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    watch?.observe(hero);
    let live = true;
    void document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
      watch?.disconnect();
    };
  }, [feature, content]);
}

/** Every line of the hero's words, as drawn: the caption, title, author and reason line by line, and the button. */
function wordRects(hero: HTMLElement): DOMRect[] {
  const rects: DOMRect[] = [];
  const range = document.createRange();
  // Text nodes only: a range over an element also returns its block box, which runs the column's whole width.
  for (const part of hero.querySelectorAll(".feature-text, .feature-reason")) {
    const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      range.selectNodeContents(node);
      rects.push(...Array.from(range.getClientRects()));
    }
  }
  // The spectacles are drawn, not text.
  for (const mark of hero.querySelectorAll(".feature-mark svg")) rects.push(mark.getBoundingClientRect());
  for (const button of hero.querySelectorAll(".feature-action > *"))
    rects.push(button.getBoundingClientRect());
  return rects.filter((rect) => rect.width > 0 && rect.height > 0);
}
