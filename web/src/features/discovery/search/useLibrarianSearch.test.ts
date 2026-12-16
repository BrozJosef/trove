import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../../api/client";
import type { StreamEvent } from "../../../api/stream";
import { StreamError } from "../../../api/stream";
import {
  ASK_AFTER_MS,
  FILLER_ASK_MS,
  fetchWords,
  LOOKING_AFTER_MS,
  MAX_NEED,
  MAX_THREADS,
  useLibrarianSearch,
} from "./useLibrarianSearch";

// /status, as the test says: `back.call()` is the Librarian coming back while the search waits for them.
const back = vi.hoisted(() => ({ waiting: false, call: () => undefined as void }));
vi.mock("../../../api/status", () => ({
  useWhenBack: (waiting: boolean, onBack: () => void) => {
    back.waiting = waiting;
    back.call = () => {
      if (back.waiting) onBack();
    };
  },
}));

type Ask = (
  path: string,
  body: unknown,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
) => Promise<void>;

/** A Librarian that answers each request with `script`, unless it is aborted first. */
function librarian(script: StreamEvent[]) {
  const calls: { body: unknown; signal?: AbortSignal }[] = [];
  const ask = vi.fn<Ask>(async (_path, body, onEvent, signal) => {
    calls.push({ body, signal });
    for (const event of script) {
      await Promise.resolve();
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      onEvent(event);
    }
  });
  return { ask, calls };
}

const pick = (book_id: string) => ({
  event: "pick",
  data: {
    book_id,
    chapter_id: "c1",
    chapter_title: "Night shifts",
    sentence: "It was 2 a.m.",
    why: "She did it.",
  },
});

const none = async () => ({ book_ids: [], threads: [] });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function settle() {
  await act(async () => {
    await vi.runOnlyPendingTimersAsync();
  });
}

