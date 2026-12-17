import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArtImage } from "../../ui/art/ArtImage";
import { coverInk, pageInk } from "../../ui/art/bookArt";
import { useNameLabel } from "../../ui/art/nameLabel";
import { Button } from "../../ui/Button";
import { returnFocus, usingKeys } from "../../ui/quietFocus";
import { AuthorPlate, ChapterText, Contents, type CwruLine, Scene, SourceNote, Sun } from "./BookPages";
import { type ReaderProps, useStartChapter } from "./BookReader";
import { cropLike } from "./coverCrop";
import "./PhoneReader.css";
import { CoverTitle } from "../../ui/CoverTitle";
import { JoinSheet } from "../auth/JoinSheet";
import { AskButton } from "./AskButton";
import { BookmarkButton } from "./BookmarkButton";
import { FAN_FADE_MS, fanBook, fanPlace, putBack, takeOut } from "./search/fan";
import { useReaderBook } from "./useReaderBook";

// The open book on a phone (docs/design/system.md, "Trove on a phone": full-screen reader, floating check-out
// button, the phone open, pager). The book takes the whole screen, a page at a time: the title page, the contents,
// each chapter, the back cover. The page follows the finger sideways; up and down scroll the page. "Ask to check
// out" floats over the foot of every page.

/** The open (each step's length and curve as specified). */
const LIFT_MS = 90;
const GROW_MS = 240;
const GROW_EASE = "cubic-bezier(.25,.75,.25,1)";
const SWING_MS = 420;
const SWING_EASE = "cubic-bezier(.45,0,.2,1)";
/** The swing starts this long before the grow ends, so nothing stops between them. */
const OVERLAP_MS = 50;
const CHROME_MS = 200;
const HOME_MS = 360;
// Closing: the leaf swings shut a little quicker than it opened, after the top row and the button have gone.
const SHUT_MS = 300;
const CHROME_OUT_MS = 120;
const FADE_MS = 150;
/** The longest the cover waits, lifted in its place, for the book's pages before it opens anyway. */
const HOLD_MS = 600;
/** The pager: a release past a third of the width, or a flick, turns. */
const TURN_SHARE = 1 / 3;
const FLICK = 0.3;
const TURN_MS = 220;
const SPRING_MS = 180;
/** Pulled down this far from the top of a page, the book closes. */
const PULL_CLOSE = 120;

/** `tilt`: in search's fan, the book's lean there (search/fan.ts); the rest is where it stands upright. */
type Rect = { x: number; y: number; width: number; height: number; tilt?: number };
// One page at a time: the author, the contents, a chapter (board AuthorPage3, phone).
type Page = { kind: "title" } | { kind: "contents" } | { kind: "chapter"; number: number };

function reduced(): boolean {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function px(value: number) {
  return `${value}px`;
}

function boxFrame(rect: Rect, lift = 0): Keyframe {
  return {
    left: px(rect.x),
    top: px(rect.y - lift),
    width: px(rect.width),
    height: px(rect.height),
    rotate: `${rect.tilt ?? 0}deg`,
  };
}

// A book still flying home when another is tapped fades over the next one's lift instead of vanishing in a frame.
const GHOST_MS = 220;
// What the flight animates; the ghost keeps each at the value it had when the tap landed.
const HELD = ["left", "top", "width", "height", "rotate", "transform", "opacity", "visibility"] as const;

/** Tapped while the last book is still flying home, the next one replaces it at once (ShelfPage): this leaves a still
 *  copy of the leaving book exactly where it was, under the new one's lift, and fades it out. */
export function fadeLeavingBook(): void {
  const leaving = document.querySelector<HTMLElement>(".phone-reader[data-leaving]");
  if (!leaving?.animate) return;
  const moving = new Set(
    leaving.getAnimations?.({ subtree: true }).map((a) => (a.effect as KeyframeEffect)?.target),
  );
  const ghost = leaving.cloneNode(true) as HTMLElement;
  const originals = [leaving, ...leaving.querySelectorAll<HTMLElement>("*")];
  const copies = [ghost, ...ghost.querySelectorAll<HTMLElement>("*")];
  originals.forEach((element, index) => {
    const copy = copies[index];
    if (!moving.has(element) || !copy?.style) return;
    const now = getComputedStyle(element);
    for (const property of HELD) copy.style.setProperty(property, now.getPropertyValue(property));
  });
  for (const element of copies) element.removeAttribute("id");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  document.body.append(ghost);
  // The fade's clock starts once the next book's route has rendered and painted (a frame to render, one to paint);
  // started at once it spent most of itself during that render, and showed as a one-frame drop.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: GHOST_MS,
        easing: "ease-out",
        fill: "forwards",
      });
      fade.finished.then(
        () => ghost.remove(),
        () => ghost.remove(),
      );
    }),
  );
}

