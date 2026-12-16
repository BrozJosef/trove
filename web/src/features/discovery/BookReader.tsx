import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { Link } from "react-router-dom";
import type { components } from "../../api/schema";
import { ArtImage } from "../../ui/art/ArtImage";
import { coverInk, pageInk } from "../../ui/art/bookArt";
import { useNameLabel } from "../../ui/art/nameLabel";
import { Button } from "../../ui/Button";
import { returnFocus, usingKeys } from "../../ui/quietFocus";
import { useNarrow } from "../../ui/useNarrow";
import "./BookReader.css";
import { AskButton } from "./AskButton";
import { BookmarkButton } from "./BookmarkButton";
import { AuthorPlate, ChapterText, Contents, type CwruLine, Scene, SourceNote } from "./BookPages";
import { cropLike } from "./coverCrop";
import { PhoneReader } from "./PhoneReader";
import { FAN_FADE_MS, fanBook, fanPlace, putBack, takeOut, tiltOf, upright } from "./search/fan";
import { useReaderBook } from "./useReaderBook";

// Book screen B, "the book opens" (docs/design/system.md, "Handoff: the open book"). The book opens over the
// shelf, under the library's top bar, and everything for the book is inside it: Close and the page tabs at
// the heads of the pages, Ask to check out on the title page and under the contents. Each page is one flat
// plane carrying its own content, so a turn rotates a plane about the spine in 3D. On a phone the book is a page at
// a time over the whole screen instead (PhoneReader.tsx).

export type BookCard = components["schemas"]["BookCard"];
export type BookOrigin = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Pressed in search's fan: the book's tilt there, in degrees; the rest is where it stands upright (search/fan.ts). */
  tilt?: number;
};

// The book as drawn at 1440 wide; it scales down to fit, as one object.
const BOOK_W = 1180;
const BOOK_H = 724;
const TURN_MS = 700;
/** A jump of several spreads turns a leaf for each (up to MAX_LEAVES), each starting this much after the last. */
const LEAF_STAGGER_MS = 110;
const MAX_LEAVES = 4;

/** The spreads a turn passes through, ends included: every one for a short jump, evenly spaced for a long one. */
/** The text of `element` line by line, as the browser broke it (at spaces, hyphens or anywhere), or null where
 *  it can't say (tests). */
function linesOf(element: HTMLElement): string[] | null {
  const text = element.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE || typeof document.createRange !== "function") return null;
  const content = text.textContent ?? "";
  const range = document.createRange();
  if (typeof range.getClientRects !== "function") return null;
  const lines: string[] = [];
  let line = "";
  let top: number | null = null;
  for (let index = 0; index < content.length; index++) {
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    const box = range.getClientRects()[0];
    if (box?.width && top !== null && box.top > top + box.height / 2) {
      lines.push(line.trim());
      line = "";
    }
    if (box?.width && (top === null || box.top > top + box.height / 2)) top = box.top;
    line += content[index];
  }
  lines.push(line.trim());
  return lines;
}

function printLines(lines: string[]): ReactNode {
  return lines.map((line, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one fixed text, in order
    <span key={index} className="br-line">
      {line}
    </span>
  ));
}

/** Every animation running in `element` (none where the browser can't say, as in tests). */
function animationsIn(element: Element | null): Animation[] {
  return element?.getAnimations?.({ subtree: true }) ?? [];
}

function turnStops(from: number, to: number): number[] {
  const count = Math.min(Math.abs(to - from), MAX_LEAVES);
  return Array.from({ length: count + 1 }, (_, step) => from + Math.round((step * (to - from)) / count));
}
/** Closing's length (BookReader.css, "Closing"), and putting a book on the shelf's, which closes it as it falls away. */
const CLOSE_MS = 560;
const SHELVE_MS = 1000;
/** The longest a book waits in its shelf place for its contents before it opens anyway. */
const HOLD_MS = 600;
const PAGE_W = 570;
/** The closed cover (.br-cover): 584 x 708, from the spine. */
const COVER_W = 584;
const COVER_H = 708;
/** How many hinged strips a turning page bends with. More bend more smoothly and cost more layers. */
const LEAF_STRIPS = 6;

type Side = "left" | "right";
interface Turn {
  from: number;
  to: number;
}