describe("useLibrarianSearch", () => {
  it("re-ranks on every key and asks only once typing pauses", async () => {
    const words = vi.fn(async (need: string) => ({
      book_ids: [need],
      threads: [{ id: "moment:night-shifts", label: "Night shifts" }],
    }));
    const { ask } = librarian([
      { event: "decision", data: { decision: "pick" } },
      pick("b1"),
      { event: "done", data: { decision: "answer" } },
    ]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));

    act(() => result.current.setText("nig"));
    act(() => result.current.setText("night"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(words).toHaveBeenLastCalledWith("night", [], expect.anything());
    expect(result.current.matched).toEqual(["night"]);
    expect(result.current.threads).toEqual([{ id: "moment:night-shifts", label: "Night shifts" }]);
    expect(ask).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(ASK_AFTER_MS);
    });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]?.[1]).toEqual({ need: "night", threads: [] });
    await settle();
    expect(result.current.phase).toBe("answer");
    expect(result.current.picks.map((p) => p.book_id)).toEqual(["b1"]);
  });

  it("stops the Librarian when typing starts again", async () => {
    const { ask, calls } = librarian([pick("b1")]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("night shifts"));
    act(() => result.current.submit());
    expect(result.current.phase).toBe("reading");
    act(() => result.current.setText("night shift"));
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(result.current.phase).toBe("typing");
    expect(result.current.picks).toEqual([]);
  });

  it("turns the wheel while the typing goes on, though each answer takes longer than a key (Josef, 2026-12-15)", async () => {
    const words = vi.fn(
      (need: string, _threads: string[], signal?: AbortSignal) =>
        new Promise<{ book_ids: string[]; threads: [] }>((resolve, reject) => {
          signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
          setTimeout(() => resolve({ book_ids: [`for ${need}`], threads: [] }), 300);
        }),
    );
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
    const seen = new Set<string>();
    for (let end = 1; end <= 8; end++) {
      act(() => result.current.setText("building".slice(0, end)));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(130);
      });
      if (result.current.matched[0]) seen.add(result.current.matched[0]);
    }
    expect(seen.size).toBeGreaterThan(2);
    // One at a time, so a small server isn't asked about every key.
    expect(words.mock.calls.length).toBeLessThan(6);
    expect(result.current.pending).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(result.current.matched).toEqual(["for building"]);
    expect(result.current.pending).toBe(false);
    // Cleared with a match still on its way: it doesn't come back over the shelf.
    act(() => result.current.setText("buildings"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    act(() => result.current.setText(""));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(result.current.matched).toEqual([]);
  });

  it("ignores a word match that arrives after a newer one", async () => {
    // The first request is slow and its server doesn't notice the abort; its answer comes back last.
    const pending: ((found: { book_ids: string[]; threads: [] }) => void)[] = [];
    const words = vi.fn(
      (need: string) =>
        new Promise<{ book_ids: string[]; threads: [] }>((resolve) => {
          if (need === "ni") pending.push(resolve);
          else resolve({ book_ids: [`for ${need}`], threads: [] });
        }),
    );
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
    act(() => result.current.setText("ni"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    act(() => result.current.setText("night "));
    // Stuck, the first holds the newer words back two seconds at most.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(result.current.matched).toEqual(["for night "]);
    await act(async () => {
      pending[0]?.({ book_ids: ["for ni"], threads: [] });
    });
    expect(result.current.matched).toEqual(["for night "]);
  });

  it("cuts a need longer than the API takes, rather than sending one it refuses", async () => {
    const words = vi.fn(none);
    const { ask } = librarian([{ event: "done", data: { decision: "nothing" } }]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
    const long = "lassi ".repeat(80);
    act(() => result.current.setText(long));
    act(() => result.current.submit());
    const sent = ask.mock.calls[0]?.[1] as { need: string };
    expect(sent.need.length).toBeLessThanOrEqual(MAX_NEED);
    expect(sent.need).toBe(long.trim().slice(0, MAX_NEED));
  });

  it("keeps at most three picks and no duplicates", async () => {
    const { ask } = librarian([
      pick("a"),
      pick("a"),
      pick("b"),
      pick("c"),
      pick("d"),
      { event: "done", data: { decision: "answer" } },
    ]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("anything at all"));
    act(() => result.current.submit());
    await settle();
    expect(result.current.picks.map((p) => p.book_id)).toEqual(["a", "b", "c"]);
  });

  it("turns an answer into a token and asks again with it; removing the token asks without it", async () => {
    const question = {
      question: "Which part?",
      kind: "choose",
      need_token: "changing careers",
      options: [{ label: "The very start", token: "The start", book_ids: ["b2"] }],
    };
    const { ask } = librarian([
      pick("b1"),
      { event: "refine", data: question },
      { event: "done", data: { decision: "answer" } },
    ]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("changing careers"));
    act(() => result.current.submit());
    await settle();
    // Books first (Josef, 2026-12-10): the question sits beside the answer, never instead of it.
    expect(result.current.phase).toBe("answer");
    expect(result.current.picks.map((p) => p.book_id)).toEqual(["b1"]);
    expect(result.current.question?.question).toBe("Which part?");

    const given = { reply: "The very start", label: "The very start", short: "The start", bookIds: ["b2"] };
    act(() => result.current.answer(given));
    expect(result.current.tokens).toEqual([
      { kind: "answer", question: "Which part?", needShort: "changing careers", ...given },
    ]);
    expect(result.current.favoured).toEqual(["b2"]);
    expect(ask.mock.calls[1]?.[1]).toEqual({
      need: "changing careers",
      threads: [],
      question: "Which part?",
      reply: "The very start",
    });

    act(() => result.current.removeToken(0));
    expect(result.current.tokens).toEqual([]);
    expect(result.current.favoured).toEqual([]);
    expect(ask.mock.calls[2]?.[1]).toEqual({ need: "changing careers", threads: [] });
  });

  it("closing the refine question keeps the books and their reasons", async () => {
    const question = {
      question: "Which part?",
      kind: "choose",
      need_token: "changing careers",
      options: [{ label: "The very start", token: "The start", book_ids: ["b2"] }],
    };
    const { ask } = librarian([
      pick("b1"),
      { event: "refine", data: question },
      { event: "done", data: { decision: "answer" } },
    ]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("changing careers"));
    act(() => result.current.submit());
    await settle();
    act(() => result.current.dismissQuestion());
    expect(result.current.question).toBeNull();
    expect(result.current.phase).toBe("answer");
    expect(result.current.picks.map((p) => p.book_id)).toEqual(["b1"]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("narrows by a chosen thread, in the word match and for the Librarian", async () => {
    const words = vi.fn(none);
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
    act(() => result.current.setText("how do I leave "));
    act(() => result.current.addThread({ id: "shelf:medicine", label: "Medicine" }));
    act(() => result.current.addThread({ id: "shelf:medicine", label: "Medicine" }));
    expect(result.current.tokens).toEqual([{ kind: "thread", id: "shelf:medicine", label: "Medicine" }]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ASK_AFTER_MS);
    });
    expect(words).toHaveBeenLastCalledWith("how do I leave ", ["shelf:medicine"], expect.anything());
    expect(ask.mock.calls.at(-1)?.[1]).toEqual({ need: "how do I leave", threads: ["shelf:medicine"] });
  });

  it("shows the Librarian looking only if nothing has come by 1.2s after the last key", async () => {
    let finish: () => void = () => undefined;
    const ask = vi.fn<Ask>(
      (_path, _body, _onEvent, signal) =>
        new Promise<void>((resolve, reject) => {
          finish = resolve;
          signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("night shifts"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ASK_AFTER_MS);
    });
    expect(result.current.phase).toBe("reading");
    expect(result.current.looking).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOOKING_AFTER_MS);
    });
    expect(result.current.looking).toBe(true);
    act(() => result.current.setText("night shift"));
    expect(result.current.looking).toBe(false);
    finish();
  });

  it("keeps looking through the slow look for a book next door, then settles once, with no flip", async () => {
    // The first call says nothing, and a second looks for a near book: about 5s more before a pick or done.
    const slow = (tail: StreamEvent[]) =>
      vi.fn<Ask>(async (_path, _body, onEvent) => {
        onEvent({ event: "words", data: { book_ids: [] } });
        onEvent({ event: "decision", data: { decision: "nothing" } });
        await new Promise((resolve) => setTimeout(resolve, 5000));
        for (const event of tail) onEvent(event);
      });
    for (const [tail, settled] of [
      [
        [
          { ...pick("b9"), data: { ...pick("b9").data, match: "near" } },
          { event: "heading", data: { heading: "Nothing exact; these are near." } },
          { event: "done", data: { decision: "answer" } },
        ],
        "answer",
      ],
      [
        [
          { event: "heading", data: { heading: "Nothing on that yet." } },
          { event: "try", data: { words: ["nights"] } },
          { event: "done", data: { decision: "nothing" } },
        ],
        "nothing",
      ],
    ] as [StreamEvent[], string][]) {
      const { result, unmount } = renderHook(() => useLibrarianSearch({ ask: slow(tail), words: none }));
      act(() => result.current.setText("underwater welding"));
      const seen: string[] = [];
      for (let ms = 0; ms < 7000; ms += 250) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(250);
        });
        if (seen.at(-1) !== result.current.phase) seen.push(result.current.phase);
        if (ms === 4000) expect(result.current.looking).toBe(true);
      }
      expect(seen).toEqual(["typing", "reading", settled]);
      expect(result.current.looking).toBe(false);
      unmount();
    }
  });

  it("is away, never nothing fits, when the Librarian can't be asked, and asks again once they're back", async () => {
    const failing = vi.fn<Ask>(async () => {
      throw new Error("down");
    });
    const { result } = renderHook(() => useLibrarianSearch({ ask: failing, words: none }));
    act(() => result.current.setText("quantum knitting"));
    act(() => result.current.submit());
    await settle();
    expect(result.current.phase).toBe("away");

    // The stream's own word: the call broke or ran out of time, and the words event's books are the results.
    let replies = 0;
    const flaky = vi.fn<Ask>(async (_path, _body, onEvent) => {
      replies += 1;
      onEvent({ event: "words", data: { book_ids: ["b1", "b2"] } });
      if (replies === 1) onEvent({ event: "done", data: { decision: "nothing", failed: true } });
      else {
        onEvent(pick("b2"));
        onEvent({ event: "done", data: { decision: "answer" } });
      }
    });
    const away = renderHook(() => useLibrarianSearch({ ask: flaky, words: none }));
    act(() => away.result.current.setText("lassi"));
    act(() => away.result.current.submit());
    await settle();
    expect(away.result.current.phase).toBe("away");
    expect(away.result.current.matched).toEqual(["b1", "b2"]);
    expect(away.result.current.heading).toBe("");
    act(() => back.call());
    await settle();
    expect(flaky).toHaveBeenCalledTimes(2);
    expect(away.result.current.phase).toBe("answer");
    expect(away.result.current.picks.map((p) => p.book_id)).toEqual(["b2"]);
  });

  it("says nothing fits only when the Librarian finds nothing", async () => {
    const { ask } = librarian([{ event: "done", data: { decision: "nothing" } }]);
    const second = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => second.result.current.setText("quantum knitting"));
    act(() => second.result.current.submit());
    await settle();
    expect(second.result.current.phase).toBe("nothing");
  });

  it("offers the nearby searches the Librarian sends when nothing fits", async () => {
    const { ask } = librarian([
      { event: "decision", data: { decision: "nothing" } },
      { event: "heading", data: { heading: "Nothing on the shelf fits that yet." } },
      { event: "try", data: { words: ["Flying", "Engineering"] } },
      { event: "done", data: { decision: "nothing" } },
    ]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("become an astronaut"));
    act(() => result.current.submit());
    await settle();
    expect(result.current.phase).toBe("nothing");
    expect(result.current.heading).toBe("Nothing on the shelf fits that yet.");
    expect(result.current.tries).toEqual(["Flying", "Engineering"]);
  });

  it("rests past the hour's limit until it clears, while the hand still follows the words", async () => {
    const limited = vi.fn<Ask>(async () => {
      throw new StreamError(429, 120);
    });
    const words = vi.fn(none);
    const { result } = renderHook(() => useLibrarianSearch({ ask: limited, words }));
    act(() => result.current.setText("night shifts"));
    act(() => result.current.submit());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.phase).toBe("typing");
    expect(result.current.resting).toBe(true);

    // While resting the words still re-deal the hand, but the Librarian isn't asked.
    act(() => result.current.setText("night shifts in the ER"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ASK_AFTER_MS * 2);
    });
    expect(limited).toHaveBeenCalledTimes(1);
    expect(words).toHaveBeenLastCalledWith("night shifts in the ER", [], expect.anything());
    expect(result.current.resting).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(result.current.resting).toBe(false);
  });

  it("tells a visitor their searches are spent, and asks no more while the word match goes on (Josef 2026-12-14)", async () => {
    const limited = vi.fn<Ask>(async () => {
      throw new StreamError(429, 3600);
    });
    const words = vi.fn(none);
    const { result } = renderHook(() => useLibrarianSearch({ ask: limited, words, visitor: true }));
    act(() => result.current.setText("night shifts"));
    act(() => result.current.submit());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.spent).toBe(true);
    expect(result.current.resting).toBe(false);
    act(() => result.current.setText("night shifts in the ER"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ASK_AFTER_MS * 2);
    });
    expect(limited).toHaveBeenCalledTimes(1);
    expect(words).toHaveBeenLastCalledWith("night shifts in the ER", [], expect.anything());
    // A fresh start keeps it: the day's limit is the server's, not the field's.
    act(() => result.current.reset());
    expect(result.current.spent).toBe(true);
  });

  it("opens on Join, and never starts a search, when a visitor has none left (Josef 2026-12-15)", async () => {
    const { ask } = librarian([]);
    const allowance = async () => ({ spent: true, retry_after: 3600 });
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none, visitor: true, allowance }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.spent).toBe(true);
    act(() => result.current.setText("night shifts"));
    act(() => result.current.submit());
    expect(result.current.phase).toBe("typing");
    expect(ask).not.toHaveBeenCalled();
  });

  it("keeps a visitor's last answer up, and offers Join at the next key", async () => {
    let spent = false;
    const ask = vi.fn<Ask>(async (_path, _body, onEvent) => {
      spent = true;
      onEvent({ event: "done", data: { decision: "nothing" } });
    });
    const allowance = async () => ({ spent, retry_after: 3600 });
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none, visitor: true, allowance }));
    act(() => result.current.setText("night shifts"));
    act(() => result.current.submit());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.phase).toBe("nothing");
    expect(result.current.spent).toBe(false);
    act(() => result.current.setText("night shifts in"));
    expect(result.current.spent).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("doesn't ask about a need shorter than three letters", async () => {
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
    act(() => result.current.setText("ab"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ASK_AFTER_MS * 2);
    });
    act(() => result.current.submit());
    expect(ask).not.toHaveBeenCalled();
  });

  it("waits as long as it is told before asking (round 2 on a wide screen waits a second)", async () => {
    const { ask } = librarian([{ event: "done", data: { decision: "answer" } }]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words: none, askAfter: 1000 }));
    act(() => result.current.setText("night"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });
    expect(ask).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("shows a word match it has seen before at once, without asking for it again", async () => {
    const words = vi.fn(async (need: string) => ({ book_ids: [need], threads: [] }));
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words, askAfter: 60_000 }));
    act(() => result.current.setText("night"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    act(() => result.current.setText("day"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.matched).toEqual(["day"]);
    const calls = words.mock.calls.length;
    act(() => result.current.setText("night"));
    expect(result.current.matched).toEqual(["night"]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(words.mock.calls.length).toBe(calls);
  });

  it("keeps the last books while a word is unfinished, and empties only on a finished word that finds nothing", async () => {
    const words = vi.fn(async (need: string) => ({ book_ids: need === "night" ? ["b1"] : [], threads: [] }));
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words, askAfter: 60_000 }));
    act(() => result.current.setText("night"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.matched).toEqual(["b1"]);
    act(() => result.current.setText("nightx"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(words).toHaveBeenLastCalledWith("nightx", [], expect.anything());
    expect(result.current.matched).toEqual(["b1"]);
    act(() => result.current.setText("nightx "));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.matched).toEqual([]);
  });

  it('keeps the last books after a common word the API calls open, like the space in "learning "', async () => {
    // "learning" and "to" are too common to search on: finished, they find nothing, but the query isn't done.
    const words = vi.fn(async (need: string) =>
      need === "learning"
        ? { book_ids: ["b1", "b2"], threads: [], open: true }
        : { book_ids: [], threads: [], open: need !== "learning to zzz " },
    );
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words, askAfter: 60_000 }));
    for (const typed of ["learning", "learning ", "learning to "]) {
      act(() => result.current.setText(typed));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(result.current.matched).toEqual(["b1", "b2"]);
      expect(result.current.open).toBe(true);
    }
    act(() => result.current.setText("learning to zzz "));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.matched).toEqual([]);
    expect(result.current.open).toBe(false);
  });

  describe("when the Librarian is asked (Josef 2026-12-10)", () => {
    const answered = () => librarian([pick("b1"), { event: "done", data: { decision: "answer" } }]).ask;

    it("asks on Enter at once", async () => {
      const ask = answered();
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("startup advice"));
      act(() => result.current.submit());
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it("asks a second after typing stops on a normal word", async () => {
      const ask = answered();
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("startup advice"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS - 50);
      });
      expect(ask).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it('waits two seconds when the last word is a filler word, like "help me with"', async () => {
      const ask = answered();
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("advice on the"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS + 100);
      });
      expect(ask).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(FILLER_ASK_MS - ASK_AFTER_MS);
      });
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it("asks nothing new for an edit of spaces, punctuation or capitals, and the call keeps going", async () => {
      const { ask, calls } = librarian([pick("b1"), { event: "done", data: { decision: "answer" } }]);
      const words = vi.fn(async (need: string) => ({ book_ids: [need], threads: [] }));
      const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
      act(() => result.current.setText("startup advice"));
      act(() => result.current.submit());
      for (const edit of ["startup advice ", "Startup advice", "startup advice?", "startup  advice!"]) {
        act(() => result.current.setText(edit));
        await act(async () => {
          await vi.advanceTimersByTimeAsync(FILLER_ASK_MS + 100);
        });
      }
      expect(ask).toHaveBeenCalledTimes(1);
      expect(calls[0]?.signal?.aborted).toBe(false);
      // The word match still follows every key.
      expect(words).toHaveBeenLastCalledWith("startup  advice!", [], expect.anything());
      await settle();
      expect(result.current.picks.map((p) => p.book_id)).toEqual(["b1"]);
      // A real change of words asks again.
      act(() => result.current.setText("startup advice for founders"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS + 50);
      });
      expect(ask).toHaveBeenCalledTimes(2);
    });

    it("drops the running call when the words change", async () => {
      const { ask, calls } = librarian([pick("b1")]);
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("startup advice"));
      act(() => result.current.submit());
      act(() => result.current.setText("startup advise"));
      expect(calls[0]?.signal?.aborted).toBe(true);
    });

    it("shows the Librarian looking a little after the ask, not after the last key", async () => {
      const ask = vi.fn<Ask>(() => new Promise(() => {}));
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("startup advice"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS + LOOKING_AFTER_MS - 50);
      });
      expect(result.current.looking).toBe(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(result.current.looking).toBe(true);
    });
  });

  describe("clearing the field (Josef 2026-12-08)", () => {
    /** A Librarian whose answer comes only when the test sends it, and that ignores the abort, as a slow server does. */
    function slowLibrarian() {
      const sends: ((event: StreamEvent) => void)[] = [];
      const finishes: (() => void)[] = [];
      const ask = vi.fn<Ask>(
        (_path, _body, onEvent) =>
          new Promise<void>((resolve) => {
            sends.push(onEvent);
            finishes.push(resolve);
          }),
      );
      return { ask, sends, finishes };
    }

    it("goes back to idle at once, and a late answer to the cleared words changes nothing", async () => {
      const { ask, sends, finishes } = slowLibrarian();
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("night shifts"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS + LOOKING_AFTER_MS);
      });
      expect(result.current.phase).toBe("reading");
      expect(result.current.looking).toBe(true);

      // Select all and cut.
      act(() => result.current.setText(""));
      expect(result.current.phase).toBe("typing");
      expect(result.current.looking).toBe(false);
      expect(ask.mock.calls[0]?.[3]?.aborted).toBe(true);

      act(() => {
        sends[0]?.(pick("b1"));
        sends[0]?.({ event: "done", data: { decision: "answer" } });
        finishes[0]?.();
      });
      await settle();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(result.current.phase).toBe("typing");
      expect(result.current.looking).toBe(false);
      expect(result.current.picks).toEqual([]);
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it("clears mid-request after an error too: the Librarian is not away, nothing is asked", async () => {
      const ask = vi.fn<Ask>(async () => {
        throw new StreamError(503);
      });
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("night shifts"));
      act(() => result.current.submit());
      await settle();
      expect(result.current.phase).toBe("away");
      act(() => result.current.setText(""));
      expect(result.current.phase).toBe("typing");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it("on a fast retype asks once, about the last words, and shows only their answer", async () => {
      const { ask, sends, finishes } = slowLibrarian();
      const { result } = renderHook(() => useLibrarianSearch({ ask, words: none }));
      act(() => result.current.setText("night"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS);
      });
      expect(ask).toHaveBeenCalledTimes(1);
      act(() => result.current.setText(""));
      act(() => result.current.setText("grant writing"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ASK_AFTER_MS);
      });
      expect(ask).toHaveBeenCalledTimes(2);
      expect(ask.mock.calls[1]?.[1]).toEqual({ need: "grant writing", threads: [] });
      // The first answer comes back after the second was asked: it is dropped.
      act(() => {
        sends[0]?.(pick("old"));
        finishes[0]?.();
        sends[1]?.(pick("new"));
        sends[1]?.({ event: "done", data: { decision: "answer" } });
        finishes[1]?.();
      });
      await settle();
      expect(result.current.picks.map((p) => p.book_id)).toEqual(["new"]);
      expect(result.current.phase).toBe("answer");
    });
  });
});

describe("threads and failed word matches", () => {
  it("takes no more threads than the API accepts", async () => {
    const words = vi.fn(none);
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
    for (let n = 1; n <= MAX_THREADS + 1; n++)
      act(() => result.current.addThread({ id: `moment:${n}`, label: `${n}` }));
    await settle();
    expect(result.current.tokens).toHaveLength(MAX_THREADS);
  });

  it("asks again after a failed word match instead of keeping it as no results", async () => {
    const words = vi
      .fn(async () => ({ book_ids: ["b1"], threads: [] }))
      .mockRejectedValueOnce(new Error("busy"));
    const { ask } = librarian([]);
    const { result } = renderHook(() => useLibrarianSearch({ ask, words }));
    act(() => result.current.setText("night "));
    await settle();
    act(() => result.current.setText("night"));
    act(() => result.current.setText("night "));
    await settle();
    expect(result.current.matched).toEqual(["b1"]);
  });
});

describe("fetchWords", () => {
  it("throws on an error answer", async () => {
    vi.spyOn(api, "GET").mockResolvedValueOnce({ data: undefined, error: {} } as never);
    await expect(fetchWords("night", [])).rejects.toThrow();
  });
});
