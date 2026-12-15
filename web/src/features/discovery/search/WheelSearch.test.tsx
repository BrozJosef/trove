import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookCard } from "../BookReader";
import type { useLibrarianSearch } from "./useLibrarianSearch";
import { heroLayout, rowSize, WheelSearch } from "./WheelSearch";

type Search = ReturnType<typeof useLibrarianSearch>;

const book = (id: string, title: string): BookCard =>
  ({
    id,
    title,
    author_name: `Author ${id}`,
    cover_style: "cover-1",
    design: null,
    blurb: `About ${title}.`,
    unclaimed: false,
  }) as BookCard;

const CATALOG = [
  book("b0", "The Front Book"),
  book("b1", "Second Book"),
  book("b2", "The Matched Book"),
  book("b3", "Fourth Book"),
];

function searchAt(state: Partial<Search>): Search {
  return {
    text: "",
    setText: vi.fn(),
    submit: vi.fn(),
    tokens: [],
    addThread: vi.fn(),
    answer: vi.fn(),
    dismissQuestion: vi.fn(),
    removeToken: vi.fn(),
    reset: vi.fn(),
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
    ...state,
  } as Search;
}

function Wheel({ search, away = true, phone = false }: { search: Search; away?: boolean; phone?: boolean }) {
  return (
    <WheelSearch
      search={search}
      catalog={CATALOG}
      fieldMark={createRef()}
      onOpen={vi.fn()}
      away={away}
      phone={phone}
    />
  );
}

/** What the spectacles are doing now. */
const specs = () => document.querySelector(".sh-specs")?.getAttribute("data-expression");
const helloLine = () => screen.queryByText("What are you trying to figure out?");

const settle = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  // The prompt's examples, as the server sends them: each one already finds a book.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ examples: ["grant writing", "taking a year off"] }))),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("search while the Librarian is away (Josef, 2026-12-08)", () => {
  it("keeps the opening line as it is", async () => {
    render(<Wheel search={searchAt({})} />);
    await settle(4000);
    expect(screen.getByText("What are you trying to figure out?")).toBeTruthy();
  });

  it("with nothing found, shows the example chips under the dozing spectacles, with no line", async () => {
    const typed = { text: "zzqxv", open: true, matched: ["b0", "b1"] };
    const { rerender } = render(<Wheel search={searchAt(typed)} />);
    await settle(1000);
    rerender(<Wheel search={searchAt({ ...typed, open: false, matched: [], phase: "reading" })} />);
    await settle(100);
    rerender(<Wheel search={searchAt({ ...typed, open: false, matched: [], phase: "away" })} />);
    await settle(3000);
    expect(screen.getByRole("button", { name: "grant writing" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "taking a year off" })).toBeTruthy();
    expect(screen.queryByText(/Nothing on the shelf/)).toBeNull();
    expect(document.querySelector(".sw-nothing .sw-say")).toBeNull();
    // No book comes up: the wheel's front book was the unfinished word's, not the search's.
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("with a match, brings up the search's own best, never the wheel's front book", async () => {
    const typed = { text: "yogurt", matched: ["b0", "b1"] };
    const { rerender } = render(<Wheel search={searchAt(typed)} />);
    await settle(1000);
    rerender(<Wheel search={searchAt({ ...typed, matched: ["b2"], phase: "reading" })} />);
    await settle(100);
    rerender(<Wheel search={searchAt({ ...typed, matched: ["b2"], phase: "away" })} />);
    await settle(3000);
    expect(screen.getByRole("article", { name: "The Matched Book, by Author b2" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "grant writing" })).toBeNull();
  });
});

describe("the book up top, its words and the row (Josef, 2026-12-15)", () => {
  const HEADER = 80;
  // The threads end 48px under the header, whether or not there are any.
  const THREADS_FOOT = 48;

  // The tallest usual column at each height: the compact sizes under 840px (WheelSearch.css), the full ones from there.
  it.each([
    [1024, 700, 275],
    [1280, 760, 275],
    [1440, 839, 275],
    [1440, 860, 360],
    [1920, 1080, 400],
  ])("keeps the words clear of the threads and the row at %i x %i", (width, height, column) => {
    const layout = heroLayout({ width, height: height - HEADER }, column);
    expect(layout.page).toBe(height - HEADER);
    const top = Math.min(layout.bookTop, layout.centre - column / 2);
    const foot = Math.max(layout.bookTop + layout.bookH, layout.centre + column / 2);
    expect(top).toBeGreaterThanOrEqual(THREADS_FOOT + 39.9);
    expect(foot).toBeLessThanOrEqual(layout.rowTop - 39.9);
    // As much room over the book as under it.
    expect(layout.bookTop - (THREADS_FOOT + 40)).toBeCloseTo(
      layout.rowTop - 40 - layout.bookTop - layout.bookH,
    );
    expect(layout.chevronLeft).toBeGreaterThanOrEqual(0);
  });

  it("makes the row's books smaller in a shorter window, between 120 and 176 wide", () => {
    expect(rowSize(1200).rowW).toBe(176);
    expect(rowSize(770).rowW).toBe(154);
    expect(rowSize(400).rowW).toBe(120);
  });

  it("grows the page past a very short stage rather than put Open over the row", () => {
    const stage = 480 - HEADER;
    const layout = heroLayout({ width: 1024, height: stage }, 275);
    expect(layout.page).toBeGreaterThan(stage);
    expect(layout.centre + 275 / 2).toBeLessThanOrEqual(layout.rowTop - 39.9);
  });
});

