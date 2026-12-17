import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef, useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinReturn } from "../auth/joinReturn";
import { SearchControl } from "./SearchControl";
import { BOOK_RATIO } from "./search/hand";
import { clearCatalog } from "./search/useCatalog";

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("../../api/client", () => ({
  api,
  SESSION_ENDED: "trove:session-ended",
  session: { get: () => true, clear: () => undefined },
}));
vi.mock("./BookReader", () => ({
  BookReader: ({ card, onDismiss }: { card: { title: string }; onDismiss: () => void }) => (
    <section role="dialog" aria-label={`Open book: ${card.title}`}>
      <button type="button" onClick={onDismiss}>
        Close the book
      </button>
    </section>
  ),
}));

const books = [
  { id: "night", title: "Night Shifts", author_name: "Maya Chen", blurb: "Nurse at 2 a.m.", design: null },
  {
    id: "garden",
    title: "Rooftop Gardens",
    author_name: "Sam Ortiz",
    blurb: "Soil on a roof.",
    design: null,
  },
];

function stream(events: [string, unknown][]): Response {
  const text = events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");
  return new Response(text, { headers: { "Content-Type": "text/event-stream" } });
}

const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
  if (url === "/api/discovery/librarian")
    return stream([
      ["decision", { decision: "answer" }],
      [
        "pick",
        {
          book_id: "night",
          chapter_id: "c1",
          chapter_title: "The ward at night",
          sentence: "At 2 a.m. the ward is yours.",
          why: "She worked nights for six years.",
        },
      ],
      ["done", { decision: "answer" }],
    ]);
  return new Response("{}", { status: 404 });
});

function Search({ visitor }: { visitor: boolean }) {
  const triggerRef = createRef<HTMLInputElement>();
  const [open, setOpen] = useState(false);
  return <SearchControl triggerRef={triggerRef} visitor={visitor} open={open} onOpenChange={setOpen} />;
}

