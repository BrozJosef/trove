import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { type AwayReason, errorMessage } from "../../api/errors";
import { useWhenBack } from "../../api/status";
import { AppShell } from "../../ui/AppShell";
import { artFor, type BookArt } from "../../ui/art/bookArt";
import { Button } from "../../ui/Button";
import { CoverTitle } from "../../ui/CoverTitle";
import { ErrorPage, type PrepareBack, useWaking } from "../../ui/ErrorPage";
import { type ExpressionName, LibrarianRig } from "../../ui/rig";
import { ONCE } from "../../ui/rig/expressions";
import { usePageTitle } from "../../ui/usePageTitle";
import {
  type Affiliation,
  type CwruDetails,
  cwruBody,
  cwruDetailsOf,
  type MemberContext,
} from "../account/MemberContextFields";
import { useAuth } from "../auth/AuthProvider";
import { joinReturn, setJoinReturn } from "../auth/joinReturn";
import { ReviewOwnBook } from "../book/ReviewOwnBook";
import { ownBookFor } from "../discovery/bookPreload";
import { AnswerPanel, clearDraft, draftKeyFor, keepDraft, takeOrphanDrafts } from "./AnswerPanel";
import { doneWithHandedAnswer, handedAnswer } from "./answerHandOff";
import { apiInterviewClient } from "./apiInterviewClient";
import { BookReveal } from "./BookReveal";
import { END_HOLD_MS, EndOfInterview, markGlideFrom } from "./EndOfInterview";
import {
  AskFrame,
  ErrorMessage,
  Frame,
  RetryContext,
  TypedQuestion,
  WAIT_SHOWS_AFTER_MS,
  Waiting,
} from "./InterviewFrame";
import {
  AwayError,
  type BookEdit,
  type ChapterEdit,
  type DraftBook,
  type DraftChapter,
  type InterviewClient,
  InterviewError,
  type InterviewState,
  LostError,
  type TitleOption,
} from "./interviewClient";
import {
  FIRST_VERSION_SAVED,
  leaveWords,
  NOT_SAVED_ANOTHER_SCREEN,
  STARTED_FOR_EARLIER,
  useSavedLine,
} from "./LeftoverWords";
import { reducedMotion } from "./librarian/pen";
import { useAnnouncer } from "./librarian/useAnnouncer";
import type { Reaction } from "./librarian/useLibrarian";
import { ChangesScreen, WaitBox } from "./ProposedChanges";
import { type OpeningFrom, WritingBook } from "./RevealParts";
import { shelveAway } from "./shelveAway";
import { UndoChanges } from "./UndoChanges";
import { takeIntoPlace, Welcome, WelcomeBack, WelcomeShell } from "./Welcome";

// The interview, direction A (docs/design/shelf/project/InterviewA.dc.html, trove.md §4), with the band
// replaced by the Librarian's line across the top (StartReveal); the member acts below it.

// A wait past this limit stops and offers another try.
const GIVE_UP_AFTER_MS = 120_000;
// "Welcome back" is for coming back, not for a refresh seconds later.
const WELCOME_BACK_AFTER_MS = 60 * 60 * 1000;
// Once a waiting line shows, it stays at least this long, so it can be read.
const WAIT_MIN_SHOWN_MS = 500;
const LOST_DEFAULT = "That didn’t reach the Librarian. Try again.";
/** Ending an adding round didn't go through (AddingEnough). */
const FINISH_LOST = "I couldn’t write the changes. Your answers are kept.";
const LOST_ANSWER = "That didn’t reach the Librarian. Your answer is still here.";
// How often to look while changes are written in the background.
const LOOK_AGAIN_MS = 4000;
// While the titles show, how often to ask whether the inside is written: sooner, so Open my book rarely holds.
const INSIDE_LOOK_MS = 2000;
/** Nothing typed for this long, and the Librarian rests (LibrarianExpressions). */
const REST_AFTER_MS = 15_000;

/** What the spectacles play, and what follows a one-shot. `reaction`: a mark landing set it (useLibrarian's
 * reactionTo), so typing doesn't cut it short. */
export type Mood = { expression: ExpressionName; next?: ExpressionName; reaction?: boolean };
/** What a reaction may take over, besides a one-shot already on its way back to listening (hello, wake) and another
 * reaction: listening, resting, the tilt at a new question. Never a nod, a turn away or a read. */
const REACTS_OVER = new Set<ExpressionName>(["listen", "wake", "rest", "curious"]);
/** Whether a mark's reaction may play over this mood. A one-shot on its way to something a reaction may take over
 * counts too: Start's wink, then the tilt at the first question, would otherwise leave a new member's first answer
 * with no reaction (QC 30251d0). */
export function takesReaction(now: Mood): boolean {
  return Boolean(
    now.reaction || REACTS_OVER.has(now.expression) || (now.next !== undefined && REACTS_OVER.has(now.next)),
  );
}
/** Below 32px wide only these read; anything else stays listening (LibrarianExpressions). A mark's reaction plays at
 * any size (Josef, 2026-12-07). */
const SMALL_MOODS = new Set<ExpressionName>(["listen", "read", "nod", "wake"]);
/** The width under which a mark plays only the small moods (LibrarianExpressions). */
const SMALL_MARK_PX = 32;

/** Whether the question's head-row spectacles are drawn under 32px wide, measured, not guessed from the screen: at
 *  80 (desktop), 54 (phone) and 34 (keyboard up) every expression plays (UI Design, 2026-12-08). */
function useSmallMark(): boolean {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    let observed: Element | null = null;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setSmall(width > 0 && width < SMALL_MARK_PX);
    });
    // The mark comes and goes with the screens; look for it again whenever the page changes.
    const look = () => {
      const mark = document.querySelector(".iv-qmark");
      if (mark === observed) return;
      if (observed) observer.unobserve(observed);
      observed = mark;
      if (mark) observer.observe(mark);
    };
    look();
    const mutations = new MutationObserver(look);
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, []);
  return small;
}

/** Words in the answer box, typed or heard: the Librarian doesn't doze off over them. */
function answerBoxHasWords(): boolean {
  const field = document.querySelector<HTMLElement>(".iv-answer textarea, .iv-answer .lib-field");
  if (!field) return false;
  const words = field instanceof HTMLTextAreaElement ? field.value : field.textContent;
  return Boolean(words?.trim());
}
// For the first moments of a wait the book is usually nearly ready: look this often until then.
const LOOK_FAST_MS = 300;
const LOOK_FAST_FOR_MS = 5000;

/** Into place, 520ms (InterviewA 02): from Start, the welcome's spectacles shrink to the head of the first question
 *  and its card becomes the answer box. Runs before the question's first paint. */
const INTO_PLACE_MS = 520;
function intoPlace() {
  const from = takeIntoPlace();
  const ask = document.querySelector<HTMLElement>(".iv-ask");
  const mark = document.querySelector<HTMLElement>(".iv-qmark");
  const card = document.querySelector<HTMLElement>(".iv-ask .lib-card");
  const floor = document.querySelector<HTMLElement>(".iv-ask .floor");
  if (!from || !ask || !mark || !card) return;
  // Not the page's own fade-in; set on the element, so it doesn't play when the marker below comes off.
  ask.style.animation = "none";
  ask.dataset.intoPlace = "";
  flipFrom(mark, from.mark, true);
  flipFrom(card, from.card, false);
  // The welcome's floor is lower than the question's: it rises with the move rather than jumping.
  if (floor) {
    const to = floor.getBoundingClientRect().height;
    if (Math.abs(to - from.floor) > 1)
      floor.animate([{ height: `${from.floor}px` }, { height: `${to}px` }], {
        duration: INTO_PLACE_MS,
        easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
      });
  }
  setTimeout(() => delete ask.dataset.intoPlace, INTO_PLACE_MS + 200);
}