describe.each([
  ["a wide screen", false],
  ["a phone", true],
])("the spectacles do only what the Librarian is doing, on %s (Josef 2026-12-08)", (_, phone) => {
  const at = (search: Search) => <Wheel search={search} away={false} phone={phone} />;

  it("open idle: a hello, then listening under the opening line", async () => {
    render(at(searchAt({})));
    await settle(4000);
    // Hello is a one-shot that hands over to listening.
    expect(specs()).toBe("hello");
    expect(helloLine()).toBeTruthy();
  });

  it("read while keys come, and listen once typing pauses with nothing asked", async () => {
    const { rerender } = render(at(searchAt({})));
    await settle(4000);
    rerender(at(searchAt({ text: "ab", matched: ["b0"] })));
    await settle(10);
    expect(specs()).toBe("read");
    // Too short to ask: a nod, then listening; never reading on.
    await settle(700);
    expect(specs()).toBe("nod");
    await settle(3000);
    expect(specs()).not.toBe("read");
  });

  it("write while the Librarian is asked; deleting everything goes back to idle at once", async () => {
    const { rerender } = render(at(searchAt({})));
    await settle(4000);
    const typed = { text: "night shifts", matched: ["b0", "b1"] };
    rerender(at(searchAt(typed)));
    await settle(1200);
    rerender(at(searchAt({ ...typed, phase: "reading", looking: true })));
    await settle(10);
    expect(specs()).toBe("write");
    // Select all and cut: the hook is back to typing, the field empty.
    rerender(at(searchAt({})));
    await settle(10);
    expect(specs()).toBe("listen");
    expect(helloLine()).toBeTruthy();
    await settle(3000);
    expect(specs()).toBe("listen");
  });

  it("clearing the field with a book up puts it back and goes idle, as reopening in the dissolve does", async () => {
    const typed = { text: "night shifts", matched: ["b2"] };
    const { rerender } = render(at(searchAt(typed)));
    await settle(1200);
    rerender(at(searchAt({ ...typed, phase: "reading" })));
    await settle(10);
    rerender(at(searchAt({ ...typed, phase: "away" })));
    await settle(3000);
    expect(screen.getByRole("article")).toBeTruthy();
    rerender(at(searchAt({})));
    await settle(1000);
    expect(screen.queryByRole("article")).toBeNull();
    expect(specs()).toBe("listen");
    expect(helloLine()).toBeTruthy();
  });

  it("stop writing when the ask ends with nothing to show (past the hour's calls)", async () => {
    const typed = { text: "night shifts", matched: ["b0"] };
    const { rerender } = render(at(searchAt(typed)));
    await settle(1200);
    rerender(at(searchAt({ ...typed, phase: "reading" })));
    await settle(10);
    expect(specs()).toBe("write");
    rerender(at(searchAt({ ...typed, phase: "typing", resting: true })));
    await settle(10);
    expect(specs()).toBe("listen");
  });

  it("a chip added or taken out while a book is up is a new search: the book goes back and they read along", async () => {
    const typed = { text: "night shifts", matched: ["b2"] };
    const { rerender } = render(at(searchAt(typed)));
    await settle(1200);
    rerender(at(searchAt({ ...typed, phase: "reading" })));
    await settle(10);
    rerender(at(searchAt({ ...typed, phase: "away" })));
    await settle(3000);
    expect(screen.getByRole("article")).toBeTruthy();
    const thread = { kind: "thread", id: "moment:nights", label: "Nights" } as const;
    rerender(at(searchAt({ ...typed, tokens: [thread] })));
    await settle(1000);
    expect(screen.queryByRole("article")).toBeNull();
    expect(["read", "nod"]).toContain(specs());
    // The last chip out with the field empty: idle.
    rerender(at(searchAt({ tokens: [thread], matched: ["b2"] })));
    await settle(10);
    rerender(at(searchAt({})));
    await settle(10);
    expect(specs()).toBe("listen");
    expect(helloLine()).toBeTruthy();
  });
});

