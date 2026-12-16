import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../api/client";
import { useWhenBack } from "../../../api/status";
import { postEvents, StreamError } from "../../../api/stream";
import type {
  LibrarianEvent,
  LibrarianRequest,
  Pick,
  Question,
  Thread,
  WordsQuote,
  WordsResponse,
} from "./contract";
import { STOP_WORDS } from "./stopWords";

// The search's state (docs/design/system.md, "Build handoff: Librarian search"; timings from smart-search.md, "The
// API"): every key re-deals the hand from the instant word match, with threads to narrow it; a pause in typing asks
// the Librarian, who picks books or says plainly that nothing fits, and for a vague need also asks one question after
// the books to refine them (Josef, 2026-12-10). Typing again stops it. An answer to that question, or a chosen
// thread, becomes a token in the field.

// When the Librarian is asked (Josef, 2026-12-10): Enter asks at once; a pause asks after ASK_AFTER_MS, or after
// FILLER_ASK_MS when the last word is a filler word ("help me with"), since the member is likely mid-phrase; an edit
// that changes only spaces, punctuation or capitals asks nothing new. Only a call that finishes counts toward the
// hour's allowance, so one dropped at the next key costs nothing.
/** How long typing must pause before the Librarian is asked. */
export const ASK_AFTER_MS = 1000;
/** The same, when the last word typed is a filler word (STOP_WORDS). */
export const FILLER_ASK_MS = 2000;
/** How long after asking the field shows the Librarian looking, if nothing has come yet. */
export const LOOKING_AFTER_MS = 900;
/** The word match runs on every key, but waits this long so a burst of keys sends one request. */
const WORDS_AFTER_MS = 40;
/** How long a word match may hold up the one for newer words. */
const MATCH_LANE_MS = 2000;
/** The Librarian is asked only about a need at least this long. */
const MIN_NEED = 3;
/** The longest need the API takes (`LibrarianRequest.need`, and `/discovery/words`'s `q`): the field stops there, and
 * a longer one pasted in is cut to it rather than refused. */
export const MAX_NEED = 300;
/** The most threads the API takes (`LibrarianRequest.threads`, and `/discovery/words`'s `thread`). */
export const MAX_THREADS = 4;
/** Past the hour's Librarian calls with no Retry-After: rest this long before asking again. */
const REST_MS = 60_000;

export type Phase =
  /** Nothing typed, or the member is typing: the hand follows the word match. */
  | "typing"
  /** The Librarian has been asked; `looking` turns on the spectacles and dots if it takes a while. */
  | "reading"
  | "answer"
  | "nothing"
  /** The Librarian couldn't be asked (away, or the call broke or ran out of time): the word match stands as the
   * results, never "nothing fits". It asks again once /status says the Librarian is back, or on the next query. */
  | "away";

/** An answer as the question panel gives it: what is sent, how it reads in the field, and the books it favours. */
export type Answer = {
  reply: string | string[];
  /** The answer in full, for the field on a wide screen. */
  label: string;
  /** Its words up to the first comma, for the field on a phone. */
  short: string;
  bookIds: string[];
};

/** Kept in the field: an answer to the question, or a thread the member chose. */
export type Token =
  | ({ kind: "answer"; question: string; needShort: string } & Answer)
  | { kind: "thread"; id: string; label: string };

export type SearchState = {
  phase: Phase;
  looking: boolean;
  /** Book ids from the word match, best first. */
  matched: string[];
  /** Threads that would narrow the books on screen. */
  threads: Thread[];
  /** How each matched book came up: its words, a hidden fact, or a related idea (`WordsQuote`). */
  quotes: Record<string, WordsQuote>;
  /** What's typed may still be on its way to asking something (its last word unfinished, or a common word like
   * "to"), so a match of nothing is no answer yet: the wheel keeps its books (QC 2026-12-07). */
  open: boolean;
  /** A word match for what's typed now is on its way: until it lands the wheel keeps the books it has, so Enter
   * never opens the question over an empty wheel (UI Design 2026-12-08, drift 4). */
  pending: boolean;
  /** Books a chosen answer brings forward first. */
  favoured: string[];
  /** The refine question, beside the books of an answer: never instead of them. Closing it keeps the books. */
  question: Question | null;
  picks: Pick[];
  heading: string;
  /** When nothing fits: nearby searches, each of which finds a book. */
  tries: string[];
  /** Past the hour's Librarian calls: the Librarian rests until it clears, and the hand still follows the words. */
  resting: boolean;
  /** A visitor's searches for the day are spent (Josef, 2026-12-14): the next search is the way to join. */
  spent: boolean;
};