function renderSearch(visitor: boolean) {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Search visitor={visitor} />} />
        <Route path="/sign-up" element={<p>Join page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const LINE = "Join, then tell me what you’re trying to figure out.";

beforeEach(() => {
  vi.resetAllMocks();
  clearCatalog();
  sessionStorage.clear();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    writable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    writable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  api.GET.mockImplementation(async (path: string) => {
    if (path === "/books") return { data: { books, next: null }, response: { status: 200, ok: true } };
    if (path === "/books/me") return { data: null, response: { status: 200, ok: true } };
    if (path === "/discovery/words")
      return { data: { book_ids: ["night"], threads: [] }, response: { status: 200, ok: true } };
    if (path === "/discovery/examples")
      return { data: { examples: ["night shifts"] }, response: { status: 200 } };
    return { data: { id: "night", chapters: [{ id: "c1" }] }, response: { status: 200, ok: true } };
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a visitor's search (Josef, 2026-12-14: a few Librarian answers a day)", () => {
  async function openAsVisitor() {
    renderSearch(true);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    // The shelf is public: the wheel is dealt from it signed out.
    expect(await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" })).toBeTruthy();
    return screen.getByRole("searchbox", { name: "Ask anything" });
  }

  /** The server's answer once the visitor's searches for the day are spent. */
  function spent() {
    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/discovery/librarian"
        ? new Response("{}", { status: 429, headers: { "Retry-After": "3600" } })
        : new Response("{}", { status: 404 }),
    );
  }

  it("searches as a member's does: the word match, then the Librarian's pick, and no Join", async () => {
    const field = await openAsVisitor();
    fireEvent.change(field, { target: { value: "working nights" } });
    expect(await screen.findByText("She worked nights for six years.", {}, { timeout: 6000 })).toBeTruthy();
    expect(api.GET.mock.calls.map(([path]) => path)).toContain("/discovery/words");
    expect(screen.queryByText(LINE)).toBeNull();
    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
  }, 10000);

  it("offers joining, with the words kept, once the day's searches are spent", async () => {
    spent();
    const field = await openAsVisitor();
    fireEvent.change(field, { target: { value: "night shifts" } });
    expect(await screen.findByText(LINE, {}, { timeout: 5000 })).toBeTruthy();
    expect((field as HTMLInputElement).value).toBe("night shifts");
    // Join follows the line by 200ms.
    expect(await screen.findAllByRole("button", { name: "Join" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(await screen.findByText("Join page")).toBeTruthy();
    expect(joinReturn()).toEqual({ kind: "search", query: "night shifts" });
  }, 10000);

  it("goes to join on Enter once they are spent, and asks the Librarian no more", async () => {
    spent();
    const field = await openAsVisitor();
    fireEvent.change(field, { target: { value: "grant writing" } });
    await screen.findByText(LINE, {}, { timeout: 5000 });
    const asked = fetchMock.mock.calls.filter(([url]) => url === "/api/discovery/librarian").length;
    fireEvent.change(field, { target: { value: "grant writing tips" } });
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/discovery/librarian")).toHaveLength(asked);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(await screen.findByText("Join page")).toBeTruthy();
    expect(joinReturn()).toEqual({ kind: "search", query: "grant writing tips" });
  }, 10000);

  it("closes back to the resting field on Esc", async () => {
    spent();
    const field = await openAsVisitor();
    fireEvent.change(field, { target: { value: "night shifts" } });
    await screen.findByText(LINE, {}, { timeout: 5000 });
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.getByRole("searchbox", { name: "Search books and people" })).toBeTruthy(),
    );
    // It dissolves over the page (220ms), then is gone.
    await waitFor(() => expect(screen.queryByText(LINE)).toBeNull());
  }, 10000);
});

describe("a member's search", () => {
  it("opens the field into the Librarian's search and deals the hand", async () => {
    renderSearch(false);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    expect(screen.getByRole("searchbox", { name: "Ask anything" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rooftop Gardens, by Sam Ortiz" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks the Librarian once typing pauses and shows the pick's page", async () => {
    renderSearch(false);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
    fireEvent.change(screen.getByRole("searchbox", { name: "Ask anything" }), {
      target: { value: "working nights" },
    });
    await waitFor(() =>
      expect(api.GET).toHaveBeenCalledWith("/discovery/words", {
        params: { query: { q: "working nights", thread: [] } },
        signal: expect.anything(),
      }),
    );
    // Round 2 waits a second for the pause, then writes, rises and turns before the words come out.
    expect(await screen.findByText("She worked nights for six years.", {}, { timeout: 6000 })).toBeTruthy();
    const librarian = fetchMock.mock.calls.find(([url]) => url === "/api/discovery/librarian");
    expect(JSON.parse(String(librarian?.[1]?.body))).toEqual({ need: "working nights", threads: [] });
    expect(screen.getByText("“At 2 a.m. the ward is yours.”")).toBeTruthy();
    // One match: no row, ledge or chevrons, only the book up top (UI Design, 2026-12-07).
    expect(document.querySelector(".sw-ledge")).toBeNull();
    expect(screen.queryByRole("button", { name: "The next book" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog", { name: "Open book: Night Shifts" })).toBeTruthy();
  }, 10000);

  it("says a near pick is near, and answers it with its own books only, never one the wheel held while typing", async () => {
    const concerts = {
      id: "concerts",
      title: "Concerts in Empty Rooms",
      author_name: "Ada Lind",
      blurb: "Playing to no one.",
      design: null,
    };
    const shelf = [...books, concerts];
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string, init?: { params?: { query?: { q?: string } } }) => {
      if (path === "/books")
        return { data: { books: shelf, next: null }, response: { status: 200, ok: true } };
      if (path === "/discovery/words") {
        // "hur" starts "hurdy-gurdy" in the concert book; "hurricanes" matches nothing, and the wheel holds.
        const typed = init?.params?.query?.q ?? "";
        const found = typed === "hur" ? ["concerts"] : [];
        return { data: { book_ids: found, threads: [], open: true }, response: { status: 200, ok: true } };
      }
      return original?.(path);
    });
    fetchMock.mockImplementation(async (url: string) => {
      if (url !== "/api/discovery/librarian") return new Response("{}", { status: 404 });
      return stream([
        ["words", { book_ids: [] }],
        ["decision", { decision: "nothing" }],
        [
          "pick",
          {
            match: "near",
            book_id: "garden",
            chapter_id: "c1",
            chapter_title: "Weather on a roof",
            sentence: "The wind decides what grows.",
            why: "Learned to read storms from a rooftop farm.",
          },
        ],
        ["heading", { heading: "Nothing on hurricanes yet, but this book on rooftop weather is close." }],
        ["done", { decision: "answer" }],
      ]);
    });
    renderSearch(false);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
    const field = screen.getByRole("searchbox", { name: "Ask anything" });
    fireEvent.change(field, { target: { value: "hur" } });
    await waitFor(() =>
      expect(api.GET).toHaveBeenCalledWith(
        "/discovery/words",
        expect.objectContaining({ params: expect.anything() }),
      ),
    );
    fireEvent.change(field, { target: { value: "hurricanes" } });
    expect(
      await screen.findByText("The wind decides what grows.", { exact: false }, { timeout: 6000 }),
    ).toBeTruthy();
    // The Librarian owns up that the book is near, in place of the pick's own line (QC 2026-12-07).
    expect(
      screen.getByText("Nothing on hurricanes yet, but this book on rooftop weather is close."),
    ).toBeTruthy();
    expect(screen.queryByText("Learned to read storms from a rooftop farm.")).toBeNull();
    // The near book alone: no row, so no ledge, and the held concert book is nowhere.
    expect(document.querySelector(".sw-ledge")).toBeNull();
    // The wheel's books have left (faded, out of the tab order); the concert book isn't in the row.
    const reachable = [...document.querySelectorAll<HTMLElement>(".sw-books .sh-book-open")].filter(
      (book) => book.tabIndex >= 0,
    );
    expect(reachable.map((book) => book.getAttribute("aria-label"))).not.toContain(
      "Concerts in Empty Rooms, by Ada Lind",
    );
  }, 10000);

  describe("stepping sideways between near picks", () => {
    const near = (book_id: string, why: string) => [
      "pick",
      {
        match: "near",
        book_id,
        chapter_id: "c1",
        chapter_title: "A chapter",
        sentence: `The sentence from ${book_id}.`,
        why,
      },
    ];
    async function answer(heading: string) {
      fetchMock.mockImplementation(async (url: string) =>
        url === "/api/discovery/librarian"
          ? stream([
              ["words", { book_ids: [] }],
              near("garden", "Grew food on a roof.") as [string, unknown],
              near("night", "Worked the night ward.") as [string, unknown],
              ["heading", { heading }],
              ["done", { decision: "answer" }],
            ])
          : new Response("{}", { status: 404 }),
      );
      renderSearch(false);
      fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
      await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
      fireEvent.change(screen.getByRole("searchbox", { name: "Ask anything" }), {
        target: { value: "storms" },
      });
      await screen.findByText("“The sentence from garden.”", {}, { timeout: 6000 });
      const next = await screen.findByRole("button", { name: "The next book" }, { timeout: 4000 });
      fireEvent.pointerDown(next);
      fireEvent.pointerUp(next);
      await screen.findByText("“The sentence from night.”");
    }
    const line = () => document.querySelector(".sw-words:not([data-leaving]) .sw-note");

    it("keeps a heading about the question over every near pick, holding it still", async () => {
      await answer("Nothing on storms yet, but these are close.");
      expect(line()?.textContent).toBe("Nothing on storms yet, but these are close.");
      expect(line()?.hasAttribute("data-hold")).toBe(true);
      expect(screen.queryByText("Worked the night ward.")).toBeNull();
    }, 15000);

    it("gives a heading that names a person to that person's book only", async () => {
      await answer("Sam Ortiz’s book, if that’s who you meant.");
      expect(line()?.textContent).toBe("Worked the night ward.");
      expect(line()?.hasAttribute("data-hold")).toBe(false);
    }, 15000);
  });

  it("closes on Esc, back to the resting field", async () => {
    renderSearch(false);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.getByRole("searchbox", { name: "Search books and people" })).toBeTruthy(),
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Night Shifts, by Maya Chen" })).toBeNull(),
    );
  });

  it("starts afresh after leaving: the next visit opens with an empty field", async () => {
    renderSearch(false);
    const field = screen.getByRole("searchbox", { name: "Search books and people" });
    fireEvent.focus(field);
    await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
    fireEvent.change(screen.getByRole("searchbox", { name: "Ask anything" }), {
      target: { value: "nursing" },
    });
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Night Shifts, by Maya Chen" })).toBeNull(),
    );
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    expect((screen.getByRole("searchbox", { name: "Ask anything" }) as HTMLInputElement).value).toBe("");
  });
});

describe("a member's search on a phone", () => {
  it("runs round 2 at the phone's sizes: the pick comes up with its words under it, and Enter lets the keyboard down", async () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: query.includes("max-width: 719px"),
          media: query,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
    renderSearch(false);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
    expect(document.querySelector(".sw-layer")?.hasAttribute("data-phone")).toBe(true);
    const field = screen.getByRole("searchbox", { name: "Ask anything" });
    field.focus();
    fireEvent.change(field, { target: { value: "working nights" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(document.activeElement).not.toBe(field);
    expect(await screen.findByText("She worked nights for six years.", {}, { timeout: 6000 })).toBeTruthy();
    // No chevrons on a phone: a swipe steps.
    expect(screen.queryByRole("button", { name: "The next book" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog", { name: "Open book: Night Shifts" })).toBeTruthy();
  }, 10000);

  it("lifts the wheel with the keyboard, leaving room for the spectacles under the header, and leaves the row of a book up where it is", async () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: query.includes("max-width: 719px"),
          media: query,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
    // The window is 768 tall; the layer under the 56px header is 712, and the front book is 196 wide.
    const keyboard = { height: 468, offsetTop: 0, addEventListener() {}, removeEventListener() {} };
    vi.stubGlobal("visualViewport", keyboard);
    const lift = () => {
      const moved = /translateY\((-?[\d.]+)px\)/.exec(
        document.querySelector<HTMLElement>(".sw-books")?.style.transform ?? "",
      );
      return moved ? -Number(moved[1]) : 0;
    };
    renderSearch(false);
    fireEvent.focus(screen.getByRole("searchbox", { name: "Search books and people" }));
    await screen.findByRole("button", { name: "Night Shifts, by Maya Chen" });
    // Up by the 300px keyboard exactly: its top edge hides as much of the books as the page's bottom edge did.
    expect(lift()).toBeCloseTo(300);
    const field = screen.getByRole("searchbox", { name: "Ask anything" });
    fireEvent.change(field, { target: { value: "working nights" } });
    expect(await screen.findByText("She worked nights for six years.", {}, { timeout: 6000 })).toBeTruthy();
    expect(lift()).toBe(0);
    // A keyboard taller than the wheel has room for: the books get smaller, but the front one still stops 48px
    // under the header, so the spectacles fit.
    keyboard.height = 120;
    fireEvent.change(field, { target: { value: "working nights at" } });
    await waitFor(() => expect(lift()).toBeCloseTo(712 - 0.92 * 72 * BOOK_RATIO - 48));
  }, 10000);
});
