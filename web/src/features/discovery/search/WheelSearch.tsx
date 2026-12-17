import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { artFor } from "../../../ui/art/bookArt";
import type { ExpressionName } from "../../../ui/rig";
import { bookShade, floorGrid, slotShade } from "../../../ui/shade";
import { pageColours, Tone, type ToneGroup } from "../../../ui/Tone";
import { reducedMotion } from "../../interview/librarian/pen";
import type { BookCard } from "../BookReader";
import { useChapterNumber } from "./chapterNumber";
import type { WordsQuote } from "./contract";
import { between, coveredBy, type Fit, fitAboveKeys, fitStage, type Stack, underPanel, widest } from "./fit";
import { HERO_H, HERO_W, type HeroArrival, HeroBook, RISE_EASE } from "./HeroBook";
import { BOOK_RATIO, leaving, type Place, standing } from "./hand";
import { spring } from "./motion";
import { loadCheckedExamples } from "./Prompt";
import { QuestionPanel } from "./QuestionPanel";
import { type Approach, Specs, type Spot } from "./Specs";
import { interest, Stage, type StagedBook, SWAP_OUT_MS, TRAVEL } from "./Stage";
import type { Token, useLibrarianSearch } from "./useLibrarianSearch";
import "./WheelSearch.css";
import { springAt } from "./motion";
import {
  arrange,
  chooseMove,
  depthPath,
  leavingDepth,
  type Seat,
  sides,
  stepOf,
  stretched,
  travelMs,
  WHEEL_SIZE,
  wheelPlace,
} from "./wheel";

// Search, round 2, on a wide screen (docs/design/system.md, "Build handoff: Librarian search, round 2"; boards
// SearchAI and ShelfShadow; approved by Josef 2026-12-07). One flow: the books rise into the wheel and the spectacles
// say hello; typing turns the wheel; on Enter or a 1s pause the Librarian writes; then the best book comes up,
// turned three-quarters on a floor in its cover's colour with its words beside it, and the rest straighten into one
// long row on the bay's ledge. Josef: timing first. Each step waits for the one before it, so every transition here
// is one timeline (`play`), sequenced as the spec's sections 1, 4, 5 and 6 say; nothing runs on ahead.

type Search = ReturnType<typeof useLibrarianSearch>;

/** The wheel's covers are drawn this wide; every place scales them. */
const W = 300;
/** The header: the stage starts under it, and the spec's numbers are the page's. */
const HEADER = 80;
// The row (round 2, 2): books sized by the window (`rowSize`), 20 between them from x 48, on a 16px ink ledge whose top is 28px off the
// bottom.
const ROW_W = 176;
const ROW_LEAST = 120;
const ROW_GAP = 20;
const ROW_X = 48;
const LEDGE_UP = 28;
const ROW_MAX = 24;
// The book up top and its words (round 2, 2).
const WORDS_W = 500;
const GAP = 72;
const CHEVRON = 56;
const CHEVRON_OUT = 64;
// The flow's timings (round 2, 1 and 5).
const OPEN_RISE_MS = 600;
const OPEN_APART = 40;
const HELLO_AFTER = 200;
const LINE_OUT_MS = 160;
const WRITE_HOLD = 600;
const PANEL_MS = 320;
const MARK_LAND = 120;
const REVEAL_MS = 260;
const CLOSE_MS = 240;
/** The book up top while the refine question is open: at most this size, 24px under the panel, 32px over the row,
 *  never under half its size (SearchRefine, 2026-12-11). */
const REFINE_SCALE = 0.86;
const REFINE_GAP = 24;
const REFINE_ROW_GAP = 32;
const REFINE_LEAST = 0.5;
const REFINE_WORDS_CLEAR = 16;
const RISE_MS = 520;
/** When the 3D book takes over the pick's rise from the flat one: about a third of the way, while it still moves. */
const HANDOFF_MS = 180;
const ROW_AFTER = 260;
const ROW_APART = 30;
const TURN_MS = 400;
const SINK_MS = 300;
const AWAY_MS = 1200;
const GATHER_MS = 90;
/** The chips in the field, as a key: a thread's id, or an answer's question and reply. */
const chipsKey = (tokens: Token[]) =>
  tokens.map((token) => (token.kind === "thread" ? token.id : `${token.question}=${token.label}`)).join("|");
const STILL_MS = 600;
const STEP_REPEAT = 300;
/** Stepping sideways, the words cross-fade over this long. */
const STEP_FADE_MS = 160;
/** A horizontal swipe this long steps to the next book (a phone). */
const SWIPE = 40;
/** A sideways scroll rests once its wheel events stop for this long; then the row's shade is drawn where it stands. */
const SHIFT_REST_MS = 140;
/** The results shelf's shade fades in over this, ending as the last book settles. Matches WheelSearch.css. */
const SHADE_IN_MS = 360;

/** Every size that differs between a wide screen and a phone (round 2, "Phone": the wheel is the desktop's at
 *  W 196, so its places scale by 196/300; the header is 56; the row is 120 wide books 132 apart from x 24 on a ledge
 *  flush with the bottom; the floors cover the bottom 40% and 52%). */
type Geometry = {
  phone: boolean;
  W: number;
  header: number;
  rowW: number;
  rowStep: number;
  rowX: number;
  ledgeUp: number;
  ink: number;
  colour: number;
};
const DESK: Geometry = {
  phone: false,
  W,
  header: HEADER,
  rowW: ROW_W,
  rowStep: ROW_W + ROW_GAP,
  rowX: ROW_X,
  ledgeUp: LEDGE_UP,
  ink: 0.48,
  colour: 0.62,
};
const PHONE: Geometry = {
  phone: true,
  W: 196,
  header: 56,
  rowW: 135,
  rowStep: 147,
  rowX: 24,
  ledgeUp: 16,
  ink: 0.4,
  colour: 0.52,
};
// The book up top on a phone (round 2, "Phone", c): 150 wide, yawed 18°, centred; the words stack under it from
// 24px below, inset 24px. Its top was 88, under the watching spectacles; it now leaves room for them, 24px above its
// top edge and 8px clear of the header (UI Design 2026-12-08, polish 9).
const PHONE_BOOK_W = 150;
const PHONE_WATCH_W = 80;
// Under the header, the threads' slot (UI Design 2026-12-09, A): 48px, kept whether or not there are threads.
const PHONE_THREADS_SLOT = 48;
const PHONE_WATCH_TOP = 56 + PHONE_THREADS_SLOT + 8;
// The pair's ink runs a few px past its nominal 40:106 box, and the yawed cover's top edge a few px above the
// book's top, so 5 more keeps the measured gap at 24.
const PHONE_BOOK_TOP = Math.ceil(PHONE_WATCH_TOP + (PHONE_WATCH_W * 40) / 106 + 24 + 5);
const PHONE_YAW = 18;

// The stack above the wheel (fit.ts), as the page's y the front book's top may rise to. Desktop, roomy: the line's
// foot at 419 (top 366, 44px type) and 24 under it; tight: the hello at 92, 110 wide (to 134), the line at 148 in 30px
// type (to 184), and 20 under it; without the line, 20 under the hello. A phone, roomy: the line's two 28px lines from
// 268 to 335, and 24; tight: the hello at 64, 84 wide (to 96), the line's two 22px lines from 104 to 157, and 16.
const DESK_STACK: Stack = { roomy: 443, tight: 204, lineless: 154 };
const PHONE_STACK: Stack = { roomy: 359, tight: 173, lineless: 112 };
/** The smallest the wheel's covers get before the line gives way. */
const DESK_MIN_W = 120;
/** The least room between the Librarian's question and the front book under it. */
const QUESTION_GAP = 24;
/** How much of the front book still shows when the wheel has sunk under the question. */
const SUNK_SHOWN = 12;
/** How far a hovered choice lifts its books. */
const LIFT = 46;
/** The least room between the panel and a lifted book. */
const LIFT_CLEAR = 8;
const PHONE_MIN_W = 110;
const PHONE_INSET = 24;
/** With a touch keyboard up, the least room left over the front book: 84px spectacles (32 high) and air. */
const SPECS_ROOM = 48;

type Size = { width: number; height: number };
type PlaceName = "hello" | "typing" | "writing" | "watching";

/** The line closed up toward the header (DESK_STACK, PHONE_STACK): its top under the header, and its type. */
const sayAt = (phone: boolean, squeeze: number, header: number) => ({
  "--say-top": `${between(phone ? 268 : 366, phone ? 104 : 148, squeeze) - header}px`,
  "--say-size": `${between(phone ? 28 : 44, phone ? 22 : 30, squeeze)}px`,
});
/** A book on show. On the wheel it has its place along the fan (`step`), which a change of the results keeps if it can;
 *  in the row (a book up) it has none. */
type Keyed = { card: BookCard; key: string; step?: number };

/** A wheel book's place: its own, or (laid out from the row) its rank's. */
const stepIn = (list: Keyed[], index: number) => list[index]?.step ?? stepOf(index, list.length);
/** The front first, then out from it, right before left: so index 0 is always the front book. */
const byPlace = (a: { step: number }, b: { step: number }) =>
  Math.abs(a.step) - Math.abs(b.step) || b.step - a.step;
type Look = Pick<StagedBook, "motion" | "delay" | "enterMs" | "from" | "exit" | "depth">;

/** The book up top and the row it came out of. */
type Up = {
  row: BookCard[];
  /** Which row book is up. */
  at: number;
  /** The best book's id: only it carries the Librarian's note. */
  best: string | null;
  /** The hero is the 3D book (it has landed); before that, the riser is still the flat book. */
  landed: boolean;
  arrival: HeroArrival;
  /** Counts steps, so each new book up is a new element that turns in. */
  turn: number;
  /** The book that was up a moment ago, held over its place in the row for a moment before it lands there. */
  back: string | null;
  /** The book landing, or landed last (Stage, `landing`). */
  landing?: string | null;
};

type Words = "hidden" | "mark" | "all";

const travel = (ms: number, delay = 0): Look => ({
  motion: `transform ${ms}ms ${TRAVEL}, --tone ${ms}ms ease`,
  delay,
});
/** Onto the results shelf: the same spring a little softer, so a book settles on the ledge without a wobble (Josef
 *  2026-12-09: the books should move onto the shelf more smoothly). */
