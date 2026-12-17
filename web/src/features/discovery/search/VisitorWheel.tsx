import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { artFor } from "../../../ui/art/bookArt";
import type { ExpressionName } from "../../../ui/rig";
import { reducedMotion } from "../../interview/librarian/pen";
import type { BookCard } from "../BookReader";
import { between, coveredBy, fitStage, KEYS_MIN_W, type Stack, widest } from "./fit";
import { BOOK_RATIO, type Place } from "./hand";
import { spring } from "./motion";
import { type Approach, Specs, type Spot } from "./Specs";
import { interest, Stage, type StagedBook } from "./Stage";
import { sides, stepOf, WHEEL_SIZE, wheelPlace } from "./wheel";
import "./WheelSearch.css";
import "./VisitorWheel.css";

// Search for a visitor, the Librarian browses (docs/design/system.md, "Build handoff: search for a visitor"; board
// SearchVisitorA, approved by Josef 2026-12-08). Member search's opening, unchanged (the books rise into the wheel,
// middle first), then the line and the red Join, and a Librarian that reads its way along the wheel while it waits:
// every 4s it glides to the next book, which lifts out of the fan while the floor takes its cover's colour. The first
// key, or a hover on Join, stops it with a Nod. Since 2026-12-14 (Josef) a visitor searches as a member does, a few
// Librarian answers a day; this is their next search once those are spent. It never asks the Librarian: the wheel is
// the shelf as it is.

const LINE = "Join, then tell me what you’re trying to figure out.";

// Member search's opening (round 2, 1), kept as it is.
const OPEN_RISE_MS = 600;
const OPEN_APART = 40;
const AFTER_LANDING = 200;
// Then the line (240ms), Join 200ms after it, and the spectacles once Join is up.
const JOIN_AFTER = 200;
const POP_AFTER = 240;
/** Hello's own length (ui/rig: it ends at 2.0s), before the spectacles start reading. */
const HELLO_MS = 2000;
const BROWSE_EVERY = 4000;
const GLIDE_MS = 900;
const LEAN = 8;
const LIFT_MS = 240;

/** A number at the stack's design size and at its tightest (fit.ts). */
type Pair = readonly [roomy: number, tight: number];
type Geometry = {
  W: number;
  header: number;
  ink: number;
  /** The most the book being read lifts out of the fan: less where that would cover more than `rest` of the
   *  spectacles' height. */
  lift: Pair;
  rest: number;
  reach: number;
  minW: number;
  /** The line's top on the page, its type, and how many lines it takes. */
  sayTop: Pair;
  sayType: Pair;
  lines: number;
  /** Join: under the line by `joinGap`, and `joinH` tall. */
  joinGap: Pair;
  joinH: Pair;
  /** The spectacles: this wide, midway between Join and the books' tops (Josef, 2026-12-15: hung from the books they
   *  stood against Join). `clear` is the least they keep from Join, and `above` the room kept for them over the books. */
  specsW: Pair;
  clear: Pair;
  above: Pair;
};
// Desktop: the line at 196 in 44px type, Join 25 under it (274) and 52 high, the spectacles 150 wide about y 364 over a
// 900 window; a phone: the line's two 28px lines at 268, Join at 380, 48 high, the spectacles 100 wide. Tightest: the line 12 under the header, Join 10 under it and the spectacles 10 under
// Join. The range: two books each side of the middle, or on a phone the three in full view.
const DESK: Geometry = {
  W: 300,
  header: 80,
  ink: 0.48,
  lift: [96, 20],
  rest: 0.5,
  reach: 2,
  minW: 120,
  sayTop: [196, 92],
  sayType: [44, 28],
  lines: 1,
  joinGap: [25, 10],
  joinH: [52, 40],
  specsW: [150, 96],
  clear: [16, 10],
  above: [133, 46],
};
const PHONE: Geometry = {
  W: 196,
  header: 56,
  ink: 0.4,
  lift: [64, 10],
  rest: 0,
  reach: 1,
  minW: 110,
  sayTop: [268, 68],
  sayType: [28, 22],
  lines: 2,
  joinGap: [45, 10],
  joinH: [48, 40],
  specsW: [100, 72],
  clear: [16, 10],
  above: [141, 37],
};
const LINE_HEIGHT = 1.2;
/** The spectacles' height for their width (the glyph is 106 x 40). */
const SPECS_RATIO = 40 / 106;
/** Where the books' tops may rise to with the stack `squeeze` closed up (fit.ts). */
const stackFoot = (geo: Geometry, squeeze: number) => {
  const at = (pair: Pair) => between(pair[0], pair[1], squeeze);
  return (
    at(geo.sayTop) +
    geo.lines * LINE_HEIGHT * at(geo.sayType) +
    at(geo.joinGap) +
    at(geo.joinH) +
    at(geo.clear) +
    // The spectacles over the books, or the book being read lifted out of the fan, whichever reaches higher.
    Math.max(at(geo.above), at(geo.lift) + at(geo.clear))
  );
};
const stackOf = (geo: Geometry): Stack => ({ roomy: stackFoot(geo, 0), tight: stackFoot(geo, 1) });

