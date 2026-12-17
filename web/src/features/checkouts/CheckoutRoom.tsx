import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { errorMessage, NO_CONNECTION } from "../../api/errors";
import { artFor } from "../../ui/art/bookArt";
import { ErrorPage } from "../../ui/ErrorPage";
import { PageLoading } from "../../ui/Loading";
import { useNarrow } from "../../ui/useNarrow";
import { usePageTitle } from "../../ui/usePageTitle";
import { useDesigns } from "./bookDesigns";
import { MeetCard, RailBook, StatusCard, shownBook, TimeCard, TitleCard } from "./Rail";
import { type MoreItem, MoreMenu, ReportDialog } from "./Report";
import { type Blocked, BlockedStart, refusedAs, Start } from "./Start";
import { AskOnce, attempt, Conversation } from "./Thread";
import {
  addDays,
  dayAtShort,
  HALF_HOUR,
  halfHoursOf,
  longDay,
  monthDay,
  parseApiDate,
  stretchesOf,
} from "./time";
import { type Checkout, firstName, type Meeting, type Thread, useCheckout } from "./useCheckout";
import { WeekGrid } from "./WeekGrid";
import "./Checkout.css";

// One checkout, one page (boards CheckoutsReview A–H): the rail on the left (what it is, where it stands, the book
// on its floor) and the conversation on the right, where the step that's due arrives as the newest item. On a phone
// the rail's cards join the conversation. How it ended, and whether the box is open, come from the API (the ends
// table in checkouts-v2-api.md); Check out again starts the next checkout here, under a New checkout rule (F7).

export const BACK = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export function CheckoutRoom() {
  const { checkoutId = "" } = useParams();
  const { state, reload, setMeeting, setThread } = useCheckout(checkoutId);
  usePageTitle(state.kind === "ready" ? state.checkout.bookTitle : "Checkout");

  if (state.kind === "loading") return <CheckoutLoading />;
  // Couldn't load / No longer here: the site's error page (brief §8).
  if (state.kind === "error")
    return <ErrorPage kind={state.page} refId={state.ref} onRetry={() => void reload()} />;
  return (
    <Room
      key={state.checkout.id}
      checkout={state.checkout}
      thread={state.thread}
      meeting={state.meeting}
      reload={reload}
      setMeeting={setMeeting}
      setThread={setThread}
    />
  );
}

/** Waits like any page: hidden, with the Librarian fetching if it's slow (ui/Loading.tsx). */
export function CheckoutLoading() {
  return <PageLoading />;
}

type Mode = null | "cancel" | "decline" | "change-time" | "change-free" | "share-free" | "report";

/** Where the New rule goes: their messages since my last word, when the list says something is unread. */
function firstNew(checkout: Checkout, thread: Thread | null): string | null {
  if (!checkout.newMessages || !thread) return null;
  let first: string | null = null;
  for (const message of thread.messages) {
    // Something I did, a line or a message, means I'd seen what came before it.
    if (message.from_me || message.event?.by_me) first = null;
    else if ((message.kind === "message" || message.kind === "checkout_note") && first === null)
      first = message.id;
  }
  return first;
}