const START: SearchState = {
  phase: "typing",
  looking: false,
  matched: [],
  threads: [],
  quotes: {},
  open: false,
  pending: false,
  favoured: [],
  question: null,
  picks: [],
  heading: "",
  tries: [],
  resting: false,
  spent: false,
};

/** A fresh ask: the Librarian's last answer goes. */
const CLEARED: Partial<SearchState> = {
  question: null,
  picks: [],
  heading: "",
  tries: [],
  looking: false,
};

/** Whether a visitor's searches for the day are spent, and for how many seconds more. */
export type Allowance = { spent: boolean; retry_after?: number | null };
export async function fetchAllowance(): Promise<Allowance | null> {
  const { data } = await api.GET("/discovery/visitor-searches");
  return data ?? null;
}

export async function fetchWords(
  need: string,
  threads: string[],
  signal?: AbortSignal,
): Promise<WordsResponse> {
  const { data } = await api.GET("/discovery/words", {
    params: { query: { q: need.slice(0, MAX_NEED), thread: threads } },
    signal,
  });
  // Thrown, not an empty match: an empty one would be cached as "no results" for the rest of the session.
  if (!data) throw new Error("The word match failed.");
  return data;
}

/** The word match's cache key: what's typed, folded, and the chosen threads. */
const wordsKey = (need: string, kept: Token[]) =>
  `${need.trimStart().replace(/\s+/g, " ").toLowerCase()}|${threadIds(kept).join(",")}`;
const threadIds = (tokens: Token[]) => tokens.flatMap((token) => (token.kind === "thread" ? [token.id] : []));
/** A need's words as the word match reads them: lower case, accents, apostrophes and punctuation gone. */
const needWords = (need: string) =>
  need
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .match(/[a-z0-9]+/g) ?? [];
/** What the Librarian is asked about: an edit that changes only spaces, punctuation or capitals asks the same. */
const askKey = (need: string, kept: Token[]) =>
  `${needWords(need).join(" ")}|${kept.map((token) => (token.kind === "thread" ? token.id : `${token.question}=${token.label}`)).join("|")}`;
// Common words that can finish a need ("startup advice", "I need help"): too common to search on, but no sign the
// member is mid-phrase, so they get the normal wait.
const ENDS_A_NEED = new Set([
  "advice",
  "tips",
  "help",
  "people",
  "person",
  "grad",
  "grads",
  "member",
  "members",
  "someone",
  "something",
  "anyone",
  "way",
  "lot",
  "one",
]);
const endsOnFiller = (need: string) => {
  const last = needWords(need).at(-1) ?? "";
  return STOP_WORDS.has(last) && !ENDS_A_NEED.has(last);
};
const lastAnswer = (tokens: Token[]) =>
  tokens.filter((token): token is Extract<Token, { kind: "answer" }> => token.kind === "answer").at(-1);

