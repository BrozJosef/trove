import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLibrarianAway } from "../../../api/status";
import { artFor, loadArt } from "../../../ui/art/bookArt";
import { afterFirstScreen } from "../../../ui/Loading";
import { Spectacles } from "../../../ui/Spectacles";
import { useNarrow } from "../../../ui/useNarrow";
import { reducedMotion } from "../../interview/librarian/pen";
import type { BookCard, BookOrigin } from "../BookReader";
import { BookReader } from "../BookReader";
import { loadBook } from "../bookPreload";
import { fanBook, fanPlace } from "./fan";
import { glide } from "./glide";
import { settleFlat, unsettle } from "./HeroBook";
import { Prompt } from "./Prompt";
import { forgetCatalog, loadCatalog, useCatalog } from "./useCatalog";
import { MAX_NEED, useLibrarianSearch } from "./useLibrarianSearch";
import { VisitorWheel } from "./VisitorWheel";
import { WheelSearch } from "./WheelSearch";
import "./LibrarianSearch.css";

// Search with the Librarian (docs/design/system.md, "Build handoff: Librarian search", and round 2). The header's own
// field becomes the search bar; everything under the header is round 2's (WheelSearch): the wheel re-ranked on every
// key, the Librarian's question or pick, and the book up top with its row, on a phone at the phone's own sizes.

/** Search and the page dissolve into each other in this time (Josef 2026-12-08); the field's glide takes twice it
 *  (glide.ts). Matches `--search-dissolve`'s 220ms in LibrarianSearch.css. */
const DISSOLVE_MS = 220;
/** The book up top settles flat before it opens: the reader's closed book is flat, with no spine to show at the
 *  hero's yaw, so the flight starts from the hero's own flat face, straight on (Josef 2026-12-08). */
/** Past the hour's Librarian calls (a default until Josef decides the wording). */
const RESTING_LINE = "I’ll be back in a few minutes. The books still move as you type.";
/** Round 2 (wide screens): the Librarian is asked on Enter or after 1s with no key. */
const ROUND_2_ASK_MS = 1000;

/** `chapter`: the quoted chapter, where the reader opens. */
type Opened = { card: BookCard; origin: BookOrigin; chapter?: string };

function Magnifier() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function originOf(element: HTMLElement): BookOrigin {
  const inFan = fanBook(element);
  if (inFan) return fanPlace(inFan);
  const box = element.getBoundingClientRect();
  return { x: box.x, y: box.y, width: box.width, height: box.height };
}

