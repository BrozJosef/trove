import { type CSSProperties, memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { artFor, loadArt } from "../../../ui/art/bookArt";
import { reducedMotion } from "../../interview/librarian/pen";
import { BookObject } from "../BookObject";
import type { BookCard } from "../BookReader";
import { loadBook } from "../bookPreload";
import { leaving, type Place, transformOf } from "./hand";
import { spring } from "./motion";

// The books of the search, each one element for as long as it is on screen, so it travels from place to place
// rather than fading out in one and in at another (system.md, "Motion, everywhere"). Only transform and opacity move.
// A book arriving rises from below its place; a book leaving drops by 42% of its height under tone, then goes.

export type StagedBook = {
  card: BookCard;
  place: Place;
  /** How this book moves to its place now: the CSS transition for its transform. */
  motion?: string;
  /** Waits before moving, so a row of books moves one after another. */
  delay?: number;
  /** The element's own key, when one book is shown twice for a moment (a turn feeds it in while it leaves). */
  key?: string;
  /** Where it comes from when it arrives (else it rises from under its place). */
  from?: Place;
  /** Where it goes when it leaves (else it sinks under its place). */
  exit?: Place;
  /** How long it takes to arrive, on the spring. */
  enterMs?: number;
  /** Not shown, and never fading: the book up top stands in its row place unseen (round 2, 5). */
  hidden?: boolean;
  /** Hidden by going up: it slides up out of its place and dissolves (a row book chosen to be the book up top), rather
   *  than going at once. */
  fadeUp?: boolean;
  /** Back from being the book up top: held where the rise left it ("from"), unseen, then set down into its place
   *  ("to"), the rise played backwards and slowing as it lands (Josef, 2026-12-15; it was simply there at once). */
  landing?: "from" | "to";
  /** How long the sideways shift eases (a row snapping to a book); none follows at once. */
  shiftMs?: number;
  /** Moves and shows at once, with no transition (round 2, 5: the book that was up is back in its place at once). */
  instant?: boolean;
  /** Sideways along a row that scrolls like a shelf (px), or "row": the row's live `--row-shift`, which a scroll moves
   *  without a render (WheelSearch). Moves at once. */
  shift?: number | "row";
  /** Its depth as it travels (the wheel's turn): each z from `at` ms into the move, the last its place's. `id` is the
   *  move's, so one move's path plays once. */
  depth?: { id: number; path: { z: number; at: number }[] };
};

/** A swap in search (a row book goes up, the book up top comes down): each leaving book slides its own way and
 *  dissolves (Josef 2026-12-09), a short way and unhurried (Josef, later that day); the new book up top fades in once
 *  the old one has gone (HeroBook, `after`). */
export const SWAP_OUT_MS = 320;
export const SWAP_OUT_EASE = "cubic-bezier(0.3, 0, 0.2, 1)";
/** The book coming back starts as the old one goes from up top, and takes longer than the rise: it settles. */
const LAND_WAIT_MS = 80;
const LAND_MS = 520;
const LAND_EASE = "cubic-bezier(0.16, 0.8, 0.24, 1)";
const LAND_FADE_MS = 240;
/** How far it slides, as a share of the book's width. */
const FADE_UP = 0.14;

const keyOf = (book: StagedBook) => book.key ?? book.card.id;

const ENTER_MS = 260;
const LEAVE_MS = 200;
/** The app's travel curve (system.md: one arc per book). */
export const TRAVEL = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/** Its contents and its art are fetched ahead, so it opens at once. */
export function interest(card: BookCard) {
  loadBook(card.id);
  loadArt(artFor(card.id, card.design));
}

type Shown = StagedBook & { state: "enter" | "here" | "leave" };

export function Stage({
  books,
  width,
  deal = 0,
  onOpen,
  onInterest,
  label,
  exitOf,
}: {
  books: StagedBook[];
  /** The hand's cover width: every book is drawn at it, then scaled by its place. */
  width: number;
  /** Arriving books wait this long first, as the hand is dealt after the field opens. */
  deal?: number;
  onOpen?: (card: BookCard, element: HTMLElement) => void;
  /** Pointed at or focused: likely to be opened. */
  onInterest?: (card: BookCard) => void;
  label?: string;
  /** Where a book goes as it leaves, asked as it leaves (the wheel knows only then which way it turns). */
  exitOf?: (key: string) => Place | undefined;
}) {
  const [shown, setShown] = useState<Shown[]>(() => books.map((book) => ({ ...book, state: "enter" })));
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // biome-ignore lint/correctness/useExhaustiveDependencies: exitOf is read as a book leaves, not followed
  useLayoutEffect(() => {
    setShown((now) => {
      const wanted = new Map(books.map((book) => [keyOf(book), book]));
      const kept: Shown[] = [];
      for (const book of now) {
        const next = wanted.get(keyOf(book));
        if (next) {
          kept.push({ ...next, state: book.state === "leave" ? "here" : book.state });
          wanted.delete(keyOf(book));
        } else if (book.state !== "leave") {
          kept.push({
            ...book,
            state: "leave",
            place: exitOf?.(keyOf(book)) ?? book.exit ?? leaving(book.place, width),
            delay: 0,
            depth: undefined,
          });
        } else kept.push(book);
      }
      for (const book of wanted.values()) kept.push({ ...book, state: "enter" });
      return kept;
    });
  }, [books, width]);

  // A travelling book's depth follows its nearest place (wheel.ts, depthPath): played on its own element, so its
  // style holds the place's depth and the path only leads up to it. A new move's path replaces the last.
  const elements = useRef(new Map<string, HTMLDivElement>());
  const played = useRef(new Map<string, { id: number; animation: Animation }>());
  useEffect(() => {
    for (const book of shown) {
      const key = keyOf(book);
      const element = elements.current.get(key);
      const now = played.current.get(key);
      if (!book.depth || book.state !== "here") {
        if (now && book.state === "leave") {
          now.animation.cancel();
          played.current.delete(key);
        }
        continue;
      }
      if (now?.id === book.depth.id || !element || typeof element.animate !== "function") continue;
      now?.animation.cancel();
      const path = book.depth.path;
      const end = Math.max(1, path.at(-1)?.at ?? 0) + 1;
      const animation = element.animate(
        [
          ...path.map((step) => ({ zIndex: step.z, offset: step.at / end, easing: "steps(1, end)" })),
          { zIndex: path.at(-1)?.z ?? 0, offset: 1 },
        ],
        { duration: end, delay: (book.delay ?? 0) + deal, fill: "backwards" },
      );
      played.current.set(key, { id: book.depth.id, animation });
    }
  }, [shown, deal]);

  // Arrivals start below their place, then rise to it on the next frame; departures go once they've dropped.
  useEffect(() => {
    const entering = shown.filter((book) => book.state === "enter");
    if (entering.length) {
      const frame = requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setShown((now) => now.map((book) => (book.state === "enter" ? { ...book, state: "here" } : book))),
        ),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [shown]);
  useEffect(() => {
    for (const book of shown) {
      if (book.state !== "leave" || timers.current.has(keyOf(book))) continue;
      const id = keyOf(book);
      timers.current.set(
        id,
        setTimeout(() => {
          timers.current.delete(id);
          setShown((now) => now.filter((other) => !(keyOf(other) === id && other.state === "leave")));
        }, LEAVE_MS + 40),
      );
    }
    for (const [id, timer] of timers.current) {
      if (!shown.some((book) => keyOf(book) === id && book.state === "leave")) {
        clearTimeout(timer);
        timers.current.delete(id);
      }
    }
  }, [shown]);
  useEffect(() => {
    const kept = timers.current;
    return () => {
      for (const timer of kept.values()) clearTimeout(timer);
    };
  }, []);

  const still = reducedMotion();
  return (
    <section className="sh-stage" aria-label={label}>
      {shown.map((book) => {
        const raised =
          (book.hidden && book.fadeUp) || book.landing === "from"
            ? { ...book.place, drop: book.place.drop - FADE_UP * width }
            : null;
        const place =
          book.state === "enter" ? (book.from ?? leaving(book.place, width)) : (raised ?? book.place);
        const gone = book.state !== "here" || book.hidden || book.landing === "from";
        const lands = book.landing === "to" && book.state === "here" && !book.hidden;
        const arrive = book.enterMs ? `transform ${book.enterMs}ms ${spring(book.enterMs)}` : book.motion;
        const transition = still
          ? `opacity 150ms ease`
          : lands
            ? `transform ${LAND_MS}ms ${LAND_EASE}, opacity ${LAND_FADE_MS}ms ease-out`
            : raised && !book.landing && book.state === "here"
              ? `transform ${SWAP_OUT_MS}ms ${SWAP_OUT_EASE}, opacity ${SWAP_OUT_MS}ms ease`
              : book.state === "enter" || book.hidden || book.instant || book.landing === "from"
                ? "none"
                : book.state === "leave"
                  ? `transform ${LEAVE_MS}ms ${TRAVEL}, opacity ${LEAVE_MS}ms ease, --tone ${LEAVE_MS}ms ease`
                  : `${arrive ?? `transform ${ENTER_MS}ms ${TRAVEL}`}, opacity ${ENTER_MS}ms ease`;
        const shifting =
          book.shiftMs && transition !== "none" ? `, translate ${book.shiftMs}ms ${TRAVEL}` : "";
        const style = {
          transform: transformOf(place),
          translate:
            book.shift === "row" ? "var(--row-shift, 0px) 0" : book.shift ? `${book.shift}px 0` : undefined,
          zIndex: place.z,
          opacity: gone ? 0 : 1,
          transition: transition + shifting,
          transitionDelay: lands
            ? `${still ? 0 : LAND_WAIT_MS}ms`
            : book.state === "here"
              ? `${(book.delay ?? 0) + deal}ms`
              : "0ms",
          "--sh-bs": width / 176,
          "--tone": Math.min(1, place.tone),
        } as CSSProperties;
        return (
          <div
            className="sh-book"
            key={keyOf(book)}
            ref={(element) => {
              if (element) elements.current.set(keyOf(book), element);
              else elements.current.delete(keyOf(book));
            }}
            style={style}
            data-id={book.card.id}
            data-leaving={book.state === "leave" || undefined}
            data-hidden={book.hidden || undefined}
          >
            <button
              type="button"
              className="sh-book-open"
              aria-label={`${book.card.title}, by ${book.card.author_name}`}
              tabIndex={book.state === "here" && !book.hidden ? 0 : -1}
              aria-hidden={book.hidden || undefined}
              onClick={(event) => onOpen?.(book.card, event.currentTarget)}
              onPointerEnter={() => onInterest?.(book.card)}
              onFocus={() => onInterest?.(book.card)}
            >
              <Cover card={book.card} />
            </button>
          </div>
        );
      })}
    </section>
  );
}

/** A book's cover, drawn once per card: the stage redraws its books' places on every move (the rise begins two frames
 * after search opens, while the search field glides), and the covers under them don't change. */
const Cover = memo(function Cover({ card }: { card: BookCard }) {
  return (
    <BookObject
      id={card.id}
      design={card.design}
      book={{ title: card.title, authorName: card.author_name }}
      rise
    />
  );
});