/** Moves an element from where something else was drawn (its rect) to its own place, in one ease-out. */
function flipFrom(element: HTMLElement, from: DOMRect, keepShape: boolean) {
  const to = element.getBoundingClientRect();
  if (!to.width || !to.height) return;
  const sx = from.width / to.width;
  const sy = keepShape ? sx : from.height / to.height;
  element.style.transformOrigin = "0 0";
  element.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx}, ${sy})`;
  element.getBoundingClientRect();
  element.style.transition = `transform ${INTO_PLACE_MS}ms cubic-bezier(0.2, 0.7, 0.2, 1)`;
  element.style.transform = "";
  element.addEventListener(
    "transitionend",
    () => {
      element.style.transition = "";
      element.style.transformOrigin = "";
    },
    { once: true },
  );
}

/** The page at its top, for real. Just after the keyboard closes, iOS 26 Safari takes a move to the top but keeps
 *  drawing the page where it was (about 40pt down, TROVE under the clock), and puts that offset back on the next
 *  layout. A real scroll a frame later (down a point, then up) makes it draw, and keep, the top. */
function toTop() {
  const root = document.documentElement;
  root.scrollTop = 0;
  requestAnimationFrame(() => {
    if (root.scrollHeight <= root.clientHeight) return;
    root.scrollTop = 1;
    requestAnimationFrame(() => {
      root.scrollTop = 0;
    });
  });
}
// The end's wait (InterviewEnd) shows only until the titles land, so it keeps asking this often the whole time: at
// LOOK_AGAIN_MS the book rose up to 4 s after they were ready (QC 12-07).
const END_LOOK_MS = 1000;

class TimedOut extends Error {}

function giveUpAfter(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new TimedOut()), ms));
}

function isLost(reason: unknown): boolean {
  // fetch rejects with a TypeError when the network fails, and its own words aren't for members.
  return reason instanceof TypeError || reason instanceof TimedOut || reason instanceof LostError;
}

function readSeen(key: string): number | null {
  try {
    const value = localStorage.getItem(key);
    return value ? Number(value) : null;
  } catch {
    return null;
  }
}

function writeSeen(key: string) {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    // Without storage the member is welcomed back a little too often. No harm done.
  }
}

// Where the member is, to tell a new question or screen from the same one.
function placeOf(state: InterviewState | null): string {
  if (!state) return "";
  if (state.stage === "asking") return `asking:${state.questionId ?? state.question}`;
  return state.stage === "drafting" && state.failed ? "draftingFailed" : state.stage;
}

async function saveContext(context: MemberContext, details: CwruDetails): Promise<void> {
  const [placed, detailed] = await Promise.all([
    api.PUT("/auth/me/context", { body: context }),
    api.PUT("/auth/me/cwru", { body: cwruBody(details) }),
  ]);
  if (!placed.data) throw new InterviewError(errorMessage(placed.error));
  if (!detailed.data) throw new InterviewError(errorMessage(detailed.error));
}

export function InterviewPage({
  client = apiInterviewClient,
  saveMemberContext,
}: {
  client?: InterviewClient;
  saveMemberContext?: (context: MemberContext, details: CwruDetails) => Promise<void>;
}) {
  usePageTitle("Your interview");
  const { user, refreshUser } = useAuth();
  // Books carry the full name; it falls back to the first name for accounts made before last names.
  const authorName = user?.full_name ?? "";

  const userId = user?.id ?? "anon";
  const seenKey = `trove_interview_seen:${userId}`;

  const [state, setState] = useState<InterviewState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [welcomedBack, setWelcomedBack] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Ending an adding round: pressed (its button busy), and failed (the error goes under the answer, not above it).
  const [finishing, setFinishing] = useState(false);
  const [finishFailed, setFinishFailed] = useState(false);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // The Librarian is away (the API's 503 ai_unavailable): in the question's place mid-interview, or the whole page.
  // `since` tells one stay away from the next, so a second one starts its watch afresh.
  const [away, setAway] = useState<{
    firstMs: number | null;
    inPlace: boolean;
    since: number;
    reason?: AwayReason;
  } | null>(null);
  // Just back from away: the screen that follows comes in under a still header, and (from in place) the dozing pair
  // hands over to the head-row pair as it does. `at` keys one return from the next.
  const [handover, setHandover] = useState<{ at: number; pair: boolean } | null>(null);
  // Back from away with the pair carried into the head row, the question types once it lands, not under it.
  // Kept with the question it's for, so a question that didn't type leaves nothing for the next.
  const typeAfter = useRef<{ question: string; ms: number } | null>(null);
  // The answer or skip is saved, but the next question didn't come through.
  const [interrupted, setInterrupted] = useState<"answer" | "skip" | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const [search] = useSearchParams();
  const adding = search.has("add");
  const location = useLocation();
  const fromLostReading = Boolean((location.state as { answerSaved?: boolean } | null)?.answerSaved);
  // Answered on My book a moment ago: straight on to the Librarian's following question, no welcome back.
  const justAnswered = Boolean((location.state as { answered?: boolean } | null)?.answered);
  const navigate = useNavigate();
  // The title the member chose, so the book stays on screen, open, while it's written.
  const [chosenTitle, setChosenTitle] = useState<string | null>(null);
  // Just chosen: the book arrives closed and opens, once, on whichever open-book screen comes first.
  const [bookOpens, setBookOpens] = useState(false);
  useEffect(() => {
    if (!bookOpens || (stageOf(state) !== "drafting" && stageOf(state) !== "reviewing")) return;
    const timer = setTimeout(() => setBookOpens(false), OPEN_MS + 200);
    return () => clearTimeout(timer);
  }, [bookOpens, state]);
  // Open my book was pressed on the reveal in this visit: the waiting and the review keep the reveal's book, and its
  // three titles, so it opens into the review rather than the screen changing under it.
  const [revealOpened, setRevealOpened] = useState(false);
  const [revealTitles, setRevealTitles] = useState<TitleOption[]>([]);
  const openBook =
    (interviewId: string, titles: TitleOption[]) => (titleId: string, design: string, own?: string) => {
      const title = own ?? titles.find((option) => option.id === titleId)?.title ?? null;
      setRevealTitles(titles);
      setRevealOpened(true);
      setChosenTitle(title);
      try {
        if (title) sessionStorage.setItem(`trove_chosen:${interviewId}`, title);
      } catch {
        // Without storage the waiting book shows the lead title after a refresh.
      }
      void run(
        "The Librarian is writing your book…",
        () =>
          own
            ? client.chooseTitle(interviewId, titleId, design, own)
            : client.chooseTitle(interviewId, titleId, design),
        // The reveal shows its own wait, so the book opens as soon as it can.
        { noHold: true },
      );
    };
  const [leftAsIs, setLeftAsIs] = useState(false);
  // What the last send tried to save, when the reply never came, so nobody can tell if it arrived.
  const unsure = useRef<string | null>(null);

  // Sending again after a lost reply: the first try may have arrived. Look first, and send what's in the
  // field now only if it didn't, so a member's edit is never replaced by their first version.
  const lookThenSend = async (words: string | undefined, call: () => Promise<InterviewState>) => {
    const sent = unsure.current;
    if (sent === null) return call();
    const now = await client.current();
    if (!now || placeOf(now) === placeOf(latest.current)) return call();
    unsure.current = null;
    if (!words || words === sent) {
      if (sent) setNotice("Your answer was saved.");
    } else if (now.stage === "asking") {
      keepDraft(draftKeyFor(userId, now.questionId ?? now.question), words);
      setNotice("Your first version was saved. Your changes are still here for the next answer.");
    } else {
      leaveWords(userId, FIRST_VERSION_SAVED, words);
    }
    return now;
  };
  // On a 409 the interview has moved on. It may be this send that arrived, or another screen that
  // answered first, in which case the words here were never saved and must not disappear.
  const onMoved = (words: string | undefined) => (now: InterviewState, alreadySaved: boolean) => {
    unsure.current = null;
    if (!words) return;
    if (alreadySaved) {
      setNotice("Your answer was saved.");
    } else if (now.stage === "asking") {
      keepDraft(draftKeyFor(userId, now.questionId ?? now.question), words);
      setNotice(
        "You’d already moved past that question on another screen. Your words are still here. Send them if they fit.",
      );
    } else {
      leaveWords(userId, NOT_SAVED_ANOTHER_SCREEN, words);
    }
  };
  // The spectacles at the head of the question are the Librarian (InterviewA, LibrarianExpressions): quiet by
  // default, and moved only by what the member does.
  const [mood, setMood] = useState<Mood>({ expression: "hello" });
  // A mark landing: one reaction, then listening again. Once it has played the mood goes back to plain listening, so
  // the next one plays from the start even when it's the same.
  const reactionDone = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reactToMarks = useCallback((reaction: Reaction) => {
    if (reducedMotion()) return;
    setMood((now) => (takesReaction(now) ? { expression: reaction, next: "listen", reaction: true } : now));
    clearTimeout(reactionDone.current);
    reactionDone.current = setTimeout(
      () => setMood((now) => (now.reaction ? { expression: "listen" } : now)),
      (ONCE[reaction]?.end ?? 0) * 1000,
    );
  }, []);
  useEffect(() => () => clearTimeout(reactionDone.current), []);
  const smallMark = useSmallMark();
  // Pressing Start: a wink, then the first question types in.
  const started = useRef(false);
  // The end (InterviewEnd): the question and the box sink away, the wait holds at least END_HOLD_MS, and the reveal
  // that follows it starts from the same centred spectacles.
  const [leaving, setLeaving] = useState(false);
  const holdUntil = useRef(0);
  const [fromEnd, setFromEnd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const announcer = useAnnouncer();
  const savedLine = useSavedLine();

  // An answer sent from My book on its way: the usual wait shows here until it is saved.
  const [answering] = useState(() => handedAnswer() !== null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: loadAttempt is what asks for another try
  useEffect(() => {
    let live = true;
    // Read here rather than kept: a remount (StrictMode) finds it again, and a later try never waits on it twice.
    const handed = handedAnswer();
    const unsent = async (): Promise<string | null> => {
      if (!handed) return null;
      try {
        return (await handed.sent) === "stale" ? ANSWER_MOVED_ON : null;
      } catch (reason) {
        return messageOf(reason);
      }
    };
    unsent()
      .then((problem) => {
        if (!live) return undefined;
        if (handed) doneWithHandedAnswer(handed);
        if (problem === null) return client.current().then((current) => ({ current }));
        // Nothing was saved: back to My book, the member's words still on the pad and the reason beside them.
        navigate("/my-book", { replace: true, state: { unsent: handed?.words, unsentProblem: problem } });
        live = false;
        return undefined;
      })
      .then((got) => {
        if (!live || !got) return;
        const { current } = got;
        const seen = readSeen(seenKey);
        const away = seen === null || Date.now() - seen > WELCOME_BACK_AFTER_MS;
        setState(current);
        setAway(null);
        setWelcomedBack(!justAnswered && away && current?.stage === "asking" && current.hasAnswers);
        writeSeen(seenKey);
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof AwayError) {
          // The interview is there; only its next question waits for the Librarian. The member has arrived, so
          // the Librarian's return carries straight on rather than welcoming them back.
          writeSeen(seenKey);
          setAway({ firstMs: reason.retryAfterMs, inPlace: true, since: Date.now(), reason: reason.reason });
          return;
        }
        setLoadFailed(true);
        // On a developer's machine the API's reason (often a missing key) is the fastest way to the fix.
        setLoadProblem(import.meta.env.DEV && reason instanceof InterviewError ? reason.message : null);
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [client, seenKey, loadAttempt]);

  // Words typed here that were never sent, because another screen moved the interview on.
  const placeForDrafts =
    state?.stage === "asking" ? draftKeyFor(userId, state.questionId ?? state.question) : null;
  useEffect(() => {
    if (!loaded || !placeForDrafts) return;
    for (const text of takeOrphanDrafts(userId, placeForDrafts))
      leaveWords(userId, STARTED_FOR_EARLIER, text);
  }, [loaded, placeForDrafts, userId]);

  // The writing happens in the background, so the screen moves on by itself when it's done.
  const stage = state?.stage;
  const place = placeOf(state);
  // Right after a pick the book is usually ready within moments, so it looks often at first, then settles.
  useEffect(() => {
    if (stage !== "writing" && place !== "drafting") return;
    const began = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    const look = () => {
      const soon = Date.now() - began < LOOK_FAST_FOR_MS;
      timer = setTimeout(
        () => {
          client
            .current()
            .then((now) => {
              if (!live) return;
              if (!now || placeOf(now) === place) return look();
              const hold = holdUntil.current - Date.now();
              if (hold <= 0) return setState(now);
              timer = setTimeout(() => live && setState(now), hold);
            })
            .catch(() => live && look());
        },
        // The end looks every second from the start: its titles take seconds, never moments (QC 30251d0).
        place === "drafting" ? END_LOOK_MS : soon ? LOOK_FAST_MS : LOOK_AGAIN_MS,
      );
    };
    look();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [client, stage, place]);

  // The book's one inside is written while the member looks at the titles: look now and then, so Open my book
  // opens at once as soon as it's there, with no hold. Only the flag is taken, so nothing on screen moves.
  const insideWaits = state?.stage === "choosing" && !state.insideReady;
  useEffect(() => {
    if (!insideWaits) return;
    let live = true;
    const timer = setInterval(() => {
      client
        .current()
        .then((now) => {
          if (!live || now?.stage !== "choosing" || !now.insideReady) return;
          setState((was) => (was?.stage === "choosing" ? { ...was, insideReady: true } : was));
        })
        .catch(() => undefined);
    }, INSIDE_LOOK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [client, insideWaits]);

  // While the Librarian works the member's side is inert, which drops keyboard focus to the page.
  // If they stayed on the same screen, put it back at the start of their side.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy) {
      wasBusy.current = true;
      return;
    }
    if (!wasBusy.current) return;
    wasBusy.current = false;
    const focused = document.activeElement;
    if (!focused || focused === document.body) {
      document.querySelector<HTMLElement>(".iv-act")?.focus({ preventScroll: true });
    }
  }, [busy]);

  // Every question types in at reading speed (InterviewA), once: the box waits empty until it is whole. Set before
  // paint, so a new question never flashes whole first. Read by the focus below through the ref, without re-running
  // it when the typing ends: TypedQuestion's onDone moves the keyboard then.
  const [typing, setTyping] = useState<string | null>(null);
  const typingNow = useRef<string | null>(null);
  const typedPlaces = useRef(new Set<string>());
  const arrived = useRef(false);
  // The at-limit screen has said it needs more, so the questions after Keep answering don't say it again (QC).
  const limitSaid = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per place; justAnswered only matters on arrival
  useLayoutEffect(() => {
    // At the limit is a screen of the interview too: the question after "Keep answering" types in.
    if (place === "notEnough") {
      arrived.current = true;
      limitSaid.current = true;
      return;
    }
    if (!place.startsWith("asking:") || typedPlaces.current.has(place)) return;
    typedPlaces.current.add(place);
    // Coming back to a question already asked, it is simply there, and the Librarian says hello. Arriving from My
    // book's pad with an answer is the next question, so it types in (UI Design, 2026-12-08).
    const returning = !arrived.current && !started.current && !justAnswered;
    arrived.current = true;
    if (returning) {
      setMood({ expression: "hello", next: "listen" });
      return;
    }
    if (reducedMotion()) return;
    if (started.current) intoPlace();
    typingNow.current = place;
    setTyping(place);
    // Every question opens on Listening (UI Design, 2026-12-08); Start winks first.
    setMood(started.current ? { expression: "wink", next: "listen" } : { expression: "listen" });
    started.current = false;
  }, [place]);
  const typingHere = typing !== null && typing === place && !busy;
  // A new question (another round) clears the end's sinking.
  useEffect(() => {
    if (place.startsWith("asking:")) setLeaving(false);
  }, [place]);

  // Left alone for a while the Librarian rests; a key, the microphone or a click wakes it. The first keystroke ends
  // its curious look at a new question.
  const askingNow = place.startsWith("asking:") && !busy && !typingHere;
  useEffect(() => {
    if (!askingNow) return;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Only over an empty box (UI Design, 2026-12-08): words waiting there mean the member is still at it.
        if (answerBoxHasWords()) arm();
        else setMood({ expression: "rest" });
      }, REST_AFTER_MS);
    };
    const stir = () => {
      setMood((now) =>
        now.expression === "rest"
          ? { expression: "wake", next: "listen" }
          : (now.expression === "curious" || now.next === "curious") && !now.reaction
            ? { expression: "listen" }
            : now,
      );
      arm();
    };
    arm();
    document.addEventListener("keydown", stir, true);
    document.addEventListener("pointerdown", stir, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", stir, true);
      document.removeEventListener("pointerdown", stir, true);
    };
  }, [askingNow]);

  // A new question or screen starts at the top with the Librarian's words in view. Where there's a real
  // keyboard the member can start typing at once; on a phone that would cover the question.
  useEffect(() => {
    if (!loaded || loadFailed) return;
    toTop();
    // While the opening writes, the keyboard waits at the question; it moves to the answer once typed.
    const asking = place.startsWith("asking:") && !welcomedBack && typingNow.current !== place;
    const hasKeyboard = window.matchMedia?.("(hover: hover)").matches;
    const field =
      asking && hasKeyboard
        ? document.querySelector<HTMLElement>(".iv-answer textarea, .iv-answer [role=textbox]")
        : null;
    (field ?? document.querySelector<HTMLElement>(".iv-say"))?.focus({ preventScroll: true });
  }, [place, loaded, loadFailed, welcomedBack]);

  const calling = useRef(false);
  // Runs one call with a calm waiting line at the top; the screen stays put until it answers.
  const run = useCallback(
    async (
      waiting: string,
      call: () => Promise<InterviewState>,
      options: {
        /** What to repeat if the Librarian fails. */
        retryWith?: () => Promise<InterviewState>;
        /** Instead of Try again, when the API says the member's part was saved and the rest failed. */
        onSavedButStuck?: () => void;
        /** The Librarian is away; what was sent was saved before they went. */
        onAway?: () => void;
        onSuccess?: () => void;
        /** The interview had already moved past this screen. */
        onMoved?: (now: InterviewState, alreadySaved: boolean) => void;
        lost?: string;
        /** The member's own button is the retry, so what's in the field now is what gets sent. */
        noRetry?: boolean;
        onLost?: () => void;
        /** The call already ends in its own motion (the interview's end), so the waiting line's minimum doesn't apply. */
        noHold?: boolean;
      } = {},
    ) => {
      // A second press while the first is on its way (a double click, Enter twice) does nothing.
      if (calling.current) return false;
      calling.current = true;
      const began = Date.now();
      setBusy(waiting);
      setError(null);
      setFinishFailed(false);
      setRetry(null);
      setNotice(null);
      // Where the interview really is, if it isn't where this screen thinks. Null if it's the same.
      const movedOn = async () => {
        const now = await client.current();
        return now && placeOf(now) !== placeOf(latest.current) ? now : null;
      };
      const arrive = (now: InterviewState) => {
        setState(now);
        setInterrupted(null);
        writeSeen(seenKey);
        options.onSuccess?.();
      };
      try {
        const now = await Promise.race([call(), giveUpAfter(GIVE_UP_AFTER_MS)]);
        setAway(null);
        // A waiting line that did appear stays long enough to be read, rather than flickering away.
        const shownFor = Date.now() - began - WAIT_SHOWS_AFTER_MS;
        if (!options.noHold && shownFor > 0 && shownFor < WAIT_MIN_SHOWN_MS)
          await new Promise((done) => setTimeout(done, WAIT_MIN_SHOWN_MS - shownFor));
        arrive(now);
        return true;
      } catch (reason) {
        if (reason instanceof AwayError) {
          // Mid-interview the Librarian dozes in the question's place; anywhere else (starting, reopening, the
          // writing) the whole page says they're away. What was sent was saved first.
          const stage = latest.current?.stage;
          options.onAway?.();
          setAway({
            firstMs: reason.retryAfterMs,
            inPlace: stage === "asking" || stage === "notEnough",
            since: Date.now(),
            reason: reason.reason,
          });
        } else if (isLost(reason)) {
          setError(options.lost ?? LOST_DEFAULT);
          options.onLost?.();
          if (!options.noRetry) {
            // The first try may have arrived even though the reply didn't. Look before repeating it.
            const looked = async () => (await movedOn()) ?? call();
            setRetry(() => () => {
              run(waiting, looked, options);
            });
          }
        } else if (reason instanceof InterviewError && reason.conflict) {
          // A 409 means this screen is out of date. Show what's true rather than the refusal.
          const now = await movedOn().catch(() => null);
          if (now) {
            options.onMoved?.(now, reason.alreadySaved);
            arrive(now);
            return true;
          }
          setError(messageOf(reason));
        } else if (reason instanceof InterviewError && reason.retryable) {
          if (options.onSavedButStuck) {
            options.onSavedButStuck();
          } else {
            setError(messageOf(reason));
            const again = options.retryWith ?? call;
            setRetry(() => () => {
              run(waiting, again, { ...options, retryWith: again });
            });
          }
        } else {
          setError(messageOf(reason));
        }
        return false;
      } finally {
        calling.current = false;
        setBusy(null);
      }
    },
    [client, seenKey],
  );

  // Put it on the shelf (Josef, 2026-12-10): no screen of its own. Once the book is shelved it closes, and drops away
  // as the library dissolves in behind it (shelveAway.ts). Sent here by a checkout's own-book gate, the way on is back
  // to that book (Josef, 2026-12-08), with the same motion.
  // Gone to the library: the "done" this call answers with mustn't send the member on to My book instead.
  const shelvedAway = useRef(false);
  const shelve = useCallback(
    (id: string) =>
      run(
        "Putting your book on the shelf…",
        async () => {
          const next = await client.putOnShelf(id);
          const kept = joinReturn();
          const to = kept?.kind === "checkout" ? `/checkouts/new/${encodeURIComponent(kept.bookId)}` : "/";
          if (kept?.kind === "checkout") setJoinReturn(null);
          const shelved = next.stage === "done" ? next.book : null;
          const book = {
            id: shelved?.bookId ?? "",
            title: shelved?.title ?? "",
            authorName: shelved?.authorName ?? "",
            design: shelved?.design,
          };
          // The library's shell keeps what this reads of the member's own book (My book, not Wishlist, from the first
          // frame of the close) only if it knows whose it is.
          ownBookFor(user?.id ?? null);
          await shelveAway(book, (shelving) => {
            shelvedAway.current = true;
            // Into the library by its own book screen, which closes the book as on the shelf (ShelfPage); back to a
            // checkout, or with no spread to close, straight there.
            if (shelving && to === "/" && book.id)
              navigate(`/books/${encodeURIComponent(book.id)}`, { state: { shelving } });
            else navigate(to);
          });
          return next;
        },
        { noHold: true },
      ),
    [run, client, navigate, user?.id],
  );

  // Back from away: read the interview afresh, which writes the next question or carries the writing on. The read
  // starts as the Librarian wakes, so the next screen is ready when the hold ends (useWaking), not a blank wait after.
  const prepareBack = useCallback(
    (pair: boolean): PrepareBack =>
      async () => {
        try {
          const current = await client.current();
          return () => {
            setState(current);
            setAway(null);
            setWelcomedBack(false);
            writeSeen(seenKey);
            // The same test as Handover's: a drawn pair, and motion.
            const drawn = document.querySelector(".iv-away svg")?.getBoundingClientRect().width;
            typeAfter.current =
              pair && drawn && !reducedMotion() && current && "question" in current
                ? { question: current.question, ms: CARRY_MS }
                : null;
            setHandover({ at: Date.now(), pair });
          };
        } catch (reason) {
          // Away again already: dozing again, watched afresh.
          if (reason instanceof AwayError)
            return () =>
              setAway({
                firstMs: reason.retryAfterMs,
                inPlace: true,
                since: Date.now(),
                reason: reason.reason,
              });
          return () => {
            setAway(null);
            setLoadFailed(true);
          };
        }
      },
    [client, seenKey],
  );

  const screen = (() => {
    // The welcome's floor and empty layout, no words, so nothing flashes before the first real screen (UI Design,
    // 2026-12-08). The wait is still said to a screen reader.
    if (!loaded)
      return (
        <WelcomeShell>
          {answering ? "The Librarian is thinking…" : "The Librarian is finding your place…"}
        </WelcomeShell>
      );

    // Not the start screen: this member may well have an interview we just couldn't read.
    if (loadFailed) {
      return (
        <Frame say="I couldn’t find your place just now. Nothing you’ve said is lost.">
          {loadProblem && <p className="iv-note">{loadProblem}</p>}
          <div className="iv-row">
            <Button
              onClick={() => {
                setLoadFailed(false);
                setLoaded(false);
                setLoadAttempt((count) => count + 1);
              }}
            >
              Try again
            </Button>
          </div>
        </Frame>
      );
    }

    // The Librarian away (ErrorPages, 2026-12-07). Starting, reopening and the writing wait on the sitewide page,
    // under the site's own header; mid-interview the Librarian dozes in the question's place. Either way, once
    // /status says they're back the page looks again, and the API carries on where it stopped.
    const writingAway = (state?.stage === "drafting" || state?.stage === "writing") && Boolean(state.away);
    if ((away && !away.inPlace) || writingAway) {
      const why = away?.reason ?? (state && "awayReason" in state ? state.awayReason : undefined);
      return (
        <AppShell>
          <ErrorPage
            key={away?.since}
            kind="away"
            firstLookMs={away?.firstMs}
            prepareBack={prepareBack(false)}
            note={why && AWAY_WHY[why]}
          />
        </AppShell>
      );
    }
    if (away)
      return (
        <AwayInPlace
          key={away.since}
          why={away.reason && AWAY_WHY[away.reason]}
          firstLookMs={away.firstMs}
          prepareBack={prepareBack(true)}
        />
      );

    // Reopening: from My book, on a book that's on the shelf. Nothing is open until they press Start.
    if (adding && (!state || state.stage === "done" || state.stage === "nothing")) {
      const say = "A few more questions, about what isn’t in your book yet. You can finish after any answer.";
      return (
        <Frame
          canLeave={false}
          busy={Boolean(busy)}
          say={busy ? <Waiting holding={say}>{busy}</Waiting> : say}
        >
          <ErrorMessage message={error} />
          <div className="iv-row">
            <Button
              aria-busy={Boolean(busy)}
              onClick={() =>
                // ?add only lasts until Start, so the end of this round doesn't land back here.
                run("The Librarian is getting ready…", () => client.reopen(), {
                  onSuccess: () => navigate("/interview", { replace: true }),
                })
              }
            >
              Start the questions
            </Button>
            <Link to="/my-book" className="button button-quiet">
              Back to my book
            </Link>
          </div>
        </Frame>
      );
    }

    if (!state) {
      const persistContext =
        saveMemberContext ??
        (async (context: MemberContext, details: CwruDetails) => {
          await saveContext(context, details);
          await refreshUser().catch(() => undefined);
        });
      return (
        <StartScreen
          userId={userId}
          busy={busy}
          error={error}
          started={Boolean(retry)}
          initialAffiliations={user?.affiliations ?? []}
          initialFounder={user?.founder ?? false}
          initialDetails={cwruDetailsOf(user)}
          onStart={(resume, context, details) =>
            run(
              resume ? "The Librarian is reading your résumé…" : "The Librarian is getting ready…",
              // "Already started" means an earlier press got through: load that interview rather than refuse.
              () =>
                persistContext(context, details)
                  .then(() => client.start(resume))
                  .catch(async (reason) => {
                    if (!(reason instanceof InterviewError && reason.conflict)) throw reason;
                    const now = await client.current();
                    if (!now) throw reason;
                    return now;
                  }),
              {
                // A 502 here means the interview exists but its first question failed.
                retryWith: () => client.askAgain(""),
                onSuccess: () => {
                  started.current = true;
                },
              },
            )
          }
        />
      );
    }

    const say = (text: string) => (busy ? <Waiting holding={text}>{busy}</Waiting> : text);

    switch (state.stage) {
      case "asking": {
        const draftKey = draftKeyFor(userId, state.questionId ?? state.question);
        const inAdding = state.round === "adding";
        const phase = inAdding ? undefined : state.phase;
        if (welcomedBack) {
          return <WelcomeBack topic={state.lastTopic} error={error} onBack={() => setWelcomedBack(false)} />;
        }
        // The interview is ending: the question and the box sink and fade over 400ms while the head-row spectacles
        // stay, then the end's spectacles take over from that very place and glide to the centre (InterviewEnd).
        const sinkAway = async () => {
          // On a phone the keyboard leaves the page scrolled down: the end and the reveal start at the top.
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          toTop();
          setLeaving(true);
          await new Promise((done) => setTimeout(done, reducedMotion() ? 0 : 400));
          markGlideFrom();
        };
        const moveOn = (
          kind: "answer" | "skip",
          words: string | undefined,
          call: () => Promise<InterviewState>,
        ) => {
          if (calling.current) return Promise.resolve(false);
          setMood(
            kind === "answer" ? { expression: "nod", next: "read" } : { expression: "away", next: "read" },
          );
          const send = () =>
            lookThenSend(words, call).then(async (now) => {
              if (!inAdding && now.stage !== "asking" && !("away" in now && now.away)) await sinkAway();
              return now;
            });
          return run("The Librarian is thinking…", send, {
            lost: kind === "answer" ? LOST_ANSWER : LOST_DEFAULT,
            noRetry: true,
            onLost: () => {
              if (words) unsure.current = words;
            },
            onSuccess: () => {
              unsure.current = null;
              clearDraft(draftKey);
            },
            onMoved: onMoved(words),
            // The answer was saved, so a refresh must not bring the words back as a draft.
            onAway: () => {
              unsure.current = null;
              clearDraft(draftKey);
            },
            onSavedButStuck: () => {
              clearDraft(draftKey);
              unsure.current = null;
              if (interrupted) setNotice("That didn’t work either. Try again in a moment.");
              setInterrupted(kind);
            },
          });
        };
        if (interrupted) {
          return (
            <Frame phase={phase} say={say(state.question)} busy={Boolean(busy)}>
              <ErrorMessage message={error} />
              <p className="iv-stuck" role="status">
                {interrupted === "answer" && "Your answer is saved. "}
                The next question didn’t come through.
              </p>
              {notice && (
                <p className="iv-note" role="status">
                  {notice}
                </p>
              )}
              <div className="iv-row">
                <Button
                  aria-busy={Boolean(busy)}
                  onClick={() => moveOn(interrupted, undefined, () => client.askAgain(state.id))}
                >
                  Ask me the next question
                </Button>
              </div>
            </Frame>
          );
        }
        // From the API, counted as the hard stop counts (skips never move it): 12 only on the last question.
        const number = state.questionNumber ?? null;
        const finishNow = async (words: string | undefined) => {
          // AddingEnough: the spectacles read while the changes are written.
          setMood(inAdding ? { expression: "read" } : { expression: "wink", next: "read" });
          setFinishing(true);
          const done = await run(
            // The spec's words for the round's end (AddingEnough).
            inAdding ? "Writing the changes" : "The Librarian is gathering what you said…",
            () =>
              lookThenSend(words, () => client.finish(state.id, words)).then(async (now) => {
                if (inAdding || now.stage === "asking") return now;
                await sinkAway();
                return now;
              }),
            {
              lost: inAdding ? FINISH_LOST : words ? LOST_ANSWER : LOST_DEFAULT,
              // Ending a round, the button itself is the retry.
              noRetry: inAdding || Boolean(words),
              onLost: () => {
                if (words) unsure.current = words;
              },
              onSuccess: () => {
                unsure.current = null;
                clearDraft(draftKey);
              },
              onMoved: onMoved(words),
              noHold: !inAdding,
              // After a 502 the words are already saved, so a second try sends none.
              retryWith: () => client.finish(state.id),
            },
          );
          setFinishing(false);
          if (done === false && inAdding) {
            setFinishFailed(true);
            // The error box is up: the Librarian looks back at the member, not at the page it couldn't write.
            setMood({ expression: "listen" });
          }
          return done;
        };
        const shownMood =
          smallMark && !SMALL_MOODS.has(mood.expression) && !mood.reaction
            ? { expression: "listen" as const }
            : mood;
        return (
          <AskFrame
            eyebrow={
              inAdding
                ? "Adding to your book"
                : // Past the limit the count stops, as on the at-limit screen (UI Design, 2026-12-07). From the
                  // API, so a reload shows the same.
                  state.pastLimit || limitSaid.current
                  ? "The interview"
                  : number
                    ? `Question ${number}`
                    : "Question"
            }
            mark={<LibrarianRig expression={shownMood.expression} then={shownMood.next} />}
            sent={Boolean(busy)}
            finishing={finishing}
            question={
              typingHere ? (
                <TypedQuestion
                  text={state.question}
                  after={typeAfter.current?.question === state.question ? typeAfter.current.ms : 0}
                  onDone={() => {
                    typingNow.current = null;
                    setTyping(null);
                    // Only if the member hasn't gone somewhere themselves in the meantime.
                    const focused = document.activeElement;
                    if (focused && focused !== document.body && !focused.classList.contains("iv-say")) return;
                    if (!window.matchMedia?.("(hover: hover)").matches) return;
                    document
                      .querySelector<HTMLElement>(".iv-answer textarea, .iv-answer [role=textbox]")
                      ?.focus({ preventScroll: true });
                  }}
                />
              ) : (
                // Sent, the question stays where it is, a shade lighter, while the Librarian reads (InterviewA).
                state.question
              )
            }
            typing={typingHere}
            busy={Boolean(busy) && !leaving}
            leaving={leaving}
          >
            <p className="iv-visually-hidden" role="status">
              {/* A reply that comes back at once says nothing. */}
              {busy && <Waiting holding=" ">{busy}</Waiting>}
            </p>
            <ErrorMessage message={finishFailed ? null : error} />
            {notice && (
              <p className="iv-note" role="status">
                {notice}
              </p>
            )}
            {state.needsMore && !state.pastLimit && !limitSaid.current && (
              <p className="iv-note iv-note-big">I need a little more before I can write your book.</p>
            )}
            <AnswerPanel
              key={draftKey}
              draftKey={draftKey}
              busy={Boolean(busy)}
              onSend={(text) => moveOn("answer", text, () => client.answer(state.id, text))}
              onSkip={() => moveOn("skip", undefined, () => client.skip(state.id))}
              // The first interview ends when the Librarian has enough, with no way out early and no progress line
              // (Josef, 2026-12-07). Adding to a book keeps its way to stop.
              exit={
                inAdding && state.canFinish
                  ? {
                      label: "That’s enough. Write the changes",
                      labelWithWords: "Send this, then write the changes",
                      onFinish: finishNow,
                      busy: finishing,
                      // A failed end sits under the answer (under the button on a phone), not above the question.
                      problem:
                        finishFailed && error ? (
                          // One line for every failure here, whatever the API said (AddingEnough).
                          <p className="iv-exit-m" role="alert">
                            <b aria-hidden="true">!</b>
                            {FINISH_LOST}
                          </p>
                        ) : null,
                    }
                  : undefined
              }
              librarian={{
                client,
                interviewId: state.id,
                questionId: state.questionId ?? state.question,
                view: state.librarian,
                say: announcer.say,
                react: reactToMarks,
              }}
            />
            {announcer.region}
          </AskFrame>
        );
      }
      case "choosing":
        return (
          <BookReveal
            key={state.id}
            interviewId={state.id}
            member={user?.id}
            stage="choosing"
            titles={state.titles}
            insideReady={state.insideReady}
            fromEnd={fromEnd}
            author={authorName}
            error={error}
            onOpen={openBook(state.id, state.titles)}
            review={() => null}
          />
        );
      case "reviewing": {
        // Arriving from the reveal, the reveal's book opens into the review (one element the whole way).
        if (revealOpened)
          return (
            <BookReveal
              key={state.id}
              interviewId={state.id}
              member={user?.id}
              stage="review"
              titles={revealTitles}
              author={authorName}
              design={state.book.design}
              error={error}
              onOpen={() => undefined}
              review={(art, from, opening) => (
                <ReviewScreen
                  bare
                  art={art}
                  openFrom={from}
                  book={state.book}
                  opening={opening}
                  onEditBook={async (edit) => {
                    const book = await client.editBook(edit);
                    setState({ id: state.id, stage: "reviewing", book });
                  }}
                  onEditChapter={async (chapterId, edit) => {
                    const book = await client.editChapter(chapterId, edit);
                    setState({ id: state.id, stage: "reviewing", book });
                  }}
                  busy={busy}
                  error={error}
                  loadOtherTitles={() => client.otherTitles(state.id)}
                  onChangeTitle={(titleId) =>
                    run("Changing the title…", () => client.changeTitle(state.id, titleId))
                  }
                  onRemove={(chapterId) =>
                    run("Removing that chapter…", () => client.removeChapter(state.id, chapterId))
                  }
                  onShelve={() => shelve(state.id)}
                />
              )}
            />
          );
        return (
          <ReviewScreen
            art={state.book.bookId ? artFor(state.book.bookId, state.book.design) : undefined}
            book={state.book}
            opening={bookOpens}
            onEditBook={async (edit) => {
              const book = await client.editBook(edit);
              setState({ id: state.id, stage: "reviewing", book });
            }}
            onEditChapter={async (chapterId, edit) => {
              const book = await client.editChapter(chapterId, edit);
              setState({ id: state.id, stage: "reviewing", book });
            }}
            busy={busy}
            error={error}
            loadOtherTitles={() => client.otherTitles(state.id)}
            onChangeTitle={(titleId) =>
              run("Changing the title…", () => client.changeTitle(state.id, titleId))
            }
            onRemove={(chapterId) =>
              run("Removing that chapter…", () => client.removeChapter(state.id, chapterId))
            }
            onShelve={() => shelve(state.id)}
          />
        );
      }
      case "done":
        if (shelvedAway.current) return null;
        return <Navigate to="/my-book" replace state={{ leftAsIs }} />;
      case "drafting":
        if (state.failed) {
          const about = state.about === "titles" ? "your titles" : "your book";
          return (
            <Frame busy={Boolean(busy)} say={say(`I couldn’t finish writing ${about}.`)}>
              <p className="iv-note iv-note-big">{savedLine}</p>
              <ErrorMessage message={error} />
              <div className="iv-row">
                <Button
                  aria-busy={Boolean(busy)}
                  onClick={() =>
                    run("The Librarian is writing…", () =>
                      client.retryDrafting(state.about, state.retryTitle),
                    )
                  }
                >
                  Try again
                </Button>
              </div>
            </Frame>
          );
        }
        if (state.about === "book" && (revealOpened || state.titles?.length))
          return (
            <BookReveal
              key={state.id}
              interviewId={state.id}
              member={user?.id}
              stage="waiting"
              titles={revealOpened ? revealTitles : (state.titles ?? [])}
              author={authorName}
              chosenTitle={state.retryTitle}
              design={state.design}
              error={error}
              onOpen={() => undefined}
              review={() => null}
            />
          );
        if (state.about === "titles")
          return <EndWait onShown={() => setFromEnd(true)} holdUntil={holdUntil} />;
        return (
          <Frame busy stillLine="Still working." say={<Waiting>The Librarian is writing your book…</Waiting>}>
            {/* While the book is written, the chosen book is open on screen, its contents still blank. */}
            <WritingBook
              title={chosenTitle ?? storedTitle(state.id)}
              author={authorName}
              opening={bookOpens}
            />
            <p className="iv-note iv-note-big rv-saved">{savedLine}</p>
          </Frame>
        );
      case "notEnough":
        return (
          <AtLimit
            // Reached from a question in this visit, the line types in; coming back to it, it is simply there.
            typeIn={arrived.current}
            small={smallMark}
            busy={Boolean(busy)}
            error={error}
            onKeep={() => run("The Librarian is thinking…", () => client.askAgain(state.id))}
          />
        );
      case "writing":
        return (
          <Frame canLeave={false} say="I’m writing the changes.">
            {fromLostReading && (
              <p className="iv-note" role="status">
                Your answer was saved.
              </p>
            )}
            <WaitBox />
          </Frame>
        );
      case "writeFailed":
        return (
          <Frame canLeave={false} busy={Boolean(busy)} say={say("I couldn’t write the changes.")}>
            <p className="iv-note iv-note-big">Your answers are saved.</p>
            <div className="iv-row">
              <Button
                aria-busy={Boolean(busy)}
                onClick={() => run("I’m writing the changes.", () => client.retryWriting(state.id))}
              >
                Try again
              </Button>
              <Link to="/my-book" className="button button-quiet">
                Back to my book
              </Link>
            </div>
          </Frame>
        );
      case "proposing":
        return (
          <ChangesScreen
            state={state}
            userId={userId}
            busy={busy}
            error={error}
            writeBlurb={(approved) => client.blurbFor(approved)}
            saveChoices={(approved) => client.saveChoices(approved)}
            apply={(approved, blurb, onDone) => {
              run("Updating your book…", () => client.applyChanges(approved, blurb), {
                onSuccess: () => {
                  setLeftAsIs(approved.length === 0);
                  onDone();
                },
              });
            }}
          />
        );
      case "nothing":
        if (state.droppedForNames) {
          return (
            <Frame canLeave={false} say="Nothing here changes your book.">
              <p className="iv-note iv-note-big">{droppedSentence(state.droppedWords)}</p>
              <div className="iv-row">
                <Link to="/my-book" className="button button-primary">
                  Back to my book
                </Link>
              </div>
            </Frame>
          );
        }
        return (
          <Frame canLeave={false} say="Nothing here changes your book.">
            <p className="iv-note iv-note-big">What you said is saved, and the next questions can use it.</p>
            <div className="iv-row">
              <Link to="/my-book" className="button button-primary">
                Back to my book
              </Link>
            </div>
          </Frame>
        );
      case "updated":
        return (
          <UpdatedScreen book={state.book} canUndo={state.canUndo} onUndo={() => client.undoChanges()} />
        );
    }
  })();

  return (
    <RetryContext.Provider value={retry}>
      <div className="iv-root" data-back={handover ? "" : undefined} data-carry={handover?.pair || undefined}>
        {screen}
        {handover && <Handover key={handover.at} pair={handover.pair} onDone={() => setHandover(null)} />}
      </div>
    </RetryContext.Provider>
  );
}

// The API's limits (books/models.py and the engine's).
export const MAX_BOOK_TITLE = 60;
export const MAX_CHAPTER_TITLE = 60;
// The API's limit on a chapter's text the member writes (api/trove/books/models.py, MAX_CHAPTER_TEXT).
export const MAX_CHAPTER_TEXT = 1200;
export const MAX_BLURB = 300;
/** A summary shows its count from here on (the book handoff, Josef 2026-12-09). */
export const COUNT_BLURB_FROM = 250;

export function bookFields(book: DraftBook) {
  return [
    { key: "title", label: "Title", value: book.title, max: MAX_BOOK_TITLE },
    ...(book.blurb !== null
      ? [{ key: "blurb", label: "Back cover", value: book.blurb, max: MAX_BLURB, multiline: true }]
      : []),
  ];
}

export function chapterFields(chapter: DraftChapter) {
  return [
    { key: "title", label: "Chapter title", value: chapter.title, max: MAX_CHAPTER_TITLE },
    { key: "text", label: "What it’s about", value: chapter.text, max: MAX_CHAPTER_TEXT, multiline: true },
  ];
}

export function droppedSentence(words: string[] | undefined): string {
  return words?.length
    ? `I left this out because it named someone or somewhere: ${words.join(", ")}. Change those and I’ll try again.`
    : "I left this out because it named someone or somewhere. Say it without the name and I’ll try again.";
}

/** An answer from My book that the interview had already moved past (Josef, 2026-12-07: rare, since an answer to the
 *  question seen is kept even when the book changed). */
const ANSWER_MOVED_ON = "The question changed since. Your words are still here.";

function messageOf(reason: unknown): string {
  return reason instanceof Error && reason.message
    ? reason.message
    : "Something went wrong. Please try again.";
}

// ---------- Start ----------

const START_SAY =
  "I’ll ask you one question at a time, to find what you’ve lived through that someone else needs to hear. Nobody sees it until you put it on the shelf.";

function StartScreen({
  userId,
  busy,
  error,
  started,
  initialAffiliations,
  initialFounder,
  initialDetails,
  onStart,
}: {
  userId: string;
  busy: string | null;
  error: string | null;
  /** The interview exists and only its first question failed, so Try again is the one way on. */
  started: boolean;
  initialAffiliations: Affiliation[];
  initialFounder: boolean;
  initialDetails: CwruDetails;
  onStart: (resume: File | null, context: MemberContext, details: CwruDetails) => void;
}) {
  // Stays set through the retry's wait, so Start doesn't flash back while Try again is working.
  const [exists, setExists] = useState(started);
  useEffect(() => {
    if (started) setExists(true);
  }, [started]);

  // Starting again would only be refused: the interview is there, waiting for its first question.
  if (exists || started) {
    return (
      <Frame busy={Boolean(busy)} say={busy ? <Waiting holding={START_SAY}>{busy}</Waiting> : START_SAY}>
        <ErrorMessage message={error} />
      </Frame>
    );
  }

  return (
    <Welcome
      userId={userId}
      error={error}
      busy={busy}
      initialAffiliations={initialAffiliations}
      initialFounder={initialFounder}
      initialDetails={initialDetails}
      onStart={onStart}
    />
  );
}

// ---------- The reveal ----------

/** The wait for the titles: held at least END_HOLD_MS after its glide, however quickly they come. */
function EndWait({ onShown, holdUntil }: { onShown: () => void; holdUntil: { current: number } }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the wait appears
  useEffect(() => {
    holdUntil.current = Date.now() + (reducedMotion() ? 0 : 600) + END_HOLD_MS;
    onShown();
  }, []);
  return <EndOfInterview />;
}

// The reader's open (BookReader.css --open-time).
const OPEN_MS = 850;

function stageOf(state: InterviewState | null): string | null {
  return state?.stage ?? null;
}

function storedTitle(interviewId: string): string | null {
  try {
    return sessionStorage.getItem(`trove_chosen:${interviewId}`);
  } catch {
    return null;
  }
}

// ---------- Your book ----------

const MIN_CHAPTERS = 3;

function ReviewScreen({
  bare = false,
  art,
  openFrom,
  book,
  opening,
  onEditBook,
  onEditChapter,
  busy,
  error,
  loadOtherTitles,
  onChangeTitle,
  onRemove,
  onShelve,
}: {
  /** Inside the reveal's own frame: the book alone. */
  bare?: boolean;
  /** The book's watercolour, for its title page and its cover as it opens. */
  art?: BookArt;
  /** Opening from the reveal's book: where the closed cover starts. */
  openFrom?: OpeningFrom | null;
  book: DraftBook;
  /** Arriving straight from the pick: the book comes forward closed and opens. */
  opening?: boolean;
  onEditBook: (edit: BookEdit) => Promise<void>;
  onEditChapter: (chapterId: string, edit: ChapterEdit) => Promise<void>;
  busy: string | null;
  error: string | null;
  loadOtherTitles: () => Promise<TitleOption[]>;
  onChangeTitle: (titleId: string) => Promise<boolean>;
  onRemove: (chapterId: string) => Promise<boolean>;
  onShelve: () => void;
}) {
  const [others, setOthers] = useState<TitleOption[] | null>(null);
  const [othersError, setOthersError] = useState<string | null>(null);
  const canRemove = book.chapters.length > MIN_CHAPTERS;
  // The back cover changes with a removal, and the member should be told. Until their next action.
  const [blurbAtRemoval, setBlurbAtRemoval] = useState<string | null | undefined>(undefined);

  async function remove(chapterId: string) {
    setBlurbAtRemoval(book.blurb);
    await onRemove(chapterId);
  }

  async function seeOthers() {
    setOthersError(null);
    try {
      setOthers((await loadOtherTitles()).filter((option) => option.title !== book.title));
    } catch (reason) {
      setOthersError(messageOf(reason));
    }
  }

  const body = (
    // Review is My book's own book, with its Edit toggle (Josef, 2026-12-10).
    <ReviewOwnBook
      book={book}
      opening={opening}
      art={art}
      openFrom={openFrom}
      canRemove={canRemove}
      onEditBook={onEditBook}
      onEditChapter={onEditChapter}
      onRemove={async (chapterId) => {
        await remove(chapterId);
        return true;
      }}
      notes={
        <>
          {blurbAtRemoval !== undefined && blurbAtRemoval !== book.blurb && (
            <p className="iv-note" role="status">
              Summary rewritten to match.
            </p>
          )}
          {others !== null && (
            <div className="iv-others">
              {others.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="iv-other"
                  onClick={async () => {
                    if (await onChangeTitle(option.id)) setOthers(null);
                  }}
                >
                  <b>{option.title}</b>
                  <span className="iv-why">{option.why}</span>
                </button>
              ))}
              <button
                type="button"
                className="button button-quiet iv-sm iv-show"
                onClick={() => setOthers(null)}
              >
                Keep this title
              </button>
            </div>
          )}
          {othersError && (
            <p className="message" role="status">
              {othersError}
            </p>
          )}
          <ErrorMessage message={error} />
        </>
      }
      onShelve={onShelve}
      busy={Boolean(busy)}
      // Not on the review straight after the reveal: the three titles were chosen from a moment ago (Josef, 2026-12-07).
      others={
        !bare &&
        others === null && (
          <button type="button" className="button button-quiet" onClick={seeOthers}>
            See the other titles
          </button>
        )
      }
    />
  );
  if (bare) return body;
  return (
    // No line above the book (StartRevealOne frame 5, Josef 2026-12-07): the open book is the screen.
    <Frame line={false} canLeave={false} busy={Boolean(busy)} say="Your book">
      {body}
    </Frame>
  );
}

function UpdatedScreen({
  book,
  canUndo,
  onUndo,
}: {
  book: DraftBook;
  canUndo: boolean;
  onUndo: () => Promise<void>;
}) {
  const [undone, setUndone] = useState(false);
  const say = undone ? "Your book is back as it was." : "Your book on the shelf is updated.";
  return (
    <Frame say={say} canLeave={false}>
      <div className="panel iv-done">
        <span className="book" aria-hidden="true">
          <span className="book-cover">
            <CoverTitle title={book.title} />
            <span className="book-author">{book.authorName}</span>
          </span>
        </span>
        <div className="iv-done-text">
          <div className="iv-row">
            <Link to="/my-book" className="button button-primary">
              See my book
            </Link>
            {canUndo && !undone && <UndoChanges onUndo={onUndo} onDone={() => setUndone(true)} />}
          </div>
        </div>
      </div>
    </Frame>
  );
}

const AT_LIMIT_LINE = "I need a few more moments, in your own words, before I can write your book.";

/** At the question limit with too little for a book (UI Design, 2026-12-07): the ask screen with no question waiting.
 *  The Librarian speaks in the question's place, and one red button stands where the box would be. The way out is the
 *  header's "Leave for now". */
function AtLimit({
  typeIn,
  small,
  busy,
  error,
  onKeep,
}: {
  typeIn: boolean;
  /** The head-row mark is drawn under 32px wide, where only the small moods read. */
  small: boolean;
  busy: boolean;
  error: string | null;
  onKeep: () => void;
}) {
  const [typing, setTyping] = useState(() => typeIn && !reducedMotion());
  // Curious once as the line types in, then listening; below 32px only listening plays.
  const expression: ExpressionName = typing && !small ? "curious" : "listen";
  return (
    <AskFrame
      eyebrow="The interview"
      mark={<LibrarianRig expression={expression} />}
      typing={typing}
      busy={busy}
      question={
        typing ? (
          <TypedQuestion text={AT_LIMIT_LINE} after={0} onDone={() => setTyping(false)} />
        ) : (
          AT_LIMIT_LINE
        )
      }
    >
      <ErrorMessage message={error} />
      <div className="iv-limit">
        <Button className="iv-limit-go" aria-busy={busy || undefined} onClick={onKeep}>
          Keep answering
        </Button>
      </div>
    </AskFrame>
  );
}

const AWAY_LINE = "I’ve stepped away for a little while. Everything you’ve said is kept.";
// What's wrong, in smaller text under the line: only an outage clears by itself; the rest the team has to fix.
const AWAY_ACCOUNT =
  "There’s a problem with the AI account Trove uses. It’s ours to fix, and trying again won’t help until we do.";
const AWAY_WHY: Record<AwayReason, string> = {
  outage: "The AI service I write with isn’t answering right now. This usually clears in a few minutes.",
  billing: AWAY_ACCOUNT,
  auth: AWAY_ACCOUNT,
  budget: AWAY_ACCOUNT,
};
/** The Librarian away mid-interview (ErrorPages, "The Librarian away, in place"): the line in the question's place
 *  under "The interview", with no small spectacles beside it, one red Browse the shelf, and the dozing Librarian
 *  where the answer box was, on a dusk-blue floor. Words typed in the box stay saved for the next visit. Once they're
 *  back, Wake plays and the screen eases back to the interview's own (useWaking). */
function AwayInPlace({
  why,
  firstLookMs,
  prepareBack,
}: {
  why?: string;
  firstLookMs: number | null;
  prepareBack: PrepareBack;
}) {
  const [typing, setTyping] = useState(() => !reducedMotion());
  const [back, setBack] = useState(false);
  useWhenBack(!back, () => setBack(true), firstLookMs);
  const leaving = useWaking(back, prepareBack);
  return (
    <AskFrame
      eyebrow="The interview"
      typing={typing}
      floor={leaving ? undefined : "var(--dusk)"}
      aside={
        <div className="iv-away" aria-hidden="true" data-leaving={leaving || undefined}>
          <LibrarianRig className="iv-away-lib" expression={back ? "wake" : "rest"} then="listen" />
        </div>
      }
      question={
        typing ? <TypedQuestion text={AWAY_LINE} after={0} onDone={() => setTyping(false)} /> : AWAY_LINE
      }
    >
      {why && <p className="iv-note">{why}</p>}
      <div className="iv-limit">
        <Link to="/" className="button button-primary iv-limit-go">
          Browse the shelf
        </Link>
      </div>
    </AskFrame>
  );
}

// How long the handover from away takes: the act comes in as the dozing pair goes.
const HANDOVER_MS = 300;
/** The woken pair's move into the head row: the same glide as the interview's end (EndOfInterview). */
const CARRY_MS = 600;

/** Back from away: the interview's own screen is in, and over it the woken pair, where the dozing one stood, travels
 *  into the head row's place and size while the box fades in under it (ErrorPages, "Wake then carry on"; QC
 *  2026-12-07). The head-row pair waits hidden until it lands, so there is one pair on screen, never none or two.
 *  With reduced motion, or no head-row pair to go to, the woken pair simply cross-fades. Without `pair` (from the
 *  full page) only the header and floor are held still. */
function Handover({ pair, onDone }: { pair: boolean; onDone: () => void }) {
  const [gone, setGone] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const lib = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useLayoutEffect(() => {
    const element = lib.current;
    const target = document.querySelector(".iv-qmark")?.getBoundingClientRect();
    // On a phone the woken pair isn't drawn (the band fades with the words): nothing to carry.
    const from = element?.getBoundingClientRect();
    if (!pair || !element || !from?.width || !target?.width || reducedMotion()) {
      // A frame at full strength first, so the fade has somewhere to start.
      const frame = requestAnimationFrame(() => setGone(true));
      const timer = setTimeout(() => done.current(), pair ? HANDOVER_MS : 0);
      return () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
      };
    }
    setCarrying(true);
    element.style.transformOrigin = "0 0";
    element.style.transition = `transform ${CARRY_MS}ms cubic-bezier(0.2, 0.7, 0.2, 1)`;
    // Measured, then moved on the next frame, so the transition runs from where it stands.
    const frame = requestAnimationFrame(() => {
      element.style.transform = `translate(${target.left - from.left}px, ${target.top - from.top}px) scale(${
        target.width / from.width
      })`;
    });
    const timer = setTimeout(() => done.current(), CARRY_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [pair]);
  if (!pair) return null;
  return (
    <div
      className="iv-away iv-away-ghost"
      aria-hidden="true"
      data-leaving={gone || undefined}
      data-carrying={carrying || undefined}
    >
      <div ref={lib}>
        <LibrarianRig className="iv-away-lib" expression="listen" />
      </div>
    </div>
  );
}
