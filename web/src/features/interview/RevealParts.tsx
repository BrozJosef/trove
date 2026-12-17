import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArtImage } from "../../ui/art/ArtImage";
import { type BookArt, coverInk } from "../../ui/art/bookArt";
import "./IntroBook.css";
import "../book/studio/Book3D.css";
import "./RevealParts.css";
import { CoverTitle } from "../../ui/CoverTitle";

// After the reveal (StartReveal, approved by Josef 2026-11-23/24): the chosen book open while it's written. The review
// is My book's own book (book/ReviewOwnBook.tsx).

// ---------- The chosen book, open while it's written ----------

/** Where the opening starts: the closed cover, as big and where the book on screen was (the reveal's book). */
export type OpeningFrom = { x: number; y: number; width: number; height: number };

/** A white cover with the title and the member's name, for a book that has no watercolour. */
function WhiteBook({ title, author }: { title: string; author: string }) {
  return (
    <span className="rv-cover">
      <span className="rv-title">{title}</span>
      <span className="rv-author">{author}</span>
    </span>
  );
}

/** The open book as the shelf's reader draws it: board, spine, page edge and two pages. */
export function OpenBook({
  left,
  right,
  label,
  opening,
}: {
  left: ReactNode;
  right: ReactNode;
  label: string;
  /** The chosen book arrives closed and opens (StartReveal, Writing): its cover swings open about the spine. With
   *  `art`, the cover is the book's watercolour; with `from`, it starts exactly over that box. */
  opening?: { title: string; author: string; art?: BookArt; from?: OpeningFrom | null } | null;
}) {
  const book = useRef<HTMLDivElement>(null);
  const from = opening?.from ?? null;
  // The reader's opening, aimed (BookReader's aim): the closed book is the board's right half, so the whole book starts
  // moved and scaled about its centre until that half is exactly `from`.
  // biome-ignore lint/correctness/useExhaustiveDependencies: aimed once, as it opens
  useLayoutEffect(() => {
    const element = book.current;
    if (!element || !from?.width) return;
    // Measured at rest, not part-way through its own opening.
    element.style.animation = "none";
    const whole = element.getBoundingClientRect();
    element.style.animation = "";
    if (!whole.width) return;
    // The book may be drawn scaled (the review's spread, fitted to the window): the screen's measures below are all
    // taken at that scale, and the move is given in the book's own.
    const drawn = whole.width / (element.offsetWidth || whole.width);
    // The board is 6px in from the book's sides and 8px from its head and foot (IntroBook.css).
    const cover = { width: whole.width / 2 - 6 * drawn, height: whole.height - 16 * drawn };
    const sx = from.width / cover.width;
    const sy = from.height / cover.height;
    const x = from.x + from.width / 2 - (whole.left + whole.width / 2) - (sx * cover.width) / 2;
    const y = from.y + from.height / 2 - (whole.top + whole.height / 2);
    element.style.setProperty("--from-x", `${x / drawn}px`);
    element.style.setProperty("--from-y", `${y / drawn}px`);
    element.style.setProperty("--from-sx", String(sx));
    element.style.setProperty("--from-sy", String(sy));
    element.style.setProperty("--from-drawn", String(drawn));
  }, []);
  return (
    <div
      ref={book}
      className="ib-book rv-open"
      data-opening={opening ? true : undefined}
      data-aimed={from?.width ? true : undefined}
    >
      <span className="ib-edge" aria-hidden="true" />
      {/* The title page is the cover's inside: it swings over from the right as the cover opens. */}
      <div className="rv-leaf">
        <section className="ib-page ib-left" aria-label={`${label}: title page`}>
          {left}
        </section>
        {opening && (
          <span className="rv-leaf-cover" aria-hidden="true">
            {opening.art && from?.width ? (
              <span className="rv-leaf-art">
                {/* The reveal's front as it was: Book3D's own markup and measures. */}
                <span className="b3" style={{ "--k": from.width / 340 } as CSSProperties}>
                  <span className="b3-face b3-front">
                    <span className="book">
                      <span className="book-cover" style={coverInk(opening.art)}>
                        <ArtImage className="book-art" src={opening.art.cover} />
                        <span className="b3-titles">
                          <CoverTitle title={opening.title} />
                        </span>
                        <span className="book-author">{opening.author}</span>
                      </span>
                    </span>
                  </span>
                </span>
              </span>
            ) : opening.art ? (
              <span className="rv-leaf-art">
                <span className="book">
                  <span className="book-cover" style={coverInk(opening.art)}>
                    <ArtImage className="book-art" src={opening.art.cover} />
                    <CoverTitle title={opening.title} />
                    <span className="book-author">{opening.author}</span>
                  </span>
                </span>
              </span>
            ) : (
              <WhiteBook title={opening.title} author={opening.author} />
            )}
          </span>
        )}
      </div>
      <section className="ib-page ib-right" aria-label={`${label}: pages`}>
        {right}
      </section>
    </div>
  );
}

export function WritingBook({
  title,
  author,
  places = 4,
  opening,
}: {
  title: string | null;
  author: string;
  places?: number;
  /** Arriving straight from the pick: the book comes forward closed and opens. */
  opening?: boolean;
}) {
  return (
    <OpenBook
      label="Your book, being written"
      opening={opening && title ? { title, author } : null}
      left={
        <div className="rv-titlepage">
          {title ? <h2 className="rv-booktitle">{title}</h2> : <span className="ib-bar rv-titlebar" />}
          <p className="rv-by">by {author}</p>
        </div>
      }
      right={
        <div>
          <div className="ib-head ib-head-right">
            <span className="rv-tabs" aria-hidden="true">
              <span aria-current="page">Contents</span>
              {Array.from({ length: places }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the book's fixed, empty pages
                <span key={index}>{index + 1}</span>
              ))}
            </span>
          </div>
          <h2 className="ib-pname">Contents</h2>
          <ol className="ib-places" aria-hidden="true">
            {Array.from({ length: places }, (_, index) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: the contents' fixed, empty places
                key={index}
                data-drawn
                style={{ "--w": `${[78, 64, 86, 70][index % 4]}%` } as CSSProperties}
              >
                <b>{index + 1}</b>
                <span>
                  <span className="ib-bar" />
                  <span className="ib-bar ib-bar-s" />
                </span>
              </li>
            ))}
          </ol>
        </div>
      }
    />
  );
}

