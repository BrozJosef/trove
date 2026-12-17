import { useEffect, useRef, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import type { PageErrorKind } from "../api/errors";
import { useWhenBack } from "../api/status";
import "./ErrorPage.css";
import { type ExpressionName, LibrarianRig } from "./rig";
import { ONCE } from "./rig/expressions";
import { TypedInk } from "./TypedInk";
import { usePageTitle } from "./usePageTitle";

// When something goes wrong, sitewide (docs/design/system.md, Additions; board ErrorPages, approved by Josef
// 2026-12-07): one page with a kind, under the site's header. The Librarian stands on a floor in the kind's colour
// and says what happened in one line; two ways on. A failed *action* (send, save, accept) never comes here: it keeps
// its in-place error box.

export type ErrorKind = PageErrorKind;

/** Sent to the shell to open the header's search, from "Search the shelf". */
export const OPEN_SEARCH = "trove:open-search";

type Way = { label: string; to?: string; onClick?: () => void };

const KINDS: Record<
  ErrorKind,
  { label: string; line: string; title: string; expression: ExpressionName; loopSeconds: number }
> = {
  lost: {
    label: "Not on the shelf",
    line: "That page isn’t on the shelf.",
    title: "Not on the shelf",
    expression: "curious",
    loopSeconds: 9.2,
  },
  broke: {
    label: "Something broke",
    line: "Something went wrong on my side.",
    title: "Something broke",
    expression: "surprise",
    loopSeconds: 7.7,
  },
  offline: {
    label: "No connection",
    line: "I can’t reach the library right now.",
    title: "No connection",
    expression: "listen",
    loopSeconds: 11.2,
  },
  away: {
    label: "The Librarian is away",
    line: "I’ve stepped away from my desk for a little while.",
    title: "The Librarian is away",
    expression: "rest",
    loopSeconds: 8,
  },
};

// Each expression's own loop, so the page's calmer loop can be set in seconds (the spec's "Curious over 9.2s").
const NATURAL_LOOP: Partial<Record<ExpressionName, number>> = {
  curious: 4.2,
  surprise: 3.2,
  listen: 8,
  rest: 8,
};

// One letter every 25ms, the interview's question speed.
const TYPE_MS = 25;
// Offline: the page waits for the ink to return before it reloads.
const INK_RETURNS_MS = 300;
// Away, once the Librarian is back (UI Design, 2026-12-07): Wake plays once, a hold of about 1.5s, then the words
// fade (200ms) and the floor returns (300ms), and the page carries on as it was.
const WAKE_MS = (ONCE.wake?.end ?? 2.3) * 1000;
const HOLD_MS = 1500;
const FADE_MS = 300;

function reducedMotion(): boolean {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** Gets the next screen ready (reads what it needs), and resolves to what shows it. It never rejects: a failure is
 *  a screen too. */
export type PrepareBack = () => Promise<() => void>;

/** The Librarian coming back: once `back`, `prepare` starts at once while Wake and the hold play, so the next screen
 *  is ready when they end, never a blank page after them. When both are done `leaving` turns on for the fade, then
 *  the prepared screen shows. If it isn't ready yet the woken pair stays up until it is. With reduced motion there's
 *  no Wake: it carries on as soon as it's ready. */
export function useWaking(back: boolean, prepare: PrepareBack | undefined): boolean {
  const [leaving, setLeaving] = useState(false);
  const go = useRef(prepare);
  go.current = prepare;
  useEffect(() => {
    if (!back || !go.current) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const still = reducedMotion();
    const held = still
      ? Promise.resolve()
      : new Promise<void>((done) => {
          timer = setTimeout(done, WAKE_MS + HOLD_MS);
        });
    Promise.all([go.current(), held]).then(([show]) => {
      if (!live) return;
      if (still) {
        show();
        return;
      }
      setLeaving(true);
      timer = setTimeout(() => live && show(), FADE_MS);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [back]);
  return leaving;
}

export function ErrorPage({
  kind,
  refId,
  onRetry,
  onBack,
  prepareBack,
  firstLookMs,
  note,
}: {
  kind: ErrorKind;
  /** A plain explanation in smaller text under the line. */
  note?: string | null;
  /** "broke": the request id's last four characters, shown as "Ref. 7Q2X". */
  refId?: string | null;
  /** "broke" and "offline": what Try again does. Without it, the page reloads. */
  onRetry?: () => void;
  /** "away": called once the Librarian is back and has woken. Without it, the spectacles only wake. */
  onBack?: () => void;
  /** "away", instead of onBack: gets the next screen ready during Wake and the hold, and shows it after the fade. */
  prepareBack?: PrepareBack;
  /** "away": when to look first, from the 503's Retry-After. */
  firstLookMs?: number | null;
}) {
  const spec = KINDS[kind];
  usePageTitle(spec.title);
  const [still] = useState(reducedMotion);
  const [typed, setTyped] = useState(still);
  const [back, setBack] = useState(false);
  const retry = useRef(onRetry);
  retry.current = onRetry;
  const carryOn = useRef(onBack);
  carryOn.current = onBack;

  const tryAgain = () => (retry.current ? retry.current() : window.location.reload());

  // Offline: back online, the ink returns, then the page reloads where you were.
  useEffect(() => {
    if (kind !== "offline") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const online = () => {
      setBack(true);
      timer = setTimeout(() => (retry.current ? retry.current() : window.location.reload()), INK_RETURNS_MS);
    };
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("online", online);
      clearTimeout(timer);
    };
  }, [kind]);

  // Away: when /status says the Librarian is back, the spectacles wake, then the page carries on.
  useWhenBack(kind === "away" && !back, () => setBack(true), firstLookMs);
  const leaving = useWaking(
    kind === "away" && back,
    prepareBack ?? (onBack ? async () => () => carryOn.current?.() : undefined),
  );

  const ways: Way[] =
    kind === "lost"
      ? [
          { label: "Browse the shelf", to: "/" },
          { label: "Search the shelf", onClick: () => window.dispatchEvent(new Event(OPEN_SEARCH)) },
        ]
      : kind === "broke"
        ? [
            { label: "Try again", onClick: tryAgain },
            { label: "Browse the shelf", to: "/" },
          ]
        : kind === "offline"
          ? [{ label: "Try again", onClick: tryAgain }]
          : [
              { label: "Browse the shelf", to: "/" },
              { label: "Your checkouts", to: "/checkouts" },
            ];

  const woke = kind === "away" && back;
  const natural = NATURAL_LOOP[spec.expression] ?? spec.loopSeconds;
  return (
    <main className="err" data-kind={kind} data-back={back || undefined} data-leaving={leaving || undefined}>
      <div className="err-floor" aria-hidden="true">
        <span className="err-dots" />
        <span className="err-shadow" />
      </div>
      <LibrarianRig
        className="err-lib"
        expression={woke ? "wake" : spec.expression}
        then={woke ? "listen" : undefined}
        loop={!woke}
        pace={woke ? 1 : natural / spec.loopSeconds}
      />
      <div className="err-words">
        <p className="err-label">
          {spec.label}
          {kind === "broke" && refId && <span className="err-ref"> · Ref. {refId}</span>}
        </p>
        <h1 className="err-line">
          {typed ? spec.line : <TypedLine text={spec.line} onDone={() => setTyped(true)} />}
        </h1>
        {note && <p className="err-note">{note}</p>}
        <div className="err-ways" data-shown={typed || undefined}>
          {ways.map((way, index) => (
            <WayButton key={way.label} way={way} primary={index === 0} />
          ))}
        </div>
      </div>
    </main>
  );
}

function WayButton({ way, primary }: { way: Way; primary: boolean }) {
  const inRouter = useInRouterContext();
  const className = `button ${primary ? "button-primary" : "button-secondary"}`;
  if (way.onClick)
    return (
      <button type="button" className={className} onClick={way.onClick}>
        {way.label}
      </button>
    );
  // Outside the router (the app's last net) a plain link reloads the app from scratch.
  return inRouter ? (
    <Link className={className} to={way.to ?? "/"}>
      {way.label}
    </Link>
  ) : (
    <a className={className} href={way.to ?? "/"}>
      {way.label}
    </a>
  );
}

/** The line typing in, letter by letter: whole from the first letter, the rest only painted out (TypedInk), so nothing
 *  below moves as it wraps, and a screen reader reads it once. */
function TypedLine({ text, onDone }: { text: string; onDone: () => void }) {
  const [count, setCount] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let typed = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      typed += 1;
      setCount(typed);
      if (typed < text.length) timer = setTimeout(tick, TYPE_MS);
      else done.current();
    };
    timer = setTimeout(tick, TYPE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <span className="err-typed">
      <TypedInk text={text} count={count} />
    </span>
  );
}
