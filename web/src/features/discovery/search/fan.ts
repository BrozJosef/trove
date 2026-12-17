// Search's fan opens a book from where it stands, tilted and partly behind its neighbours (Josef, 2026-12-15). The
// readers' flight starts from an upright book that nothing covers, as every book on the shelves is. So the fan's book
// is measured upright about its own middle, the flying copy is turned back to its tilt, and the tilt unwinds as it
// comes. The copy fades in over the book it copies, so what a neighbour covered doesn't jump in front of it.

/** The flying copy's fade over the book in the fan, as it leaves and as it lands. BookReader.css, br-emerge. */
export const FAN_FADE_MS = 110;

/** The fan's element of a book pressed, while it still stands there (not leaving, nor gone up as the pick). */
export function fanBook(source: Element | null | undefined): HTMLElement | null {
  const book = source?.closest<HTMLElement>(".sh-book");
  return book?.isConnected && !("leaving" in book.dataset) && !("hidden" in book.dataset) ? book : null;
}

/** Its tilt now, in degrees, even as it travels. */
export function tiltOf(book: HTMLElement): number {
  const drawn = getComputedStyle(book).transform;
  if (!drawn || drawn === "none" || typeof DOMMatrix === "undefined") return 0;
  const matrix = new DOMMatrix(drawn);
  return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
}

/** Runs `measure` with the book stood upright about its own middle, then puts it back, all before a frame is drawn. */
export function upright<T>(book: HTMLElement, measure: () => T): T {
  const middle = () => {
    const box = book.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };
  const was = middle();
  const { rotate, translate } = book.style;
  book.style.rotate = `${-tiltOf(book)}deg`;
  const now = middle();
  // The fan may be drawn smaller, over a touch keyboard: the way back is in its own units.
  const fan = book.closest<HTMLElement>(".sw-books");
  const scale = (fan?.offsetWidth && fan.getBoundingClientRect().width / fan.offsetWidth) || 1;
  book.style.translate = `${(was.x - now.x) / scale}px ${(was.y - now.y) / scale}px`;
  try {
    return measure();
  } finally {
    book.style.rotate = rotate;
    book.style.translate = translate;
  }
}

/** Where the book stands, upright, and its tilt. */
export function fanPlace(book: HTMLElement) {
  const { x, y, width, height } = upright(book, () => book.getBoundingClientRect());
  return { x, y, width, height, tilt: tiltOf(book) };
}

/** Its place in the fan is empty while the book is out, as on the shelves. */
export function takeOut(book: HTMLElement | null) {
  if (book) book.dataset.away = "";
}
export function putBack(book: HTMLElement | null) {
  if (book) delete book.dataset.away;
}