describe("the wheel's front (Josef 2026-12-08: the top match is always the front book)", () => {
  const SHELF = Array.from({ length: 12 }, (_, at) => book(`c${at}`, `Book ${at}`));
  const front = () => {
    // The front place is the deepest of the fan's; a book going sinks under it.
    const here = [...document.querySelectorAll<HTMLElement>(".sh-book:not([data-leaving])")];
    const top = Math.max(...here.map((element) => Number(element.style.zIndex)));
    const at = here.filter((element) => Number(element.style.zIndex) === top);
    expect(at).toHaveLength(1);
    return at[0]?.dataset.id;
  };

  it("is the best match after every change, even one that lands while a turn is under way", async () => {
    const shelf = (state: Partial<Search>) => (
      <WheelSearch
        search={searchAt(state)}
        catalog={SHELF}
        fieldMark={createRef()}
        onOpen={vi.fn()}
        away={false}
        phone={false}
      />
    );
    const { rerender } = render(shelf({}));
    await settle(1500);
    expect(front()).toBe("c0");
    const thread = { kind: "thread", id: "moment:nights", label: "Nights" } as const;
    const changes: Partial<Search>[] = [
      // A best already on show, out on the fan: it rises at the front, the old front is relaid.
      { text: "f", matched: ["c3", "c0", "c1", "c2", "c4", "c5", "c6", "c7", "c8"] },
      // A new best from off the wheel, while that is still moving.
      { text: "fo", matched: ["c10", "c3", "c0", "c1", "c2"] },
      // A small fan whose best is beside the front: it turns.
      { text: "fou", matched: ["c3", "c10", "c0"] },
      // A chip in, mid-turn: a whole new set.
      { text: "fou", tokens: [thread], matched: ["c11", "c9", "c8", "c7"] },
      // The chip out, and the favoured ahead of the matches.
      { text: "fou", favoured: ["c2"], matched: ["c10", "c3", "c0"] },
      // Down to one.
      { text: "foun", matched: ["c0"] },
    ];
    for (const change of changes) {
      rerender(shelf(change));
      // Past the 90ms gather, into the move, before it lands.
      await settle(140);
      const best = change.favoured?.[0] ?? change.matched?.[0];
      expect(front()).toBe(best);
    }
    // Cleared: the shelf's own front.
    rerender(shelf({}));
    await settle(140);
    expect(front()).toBe("c0");
  });
});