const shelving = (ms: number, delay = 0): Look => ({
  motion: `transform ${ms}ms ${spring(ms, 200, 27)}, --tone ${ms}ms ease`,
  delay,
});

/** The row's books for a stage this tall: a fifth of its height, so the book up top has the room (Josef, 2026-12-15:
 *  at 198 in every window they squeezed the book and the Librarian's words up into the threads). */
export function rowSize(height: number) {
  const rowW = Math.max(ROW_LEAST, Math.min(ROW_W, Math.round(height * 0.2)));
  return { rowW, rowStep: rowW + ROW_GAP };
}

/** The free band: from under the threads' slot (UI Design 2026-12-09, A: always kept, threads or not, so the book up
 *  top never moves when they come or go) to a floor's width above the row's top. */
const THREADS_FOOT = 48;
// 40 under the threads: the tilted cover's corner rises about 8 over its top.
const BAND_TOP = THREADS_FOOT + 40;
const BAND_BOTTOM = 40;
/** The book up top is never less than this tall, even beside a line or two of words. */
const BOOK_LEAST = 220;

/** Every number of the up-top layout, for a stage this size (round 2, 2). The book and its words are centred in the
 *  free band. When the words don't fit there (a very short window), the page grows past the stage and scrolls: they
 *  never ride up into the threads, and Open never sits over the row. */
export function heroLayout({ width, height }: Size, wordsHeight = 0) {
  const rowH = rowSize(height).rowW * BOOK_RATIO;
  const page = Math.max(height, BAND_TOP + Math.max(wordsHeight, BOOK_LEAST) + BAND_BOTTOM + rowH + LEDGE_UP);
  const rowTop = page - LEDGE_UP - rowH;
  const band = rowTop - BAND_BOTTOM - BAND_TOP;
  const bookH = Math.min(HERO_H, band);
  const bookW = (bookH * HERO_W) / HERO_H;
  const centre = BAND_TOP + band / 2;
  let words = WORDS_W;
  const room = width - 2 * (CHEVRON + CHEVRON_OUT + 16) - (bookW + 40) - GAP;
  if (room < words) words = Math.max(340, room);
  const group = bookW + 40 + GAP + words;
  const left = (width - group) / 2;
  return {
    page,
    rowTop,
    bookW,
    bookH,
    bookLeft: left + 20,
    bookTop: centre - bookH / 2,
    centre,
    wordsLeft: left + bookW + 40 + GAP,
    words,
    chevronLeft: left - CHEVRON_OUT - CHEVRON,
    chevronRight: left + group + CHEVRON_OUT,
  };
}

/** The book up top on a phone, its words under it and the row under them: the page is as tall as all three need,
 *  and at least the window, so the ledge sits on the bottom edge when everything fits. */
function phoneHero({ width, height }: Size, wordsHeight: number, row: boolean) {
  const bookW = PHONE_BOOK_W;
  const bookH = (bookW * HERO_H) / HERO_W;
  const bookTop = PHONE_BOOK_TOP - PHONE.header;
  const wordsTop = bookTop + bookH + 24;
  const rowH = PHONE.rowW * BOOK_RATIO;
  const page = Math.max(height, wordsTop + wordsHeight + (row ? 24 + rowH + PHONE.ledgeUp : 24));
  return {
    rowTop: page - PHONE.ledgeUp - rowH,
    bookW,
    bookH,
    bookLeft: (width - bookW) / 2,
    bookTop,
    centre: bookTop + bookH / 2,
    wordsLeft: PHONE_INSET,
    wordsTop,
    words: width - 2 * PHONE_INSET,
    chevronLeft: 0,
    chevronRight: 0,
    page,
  };
}

