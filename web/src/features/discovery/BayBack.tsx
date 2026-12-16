import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { bayGrid, bookShade, risenBookShade } from "../../ui/shade";
import { pageColours, Tone, type ToneGroup } from "../../ui/Tone";

// The library shelf is the bay (docs/design/system.md, "The bay and shadow 3", ShelfShadow; Josef 2026-12-07): a pale
// dot back behind the books, starting 26px above the tallest, over a 16px ink ledge. Each book's shadow is the back's
// own dots drawn bigger and darker beside its right edge (shadow 3), never a second pattern laid over the first. Both
// live inside the row's scroller, so they scroll with the books.

/** The back starts this far above the tallest book. */
const ABOVE = 26;

type Bay = { top: number; width: number; height: number; groups: ToneGroup[] };

export function BayBack({ row, books }: { row: RefObject<HTMLDivElement | null>; books: unknown }) {
  const [bay, setBay] = useState<Bay | null>(null);
  // The book that has risen (pointed at, focused by keys, or held as the book screen closes onto it), by its index.
  const [risen, setRisen] = useState<number | null>(null);
  // The books still waiting for their art (BookObject, ui/styles.css): not drawn yet, so neither are their shadows.
  const [waiting, setWaiting] = useState("");
  const [page] = useState(pageColours);
  // The row's own ref is attached only after this component's layout effect runs (a parent's ref comes after its
  // children's effects), so on a first render that never repeats it would be null and the bay never drawn. A marker
  // of our own is attached in time, and its parent is the row.
  const marker = useRef<HTMLSpanElement>(null);
  // What the bay was last drawn from: a measure that finds the same books in the same places keeps it, so taking a
  // book out (data-out) or the shelf page drawing again redraws none of its thousands of dots. Opening a book used to
  // spend a few hundred milliseconds here before the book screen could draw (Josef, 2026-12-08).
  const drawnFrom = useRef("");

  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again whenever the books change
  useLayoutEffect(() => {
    const element = row.current ?? marker.current?.parentElement;
    if (!element) return;
    const measure = () => {
      const shelved = [...element.querySelectorAll<HTMLElement>(":scope > .book")];
      if (!shelved.length) {
        drawnFrom.current = "";
        setBay(null);
        return;
      }
      // The books' own boxes, unaffected by a hover lift (offsets ignore transforms).
      const boxes = shelved.map((book) => ({
        x: book.offsetLeft,
        y: book.offsetTop,
        w: book.offsetWidth,
        h: book.offsetHeight,
      }));
      const rises = shelved.map((book) => book.classList.contains("book-rise"));
      const from = JSON.stringify([element.scrollWidth, boxes, rises]);
      if (from === drawnFrom.current) return;
      drawnFrom.current = from;
      const top = Math.min(...boxes.map((box) => box.y)) - ABOVE;
      const foot = Math.max(...boxes.map((box) => box.y + box.h));
      const height = foot - top;
      const grid = bayGrid(height, page);
      setBay({
        top,
        width: element.scrollWidth,
        height,
        groups: boxes.map((box, index) => ({
          key: String(index),
          cells: bookShade(grid, box.x, box.y - top, box.w, box.h),
          risenCells: rises[index] ? risenBookShade(grid, box.x, box.y - top, box.w, box.h) : undefined,
        })),
      });
    };
    // The book under a mouse, from the pointer's own events (:hover may not have caught up when they fire).
    let pointedAt: Element | null = null;
    const rising = () => {
      const shelved = [...element.querySelectorAll<HTMLElement>(":scope > .book")];
      const index = shelved.findIndex(
        (book) =>
          book.classList.contains("book-rise") &&
          !book.hasAttribute("data-out") &&
          (book.hasAttribute("data-hold") ||
            book.matches(":focus-visible:not([data-quiet])") ||
            book === pointedAt),
      );
      setRisen(index < 0 ? null : index);
    };
    const pointed = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const to = event.type === "pointerover" ? event.target : event.relatedTarget;
      pointedAt = to instanceof Element ? to.closest(".book") : null;
      rising();
    };
    const arriving = () => {
      const shelved = [...element.querySelectorAll<HTMLElement>(":scope > .book")];
      setWaiting(
        shelved
          .flatMap((book, index) =>
            !book.hasAttribute("data-late") && book.querySelector("[data-pending]") ? [index] : [],
          )
          .join(),
      );
    };
    measure();
    rising();
    arriving();
    element.addEventListener("pointerover", pointed);
    element.addEventListener("pointerout", pointed);
    element.addEventListener("focusin", rising);
    element.addEventListener("focusout", rising);
    // Books arrive, leave and are taken out (data-out) after the first look; a row can also be laid out late.
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sized?.observe(element);
    // Only the books count: the shade's own redraws are ignored, or each would ask for another.
    const ours = (node: Node) =>
      node instanceof Element && Boolean(node.closest(".tone, .bay-back, .bay-marker"));
    const changed =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver((records) => {
            const book = (record: MutationRecord) =>
              !ours(record.target) &&
              (record.type === "attributes" ||
                [...record.addedNodes, ...record.removedNodes].some((node) => !ours(node)));
            if (records.some(book)) {
              measure();
              rising();
              arriving();
            }
          });
    changed?.observe(element, { childList: true, subtree: true, attributeFilter: ["data-out", "data-hold"] });
    const art =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            rising();
            arriving();
          });
    art?.observe(element, { subtree: true, attributeFilter: ["data-pending", "data-late", "data-quiet"] });
    return () => {
      element.removeEventListener("pointerover", pointed);
      element.removeEventListener("pointerout", pointed);
      element.removeEventListener("focusin", rising);
      element.removeEventListener("focusout", rising);
      sized?.disconnect();
      changed?.disconnect();
      art?.disconnect();
    };
  }, [row, books, page]);

  const grid = useMemo(() => (bay ? bayGrid(bay.height, page) : null), [bay, page]);
  if (!bay || !grid) return <span ref={marker} className="bay-marker" hidden />;
  const hidden = new Set(waiting.split(","));
  const box = { top: `${bay.top}px`, width: `${bay.width}px`, height: `${bay.height}px` };
  return (
    <>
      <span ref={marker} className="bay-marker" hidden />
      <span className="bay-back" style={box} aria-hidden="true" />
      <Tone
        className="bay-tone"
        grid={grid}
        groups={bay.groups.map((group, index) =>
          hidden.has(group.key)
            ? { ...group, hidden: true }
            : index === risen
              ? { ...group, risen: true }
              : group,
        )}
        style={box}
      />
    </>
  );
}