describe("the words beside the book up top (Josef 2026-12-08: a book came up with only its author and Open)", () => {
  const SHELF = [
    book("p0", "From Pre-Med to Product"),
    { ...book("p1", "Finding the Step That Went Wrong"), blurb: "" },
    book("p2", "Translating for My Parents"),
  ];
  const shelf = (state: Partial<Search>) => (
    <WheelSearch
      search={searchAt(state)}
      catalog={SHELF}
      fieldMark={createRef()}
      onOpen={vi.fn()}
      away={false}
      phone={false}
    />
  );
  const words = () => document.querySelector(".sw-words:not([data-leaving])")?.textContent ?? "";
  const window_ = { width: window.innerWidth, height: window.innerHeight };
  afterEach(() => {
    Object.defineProperty(window, "innerWidth", { value: window_.width, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: window_.height, configurable: true });
  });

  it("a pick with its lines always shows its lines, in a short window too", async () => {
    // Josef's window: about 1000 x 560.
    Object.defineProperty(window, "innerWidth", { value: 1000, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 560, configurable: true });
    const typed = { text: "pre-med", matched: ["p1", "p0", "p2"] };
    const { rerender } = render(shelf({}));
    await settle(4000);
    rerender(shelf(typed));
    await settle(1200);
    rerender(shelf({ ...typed, phase: "reading", looking: true }));
    await settle(10);
    const answer = {
      ...typed,
      phase: "answer",
      heading: "This author left the pre-med track for a different career, and wrote about telling family.",
      picks: [
        {
          book_id: "p0",
          chapter_id: "p0-1",
          chapter_title: "Telling my parents",
          sentence: "The conversation he dreaded and how it actually went.",
          why: "Had the dreaded conversation with their parents about leaving the pre-med path.",
          match: "exact",
        },
      ],
    } as Partial<Search>;
    rerender(shelf(answer));
    await settle(4000);
    expect(screen.getByRole("article", { name: "From Pre-Med to Product, by Author p0" })).toBeTruthy();
    expect(words()).toContain("The Librarian");
    expect(words()).toContain("Had the dreaded conversation with their parents");
    expect(words()).toContain("“The conversation he dreaded and how it actually went.”");
    expect(words()).toContain("Author p0");
  });

  it("the second pick, stepped to, has its own why over its quote, as the first has", async () => {
    const typed = { text: "pre-med", matched: ["p0", "p2", "p1"] };
    const { rerender } = render(shelf({}));
    await settle(4000);
    rerender(shelf(typed));
    await settle(1200);
    rerender(shelf({ ...typed, phase: "reading", looking: true }));
    await settle(10);
    const pick = (id: string, why: string) => ({
      book_id: id,
      chapter_id: `${id}-1`,
      chapter_title: "A chapter",
      sentence: `A sentence from ${id}.`,
      why,
      match: "exact",
    });
    rerender(
      shelf({
        ...typed,
        phase: "answer",
        picks: [
          pick("p0", "Left the pre-med path and said so."),
          pick("p2", "Changed course in the third year."),
        ],
      } as Partial<Search>),
    );
    await settle(4000);
    expect(words()).toContain("Left the pre-med path and said so.");
    const second = document.querySelector<HTMLElement>(".sw-books [aria-label$='by Author p2']");
    expect(second).toBeTruthy();
    fireEvent.click(second as HTMLElement);
    await settle(1500);
    expect(words()).toContain("The Librarian");
    expect(words()).toContain("Changed course in the third year.");
    expect(words()).toContain("“A sentence from p2.”");
  });

  it("a book pressed in the fan opens from there (Josef 2026-12-15)", async () => {
    const onOpen = vi.fn();
    render(
      <WheelSearch
        search={searchAt({})}
        catalog={SHELF}
        fieldMark={createRef()}
        onOpen={onOpen}
        away={false}
        phone={false}
      />,
    );
    await settle(4000);
    const pressed = document.querySelector<HTMLElement>(".sw-books [aria-label$='by Author p2']");
    fireEvent.click(pressed as HTMLElement);
    expect(onOpen).toHaveBeenCalledWith(SHELF[2], pressed);
  });

  it("the book that was up is set down into its place, not simply there (Josef 2026-12-15)", async () => {
    const typed = { text: "pre-med", matched: ["p0", "p2", "p1"] };
    const { rerender } = render(shelf({}));
    await settle(4000);
    rerender(shelf(typed));
    await settle(1200);
    rerender(shelf({ ...typed, phase: "reading", looking: true }));
    await settle(10);
    rerender(shelf({ ...typed, phase: "away" }));
    await settle(4000);
    const at = (id: string) => document.querySelector<HTMLElement>(`.sw-books .sh-book[data-id="${id}"]`);
    const rest = at("p0")?.style.transform;
    fireEvent.click(at("p2")?.querySelector("button") as HTMLElement);
    // Over its place and unseen first, then down into it with a transition.
    expect(at("p0")?.style.opacity).toBe("0");
    expect(at("p0")?.style.transform).not.toBe(rest);
    await settle(60);
    expect(at("p0")?.style.opacity).toBe("1");
    expect(at("p0")?.style.transform).toBe(rest);
    expect(at("p0")?.style.transition).toContain("transform");
  });

  it("a book with no blurb shows its title, never only its author and Open", async () => {
    const typed = { text: "pre-med", matched: ["p1", "p0"] };
    const { rerender } = render(shelf(typed));
    await settle(1200);
    rerender(shelf({ ...typed, phase: "reading" }));
    await settle(100);
    rerender(shelf({ ...typed, phase: "away" }));
    await settle(3000);
    expect(
      screen.getByRole("article", { name: "Finding the Step That Went Wrong, by Author p1" }),
    ).toBeTruthy();
    expect(words()).toContain("Finding the Step That Went Wrong");
  });

  // Board MatchMark, option C (Josef 2026-12-09): how a words-search book came up, beside it.
  const cameUp = async (quote: Search["quotes"][string]) => {
    const typed = { text: "pitch", matched: ["p0"], quotes: { p0: quote } };
    const { rerender } = render(shelf(typed));
    await settle(1200);
    rerender(shelf({ ...typed, phase: "reading" }));
    await settle(100);
    rerender(shelf({ ...typed, phase: "away" }));
    await settle(3000);
    return document.querySelector(".sw-words:not([data-leaving]) .sw-sentence");
  };

  it("its own sentence, in quotation marks, with the first two matches in bold", async () => {
    const said = "I was pitching, then I pitched again, and a third pitch.";
    const sentence = await cameUp({
      kind: "text",
      quote: said,
      chapter_id: null,
      chapter_title: null,
      matches: [
        [6, 14],
        [23, 30],
        [50, 55],
      ],
    });
    expect(sentence?.textContent).toBe(`“${said}”`);
    expect([...(sentence?.querySelectorAll("strong") ?? [])].map((one) => one.textContent)).toEqual([
      "pitching",
      "pitched",
    ]);
  });

  it("a hidden fact: its phrase with the word in bold, never in quotation marks", async () => {
    const sentence = await cameUp({
      kind: "fact",
      quote: "Varsity swimming at CWRU",
      chapter_id: null,
      chapter_title: null,
      matches: [[8, 16]],
    });
    expect(sentence?.textContent).toBe("Varsity swimming at CWRU");
    expect(sentence?.querySelector("strong")?.textContent).toBe("swimming");
  });

  it("a related idea: its sentence quoted and unmarked, under its chapter's title", async () => {
    const sentence = await cameUp({
      kind: "concept",
      quote: "We rebuilt the deck the night before.",
      chapter_id: "c1",
      chapter_title: "The Night Before Demo Day",
      matches: [],
    });
    expect(sentence?.textContent).toBe("“We rebuilt the deck the night before.”");
    expect(sentence?.querySelector("strong")).toBeNull();
    expect(words()).toContain("The Night Before Demo Day");
  });
});