function Room({
  checkout,
  thread,
  meeting,
  reload,
  setMeeting,
  setThread,
}: {
  checkout: Checkout;
  thread: Thread | null;
  meeting: Meeting | null;
  reload: () => Promise<void>;
  setMeeting: (meeting: Meeting) => void;
  setThread: (update: (thread: Thread) => Thread) => void;
}) {
  const narrow = useNarrow();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const [mode, setMode] = useState<Mode>(null);
  // F7: Check out again opens the start here, under a New checkout rule. From a book's Check out, ?again=1.
  const [again, setAgain] = useState(() => search.get("again") === "1" && checkout.canAgain);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the query is read once, then dropped
  useEffect(() => {
    if (search.has("again")) setSearch({}, { replace: true });
  }, []);
  const [newSince] = useState(() => firstNew(checkout, thread));
  const designs = useDesigns([shownBook(checkout)?.id]);
  const book = shownBook(checkout);
  // The book's colour shades the page: its floor, and the other person's free time.
  const tone = {
    "--fc": book
      ? artFor(book.id, book.design !== undefined ? book.design : designs.get(book.id)).halo
      : "var(--rule)",
  } as CSSProperties;
  const other = firstName(checkout.otherName);
  const reader = checkout.role === "reader";
  const ended = checkout.ended;
  const accepted = checkout.status === "accepted" && !ended;
  const waiting = checkout.status === "waiting" && !ended;
  const now = new Date();

  // Reading the conversation marks it read, up to the newest message the page has shown.
  const newest = thread?.messages.at(-1)?.sent_at ?? null;
  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (!newest || newest === reported.current || document.visibilityState !== "visible") return;
    reported.current = newest;
    void api
      .POST("/messages/{checkout_id}/read", {
        params: { path: { checkout_id: checkout.id } },
        body: { seen_up_to: newest },
      })
      .catch(() => undefined);
  }, [checkout.id, newest]);

  const start = meeting?.start ? parseApiDate(meeting.start) : null;
  const minutes = meeting?.minutes ?? 30;
  // F2: after Not yet, the time is picked again; the old one has passed.
  const notYet = accepted && start !== null && start.getTime() + minutes * 60_000 < now.getTime();
  const asking = checkout.step === "did_you_meet" && checkout.canAnswer;
  const showTime = accepted && start !== null && !asking && !notYet;

  // ----- the step that's due, as the newest item -----
  let step: ReactNode = null;
  if (accepted && meeting && !asking) step = meetingStep();

  // Called, not rendered as a component of its own: a card picked or painted half-way keeps its state.
  function meetingStep(): ReactNode {
    if (!meeting) return null;
    const theirs = halfHoursOf(meeting.their_free_time);
    const mine = halfHoursOf(meeting.my_free_time);
    const from = meeting.picks_from ? parseApiDate(meeting.picks_from) : new Date(Date.now() + 2 * 3_600_000);
    const until = meeting.picks_until ? parseApiDate(meeting.picks_until) : addDays(new Date(), 21);
    const back = () => setMode(null);
    if (mode === "change-time") {
      return (
        <PickCard
          checkout={checkout}
          eyebrow="Move the meeting"
          slots={theirs}
          from={from}
          until={until}
          current={start}
          keep={start ? `Keep ${dayAtShort(start)}` : "Keep it"}
          go={(at) => `Move to ${dayAtShort(at)}`}
          onKeep={back}
          onDone={(next) => {
            setMeeting(next);
            back();
            void reload();
          }}
          narrow={narrow}
        />
      );
    }
    if (mode === "change-free" || mode === "share-free") {
      const changing = mode === "change-free";
      return (
        <PaintCard
          checkout={checkout}
          eyebrow={changing ? "Change your free time" : "Your free time"}
          initial={mine}
          from={from}
          until={until}
          current={start}
          keep={changing && start ? `Keep ${dayAtShort(start)}` : `Back to ${other}’s time`}
          go={changing ? "Send new times" : "Send my free time"}
          onKeep={back}
          onDone={(next) => {
            setMeeting(next);
            back();
            void reload();
          }}
          narrow={narrow}
        />
      );
    }
    if (start && !notYet) return null;
    if (theirs.size) {
      return (
        <PickCard
          checkout={checkout}
          eyebrow={notYet ? "Pick a new time" : `${other}’s free time`}
          slots={theirs}
          from={from}
          until={until}
          current={null}
          keep="None of these work"
          go={(at) => `Confirm ${dayAtShort(at)}`}
          onKeep={() => setMode("share-free")}
          onDone={(next) => {
            setMeeting(next);
            void reload();
          }}
          narrow={narrow}
        />
      );
    }
    if (meeting.their_free_time_passed) {
      return (
        <div className="wcd">
          <div className="wc-b">
            <p className="cd-e">{other}’s free time</p>
            <p className="wc-h">{other}’s times have passed.</p>
          </div>
          <div className="wc-f">
            <button
              type="button"
              className="button button-quiet"
              onClick={() => document.querySelector<HTMLTextAreaElement>(".cmp-in")?.focus()}
            >
              {narrow ? "Ask again" : `Ask ${other} for new times`}
            </button>
            <button type="button" className="button button-primary" onClick={() => setMode("share-free")}>
              Share my free time
            </button>
          </div>
        </div>
      );
    }
    if (mine.size) return null;
    return (
      <PaintCard
        checkout={checkout}
        eyebrow="Your free time"
        initial={mine}
        from={from}
        until={until}
        current={null}
        keep={null}
        go="Send my free time"
        onKeep={back}
        onDone={(next) => {
          setMeeting(next);
          void reload();
        }}
        narrow={narrow}
      />
    );
  }

  // ----- the rail's status card -----
  const againButton =
    reader && checkout.canAgain && !again ? (
      <button type="button" className="button button-primary cd-go" onClick={() => void checkOutAgain()}>
        Check out again
      </button>
    ) : undefined;
  const unblock =
    !reader && checkout.canUnblock ? (
      <button type="button" className="button button-quiet" onClick={() => void unblockReader()}>
        Unblock {other}
      </button>
    ) : undefined;
  const was = checkout.meetingWas ? `It was ${longDay(checkout.meetingWas)}` : null;
  const endedOn = monthDay(checkout.endedAt ?? checkout.createdAt);
  let status: ReactNode = null;
  // A7: a reader's cancel before any meeting leaves the author's rail as it was; the line in the thread says it.
  if (ended === "checkout_cancelled" && !reader) status = null;
  else if (ended === "checkout_cancelled") {
    const by = checkout.cancelledBy === "them" ? `${other} cancelled` : "You cancelled";
    status = <StatusCard eyebrow={by} line={endedOn} foot={againButton} />;
  } else if (ended === "unavailable" && checkout.unavailableBecause === "declined") {
    // I7, I8: the author is told which; the reader's card below reads the same for both.
    status = <StatusCard eyebrow="You declined" line={endedOn} />;
  } else if (ended === "unavailable" && checkout.unavailableBecause === "expired") {
    status = (
      <StatusCard
        eyebrow="Closed"
        line={`No answer by ${monthDay(checkout.expiresAt ?? checkout.endedAt ?? checkout.createdAt)}`}
      />
    );
  } else if (ended === "unavailable") {
    status = <StatusCard eyebrow="Closed" line="This book isn’t available right now." foot={againButton} />;
  } else if (ended === "meeting_cancelled") {
    status = <StatusCard eyebrow="Meeting cancelled" line={was ?? endedOn} foot={againButton} />;
  } else if (ended === "didnt_meet" || ended === "unanswered") {
    status = <StatusCard eyebrow="You didn’t meet" line={was ?? endedOn} foot={againButton} />;
  } else if (ended === "met") {
    status = (
      <StatusCard
        eyebrow="You met"
        line={checkout.meetingWas ? longDay(checkout.meetingWas) : endedOn}
        foot={againButton}
      />
    );
  } else if (ended) {
    // Closed after a report or a block: only the reporter is told why.
    status = (
      <StatusCard
        eyebrow="Closed"
        line={checkout.youReported ? "You reported a problem" : endedOn}
        foot={unblock}
      />
    );
  } else if (!reader && accepted && !start && !step && !mode && checkout.turn === "theirs") {
    // I1: her yes is sent and the reader picks next. The date is the yes's own line in the thread.
    const yes = thread?.messages.find((message) => message.event?.kind === "said_yes")?.sent_at;
    if (yes) {
      status = (
        <StatusCard
          eyebrow={`Waiting for ${other}`}
          line={`You said yes on ${monthDay(parseApiDate(yes))}`}
        />
      );
    }
  } else if (reader && waiting) {
    status = (
      <StatusCard eyebrow="Waiting for an answer" line={`You asked on ${monthDay(checkout.createdAt)}`} />
    );
  } else if (asking) {
    status = <MeetCard checkout={checkout} onAnswered={() => void reload()} />;
  } else if (showTime && meeting) {
    status = (
      <TimeCard checkout={checkout} meeting={meeting} onMeeting={setMeeting} now={now} narrow={narrow} />
    );
  }

  async function checkOutAgain() {
    if (!checkout.bookId) return;
    setBlocked(null);
    const { data } = await api
      .GET("/checkouts/for-book/{book_id}", { params: { path: { book_id: checkout.bookId } } })
      .catch(() => ({ data: undefined }));
    if (data?.checkout_id && data.open && data.checkout_id !== checkout.id)
      return navigate(`/checkouts/${data.checkout_id}`);
    if (data?.refused) setBlocked(refusedAs(data.refused));
    setAgain(true);
  }

  async function unblockReader() {
    const failure = await attempt(() =>
      api.POST("/checkouts/{checkout_id}/unblock", { params: { path: { checkout_id: checkout.id } } }),
    );
    if (!failure) await reload();
  }

  // ----- More -----
  const items: MoreItem[] = [];
  const report = { label: "Report a problem", onSelect: () => setMode("report"), rule: true };
  if (waiting && reader)
    items.push({ label: "Cancel this checkout", onSelect: () => setMode("cancel") }, report);
  else if (waiting) items.push({ label: "Decline", onSelect: () => setMode("decline") }, report);
  else if (accepted) {
    if (meeting && halfHoursOf(meeting.their_free_time).size && start && !notYet)
      items.push({ label: "Change the time", onSelect: () => setMode("change-time") });
    if (meeting && (meeting.my_free_time.length || !reader))
      items.push({ label: "Change your free time", onSelect: () => setMode("change-free") });
    items.push({ label: "Cancel the meeting", onSelect: () => setMode("cancel") }, report);
  } else if (ended) {
    if (ended === "met")
      items.push({
        label: "Remove from Past meets",
        onSelect: async () => {
          const failure = await attempt(() =>
            api.POST("/checkouts/{checkout_id}/hide", { params: { path: { checkout_id: checkout.id } } }),
          );
          if (!failure) navigate("/checkouts");
        },
      });
    // A blocked reader is never told; a second report on a closed checkout has nothing to add.
    if (ended !== "unavailable" && !checkout.youReported) items.push(report);
  }
  // ----- the box, or a question in its place -----
  let dock: ReactNode = null;
  if (mode === "cancel") {
    dock = (
      <AskOnce
        question={
          accepted
            ? start
              ? `Cancel the meeting on ${dayAtShort(start).replace(/ at .*/, "")}?`
              : "Cancel the meeting?"
            : `Cancel your checkout of ${checkout.bookTitle}?`
        }
        noteLabel={accepted ? `Tell ${other} why (optional)` : undefined}
        keep="Keep it"
        go={accepted ? "Cancel the meeting" : "Cancel the checkout"}
        onKeep={() => setMode(null)}
        onGo={async (note) => {
          const failure = await attempt(() =>
            api.POST("/checkouts/{checkout_id}/cancel", {
              params: { path: { checkout_id: checkout.id } },
              body: accepted && note ? { note } : {},
            }),
          );
          if (!failure) {
            setMode(null);
            await reload();
          }
          return failure;
        }}
      />
    );
  }

  const author = (
    <>
      {!reader && checkout.readerBook && (
        <Link
          className="rl-read"
          to={`/books/${encodeURIComponent(checkout.readerBook.id)}`}
          state={{ back: `/checkouts/${checkout.id}` }}
        >
          Read {other}’s book
        </Link>
      )}
    </>
  );

  const report_ =
    mode === "report" ? (
      <ReportDialog
        checkout={checkout}
        meeting={accepted || (Boolean(ended) && ended !== "closed" && ended !== "unavailable")}
        onClose={() => setMode(null)}
        onSent={(changed) => {
          if (changed) void reload();
        }}
      />
    ) : null;

  const right =
    !reader && waiting ? (
      <Request
        checkout={checkout}
        thread={thread}
        items={items}
        declining={mode === "decline"}
        setDeclining={(on) => setMode(on ? "decline" : null)}
        reload={reload}
        narrow={narrow}
      />
    ) : (
      <>
        {!narrow && (
          <div className="th-hd">
            <b>Messages</b>
            <span className="th-who">{checkout.otherName}</span>
            <MoreMenu items={items} />
          </div>
        )}
        <Conversation
          checkout={checkout}
          thread={thread}
          newSince={newSince}
          step={
            again ? (
              <>
                <p className="th-again">New checkout · {monthDay(now)}</p>
                {blocked ? (
                  <BlockedStart kind={blocked} name={checkout.otherName} />
                ) : (
                  <Start
                    bookId={checkout.bookId ?? ""}
                    authorName={checkout.otherName}
                    narrow={narrow}
                    onSent={(id) => navigate(`/checkouts/${id}`, { replace: true })}
                    onBlocked={setBlocked}
                  />
                )}
              </>
            ) : narrow ? (
              <>
                {status}
                {step}
              </>
            ) : (
              step
            )
          }
          dock={dock}
          noBox={again}
          onSent={(message) => setThread((was) => ({ ...was, messages: [...was.messages, message] }))}
          onRefused={() => void reload()}
          closedNote={ended === "closed" && !checkout.youReported ? "This conversation is closed." : null}
        />
      </>
    );

  if (narrow) {
    return (
      <div className="cp cp-phone" style={tone}>
        <div className="cp-ph">
          <Link className="cp-ph-back" to="/checkouts" aria-label="Checkouts">
            {BACK}
          </Link>
          <span className="cp-ph-t">
            <b>{shownBook(checkout)?.title ?? checkout.bookTitle}</b>
            <span>{checkout.otherName}</span>
          </span>
          <MoreMenu items={items} />
        </div>
        {author}
        <div className="cp-r">{right}</div>
        {report_}
      </div>
    );
  }

  return (
    <div className="cp" style={tone}>
      <div className="cp-l">
        <Link className="cp-back" to="/checkouts">
          {BACK}
          Checkouts
        </Link>
        <TitleCard checkout={checkout} />
        {/* Board I: Read their book sits under the status card. */}
        {status}
        {author}
        <RailBook checkout={checkout} designs={designs} />
      </div>
      <div className="cp-r">{right}</div>
      {report_}
    </div>
  );
}

