import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAuth, signedIn, signedOut, unsure } from "../../test/fakeAuth";
import { artFor } from "../../ui/art/bookArt";
import { LoadingGate } from "../../ui/Loading";
import { finishingLater, markFinishLater } from "../auth/joinReturn";
import { forgetBookmarks } from "./bookmarks";
import { forgetLoadedBooks } from "./bookPreload";
import { ShelfPage } from "./ShelfPage";
import { forgetPartnerShelves } from "./usePartnerShelves";
import { forgetPick } from "./usePick";
import { forgetShelf } from "./useShelf";
import { forgetThemeShelves } from "./useThemeShelves";

vi.mock("../auth/AuthProvider", async (original) => ({
  ...(await original<typeof import("../auth/AuthProvider")>()),
  useAuth: () => fakeAuth.value,
}));

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("../../api/client", () => ({ api }));
vi.mock("../book/SparkButton", () => ({ SparkButton: () => <button type="button">Save a spark</button> }));
const book = {
  id: "real-book",
  title: "Learning to listen",
  author_name: "Maya Chen",
  cover_style: "cover-1",
  blurb: "What I learned from conversations.",
  chapters: Array.from({ length: 7 }, (_, index) => ({
    id: `chapter-${index}`,
    title: `Conversation ${index + 1}`,
    text: `The story behind conversation ${index + 1}.`,
    quotes: ["Private interview answer"],
  })),
  contacts: { email: "private@example.com" },
  copies: 3,
  can_check_out: true,
};
const second = { ...book, id: "second", title: "Starting again" };
const changingCourse = {
  ...book,
  id: "changing-course",
  title: "From Pre-Med to Product",
  author_name: "Kofi Mensah",
};
const startingOver = {
  ...book,
  id: "starting-over",
  title: "Growing Food in the City",
  author_name: "Leah Szabo",
};
function response(data: unknown, status = 200) {
  return { data, response: { status, ok: status < 400, headers: new Headers() } };
}
function renderShelf(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<ShelfPage />} />
        <Route path="/books/:bookId" element={<ShelfPage />} />
        <Route path="/checkouts/new/:bookId" element={<p>Checkout form</p>} />
        <Route path="/interview" element={<p>Book interview</p>} />
        <Route path="/my-book" element={<p>My book page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  signedIn();
  vi.resetAllMocks();
  // jsdom does not implement the browser's native modal methods.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    writable: true,
    value() {},
  });
  // Closing, the phone reader steps out of the top layer and stays open until its flight home ends.
  Object.defineProperty(HTMLDialogElement.prototype, "show", {
    configurable: true,
    writable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    writable: true,
    value() {},
  });
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  });
  // Two entries fit; a real browser uses ResizeObserver to measure the wrapped titles.
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("reader-contents-space") ? 170 : 0;
  });
  // Layout height differs from the transformed size during the opening animation.
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(80);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 300,
    bottom: 40,
    width: 300,
    height: 40,
    toJSON: () => ({}),
  });
  api.GET.mockImplementation(async (path: string) => {
    if (path === "/books") {
      return response({ books: [book, changingCourse, startingOver], next: null });
    }
    if (path === "/books/{book_id}") return response(book);
    if (path === "/books/me") return response(null);
    if (path === "/discovery/recommendation")
      return response({ state: "create_book", book: null, reason: null });
    if (path === "/interview/sparks") return response([]);
    if (path === "/books/me/state") return response({ state: "none" });
    if (path === "/discovery/pick")
      return response({ book: startingOver, quote: "Soil remembers.", chapter_title: "Conversation 1" });
    if (path === "/checkouts") return response({ reading: [], lending: [] });
    if (path === "/books/bookmarks") return response({ books: [] });
    if (path === "/books/partner-shelves") return response({ shelves: [] });
    if (path === "/discovery/shelves")
      return response({
        shelves: [
          { key: "changing-course", title: "Changing course", books: [changingCourse] },
          { key: "getting-a-yes", title: "Getting a yes", books: [startingOver] },
        ],
      });
    throw new Error(`Unexpected path ${path}`);
  });
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  forgetLoadedBooks();
  forgetPick();
  forgetShelf();
  forgetBookmarks();
  forgetPartnerShelves();
  forgetThemeShelves();
  vi.restoreAllMocks();
});
/** The default answers, with `paths` answered differently. */
function answering(paths: Record<string, unknown>) {
  const original = api.GET.getMockImplementation();
  api.GET.mockImplementation(async (path: string) =>
    path in paths ? response(paths[path]) : original?.(path),
  );
}
/** From here on the reader's turns (700ms and more, then a frame to focus the page) run on timers the test moves. */
function driveTurns() {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
  });
}
/** Long enough for the longest turn and the frame after it, in steps, so the turn's new page is committed before the
 * frame that focuses its heading runs (one act would hold the commit until both had run). */