export function WheelSearch({
  search,
  catalog,
  fieldMark,
  onOpen,
  away = false,
  phone = false,
  keyboard = 0,
}: {
  search: Search;
  catalog: BookCard[];
  /** `GET /status` says the Librarian is away: before and while typing, the spectacles doze at the field's end. */
  away?: boolean;
  /** A phone (below 720px): the same flow at the phone's sizes, the book's words under it, and swipes. */
  phone?: boolean;
  /** How far an on-screen keyboard covers the bottom of the window. */
  keyboard?: number;
  /** The end of the search field, where the spectacles wait while another book is up. */
  fieldMark: RefObject<HTMLSpanElement | null>;
  onOpen: (card: BookCard, element: HTMLElement, chapter?: string) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const heroFront = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const base = phone ? PHONE : DESK;
  // Where the Librarian's question ends on the page while it is up (measured: its words and choices vary).
  const [questionBottom, setQuestionBottom] = useState<number | null>(null);
  // Where the field's X is, from the panel's left edge: the panel's X stands on exactly the same centre (Josef,
  // 2026-12-11: the two Xs line up), whatever the window's width.
  const [closeX, setCloseX] = useState<number | null>(null);
  const questionObserver = useRef<ResizeObserver | null>(null);
  const measureQuestion = useCallback((element: HTMLDivElement | null) => {
    questionObserver.current?.disconnect();
    questionObserver.current = null;
    if (!element) {
      setQuestionBottom(null);
      setCloseX(null);
      return;
    }
    const measure = () => {
      const box = element.getBoundingClientRect();
      setQuestionBottom(Math.ceil(box.bottom));
      const x = document.querySelector(".search-close-x")?.getBoundingClientRect();
      setCloseX(x && x.width ? x.left + x.width / 2 - box.left : null);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    questionObserver.current = new ResizeObserver(measure);
    questionObserver.current.observe(element);
  }, []);
  const minW = phone ? PHONE_MIN_W : DESK_MIN_W;
  // A short window: the stack above the wheel closes up, then the books get smaller, then the line goes (fit.ts).
  const designW = size.height ? widest(base.header + size.height, base.header, base.W, minW, phone) : base.W;
  const stageFit = fitStage(base.header + size.height, phone ? PHONE_STACK : DESK_STACK, designW, minW);
  // With the question up, it is the stack: it has closed up already on a short window (its own sizes, by the
  // window's height), so the books get smaller to stand clear under it.
  const underQuestion =
    questionBottom === null
      ? null
      : fitStage(
          base.header + size.height,
          { roomy: questionBottom + QUESTION_GAP, tight: questionBottom + QUESTION_GAP },
          base.W,
          minW,
        );
  const fit: Fit =
    underQuestion && underQuestion.W < stageFit.W ? { ...stageFit, W: underQuestion.W } : stageFit;
  // A touch keyboard: the books stand on its top edge, smaller, so they peek out from behind the keys as they do from
  // under the page's bottom edge (fit.ts, "A touch keyboard"). The wheel keeps its layout and is scaled as one, so it
  // glides there and back.
  const covered = coveredBy(keyboard, base.header, size.height);
  const keys =
    covered > 0
      ? fitAboveKeys(
          base.header + size.height - covered,
          base.header,
          phone ? PHONE_STACK : DESK_STACK,
          fit.W,
          minW,
          !phone,
        )
      : null;
  const keysScale = keys ? keys.W / fit.W : 1;
  const squeeze = keys?.line ? keys.squeeze : fit.squeeze;
  const geo = { ...base, W: fit.W, ...(phone ? {} : rowSize(size.height)) };
  // The same names as the desktop's, so every place below is drawn at this screen's sizes.
  const { W, header: HEADER, rowW: ROW_W, rowStep: ROW_STEP, rowX: ROW_X, ledgeUp: LEDGE_UP } = geo;
  const H2 = W * BOOK_RATIO;
  /** How much of the front book shows over the edge it stands on. */
  const frontH = 0.92 * H2 * keysScale;
  /** Below the stage's bottom edge, out of sight. */
  const under = useCallback(
    (place: Place): Place => ({ ...place, drop: place.drop + H2 * place.scale * 1.05 }),
    [H2],
  );
  const [page] = useState(pageColours);
  const byId = useMemo(() => new Map(catalog.map((card) => [card.id, card])), [catalog]);

  // ---------- The one timeline: every step of a transition is scheduled here, and a new transition clears it ----
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = useCallback(() => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  }, []);
  const at = useCallback((ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  }, []);
  useEffect(() => clear, [clear]);

  // ---------- What is on screen ----------
  const [wheel, setWheel] = useState<Keyed[]>([]);
  const wheelRef = useRef<Keyed[]>([]);
  wheelRef.current = wheel;
  const [looks, setLooks] = useState<Map<string, Look>>(new Map());
  const [mode, setMode] = useState<"wheel" | "up" | "gone">("wheel");
  const [up, setUp] = useState<Up | null>(null);
  const upRef = useRef<Up | null>(null);
  upRef.current = up;
  const [risen, setRisen] = useState<string | null>(null);
  const [rowFormed, setRowFormed] = useState(false);
  const [rowShift, setRowShift] = useState(0);
  // The row's live place while it scrolls: written straight to `--row-shift` on the layer each frame, with no render
  // (a render of this page per wheel event dropped frames, most in Safari), and handed to rowShift once it rests.
  const liveShift = useRef(0);
  const shiftTarget = useRef(0);
  const shiftFrame = useRef(0);
  const shiftRest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [shiftSet, setShiftSet] = useState(0);
  const books_ = useRef<HTMLElement>(null);
  // A phone's row under a finger (round 2, "Phone", d).
  const drag = useRef<{ x: number; y: number; shift: number; row: boolean; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [lifted, setLifted] = useState<Set<string>>(new Set());
  const [words, setWords] = useState<Words>("hidden");
  const [chevrons, setChevrons] = useState(false);
  const [hello, setHello] = useState<"off" | "on" | "out">("off");
  const [nothing, setNothing] = useState(false);
  // Away with no match at all: chips without the Librarian's line (they couldn't write one).
  const [awayTries, setAwayTries] = useState<string[] | null>(null);
  // Stepping sideways: the words of the book that was up stay a moment, fading out under the new ones (a
  // cross-fade, 160ms; QC 2026-12-07).
  const [ghost, setGhost] = useState<{ id: string; turn: number } | null>(null);
  const [floor, setFloor] = useState<{ colour: string | null; ms: number }>({ colour: null, ms: 600 });
  // The question is the director's own while it shows: answering or Esc clears the search's at once, and the
  // panel still has its exit to play (QC 2026-12-07).
  type Asked = NonNullable<Search["question"]>;
  // The best book is up and the spectacles have parked: the refine question may open.
  const [settled, setSettled] = useState(false);
  const parkedWithNote = useRef(false);
  const [question, setQuestion] = useState<{
    open: boolean;
    closing: boolean;
    words: boolean;
    exiting?: boolean;
    asked?: Asked | null;
  }>({ open: false, closing: false, words: false });
  const keyCount = useRef(0);
  const freshKey = useCallback((id: string) => `${id}~${++keyCount.current}`, []);

  // ---------- The spectacles ----------
  const [spot, setSpot] = useState<Spot>({ kind: "hidden" });
  const [approach, setApproach] = useState<Approach>({ kind: "move" });
  const [expression, setExpression] = useState<{ name: ExpressionName; then?: ExpressionName }>({
    name: "listen",
  });
  const questionMark = useRef<HTMLSpanElement | null>(null);
  const heroMark = useRef<HTMLSpanElement | null>(null);
  const specsMoved = useRef(0);
  const lean = useRef(0);
  const stillTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The Librarian away (ErrorPages): the one pair of spectacles dozes at the field's end instead of greeting or
  // reading along. The word match still turns the wheel. Once a search is up, the away phase takes over.
  const awayRef = useRef(away);
  awayRef.current = away;
  // Known to be away (`/status`), the pair stays at Rest in the field through the whole search, not only before it:
  // the books still rise and the results still show, but nothing wakes it to write or watch (UI Design 2026-12-08,
  // drift 3). The first search that only finds out still writes; its trip back to the field is a move.
  const asleep = () =>
    awayRef.current &&
    ["opening", "hello", "typing", "writing", "rising", "up", "nothing", "away"].includes(scene.current);
  /** The named place they were last sent to, so a change of layout sends them to its new place at once. */
  const placeName = useRef<PlaceName | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: asleep and placeAt read refs only; fieldMark is a ref
  const go = useCallback((next: Spot | PlaceName, how: Approach = { kind: "move" }) => {
    placeName.current = typeof next === "string" ? next : null;
    setApproach(how);
    setSpot(asleep() ? { kind: "mark", mark: fieldMark } : typeof next === "string" ? placeAt(next) : next);
    specsMoved.current = performance.now();
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: asleep reads refs only
  const play = useCallback(
    (name: ExpressionName, then?: ExpressionName) =>
      setExpression(asleep() ? { name: "rest" } : { name, then }),
    [],
  );

  // The stage is everything under the header.
  useLayoutEffect(() => {
    const element = layer.current;
    if (!element) return;
    // The layer is the window under the header; a DOM without layout (a test's) reads it from the window.
    const measure = () =>
      setSize({
        width: element.clientWidth || window.innerWidth,
        height: element.clientHeight || Math.max(0, window.innerHeight - HEADER),
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [HEADER]);

  // A phone's book up top has its words under it, so the page grows with them and scrolls when they are long.
  const words_ = useRef<HTMLElement>(null);
  const [wordsHeight, setWordsHeight] = useState(0);
  // Nothing found with the keyboard up: the line keeps its place, and lifts only as far as the keyboard needs.
  const nothingRef = useRef<HTMLDivElement>(null);
  const [nothingH, setNothingH] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured when it shows, or its words change
  useLayoutEffect(() => {
    setNothingH(nothingRef.current?.offsetHeight ?? 0);
  }, [nothing, search.heading, search.tries.length]);
  // One match: the book up top is all there is, so there is no row, ledge, empty place or chevrons; the floor runs
  // on to the bottom and the book stays where it is (UI Design, 2026-12-07).
  const lone = (up?.row.length ?? 0) < 2;
  const hero = phone
    ? phoneHero(size, wordsHeight, !lone)
    : { ...heroLayout(size, mode === "up" ? wordsHeight : 0), wordsTop: 0 };
  const pageH = hero.page;
  // Never so far that the spectacles have no room between the header and the front book: over a very tall keyboard the
  // books stay lower behind the keys.
  const lift = covered > 0 ? Math.min(covered, Math.max(0, size.height - frontH - SPECS_ROOM)) : 0;
  // In a short window the page is taller than the window (the book up top needs it): the wheel still stands on the
  // window's edge, not out of sight on the page's.
  const wheelUp = lift + Math.max(0, pageH - size.height);
  // With the question up and the books at their smallest, the wheel sinks below the bottom edge rather than meet the
  // panel (fit.ts, last step), but never out of sight: the front book's top still shows.
  const frontTop = HEADER + size.height - lift - frontH;
  const { sink, lift: choiceLift } =
    questionBottom === null || covered > 0
      ? { sink: 0, lift: LIFT }
      : underPanel(frontTop, questionBottom, HEADER + size.height, {
          gap: QUESTION_GAP,
          shown: SUNK_SHOWN,
          lift: LIFT,
          clear: LIFT_CLEAR,
        });
  const unit = (W * keysScale) / 300;
  // Just above the front book of the wheel, lifted or not.
  const overWheel = HEADER + size.height - lift - frontH - 74 * unit;
  const bookTop = HEADER + size.height - lift - frontH;
  // Over a keyboard, with the line gone, the spectacles stand midway between the header and the books, and are never
  // more than about a third of that height, so they touch neither (QC 2026-12-07, must-fix 7; Josef 2026-12-16).
  const room = bookTop - HEADER;
  const keysW = Math.min(phone ? 104 : 120, (room * 0.36 * 106) / 40);
  const keysAt = { y: HEADER + (room - (keysW * 40) / 106) / 2, w: keysW };
  const midway = keys !== null && !keys.line;
  // A point spot's y is the glyph's top; the glyph is 106 x 40.
  const above = (w: number, y: number) => {
    const fit = Math.min(w, Math.max(48, ((bookTop - HEADER - 8) * 106) / 40));
    return { w: fit, y: Math.max(HEADER + 4, Math.min(y, bookTop - 4 - (fit * 40) / 106)) };
  };
  // Along the wheel's top, leaning the way it turns, but never past the screen's sides: x is the glyph's centre, so
  // it stays 12px in from each edge (UI Design 2026-12-08, drift 5: half off a phone at the left).
  const typingAt = (leaning: number, w: number) => {
    const x = size.width / 2 + leaning * (phone ? unit : 1);
    return Math.max(12 + w / 2, Math.min(size.width - 12 - w / 2, x));
  };
  const places = phone
    ? {
        hello: {
          kind: "point",
          x: size.width / 2,
          ...(midway ? keysAt : { y: between(150, 64, squeeze), w: between(110, 84, squeeze) }),
        } as Spot,
        typing: {
          kind: "point",
          x: typingAt(lean.current, 84),
          ...(midway ? keysAt : above(84, overWheel)),
        } as Spot,
        writing: {
          kind: "point",
          x: size.width / 2,
          ...(midway ? keysAt : { y: between(170, 72, squeeze), w: between(120, 90, squeeze) }),
        } as Spot,
        watching: { kind: "point", x: size.width / 2, y: PHONE_WATCH_TOP, w: PHONE_WATCH_W } as Spot,
      }
    : {
        hello: {
          kind: "point",
          x: size.width / 2,
          ...(midway ? keysAt : { y: between(228, 92, squeeze), w: between(150, 110, squeeze) }),
        } as Spot,
        typing: {
          kind: "point",
          x: typingAt(lean.current, 120),
          ...(midway ? keysAt : above(120, overWheel)),
        } as Spot,
        writing: {
          kind: "point",
          x: size.width / 2,
          ...(midway ? keysAt : { y: between(250, 96, squeeze), w: between(170, 120, squeeze) }),
        } as Spot,
        watching: { kind: "point", x: size.width / 2, y: 168, w: 110 } as Spot,
      };
  const placesRef = useRef(places);
  placesRef.current = places;
  const typingAtRef = useRef(typingAt);
  typingAtRef.current = typingAt;
  /** A named place as it is now: along the wheel's top, the typing place leans as far as the turns have taken it. */
  const placeAt = (name: PlaceName): Spot => {
    const place = placesRef.current[name];
    return name === "typing" && place.kind === "point"
      ? { ...place, x: typingAtRef.current(lean.current, place.w) }
      : place;
  };
  // The window or the layout changed under them (a resize, a zoom, a scrollbar, a turned phone): they keep to their
  // place, at once (Josef 2026-12-08: after a resize they stayed where the old centre was).
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the layout moves their place
  useEffect(() => {
    if (placeName.current) go(placeName.current, { kind: "follow" });
  }, [size.width, size.height, W, squeeze, phone]);

  // ---------- The wheel's target, and the moves to it (round 2, 3) ----------
  // While the query is open (its last word unfinished or too common to search on), a match of nothing keeps the books
  // the wheel had (the shelf, at the first key): only a finished query that matches nothing closes the fan (QC
  // 2026-12-07).
  const held = useRef<BookCard[]>([]);
  const target = useMemo(() => {
    const typed = search.text.trim() || search.tokens.length;
    const ids = typed ? [...search.favoured, ...search.matched] : catalog.map((card) => card.id);
    const seen = new Set<string>();
    const list: BookCard[] = [];
    for (const id of ids) {
      const card = byId.get(id);
      if (!card || seen.has(id)) continue;
      seen.add(id);
      list.push(card);
      if (list.length === WHEEL_SIZE) break;
    }
    // A match still on its way holds them too: Enter before it lands must not open the question over an empty wheel.
    if (!list.length && search.text.trim() && (search.open || search.pending) && held.current.length)
      return held.current;
    if (list.length) held.current = list;
    return list;
  }, [
    search.text,
    search.tokens.length,
    search.favoured,
    search.matched,
    search.open,
    search.pending,
    catalog,
    byId,
  ]);

  // Where each book goes when it leaves this move (Stage asks as it leaves), and the places each set of results had,
  // so a delete or clearing back to the shelf puts books back where they were (smart-search.md, "How the wheel's
  // books move").
  const exits = useRef(new Map<string, Place>());
  const remembered = useRef(new Map<string, Map<string, number>>());
  const moveCount = useRef(0);
  const exitOf = useCallback((key: string) => exits.current.get(key), []);

  /** Shows a list on the wheel by one rule (smart-search.md, "How the wheel's books move"). Returns how long it
   *  takes. */
  const moveWheel = useCallback(
    (next: BookCard[]): number => {
      const showing = wheelRef.current;
      const nextIds = next.map((card) => card.id);
      const resultsKey = nextIds.join(" ");
      const cardOf = (id: string) => byId.get(id) ?? next.find((card) => card.id === id);
      const keyOf = new Map(showing.map((book) => [book.card.id, book.key]));
      const still = reducedMotion();
      const look = new Map<string, Look>();

      // Back from the row (a book was up): the books there travel to their ranks' places, the rest rise.
      if (showing.some((book) => book.step === undefined)) {
        const list = next.map((card, rank) => {
          const step = stepOf(rank, next.length);
          const key = keyOf.get(card.id) ?? freshKey(card.id);
          look.set(key, keyOf.has(card.id) ? travel(420) : { enterMs: 260, delay: 60 + Math.abs(step) * 40 });
          return { card, key, step };
        });
        remembered.current.set(resultsKey, new Map(list.map((book) => [book.card.id, book.step])));
        setLooks(look);
        setWheel(list);
        return 420;
      }

      const seats: Seat[] = showing.map((book, index) => ({
        id: book.card.id,
        step: stepIn(showing, index),
      }));
      const seating = arrange(seats, nextIds, remembered.current.get(resultsKey));
      const relaid = new Set(seating.relaid);
      const was = new Map(seats.map((seat) => [seat.id, seat.step]));
      const unchanged =
        seating.seats.length === seats.length &&
        seating.seats.every((seat) => was.get(seat.id) === seat.step && !relaid.has(seat.id));
      if (unchanged) return 0;

      const ms = travelMs(seating.turn);
      const { stiffness, damping } = stretched(ms);
      const progress = (t: number) => springAt(t / 1000, stiffness, damping);
      const moveId = ++moveCount.current;
      // New books wait for the travelling ones to be nearly there, so none rises where one is passing.
      const passed = (() => {
        if (!seating.moves.length) return 0;
        let t = 0;
        while (t < ms && progress(t) < 0.85) t += 4;
        return t;
      })();

      const placed = [...seating.seats].sort(byPlace);
      let rising = 0;
      const list: Keyed[] = placed.map(({ id, step }) => {
        const card = cardOf(id) as BookCard;
        const from = was.get(id);
        if (from !== undefined && !relaid.has(id)) {
          const key = keyOf.get(id) as string;
          if (from !== step)
            look.set(key, {
              motion: `transform ${ms}ms ${spring(ms, stiffness, damping)}, --tone ${ms}ms ease`,
              depth: still ? undefined : { id: moveId, path: depthPath(from, step, ms, progress) },
            });
          else look.set(key, {});
          return { card, key, step };
        }
        const key = freshKey(id);
        look.set(key, { enterMs: 260, delay: Math.max(passed, 60 + rising++ * 40) });
        return { card, key, step };
      });
      // The books going (and the relaid ones' old selves) sink where they stand, under the book rising there and the
      // ones nearer the front, still over the ones further out.
      for (const [index, book] of showing.entries()) {
        if (list.some((other) => other.key === book.key)) continue;
        const step = stepIn(showing, index);
        exits.current.set(book.key, { ...leaving(wheelPlace(step, W), W), z: leavingDepth(step) });
      }
      remembered.current.set(resultsKey, new Map(list.map((book) => [book.card.id, book.step as number])));
      if (remembered.current.size > 40)
        remembered.current.delete(remembered.current.keys().next().value as string);
      setLooks(look);
      setWheel(list);
      return Math.max(
        seating.moves.length ? ms : 0,
        rising ? Math.max(passed, 60 + (rising - 1) * 40) + 260 : 0,
      );
    },
    [byId, freshKey, W],
  );

  // Keys closer together than 90ms are gathered into one target; a running move is never stopped dead (the CSS
  // transitions carry on from where each book is).
  const lastMove = useRef(0);
  const gather = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastText = useRef(search.text);
  const lastChips = useRef(chipsKey(search.tokens));
  const scene = useRef<"opening" | "hello" | "typing" | "writing" | "rising" | "up" | "nothing" | "away">(
    "opening",
  );
  /** The Librarian is away (search.phase "away"): the word match's best is up with no note, and the spectacles doze
   * at the field's end, with no line (Josef, 2026-12-07). */
  const dozing = useRef(false);

  // ---------- 1. Search opens: the books rise into the wheel, then the Librarian says hello ----------
  const opened = useRef(false);
  // Dealt before search's first frame is painted (a layout effect, not an effect): the hand is a large render, and
  // drawn a frame later it held up the search field's glide midway (Josef 2026-12-09: "choppy").
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the shelf is there to deal from
  useLayoutEffect(() => {
    if (opened.current || !catalog.length || !size.width) return;
    opened.current = true;
    const first = target;
    const look = new Map<string, Look>();
    const list = first.map((card, rank) => {
      const key = freshKey(card.id);
      const step = stepOf(rank, first.length);
      // The middle book first, the rest 40ms apart outwards, each on the spring.
      look.set(key, {
        enterMs: OPEN_RISE_MS,
        delay: Math.abs(step) * OPEN_APART,
        from: under(wheelPlace(step, W)),
      });
      return { card, key, step };
    });
    remembered.current.set(
      first.map((card) => card.id).join(" "),
      new Map(list.map((book) => [book.card.id, book.step])),
    );
    setLooks(look);
    setWheel(list);
    if (search.text || search.tokens.length) {
      scene.current = "typing";
      go("typing");
      play("read");
      return;
    }
    const landed = OPEN_RISE_MS + sides(first.length).right * OPEN_APART;
    at(landed + HELLO_AFTER, () => {
      if (scene.current !== "opening") return;
      scene.current = "hello";
      // Up from behind the middle book.
      go("hello", { kind: "pop", edge: bookTop });
      play("hello", "listen");
      at(200, () => setHello("on"));
    });
  }, [catalog.length, size.width]);

  // The keyboard rose, fell or changed height with no key pressed (the accessory bar to the full keys): the wheel
  // has moved, so the spectacles over it move too (QC 2026-12-07, 9ad8b08 must-fix 7).
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the lift changes
  useEffect(() => {
    if (scene.current === "hello") go("hello");
    else if (scene.current === "typing") go("typing");
  }, [Math.round(bookTop), midway]);

  // The Librarian went away or came back while the member was at the wheel: the spectacles doze, or wake.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the Librarian's state changes
  useEffect(() => {
    if (scene.current === "hello") {
      go("hello");
      play("listen");
    } else if (scene.current === "typing") {
      go("typing");
      play("read");
    }
  }, [away]);

  // ---------- 3. Typing turns the wheel ----------
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the words and the target only
  useEffect(() => {
    if (!opened.current) return;
    const deleting = search.text.length < lastText.current.length;
    const textChanged = search.text !== lastText.current;
    lastText.current = search.text;
    // A chip added or taken out is a new search, as a key is; an answer joining the field is the question's own step.
    const chips = chipsKey(search.tokens);
    const chipsChanged = chips !== lastChips.current;
    lastChips.current = chips;
    const empty = !search.text.trim() && !search.tokens.length;
    if (textChanged || chipsChanged) {
      if (["up", "rising", "nothing", "away"].includes(scene.current)) backToWheel();
      if (empty) {
        // Cleared (deleted, cut, or the last chip out): nothing is being read and nothing asked, so the Librarian is
        // back where search opened, listening under the opening line (Josef 2026-12-08).
        clear();
        clearTimeout(stillTimer.current);
        lean.current = 0;
        if (scene.current !== "hello") {
          scene.current = "hello";
          go("hello");
          setHello("on");
        }
        play("listen");
      } else {
        // A key: the hello line goes, and the spectacles read along.
        if (scene.current === "opening" || scene.current === "hello") {
          clear();
          setHello((now) => (now === "on" ? "out" : now));
          at(LINE_OUT_MS, () => setHello("off"));
        }
        if (scene.current !== "typing") {
          scene.current = "typing";
          go("typing");
        }
        play(deleting ? "curious" : "read", "read");
        // Typing pauses: a nod, and then they listen. Reading goes on only while keys come; asking is the writing.
        clearTimeout(stillTimer.current);
        stillTimer.current = setTimeout(() => {
          if (scene.current === "typing") play("nod", "listen");
        }, STILL_MS);
      }
    }
    if (scene.current !== "typing" && scene.current !== "hello") return;
    clearTimeout(gather.current);
    const since = performance.now() - lastMove.current;
    const apply = () => {
      lastMove.current = performance.now();
      const ids = wheelRef.current.map((book) => book.card.id);
      const move = chooseMove(
        ids,
        target.map((card) => card.id),
      );
      moveWheel(target);
      if (scene.current !== "typing") return;
      // The spectacles alongside: along the wheel's top the way it turns, at most once every 600ms, 160px at most.
      const now = performance.now();
      if (move !== "none" && now - specsMoved.current > STILL_MS) {
        const shift = move === "turn" ? (deleting ? 80 : -80) : 0;
        lean.current = Math.max(-160, Math.min(160, lean.current + shift));
        go("typing");
        play(deleting ? "curious" : "read", "read");
      }
      clearTimeout(stillTimer.current);
      stillTimer.current = setTimeout(() => {
        if (scene.current === "typing") play("nod", "listen");
      }, STILL_MS);
    };
    const wait = since < GATHER_MS ? GATHER_MS - since : 0;
    if (wait > 0) gather.current = setTimeout(apply, wait);
    else apply();
  }, [search.text, search.tokens, target]);

  // ---------- 4. The wheel holds the matches: the Librarian writes ----------
  const writeSince = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the search's phase
  useEffect(() => {
    if (!opened.current) return;
    const phase = search.phase;
    // Back from away: the Librarian is asked again, so the dozing book goes back into the wheel and the Librarian
    // writes, as after a key.
    if (phase === "reading" && dozing.current) {
      backToWheel();
      scene.current = "typing";
    }
    // Enter before the word match for the last key landed: the wheel turns to it first, then the Librarian writes
    // (UI Design 2026-12-08, drift 4). This effect runs again when it lands.
    if (phase !== "typing" && scene.current === "typing" && search.pending) return;
    // The ask ended with nothing to show and no key since (past the hour's calls, the search resting): the Librarian
    // isn't writing any more. Before an answer, back to listening at the wheel; after one, the best comes up from
    // the matches as they are, as on Esc from the question.
    if (phase === "typing" && scene.current === "writing") {
      clear();
      scene.current = "typing";
      go("typing");
      play("listen");
      return;
    }
    // Reading, or an answer quick enough to skip it: the Librarian writes first, and holds it.
    if (phase !== "typing" && scene.current === "typing") {
      clear();
      clearTimeout(stillTimer.current);
      scene.current = "writing";
      writeSince.current = performance.now();
      lean.current = 0;
      go("writing");
      play("write");
      if (phase === "reading") return;
    }
    if (phase === "answer" && search.picks.length && scene.current === "writing") {
      const hold = Math.max(0, WRITE_HOLD - (performance.now() - writeSince.current));
      scene.current = "rising";
      at(hold, () => rise(search.picks[0]?.book_id ?? null));
      return;
    }
    if (phase === "nothing" && scene.current === "writing") {
      const hold = Math.max(0, WRITE_HOLD - (performance.now() - writeSince.current));
      scene.current = "nothing";
      at(hold, nothingFits);
    }
    // Away: the word match's best comes up as the results, as on Esc from the question; never "nothing fits".
    if (phase === "away" && scene.current === "writing") {
      const hold = Math.max(0, WRITE_HOLD - (performance.now() - writeSince.current));
      scene.current = "rising";
      dozing.current = true;
      at(hold, () => {
        // The best is the search's own: the books the member's answer promised, then the word match. Never the
        // wheel's front book, which the open-query hold may have kept from an unfinished word (Quality 2026-12-08:
        // "yogurt" put the "yo" wheel's front book up top).
        const best = search.favoured.find((id) => byId.has(id)) ?? search.matched.find((id) => byId.has(id));
        if (best) {
          rise(best);
          return;
        }
        // No match either: the dozing Librarian alone, the books gone, and searches that do find a book under it,
        // with no line.
        scene.current = "away";
        clear();
        setMode("gone");
        go({ kind: "mark", mark: fieldMark });
        play("rest");
        loadCheckedExamples().then((examples) => {
          // The server's examples each find a book; none at all leaves the dozing pair alone (Josef, 2026-12-08).
          if (scene.current !== "away" || !examples.length) return;
          setAwayTries(examples.slice(0, 3));
          setNothing(true);
        });
      });
    }
  }, [search.phase, search.picks.length, search.question, search.pending, search.resting]);

  // Later picks join the row behind the best, in their order.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new pick
  useEffect(() => {
    if (scene.current !== "up" && scene.current !== "rising") return;
    setUp((now) => (now ? { ...now, row: rowOrder(now.row[now.at]?.id ?? null) } : now));
  }, [search.picks.length]);

  // ---------- The refine question (Josef, 2026-12-10: books first, then one question) ----------
  // For a vague need the Librarian's question comes after the books, once the best is up and the spectacles have
  // parked: the panel unfolds under the field and the spectacles fly into its mark. Answering it is a new search with
  // the answer as a chip (the chips' effect takes the books back into the wheel); its × or Esc closes it and the
  // books and their reasons stay.
  // biome-ignore lint/correctness/useExhaustiveDependencies: opens on the book settling or the question arriving
  useEffect(() => {
    if (!settled || !search.question || question.open || question.closing) return;
    setQuestion({ open: true, closing: false, words: false, asked: search.question });
    go({ kind: "mark", mark: questionMark }, { kind: "left" });
    play("listen");
    at(PANEL_MS + MARK_LAND, () => setQuestion((now) => ({ ...now, words: true })));
  }, [settled, search.question]);

  function refineClosed() {
    setQuestion((now) => ({ ...now, open: false, closing: true, exiting: true }));
    at(CLOSE_MS, () => {
      setQuestion({ open: false, closing: false, words: false });
      // The spectacles go back where they were parked, by the book's words or at the field's end.
      go({ kind: "mark", mark: parkedWithNote.current ? heroMark : fieldMark });
      play(dozing.current ? "rest" : "listen");
    });
  }

  // ---------- 5. The best book comes up, the row forms, the spectacles park ----------
  function rowOrder(best: string | null): BookCard[] {
    const ids = [
      ...(best ? [best] : []),
      ...search.picks.map((pick) => pick.book_id),
      ...search.favoured,
      // The final query's own word match, as the Librarian's stream sent it: never the wheel, which may still hold
      // books an unfinished word matched ("hur" kept a concert book through "hurricanes"; QC 2026-12-07).
      ...search.matched,
    ];
    const seen = new Set<string>();
    const row: BookCard[] = [];
    for (const id of ids) {
      const card = byId.get(id);
      if (!card || seen.has(id)) continue;
      seen.add(id);
      row.push(card);
      if (row.length === ROW_MAX) break;
    }
    return row;
  }

  function rise(bestId: string | null) {
    clear();
    const showing = wheelRef.current;
    const best = bestId ?? showing[0]?.card.id ?? null;
    const row = rowOrder(best);
    if (!row.length) return;
    const picked = Boolean(bestId && search.picks.some((pick) => pick.book_id === bestId));
    setMode("up");
    setRowShift(0);
    setRowFormed(false);
    setRisen(row[0]?.id ?? null);
    setUp({
      row,
      at: 0,
      best: picked ? (row[0]?.id ?? null) : null,
      landed: false,
      arrival: { kind: "flat" },
      turn: 0,
      back: null,
    });
    go("watching");
    play("watch");
    // The rest straighten into the row once the best clears the wheel, left to right along the shelf, 30ms apart.
    const look = new Map<string, Look>();
    const order = [...showing].sort(
      (a, b) => Math.abs(stepIn(showing, showing.indexOf(a))) - Math.abs(stepIn(showing, showing.indexOf(b))),
    );
    let last = RISE_MS;
    for (const card of row) {
      const key = showing.find((book) => book.card.id === card.id)?.key;
      if (card.id === row[0]?.id) {
        look.set(key ?? `${card.id}~up`, {
          // One eased curve to the spot (no spring: its overshoot and late settle read as a snap), which the 3D book
          // takes over part-way along (HANDOFF_MS).
          motion: `transform ${RISE_MS}ms ${RISE_EASE}, --tone ${RISE_MS}ms ease`,
          from: key ? undefined : under(wheelPlace(0, W)),
        });
        continue;
      }
      const wheelRank = order.findIndex((book) => book.card.id === card.id);
      const index = row.indexOf(card);
      if (wheelRank >= 0 && key) {
        const was = wheelPlace(stepIn(showing, showing.indexOf(order[wheelRank] as Keyed)), W);
        const to = rowPlace(index);
        const distance = Math.hypot(was.x - to.x, H2 - to.y);
        const ms = Math.round(460 + 180 * Math.min(1, distance / 1100));
        const delay = ROW_AFTER + index * ROW_APART;
        look.set(key, shelving(ms, delay));
        last = Math.max(last, delay + ms);
      } else {
        // Not in the wheel: it rises into its place in the row after the others.
        const delay = ROW_AFTER + (showing.length + index) * ROW_APART;
        look.set(`${card.id}~row`, { enterMs: 420, delay, from: under(rowPlace(index)) });
        last = Math.max(last, delay + 420);
      }
    }
    setLooks(look);
    setWheel(
      row.map((card) => ({
        card,
        key:
          showing.find((book) => book.card.id === card.id)?.key ??
          (card.id === row[0]?.id ? `${card.id}~up` : `${card.id}~row`),
      })),
    );
    // Part-way up, the 3D book takes over from the flat one where it stands and carries on along the same curve,
    // turning from flat to its three-quarter rest as it comes, so the move and the turn end together (Josef
    // 2026-12-09: one movement, not a rise and then a turn). The floor takes its colour.
    at(HANDOFF_MS, () => {
      const best = row[0]?.id;
      // Without these (an older browser, a test's DOM) the 3D book simply lands where the flat one is going.
      const able =
        typeof DOMMatrixReadOnly !== "undefined" && typeof CSSTransition !== "undefined" && !reducedMotion();
      const book =
        best && able
          ? layer.current?.querySelector<HTMLElement>(`.sw-books .sh-book[data-id="${best}"]`)
          : null;
      const cover = book?.querySelector<HTMLElement>(".sh-book-open");
      const box = cover?.getBoundingClientRect();
      // Its tilt (the wheel's fan, easing to upright) and true width: the box of a tilted book is wider than it.
      const matrix = book ? new DOMMatrixReadOnly(getComputedStyle(book).transform) : null;
      const angle = matrix ? Math.atan2(matrix.b, matrix.a) : 0;
      const ratio = cover?.offsetWidth ? cover.offsetHeight / cover.offsetWidth : 1;
      const trueWidth = box ? box.width / (Math.abs(Math.cos(angle)) + ratio * Math.abs(Math.sin(angle))) : 0;
      // The moment that measure shows, on the clock the book's own move runs on: Chrome samples a move at the frame's
      // time and Safari at the moment it is read, and the move's start plus its current time is right in both.
      const going = book
        ?.getAnimations?.()
        .find((one) => one instanceof CSSTransition && one.transitionProperty === "transform");
      const at =
        going?.startTime != null && going.currentTime != null
          ? Number(going.startTime) + Number(going.currentTime)
          : Number(document.timeline?.currentTime ?? performance.now());
      setUp((now) =>
        now
          ? {
              ...now,
              landed: true,
              arrival: box?.width
                ? {
                    kind: "flat",
                    fly: {
                      from: {
                        x: box.left + box.width / 2,
                        y: box.top + box.height / 2,
                        width: trueWidth,
                        angle: (angle * 180) / Math.PI,
                      },
                      ms: RISE_MS - HANDOFF_MS,
                      at,
                    },
                  }
                : now.arrival,
            }
          : now,
      );
      const art = row[0] ? artFor(row[0].id, row[0].design) : null;
      setFloor({ colour: art?.halo ?? null, ms: 600 });
    });
    // The shade under the books fades in as the last of them settle (WheelSearch.css, .sw-tone), not after.
    at(Math.max(RISE_MS, last - SHADE_IN_MS), () => setRowFormed(true));
    // Then the spectacles park in the book's words (or, with no note, at the field's end).
    at(RISE_MS + TURN_MS, () => {
      scene.current = "up";
      park(picked);
      parkedWithNote.current = picked;
      setSettled(true);
    });
  }

  function park(withNote: boolean) {
    if (withNote) {
      go({ kind: "mark", mark: heroMark }, { kind: "left" });
      play("listen");
      at(480, () => setWords("mark"));
      at(480 + REVEAL_MS, () => setWords("all"));
      at(480 + REVEAL_MS + 3 * 60 + 200, () => setChevrons(true));
    } else {
      go({ kind: "mark", mark: fieldMark });
      play(dozing.current ? "rest" : "listen");
      setWords("all");
      at(260, () => setChevrons(true));
    }
  }

  // ---------- 6. Nothing found ----------
  function nothingFits() {
    clear();
    setMode("gone");
    // The last books sink under the bottom edge, outer first, 40ms apart; the spectacles look along the floor.
    const showing = wheelRef.current;
    const outer = sides(showing.length).right;
    const look = new Map<string, Look>();
    showing.forEach((book, rank) => {
      const step = stepIn(showing, rank);
      look.set(book.key, {
        motion: `transform ${SINK_MS}ms cubic-bezier(0.4, 0, 1, 1)`,
        delay: (outer - Math.abs(step)) * 40,
      });
    });
    setLooks(look);
    const floorY = HEADER + (size.height - covered) * 0.72;
    go({ kind: "point", x: size.width * 0.3, y: floorY, w: 120 });
    play("away");
    at(AWAY_MS / 2, () => go({ kind: "point", x: size.width * 0.7, y: floorY, w: 120 }));
    at(AWAY_MS, () => {
      go("hello");
      play("listen");
      at(480, () => setNothing(true));
    });
  }

  // ---------- Back into the wheel: a key while a book is up, or after nothing ----------
  function backToWheel() {
    clear();
    dozing.current = false;
    setNothing(false);
    setAwayTries(null);
    setWords("hidden");
    setChevrons(false);
    setRowFormed(false);
    setQuestion({ open: false, closing: false, words: false });
    setSettled(false);
    setLifted(new Set());
    setFloor({ colour: null, ms: 600 });
    setUp(null);
    setRisen(null);
    setMode("wheel");
    // The books travel back from wherever they are; the target's move follows from them.
    const look = new Map<string, Look>();
    for (const book of wheelRef.current) look.set(book.key, travel(420));
    setLooks(look);
    const showing = wheelRef.current;
    const kept = showing
      .filter((book) => target.some((card) => card.id === book.card.id))
      .slice(0, WHEEL_SIZE);
    wheelRef.current = kept.length ? kept : showing.slice(0, 0);
  }

  // ---------- 5. Stepping sideways: the book is up at once and only turns into place ----------
  const step = useCallback((by: 1 | -1) => {
    setUp((now) => {
      if (!now) return now;
      const next = Math.max(0, Math.min(now.row.length - 1, now.at + by));
      if (next === now.at) return now;
      return {
        ...now,
        at: next,
        arrival: { kind: "side", from: by },
        turn: now.turn + 1,
        landed: true,
        back: now.row[now.at]?.id ?? null,
      };
    });
  }, []);
  const show = useCallback((index: number) => {
    setUp((now) => {
      if (!now || index === now.at) return now;
      return {
        ...now,
        at: index,
        arrival: { kind: "side", from: index > now.at ? 1 : -1 },
        turn: now.turn + 1,
        landed: true,
        back: now.row[now.at]?.id ?? null,
      };
    });
  }, []);
  // The words, the floor and the spectacles follow each step.
  const upCard = up ? up.row[up.at] : undefined;
  const upId = upCard?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new book up
  useEffect(() => {
    if (!up || !upCard || up.turn === 0) return;
    clear();
    if (up.back) {
      setGhost({ id: up.back, turn: up.turn });
      // Its words fade (STEP_FADE_MS) and its 3D book slides down and dissolves (SWAP_OUT_MS).
      at(Math.max(STEP_FADE_MS, SWAP_OUT_MS), () => setGhost(null));
    }
    const art = artFor(upCard.id, upCard.design);
    setFloor({ colour: art.halo, ms: 300 });
    setWords("all");
    setChevrons(true);
    if (noteFor(upCard)) {
      go({ kind: "mark", mark: heroMark }, { kind: "left" });
      play("listen");
    } else if (spot.kind !== "mark" || spot.mark !== fieldMark) {
      go({ kind: "mark", mark: fieldMark });
      play(dozing.current ? "rest" : "listen");
    }
    // The book that was up is drawn over its place, unseen; then it is set down into it.
    at(40, () => setUp((now) => (now ? { ...now, back: null, landing: now.back } : now)));
  }, [upId]);

  // Holding a chevron or an arrow key steps once per 300ms.
  const holding = useRef<ReturnType<typeof setInterval>>(undefined);
  const hold = (by: 1 | -1) => {
    step(by);
    clearInterval(holding.current);
    holding.current = setInterval(() => step(by), STEP_REPEAT);
  };
  const release = () => clearInterval(holding.current);
  useEffect(() => () => clearInterval(holding.current), []);
  useEffect(() => {
    if (mode !== "up") return;
    let lastKey = 0;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea, [contenteditable]")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const now = performance.now();
      if (event.repeat && now - lastKey < STEP_REPEAT) return;
      lastKey = now;
      step(event.key === "ArrowRight" ? 1 : -1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mode, step]);

  // ---------- Where every book stands now ----------
  function rowPlace(index: number): Place {
    const x = ROW_X + index * ROW_STEP + ROW_W / 2 - size.width / 2;
    return { ...standing(x, LEDGE_UP, ROW_W / W, 30 - Math.min(index, 20)), tone: 0 };
  }
  function heroFlat(): Place {
    // The flat book the 3D one takes over from, at the 3D front's size (its depth brings it a hair closer).
    const depth = (44 * hero.bookW) / 340 / 2;
    const near = 1700 / (1700 - depth);
    const foot = hero.centre + (hero.bookH * near) / 2;
    return standing(
      hero.bookLeft + hero.bookW / 2 - size.width / 2,
      pageH - foot,
      (hero.bookW * near) / W,
      50,
    );
  }
  const staged: StagedBook[] = wheel.map((book, rank) => {
    const look = looks.get(book.key) ?? {};
    const card = book.card;
    if (mode === "up" && up) {
      const index = up.row.findIndex((other) => other.id === card.id);
      const isUp = index === up.at;
      const rising = card.id === risen && !up.landed;
      const place = rising ? heroFlat() : rowPlace(Math.max(0, index));
      return {
        card,
        key: book.key,
        place,
        ...look,
        hidden: isUp && !rising,
        // Chosen from the row (a click, a step), it slides up out of the row and dissolves as the 3D book turns in.
        fadeUp: isUp && up.arrival.kind === "side",
        instant: isUp && up.landed,
        landing: isUp
          ? undefined
          : up.back === card.id
            ? ("from" as const)
            : up.landing === card.id
              ? ("to" as const)
              : undefined,
        shift: rising ? 0 : "row",
        shiftMs: phone && !dragging ? 260 : 0,
      };
    }
    const step = stepIn(wheel, rank);
    let place = wheelPlace(step, W);
    if (mode === "gone") place = under(place);
    if (sink) place = { ...place, y: place.y + sink };
    if (lifted.has(card.id)) place = { ...place, y: place.y - choiceLift };
    return { card, key: book.key, place, ...look };
  });

  // ---------- The floor and the row's shade (shadow 3) ----------
  const floorTop = pageH - geo.colour * (size.height + HEADER);
  const floorH = pageH - floorTop;
  const inkTop = size.height - geo.ink * (size.height + HEADER);
  const upColour = floor.colour;
  // The row's shade, drawn again only when the row, its place or the floor's colour changes: some thousand dots, it
  // took 56ms, and every render with a book up drew it afresh. And deferred: a new book up recolours the floor, and its
  // dots are drawn between frames, not in the frame the swap starts in (the floor's colour itself fades over 300ms).
  const upRow = mode === "up" && up && !lone ? up.row : null;
  const upAt = up?.at ?? 0;
  const rowTopOnFloor = hero.rowTop - floorTop;
  const toneNode = useMemo(() => {
    if (!upRow || !upColour || !size.width) return null;
    const grid = floorGrid(upColour, floorH, page);
    const groups: ToneGroup[] = [];
    upRow.forEach((card, index) => {
      const x = ROW_X + index * ROW_STEP + rowShift;
      if (x > size.width + 40 || x + ROW_W < -40) return;
      const cells =
        index === upAt
          ? slotShade(grid, x, rowTopOnFloor, ROW_W, ROW_W * BOOK_RATIO)
          : bookShade(grid, x, rowTopOnFloor, ROW_W, ROW_W * BOOK_RATIO);
      groups.push({ key: `${card.id}-${index === upAt ? "slot" : "book"}`, cells, hidden: !rowFormed });
    });
    if (!groups.length) return null;
    return (
      <Tone
        className="sw-tone"
        grid={grid}
        groups={groups}
        style={
          {
            top: `${floorTop}px`,
            width: `${size.width}px`,
            height: `${floorH}px`,
            "--drawn-shift": `${rowShift}px`,
          } as CSSProperties
        }
      />
    );
  }, [
    upRow,
    upAt,
    upColour,
    size.width,
    floorH,
    floorTop,
    rowTopOnFloor,
    rowShift,
    rowFormed,
    page,
    ROW_X,
    ROW_STEP,
    ROW_W,
  ]);
  const tone = useDeferredValue(toneNode);

  // The row scrolls sideways like a shelf.
  const rowWidth = up ? ROW_X * 2 + up.row.length * ROW_STEP - (ROW_STEP - ROW_W) : 0;
  const rowLeast = Math.min(0, size.width - rowWidth);
  const scrolling = useRef({ on: false, least: 0 });
  scrolling.current = { on: mode === "up" && !phone, least: rowLeast };
  /** Puts the row at `to` now (a drag) or eases it there over the next frames (a wheel), with no render. */
  const moveRow = (to: number, ease: boolean) => {
    shiftTarget.current = to;
    if (!ease) {
      cancelAnimationFrame(shiftFrame.current);
      shiftFrame.current = 0;
      liveShift.current = to;
      layer.current?.style.setProperty("--row-shift", `${to}px`);
      return;
    }
    if (shiftFrame.current) return;
    const tick = () => {
      const gap = shiftTarget.current - liveShift.current;
      // A trackpad's small steps are followed exactly; a mouse wheel's notch glides over a few frames.
      liveShift.current = Math.abs(gap) > 40 ? liveShift.current + gap * 0.35 : shiftTarget.current;
      layer.current?.style.setProperty("--row-shift", `${liveShift.current}px`);
      shiftFrame.current = liveShift.current === shiftTarget.current ? 0 : requestAnimationFrame(tick);
    };
    shiftFrame.current = requestAnimationFrame(tick);
  };
  /** The row's place becomes the page's: the shade is drawn there, and a phone's snap eases from it. */
  const restRow = (to: number) => {
    shiftTarget.current = to;
    setRowShift(to);
    setShiftSet((n) => n + 1);
  };
  // The committed place, written to the variable as it renders: a reset, a snap, or the end of a scroll.
  // biome-ignore lint/correctness/useExhaustiveDependencies: shiftSet re-writes an unchanged place after a drag
  useLayoutEffect(() => {
    cancelAnimationFrame(shiftFrame.current);
    shiftFrame.current = 0;
    liveShift.current = rowShift;
    shiftTarget.current = rowShift;
    layer.current?.style.setProperty("--row-shift", `${rowShift}px`);
  }, [rowShift, shiftSet]);
  // The row scrolls sideways like a shelf. A listener of its own, not React's: React's wheel listener is passive, so
  // it couldn't keep a sideways swipe from going on to Safari's back and forward.
  // biome-ignore lint/correctness/useExhaustiveDependencies: moveRow and restRow read only refs and setters
  useEffect(() => {
    const element = books_.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const { on, least } = scrolling.current;
      if (!on) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (sideways) event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      const delta = (sideways ? event.deltaX : event.deltaY) * unit;
      const to = Math.max(least, Math.min(0, shiftTarget.current - delta));
      moveRow(to, true);
      if (shiftRest.current) clearTimeout(shiftRest.current);
      shiftRest.current = setTimeout(() => restRow(shiftTarget.current), SHIFT_REST_MS);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", onWheel);
      if (shiftRest.current) clearTimeout(shiftRest.current);
      cancelAnimationFrame(shiftFrame.current);
    };
  }, []);

  // A phone: the row is dragged sideways and snaps to a book; a swipe across the book up top or its words steps.
  const onPointerDown = (event: ReactPointerEvent) => {
    if (!phone || mode !== "up") return;
    const row = Boolean((event.target as Element).closest(".sw-books"));
    drag.current = { x: event.clientX, y: event.clientY, shift: liveShift.current, row, moved: false };
    dragged.current = false;
  };
  const onPointerMove = (event: ReactPointerEvent) => {
    const now = drag.current;
    if (!now?.row) return;
    const dx = event.clientX - now.x;
    if (!now.moved && Math.abs(dx) < 6) return;
    if (!now.moved && Math.abs(event.clientY - now.y) > Math.abs(dx)) {
      drag.current = null;
      return;
    }
    if (!now.moved) setDragging(true);
    now.moved = true;
    dragged.current = true;
    moveRow(Math.max(rowLeast - 40, Math.min(40, now.shift + dx)), false);
  };
  const onPointerUp = (event: ReactPointerEvent) => {
    const now = drag.current;
    drag.current = null;
    if (!now) return;
    const dx = event.clientX - now.x;
    if (now.row) {
      if (!now.moved) return;
      setDragging(false);
      // Snaps so a book's left edge meets the row's start.
      restRow(Math.max(rowLeast, Math.min(0, Math.round(liveShift.current / ROW_STEP) * ROW_STEP)));
      return;
    }
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(event.clientY - now.y)) step(dx < 0 ? 1 : -1);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measured for each book up and each reveal
  useLayoutEffect(() => {
    const element = words_.current;
    if (!element) return;
    const measure = () => setWordsHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [upId, up?.turn]);

  // The words' middle, beside the book's: the layout keeps them clear of the threads and the row.
  const wordsAt = phone ? hero.wordsTop : hero.centre;

  // ---------- The words beside the book ----------
  /** The Librarian's line over a book up top, or null. The best pick has its why. A near pick has the heading that owns
   * up to it instead, so a near book never passes for what was asked (Josef; QC 2026-12-07): a heading about the
   * question ("Nothing on hurricanes yet, but…") covers every near pick; one that names a person ("Hannah Brennan's
   * book, if that's who you meant.") covers that person's books, and another author's pick has its own why (UI
   * Design, 2026-12-07). */
  function noteFor(card: BookCard | undefined): string | null {
    const said = card && search.picks.find((one) => one.book_id === card.id);
    if (!card || !said) return null;
    const heading = search.heading;
    if (said.match === "near" && heading) {
      const named = search.picks.some((one) => {
        const author = byId.get(one.book_id)?.author_name;
        return Boolean(author && heading.includes(author));
      });
      return !named || heading.includes(card.author_name) ? heading : said.why;
    }
    // Every pick has its why over its quote, the second and third as the first (Josef 2026-12-09).
    return said.why || null;
  }

  // A step cross-fades the Librarian's line (120ms) when it changes; when both books have the same line, it holds:
  // the leaving copy hides and the new one doesn't fade (UI Design, 2026-12-07).
  useLayoutEffect(() => {
    const element = layer.current;
    if (!ghost || !element) return;
    const leaving = element.querySelector(".sw-words[data-leaving]");
    const coming = element.querySelector(".sw-words:not([data-leaving])");
    const was = leaving?.querySelector(".sw-note");
    const is = coming?.querySelector(".sw-note");
    if (!was || !is || was.textContent !== is.textContent) return;
    // The same line a little higher or lower (the words below it are longer or shorter): it doesn't fade again, it
    // glides to its new top with the spectacles in its mark (UI Design 2026-12-08, polish 10).
    const shift = was.getBoundingClientRect().top - is.getBoundingClientRect().top;
    for (const words of [leaving, coming])
      for (const part of words?.querySelectorAll<HTMLElement>(".sw-label, .sw-note, .sw-rule") ?? []) {
        part.dataset.hold = "";
        if (words === coming && Math.abs(shift) > 1 && !reducedMotion() && typeof part.animate === "function")
          part.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], {
            duration: 420,
            easing: TRAVEL,
          });
      }
  }, [ghost]);

  const pick = upCard ? search.picks.find((one) => one.book_id === upCard.id) : undefined;

  /** The book up top opens, from its Open or from the book itself (Josef 2026-12-09: it turns to face the pointer
   *  on hover, and a click opens it from there). */
  function openUp() {
    if (!upCard) return;
    // Before the 3D book lands, the risen flat book is the one that opens.
    const front =
      heroFront.current ??
      [...(layer.current?.querySelectorAll<HTMLElement>(".sh-book") ?? [])].find(
        (element) => element.dataset.id === upCard.id,
      );
    if (front) onOpen(upCard, front, pick?.chapter_id);
  }

  // ---------- Room for the refine question (SearchRefine, Josef 2026-12-11) ----------
  // While it is open, nothing sits behind it. A desktop's book up top shrinks to at most 0.86 and moves down to stand
  // 24px under the panel and 32px over the row, its words and chevrons moving with it; the row stays. On a phone the
  // whole page under the field moves down by the panel's height. Both come back on its X or an answer.
  const refining = mode === "up" && question.open && !question.closing && questionBottom !== null;
  let refine = { y: 0, scale: 1, centre: 0, words: 0, page: 0 };
  if (refining && phone) {
    refine = { ...refine, page: Math.max(0, questionBottom - HEADER) };
  } else if (refining) {
    const top = questionBottom - HEADER + REFINE_GAP;
    const floor = (lone ? size.height : hero.rowTop) - REFINE_ROW_GAP;
    const scale = Math.max(REFINE_LEAST, Math.min(REFINE_SCALE, (floor - top) / hero.bookH));
    const y = Math.max(0, top - hero.bookTop);
    const centre = hero.bookTop + y + (scale * hero.bookH) / 2 - hero.centre;
    // The words follow the book, but never down onto the row: their Open stays clear of it on a short window.
    const words = lone
      ? centre
      : Math.max(0, Math.min(centre, hero.rowTop - REFINE_WORDS_CLEAR - wordsAt - wordsHeight / 2));
    refine = { y, scale, centre, words, page: 0 };
  }

  const heroStyle = {
    left: `${hero.bookLeft}px`,
    top: `${hero.bookTop}px`,
  } as CSSProperties;

  const node = (
    <div
      className="sw-layer"
      ref={layer}
      data-mode={mode}
      data-phone={phone || undefined}
      data-scroll={(!phone && mode === "up" && pageH > size.height) || undefined}
      data-refining={refining || undefined}
      style={
        {
          "--floor-ms": `${floor.ms}ms`,
          ...(upColour ? { "--halo": upColour } : {}),
          ...(squeeze > 0 ? sayAt(phone, squeeze, HEADER) : {}),
          "--refine-y": `${refine.y}px`,
          "--refine-s": refine.scale,
          "--refine-centre": `${refine.centre}px`,
          "--refine-words": `${refine.words}px`,
          "--refine-page": `${refine.page}px`,
        } as CSSProperties
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
      }}
    >
      <div className="sw-page" style={{ height: `${pageH}px` }}>
        <div
          className="sw-floor sw-floor-ink"
          data-on={!upColour || undefined}
          style={{ top: `${inkTop}px` }}
        />
        <div
          className="sw-floor sw-floor-colour"
          data-on={Boolean(upColour) || undefined}
          style={{ top: `${floorTop}px` }}
        />
        {tone}
        {mode === "up" && !lone && <div className="sw-ledge" style={{ bottom: `${LEDGE_UP - 16}px` }} />}
        {hello !== "off" && (
          // The lifted wheel takes the hello line's place: the field's own prompt asks instead.
          <p className="sw-say" data-out={hello === "out" || midway || !fit.line || undefined}>
            What are you trying to figure out?
          </p>
        )}
        {nothing && (
          <div
            className="sw-nothing"
            role="status"
            ref={nothingRef}
            style={
              covered
                ? ({ "--kb": `${covered}px`, "--nothing-h": `${nothingH}px` } as CSSProperties)
                : undefined
            }
            data-keyboard={covered > 0 || undefined}
          >
            {!awayTries && (
              <p className="sw-say">{search.heading || "Nothing on the shelf fits that yet."}</p>
            )}
            {(awayTries ?? search.tries).length > 0 && (
              <p className="sw-try">
                {(awayTries ?? search.tries).slice(0, 3).map((word, index) => (
                  <button
                    key={word}
                    type="button"
                    className="sw-chip"
                    style={{ "--at": index } as CSSProperties}
                    onClick={() => search.setText(word)}
                  >
                    {word}
                  </button>
                ))}
              </p>
            )}
          </div>
        )}
        <section
          ref={books_}
          className="sw-books"
          aria-label="Books"
          // The lift is the wheel's alone: with a book up, the row stays on its ledge under the keyboard rather than
          // riding over the book's words (QC 2026-12-07, iOS).
          // Nor does a wheel that has dropped away (nothing found) come back up between the chips and the keyboard.
          style={
            wheelUp && mode === "wheel"
              ? { transform: `translateY(${-wheelUp}px) scale(${keysScale})` }
              : undefined
          }
        >
          <Stage
            books={staged}
            width={W}
            label="Books"
            exitOf={exitOf}
            onInterest={interest}
            onOpen={(card, element) => {
              if (dragged.current) return;
              // In the fan a book opens from where it stands, tilt and all (Josef, 2026-12-15).
              if (mode === "wheel") onOpen(card, element);
              if (mode !== "up" || !up) return;
              const index = up.row.findIndex((other) => other.id === card.id);
              if (index >= 0) show(index);
            }}
          />
        </section>
        {mode === "up" && up && upCard && up.landed && (
          <HeroBook
            key={`book-${upCard.id}-${up.turn}`}
            after={up.back && up.arrival.kind === "side" ? SWAP_OUT_MS : 0}
            ref={heroFront}
            card={upCard}
            width={hero.bookW}
            arrival={up.arrival}
            yaw={phone ? PHONE_YAW : undefined}
            style={heroStyle}
            onOpen={openUp}
          />
        )}
        {/* The book that was up slides down out of its place and dissolves, under the one turning in. */}
        {mode === "up" &&
          up &&
          ghost &&
          !reducedMotion() &&
          (() => {
            const card = byId.get(ghost.id);
            if (!card) return null;
            return (
              <HeroBook
                key={`leaving-${card.id}-${ghost.turn}`}
                card={card}
                width={hero.bookW}
                arrival={{ kind: "still" }}
                yaw={phone ? PHONE_YAW : undefined}
                style={{ ...heroStyle, "--swap-out": `${SWAP_OUT_MS}ms` } as CSSProperties}
                leaving
              />
            );
          })()}
        {mode === "up" &&
          up &&
          ghost &&
          (() => {
            const card = byId.get(ghost.id);
            if (!card) return null;
            const said = search.picks.find((one) => one.book_id === card.id);
            return (
              <article
                className="sw-words"
                key={`ghost-${card.id}-${ghost.turn}`}
                data-shown="all"
                data-stepped
                data-leaving
                aria-hidden="true"
                inert
                style={
                  {
                    left: `${hero.wordsLeft}px`,
                    top: `${wordsAt}px`,
                    width: `${hero.words}px`,
                  } as CSSProperties
                }
              >
                <HeroWords
                  card={card}
                  pick={said ?? null}
                  quote={said ? null : (search.quotes[card.id] ?? null)}
                  note={noteFor(card)}
                  mark={() => undefined}
                  onOpen={() => undefined}
                />
              </article>
            );
          })()}
        {mode === "up" && up && upCard && (
          <article
            className="sw-words"
            key={`words-${upCard.id}-${up.turn}`}
            ref={words_}
            data-shown={words}
            data-stepped={up.turn > 0 || undefined}
            style={
              {
                left: `${hero.wordsLeft}px`,
                top: `${wordsAt}px`,
                width: `${hero.words}px`,
              } as CSSProperties
            }
            aria-label={`${upCard.title}, by ${upCard.author_name}`}
          >
            <HeroWords
              card={upCard}
              pick={pick ?? null}
              quote={pick ? null : (search.quotes[upCard.id] ?? null)}
              note={noteFor(upCard)}
              mark={(element) => {
                heroMark.current = element;
              }}
              onOpen={openUp}
            />
          </article>
        )}
        {/* Off the window's edge (768 wide) they would be reached by Tab and never seen: then the row and arrow keys
            step instead (Quality 2026-12-08). */}
        {mode === "up" &&
          up &&
          !phone &&
          !lone &&
          hero.chevronLeft >= 0 &&
          hero.chevronRight + CHEVRON <= size.width && (
            <div
              className="sw-chevrons"
              data-shown={chevrons || undefined}
              style={{ top: `${hero.centre - CHEVRON / 2}px` }}
            >
              <button
                type="button"
                className="sw-chevron"
                style={{ left: `${hero.chevronLeft}px` }}
                aria-label="The book before"
                disabled={up.at === 0}
                onPointerDown={() => hold(-1)}
                onPointerUp={release}
                onPointerLeave={release}
                onPointerCancel={release}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    step(-1);
                  }
                }}
              >
                <Chevron back />
              </button>
              <button
                type="button"
                className="sw-chevron"
                style={{ left: `${hero.chevronRight}px` }}
                aria-label="The next book"
                disabled={up.at >= up.row.length - 1}
                onPointerDown={() => hold(1)}
                onPointerUp={release}
                onPointerLeave={release}
                onPointerCancel={release}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    step(1);
                  }
                }}
              >
                <Chevron />
              </button>
            </div>
          )}
      </div>
    </div>
  );

  // The question unfolds from the field's bottom edge (round 1's panel), the spectacles flying into its mark.
  const asked = question.asked ?? search.question;
  const questionShown = (question.open || question.closing) && asked;
  const questionNode = questionShown ? (
    <div
      ref={measureQuestion}
      className="sh-question-place sw-question"
      style={closeX === null ? undefined : ({ "--close-x": `${closeX}px` } as CSSProperties)}
      data-closing={question.closing || undefined}
      data-words={question.words || undefined}
      inert={question.exiting || undefined}
    >
      <QuestionPanel
        key={asked.question}
        question={asked}
        mark={(element) => {
          questionMark.current = element;
        }}
        onPreview={(ids) => setLifted(new Set(ids ?? []))}
        onAnswer={(given) => search.answer(given)}
        onDismiss={() => {
          search.dismissQuestion();
          refineClosed();
        }}
      />
    </div>
  ) : null;

  return (
    <>
      {createPortal(node, document.body)}
      {questionNode && createPortal(questionNode, document.body)}
      <Specs
        spot={spot}
        approach={approach}
        expression={expression.name}
        then={expression.then}
        measure={(up?.turn ?? 0) + Math.round(lift)}
      />
    </>
  );
}