// ---------- A field of a book being edited (OwnBook) ----------

const SAVE_AFTER_MS = 700;

/** A field that saves itself a moment after the member stops typing, and when they leave it. */
export function AutoField({
  label,
  value,
  onSave,
  track,
  className,
  long,
  grow,
  shown,
  max,
  countFrom,
  onProblem,
}: {
  label: string;
  value: string;
  onSave: (text: string) => Promise<void>;
  /** Hands each save to the book, so shelving or removing waits for it. */
  track: (save: Promise<void>) => void;
  className?: string;
  long?: boolean;
  /** Grows with what's written, so the page scrolls rather than a box inside it (My book, both widths). */
  grow?: boolean;
  /** The label shown above the field rather than only read out. */
  shown?: boolean;
  /** The most characters it takes; with `countFrom`, a count shows from that many on ("290 / 300"). */
  max?: number;
  countFrom?: number;
  /** Told when a save fails, with a way to try it again, and when there's nothing left unsaved. */
  onProblem?: (problem: string | null, retry: () => void) => void;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const problemId = useId();
  const [text, setText] = useState(value);
  const [problem, setShownProblem] = useState<string | null>(null);
  const told = useRef(onProblem);
  told.current = onProblem;
  const typed = useRef(value);
  typed.current = text;
  const failing = useRef(false);
  const retry = useRef(() => {});
  const setProblem = (next: string | null) => {
    failing.current = next !== null;
    setShownProblem(next);
    told.current?.(next, () => retry.current());
  };
  const saved = useRef(value);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Saves go one after another, so an older reply can never land after a newer one.
  const chain = useRef<Promise<void>>(Promise.resolve());
  const inFlight = useRef(0);
  const live = useRef(true);
  // The book changing elsewhere (a removal, another field) shows here, unless the member is typing in it or
  // its own save is still on its way.
  useEffect(() => {
    if (!focused.current && inFlight.current === 0) {
      setText(value);
      saved.current = value;
    }
  }, [value]);
  const save = (now: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const trimmed = now.trim();
    if (!trimmed) return;
    if (trimmed === saved.current.trim()) {
      // Back to what's saved: nothing left to fail.
      if (live.current && failing.current && inFlight.current === 0) setProblem(null);
      return;
    }
    inFlight.current += 1;
    const done = chain.current.then(async () => {
      try {
        await onSave(trimmed);
        saved.current = trimmed;
        if (live.current) setProblem(null);
      } catch (reason) {
        // Said here, or, once the field has gone (another tab), by the book.
        const message = reason instanceof Error ? reason.message : "That didn’t save. Try again.";
        if (live.current) setProblem(message);
        else throw reason;
      } finally {
        inFlight.current -= 1;
      }
    });
    chain.current = done.catch(() => undefined);
    track(done);
  };
  retry.current = () => save(typed.current);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      // Gone before the pause was over, or with a save that failed: sent (again) now rather than dropped.
      const unsaved = timer.current !== null || failing.current;
      if (failing.current) told.current?.(null, () => {});
      failing.current = false;
      if (unsaved) retry.current();
    };
  }, []);
  // Its height is its text's, measured again as the text or the field's width changes (Safari has no field-sizing).
  // biome-ignore lint/correctness/useExhaustiveDependencies: measures again for each change of text
  useLayoutEffect(() => {
    const box = field.current;
    if (grow && box) fitText(box);
  }, [grow, text]);
  useEffect(() => {
    const box = field.current;
    if (!grow || !box || typeof ResizeObserver === "undefined") return;
    let width = box.clientWidth;
    const watch = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      fitText(box);
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, [grow]);
  return (
    <div
      className={`rv-field${className ? ` ${className}` : ""}`}
      data-long={(long && !grow) || undefined}
      data-grow={grow || undefined}
    >
      <label htmlFor={id} className={shown ? "rv-label" : "iv-visually-hidden"}>
        {label}
      </label>
      <textarea
        ref={field}
        id={id}
        className="rv-fld"
        value={text}
        rows={1}
        maxLength={max}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? problemId : undefined}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          // An emptied field isn't saved, so it shows what is.
          if (!text.trim()) {
            setText(saved.current);
            if (failing.current) setProblem(null);
            return;
          }
          save(text);
        }}
        onChange={(event) => {
          const now = event.target.value;
          setText(now);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => save(now), SAVE_AFTER_MS);
        }}
      />
      {max !== undefined && countFrom !== undefined && text.length >= countFrom && (
        <span className="rv-count" aria-hidden="true">
          {text.length} / {max}
        </span>
      )}
      {problem && (
        <p id={problemId} className="message message-error rv-problem" role="alert">
          <span>!</span>
          <span>{problem}</span>
        </p>
      )}
    </div>
  );
}

/** Sets a growing field's height to its text's, keeping the page where it is while it does. */
function fitText(box: HTMLTextAreaElement) {
  const scroller = document.scrollingElement;
  const top = scroller?.scrollTop ?? 0;
  box.style.height = "auto";
  box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
  if (scroller && scroller.scrollTop !== top) scroller.scrollTop = top;
}
