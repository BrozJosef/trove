// Closing the book screen hands focus back to the book it came from, so keys carry on from there. A browser draws
// that focus as if keys had put it there (Safari always, Chrome after Esc), and a book focused by keys stands risen
// and part-open: it stayed so, wherever the pointer went, until focus moved (Josef, 2026-12-16). A book opened with
// the pointer gets its focus back quietly (data-quiet): no ring and no rise until a key is pressed.

let byKeys = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", () => (byKeys = true), true);
  window.addEventListener("pointerdown", () => (byKeys = false), true);
}

/** Whether the last thing the reader used was a key: asked as a screen opens, for the focus it gives back. */
export function usingKeys(): boolean {
  return byKeys;
}

export function returnFocus(opener: HTMLElement | null, openedByKeys: boolean): void {
  if (!opener?.isConnected) return;
  if (!openedByKeys) {
    opener.dataset.quiet = "";
    const speak = (event: Event) => {
      // An Esc still held down from closing isn't a new key.
      if (event instanceof KeyboardEvent && event.repeat) return;
      delete opener.dataset.quiet;
      opener.removeEventListener("blur", speak);
      window.removeEventListener("keydown", speak, true);
    };
    opener.addEventListener("blur", speak);
    window.addEventListener("keydown", speak, true);
  }
  opener.focus({ preventScroll: true });
}