function reduced(): boolean {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

// ---------- The hover's pose (docs/design/system.md, "a book rises and opens on hover") ----------
/** A shelf book's live hover: how far it has lifted (px) and how far its board has swung (deg, negative is open). */
type Pose = { lift: number; angle: number };
const FLAT: Pose = { lift: 0, angle: 0 };
/** The hovered book's swing, and the perspective it swings in (ui/styles.css, .book-rise). */
const HOVER_ANGLE = -27;
const HOVER_PERSPECTIVE = 1400;

/** Where a shelf book's hover is right now, even mid-transition (a flat book, or one that doesn't rise, is FLAT). */
function poseOf(book: Element | null): Pose {
  const lift = book?.querySelector<HTMLElement>(":scope > .book-lift");
  if (!lift || typeof DOMMatrix === "undefined") return FLAT;
  const style = getComputedStyle(lift);
  const y = Number.parseFloat(style.translate.split(" ")[1] ?? "0") || 0;
  let angle = 0;
  if (style.transform && style.transform !== "none") {
    const matrix = new DOMMatrix(style.transform);
    angle = (Math.atan2(-matrix.m13, matrix.m11) * 180) / Math.PI;
  }
  return { lift: y, angle };
}

/** The fully risen pose of a shelf book this wide: up 6px on the 150px board book. */
function risenPose(width: number): Pose {
  return { lift: (-6 * width) / 150, angle: HOVER_ANGLE };
}

/** How far right of a shelf book's left edge its swung board reaches, in its 1400px perspective about the hinge. */
function hoverEdge(width: number, angle: number): number {
  const hinge = 2 + 8.75 * (width / 176);
  const reach = width - hinge;
  const turn = (angle * Math.PI) / 180;
  const toward = -reach * Math.sin(turn);
  return hinge + (reach * Math.cos(turn) * HOVER_PERSPECTIVE) / (HOVER_PERSPECTIVE - toward);
}

/** The reader's closed cover swings in its own, much deeper perspective at a larger size, so the same angle looks
 *  wider open. This finds the angle at which its edge reaches where the shelf book's swung board does. */
function matchedSwing(element: HTMLElement, place: BookOrigin, angle: number): number {
  const cover = element.querySelector<HTMLElement>(".br-cover");
  // Flat is flat: a swing left from an earlier match (the closing's, found first) would open a flat book part-way.
  element.style.setProperty("--reader-open", "0deg");
  if (!cover || !angle) return 0;
  const target = place.x + hoverEdge(place.width, angle);
  let open = 0;
  let shut = -90;
  for (let step = 0; step < 14; step++) {
    const middle = (open + shut) / 2;
    element.style.setProperty("--reader-open", `${middle}deg`);
    if (cover.getBoundingClientRect().right > target) open = middle;
    else shut = middle;
  }
  const found = (open + shut) / 2;
  element.style.setProperty("--reader-open", `${found}deg`);
  return found;
}

/** Holds a shelf book in the pose it has this moment, risen, flat or in between. Opening the book screen takes the
 *  pointer's hover off it, and without this it would sink while the reader's copy, aimed at the pose it had, waits
 *  over it: the jump when the two swap was the flash on opening (Josef, 2026-12-08). */
function pinPose(book: HTMLElement) {
  const lift = book.querySelector<HTMLElement>(":scope > .book-lift");
  if (!lift) return;
  for (const part of book.querySelectorAll<HTMLElement>(
    ":scope > :is(.book-lift, .book-pages, .book-spine)",
  )) {
    const style = getComputedStyle(part);
    const at = { translate: style.translate, transform: style.transform };
    part.style.transition = "none";
    part.style.translate = at.translate;
    part.style.transform = at.transform;
  }
  // Its shadow follows --risen: held at how far the book has risen.
  const width = book.getBoundingClientRect().width;
  const lifted = poseOf(book).lift;
  book.style.setProperty(
    "--risen",
    String(width ? Math.min(1, Math.max(0, lifted / risenPose(width).lift)) : 0),
  );
  book.style.setProperty("--rise-time", "0ms");
  book.style.setProperty("--rise-wait", "0ms");
  book.dataset.pinned = "true";
}
function unpinPose(book: HTMLElement | null) {
  if (!book?.dataset.pinned) return;
  delete book.dataset.pinned;
  for (const part of book.querySelectorAll<HTMLElement>(":scope > :is(.book-lift, .book-pages, .book-spine)"))
    for (const name of ["transition", "translate", "transform"]) part.style.removeProperty(name);
  for (const name of ["--risen", "--rise-time", "--rise-wait"]) book.style.removeProperty(name);
}

/** The shelf book's cover as it is drawn: the swinging board of a book that rises, else the cover itself. */
function coverOf(book: HTMLElement): HTMLElement | null {
  return book.querySelector(":scope > .book-lift > .book-cover") ?? book.querySelector(".book-cover");
}

/** Lands the reader's closed cover on the shelf book's cover as both are drawn, edge for edge. The aim works from a
 *  model of the two books; what is on screen is the truth, so the move's start is corrected until the reader's
 *  cover covers exactly the box the shelf's does, whatever pose, size or 3D depth either has. */
function fitToCover(element: HTMLElement, book: HTMLElement) {
  const front = element.querySelector<HTMLElement>(".br-cover-front");
  const target = coverOf(book)?.getBoundingClientRect();
  if (!front || !target?.width) return;
  const read = (name: string, fallback: number) =>
    Number.parseFloat(element.style.getPropertyValue(name)) || fallback;
  for (let step = 0; step < 4; step++) {
    let box = front.getBoundingClientRect();
    if (!box.width || !box.height) return;
    element.style.setProperty(
      "--reader-scale-x",
      String((read("--reader-scale-x", 1) * target.width) / box.width),
    );
    element.style.setProperty(
      "--reader-scale-y",
      String((read("--reader-scale-y", 1) * target.height) / box.height),
    );
    box = front.getBoundingClientRect();
    element.style.setProperty("--reader-x", `${read("--reader-x", 0) + target.left - box.left}px`);
    element.style.setProperty("--reader-y", `${read("--reader-y", 0) + target.top - box.top}px`);
  }
}

/** The close lands on the shelf book's cover as it is drawn, edge for edge, as the opening starts from it
 *  (fitToCover): its last frame is measured and corrected, then it plays from the start, all before a frame is drawn.
 *  Aimed from the model alone it landed a pixel or so off, and the cover and its name moved at the handoff (Josef,
 *  2026-12-09: "the name on the title jumps down"). */
function fitLanding(modal: HTMLElement, element: HTMLElement, book: HTMLElement) {
  const animations = animationsIn(modal);
  if (!animations.length) return;
  for (const animation of animations) {
    animation.pause();
    animation.currentTime = Number(animation.effect?.getComputedTiming().endTime ?? 0);
  }
  fitToCover(element, book);
  for (const animation of animations) {
    animation.currentTime = 0;
    animation.play();
  }
}

/** From a 3D book, the flight's art starts cropped as its front shows it (coverCrop.ts; BookReader.css, br-art-crop). */
function cropLikeCover(element: HTMLElement, book: HTMLElement) {
  element.style.removeProperty("--art-crop");
  const front = element.querySelector<HTMLElement>(".br-cover-front");
  const art = element.querySelector<HTMLElement>(".br-cover-art");
  const crop = front && art ? cropLike(front, art, book) : null;
  if (crop) element.style.setProperty("--art-crop", crop);
}

export interface ReaderProps {
  bookId: string;
  card?: BookCard;
  origin?: BookOrigin;
  onDismiss: () => void;
  /** The reader is about to follow one of its links; an owning overlay can leave with it. */
  onNavigate?: () => void;
  /** Opens at this chapter (its id) instead of the title page: the one a Librarian's pick quoted. */
  chapter?: string;
  /** Put on the shelf from the interview's review (interview/shelveAway.ts): it starts open, its spread laid over the
   *  review's open book (`over`), with no opening, and closes as it does onto the shelf, but onto `closeTo`, a book
   *  below the foot of the screen, gathering speed as it goes (BookReader.css, data-shelving). */
  shelving?: { over: BookOrigin; closeTo: BookOrigin };
}

/** Where a reader opened at `chapter` starts: that chapter's place among the book's chapters, set once, when the
 *  book is first known. */
export function useStartChapter(
  chapter: string | undefined,
  chapters: { id: string }[] | undefined,
  start: (at: number) => void,
): void {
  const pending = useRef(chapter);
  useLayoutEffect(() => {
    if (!pending.current || !chapters) return;
    const at = chapters.findIndex((each) => each.id === pending.current);
    pending.current = undefined;
    if (at >= 0) start(at);
  }, [chapters, start]);
}

/** An open book: the spread on desktop, a page at a time on a phone (a width change mid-read swaps one for the other). */
/** Whether a press landed off the book itself: on the dots or the room around it, not a page, cover or control. */
function offBook(target: EventTarget | null): boolean {
  return target instanceof Element && !target.closest(".br-book, button, a, input, textarea, select, label");
}

export function BookReader(props: ReaderProps) {
  return useNarrow() ? <PhoneReader {...props} /> : <SpreadReader {...props} />;
}

function SpreadReader({ bookId, card, origin, onDismiss, onNavigate, chapter, shelving }: ReaderProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fit = useRef<HTMLDivElement>(null);
  const object = useRef<HTMLDivElement>(null);
  const { book, art, artLoaded, error, missing, ownBook, retry } = useReaderBook(bookId, card?.design);
  // Spread 0 is the title page and the contents; spread n is chapter n facing the contents.
  const [spread, setSpread] = useState(0);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [scale, setScale] = useState(1);
  // The closed cover's lines, exactly as the shelf book broke them (printCover), so its print never reflows.
  const [printed, setPrinted] = useState<{ title: string[]; name: string[] } | null>(null);

  const title =
    book?.title ??
    card?.title ??
    (missing ? "Book unavailable" : error ? "Couldn’t open this book" : "Opening book");
  const author = book?.author_name ?? card?.author_name;
  // The name's label where it blends into the paint, as the shelf book has it (ui/art/nameLabel.ts).
  const nameLabel = useNameLabel(art, book?.title ?? card?.title ?? "", author ?? "");
  const chapters = book?.chapters ?? [];
  const last = chapters.length;
  // Opened at a quoted chapter: its spread, before the cover swings open onto it.
  useStartChapter(
    chapter,
    book?.chapters,
    useCallback((at: number) => setSpread(at + 1), []),
  );

  // ---------- Size: the drawn book, scaled to the room under the top bar ----------
  // Fitted once the dialog is open (closed it has no size); the opening below does the first fit itself, so
  // it can measure the book at the size it will open to.
  const fitToRoom = useCallback(() => {
    const modal = dialog.current;
    const room = modal?.getBoundingClientRect();
    if (!modal || !room?.width) return null;
    const k = Math.min(1, (room.width - 48) / BOOK_W, (room.height - 48) / BOOK_H);
    fit.current?.style.setProperty("--k", String(k));
    setScale(k);
    return k;
  }, []);
  useEffect(() => {
    // The visible screen also changes when browser chrome shows or hides, which only the visual viewport reports.
    window.addEventListener("resize", fitToRoom);
    window.visualViewport?.addEventListener("resize", fitToRoom);
    return () => {
      window.removeEventListener("resize", fitToRoom);
      window.visualViewport?.removeEventListener("resize", fitToRoom);
    };
  }, [fitToRoom]);

  /** Points the opening (and the closing, which is the opening played backwards) at a book on the shelf: closed,
   *  the book is its right half (the cover over the page block), exactly where and as big as the shelf book. The
   *  move and the scale are about the spine, the book's centre. Measured at rest, so the old aim is cleared first. */
  function aim(element: HTMLElement, shelf: BookOrigin, pose: Pose = FLAT): boolean {
    for (const name of ["--reader-x", "--reader-y", "--reader-scale-x", "--reader-scale-y", "--reader-open"])
      element.style.removeProperty(name);
    const target = element.getBoundingClientRect();
    if (!target.width || !target.height || !shelf.width) return false;
    // The closed cover is the board's right half: from the spine to 6px short of the edge, 8px in at head and
    // foot. It, not the whole half, lands on the shelf book, so the two match edge for edge.
    const k = target.width / BOOK_W;
    const scaleX = shelf.width / (COVER_W * k);
    const scaleY = shelf.height / (COVER_H * k);
    const spine = target.x + target.width / 2;
    element.style.setProperty(
      "--reader-x",
      `${shelf.x + shelf.width / 2 - (spine + (scaleX * COVER_W * k) / 2)}px`,
    );
    element.style.setProperty(
      "--reader-y",
      `${shelf.y + shelf.height / 2 - (target.y + target.height / 2) + pose.lift}px`,
    );
    element.style.setProperty("--reader-scale-x", String(scaleX));
    element.style.setProperty("--reader-scale-y", String(scaleY));
    // The hero's and search's books are printed from too (data-reader-source): their outline and type differ in size
    // from the stand-in's, and the cover must be the book it lands on.
    const book =
      document.querySelector<HTMLElement>(".book[data-out]") ??
      document.querySelector<HTMLElement>("[data-reader-source]");
    if (book) printCover(element, book);
    return true;
  }

  /** Sets the closed cover's type, hinge and padding from the very book on the shelf, whatever its size: each
   *  measure times the move's start scale (across for sizes, so lines break as there; the type box is pressed
   *  to the down scale), so at the start the cover is that book's print, letter for letter. */
  function printCover(element: HTMLElement, book: HTMLElement) {
    // A risen book's cover is lifted and swung: its print is measured flat, then put back without a transition.
    const lift = book.querySelector<HTMLElement>(":scope > .book-lift");
    if (lift) {
      lift.style.transition = "none";
      lift.style.translate = "none";
      lift.style.transform = "none";
    }
    printFlat(element, book);
    if (lift) {
      lift.style.removeProperty("translate");
      lift.style.removeProperty("transform");
      lift.getBoundingClientRect();
      lift.style.removeProperty("transition");
    }
  }
  function printFlat(element: HTMLElement, book: HTMLElement) {
    const box = book.getBoundingClientRect();
    const cover = book.querySelector<HTMLElement>(".book-cover");
    const title = book.querySelector<HTMLElement>(".book-title");
    const name = book.querySelector<HTMLElement>(".book-author");
    if (!box.width || !cover || !title || !name) return;
    const across = COVER_W / box.width;
    const down = COVER_H / box.height;
    const titleBox = title.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const hinge = getComputedStyle(cover, "::before");
    const outline = Number.parseFloat(getComputedStyle(cover).borderLeftWidth) || 0;
    const px = (value: number) => `${value}px`;
    const set = (property: string, value: string) => element.style.setProperty(property, value);
    set("--print-across", String(across));
    set("--print-down", String(down));
    // The outline is the shelf book's own line, drawn at its size and scaled up with the cover (BookReader.css), so in
    // flight's first and last frames it is exactly as thick as the book's.
    set("--print-edge", px(outline || 2));
    set("--print-squash", String(down / across));
    set("--print-left", px((titleBox.left - box.left) * across));
    set("--print-top", px((titleBox.top - box.top) * down));
    set("--print-width", px(titleBox.width * across));
    // A title fitted to its cover (CoverTitle) is printed at the size it was set.
    const titleType = title.querySelector<HTMLElement>(".book-title-fit") ?? title;
    set("--print-title", px(Number.parseFloat(getComputedStyle(titleType).fontSize) * across));
    set("--print-name", px(Number.parseFloat(getComputedStyle(name).fontSize) * across));
    set("--print-gap", px((nameBox.top - titleBox.bottom) * across));
    // The name's room above for an accent is padding (the gap above is measured to its box, padding and all), so it
    // is printed too: without it the name landed that much higher than the shelf book's and dropped at the handoff.
    set("--print-name-pad", px(Number.parseFloat(getComputedStyle(name).paddingTop) * across));
    set("--print-hinge", px((Number.parseFloat(hinge.left) + outline) * across));
    set("--print-hinge-width", px(Number.parseFloat(hinge.width) * across));
    const lines = { title: linesOf(title), name: linesOf(name) };
    if (lines.title && lines.name) setPrinted({ title: lines.title, name: lines.name });
  }

  // Ready to fly: its pictures are in, so the cover never flies blank. The contents and the right button need not be:
  // they come in during the flight, under the cover, long before it has swung open far enough to show them (Josef,
  // 2026-12-08: "it waits for at least a second before it opens").
  const ready = artLoaded;
  // Until the flight starts, the pages' contents under the closed cover are not laid out (BookReader.css): most of
  // the first frame's cost, which held the cover still for a click's first 50ms (Josef 2026-12-10).
  const [pagesLater, setPagesLater] = useState(true);

  // Put on the shelf: once it is drawn with its pages and the shelf behind it is in, it closes, as on the shelf, onto
  // the book in the middle. The shelf says so (interview/shelveAway.ts sends "shelve" to the dialog).
  // biome-ignore lint/correctness/useExhaustiveDependencies: it closes once
  useEffect(() => {
    const modal = dialog.current;
    if (!shelving || !ready || !book || !modal) return;
    let frame = 0;
    const shelve = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => closeBook());
      });
    };
    // Laid over the review's book again, now its pages are in: placed as the dialog opened, it came out 5px high once
    // they had laid out, and the takeover jumped by that (Josef's video, 2026-12-10).
    const element = object.current;
    if (element && fit.current) {
      const box = element.getBoundingClientRect();
      const [x = 0, y = 0] = fit.current.style.translate
        .split(" ")
        .map((part) => Number.parseFloat(part) || 0);
      fit.current.style.translate = `${x + shelving.over.x + shelving.over.width / 2 - (box.left + box.width / 2)}px ${
        y + shelving.over.y + shelving.over.height / 2 - (box.top + box.height / 2)
      }px`;
    }
    modal.dataset.shelvingReady = "true";
    modal.addEventListener("shelve", shelve, { once: true });
    return () => {
      modal.removeEventListener("shelve", shelve);
      cancelAnimationFrame(frame);
    };
  }, [ready, book]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it starts once, when ready; level reads only refs and origin
  useEffect(() => {
    let frame = 0;
    // The reader's first frame is slow to draw (its layers, its art). Played before that frame is up, the opening's
    // clock runs while nothing shows and the book appears already part-way open. So it starts in the frame after the
    // book has been drawn at rest (one frame, not two: Josef 2026-12-10, "it waits longer before it starts opening").
    const go = () => {
      frame = requestAnimationFrame(() => {
        {
          const shelfBook = document.querySelector<HTMLElement>(".book[data-out]");
          const source = shelfBook ?? document.querySelector<HTMLElement>("[data-reader-source]");
          // Fitted again as both are now drawn: WebKit can draw the held pose a pixel off what it measured before
          // the first paint (its 3D matrices), and the swap must be exact (book-open test, WebKit 1440 hero).
          if (source && object.current && object.current.dataset.arrive) {
            const element = object.current;
            level(source, () => {
              fitToCover(element, source);
              cropLikeCover(element, source);
            });
          }
          for (const animation of animationsIn(dialog.current))
            if (animation.playState === "paused") animation.play();
          // The shelf book's cover goes in the frame the flight starts, never before (ShelfPage.css). Hidden, it
          // is let go of its held pose.
          if (shelfBook) delete shelfBook.dataset.under;
          unpinPose(source);
          // Out of search's fan, once its copy has faded in over it.
          if (fit.current?.dataset.fan) {
            const book = fanBook(source);
            outTimer.current = setTimeout(() => takeOut(book), FAN_FADE_MS);
          }
          // The pages' contents are drawn now, under the cover, long before it has swung far enough to show them.
          setPagesLater(false);
        }
      });
    };
    if (ready) {
      go();
      return () => cancelAnimationFrame(frame);
    }
    // A slow answer never keeps the book on the shelf for long.
    const timer = setTimeout(go, HOLD_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [ready]);

  // ---------- Closing: the opening backwards, so the book goes back to its place on the shelf and closes. ----------
  const outTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Measures against a book in search's fan as if it, and the flight, stood upright (search/fan.ts). Any other book
   *  is measured as it is. */
  function level(source: Element | null, measure: () => void) {
    const book = origin?.tilt === undefined ? null : fanBook(source);
    const flight = fit.current;
    if (!book || !flight) {
      measure();
      return;
    }
    const tilt = flight.style.getPropertyValue("--reader-tilt");
    flight.style.setProperty("--reader-tilt", "0deg");
    upright(book, measure);
    if (tilt) flight.style.setProperty("--reader-tilt", tilt);
  }
  /** The flight leans as the book in the fan does, about that book's middle, and straightens as it comes. */
  function lean(place: BookOrigin) {
    const flight = fit.current;
    if (!flight || place.tilt === undefined) return;
    flight.style.setProperty("--reader-tilt", "0deg");
    const box = flight.getBoundingClientRect();
    flight.style.transformOrigin = `${place.x + place.width / 2 - box.left}px ${place.y + place.height / 2 - box.top}px`;
    flight.style.setProperty("--reader-tilt", `${place.tilt}deg`);
  }
  const leaving = useRef(false);
  const pressedOff = useRef(false);

  function closeBook() {
    if (leaving.current) return;
    const modal = dialog.current;
    const element = object.current;
    // Where the book's place on the shelf is now (it kept its room, hidden, while the book was out).
    const shelfBook = document.querySelector<HTMLElement>(".book[data-out]");
    // Opened from search's fan: where that book stands now, and its tilt (the fan may have turned meanwhile).
    const pressed = document.querySelector<HTMLElement>("[data-reader-source]");
    const inFan = origin?.tilt === undefined ? null : fanBook(pressed);
    const place =
      shelving?.closeTo ?? shelfBook?.getBoundingClientRect() ?? (inFan ? fanPlace(inFan) : origin);
    if (!modal || !element || !place?.width || reduced()) {
      onDismiss();
      return;
    }
    leaving.current = true;
    // A turn under way is settled first: the book closes on the spread it was turning to.
    if (turn) {
      clearTimeout(turnTimer.current ?? undefined);
      flushSync(() => {
        setSpread(turn.to);
        setTurn(null);
      });
    }
    // Its place's shadow dissolves back in while it flies home (ShelfPage.css).
    if (shelfBook) shelfBook.dataset.returning = "true";
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (shelfBook) delete shelfBook.dataset.returning;
      putBack(inFan);
      onDismiss();
    };
    // The book is back in the fan under its copy as that fades.
    clearTimeout(outTimer.current);
    const backIn = (ms: number) => {
      if (inFan) setTimeout(() => putBack(inFan), Math.max(0, ms - FAN_FADE_MS));
    };
    let aimed = false;
    if (element.dataset.arrive) {
      // Still opening: play what has happened so far backwards, from where it is.
      const animations = animationsIn(modal);
      backIn(Math.max(0, ...animations.map((animation) => Number(animation.currentTime) || 0)));
      for (const animation of animations) animation.reverse();
    } else if (
      (level(pressed, () => {
        aimed = aim(element, place, FLAT);
      }),
      aimed)
    ) {
      modal.dataset.leave = "true";
      if (fit.current && origin?.tilt !== undefined) {
        lean({ ...place, tilt: inFan ? tiltOf(inFan) : origin.tilt });
        fit.current.dataset.fan = "leave";
        backIn(CLOSE_MS);
      }
      // It always lands flat, on the cover as drawn. Still under the pointer (or focused by keys), the shelf book then
      // rises with its own hover transition once it is back (styles.css, .book-rise): landing risen in the flight's
      // perspective never matched the swung shelf cover, and the name moved at the handoff (Josef, 2026-12-09: "do
      // what will look better").
      const landing = shelfBook ?? document.querySelector<HTMLElement>("[data-reader-source]");
      if (landing) level(landing, () => fitLanding(modal, element, landing));
    } else {
      finish();
      return;
    }
    element.addEventListener("animationend", (event) => {
      if (event.target === element && /^br-move/.test(event.animationName)) finish();
    });
    element.addEventListener("animationcancel", finish);
    // A hidden tab renders no frames, so no animation ends: close on time regardless.
    setTimeout(finish, (shelving ? SHELVE_MS : CLOSE_MS) + 150);
  }

  // ---------- Opening: one move. The book, a 3D object with a cover and a page block, travels from its place
  // on the shelf to the foreground, turning to show its depth as it comes, while its cover swings open. ----------
  // biome-ignore lint/correctness/useExhaustiveDependencies: it opens once; a later change of width doesn't replay it
  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const opener = document.activeElement as HTMLElement | null;
    const openedByKeys = usingKeys();
    const root = document.documentElement;
    const before = { overflow: root.style.overflow, gutter: root.style.scrollbarGutter };
    // The shelf behind stops scrolling, keeping its scrollbar's room so nothing behind the book shifts.
    root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    modal.showModal();
    fitToRoom();
    const element = object.current;
    if (shelving && element && fit.current) {
      // Laid over the review's open book, board on board, spine on spine, so taking over from it moves nothing.
      // The two books share their build (board 8px in at head and foot, 6px at the sides), but not quite their
      // shape: the review's pages are shorter on a short window. Fitted to whichever is tighter, it never stands
      // past the review's book.
      const k = Math.min(shelving.over.width / BOOK_W, shelving.over.height / BOOK_H);
      fit.current.style.setProperty("--k", String(k));
      setScale(k);
      const box = element.getBoundingClientRect();
      fit.current.style.translate = `${shelving.over.x + shelving.over.width / 2 - (box.left + box.width / 2)}px ${
        shelving.over.y + shelving.over.height / 2 - (box.top + box.height / 2)
      }px`;
    }
    // A second run (React's development double-run) restarts the opening cleanly.
    if (element) delete element.dataset.arrive;
    // Opened from a hover, the opening starts from the book as it is that moment: lifted, its cover part-open. It is
    // held there until the flight starts, so the two stay one.
    const shelfBook = document.querySelector<HTMLElement>(".book[data-out]");
    // Opened from search, the book pressed stays where it is, under the one that flies.
    const source = shelfBook ?? document.querySelector<HTMLElement>("[data-reader-source]");
    if (source && !reduced()) pinPose(source);
    const pose = poseOf(source);
    let aimed = false;
    level(source, () => {
      aimed = Boolean(element && origin && aim(element, origin, pose));
    });
    if (element && origin && aimed) {
      element.dataset.arrive = "true";
      if (fit.current && origin.tilt !== undefined) fit.current.dataset.fan = "arrive";
      // Until its pictures are in, it waits closed in its place on the shelf, where it looks just like the book it
      // replaced. Even when they are, it holds until its first frame is drawn (the effect on `ready` below starts it).
      for (const animation of animationsIn(modal)) animation.pause();
      // The swing this opening starts from, matched to the shelf book's.
      level(source, () => {
        if (!reduced()) matchedSwing(element, origin, pose.angle);
        if (source) {
          fitToCover(element, source);
          cropLikeCover(element, source);
        }
      });
      lean(origin);
      // Until then the shelf book keeps its cover under the reader's: the reader's first frame can come a frame or
      // more after the click (most in Low Power Mode), and hiding the cover at once showed neither for that frame.
      if (shelfBook) shelfBook.dataset.under = "true";
    }
    // No flight to hold it (reduced motion, no place to fly from): the pages are drawn at once, in the first frame.
    if (!element?.dataset.arrive || reduced()) setPagesLater(false);
    // Once it has arrived the opening is over: pages mounted later (a turn) must not replay its take-over.
    const arrived = (event: AnimationEvent) => {
      if (event.target !== element || event.animationName !== "br-move") return;
      delete element?.dataset.arrive;
      delete fit.current?.dataset.fan;
    };
    element?.addEventListener("animationend", arrived);
    return () => {
      element?.removeEventListener("animationend", arrived);
      unpinPose(source);
      clearTimeout(outTimer.current);
      putBack(source?.closest<HTMLElement>(".sh-book") ?? null);
      source?.removeAttribute("data-reader-source");
      delete document.querySelector<HTMLElement>(".book[data-under]")?.dataset.under;
      modal.close();
      root.style.overflow = before.overflow;
      root.style.scrollbarGutter = before.gutter;
      returnFocus(opener, openedByKeys);
    };
  }, [origin]);

  // ---------- Turning ----------
  const turnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(turnTimer.current ?? undefined), []);
  const focusHeading = useCallback(() => {
    requestAnimationFrame(() =>
      dialog.current
        ?.querySelector<HTMLElement>(".br-static [data-page-heading]")
        ?.focus({ preventScroll: true }),
    );
  }, []);

  const goTo = useCallback(
    (to: number) => {
      if (!book || turn) return;
      // A turn means the opening is over, even if its end was never seen (a hidden tab renders no frames).
      if (object.current) delete object.current.dataset.arrive;
      delete fit.current?.dataset.fan;
      const next = Math.max(0, Math.min(to, last));
      if (next === spread) return;
      // Reduced motion: no turn, the spread just changes with a short fade.
      if (reduced()) {
        setSpread(next);
        focusHeading();
        return;
      }
      setTurn({ from: spread, to: next });
      turnTimer.current = setTimeout(
        () => {
          setSpread(next);
          setTurn(null);
          focusHeading();
        },
        TURN_MS + (turnStops(spread, next).length - 2) * LEAF_STAGGER_MS,
      );
    },
    [book, turn, last, spread, focusHeading],
  );

  const forward = () => goTo(spread + 1);
  const back = () => goTo(spread - 1);

  // ---------- The pages ----------
  const isOwn = Boolean(book && ownBook?.id === book.id);
  const ask =
    !book || missing ? null : !ownBook ? (
      // Whose book this is isn't known yet: its button's room, held empty, so Wishlist never shows for a frame on
      // one's own book before My book (Josef, 2026-12-10).
      <span className="br-ask-wait" aria-hidden="true">
        <span className="button button-secondary">My book</span>
      </span>
    ) : isOwn ? (
      <Link to="/my-book" className="button button-secondary" onClick={onNavigate}>
        My book
      </Link>
    ) : !book.can_check_out ? (
      // Unclaimed or a sample: no Ask to check out at all, the Wishlist alone, with its word (Josef, 2026-12-09).
      // A visitor sees neither.
      <BookmarkButton book={book} initially={book.bookmarked} worded />
    ) : (
      <span className="ask-pair">
        <AskButton bookId={book.id} canCheckOut={book.can_check_out} onNavigate={onNavigate} />
        <BookmarkButton book={book} initially={book.bookmarked} />
      </span>
    );

  const close = (
    <button type="button" className="br-close" onClick={closeBook}>
      <span aria-hidden="true">✕</span> <span className="br-close-words">Close the book</span>
    </button>
  );
  // Each page's tabs mark the spread that page belongs to, so the page turning in already shows where it goes.
  const tabs = (current: number) =>
    book &&
    !missing && (
      <nav className="br-tabs" aria-label="Pages of this book">
        <button type="button" aria-current={current === 0 ? "page" : undefined} onClick={() => goTo(0)}>
          Contents
        </button>
        {chapters.map((chapter, index) => (
          <button
            key={chapter.id}
            type="button"
            aria-label={`Chapter ${index + 1}: ${chapter.title}`}
            aria-current={current === index + 1 ? "page" : undefined}
            onClick={() => goTo(index + 1)}
          >
            {index + 1}
          </button>
        ))}
      </nav>
    );

  // The author's CWRU line, once the API serves it (author_cwru); until then the plate closes up without it.
  const cwru = (book as { author_cwru?: CwruLine | null } | null)?.author_cwru ?? null;
  // Opening, failed or gone: said in the plate, in the app's words. Opening should almost never show: the book is
  // read before the reader opens (bookPreload.ts), and this is only for a cold link on a slow connection.
  const plateState = missing ? (
    <p role="status">This book isn’t on the shelf anymore.</p>
  ) : error ? (
    <>
      <p role="alert">{error}</p>
      <Button variant="secondary" onClick={retry}>
        Try again
      </Button>
    </>
  ) : !book ? (
    <p role="status">Opening the book…</p>
  ) : null;
  // Under the plate: Ask and the Wishlist square, an unclaimed book's Wishlist and where it was written from, your own
  // book's way to My book.
  const under =
    !plateState && ask ? (
      <>
        <div className="br-cta">{ask}</div>
        {book && !book.can_check_out && book.source_note && <SourceNote sources={book.source_note} />}
      </>
    ) : null;

  const toChapter = (chapter: number) => goTo(chapter);

  /** One page of a spread, with its head. */
  function pageOf(at: number, side: Side, inLeaf = false): ReactNode {
    if (side === "left") {
      if (at === 0)
        return (
          <>
            <div className="br-head">{close}</div>
            <div className="br-plate-side">
              <AuthorPlate
                author={author ?? ""}
                cwru={cwru}
                summary={book?.blurb}
                topics={book?.ask_me_about ?? []}
                state={plateState}
              />
              {under}
            </div>
          </>
        );
      // Beside a chapter: the book's title, its author and the contents, the chapter being read in ink.
      return (
        <>
          <div className="br-head">{close}</div>
          <div className="br-words">
            <p className="br-side-title">{title}</p>
            {author && <p className="br-side-by">{author}</p>}
            <Contents chapters={chapters} current={at} onOpen={toChapter} />
            {ask && <div className="br-cta br-cta-side">{ask}</div>}
          </div>
          <Scene src={art.page} sync={inLeaf} />
          <button
            type="button"
            className="br-curl br-curl-back"
            aria-label="Turn back a page"
            onClick={back}
          />
        </>
      );
    }
    const chapter = at > 0 ? chapters[at - 1] : undefined;
    return (
      <>
        <div className="br-head br-head-right">{tabs(at)}</div>
        {at === 0 ? (
          <>
            <div className="br-words">
              <h1 className="br-book-title" data-page-heading tabIndex={-1}>
                {title}
              </h1>
              {book && !missing && <Contents chapters={chapters} onOpen={toChapter} />}
            </div>
            <Scene src={art.page} sync={inLeaf} whole />
          </>
        ) : (
          chapter && (
            <article className="br-chapter" aria-label={chapter.title}>
              <p className="br-chapter-k">Chapter {at}</p>
              <h2 className="br-chapter-title" data-page-heading tabIndex={-1}>
                {chapter.title}
              </h2>
              {chapter.text && <ChapterText text={chapter.text} />}
            </article>
          )
        )}
        {/* The turned-down corner is printed on the page, so it turns with it rather than coming and going. */}
        {book && !missing && at < last && (
          <button type="button" className="br-curl" aria-label="Turn the page" onClick={forward} />
        )}
      </>
    );
  }

  /** Strip `index` of the turning leaf (counted out from the spine) and, inside it, the rest. Its front shows its
   *  slice of the page turning away, its back the same slice of the page turning in. */
  function leafStrip(turn: { from: number; to: number }, ahead: boolean, index: number): ReactNode {
    if (index >= LEAF_STRIPS) return null;
    const width = PAGE_W / LEAF_STRIPS;
    // A right page's slice by the spine starts at its left edge; a left page's at its right edge. Strips are drawn a
    // pixel wider than their share (BookReader.css), which a left page's slice must allow for: without it every left
    // page on the leaf sat a pixel out from the spine, and the gutter rule showed beside the static one, a pixel wider.
    const at = { right: -index * width, left: 1 - (PAGE_W - (index + 1) * width) };
    const front: Side = ahead ? "right" : "left";
    const back: Side = ahead ? "left" : "right";
    return (
      <div className="br-strip">
        <div className="br-face">
          <div className={`br-page br-${front}`} style={{ left: at[front] }}>
            {pageOf(turn.from, front, true)}
          </div>
        </div>
        <div className="br-face br-face-back">
          <div className={`br-page br-${back}`} style={{ left: at[back] }}>
            {pageOf(turn.to, back, true)}
          </div>
        </div>
        {leafStrip(turn, ahead, index + 1)}
      </div>
    );
  }

  // ---------- Layout ----------
  const turning = turn !== null;
  const ahead = turn && turn.to > turn.from;
  const staticLeft = turn ? (ahead ? turn.from : turn.to) : spread;
  const staticRight = turn ? (ahead ? turn.to : turn.from) : spread;

  return createPortal(
    <dialog
      ref={dialog}
      className="book-reader"
      data-pages-later={pagesLater || undefined}
      data-shelving={shelving ? true : undefined}
      style={pageInk(art)}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        closeBook();
      }}
      // A press that starts and ends off the book closes it, as Esc does (Josef, 2026-12-08). Both ends count, so
      // a drag that selects text on a page and is let go beside the book keeps it open.
      onPointerDown={(event) => {
        pressedOff.current = offBook(event.target);
      }}
      onClick={(event) => {
        const off = pressedOff.current && offBook(event.target);
        pressedOff.current = false;
        if (off && !window.getSelection()?.toString()) closeBook();
      }}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        if (event.key === "ArrowRight") {
          event.preventDefault();
          forward();
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          back();
        }
      }}
    >
      <div className="br-dots" aria-hidden="true" />
      <div className="br-fit" ref={fit} style={{ "--k": scale } as CSSProperties}>
        <div className="br-book" ref={object} data-turning={turning || undefined}>
          <div className="br-board" aria-hidden="true" />
          <div className="br-spine" aria-hidden="true" />
          <div className="br-edge" aria-hidden="true" />
          {/* The page block's own edges, so the closed book has depth. Edge-on, and thin, once open. */}
          <div className="br-block br-block-side" aria-hidden="true" />
          <div className="br-block br-block-spine" aria-hidden="true" />
          <div className="br-block br-block-head" aria-hidden="true" />
          <div className="br-block br-block-foot" aria-hidden="true" />
          <section
            key={`l${staticLeft}`}
            className="br-page br-left br-static"
            aria-label={staticLeft === 0 ? "Title page" : "Contents"}
          >
            {pageOf(staticLeft, "left")}
          </section>
          <section
            key={`r${staticRight}`}
            className="br-page br-right br-static"
            aria-label={staticRight === 0 ? "Contents" : "Chapter"}
            aria-busy={!book && !error && !missing}
          >
            {pageOf(staticRight, "right")}
          </section>
          {turn &&
            // The turning leaves, one per spread passed, each rotating about the spine: hinged strips, so
            // the paper bends as it turns. A leaf lies above the ones still to turn and, once over, above the
            // ones turned before it (--z-from, --z-to), so the stack keeps its order on both sides.
            turnStops(turn.from, turn.to)
              .slice(1)
              .map((stop, leaf, stops) => (
                <div
                  key={stop}
                  className={`br-leaf ${ahead ? "br-leaf-forward" : "br-leaf-back"}`}
                  style={
                    {
                      "--delay": `${leaf * LEAF_STAGGER_MS}ms`,
                      "--z-from": `${(stops.length - leaf) * 0.5}px`,
                      "--z-to": `${(leaf + 1) * 0.5}px`,
                    } as CSSProperties
                  }
                  aria-hidden="true"
                  inert
                >
                  {leafStrip(
                    { from: leaf === 0 ? turn.from : (stops[leaf - 1] ?? turn.from), to: stop },
                    Boolean(ahead),
                    0,
                  )}
                </div>
              ))}
          <div className="br-cover" aria-hidden="true">
            <div className="br-cover-rim br-cover-side" />
            <div className="br-cover-rim br-cover-spine" />
            <div className="br-cover-rim br-cover-head" />
            <div className="br-cover-rim br-cover-foot" />
            <div
              className="br-cover-front"
              style={coverInk(art)}
              data-name-label={nameLabel !== null || undefined}
            >
              <ArtImage className="br-cover-art" src={art.cover} />
              <div className="br-cover-type">
                <strong>{printed ? printLines(printed.title) : title}</strong>
                <span>{printed ? printLines(printed.name) : author}</span>
              </div>
            </div>
            {/* The cover's inside is the left of the spread: the board, the page edge and the title page,
                    so the book opens into itself rather than fading in. */}
            <div className="br-cover-back" inert>
              <div className="br-cover-edge" />
              <div className="br-page br-left br-cover-page">{pageOf(spread, "left")}</div>
            </div>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