function Chevron({ back }: { back?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

/** A words-search quote with its matches in bold: at most the first two, as the server's ranges give them (offsets
 *  into the quote as sent, so they are taken before any trim moves them). Concept quotes have none. */
function Marked({ text, quote }: { text: string; quote: WordsQuote }) {
  const shift = quote.quote.indexOf(text);
  const ranges = (quote.kind === "concept" ? [] : quote.matches)
    .flatMap(([start, end]) => (start == null || end == null ? [] : [[start - shift, end - shift] as const]))
    .filter(([start, end]) => start >= 0 && end <= text.length && start < end)
    .sort((a, b) => a[0] - b[0])
    .filter((range, index, all) => index === 0 || range[0] >= (all[index - 1]?.[1] ?? 0))
    .slice(0, 2);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    parts.push(text.slice(at, start), <strong key={start}>{text.slice(start, end)}</strong>);
    at = end;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

/** The words beside the book up top (round 2, 2), under the Librarian's line when the book has one (`noteFor`). */
function HeroWords({
  card,
  pick,
  quote,
  note,
  mark,
  onOpen,
}: {
  card: BookCard;
  pick: { why: string; sentence: string; chapter_id: string; chapter_title: string } | null;
  /** How a words-search book came up (not a pick): its sentence, a hidden fact, or a related idea's sentence. */
  quote: WordsQuote | null;
  note: string | null;
  mark: (element: HTMLSpanElement | null) => void;
  onOpen: () => void;
}) {
  const chapter = useChapterNumber(card.id, pick?.chapter_id ?? quote?.chapter_id ?? undefined);
  const said = quote?.quote.trim();
  return (
    <>
      {note && pick && (
        <>
          <p className="sw-label">
            <span className="sw-mark" ref={mark} aria-hidden="true" />
            <span className="sw-reveal">The Librarian</span>
          </p>
          <p className="sw-note sw-reveal">{note}</p>
          <hr className="sw-rule sw-reveal" />
        </>
      )}
      {pick ? (
        <blockquote className="sw-sentence sw-fade" style={{ "--at": 0 } as CSSProperties}>
          “{pick.sentence}”
        </blockquote>
      ) : quote && said ? (
        // A words-search book (board MatchMark, option C, Josef 2026-12-09): its own sentence with the typed words in
        // bold; a hidden fact's phrase, bold but unquoted, since they aren't the author's words; or the sentence a
        // related idea came from, unmarked, under its chapter's title.
        <>
          {quote.kind === "concept" && quote.chapter_title && (
            <p className="sw-chapter sw-fade" style={{ "--at": 0 } as CSSProperties}>
              {quote.chapter_title}
            </p>
          )}
          <blockquote className="sw-sentence sw-fade" style={{ "--at": 0 } as CSSProperties}>
            {quote.kind === "fact" ? (
              <Marked text={said} quote={quote} />
            ) : (
              <>
                “<Marked text={said} quote={quote} />”
              </>
            )}
          </blockquote>
        </>
      ) : card.blurb?.trim() ? (
        // A book that isn't a pick: the cover up top already shows its title; its blurb, in the same quotation marks
        // as a pick's sentence (Josef 2026-12-09).
        <blockquote className="sw-sentence sw-fade" style={{ "--at": 0 } as CSSProperties}>
          “{card.blurb.trim()}”
        </blockquote>
      ) : (
        // No blurb: its title here, never only a name and Open (Josef 2026-12-08: a step to such a book left the
        // words empty). A title isn't a quote, so it has no marks.
        <p className="sw-sentence sw-fade" style={{ "--at": 0 } as CSSProperties}>
          {card.title}
        </p>
      )}
      <p className="sw-from sw-fade" style={{ "--at": 1 } as CSSProperties}>
        {card.author_name}
        {(pick || quote?.chapter_id) && chapter ? ` · Chapter ${chapter}` : ""}
      </p>
      <p className="sw-open sw-fade" style={{ "--at": 2 } as CSSProperties}>
        <button type="button" className="button button-primary" onClick={onOpen}>
          Open
        </button>
      </p>
    </>
  );
}