export function PhoneReader({ bookId, card, origin, onDismiss: dismiss, onNavigate, chapter }: ReaderProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // A book closing lets the shelf take taps, so another book can open before this one is home: once it has been
  // replaced it must not close the page the member is on now.
  const gone = useRef(false);
  useEffect(() => {
    // Set again on mount: React's development double mount runs the cleanup once before the reader is really gone.
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const onDismiss = useCallback(() => {
    if (!gone.current) dismiss();
  }, [dismiss]);
  const track = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const leafBox = useRef<HTMLDivElement>(null);
  const leaf = useRef<HTMLDivElement>(null);
  const leafType = useRef<HTMLSpanElement>(null);
  const tone = useRef<HTMLSpanElement>(null);
  const { book, art, artLoaded, error, missing, ownBook, retry } = useReaderBook(bookId, card?.design);

  // The book pressed in search or the hero (data-reader-source) is the reader's until it closes: then its ribbon
  // comes back (Bookmarks.css). Only that book: a book tapped while this one flies home is the next reader's.
  const [source] = useState(() => document.querySelector("[data-reader-source]"));
  useEffect(() => {
    source?.setAttribute("data-reader-source", "");
    return () => {
      source?.removeAttribute("data-reader-source");
      putBack(source?.closest<HTMLElement>(".sh-book") ?? null);
    };
  }, [source]);

  // The cover in flight, from its place on the shelf to the page or back. Only with somewhere to come from.
  const [flight, setFlight] = useState<{ from: Rect; to: Rect; lift: number } | null>(null);
  const [index, setIndex] = useState(0);
  // A visitor asked to check out: Join opens over the book, which stays under the scrim.
  const [joining, setJoining] = useState(false);
  const indexRef = useRef(0);
  indexRef.current = index;

  const title =
    book?.title ??
    card?.title ??
    (missing ? "Book unavailable" : error ? "Couldn’t open this book" : "Opening book");
  const author = book?.author_name ?? card?.author_name;
  // The name's label where it blends into the paint, as the shelf book has it (ui/art/nameLabel.ts).
  const nameLabel = useNameLabel(art, book?.title ?? card?.title ?? "", author ?? "");
  const chapters = book?.chapters ?? [];
  const pages: Page[] =
    book && !missing
      ? [
          { kind: "title" },
          { kind: "contents" },
          ...chapters.map((_, at) => ({ kind: "chapter" as const, number: at + 1 })),
        ]
      : [{ kind: "title" }];
  const count = pages.length;
  const countRef = useRef(count);
  countRef.current = count;
  // Opened at a quoted chapter: its page (after the title page and the contents), under the cover as it opens.
  useStartChapter(
    chapter,
    book?.chapters,
    useCallback((at: number) => setIndex(at + 2), []),
  );

  // Whole: the pages and the right button are known (or nothing more is coming).
  const whole = artLoaded && (missing || Boolean(error) || (book !== null && ownBook !== null));
  const ready = useRef(whole);
  ready.current = whole;
  const held = useRef<Animation[]>([]);
  useEffect(() => {
    const go = () => {
      for (const animation of held.current) if (animation.playState === "paused") animation.play();
      held.current = [];
    };
    if (whole) {
      go();
      return;
    }
    const timer = setTimeout(go, HOLD_MS);
    return () => clearTimeout(timer);
  }, [whole]);

  /** The book's place on the shelf now (it kept its room, hidden, while the book was out), else where it came from. */
  const slot = useCallback((): Rect | null => {
    const shelfBook = document.querySelector<HTMLElement>(".book[data-out]");
    const inFan = origin?.tilt === undefined ? null : fanBook(source);
    if (!shelfBook && inFan) return fanPlace(inFan);
    const place = shelfBook?.getBoundingClientRect() ?? origin;
    if (!place?.width) return null;
    return { x: place.x, y: place.y, width: place.width, height: place.height };
  }, [origin, source]);

  const pageRect = useCallback((): Rect => {
    const box = dialog.current?.getBoundingClientRect();
    return { x: 0, y: 0, width: box?.width || window.innerWidth, height: box?.height || window.innerHeight };
  }, []);

  // ---------- Open ----------
  // biome-ignore lint/correctness/useExhaustiveDependencies: it opens once
  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const opener = document.activeElement as HTMLElement | null;
    const openedByKeys = usingKeys();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    modal.showModal();
    // The book itself takes focus, not its × (a ring on × when a book opens from a link; QC must-fix C).
    modal.focus({ preventScroll: true });
    const from = origin?.width ? origin : null;
    if (from && !reduced()) setFlight({ from, to: pageRect(), lift: 8 });
    else modal.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: "ease-out" });
    return () => {
      modal.close();
      root.style.overflow = before;
      returnFocus(opener, openedByKeys);
    };
  }, []);

  // The flight itself, run once its cover is in place: the open (to the page, then the swing) or the way home.
  const closing = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each flight runs once, when it starts
  useLayoutEffect(() => {
    const box = leafBox.current;
    const face = leaf.current;
    const type = leafType.current;
    if (!flight || !box || !face || !type) return;
    if (typeof box.animate !== "function") {
      // Nowhere to animate (no Web Animations): the book is simply open, or simply closed.
      if (closing.current) onDismiss();
      else setFlight(null);
      return;
    }
    // The lettering is drawn at the shelf book's size, so it scales from that.
    const base = closing.current ? flight.to : flight.from;
    const scale = (rect: Rect) => `scale(${rect.width / base.width})`;
    const running: Animation[] = [];
    if (!closing.current) {
      const grown = LIFT_MS + GROW_MS;
      const lifted = LIFT_MS / grown;
      running.push(
        box.animate(
          [
            { ...boxFrame(flight.from), easing: "ease-out" },
            { ...boxFrame(flight.from, flight.lift), offset: lifted, easing: GROW_EASE },
            boxFrame(flight.to),
          ],
          { duration: grown, fill: "both" },
        ),
        type.animate(
          [
            { transform: scale(flight.from), easing: "ease-out" },
            { transform: scale(flight.from), offset: lifted, easing: GROW_EASE },
            { transform: scale(flight.to) },
          ],
          { duration: grown, fill: "both" },
        ),
        face.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(-100deg)" }], {
          duration: SWING_MS,
          delay: grown - OVERLAP_MS,
          easing: SWING_EASE,
          fill: "both",
        }),
        ...(tone.current
          ? [
              tone.current.animate([{ opacity: 0 }, { opacity: 0.7 }], {
                duration: SWING_MS,
                delay: grown - OVERLAP_MS,
                easing: SWING_EASE,
                fill: "both",
              }),
            ]
          : []),
        ...(shade.current
          ? [
              shade.current.animate([{ opacity: 0 }, { opacity: 1 }], {
                duration: GROW_MS,
                delay: LIFT_MS,
                easing: GROW_EASE,
                fill: "backwards",
              }),
            ]
          : []),
        // From a 3D book, the art starts cropped as its front shows it and eases out to the whole cover as it grows.
        ...artCrop(face, grown, lifted),
        // The pages are there, unseen, from the moment the cover is exactly their size.
        ...(room.current
          ? [room.current.animate([{ visibility: "hidden" }, { visibility: "hidden" }], { duration: grown })]
          : []),
      );
      // The top row and the button come in over the swing's last 200ms.
      for (const chrome of dialog.current?.querySelectorAll<HTMLElement>(".pr-top, .pr-ask") ?? [])
        running.push(
          chrome.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: CHROME_MS,
            delay: grown - OVERLAP_MS + SWING_MS - CHROME_MS,
            easing: "ease-out",
            fill: "backwards",
          }),
        );
      // Out of search's fan: the copy fades in over the book, whose place is then empty until it is back.
      if (flight.from.tilt !== undefined) {
        const fade = box.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: FAN_FADE_MS,
          easing: "ease-out",
        });
        running.push(fade);
        fade.finished.then(
          () => takeOut(fanBook(source)),
          () => undefined,
        );
      }
      const last = running[2];
      last?.finished.then(
        () => setFlight(null),
        () => undefined,
      );
      if (!ready.current) {
        // Until the pages are whole, the cover waits lifted in its place, never longer than HOLD_MS.
        for (const animation of running) animation.pause();
        held.current = running;
      }
    } else {
      // Home: the opening run backwards. The top row and the button go first, the leaf swings shut over the page,
      // and the closed cover reshapes and flies home to its slot while the shelf comes back.
      const ease = "cubic-bezier(.3,0,.2,1)";
      const total = SHUT_MS - OVERLAP_MS + HOME_MS;
      const shut = (SHUT_MS - OVERLAP_MS) / total;
      for (const chrome of dialog.current?.querySelectorAll<HTMLElement>(".pr-top, .pr-ask") ?? [])
        chrome.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: CHROME_OUT_MS,
          easing: "ease-in",
          fill: "both",
        });
      running.push(
        box.animate(
          [
            boxFrame(flight.from),
            { ...boxFrame(flight.from), offset: shut, easing: ease },
            boxFrame(flight.to),
          ],
          {
            duration: total,
            fill: "both",
          },
        ),
        type.animate(
          [
            { transform: scale(flight.from) },
            { transform: scale(flight.from), offset: shut, easing: ease },
            { transform: scale(flight.to) },
          ],
          { duration: total, fill: "both" },
        ),
        face.animate([{ transform: "rotateY(-100deg)" }, { transform: "rotateY(0deg)" }], {
          duration: SHUT_MS,
          easing: SWING_EASE,
          fill: "both",
        }),
        ...(tone.current
          ? [
              tone.current.animate([{ opacity: 0.7 }, { opacity: 0 }], {
                duration: SHUT_MS,
                easing: SWING_EASE,
                fill: "both",
              }),
            ]
          : []),
        // The pages stay under the leaf until it has shut over them, then go at once, so the shelf fades back in
        // under the flying cover. (Visibility animated from visible to hidden stays visible until the very end.)
        ...(room.current
          ? [
              room.current.animate([{ visibility: "hidden" }, { visibility: "hidden" }], {
                delay: SHUT_MS,
                duration: total - SHUT_MS,
                fill: "forwards",
              }),
            ]
          : []),
        ...(shade.current
          ? [
              shade.current.animate(
                [
                  { opacity: getComputedStyle(shade.current).opacity },
                  { opacity: getComputedStyle(shade.current).opacity, offset: shut, easing: ease },
                  { opacity: 0 },
                ],
                { duration: total, fill: "both" },
              ),
            ]
          : []),
      );
      if (flight.to.tilt !== undefined) {
        const wait = total - FAN_FADE_MS;
        running.push(
          box.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: FAN_FADE_MS,
            delay: wait,
            easing: "ease-in",
            fill: "forwards",
          }),
        );
        setTimeout(() => putBack(fanBook(source)), wait);
      }
      const home = () => {
        const shelfBook = document.querySelector<HTMLElement>(".book[data-out]");
        if (shelfBook) delete shelfBook.dataset.returning;
        onDismiss();
      };
      running[0]?.finished.then(home, home);
    }
  }, [flight]);

  function close(pulled = 0) {
    if (closing.current) return;
    const home = slot();
    closing.current = true;
    // From here the book is only leaving: the shelf takes the next tap at once. A modal dialog would keep the shelf
    // inert, and iOS drops a tap that lands on a page still moving under the finger.
    const modal = dialog.current;
    if (modal?.open) {
      modal.close();
      modal.show();
    }
    if (modal) modal.dataset.leaving = "true";
    if (!home || reduced()) {
      const fade = dialog.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], {
        duration: FADE_MS,
        easing: "ease-in",
        fill: "both",
      });
      if (fade) fade.finished.then(onDismiss, onDismiss);
      else onDismiss();
      return;
    }
    const shelfBook = document.querySelector<HTMLElement>(".book[data-out]");
    if (shelfBook) shelfBook.dataset.returning = "true";
    const page = pageRect();
    // The opening is over, or is cut short here: either way the cover starts from the page.
    for (const animation of dialog.current?.getAnimations?.({ subtree: true }) ?? []) animation.cancel();
    held.current = [];
    setFlight({ from: { ...page, y: pulled }, to: home, lift: 0 });
  }

  // ---------- Turning ----------
  const turnTo = useCallback((to: number, ms = TURN_MS) => {
    const strip = track.current;
    const next = Math.max(0, Math.min(to, countRef.current - 1));
    if (strip) {
      const quiet = reduced();
      strip.style.transition = quiet ? "none" : `transform ${ms}ms ${ms === TURN_MS ? "ease-out" : "ease"}`;
      strip.style.transform = `translate3d(${-100 * next}%, 0, 0)`;
      delete strip.dataset.moving;
      if (quiet && next !== indexRef.current)
        strip.children[next]?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS });
    }
    if (next !== indexRef.current) {
      setIndex(next);
      // The new page's heading, for a screen reader; never with a ring or a scroll.
      requestAnimationFrame(() =>
        track.current?.children[next]
          ?.querySelector<HTMLElement>("[data-page-heading]")
          ?.focus({ preventScroll: true }),
      );
    }
  }, []);

  // The finger: sideways drags the pages 1:1, down from a page's top pulls the book to close, anything else scrolls.
  useEffect(() => {
    const strip = track.current;
    if (!strip) return;
    let start: { x: number; y: number; at: number; top: number } | null = null;
    let axis: "x" | "y" | "pull" | null = null;
    let last = { x: 0, at: 0, v: 0 };
    let dx = 0;
    let dy = 0;
    const width = () => strip.clientWidth || window.innerWidth;
    const pull = (by: number, settle: boolean) => {
      const card = room.current;
      const behind = shade.current;
      if (!card || !behind) return;
      const ease = settle ? `${SPRING_MS}ms ease` : "0s";
      card.style.transition = `translate ${ease}, scale ${ease}`;
      behind.style.transition = `opacity ${ease}`;
      card.toggleAttribute("data-pulled", by > 0);
      card.style.translate = by ? `0 ${by}px` : "";
      card.style.scale = by ? String(1 - Math.min(by, 400) / 1600) : "";
      behind.style.opacity = by ? String(1 - Math.min(by, 300) / 500) : "";
    };
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || event.touches.length > 1 || closing.current) {
        start = null;
        return;
      }
      const page = strip.children[indexRef.current] as HTMLElement | undefined;
      start = { x: touch.clientX, y: touch.clientY, at: event.timeStamp, top: page?.scrollTop ?? 0 };
      last = { x: touch.clientX, at: event.timeStamp, v: 0 };
      axis = null;
      dx = 0;
      dy = 0;
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      dx = touch.clientX - start.x;
      dy = touch.clientY - start.y;
      if (!axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        axis = Math.abs(dx) > Math.abs(dy) ? "x" : dy > 0 && start.top <= 0 ? "pull" : "y";
        strip.style.transition = "none";
        if (axis === "x") strip.dataset.moving = "true";
      }
      if (axis === "y") return;
      event.preventDefault();
      if (axis === "x") {
        const at = indexRef.current;
        // Past the first or last page the page gives a little, and no more.
        const edge = (at === 0 && dx > 0) || (at === countRef.current - 1 && dx < 0);
        const shift = edge ? dx / 3 : dx;
        strip.style.transform = `translate3d(calc(${-100 * at}% + ${shift}px), 0, 0)`;
        const elapsed = event.timeStamp - last.at;
        if (elapsed > 0)
          last = { x: touch.clientX, at: event.timeStamp, v: (touch.clientX - last.x) / elapsed };
      } else {
        // The whole page comes away as a card, a little smaller, and the shelf shows through behind it.
        pull(Math.max(0, dy), false);
      }
    };
    const onEnd = () => {
      if (!start) return;
      const at = indexRef.current;
      if (axis === "x") {
        const fast = Math.abs(last.v) > FLICK && Math.sign(last.v) === Math.sign(dx);
        const far = Math.abs(dx) > width() * TURN_SHARE;
        const to = far || fast ? at + (dx < 0 ? 1 : -1) : at;
        const turns = to !== at && to >= 0 && to < countRef.current;
        turnTo(turns ? to : at, turns ? TURN_MS : SPRING_MS);
      } else if (axis === "pull") {
        if (dy > PULL_CLOSE) close(dy);
        else pull(0, true);
      }
      start = null;
      axis = null;
    };
    strip.addEventListener("touchstart", onStart, { passive: true });
    strip.addEventListener("touchmove", onMove, { passive: false });
    strip.addEventListener("touchend", onEnd);
    strip.addEventListener("touchcancel", onEnd);
    return () => {
      strip.removeEventListener("touchstart", onStart);
      strip.removeEventListener("touchmove", onMove);
      strip.removeEventListener("touchend", onEnd);
      strip.removeEventListener("touchcancel", onEnd);
    };
  });

  // ---------- The pages ----------
  const isOwn = Boolean(book && ownBook?.id === book.id);
  const ask =
    !book || missing ? null : isOwn ? (
      <Link to="/my-book" className="button button-secondary" onClick={onNavigate}>
        My book
      </Link>
    ) : !book.can_check_out ? (
      // Unclaimed or a sample: no Ask to check out at all, the Wishlist alone, with its word (Josef, 2026-12-09).
      // A visitor sees neither.
      <BookmarkButton book={book} initially={book.bookmarked} worded />
    ) : (
      <span className="ask-pair">
        <AskButton
          bookId={book.id}
          canCheckOut={book.can_check_out}
          onNavigate={onNavigate}
          onJoin={() => setJoining(true)}
        />
        <BookmarkButton book={book} initially={book.bookmarked} />
      </span>
    );

  // Opening, failed or gone: said where the author would be.
  const state = missing ? (
    <>
      <p role="status">This book isn’t on the shelf anymore.</p>
      <Button variant="secondary" onClick={() => close()}>
        Back to the shelf
      </Button>
    </>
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
  const cwru = (book as { author_cwru?: CwruLine | null } | null)?.author_cwru ?? null;

  function pageContent(page: Page): ReactNode {
    if (page.kind === "title")
      return (
        <>
          <h1 className="pr-hidden" data-page-heading tabIndex={-1}>
            {title}
          </h1>
          <AuthorPlate
            author={author ?? ""}
            cwru={cwru}
            summary={book?.blurb}
            topics={book?.ask_me_about ?? []}
            state={state}
            withSun={false}
          />
          {!state && book && !book.can_check_out && book.source_note && (
            <SourceNote sources={book.source_note} />
          )}
          {/* The sun runs edge to edge across the foot, under the button. */}
          {!state && (
            <div className="pr-sun">
              <Sun />
            </div>
          )}
        </>
      );
    if (page.kind === "contents")
      return (
        <>
          <div className="pr-words">
            <h2 className="pr-book-title" data-page-heading tabIndex={-1}>
              {title}
            </h2>
            <Contents chapters={chapters} onOpen={(chapter) => turnTo(chapter + 1)} />
          </div>
          <Scene src={art.page} whole />
        </>
      );
    const chapter = chapters[page.number - 1];
    if (!chapter) return null;
    return (
      <article aria-label={chapter.title}>
        <p className="pr-chapter-k">Chapter {page.number}</p>
        <h2 className="pr-chapter-title" data-page-heading tabIndex={-1}>
          {chapter.title}
        </h2>
        {chapter.text && <ChapterText text={chapter.text} />}
      </article>
    );
  }

  function pageName(page: Page) {
    if (page.kind === "title") return "The author";
    if (page.kind === "contents") return "Contents";
    return `Chapter ${page.number}`;
  }

  const lettering = flight && (
    <div className="pr-leaf-box" ref={leafBox} aria-hidden="true">
      <div className="pr-leaf" ref={leaf} style={coverInk(art)}>
        <ArtImage className="pr-leaf-art" src={art.cover} />
        {/* The lettering at the shelf book's own size and breaks, scaled with the cover's width as it grows. */}
        <span
          className="book pr-leaf-type"
          ref={leafType}
          style={{ "--bs": (closing.current ? flight.to : flight.from).width / 176 } as CSSProperties}
        >
          <span className="book-cover" data-name-label={nameLabel !== null || undefined}>
            <CoverTitle title={book?.title ?? card?.title ?? ""} />
            <span
              className="book-author"
              style={nameLabel === null ? undefined : { width: `calc(${nameLabel}px * var(--bs, 1))` }}
            >
              {author}
            </span>
          </span>
        </span>
        <span className="pr-leaf-tone" ref={tone} />
      </div>
    </div>
  );

  return createPortal(
    <dialog
      ref={dialog}
      className="phone-reader"
      tabIndex={-1}
      style={pageInk(art)}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          turnTo(indexRef.current + 1);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          turnTo(indexRef.current - 1);
        }
      }}
    >
      <div className="pr-shade" ref={shade} aria-hidden="true" />
      <div className="pr-room" ref={room}>
        <header className="pr-top">
          <button type="button" className="pr-close" aria-label="Close the book" onClick={() => close()}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
          <span className="pr-marks" aria-hidden="true">
            {pages.map((page, at) => (
              <i key={pageName(page)} data-current={at === index || undefined} />
            ))}
          </span>
          <span className="pr-said" aria-live="polite">
            {count > 1 ? `${pageName(pages[index] ?? { kind: "title" })}, page ${index + 1} of ${count}` : ""}
          </span>
          {count > 1 && (
            <button
              type="button"
              className="pr-contents"
              aria-current={index === 1 ? "page" : undefined}
              onClick={() => turnTo(1)}
            >
              Contents
            </button>
          )}
        </header>
        <div className="pr-track" ref={track} style={{ transform: `translate3d(${-100 * index}%, 0, 0)` }}>
          {pages.map((page, at) => (
            <section
              key={pageName(page)}
              className={`pr-page pr-page-${page.kind}`}
              aria-label={pageName(page)}
              aria-hidden={at !== index || undefined}
              inert={at !== index || undefined}
            >
              {pageContent(page)}
            </section>
          ))}
        </div>
        {ask && <div className="pr-ask">{ask}</div>}
      </div>
      {joining && book && <JoinSheet book={book} onClose={() => setJoining(false)} />}
      {lettering}
    </dialog>,
    document.body,
  );
}

/** The flying cover's art, from the crop a 3D book's front shows (coverCrop.ts) to the whole cover, as it grows. */
function artCrop(face: HTMLElement, grown: number, lifted: number): Animation[] {
  const art = face.querySelector<HTMLElement>(".pr-leaf-art");
  const crop = art ? cropLike(face, art, document.querySelector("[data-reader-source]")) : null;
  if (!art || !crop) return [];
  art.style.transformOrigin = "0 0";
  return [
    art.animate(
      [
        { transform: crop, easing: "ease-out" },
        { transform: crop, offset: lifted, easing: GROW_EASE },
        { transform: "none" },
      ],
      { duration: grown, fill: "both" },
    ),
  ];
}