export function useLibrarianSearch({
  ask = postEvents,
  words = fetchWords,
  askAfter = ASK_AFTER_MS,
  visitor = false,
  allowance = fetchAllowance,
}: {
  ask?: typeof postEvents;
  words?: typeof fetchWords;
  /** How long typing must pause before the Librarian is asked (round 2 on a wide screen: 1s). */
  askAfter?: number;
  /** Signed out: a 429 means the day's searches are spent (`spent`), not a Librarian resting. */
  visitor?: boolean;
  allowance?: typeof fetchAllowance;
} = {}) {
  const [text, setTextState] = useState("");
  const [tokens, setTokens] = useState<Token[]>([]);
  const [state, setState] = useState<SearchState>(START);
  const asking = useRef<AbortController | null>(null);
  /** The word match on its way, and the newest words waiting for it to land. One at a time, and never cancelled for a
   * key: cancelling left the wheel still until typing stopped, since over the network an answer takes longer than the
   * time between two keys, and letting every key's run at once only made a small server answer them all late (Josef,
   * 2026-12-15). Each one that lands turns the wheel, and the next asks about what is typed by then. */
  const matching = useRef<AbortController | null>(null);
  const waiting = useRef<(() => void) | null>(null);
  const matchNumber = useRef(0);
  const matchShown = useRef(0);
  const matchChips = useRef("");
  const askTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lookTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wordsTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const restTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When the Librarian may be asked again, after a 429. */
  const restUntil = useRef(0);
  /** The word match for words already typed, so a delete turns the wheel back at once (round 2, 3). */
  const cache = useRef(new Map<string, WordsResponse>());
  /** What the running call (or the answer on screen) was asked about, as `askKey`. */
  const askedFor = useRef<string | null>(null);

  const stop = useCallback(() => {
    clearTimeout(askTimer.current);
    clearTimeout(lookTimer.current);
    asking.current?.abort();
    asking.current = null;
  }, []);

  const dropMatches = useCallback(() => {
    matching.current?.abort();
    matching.current = null;
    waiting.current = null;
    // One already past its wait (MATCH_LANE_MS) can still land: it is older than this, so it shows nothing.
    matchShown.current = ++matchNumber.current;
  }, []);

  useEffect(
    () => () => {
      stop();
      clearTimeout(wordsTimer.current);
      clearTimeout(restTimer.current);
      dropMatches();
    },
    [stop, dropMatches],
  );

  // A visitor hears they have no searches left as search opens, or at the next key after their last answer, never by a
  // search that starts and then turns into Join (Josef, 2026-12-15). Asked as the page loads and after each answer,
  // so it's known before it's needed.
  const empty = useRef(true);
  empty.current = !text.trim() && !tokens.length;
  const check = useCallback(() => {
    if (!visitor) return;
    allowance()
      .then((now) => {
        if (!now?.spent) return;
        restUntil.current = Date.now() + (now.retry_after ? now.retry_after * 1000 : REST_MS);
        if (empty.current) setState((was) => ({ ...was, spent: true }));
      })
      // Not known: the search itself still answers 429.
      .catch(() => {});
  }, [allowance, visitor]);
  useEffect(check, [check]);

  const runAsk = useCallback(
    (need: string, kept: Token[]) => {
      stop();
      askedFor.current = null;
      // The answer to the Librarian's own question is free, so it is asked even after the last search.
      const limited = Date.now() < restUntil.current && !(visitor && lastAnswer(kept));
      if (limited && visitor) {
        setState((now) => ({ ...now, ...CLEARED, phase: "typing", spent: true }));
        return;
      }
      if (need.trim().length < MIN_NEED || limited) {
        setState((now) => ({ ...now, ...CLEARED, phase: "typing" }));
        return;
      }
      const controller = new AbortController();
      asking.current = controller;
      askedFor.current = askKey(need, kept);
      const answered = lastAnswer(kept);
      const body: LibrarianRequest = { need: need.trim().slice(0, MAX_NEED), threads: threadIds(kept) };
      if (answered) Object.assign(body, { question: answered.question, reply: answered.reply });
      setState((now) => ({ ...now, ...CLEARED, phase: "reading" }));
      lookTimer.current = setTimeout(() => setState((now) => ({ ...now, looking: true })), LOOKING_AFTER_MS);
      const onEvent = (raw: { event: string; data: unknown }) => {
        if (controller.signal.aborted) return;
        const message = raw as LibrarianEvent;
        switch (message.event) {
          case "words":
            setState((now) => ({ ...now, matched: message.data.book_ids, pending: false }));
            break;
          case "refine":
            // After the picks and their heading: the books are already up, and stay whatever the member does with it.
            setState((now) => ({ ...now, question: message.data }));
            break;
          case "pick":
            clearTimeout(lookTimer.current);
            // Each pick arrives already checked, so it leans out at once; later ones join it.
            setState((now) =>
              now.picks.some((pick) => pick.book_id === message.data.book_id) || now.picks.length >= 3
                ? now
                : { ...now, phase: "answer", looking: false, picks: [...now.picks, message.data] },
            );
            break;
          case "heading":
            setState((now) => ({ ...now, heading: message.data.heading }));
            break;
          case "try":
            setState((now) => ({ ...now, tries: message.data.words }));
            break;
          case "done":
            clearTimeout(lookTimer.current);
            // A call that failed is worth asking again, even about the same words.
            if (message.data.failed) askedFor.current = null;
            else check();
            // The decision as it turned out. Picks already shown stay, since each was checked on arrival.
            setState((now) => {
              const settled = { ...now, looking: false };
              if (now.picks.length) return { ...settled, phase: "answer" };
              return { ...settled, phase: message.data.failed ? "away" : "nothing" };
            });
            break;
        }
      };
      ask("/discovery/librarian", body, onEvent, controller.signal)
        .catch((failure: unknown) => {
          if (controller.signal.aborted) return;
          clearTimeout(lookTimer.current);
          askedFor.current = null;
          // Past the hour's Librarian calls the hand still follows the words, and the field says the Librarian is
          // resting until the limit clears. A visitor past the day's searches is offered joining instead, and isn't
          // asked about again until it clears. Anything else (a 503, a dropped connection) is the Librarian away: the
          // word match stands, never "nothing fits".
          if (failure instanceof StreamError && failure.status === 429) {
            const wait = failure.retryAfter ? failure.retryAfter * 1000 : REST_MS;
            restUntil.current = Date.now() + wait;
            if (visitor) {
              setState((now) => ({ ...now, looking: false, phase: "typing", spent: true }));
              return;
            }
            clearTimeout(restTimer.current);
            restTimer.current = setTimeout(() => {
              restUntil.current = 0;
              setState((now) => ({ ...now, resting: false }));
            }, wait);
            setState((now) => ({ ...now, looking: false, phase: "typing", resting: true }));
          } else setState((now) => ({ ...now, looking: false, phase: "away" }));
        })
        .finally(() => {
          if (asking.current === controller) asking.current = null;
          // A stream that ended without `done` broke on the way: the Librarian is away, not saying nothing fits.
          if (!controller.signal.aborted)
            setState((now) => (now.phase === "reading" ? { ...now, looking: false, phase: "away" } : now));
        });
    },
    [ask, stop, visitor, check],
  );

  const match = useCallback(
    (need: string, kept: Token[]) => {
      clearTimeout(wordsTimer.current);
      const threads = threadIds(kept);
      const chips = threads.join(",");
      // Matches for other threads, or for words since cleared, are about something else: they go.
      if (chips !== matchChips.current) dropMatches();
      matchChips.current = chips;
      if (!need.trim() && !threads.length) {
        dropMatches();
        setState((now) => ({ ...now, matched: [], threads: [], quotes: {}, open: false, pending: false }));
        return;
      }
      const number = ++matchNumber.current;
      // A last word with no space after it is still being typed, and the API matches it as the start of a word; a
      // last word too common to search on ("learning ", "how to ") asks for nothing yet. Either way the API says the
      // query is open, and if it finds nothing the wheel keeps the last books it had rather than emptying at a key.
      // Only a finished query that matches nothing empties it (QC 2026-12-07).
      const show = (found: WordsResponse) => {
        if (number < matchShown.current) return;
        matchShown.current = number;
        // An earlier key's match turns the wheel while the last one is still on its way.
        const pending = number < matchNumber.current;
        setState((now) => {
          const open = found.open ?? !/\s$/.test(need);
          return open && !found.book_ids.length && now.matched.length
            ? { ...now, open, pending }
            : {
                ...now,
                matched: found.book_ids,
                threads: found.threads,
                quotes: found.quotes ?? {},
                open,
                pending,
              };
        });
      };
      const key = wordsKey(need, kept);
      const known = cache.current.get(key);
      if (known) {
        waiting.current = null;
        show(known);
        return;
      }
      setState((now) => (now.pending ? now : { ...now, pending: true }));
      const run = () => {
        const controller = new AbortController();
        matching.current = controller;
        const next = () => {
          if (matching.current !== controller) return;
          matching.current = null;
          const newest = waiting.current;
          waiting.current = null;
          newest?.();
        };
        // One stuck on the way doesn't hold the newer words back.
        setTimeout(next, MATCH_LANE_MS);
        words(need, threads, controller.signal)
          .then((found) => {
            cache.current.set(key, found);
            if (!controller.signal.aborted) show(found);
          })
          // A failed match holds nothing up: the wheel keeps what it has.
          .catch(() => {
            if (!controller.signal.aborted && number === matchNumber.current)
              setState((now) => ({ ...now, pending: false }));
          })
          .finally(next);
      };
      wordsTimer.current = setTimeout(() => {
        if (matching.current) waiting.current = run;
        else run();
      }, WORDS_AFTER_MS);
    },
    [words, dropMatches],
  );

  /** Re-deal at once, and ask the Librarian once typing pauses. */
  const changed = useCallback(
    (value: string, kept: Token[]) => {
      match(value, kept);
      // Only spaces, punctuation or capitals changed: the call running (or the answer up) is for this need already.
      if (askedFor.current !== null && askedFor.current === askKey(value, kept)) {
        clearTimeout(askTimer.current);
        return;
      }
      stop();
      askedFor.current = null;
      const out = visitor && Date.now() < restUntil.current;
      setState((now) => ({ ...now, ...CLEARED, phase: "typing", spent: now.spent || out }));
      if (out) return;
      const wait = endsOnFiller(value) ? Math.max(askAfter, FILLER_ASK_MS) : askAfter;
      if (value.trim().length >= MIN_NEED) askTimer.current = setTimeout(() => runAsk(value, kept), wait);
    },
    [match, runAsk, stop, askAfter, visitor],
  );

  /** A key. */
  const setText = useCallback(
    (value: string) => {
      setTextState(value);
      changed(value, tokens);
    },
    [changed, tokens],
  );

  /** Enter: ask now rather than waiting for the pause. */
  const submit = useCallback(() => runAsk(text, tokens), [runAsk, text, tokens]);

  /** A thread under the field: it joins the field as a token and narrows the books. */
  const addThread = useCallback(
    (thread: Thread) => {
      const chosen = threadIds(tokens);
      if (chosen.includes(thread.id) || chosen.length >= MAX_THREADS) return;
      const next: Token[] = [...tokens, { kind: "thread", id: thread.id, label: thread.label }];
      setTokens(next);
      changed(text, next);
    },
    [changed, text, tokens],
  );

  /** The member's answer to the refine question: it folds into a token, and the Librarian answers again with it,
   *  never asking a second time. */
  const answer = useCallback(
    (given: Answer) => {
      const question = state.question;
      const next: Token[] = [
        ...tokens,
        {
          kind: "answer",
          question: question?.question ?? "",
          needShort: question?.need_token ?? "",
          ...given,
        },
      ];
      setTokens(next);
      setState((now) => ({ ...now, question: null, favoured: given.bookIds }));
      match(text, next);
      runAsk(text, next);
    },
    [match, runAsk, state.question, text, tokens],
  );

  /** The refine panel's × or Esc: it closes, and the books and their reasons stay. */
  const dismissQuestion = useCallback(() => {
    setState((now) => ({ ...now, question: null }));
  }, []);

  /** A token's ×: it comes out again, and the Librarian looks again without it. */
  const removeToken = useCallback(
    (index: number) => {
      const next = tokens.filter((_, at) => at !== index);
      setTokens(next);
      setState((now) => ({ ...now, favoured: lastAnswer(next)?.bookIds ?? [] }));
      match(text, next);
      runAsk(text, next);
    },
    [match, runAsk, text, tokens],
  );

  // The Librarian away: ask again, once, as soon as /status says they're back. A new key asks anyway.
  const latest = useRef({ text, tokens });
  latest.current = { text, tokens };
  useWhenBack(state.phase === "away", () => runAsk(latest.current.text, latest.current.tokens));

  /** Start again from an empty field. */
  const reset = useCallback(() => {
    stop();
    clearTimeout(wordsTimer.current);
    dropMatches();
    setTextState("");
    setTokens([]);
    // The limit outlasts a fresh start.
    const limited = Date.now() < restUntil.current;
    setState({ ...START, resting: limited && !visitor, spent: limited && visitor });
  }, [stop, dropMatches, visitor]);

  return { text, setText, submit, tokens, addThread, answer, dismissQuestion, removeToken, reset, ...state };
}