async function finishTurn() {
  for (let step = 0; step < 200; step++)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
}

async function openBook() {
  const trigger = await screen.findByRole("button", { name: `${book.title}, by ${book.author_name}` });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: book.title });
  await within(dialog).findByRole("button", { name: "Conversation 1" });
  return { dialog, trigger };
}

describe("Bookmarks (decisions.md, 2026-12-09)", () => {
  it("shows a Wishlist shelf last, only while there is one, and a ribbon on each bookmarked cover", async () => {
    answering({ "/books/bookmarks": { books: [changingCourse] } });
    renderShelf();
    const shelf = await screen.findByRole("region", { name: "Wishlist" });
    const regions = screen.getAllByRole("region").filter((region) => region.closest(".shelves"));
    expect(regions.at(-1)).toBe(shelf);
    const marked = within(shelf).getByRole("button", {
      name: `${changingCourse.title}, by ${changingCourse.author_name}, on your wishlist`,
    });
    expect(marked.querySelector(".book-ribbon")).toBeTruthy();
    // A book not bookmarked carries no ribbon.
    const plain = within(screen.getByRole("region", { name: "Recently added" })).getByRole("button", {
      name: `${book.title}, by ${book.author_name}`,
    });
    expect(plain.querySelector(".book-ribbon")).toBeNull();
  });

  it("has no Wishlist shelf without a bookmark", async () => {
    renderShelf();
    expect(await screen.findByRole("heading", { name: "Recently added" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Wishlist" })).toBeNull();
    expect(document.querySelector(".book-ribbon")).toBeNull();
  });
});

describe("Partner shelves (Josef, 2026-12-09)", () => {
  it("shows a partner's shelf by its title alone, before the Wishlist", async () => {
    answering({
      "/books/bookmarks": { books: [book] },
      "/books/partner-shelves": {
        shelves: [{ key: "veale", title: "From the Veale Institute", books: [startingOver] }],
      },
    });
    renderShelf();
    const partner = await screen.findByRole("region", { name: "From the Veale Institute" });
    within(partner).getByRole("button", { name: `${startingOver.title}, by ${startingOver.author_name}` });
    const regions = screen.getAllByRole("region").filter((region) => region.closest(".shelves"));
    const wishlist = await screen.findByRole("region", { name: "Wishlist" });
    expect(regions.at(-1)).toBe(wishlist);
    expect(regions.at(-2)).toBe(partner);
    // Only the title: no other words, links or images about the partner.
    expect(within(partner).queryAllByRole("link")).toHaveLength(0);
    expect(partner.querySelectorAll("img:not(.book img)")).toHaveLength(0);
  });

  it("orders the rows Recently added, the themes, the partners, then the Wishlist", async () => {
    answering({
      "/books/bookmarks": { books: [book] },
      "/books/partner-shelves": {
        shelves: [{ key: "veale", title: "From the Veale Institute", books: [startingOver] }],
      },
    });
    renderShelf();
    await screen.findByRole("region", { name: "Wishlist" });
    await screen.findByRole("region", { name: "From the Veale Institute" });
    const names = screen
      .getAllByRole("region")
      .filter((region) => region.closest(".shelves"))
      .map((region) => region.getAttribute("aria-label") ?? region.querySelector("h2, h3")?.textContent);
    expect(names).toEqual([
      "Recently added",
      "Changing course",
      "Getting a yes",
      "From the Veale Institute",
      "Wishlist",
    ]);
  });

  it("has no partner shelf without books", async () => {
    renderShelf();
    expect(await screen.findByRole("heading", { name: "Recently added" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "From the Veale Institute" })).toBeNull();
  });
});

describe("D1 shelf and reader", () => {
  it("leaves out the book block when the member's book state couldn't be read, rather than say it isn't written", async () => {
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) =>
      path === "/books/me/state"
        ? { error: { detail: "Unavailable" }, response: { status: 503, ok: false } }
        : original?.(path),
    );
    renderShelf();
    expect(await screen.findByRole("heading", { name: "Recently added" })).toBeTruthy();
    expect(await screen.findByText("The Librarian recommends")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Your book" })).toBeNull();
    expect(screen.queryByText("Not written yet")).toBeNull();
  });

  it("asks a member mid-interview to continue it, under the Librarian's pick", async () => {
    answering({ "/books/me/state": { state: "in_progress" } });
    renderShelf();
    expect(await screen.findByText("The Librarian recommends")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: startingOver.title })).toBeTruthy();
    expect(screen.getByText("“Soil remembers.”")).toBeTruthy();
    const block = await screen.findByRole("region", { name: "Waiting for you" });
    expect(block.textContent).toContain("Your interview");
    expect(within(block).getByRole("link", { name: "Continue the interview" }).getAttribute("href")).toBe(
      "/interview",
    );
    expect(api.GET).not.toHaveBeenCalledWith("/discovery/recommendation");
  });

  it("shows a book waiting at the reveal as a draft to finish, by the first title offered", async () => {
    answering({
      "/books/me/state": { state: "at_reveal" },
      "/interview": {
        stage: "choosing",
        titles: [
          { title: "The slats come first", why: "" },
          { title: "Tray, light, panel", why: "" },
        ],
        chosen_title: null,
        design: null,
      },
    });
    renderShelf();
    const block = await screen.findByRole("region", { name: "Your book · not on the shelf" });
    expect(block.textContent).toContain("The slats come first");
    expect(block.textContent).not.toContain("Your interview");
    expect(within(block).queryByRole("link", { name: "Continue the interview" })).toBeNull();
    expect(within(block).getByRole("link", { name: "Finish and shelve" }).getAttribute("href")).toBe(
      "/interview",
    );
  });

  it("names a book still being written at the reveal Your book", async () => {
    answering({
      "/books/me/state": { state: "at_reveal" },
      "/interview": { stage: "drafting", titles: null, chosen_title: null, design: null },
    });
    renderShelf();
    const block = await screen.findByRole("region", { name: "Your book · not on the shelf" });
    expect(within(block).getByText("Your book", { selector: ".blk-name-wide" })).toBeTruthy();
  });

  it("loads real books and invites a member without a book to create one", async () => {
    renderShelf();
    expect(await screen.findByRole("button", { name: `${book.title}, by ${book.author_name}` })).toBeTruthy();
    expect(await screen.findByText("The Librarian recommends")).toBeTruthy();
    const changing = screen.getByRole("region", { name: "Changing course" });
    expect(
      within(changing).getByRole("button", {
        name: `${changingCourse.title}, by ${changingCourse.author_name}`,
      }),
    ).toBeTruthy();
    const starting = screen.getByRole("region", { name: "Getting a yes" });
    expect(
      within(starting).getByRole("button", {
        name: `${startingOver.title}, by ${startingOver.author_name}`,
      }),
    ).toBeTruthy();
    expect(screen.getByRole("region", { name: "Recently added" })).toBeTruthy();
    expect(api.GET).toHaveBeenCalledWith("/books", { params: { query: { limit: 20 } } });
    const block = await screen.findByRole("region", { name: "Your book" });
    fireEvent.click(within(block).getByRole("link", { name: "Create your own book" }));
    expect(await screen.findByText("Book interview")).toBeTruthy();
    // Started from the shelf, as on joining, the interview offers Finish later.
    expect(finishingLater()).toBe(true);
    markFinishLater(false);
  });

  it("comes back drawn as it was, at once, while it reads everything again behind it", async () => {
    const first = renderShelf();
    expect(await screen.findByRole("button", { name: `${book.title}, by ${book.author_name}` })).toBeTruthy();
    expect(await screen.findByRole("region", { name: "Your book" })).toBeTruthy();
    first.unmount();
    // Every read now hangs: what shows comes from what the shelf remembers.
    api.GET.mockImplementation(() => new Promise(() => undefined));
    renderShelf();
    await act(async () => undefined);
    expect(screen.getByRole("button", { name: `${book.title}, by ${book.author_name}` })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Your book" })).toBeTruthy();
    expect(screen.getByText("The Librarian recommends")).toBeTruthy();
    expect(api.GET).toHaveBeenCalledWith("/books", { params: { query: { limit: 20 } } });
  });

  it("shows the pick and no book block to a visitor", async () => {
    signedOut();
    renderShelf();
    expect(await screen.findByText("The Librarian recommends")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Your book" })).toBeNull();
    for (const path of ["/books/me", "/books/me/state", "/checkouts", "/discovery/recommendation"])
      expect(api.GET).not.toHaveBeenCalledWith(path);
  });

  it("takes out only the copy that was opened when a book stands on two shelves", async () => {
    renderShelf();
    const name = `${changingCourse.title}, by ${changingCourse.author_name}`;
    const onCategory = within(await screen.findByRole("region", { name: "Changing course" })).getByRole(
      "button",
      {
        name,
      },
    );
    const onRecent = within(screen.getByRole("region", { name: "Recently added" })).getByRole("button", {
      name,
    });
    fireEvent.click(onRecent);
    await screen.findByRole("dialog");
    expect(onRecent.hasAttribute("data-out")).toBe(true);
    expect(onCategory.hasAttribute("data-out")).toBe(false);
  });
  it("turns to a chapter and back to the contents, without revealing private fields", async () => {
    renderShelf();
    const { dialog } = await openBook();
    const reader = within(dialog);
    expect(document.documentElement.style.overflow).toBe("hidden");
    // Everything for the book is in the book: Close, the page tabs, and no helper sentences.
    expect(reader.getByRole("button", { name: "Close the book" })).toBeTruthy();
    expect(reader.getByRole("navigation", { name: "Pages of this book" })).toBeTruthy();
    expect(reader.queryByText(/I have one like this/)).toBeNull();
    expect(reader.queryByText(/video call|conversation with the author|Esc to close/i)).toBeNull();
    driveTurns();
    fireEvent.click(reader.getByRole("button", { name: "Conversation 3" }));
    await finishTurn();
    const chapter = reader.getByRole("article", { name: "Conversation 3" });
    expect(within(chapter).getByRole("heading", { name: "Conversation 3" })).toBeTruthy();
    expect(within(chapter).getByText("The story behind conversation 3.")).toBeTruthy();
    // Ask to check out sits under the contents, never under the chapter.
    expect(within(chapter).queryByRole("link", { name: "Ask to check out" })).toBeNull();
    expect(reader.getByRole("link", { name: "Ask to check out" })).toBeTruthy();
    expect(reader.queryByText("Private interview answer")).toBeNull();
    expect(reader.queryByText("private@example.com")).toBeNull();
    expect(dialog.querySelector(".br-leaf")).toBeNull();
    fireEvent.click(reader.getByRole("button", { name: "Contents" }));
    await finishTurn();
    // Back on the contents, focus is on the book's title over them (board AuthorPage3: no "Contents" heading).
    expect(reader.getByRole("heading", { level: 1, name: book.title })).toBe(document.activeElement);
    expect(reader.queryByRole("article", { name: "Conversation 3" })).toBeNull();
  });
  it("turns with the arrow keys", async () => {
    renderShelf();
    const { dialog } = await openBook();
    driveTurns();
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    // A turn takes its time; a key pressed mid-turn waits for the next one.
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    await finishTurn();
    expect(within(dialog).getByRole("article", { name: "Conversation 1" })).toBeTruthy();
    expect(dialog.querySelector(".br-leaf")).toBeNull();
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    await finishTurn();
    expect(within(dialog).queryByRole("article")).toBeNull();
  });
  it("closes with Escape, restores focus and unlocks the shelf", async () => {
    renderShelf();
    const { dialog, trigger } = await openBook();
    fireEvent(dialog, new Event("cancel", { bubbles: false, cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.documentElement.style.overflow).not.toBe("hidden");
    expect(document.activeElement).toBe(trigger);
  });
  it("closes on a click beside the book, but not on the book or after selecting its text", async () => {
    renderShelf();
    const { dialog } = await openBook();
    const page = dialog.querySelector(".br-book") as HTMLElement;
    fireEvent.pointerDown(page);
    fireEvent.click(page);
    expect(screen.getByRole("dialog")).toBeTruthy();
    // A drag from a page that's let go beside the book keeps it open.
    fireEvent.pointerDown(page);
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("opens a direct link and reaches the existing checkout form", async () => {
    renderShelf("/books/real-book");
    const dialog = await screen.findByRole("dialog", { name: book.title });
    const checkout = await within(dialog).findByRole("link", { name: "Ask to check out" });
    expect(checkout.getAttribute("href")).toBe("/checkouts/new/real-book");
    fireEvent.click(checkout);
    expect(await screen.findByText("Checkout form")).toBeTruthy();
    expect(document.documentElement.style.overflow).not.toBe("hidden");
  });
  it("offers a book that can't be checked out only its Wishlist, on the book's can_check_out", async () => {
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) => {
      // A sample: no unclaimed flag, so only can_check_out says it can't be checked out.
      if (path === "/books/{book_id}") return response({ ...book, unclaimed: false, can_check_out: false });
      return original?.(path);
    });
    renderShelf("/books/real-book");
    const dialog = await screen.findByRole("dialog", { name: book.title });
    // No Ask to check out at all, disabled or not: the Wishlist alone, with its word (Josef, 2026-12-09).
    const wish = await within(dialog).findByRole("button", { name: "Wishlist" });
    expect(wish.getAttribute("aria-pressed")).toBe("false");
    expect(wish.textContent).toContain("Wishlist");
    expect(within(dialog).queryByRole("button", { name: "Ask to check out" })).toBeNull();
    expect(within(dialog).queryByRole("link", { name: "Ask to check out" })).toBeNull();
  });
  it("retries pagination without losing or duplicating books", async () => {
    let calls = 0;
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/discovery/recommendation")
        return response({ state: "create_book", book: null, reason: null });
      if (path === "/discovery/pick") return response({ book: startingOver, quote: null });
      if (path !== "/books") return response(null, 404);
      calls += 1;
      if (calls === 1) return response({ books: [book], next: "cursor" });
      if (calls === 2) throw new Error("Connection lost");
      return response({ books: [book, second], next: null });
    });
    renderShelf();
    fireEvent.click(await screen.findByRole("button", { name: "Load more books" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: `${book.title}, by ${book.author_name}` })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("button", { name: `${second.title}, by ${second.author_name}` }),
    ).toBeTruthy();
    expect(screen.getAllByRole("button", { name: `${book.title}, by ${book.author_name}` })).toHaveLength(1);
    expect(api.GET.mock.calls.filter(([path]) => path === "/books").at(-1)).toEqual([
      "/books",
      { params: { query: { limit: 20, after: "cursor" } } },
    ]);
    expect(screen.queryByRole("button", { name: "Load more books" })).toBeNull();
  });
  it.each([
    ["a visitor", signedOut],
    ["someone whose account couldn't be checked", unsure],
  ])(
    "with the API down, shows %s one Something broke page with one Try again (QC 2026-12-08)",
    async (_who, who) => {
      who();
      const original = api.GET.getMockImplementation();
      api.GET.mockImplementation(async () => ({
        ...response(undefined, 502),
        error: { detail: "Bad gateway." },
      }));
      renderShelf();
      expect(
        await screen.findByRole("heading", { level: 1, name: "Something went wrong on my side." }),
      ).toBeTruthy();
      expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
      expect(screen.queryByText(/Your shelves are ready/)).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
      // Back up: Try again brings the shelf and its band.
      api.GET.mockImplementation(async (path: string) => original?.(path));
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(
        await screen.findByRole("button", { name: `${book.title}, by ${book.author_name}` }),
      ).toBeTruthy();
      expect(
        screen.queryByRole("heading", { level: 1, name: "Something went wrong on my side." }),
      ).toBeNull();
    },
  );
  it("with no connection at all, shows the one No connection page", async () => {
    signedOut();
    api.GET.mockRejectedValue(new TypeError("Failed to fetch"));
    renderShelf();
    expect(
      await screen.findByRole("heading", { level: 1, name: "I can’t reach the library right now." }),
    ).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
  });
  it("shows no empty library while partner shelves have books", async () => {
    answering({
      "/books": { books: [], next: null },
      "/discovery/shelves": { shelves: [] },
      "/books/partner-shelves": {
        shelves: [{ key: "veale", title: "From the Veale Institute", books: [startingOver] }],
      },
    });
    renderShelf();
    expect(await screen.findByRole("region", { name: "From the Veale Institute" })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("region", { name: "Recently added" })).toBeNull());
    expect(screen.queryByText("No books on the shelf yet.")).toBeNull();
  });
  it("refreshes an empty shelf", async () => {
    api.GET.mockResolvedValue(response({ books: [], next: null }));
    renderShelf();
    expect(await screen.findByText("No books on the shelf yet.")).toBeTruthy();
    api.GET.mockResolvedValue(response({ books: [book], next: null }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh shelf" }));
    expect(await screen.findByRole("button", { name: `${book.title}, by ${book.author_name}` })).toBeTruthy();
  });
  it("a book that's gone is the not-on-the-shelf page, without a checkout action", async () => {
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) =>
      path === "/books/{book_id}" ? response(null, 404) : original?.(path),
    );
    renderShelf("/books/gone");
    expect(
      await screen.findByRole("heading", { level: 1, name: "That page isn’t on the shelf." }),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ask to check out" })).toBeNull();
  });
  it("sends an author to My book from their own book's address while it's off the shelf", async () => {
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) =>
      path === "/books/{book_id}"
        ? response(null, 404)
        : path === "/books/me"
          ? response({ id: "my-draft", title: "Half a book" })
          : original?.(path),
    );
    renderShelf("/books/my-draft");
    expect(await screen.findByText("My book page")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1, name: "That page isn’t on the shelf." })).toBeNull();
  });
  it("retries a failed book request", async () => {
    let calls = 0;
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) => {
      if (path !== "/books/{book_id}") return original?.(path);
      if (++calls === 1) throw new Error("Offline");
      return response(book);
    });
    renderShelf("/books/real-book");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("button", { name: "Conversation 1" })).toBeTruthy();
  });
  it("opens a real Librarian recommendation in the existing reader", async () => {
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/books/me/state") return response({ state: "shelved" });
      if (path === "/discovery/recommendation")
        return response({
          state: "recommendation",
          book: {
            id: second.id,
            title: second.title,
            author_name: second.author_name,
            cover_style: second.cover_style,
            blurb: second.blurb,
            can_check_out: true,
          },
          reason: "You both learned how to begin again without discarding what came before.",
        });
      if (path === "/books/{book_id}") return response(second);
      return original?.(path);
    });
    renderShelf();
    expect(await screen.findByRole("heading", { name: second.title })).toBeTruthy();
    expect(screen.getByText(/begin again without discarding/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: `${second.title}, by ${second.author_name}` }));
    const dialog = await screen.findByRole("dialog", { name: second.title });
    expect(await within(dialog).findByRole("button", { name: "Conversation 1" })).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Ask to check out" })).toBeTruthy();
  });
  it("holds the spectacles row while the Librarian looks, then brings the book in under it", async () => {
    // The answer exists before the request does: the looking row can be on screen before the effect that asks has
    // run, and an answer taken from inside the request would then be a no-op and leave the test waiting for ever.
    let answer: (value: unknown) => void = () => undefined;
    const answered = new Promise((resolve) => {
      answer = resolve;
    });
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/books/me/state") return response({ state: "shelved" });
      if (path === "/discovery/recommendation") return answered;
      return original?.(path);
    });
    // Every step is driven and flushed inside act, so nothing waits on the wall clock (it flaked under the full
    // suite's load when the heading took longer than findByRole's 1s).
    driveTurns();
    renderShelf();
    await finishTurn();
    const looking = screen.getByText("The Librarian is looking");
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.queryByText("A book by you")).toBeNull();
    answer(
      response({
        state: "recommendation",
        book: {
          id: second.id,
          title: second.title,
          author_name: second.author_name,
          blurb: second.blurb,
          can_check_out: true,
        },
        reason: "You both began again.",
      }),
    );
    await finishTurn();
    expect(screen.getByRole("heading", { name: second.title })).toBeTruthy();
    // The same row, its words changed.
    expect(looking.textContent).toBe("The Librarian recommends");
    expect(looking.closest(".feature")?.hasAttribute("data-arriving")).toBe(true);
  });
  it("keeps the page up while an unavailable recommendation hands over to the pick", async () => {
    let unavailable: (value: unknown) => void = () => undefined;
    let picked: (value: unknown) => void = () => undefined;
    const recommendation = new Promise((resolve) => {
      unavailable = resolve;
    });
    const pick = new Promise((resolve) => {
      picked = resolve;
    });
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/books/me/state") return response({ state: "shelved" });
      if (path === "/discovery/recommendation") return recommendation;
      if (path === "/discovery/pick") return pick;
      return original?.(path);
    });
    const { container } = render(
      <MemoryRouter>
        <LoadingGate>
          <ShelfPage />
        </LoadingGate>
      </MemoryRouter>,
    );
    const page = () => container.querySelector(".loading-root");
    await waitFor(() => expect(page()?.hasAttribute("data-hidden")).toBe(false));
    // A usual wait shows quiet paper: no words, and never an empty state (QC, 2026-12-10). Only a longer one says
    // the Librarian is looking.
    const hero = container.querySelector(".feature");
    expect(hero?.textContent).toBe("");
    expect(await screen.findByText("The Librarian is looking", undefined, { timeout: 2000 })).toBeTruthy();
    unavailable(response({ state: "unavailable", book: null, reason: null }));
    await waitFor(() => expect(api.GET).toHaveBeenCalledWith("/discovery/pick"));
    // The page isn't hidden again for the pick (QA 12-07, area 3): the Librarian goes on looking in place.
    expect(page()?.hasAttribute("data-hidden")).toBe(false);
    expect(screen.getByText("The Librarian is looking")).toBeTruthy();
    picked(response({ book: startingOver, quote: "Soil remembers.", chapter_title: "Conversation 1" }));
    expect(await screen.findByRole("heading", { name: startingOver.title })).toBeTruthy();
    expect(page()?.hasAttribute("data-hidden")).toBe(false);
  });
  it("says the next story is coming only once the pick has come back with no book", async () => {
    answering({ "/discovery/pick": { book: null, quote: null } });
    renderShelf();
    expect(await screen.findByRole("heading", { name: "The next story is coming" })).toBeTruthy();
  });
  it("recommends the week's general pick to a shelved member whose recommendation couldn't be made", async () => {
    answering({
      "/books/me/state": { state: "shelved" },
      "/discovery/recommendation": { state: "unavailable", book: null, reason: null },
    });
    renderShelf();
    expect(await screen.findByRole("heading", { name: startingOver.title })).toBeTruthy();
    expect(screen.getByText("The Librarian recommends")).toBeTruthy();
    expect(screen.getByText("“Soil remembers.”")).toBeTruthy();
  });
  it("never features a book that can't be checked out, even if an old answer recommends one", async () => {
    answering({
      "/books/me/state": { state: "shelved" },
      "/discovery/recommendation": {
        state: "recommendation",
        book: { ...changingCourse, unclaimed: true, can_check_out: false },
        reason: "You both began again.",
      },
    });
    renderShelf();
    expect(await screen.findByRole("heading", { name: startingOver.title })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: changingCourse.title, level: 1 })).toBeNull();
    expect(screen.queryByText("You both began again.")).toBeNull();
  });
  it("features a pick no one can check out as a book to open, while no book can be (Josef, 2026-12-14)", async () => {
    answering({
      "/discovery/pick": {
        book: { ...changingCourse, unclaimed: true, can_check_out: false },
        quote: "Soil remembers.",
        chapter_title: null,
      },
    });
    renderShelf();
    expect(await screen.findByRole("heading", { name: changingCourse.title, level: 1 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open the book" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ask to check out" })).toBeNull();
  });
  it("never recommends a member's own book, even when it arrives after the pick (QC 2026-12-07)", async () => {
    // Every look at /books/me waits until after the pick has come.
    const waiting: ((value: unknown) => void)[] = [];
    const original = api.GET.getMockImplementation();
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/books/me/state") return response({ state: "shelved" });
      if (path === "/discovery/recommendation")
        return response({ state: "unavailable", book: null, reason: null });
      if (path === "/books/me") return new Promise((resolve) => waiting.push(resolve));
      return original?.(path);
    });
    renderShelf();
    await waitFor(() => expect(api.GET).toHaveBeenCalledWith("/discovery/pick"));
    for (const resolve of waiting) resolve(response({ id: startingOver.id, title: startingOver.title }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: startingOver.title, level: 1 })).toBeNull(),
    );
    expect(screen.queryByText("The Librarian recommends")).toBeNull();
  });
  it("never shows a stand-in book or a book-making promotion in the band", async () => {
    answering({ "/books/me/state": { state: "in_progress" } });
    renderShelf();
    expect(await screen.findByRole("heading", { name: startingOver.title })).toBeTruthy();
    expect(screen.queryByText("Your book is underway")).toBeNull();
    expect(screen.queryByText("A book by you")).toBeNull();
    const band = screen.getByRole("region", { name: startingOver.title });
    expect(within(band).queryByRole("button", { name: "Continue your interview" })).toBeNull();
  });
  it("sends a member with a draft back to finish and shelve it", async () => {
    answering({
      "/books/me/state": { state: "drafted" },
      "/books/me": { id: "draft-book", title: "Half a book" },
    });
    renderShelf();
    const block = await screen.findByRole("region", { name: "Your book · not on the shelf" });
    expect(block.textContent).toContain("Half a book");
    fireEvent.click(within(block).getByRole("link", { name: "Finish and shelve" }));
    expect(await screen.findByText("Book interview")).toBeTruthy();
  });
  it("puts the one request waiting on you, and your own book, under the cover", async () => {
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/checkouts")
        return response({
          reading: [],
          lending: [
            { id: "c2", reader_name: "Priya Nair", status: "waiting", created_at: "2026-11-18T10:00:00Z" },
            { id: "c1", reader_name: "Sam Okafor", status: "waiting", created_at: "2026-11-17T10:00:00Z" },
            { id: "c0", reader_name: "Jonah Reyes", status: "accepted", created_at: "2026-11-10T10:00:00Z" },
          ],
        });
      if (path === "/books/me/state") return response({ state: "shelved" });
      if (path === "/books/me")
        return response({
          id: "nora-book",
          title: "The Coil Was Never the Problem",
          author_name: "Nora Valdez",
        });
      return response({ books: [book], next: null });
    });
    renderShelf();
    const waiting = await screen.findByRole("region", { name: "Waiting on you" });
    // The oldest request, by name, and never a count.
    expect(waiting.textContent).toContain("Sam Okafor asked to check out your book");
    expect(within(waiting).getByRole("link", { name: "Review request" }).getAttribute("href")).toBe(
      "/checkouts",
    );
    const mine = await screen.findByRole("region", { name: "Your book" });
    expect(mine.textContent).toContain("The Coil Was Never the Problem");
    expect(
      within(mine).getByRole("link", { name: "Open The Coil Was Never the Problem" }).getAttribute("href"),
    ).toBe("/my-book");
    // The small book is the member's own, in its cover art.
    expect(mine.querySelector("img.book-art")?.getAttribute("src")).toBe(artFor("nora-book").cover);
  });
  it("leaves the request block out when nothing is waiting", async () => {
    api.GET.mockImplementation(async (path: string) => {
      if (path === "/checkouts") return response({ reading: [], lending: [] });
      if (path === "/books/me/state") return response({ state: "shelved" });
      if (path === "/books/me") return response({ id: "nora-book", title: "The Coil Was Never the Problem" });
      return response({ books: [book], next: null });
    });
    renderShelf();
    expect(await screen.findByRole("region", { name: "Your book" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Waiting on you" })).toBeNull();
  });
  it("gives each shelf arrows that move it in place, with the start arrow off at the start", async () => {
    api.GET.mockImplementation(async (path: string) =>
      response(path === "/books/bookmarks" ? { books: [] } : { books: [book], next: null }),
    );
    renderShelf();
    await screen.findByRole("button", { name: `${book.title}, by ${book.author_name}` });
    expect(
      (screen.getByRole("button", { name: "Earlier books on Recently added" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByRole("button", { name: "More books on Recently added" })).toBeTruthy();
    expect(screen.queryByText(/See the whole shelf/)).toBeNull();
  });
});