export function LibrarianSearch({
  triggerRef,
  open,
  onOpenChange,
  startQuery,
  visitor = false,
  onJoin,
}: {
  triggerRef: RefObject<HTMLInputElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  startQuery?: string;
  /** Signed out: the same search as a member's, a few Librarian answers a day (Josef, 2026-12-14). Once they are
   *  spent, the next search is the visitor's line and Join while the Librarian browses (VisitorWheel), and the words
   *  typed carry into joining. */
  visitor?: boolean;
  /** A visitor's Join, or Enter: with the words typed so far. */
  onJoin?: (words: string) => void;
}) {
  const narrow = useNarrow();
  // Round 2 on a wide screen asks the Librarian on Enter or a 1s pause (system.md, round 2, 1.4).
  const search = useLibrarianSearch({ askAfter: ROUND_2_ASK_MS, visitor });
  // A visitor whose searches are spent: the line and Join, with the books they had still where they were until now.
  const joining = visitor && search.spent;
  const fieldMark = useRef<HTMLSpanElement>(null);
  const catalog = useCatalog(open);
  const librarianAway = useLibrarianAway(open && !joining);
  const words = search.text;
  const field = useRef<HTMLLabelElement>(null);
  const from = useRef<DOMRect | null>(null);
  const [keyboard, setKeyboard] = useState(0);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [clipped, setClipped] = useState(false);
  // The hero's settle to flat, kept to turn it back to its rest once the book closes.
  const settled = useRef<Animation | null>(null);

  function openBook(card: BookCard, element: HTMLElement, chapter?: string) {
    // The book pressed, for the book screen to start from exactly as it is drawn (BookReader.tsx).
    const source =
      element.closest(".sh-hero-book")?.querySelector(".b3-front .book") ?? element.querySelector(".book");
    for (const old of document.querySelectorAll("[data-reader-source]"))
      old.removeAttribute("data-reader-source");
    source?.setAttribute("data-reader-source", "");
    loadBook(card.id);
    loadArt(artFor(card.id, card.design));
    if (settled.current) return;
    const flat = settleFlat(element.closest(".sh-hero-book")?.querySelector(".b3-front") ?? null);
    if (!flat) {
      setOpened({ card, origin: originOf(element), chapter });
      return;
    }
    settled.current = flat;
    flat.finished.then(
      () => setOpened({ card, origin: originOf(element), chapter }),
      () => {
        settled.current = null;
      },
    );
  }

  function closeBook() {
    setOpened(null);
    unsettle(settled.current);
    settled.current = null;
  }
  const { setText, reset } = search;

  // Leaving search (Esc, the ×, the wordmark, a link) dissolves it over the page: what search drew stays a moment,
  // fading, and then the search starts afresh, so the next visit opens empty (Josef 2026-12-08). With reduced
  // motion it goes at once.
  const [lastOpen, setLastOpen] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (lastOpen !== open) {
    setLastOpen(open);
    setLeaving(!open && !reducedMotion());
  }
  const shown = open || leaving;
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(false), DISSOLVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  useLayoutEffect(() => {
    document.body.toggleAttribute("data-search-leaving", leaving);
    return () => document.body.removeAttribute("data-search-leaving");
  }, [leaving]);
  const wasOpen = useRef(false);
  const left = useRef(false);
  useLayoutEffect(() => {
    if (wasOpen.current && !open) left.current = true;
    wasOpen.current = open;
    // Back within the dissolve is still a new visit.
    if (!left.current || (!open && leaving)) return;
    left.current = false;
    reset();
    forgetCatalog();
  }, [open, leaving, reset]);

  // Where the field was before it moves (opening or closing), read before React changes the page.
  const fieldWasOpen = useRef(open);
  if (fieldWasOpen.current !== open) {
    fieldWasOpen.current = open;
    from.current = field.current?.getBoundingClientRect() ?? null;
  }

  // The shelf is read while the browser is idle, so the hand is dealt the moment search opens; but only after the
  // first screen, so on a slow connection it doesn't hold that screen up.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    let live = true;
    let handle: number | undefined;
    afterFirstScreen().then(() => {
      if (live) handle = idle(() => void loadCatalog().catch(() => undefined));
    });
    return () => {
      live = false;
      if (handle !== undefined) cancel(handle);
    };
  }, []);

  // Back from joining through the search's Join panel: the words they typed before joining.
  useEffect(() => {
    if (!startQuery) return;
    left.current = false;
    setText(startQuery);
  }, [startQuery, setText]);

  const close = useCallback(() => {
    onOpenChange(false);
    triggerRef.current?.blur();
  }, [onOpenChange, triggerRef]);

  function join() {
    const kept = search.text;
    close();
    onJoin?.(kept);
  }

  function openSearch() {
    if (open) return;
    openedAt.current = performance.now();
    onOpenChange(true);
  }

  const stopGlide = useRef<(() => void) | null>(null);
  useEffect(() => () => stopGlide.current?.(), []);
  // The field glides and resizes from where it was to its place on the next screen, both ways, as search and the
  // page dissolve (glide.ts: whole pixels each frame, twice the dissolve's time). Not when either place is above the
  // window (the page was scrolled): the header itself is out of sight then.
  // biome-ignore lint/correctness/useExhaustiveDependencies: it runs as search opens or closes; the rest are refs
  useLayoutEffect(() => {
    const element = field.current;
    const before = from.current;
    from.current = null;
    // A glide still under way stops where it ends, so the new one measures the real end place.
    stopGlide.current?.();
    stopGlide.current = null;
    if (!element || !before || reducedMotion()) return;
    const after = element.getBoundingClientRect();
    if (!after.width || !before.width || before.bottom <= 0 || after.bottom <= 0) return;
    // Where its box sits at the start's size: a field in the header's right-aligned row moves as it widens.
    const was = element.style.cssText;
    element.style.width = `${before.width}px`;
    element.style.height = `${before.height}px`;
    const sized = element.getBoundingClientRect();
    element.style.cssText = was;
    if (
      Math.abs(before.left - after.left) < 1 &&
      Math.abs(before.top - after.top) < 1 &&
      Math.abs(before.width - after.width) < 1
    )
      return;
    // How its laid-out place follows its size (right-aligned in the header's row, or centred when open).
    const anchor = {
      left:
        Math.abs(before.width - after.width) < 1
          ? 0
          : (sized.left - after.left) / (before.width - after.width),
      top:
        Math.abs(before.height - after.height) < 1
          ? 0
          : (sized.top - after.top) / (before.height - after.height),
    };
    stopGlide.current = glide(element, before, after, anchor);
  }, [open]);

  // A visitor's phone, once their searches are spent, opens search without the keyboard, so the books and Join are in
  // view; a tap on the field brings it up. The opening tap's click lands on the grown field's label, which would focus the field again: it doesn't.
  const openedAt = useRef(0);
  useEffect(() => {
    const label = field.current;
    if (!joining || !narrow || !label) return;
    const keepKeyboardDown = (event: MouseEvent) => {
      if (event.target !== triggerRef.current && performance.now() - openedAt.current < 600)
        event.preventDefault();
    };
    label.addEventListener("click", keepKeyboardDown);
    return () => label.removeEventListener("click", keepKeyboardDown);
  }, [joining, narrow, triggerRef]);
  // Only as search opens: a visitor typing when their searches run out keeps the keyboard they are using.
  // biome-ignore lint/correctness/useExhaustiveDependencies: as search opens
  useLayoutEffect(() => {
    if (open && joining && narrow) triggerRef.current?.blur();
  }, [open]);

  // A touch keyboard: the books get smaller and rise, so they peek out from behind it (a phone or a tablet).
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    // Zoomed in, the viewport is smaller with no keyboard there.
    const update = () =>
      setKeyboard(
        viewport.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop),
      );
    update();
    // iOS shrinks the visual viewport and then pans it (a scroll, not a resize): both move the keyboard's edge, and
    // a lift measured between them overshoots (QC 2026-12-07).
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [open]);

  // On a phone the page under the search must not scroll: its own height would carry the search's page on into
  // blank paper (QC 2026-12-07, iOS Safari).
  useEffect(() => {
    if (!open || !narrow) return;
    const root = document.documentElement;
    const was = [root.style.overflow, document.body.style.overflow];
    root.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      root.style.overflow = was[0] ?? "";
      document.body.style.overflow = was[1] ?? "";
    };
  }, [open, narrow]);

  // Esc closes search (the question's panel takes Esc first while it is open).
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !opened) {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close, opened]);

  // On a phone the field stays one line once there is a token: the typed words clip from the start.
  const narrowTokens = narrow && search.tokens.length > 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measured as the words, tokens or screen change
  useLayoutEffect(() => {
    const input = triggerRef.current;
    if (!narrowTokens || !input) {
      setClipped(false);
      return;
    }
    setClipped(input.scrollWidth > input.clientWidth + 1);
    // Once the ellipsis is in, the field is narrower: the words' end shows, after the token has folded in.
    input.scrollLeft = input.scrollWidth;
    const frame = requestAnimationFrame(() => {
      input.scrollLeft = input.scrollWidth;
    });
    return () => cancelAnimationFrame(frame);
  }, [narrowTokens, search.text, search.tokens, triggerRef, clipped]);

  // Threads show once a word is complete (a space, or after the Librarian has been asked), never mid-word.
  const asked = useRef(false);
  if (!search.text.trim() && !search.tokens.length) asked.current = false;
  else if (search.phase !== "typing") asked.current = true;
  const chosen = new Set(search.tokens.flatMap((token) => (token.kind === "thread" ? [token.id] : [])));
  const available = open ? search.threads.filter((thread) => !chosen.has(thread.id)) : [];
  // They stay whenever there are some (Josef 2026-12-09: he hardly ever saw them): while the Librarian reads, and
  // after an answer or Esc, over a book up top too: their slot under the field is kept for them (UI Design 2026-12-09,
  // A). They step aside only for the question's panel.
  const threadsOn = available.length > 0 && !search.question && (/\s$/.test(search.text) || asked.current);
  // The last threads shown stay drawn while they fade out.
  const lastThreads = useRef(available);
  if (available.length) lastThreads.current = available;
  if (!shown) lastThreads.current = [];
  const threads = threadsOn ? available : lastThreads.current;

  const threadsNode =
    threads.length > 0 ? (
      <div className="sh-threads" data-hidden={threadsOn ? undefined : true} inert={!threadsOn}>
        <span className="sh-threads-label">Threads</span>
        {threads.map((thread) => (
          <button
            key={thread.id}
            type="button"
            className="sh-thread"
            onClick={() => search.addThread(thread)}
          >
            {thread.label}
          </button>
        ))}
      </div>
    ) : null;

  const showPrompt = open && !words && !search.tokens.length;
  const placeholder = useFittingPlaceholder(triggerRef, open);
  const fieldNode = (
    <label className="search" ref={field} data-open={open || undefined}>
      <Magnifier />
      <span className="search-line" data-one-line={narrowTokens || undefined}>
        {open && clipped && (
          <span className="sh-clip" aria-hidden="true">
            …
          </span>
        )}
        <input
          ref={triggerRef}
          className="search-input"
          type="search"
          // Closed, the field at rest reads only its placeholder; what was typed and answered waits for reopening
          // (UI Design 2026-12-08, drift 8).
          value={open ? words : ""}
          readOnly={!open}
          placeholder={open ? "" : placeholder}
          aria-label={open ? "Ask anything" : "Search books and people"}
          aria-keyshortcuts="/"
          autoComplete="off"
          maxLength={MAX_NEED}
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
          onFocus={openSearch}
          onClick={openSearch}
          onChange={(event) => search.setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && joining) {
              event.preventDefault();
              join();
              return;
            }
            if (event.key === "Enter") {
              event.preventDefault();
              search.submit();
              // On a phone the keyboard goes down, so the Librarian and the book up top have the screen.
              if (narrow) event.currentTarget.blur();
            }
            if (event.key === "Backspace" && !search.text && search.tokens.length)
              search.removeToken(search.tokens.length - 1);
          }}
        />
        {showPrompt && <Prompt />}
        {(open ? search.tokens : []).map((token, index) => {
          const words = token.kind === "answer" && narrow ? token.short : token.label;
          return (
            <span
              className="sh-token"
              key={token.kind === "thread" ? token.id : `${token.question}-${token.label}`}
            >
              <span>{words}</span>
              <button
                type="button"
                aria-label={`Remove “${words}”`}
                onClick={(event) => {
                  event.preventDefault();
                  search.removeToken(index);
                }}
              >
                ×
              </button>
            </span>
          );
        })}
      </span>
      {/* Round 2: where the one pair of spectacles waits while a book without the Librarian's note is up. */}
      {/* The one pair of spectacles waits here while a book without the Librarian's note is up, and dozes here,
          40px wide, while the Librarian is away (ErrorPages, Josef 2026-12-07). */}
      {open && (
        <span
          className="sh-field-mark"
          ref={fieldMark}
          aria-hidden="true"
          data-dozing={librarianAway || search.phase === "away" || undefined}
        />
      )}
      {open ? (
        <>
          <span className="search-key search-key-esc" aria-hidden="true">
            Esc
          </span>
          <button
            type="button"
            className="search-close-x"
            aria-label="Close search"
            onClick={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </>
      ) : (
        <span className="search-key" aria-hidden="true">
          /
        </span>
      )}
    </label>
  );

  // Round 2, on every screen (a phone at its own sizes).
  // Kept while leaving, so it dissolves rather than vanishes.
  const roundTwo = shown && typeof document !== "undefined";
  return (
    <>
      {fieldNode}
      {roundTwo && joining && (
        <VisitorWheel
          catalog={catalog}
          phone={narrow}
          keyboard={keyboard}
          typed={Boolean(search.text)}
          onJoin={join}
          onOpen={openBook}
        />
      )}
      {roundTwo && !joining && (
        <>
          <WheelSearch
            search={search}
            catalog={catalog}
            fieldMark={fieldMark}
            away={librarianAway}
            phone={narrow}
            keyboard={keyboard}
            onOpen={openBook}
          />
          {(search.resting || threadsNode) &&
            createPortal(
              <div className="sw-under-field">
                {search.resting && <RestingLine />}
                {threadsNode}
              </div>,
              document.body,
            )}
        </>
      )}
      {opened && (
        <BookReader
          bookId={opened.card.id}
          card={opened.card}
          origin={opened.origin}
          chapter={opened.chapter}
          onDismiss={closeBook}
          onNavigate={() => {
            setOpened(null);
            close();
          }}
        />
      )}
    </>
  );
}

