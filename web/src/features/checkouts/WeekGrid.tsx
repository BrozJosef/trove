import { type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  clock,
  HALF_HOUR,
  longDay,
  sameDay,
  shortClock,
  stretchLabel,
  weekLabel,
  weekStart,
  zoneName,
} from "./time";

// A week of half-hours (boards Checkout1Asking A4, Checkout2Time B1–B4, Checkout3Change). Two uses:
//   pick:  the other person's free time in the book's colour; a half-hour inside it is picked, an ink chip "4:00 ✓".
//   paint: your own free time, painted in ink by dragging down a day (or a press on each half-hour).
// The current confirmed half-hour shows dashed, "Now". On a phone it's one day at a time (board Checkout8Phone).

const FIRST_HOUR = 7;
const LAST_HOUR = 23;
const ROWS = (LAST_HOUR - FIRST_HOUR) * 2;
const ROW_PX = 18;
/** Past this hour, today has no daytime left to offer. */
const DAY_ENDS = 18;
/** The hour label sits across its line; this much above the line keeps it whole when the week opens there. */
const HOUR_LABEL_ROOM = 12;
const ARROW_LEFT = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);
const ARROW_RIGHT = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);
const TICK = (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="m2 6.5 2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

/** The half-hours of one day shown on the grid, as their start in ms. */
function daySlots(day: Date): number[] {
  const slots: number[] = [];
  for (let row = 0; row < ROWS; row++) {
    const at = new Date(day);
    at.setHours(FIRST_HOUR + Math.floor(row / 2), (row % 2) * 30, 0, 0);
    slots.push(at.getTime());
  }
  return slots;
}

/** Runs of touching half-hours in one day: [first, count]. */
function runsIn(slots: number[], has: (at: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  slots.forEach((at, index) => {
    if (has(at)) {
      if (start < 0) start = index;
    } else if (start >= 0) {
      runs.push([start, index - start]);
      start = -1;
    }
  });
  if (start >= 0) runs.push([start, slots.length - start]);
  return runs;
}

export type GridProps = {
  mode: "pick" | "paint";
  /** pick: the half-hours that can be picked. paint: what's painted. */
  slots: Set<number>;
  /** The earliest and latest half-hour that can be picked or painted. */
  from: Date;
  until: Date;
  /** The confirmed half-hour, shown dashed, "Now". */
  current?: Date | null;
  picked?: number | null;
  onPick?: (at: number) => void;
  onPaint?: (slots: Set<number>) => void;
  narrow: boolean;
  /** A line over the week ("Thursday at 4:00 was just taken."). */
  note?: string | null;
};

/** The week a grid opens on: the first free time's. With none painted yet, the first week that still has daytime, so
 *  it never opens on a Sunday evening with nothing left. */
function openingWeek(mode: GridProps["mode"], slots: Set<number>, from: Date, until: Date): Date {
  if (mode === "pick") {
    const first = slots.size ? Math.min(...slots) : from.getTime();
    return weekStart(new Date(Math.max(first, from.getTime())));
  }
  const ahead = [...slots].filter((at) => usable(at, from, until));
  if (ahead.length) return weekStart(new Date(Math.min(...ahead)));
  return weekStart(from.getHours() < DAY_ENDS ? from : addDays(from, 1));
}

export function WeekGrid(props: GridProps) {
  const { slots, from, until, mode } = props;
  const firstWeek = useMemo(() => openingWeek(mode, slots, from, until), [mode, slots, from, until]);
  // The week the member is on, once they are on one. Picking holds the week it opened with; painting follows the
  // free time as it arrives, until a press or an arrow.
  const [held, setMonday] = useState<Date | null>(() => (mode === "pick" ? firstWeek : null));
  const monday = held ?? firstWeek;
  const onPaint =
    props.onPaint &&
    ((next: Set<number>) => {
      setMonday(monday);
      props.onPaint?.(next);
    });
  const lastWeek = weekStart(until);
  const canBack = monday.getTime() > weekStart(from).getTime();
  const canOn = monday.getTime() < lastWeek.getTime();
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));

  return (
    <div className="wk" data-mode={mode}>
      <div className="wk-h">
        <b>{weekLabel(monday)}</b>
        <span className="wk-r">
          <span className="wk-tz">{zoneName(monday)}</span>
          <button
            type="button"
            className="wk-ar"
            aria-label="The week before"
            disabled={!canBack}
            onClick={() => setMonday(addDays(monday, -7))}
          >
            {ARROW_LEFT}
          </button>
          <button
            type="button"
            className="wk-ar"
            aria-label="The week after"
            disabled={!canOn}
            onClick={() => setMonday(addDays(monday, 7))}
          >
            {ARROW_RIGHT}
          </button>
        </span>
      </div>
      {props.note && <p className="wk-note">{props.note}</p>}
      {props.narrow ? (
        <DayList {...props} onPaint={onPaint} days={days} />
      ) : (
        <Grid {...props} onPaint={onPaint} days={days} />
      )}
    </div>
  );
}