// ----- the step cards -----

function useBusy() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return { busy, setBusy, problem, setProblem };
}

/** B1, B4, C1, F2: the other person's free time; a half-hour inside it is picked, then confirmed. */
function PickCard({
  checkout,
  eyebrow,
  slots,
  from,
  until,
  current,
  keep,
  go,
  onKeep,
  onDone,
  narrow,
}: {
  checkout: Checkout;
  eyebrow: string;
  slots: Set<number>;
  from: Date;
  until: Date;
  current: Date | null;
  keep: string;
  go: (at: Date) => string;
  onKeep: () => void;
  onDone: (meeting: Meeting) => void;
  narrow: boolean;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [taken, setTaken] = useState<number[]>([]);
  const { busy, setBusy, problem, setProblem } = useBusy();
  const open = useMemo(() => new Set([...slots].filter((at) => !taken.includes(at))), [slots, taken]);
  const lastTaken = taken.at(-1);

  async function confirm() {
    if (picked === null) return;
    setBusy(true);
    setProblem(null);
    try {
      const { data, error, response } = await api.PUT("/meetings/{checkout_id}/pick", {
        params: { path: { checkout_id: checkout.id } },
        body: { start: new Date(picked).toISOString() },
      });
      setBusy(false);
      if (data) return onDone(data);
      if (response.status === 409) {
        setTaken((was) => [...was, picked]);
        setPicked(null);
        return;
      }
      setProblem(errorMessage(error));
    } catch {
      setBusy(false);
      setProblem(errorMessage(NO_CONNECTION));
    }
  }

  return (
    <div className="wcd">
      <div className="wc-b">
        <p className="cd-e">{eyebrow}</p>
        <WeekGrid
          mode="pick"
          slots={open}
          from={from}
          until={until}
          current={current}
          picked={picked}
          onPick={setPicked}
          narrow={narrow}
          note={lastTaken !== undefined ? `${dayAtShort(new Date(lastTaken))} was just taken.` : null}
        />
        {problem && (
          <p role="alert" className="cd-err">
            {problem}
          </p>
        )}
      </div>
      <div className="wc-f">
        <button type="button" className="button button-quiet" onClick={onKeep}>
          {keep}
        </button>
        <button
          type="button"
          className="button button-primary"
          disabled={picked === null || busy}
          aria-busy={busy || undefined}
          onClick={confirm}
        >
          {picked === null ? "Pick a time" : go(new Date(picked))}
        </button>
      </div>
    </div>
  );
}

/** B2, C3, and the author's yes: paint your own free time, then send it. */
function PaintCard({
  checkout,
  eyebrow,
  initial,
  from,
  until,
  current,
  keep,
  go,
  onKeep,
  onDone,
  narrow,
}: {
  checkout: Checkout;
  eyebrow: string;
  initial: Set<number>;
  from: Date;
  until: Date;
  current: Date | null;
  keep: string | null;
  go: string;
  onKeep: () => void;
  onDone: (meeting: Meeting) => void;
  narrow: boolean;
}) {
  const [slots, setSlots] = useState(initial);
  const { busy, setBusy, problem, setProblem } = useBusy();
  async function send() {
    setBusy(true);
    setProblem(null);
    try {
      const { data, error } = await api.PUT("/meetings/{checkout_id}/free-time", {
        params: { path: { checkout_id: checkout.id } },
        body: { stretches: stretchesOf(slots) },
      });
      setBusy(false);
      if (data) return onDone(data);
      setProblem(errorMessage(error));
    } catch {
      setBusy(false);
      setProblem(errorMessage(NO_CONNECTION));
    }
  }
  return (
    <div className="wcd">
      <div className="wc-b">
        <p className="cd-e">{eyebrow}</p>
        <WeekGrid
          mode="paint"
          slots={slots}
          from={from}
          until={until}
          current={current}
          onPaint={setSlots}
          narrow={narrow}
        />
        {problem && (
          <p role="alert" className="cd-err">
            {problem}
          </p>
        )}
      </div>
      <div className="wc-f">
        {keep && (
          <button type="button" className="button button-quiet" onClick={onKeep}>
            {keep}
          </button>
        )}
        <button
          type="button"
          className="button button-primary"
          disabled={slots.size === 0 || busy}
          aria-busy={busy || undefined}
          onClick={send}
        >
          {go}
        </button>
      </div>
    </div>
  );
}

/** A4–A6: a checkout of your book, before your answer. What the reader wrote, then when you're free, then yes. */
function Request({
  checkout,
  thread,
  items,
  declining,
  setDeclining,
  reload,
  narrow,
}: {
  checkout: Checkout;
  thread: Thread | null;
  /** More: Decline and Report a problem (A6). */
  items: MoreItem[];
  declining: boolean;
  setDeclining: (on: boolean) => void;
  reload: () => Promise<void>;
  narrow: boolean;
}) {
  const other = firstName(checkout.otherName);
  const [slots, setSlots] = useState<Set<number>>(new Set());
  const { busy, setBusy, problem, setProblem } = useBusy();
  const heading = useRef<HTMLHeadingElement>(null);
  // Her free time is the same in all her checkouts and the yes replaces it, so the week starts from it: an empty
  // one would put off meetings already confirmed in her other checkouts (QC 12-08).
  useEffect(() => {
    let live = true;
    api
      .GET("/meetings/free-time")
      .then(({ data }) => {
        if (live && data?.length) setSlots((painted) => (painted.size ? painted : halfHoursOf(data)));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const notes = (thread?.messages ?? []).filter((message) => !message.from_me && message.kind !== "note");
  const from = new Date(Math.ceil((Date.now() + 2 * 3_600_000) / HALF_HOUR) * HALF_HOUR);
  const until = addDays(new Date(), 21);

  async function yes() {
    setBusy(true);
    setProblem(null);
    // The yes and the free time go together ("Say yes and send these").
    const failure = await attempt(() =>
      api.POST("/checkouts/{checkout_id}/accept", {
        params: { path: { checkout_id: checkout.id } },
        body: { stretches: stretchesOf(slots) },
      }),
    );
    setBusy(false);
    if (failure) return setProblem(failure);
    await reload();
  }

  const card = (
    <div className="wcd">
      <div className="wc-b">
        {narrow && <p className="cd-e">When you’re free</p>}
        <WeekGrid mode="paint" slots={slots} from={from} until={until} onPaint={setSlots} narrow={narrow} />
        {problem && (
          <p role="alert" className="cd-err">
            {problem}
          </p>
        )}
      </div>
      {declining ? (
        <div className="wc-f">
          <p className="wc-q">Decline {other}’s checkout?</p>
          <button type="button" className="button button-quiet" onClick={() => setDeclining(false)}>
            Keep it
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const failure = await attempt(() =>
                api.POST("/checkouts/{checkout_id}/decline", {
                  params: { path: { checkout_id: checkout.id } },
                }),
              );
              setBusy(false);
              if (failure) return setProblem(failure);
              await reload();
            }}
          >
            Decline
          </button>
        </div>
      ) : (
        <div className="wc-f">
          <button type="button" className="button button-quiet" onClick={() => setDeclining(true)}>
            Decline
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={slots.size === 0 || busy}
            aria-busy={busy || undefined}
            onClick={yes}
          >
            {narrow ? "Say yes" : "Say yes and send these"}
          </button>
        </div>
      )}
    </div>
  );

  // H3: on a phone the request is the conversation, with the week as its newest item.
  if (narrow) {
    return (
      <Conversation
        checkout={checkout}
        thread={thread}
        newSince={null}
        step={card}
        noBox
        onSent={() => undefined}
      />
    );
  }
  return (
    <div className="rq">
      <div className="rq-h">
        <h2 ref={heading} className="rq-t">
          {checkout.otherName} asks for your book.
        </h2>
        <MoreMenu items={items} />
      </div>
      {notes.map((note) => (
        <p key={note.id} className="rq-note">
          “{note.text}”
        </p>
      ))}
      {card}
    </div>
  );
}