function RestingLine() {
  return (
    <p className="sh-resting" role="status">
      <Spectacles />
      <span>{RESTING_LINE}</span>
    </p>
  );
}

const PLACEHOLDER = "Search books and people";
/** Where the whole placeholder would be cut off (a narrow desktop's closed field is 180px wide), the field says only
 *  "Search", as a phone's controls take shorter labels (system.md, Additions); its aria-label keeps the full words
 *  (Josef 2026-12-08: text in the bar was clipped at its sides). */
const SHORT_PLACEHOLDER = "Search";
function useFittingPlaceholder(input: RefObject<HTMLInputElement | null>, open: boolean): string {
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const node = input.current;
    if (!node || open || typeof ResizeObserver === "undefined") return;
    const context = document.createElement("canvas").getContext?.("2d");
    if (!context) return;
    const measure = () => {
      const style = getComputedStyle(node);
      context.font = style.font;
      const line = context.measureText(PLACEHOLDER);
      const room =
        node.clientWidth -
        (Number.parseFloat(style.paddingLeft) || 0) -
        (Number.parseFloat(style.paddingRight) || 0);
      setFits(Math.max(line.width, line.actualBoundingBoxRight ?? 0) <= room);
    };
    measure();
    void document.fonts?.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [input, open]);
  return fits ? PLACEHOLDER : SHORT_PLACEHOLDER;
}