type Keyed = { card: BookCard; key: string };
type Look = { motion?: string; delay?: number; enterMs?: number; from?: Place };

/** Out and back along the wheel: 0, 1, 2, 1, 0, -1, -2, -1, 0, … for a reach of 2. */
export function browseStep(index: number, reach: number): number {
  if (reach <= 0) return 0;
  const period = 4 * reach;
  const at = ((index % period) + period) % period;
  if (at <= reach) return at;
  if (at <= 3 * reach) return 2 * reach - at;
  return at - 4 * reach;
}

export function VisitorWheel({
  catalog,
  phone = false,
  keyboard = 0,
  typed,
  onJoin,
  onOpen,
}: {
  catalog: BookCard[];
  phone?: boolean;
  /** How far an on-screen keyboard covers the bottom of the window. */
  keyboard?: number;
  /** Something has been typed in the field: the browse stops. */
  typed: boolean;
  onJoin: () => void;
  /** A book of the fan pressed: it opens from there. */
  onOpen?: (card: BookCard, element: HTMLElement) => void;
}) {
  const geo = phone ? PHONE : DESK;
  const layer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  // A short window: the line, Join and the spectacles close up toward the header, then the books get smaller.
  const designW = size.height ? widest(geo.header + size.height, geo.header, geo.W, geo.minW, phone) : geo.W;
  const fit = fitStage(geo.header + size.height, stackOf(geo), designW, geo.minW);
  // Over a touch keyboard, all of it fits what is left above the keys; the wheel is scaled as one (WheelSearch).
  const covered = coveredBy(keyboard, geo.header, size.height);
  const keys =
    covered > 0 ? fitStage(geo.header + size.height - covered, stackOf(geo), fit.W, KEYS_MIN_W) : null;
  const keysScale = keys ? keys.W / fit.W : 1;
  const squeeze = keys ? keys.squeeze : fit.squeeze;
  const at = (pair: Pair) => between(pair[0], pair[1], squeeze);
  const W = fit.W;
  const HEADER = geo.header;
  const H2 = W * BOOK_RATIO;
  const specsW = at(geo.specsW);
  const joinFoot =
    at(geo.sayTop) + geo.lines * LINE_HEIGHT * at(geo.sayType) + at(geo.joinGap) + at(geo.joinH);
  const [wheel, setWheel] = useState<Keyed[]>([]);
  const [looks, setLooks] = useState<Map<string, Look>>(new Map());
  const [line, setLine] = useState(false);
  const [join, setJoin] = useState(false);
  const [reading, setReading] = useState<number | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot>({ kind: "hidden" });
  const [approach, setApproach] = useState<Approach>({ kind: "move" });
  const [tilt, setTilt] = useState(0);
  const [expression, setExpression] = useState<{ name: ExpressionName; then?: ExpressionName }>({
    name: "listen",
  });
  const play = useCallback(
    (name: ExpressionName, then?: ExpressionName) => setExpression({ name, then }),
    [],
  );
  const stopped = useRef(false);
  const popped = useRef(false);
  const at_ = useRef(0);

  // Two timelines: the opening (the line, Join, the pop), which a key never cuts short, and the browse, which it ends.
  const opening = useRef<ReturnType<typeof setTimeout>[]>([]);
  const browsing = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      for (const timer of [...opening.current, ...browsing.current]) clearTimeout(timer);
    },
    [],
  );

  useLayoutEffect(() => {
    const element = layer.current;
    if (!element) return;
    // A DOM without layout (a test's) reads it from the window.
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

  const frontH = 0.92 * H2 * keysScale;
  // The line, Join and the spectacles never go under the books: over a very tall keyboard, or in a
  // very short window (a phone on its side), those stay lower.
  const rise = size.height ? Math.min(covered, HEADER + size.height - frontH - stackFoot(geo, squeeze)) : 0;
  const bookTop = HEADER + size.height - rise - frontH;
  const specsH = specsW * SPECS_RATIO;
  const specsTop = (joinFoot + bookTop - specsH) / 2;
  // Over a keyboard it lifts only as far as its foot stays behind the keys.
  const lift = Math.max(
    0,
    Math.min(keys ? 0.08 * H2 * keysScale : at(geo.lift), bookTop - specsTop - specsH * (1 - geo.rest)),
  );
  /** Over the book `step` places along the wheel, at the browse's height. */
  const over = useCallback(
    (step: number): Spot => {
      const place = wheelPlace(step, W);
      const x = size.width / 2 + Math.sin((place.angle * Math.PI) / 180) * place.pivot * keysScale;
      const half = specsW / 2;
      return {
        kind: "point",
        x: Math.max(12 + half, Math.min(size.width - 12 - half, x)),
        y: specsTop,
        w: specsW,
      };
    },
    [W, keysScale, size.width, specsTop, specsW],
  );
  const overRef = useRef(over);
  overRef.current = over;
  /** The book they are over, so a resize keeps them over it. */
  const here = useRef(0);
  // The window or the layout changed under them: they keep over their book, at once (Josef 2026-12-08).
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the layout moves their place
  useEffect(() => {
    if (!popped.current) return;
    setApproach({ kind: "follow" });
    setSpot(over(here.current));
  }, [size.width, size.height, W, squeeze, Math.round(bookTop), phone]);

  /** Reads the book `step` places along: it lifts out of the fan and the floor takes its cover's colour. */
  const read = useCallback(
    (step: number) => {
      const card = wheel[stepIndex(step, wheel.length)]?.card;
      setReading(step);
      setColour(card ? artFor(card.id, card.design).halo : null);
      setTilt(0);
      play("read");
    },
    [wheel, play],
  );
  const readRef = useRef(read);
  readRef.current = read;
  const count = useRef(0);
  count.current = wheel.length;

  const browse = useCallback(() => {
    if (stopped.current) return;
    at_.current += 1;
    // Never past the books there are: a small shelf reads only the places it fills on both sides.
    const { left, right } = sides(count.current);
    const reach = Math.min(geo.reach, left, right);
    const from = browseStep(at_.current - 1, reach);
    const to = browseStep(at_.current, reach);
    // The book just read sinks back as they move on; they lean toward the next.
    setReading(null);
    setTilt(Math.sign(to - from) * LEAN);
    setApproach({ kind: "move", ms: GLIDE_MS });
    here.current = to;
    setSpot(overRef.current(to));
    browsing.current.push(
      setTimeout(() => {
        if (stopped.current) return;
        readRef.current(to);
        browsing.current.push(setTimeout(browse, BROWSE_EVERY - GLIDE_MS));
      }, GLIDE_MS),
    );
  }, [geo.reach]);

  // ---------- Search opens: the books rise into the wheel, then the line, Join and the Librarian ----------
  const opened = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the shelf is there to deal from
  useEffect(() => {
    if (opened.current || !catalog.length || !size.width) return;
    opened.current = true;
    const first = catalog.slice(0, WHEEL_SIZE);
    const look = new Map<string, Look>();
    const list = first.map((card, rank) => {
      const key = `${card.id}~open`;
      const step = stepOf(rank, first.length);
      const place = wheelPlace(step, W);
      look.set(key, {
        enterMs: OPEN_RISE_MS,
        delay: Math.abs(step) * OPEN_APART,
        from: { ...place, drop: place.drop + H2 * place.scale * 1.05 },
      });
      return { card, key };
    });
    setLooks(look);
    setWheel(list);
    const landed = OPEN_RISE_MS + sides(first.length).right * OPEN_APART + AFTER_LANDING;
    const later = (ms: number, run: () => void) => opening.current.push(setTimeout(run, ms));
    later(landed, () => setLine(true));
    later(landed + JOIN_AFTER, () => setJoin(true));
    later(landed + JOIN_AFTER + POP_AFTER, () => {
      popped.current = true;
      const still = reducedMotion();
      // Up from behind the middle book.
      setApproach({ kind: "pop", edge: bookTop });
      setSpot(overRef.current(0));
      // Reduced motion: no drift and no lift; they stay at the hello place, listening.
      if (still) {
        play("listen");
        return;
      }
      if (stopped.current) {
        play("nod", "listen");
        return;
      }
      play("hello", "listen");
      browsing.current.push(
        setTimeout(() => {
          if (stopped.current) return;
          readRef.current(0);
          browsing.current.push(setTimeout(browse, BROWSE_EVERY));
        }, HELLO_MS),
      );
    });
  }, [catalog.length, size.width]);

  /** The first key, or a hover on Join: the browse stops, and the spectacles turn to the field and nod once. */
  const stop = useCallback(() => {
    if (stopped.current) return;
    stopped.current = true;
    for (const timer of browsing.current) clearTimeout(timer);
    browsing.current = [];
    setReading(null);
    setColour(null);
    setTilt(0);
    if (!popped.current) return;
    if (!reducedMotion()) {
      here.current = 0;
      setApproach({ kind: "move" });
      setSpot(overRef.current(0));
    }
    play("nod", "listen");
  }, [play]);
  useEffect(() => {
    if (typed) stop();
  }, [typed, stop]);

  const still = reducedMotion();
  const staged: StagedBook[] = wheel.map((book, rank) => {
    const step = stepOf(rank, wheel.length);
    let place = wheelPlace(step, W);
    const lifted = !still && reading === step;
    if (lifted) place = { ...place, y: place.y - lift / keysScale };
    const look = looks.get(book.key) ?? {};
    // Once the opening has risen, a book lifts and sinks on the spring.
    const settled = reading !== null || popped.current;
    return {
      card: book.card,
      key: book.key,
      place,
      ...look,
      ...(settled
        ? { enterMs: undefined, delay: 0, motion: `transform ${LIFT_MS}ms ${spring(LIFT_MS)}` }
        : {}),
    };
  });

  const inkTop = size.height - geo.ink * (size.height + HEADER);
  const node = (
    <div
      className="sw-layer sv-layer"
      ref={layer}
      data-phone={phone || undefined}
      data-keyboard={covered > 0 || undefined}
      style={
        {
          "--floor-ms": "600ms",
          ...(colour ? { "--halo": colour } : {}),
          "--say-top": `${at(geo.sayTop) - HEADER}px`,
          "--say-size": `${at(geo.sayType)}px`,
          "--join-top": `${joinFoot - at(geo.joinH) - HEADER}px`,
          "--join-h": `${at(geo.joinH)}px`,
        } as CSSProperties
      }
    >
      <div className="sw-page" style={{ height: `${size.height}px` }}>
        <div
          className="sw-floor sw-floor-ink"
          data-on={!colour || undefined}
          style={{ top: `${inkTop}px` }}
        />
        <div
          className="sw-floor sv-floor-colour"
          data-on={Boolean(colour) || undefined}
          style={{ top: `${inkTop}px` }}
        />
        {line && <p className="sv-say">{LINE}</p>}
        {join && (
          <button
            type="button"
            className="button button-primary sv-join"
            onClick={onJoin}
            onPointerEnter={stop}
          >
            Join
          </button>
        )}
        <section
          className="sw-books"
          aria-label="Books"
          style={
            Math.abs(rise) > 0.5 ? { transform: `translateY(${-rise}px) scale(${keysScale})` } : undefined
          }
        >
          <Stage books={staged} width={W} label="Books" onOpen={onOpen} onInterest={interest} />
        </section>
      </div>
    </div>
  );

  return (
    <>
      {createPortal(node, document.body)}
      <Specs
        spot={spot}
        approach={approach}
        expression={expression.name}
        then={expression.then}
        tilt={tilt}
      />
    </>
  );
}

/** The rank standing `step` places along a wheel of `n` books (the inverse of stepOf). */
function stepIndex(step: number, n: number): number {
  return step >= 0 ? step : n + step;
}