function usable(at: number, from: Date, until: Date): boolean {
  return at >= from.getTime() && at <= until.getTime();
}

function Grid({
  mode,
  slots,
  from,
  until,
  current,
  picked,
  onPick,
  onPaint,
  days,
}: GridProps & { days: Date[] }) {
  const body = useRef<HTMLDivElement>(null);
  const today = new Date();
  // Dragging paints (or clears, when it started on paint) every half-hour it crosses.
  const drag = useRef<{ fill: boolean; next: Set<number>; last: number } | null>(null);

  // Open on the first free time, or at 9 in the morning. Painting, the free time can arrive after the grid: it
  // scrolls to it then, so none is sent unseen, unless the member has scrolled or painted, when the view is theirs.
  const opened = useRef<number | null>(null);
  const painted = useRef(false);
  const arrived = slots.size > 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only where the week opens, and once when free time arrives
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    if (opened.current !== null) {
      if (mode !== "paint" || !arrived || painted.current || element.scrollTop !== opened.current) return;
    }
    const end = addDays(days[0] as Date, 7).getTime();
    const shown =
      mode === "paint"
        ? [...slots].filter((at) => usable(at, from, until) && at >= (days[0] as Date).getTime() && at < end)
        : [...slots];
    const hours = shown.map((at) => new Date(at).getHours()).filter((hour) => hour >= FIRST_HOUR);
    const hour = Math.max(FIRST_HOUR, Math.min(hours.length ? Math.min(...hours) - 1 : 9, LAST_HOUR - 8));
    // A little above the hour, so its label shows whole at the top.
    element.scrollTop = Math.max(0, (hour - FIRST_HOUR) * 2 * ROW_PX - HOUR_LABEL_ROOM);
    opened.current = element.scrollTop;
  }, [arrived]);

  function slotAt(event: PointerEvent<HTMLElement>, day: Date): number | null {
    const box = event.currentTarget.getBoundingClientRect();
    const row = Math.floor((event.clientY - box.top) / ROW_PX);
    if (row < 0 || row >= ROWS) return null;
    return daySlots(day)[row] ?? null;
  }

  function paintStart(event: PointerEvent<HTMLElement>, day: Date) {
    if (mode !== "paint" || !onPaint || event.button !== 0) return;
    const at = slotAt(event, day);
    if (at === null || !usable(at, from, until)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    painted.current = true;
    const next = new Set(slots);
    const fill = !next.has(at);
    if (fill) next.add(at);
    else next.delete(at);
    drag.current = { fill, next, last: at };
    onPaint(new Set(next));
  }

  function paintMove(event: PointerEvent<HTMLElement>, day: Date) {
    const state = drag.current;
    if (!state || !onPaint) return;
    const at = slotAt(event, day);
    if (at === null || at === state.last) return;
    // A quick move skips rows between two events: every half-hour between them is painted too.
    const all = daySlots(day);
    const from_ = all.indexOf(state.last);
    const to = all.indexOf(at);
    const span = from_ >= 0 ? all.slice(Math.min(from_, to), Math.max(from_, to) + 1) : [at];
    for (const slot of span) {
      if (!usable(slot, from, until)) continue;
      if (state.fill) state.next.add(slot);
      else state.next.delete(slot);
    }
    state.last = at;
    onPaint(new Set(state.next));
  }

  return (
    <div className="wk-grid">
      <div className="wk-days" aria-hidden="true">
        <span />
        {days.map((day) => (
          <span key={day.getTime()} className="wk-d" data-today={sameDay(day, today) || undefined}>
            <i>{day.toLocaleDateString("en-US", { weekday: "short" })}</i>
            <b>{day.getDate()}</b>
          </span>
        ))}
      </div>
      <div className="wk-body" ref={body}>
        <div className="wk-hours" aria-hidden="true" style={{ height: ROWS * ROW_PX }}>
          {Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, index) => {
            const hour = FIRST_HOUR + index;
            const label = hour === 12 ? "12 PM" : hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
            return (
              <span key={hour} style={{ top: index * 2 * ROW_PX }}>
                {label}
              </span>
            );
          })}
        </div>
        {days.map((day) => {
          const all = daySlots(day);
          const label = longDay(day);
          // The part of the day that's gone or out of reach, greyed from the top.
          const closed = all.filter((at) => at < from.getTime()).length;
          const runs = runsIn(all, (at) => slots.has(at));
          const now = current ? all.indexOf(current.getTime()) : -1;
          const pick = picked != null ? all.indexOf(picked) : -1;
          return (
            <div
              key={day.getTime()}
              className="wk-col"
              style={{ height: ROWS * ROW_PX }}
              onPointerDown={(event) => paintStart(event, day)}
              onPointerMove={(event) => paintMove(event, day)}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              {closed > 0 && <span className="wk-past" style={{ height: closed * ROW_PX }} />}
              {runs.map(([first, count]) => {
                const start = new Date(all[first] as number);
                const end = new Date((all[first + count - 1] as number) + HALF_HOUR);
                return (
                  <span
                    key={first}
                    className={mode === "paint" ? "wk-run mine" : "wk-run theirs"}
                    style={{ top: first * ROW_PX, height: count * ROW_PX }}
                  >
                    {count > 1 && <b>{stretchLabel(start, end)}</b>}
                  </span>
                );
              })}
              {now >= 0 && (
                <span className="wk-cur" style={{ top: now * ROW_PX, height: ROW_PX }}>
                  <b>Now</b>
                </span>
              )}
              {pick >= 0 && (
                <span className="wk-pick" style={{ top: pick * ROW_PX, height: ROW_PX }}>
                  <b>{shortClock(new Date(picked as number))}</b>
                  {TICK}
                </span>
              )}
              {all.map((at, row) => {
                if (!usable(at, from, until)) return null;
                if (mode === "pick" && !slots.has(at)) return null;
                const when = `${label}, ${clock(new Date(at))}`;
                return (
                  <button
                    key={at}
                    type="button"
                    className="wk-cell"
                    style={{ top: row * ROW_PX, height: ROW_PX }}
                    aria-label={when}
                    aria-pressed={mode === "paint" ? slots.has(at) : picked === at}
                    onClick={(event) => {
                      if (mode === "pick") onPick?.(at);
                      // A press from the keyboard toggles; the pointer already painted on its way down.
                      else if (event.detail === 0 && onPaint) {
                        painted.current = true;
                        const next = new Set(slots);
                        if (next.has(at)) next.delete(at);
                        else next.add(at);
                        onPaint(next);
                      }
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A phone: the week's days as tabs, then that day's half-hours as a list of chips. */
function DayList({
  mode,
  slots,
  from,
  until,
  current,
  picked,
  onPick,
  onPaint,
  days,
}: GridProps & { days: Date[] }) {
  const firstWithSlots = days.find((day) => daySlots(day).some((at) => slots.has(at)));
  const firstOpen = days.find((day) => daySlots(day).some((at) => usable(at, from, until)));
  const opening = firstWithSlots ?? firstOpen ?? (days[0] as Date);
  // As with the week: picking holds the day it opened with; painting follows the free time until a press.
  const [held, setChosen] = useState<Date | null>(() => (mode === "pick" ? opening : null));
  // A new week opens on its first day with something in it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new week is what calls for a new day
  useEffect(() => {
    setChosen(mode === "pick" ? opening : null);
  }, [days[0]?.getTime()]);
  const chosen = held ?? opening;
  const all = daySlots(chosen).filter((at) => usable(at, from, until) && (mode === "paint" || slots.has(at)));
  return (
    <div className="wk-phone">
      <div className="wk-tabs" role="tablist">
        {days.map((day) => {
          const some = daySlots(day).some((at) => slots.has(at));
          return (
            <button
              key={day.getTime()}
              type="button"
              role="tab"
              aria-selected={sameDay(day, chosen)}
              className="wk-tab"
              data-some={some || undefined}
              disabled={!daySlots(day).some((at) => usable(at, from, until))}
              onClick={() => setChosen(day)}
            >
              <i>{day.toLocaleDateString("en-US", { weekday: "short" })}</i>
              <b>{day.getDate()}</b>
            </button>
          );
        })}
      </div>
      <p className="wk-day">{longDay(chosen)}</p>
      {all.length === 0 ? (
        <p className="wk-none">{mode === "pick" ? "No free time this day." : "Nothing left this day."}</p>
      ) : (
        <div className="wk-chips">
          {all.map((at) => {
            const on = mode === "paint" ? slots.has(at) : picked === at;
            const isNow = current?.getTime() === at;
            return (
              <button
                key={at}
                type="button"
                className="wk-chip"
                aria-pressed={on}
                data-now={isNow || undefined}
                onClick={() => {
                  if (mode === "pick") onPick?.(at);
                  else if (onPaint) {
                    setChosen(chosen);
                    const next = new Set(slots);
                    if (next.has(at)) next.delete(at);
                    else next.add(at);
                    onPaint(next);
                  }
                }}
              >
                {clock(new Date(at))}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