describe("a vague need's refine question comes after its books (Josef, 2026-12-10)", () => {
  const answer = vi.fn();
  const dismissQuestion = vi.fn();
  const shelf = (state: Partial<Search>) => (
    <WheelSearch
      search={searchAt({ text: "pre-med ", matched: ["b2", "b1"], answer, dismissQuestion, ...state })}
      catalog={CATALOG}
      fieldMark={createRef()}
      onOpen={vi.fn()}
      away={false}
      phone={false}
    />
  );
  const asking = (question: string) =>
    ({
      type: "refine",
      need_token: "pre-med",
      question,
      kind: "choose",
      options: [
        { label: "Getting in", token: "Getting in", book_ids: ["b2"] },
        { label: "Staying", token: "Staying", book_ids: ["b1"] },
      ],
    }) as Search["question"];
  const picked = {
    phase: "answer",
    picks: [
      {
        book_id: "b2",
        chapter_id: "b2-1",
        chapter_title: "A chapter",
        sentence: "A sentence from b2.",
        why: "Left the pre-med path and said so.",
        match: "exact",
      },
    ],
  } as Partial<Search>;
  const panel = (name: string) => screen.queryByRole("region", { name });
  const up = () => screen.queryByRole("article", { name: /The Matched Book/ });
  const words = () => document.querySelector(".sw-words:not([data-leaving])")?.textContent ?? "";

  it("opens once the best book is up, and its × closes it with the book and its reason still up", async () => {
    const { rerender } = render(shelf({}));
    await settle(1200);
    rerender(shelf({ phase: "reading" }));
    await settle(100);
    rerender(shelf({ ...picked, question: asking("Which part?") }));
    await settle(5000);
    expect(panel("Which part?")).toBeTruthy();
    expect(up()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close the question" }));
    expect(dismissQuestion).toHaveBeenCalled();
    await settle(1000);
    expect(panel("Which part?")).toBeNull();
    expect(up()).toBeTruthy();
    expect(words()).toContain("Left the pre-med path and said so.");
  });

  it("makes room for itself while open, and gives it back on Esc (SearchRefine, 2026-12-11)", async () => {
    const { rerender } = render(shelf({}));
    await settle(1200);
    rerender(shelf({ phase: "reading" }));
    await settle(100);
    rerender(shelf({ ...picked, question: asking("Which part?") }));
    await settle(5000);
    const layer = document.querySelector<HTMLElement>(".sw-layer");
    expect(layer?.dataset.refining).toBe("true");
    // The first Esc is the question's: search itself stays open.
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    await settle(1000);
    expect(panel("Which part?")).toBeNull();
    expect(layer?.dataset.refining).toBeUndefined();
    expect(up()).toBeTruthy();
  });

  it("an answer is the member's reply, asked again", async () => {
    const { rerender } = render(shelf({}));
    await settle(1200);
    rerender(shelf({ phase: "reading" }));
    await settle(100);
    rerender(shelf({ ...picked, question: asking("Which part?") }));
    await settle(5000);
    fireEvent.click(screen.getByRole("button", { name: /Staying/ }));
    expect(answer).toHaveBeenCalledWith(expect.objectContaining({ reply: "Staying", bookIds: ["b1"] }));
  });
});
