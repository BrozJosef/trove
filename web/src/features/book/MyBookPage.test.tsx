import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { artFor, BOOK_ARTS } from "../../ui/art/bookArt";
import { AuthProvider } from "../auth/AuthProvider";
import { createFakeInterviewClient } from "../interview/fakeInterviewClient";
import { InterviewPage } from "../interview/InterviewPage";
import type { BookStage, InterviewClient, MyBook } from "../interview/interviewClient";
import { leaveWords } from "../interview/LeftoverWords";
import { MyBookPage } from "./MyBookPage";

// The book's id, which chooses its cover art, comes from /books/me.
vi.mock("../discovery/bookPreload", () => ({
  loadOwnBook: async () => ({ id: "nora-book" }),
  forgetOwnBook: () => undefined,
}));

const book: MyBook = {
  title: "The Coil Was Never the Problem",
  authorName: "Nora Valdez",
  blurb: "I’ve restored about thirty pinball machines.",
  canUndo: false,
  status: "on_shelf",
  chapters: ["One", "Two", "Three", "Four"].map((title, index) => ({
    id: String(index),
    title,
    text: `About ${title}.`,
    quotes: [`I said ${title}.`],
  })),
};

function client(stage: BookStage, overrides: Partial<InterviewClient> = {}): InterviewClient {
  return {
    ...createFakeInterviewClient("Nora", 0),
    stage: async () => stage,
    myBook: async () => (stage === "none" || stage === "interviewing" || stage === "titles" ? null : book),
    ...overrides,
  };
}

function show(c: InterviewClient) {
  render(
    <AuthProvider>
      <MemoryRouter>
        <MyBookPage client={c} />
      </MemoryRouter>
    </AuthProvider>,
  );
}

const asked = { questionId: "q1", question: "What did you try first?", roundOpen: false };

/** My book with the interview behind it, for an answer that goes on (or comes back). */
function showWithInterview(c: InterviewClient) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/my-book"]}>
        <Routes>
          <Route path="/my-book" element={<MyBookPage client={c} />} />
          <Route path="/interview" element={<InterviewPage client={c} />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

function linkTo(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

const titleField = async () => (await screen.findByLabelText("Title")) as HTMLTextAreaElement;
/** The book, as readers see it, is up. */
const bookShown = () => screen.findByRole("heading", { name: book.title });
/** Edit, in the page's header: a field on everything that can be changed. */
const startEditing = async () => fireEvent.click(await screen.findByRole("button", { name: "Edit" }));

describe("my book, open", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it("reads as readers see it: the author's plate, the title and the contents over the scene, no fields", async () => {
    const withTopics = {
      ...book,
      askMeAbout: ["Pinball", "Solenoids"],
    };
    show(client("shelf", { myBook: async () => withTopics }));
    expect(await bookShown()).toBeTruthy();
    expect(screen.getByRole("heading", { name: book.authorName })).toBeTruthy();
    expect(screen.getByText(book.blurb ?? "")).toBeTruthy();
    expect(screen.getByText("Pinball")).toBeTruthy();
    expect(document.querySelector("img.bp-scene-art")?.getAttribute("src")).toBe(artFor("nora-book").page);
    const rows = [...document.querySelectorAll(".bp-toc li strong")].map((row) => row.textContent);
    expect(rows).toEqual(["One", "Two", "Three", "Four"]);
    expect(document.querySelector(".bp-line")).toBeNull();
    // No back cover, no fields, no brush until Edit is pressed.
    expect(screen.queryByText("Back cover")).toBeNull();
    expect(document.querySelector("textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "Change the design" })).toBeNull();
  });

  it("Edit is a toggle: pressed it reads Done and puts fields on the summary, topics and title", async () => {
    show(client("shelf"));
    const toggle = await screen.findByRole("button", { name: "Edit" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.textContent).toBe("Done");
    expect((await titleField()).value).toBe(book.title);
    expect((screen.getByLabelText("Summary") as HTMLTextAreaElement).value).toBe(book.blurb);
    expect(screen.getByRole("button", { name: "+ Add a topic" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change the design" })).toBeTruthy();
    fireEvent.click(toggle);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("saves the title as it's typed, with no Save button", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const edit = vi.fn(async () => ({ ...book, title: "My own title" }));
    show(client("shelf", { editBook: edit }));
    await startEditing();
    fireEvent.change(await titleField(), { target: { value: "My own title" } });
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(edit).toHaveBeenCalledWith({ title: "My own title" });
  });

  it("saves what was typed just before the field went away", async () => {
    const edit = vi.fn(async () => ({ ...book, title: "Typed last" }));
    show(client("shelf", { editBook: edit }));
    await startEditing();
    fireEvent.change(await titleField(), { target: { value: "Typed last" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(edit).toHaveBeenCalledWith({ title: "Typed last" }));
    expect(edit).toHaveBeenCalledTimes(1);
  });

  it("caps the summary at 300 and counts from 250", async () => {
    show(client("shelf"));
    await startEditing();
    const summary = (await screen.findByLabelText("Summary")) as HTMLTextAreaElement;
    expect(summary.maxLength).toBe(300);
    expect(screen.queryByText(/\/ 300/)).toBeNull();
    fireEvent.change(summary, { target: { value: "x".repeat(260) } });
    expect(screen.getByText("260 / 300")).toBeTruthy();
    expect((await titleField()).maxLength).toBe(60);
  });

  it("adds a topic with Enter, drops an empty one, and removes one with its cross, saving the whole list", async () => {
    // The API answers with the book as saved.
    const edit = vi.fn(async (change: { askMeAbout?: string[] }) => ({
      ...book,
      askMeAbout: change.askMeAbout,
    }));
    show(client("shelf", { myBook: async () => ({ ...book, askMeAbout: ["Pinball"] }), editBook: edit }));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "+ Add a topic" }));
    const input = screen.getByLabelText("New topic") as HTMLInputElement;
    expect(input.maxLength).toBe(24);
    fireEvent.change(input, { target: { value: "Solenoids" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(edit).toHaveBeenCalledWith({ askMeAbout: ["Pinball", "Solenoids"] }));
    fireEvent.click(screen.getByRole("button", { name: "+ Add a topic" }));
    fireEvent.keyDown(screen.getByLabelText("New topic"), { key: "Escape" });
    expect(screen.queryByLabelText("New topic")).toBeNull();
    expect(edit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Remove Pinball" }));
    await waitFor(() => expect(edit).toHaveBeenLastCalledWith({ askMeAbout: ["Solenoids"] }));
  });

  it("offers no new topic at three", async () => {
    show(client("shelf", { myBook: async () => ({ ...book, askMeAbout: ["A", "B", "C"] }) }));
    await startEditing();
    await screen.findByRole("button", { name: "Remove C" });
    expect(screen.queryByRole("button", { name: "+ Add a topic" })).toBeNull();
  });

  it("opens a chapter with its title and text as fields, the contents beside it", async () => {
    const edit = vi.fn(async () => book);
    show(client("shelf", { editChapter: edit }));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Chapter 2" }));
    const title = screen.getByLabelText("Chapter 2 title") as HTMLTextAreaElement;
    expect(title.value).toBe("Two");
    expect(title.maxLength).toBe(60);
    expect((screen.getByLabelText("Chapter 2 text") as HTMLTextAreaElement).value).toBe("About Two.");
    expect(document.querySelector('.bp-toc li[aria-current="page"]')?.textContent).toContain("Two");
    fireEvent.change(title, { target: { value: "Two, again" } });
    fireEvent.blur(title);
    await waitFor(() => expect(edit).toHaveBeenCalledWith("1", { title: "Two, again" }));
  });

  it("shows a chapter's text and saves edits to it", async () => {
    const body = "The demo failed at eleven. The fault was a cache nobody cleared.";
    const withBody = { ...book, chapters: book.chapters.map((c, i) => (i === 0 ? { ...c, text: body } : c)) };
    const edit = vi.fn(async () => withBody);
    show(client("shelf", { myBook: async () => withBody, editChapter: edit }));
    fireEvent.click(await screen.findByRole("button", { name: "Chapter 1" }));
    // Read first, as readers see it.
    expect(screen.getByText(body)).toBeTruthy();
    await startEditing();
    const text = screen.getByLabelText("Chapter 1 text") as HTMLTextAreaElement;
    expect(text.value).toBe(body);
    fireEvent.change(text, { target: { value: `${body} And then I fixed it.` } });
    fireEvent.blur(text);
    await waitFor(() => expect(edit).toHaveBeenCalledWith("0", { text: `${body} And then I fixed it.` }));
  });

  it("shows the server's reason when a save is refused, in place of Remove this chapter", async () => {
    const { InterviewError } = await import("../interview/interviewClient");
    const refuse = vi.fn(async () => {
      throw new InterviewError(
        "Contact details are shared only when you accept a checkout, so they can’t go on your book.",
      );
    });
    show(client("shelf", { editChapter: refuse }));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Chapter 1" }));
    expect(screen.getByRole("button", { name: "Remove this chapter" })).toBeTruthy();
    const text = screen.getByLabelText("Chapter 1 text") as HTMLTextAreaElement;
    fireEvent.change(text, { target: { value: "Email me at a@b.com" } });
    fireEvent.blur(text);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Contact details are shared only/);
    expect(text.value).toBe("Email me at a@b.com");
    expect(screen.queryByRole("button", { name: "Remove this chapter" })).toBeNull();
  });

  it("removes a chapter after asking", async () => {
    const remove = vi.fn(async () => undefined);
    show(client("shelf", { removeFromShelf: remove }));
    fireEvent.click(await screen.findByRole("button", { name: "Chapter 4" }));
    // Only while editing.
    expect(screen.queryByRole("button", { name: "Remove this chapter" })).toBeNull();
    await startEditing();
    fireEvent.click(screen.getByRole("button", { name: "Remove this chapter" }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove Four" }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith("3", null));
  });

  it("can't remove a chapter at three chapters, or from a draft", async () => {
    show(client("shelf", { myBook: async () => ({ ...book, chapters: book.chapters.slice(0, 3) }) }));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Chapter 1" }));
    expect(screen.queryByRole("button", { name: "Remove this chapter" })).toBeNull();
  });
});

describe("on the shelf", () => {
  it("is a switch: off takes the book down, on puts it back", async () => {
    const down = vi.fn(async () => ({ ...book, status: "off_shelf" as const }));
    const back = vi.fn(async () => ({ ...book, status: "on_shelf" as const }));
    show(client("shelf", { takeOffShelf: down, putBackOnShelf: back }));
    const toggle = await screen.findByRole("switch", { name: "On the shelf" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));
    expect(down).toHaveBeenCalledTimes(1);
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("moves at once and keeps the keyboard while the server catches up", async () => {
    let finish: (value: MyBook) => void = () => {};
    const down = vi.fn(() => new Promise<MyBook>((resolve) => (finish = resolve)));
    show(client("shelf", { takeOffShelf: down }));
    const toggle = await screen.findByRole("switch", { name: "On the shelf" });
    // Arriving puts the keyboard on the heading first; the switch takes it after that.
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
    toggle.focus();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect((toggle as HTMLButtonElement).disabled).toBe(false);
    expect(document.activeElement).toBe(toggle);
    await act(async () => finish({ ...book, status: "off_shelf" }));
    expect(toggle.getAttribute("aria-checked")).toBe("false");
  });

  it("queues a quick off-then-on, so the book ends where the switch shows", async () => {
    let finish: (value: MyBook) => void = () => {};
    const down = vi.fn(() => new Promise<MyBook>((resolve) => (finish = resolve)));
    const back = vi.fn(async () => ({ ...book, status: "on_shelf" as const }));
    show(client("shelf", { takeOffShelf: down, putBackOnShelf: back }));
    const toggle = await screen.findByRole("switch", { name: "On the shelf" });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await act(async () => finish({ ...book, status: "off_shelf" }));
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("isn't there for a draft, which isn't on the shelf yet", async () => {
    show(client("draft"));
    expect(await bookShown()).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(linkTo("Review your book")).toBe("/interview");
  });
});

describe("changing the design", () => {
  it("closes the book and shows every design, the current one chosen", async () => {
    show(client("shelf"));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Change the design" }));
    expect(await screen.findByRole("heading", { name: "Design studio" })).toBeTruthy();
    const art = artFor("nora-book");
    expect(screen.queryByRole("tab")).toBeNull();
    const options = screen
      .getAllByRole("button", { pressed: false })
      .filter((b) => b.classList.contains("ds-opt"));
    expect(options).toHaveLength(BOOK_ARTS.length - 1);
    expect(screen.getByRole("button", { name: art.name, pressed: true })).toBeTruthy();
  });

  it("saves the chosen design to the book and shows it in the scene", async () => {
    const save = vi.fn(async (edit: { design?: string }) => ({ ...book, design: edit.design ?? null }));
    show(client("shelf", { editBook: save }));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Change the design" }));
    const next = BOOK_ARTS.find((art) => art.id !== artFor("nora-book").id);
    fireEvent.click(screen.getByRole("button", { name: next?.name }));
    fireEvent.click(screen.getByRole("button", { name: "Use this design" }));
    expect(await titleField()).toBeTruthy();
    expect(save).toHaveBeenCalledWith({ design: next?.id });
    expect(document.querySelector("img.bp-scene-art")?.getAttribute("src")).toBe(next?.page);
  });

  it("goes back to the book as it was, with the keyboard on the brush", async () => {
    show(client("shelf"));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Change the design" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to my book" }));
    expect(await titleField()).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Change the design" })),
    );
    expect(document.querySelector("img.bp-scene-art")?.getAttribute("src")).toBe(artFor("nora-book").page);
  });
});

describe("MyBookPage", () => {
  afterEach(() => vi.useRealTimers());

  it("with no book, points to the interview and says nobody sees it", async () => {
    show(client("none"));
    expect(await screen.findByText("Your book isn’t written yet.")).toBeTruthy();
    expect(screen.getByText(/Nobody sees it until you put it on the shelf/)).toBeTruthy();
    expect(screen.queryByText("On the shelf")).toBeNull();
    expect(linkTo("Start the interview")).toBe("/interview");
  });

  it("never tells someone with saved answers they haven't started", async () => {
    show(client("interviewing"));
    expect(await screen.findByText("Your interview is in progress.")).toBeTruthy();
    expect(screen.queryByText(/isn’t written yet/)).toBeNull();
    expect(linkTo("Continue the interview")).toBe("/interview");
  });

  it.each([
    ["writingTitles", "Everything you’ve said is saved."],
    ["writingBook", "I’m writing your book."],
  ] as const)("while %s, says so and has nothing to press", async (stage, words) => {
    show(client(stage, { myBook: async () => null }));
    expect(await screen.findByText(words)).toBeTruthy();
    expect(document.querySelectorAll(".button-primary")).toHaveLength(0);
    expect(document.querySelector(".mb-nb")?.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText(/finding your titles/)).toBeNull();
  });

  it("with titles waiting, goes to them", async () => {
    show(client("titles"));
    expect(await screen.findByText("Your three titles are ready.")).toBeTruthy();
    expect(linkTo("See your titles")).toBe("/interview");
  });

  it("on the shelf, the Librarian's block is the one way on", async () => {
    show(client("shelf"));
    expect(await screen.findByRole("region", { name: "The Librarian" })).toBeTruthy();
    expect(linkTo("Continue with the Librarian")).toBe("/interview?add");
    expect(screen.getByText("There’s more to your story.")).toBeTruthy();
    expect(document.querySelectorAll(".button-primary")).toHaveLength(1);
  });

  it("has no Undo, sparks, reading question or 'what you said'", async () => {
    show(client("shelf", { myBook: async () => ({ ...book, canUndo: true }) }));
    await bookShown();
    expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
    expect(screen.queryByText("For your next questions")).toBeNull();
    expect(screen.queryByText(/what you said/i)).toBeNull();
  });

  it("says when the last round changed nothing", async () => {
    show(client("shelf", { lastRound: async () => ({ empty: true }) }));
    expect(await screen.findByText(/Your last answers didn’t change your book/)).toBeTruthy();
  });

  it("says which words were left out", async () => {
    show(
      client("shelf", {
        lastRound: async () => ({ empty: true, droppedForNames: true, droppedWords: ["Geauga", "Fair"] }),
      }),
    );
    expect(await screen.findByText(/named someone or somewhere: Geauga, Fair/)).toBeTruthy();
  });

  it("draws the next step once, with what it needs: a removal never flashes as changes", async () => {
    let finish: (value: { chapterId: string; title: string } | null) => void = () => {};
    show(
      client("changesWaiting", {
        openRemoval: () => new Promise((resolve) => (finish = resolve)),
      }),
    );
    await act(async () => {});
    expect(screen.queryByRole("link", { name: "Review the proposed changes" })).toBeNull();
    await act(async () => finish({ chapterId: "3", title: "Four" }));
    expect(await screen.findByRole("link", { name: "Finish removing" })).toBeTruthy();
  });

  it("shows words that couldn't be used, until the member says they've got them", async () => {
    localStorage.clear();
    leaveWords("anon", "Your last words weren’t saved. Here they are:", "My careful words");
    show(client("shelf"));
    expect(await screen.findByText("My careful words")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "I’ve got them" }));
    await waitFor(() => expect(screen.queryByText("My careful words")).toBeNull());
    expect(localStorage.getItem("trove_interview_draft:leftover:anon")).toBeNull();
  });

  it("says the book stays as it is after declining everything", async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[{ pathname: "/my-book", state: { leftAsIs: true } }]}>
          <MyBookPage client={client("shelf")} />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(await screen.findByText("Your book stays as it is.")).toBeTruthy();
  });

  it("a removal left open offers to finish or keep the chapter", async () => {
    const cancel = vi.fn(async () => undefined);
    show(
      client("changesWaiting", {
        openRemoval: async () => ({ chapterId: "3", title: "Four" }),
        cancelRemoval: cancel,
      }),
    );
    expect(await screen.findByText("You started removing Four.")).toBeTruthy();
    expect(linkTo("Finish removing")).toBe("/my-book/remove/3?finish");
    expect(screen.queryByRole("link", { name: "Review the proposed changes" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
  });

  it("re-reads when an action is refused, and shows no error if the page was just out of date", async () => {
    const stages: BookStage[] = ["writeFailed", "changesWaiting"];
    show(
      client("writeFailed", {
        stage: async () => stages.shift() ?? "changesWaiting",
        retryWriting: async () => {
          throw new Error("refused");
        },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Review the proposed changes" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the page while it loads, then starts the keyboard at the heading", async () => {
    show(client("shelf"));
    expect(screen.getByRole("heading", { name: "My book" })).toBeTruthy();
    await bookShown();
    const heading = screen.getByRole("heading", { level: 1, name: "My book" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("with a round open, asks its waiting question, with a page to answer on", async () => {
    const answerNext = vi.fn(async () => "saved" as const);
    show(
      client("adding", {
        nextQuestion: async () => ({ questionId: "q1", question: "What did your PI say?", roundOpen: true }),
        answerNext,
      }),
    );
    expect(await screen.findByText("What did your PI say?")).toBeTruthy();
    expect(screen.getByText("The Librarian asks")).toBeTruthy();
    // The interview's own Librarian, alive, not a still mark.
    expect(document.querySelector('.mb-lib svg[data-expression="listen"]')).toBeTruthy();
    const pad = screen.getByLabelText("Your answer") as HTMLTextAreaElement;
    expect(pad.placeholder).toBe("Start typing your answer");
    // Nothing typed: Answer puts the keyboard in the pad, and sends nothing.
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(answerNext).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(pad);
    fireEvent.change(pad, { target: { value: "  He said to read the log first.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    await waitFor(() => expect(answerNext).toHaveBeenCalledWith("q1", "He said to read the log first."));
  });

  it("on the shelf, asks the next round's question, drawn after the page is up", async () => {
    let drawn: (value: { questionId: string; question: string; roundOpen: boolean }) => void = () =>
      undefined;
    show(
      client("shelf", {
        nextQuestion: () =>
          new Promise((resolve) => {
            drawn = resolve;
          }),
      }),
    );
    expect(await screen.findByText("The Librarian asks")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Answer" }) as HTMLButtonElement).disabled).toBe(true);
    act(() => drawn({ questionId: "n1", question: "Who ran the stand after you?", roundOpen: false }));
    expect(await screen.findByText("Who ran the stand after you?")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Answer" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("with no question to ask, keeps the line and the way on", async () => {
    show(client("shelf", { nextQuestion: async () => null }));
    expect(await screen.findByText("There’s more to your story.")).toBeTruthy();
    expect(linkTo("Continue with the Librarian")).toBe("/interview?add");
    expect(screen.queryByLabelText("Your answer")).toBeNull();
  });

  it("keeps the words on the pad through a trip to the Design studio", async () => {
    show(client("shelf", { nextQuestion: async () => asked }));
    const pad = (await screen.findByLabelText("Your answer")) as HTMLTextAreaElement;
    fireEvent.change(pad, { target: { value: "Half an answer." } });
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Change the design" }));
    fireEvent.click(await screen.findByRole("button", { name: "Back to my book" }));
    expect(((await screen.findByLabelText("Your answer")) as HTMLTextAreaElement).value).toBe(
      "Half an answer.",
    );
  });

  it("goes on to the interview at once, which waits there for the answer to be saved", async () => {
    let saved: (result: "saved") => void = () => undefined;
    const answerNext = vi.fn(() => new Promise<"saved">((resolve) => (saved = resolve)));
    const current = vi.fn(createFakeInterviewClient("Nora", 0).current);
    showWithInterview(client("shelf", { nextQuestion: async () => asked, answerNext, current }));
    const pad = (await screen.findByLabelText("Your answer")) as HTMLTextAreaElement;
    await screen.findByText(asked.question);
    fireEvent.change(pad, { target: { value: "My words." } });
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(await screen.findByText("The Librarian is thinking…")).toBeTruthy();
    expect(screen.queryByLabelText("Your answer")).toBeNull();
    expect(current).not.toHaveBeenCalled();
    saved("saved");
    await waitFor(() => expect(current).toHaveBeenCalled());
  });

  it("when an answer can't be sent, comes back to the pad with the words and the reason", async () => {
    showWithInterview(
      client("adding", {
        nextQuestion: async () => ({ questionId: "q1", question: "What did your PI say?", roundOpen: true }),
        answerNext: async () => {
          throw new Error("That didn’t send. Try again.");
        },
      }),
    );
    const pad = (await screen.findByLabelText("Your answer")) as HTMLTextAreaElement;
    await screen.findByText("What did your PI say?");
    fireEvent.change(pad, { target: { value: "My words." } });
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/didn’t send/);
    expect(((await screen.findByLabelText("Your answer")) as HTMLTextAreaElement).value).toBe("My words.");
  });

  it("when the round had moved past the question, comes back with the words and draws again", async () => {
    let draws = 0;
    showWithInterview(
      client("shelf", {
        nextQuestion: async () => ({
          questionId: `q${++draws}`,
          question: draws === 1 ? "The old question?" : "The new question?",
          roundOpen: false,
        }),
        answerNext: async () => "stale" as const,
      }),
    );
    const pad = (await screen.findByLabelText("Your answer")) as HTMLTextAreaElement;
    await screen.findByText("The old question?");
    fireEvent.change(pad, { target: { value: "My words." } });
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(await screen.findByText("The new question?")).toBeTruthy();
    expect((screen.getByLabelText("Your answer") as HTMLTextAreaElement).value).toBe("My words.");
    expect(screen.getByRole("alert").textContent).toMatch(/question changed/);
    // Back at the pad, with the keyboard in the words, not at the page's heading.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Your answer")));
  });

  it("while writing, has nothing to press", async () => {
    show(client("writing"));
    expect(await screen.findByText(/I’m writing your changes/)).toBeTruthy();
    expect(document.querySelectorAll(".button-primary")).toHaveLength(0);
  });

  it("while writing, moves on by itself when the changes are ready", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const stages: BookStage[] = ["writing", "changesWaiting"];
    show(client("writing", { stage: async () => stages.shift() ?? "changesWaiting" }));
    await screen.findByText(/I’m writing your changes/);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByRole("link", { name: "Review the proposed changes" })).toBeTruthy();
  });

  it("when writing failed, says the answers are safe and tries again", async () => {
    const retry = vi.fn(async () => ({ id: "me", stage: "writing" as const }));
    show(client("writeFailed", { retryWriting: retry }));
    expect(await screen.findByText(/Your answers are saved/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
  });

  it("when it can't load, doesn't say the member has no book", async () => {
    let fail = true;
    show(
      client("shelf", {
        stage: async () => {
          if (fail) throw new TypeError("Failed to fetch");
          return "shelf";
        },
      }),
    );
    expect(await screen.findByText("I couldn’t find your book just now.")).toBeTruthy();
    expect(screen.queryByText(/haven’t started/)).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("switch", { name: "On the shelf" })).toBeTruthy();
  });

  it("shows no performance numbers", async () => {
    show(client("shelf"));
    await bookShown();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/cop(y|ies)|checkouts?\b|views?\b/i);
  });
});

describe("my book on a phone", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: query === "(max-width: 719px)",
          media: query,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
    for (const method of ["showModal", "close"] as const)
      Object.defineProperty(HTMLDialogElement.prototype, method, {
        configurable: true,
        writable: true,
        value(this: HTMLDialogElement) {
          if (method === "showModal") this.setAttribute("open", "");
          else this.removeAttribute("open");
        },
      });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is one page at a time, the author first, with tabs for every page", async () => {
    show(client("shelf"));
    const tabs = await screen.findByRole("navigation", { name: "Pages of this book" });
    expect([...tabs.querySelectorAll("button")].map((tab) => tab.textContent)).toEqual([
      "The author",
      "Contents",
      "1",
      "2",
      "3",
      "4",
    ]);
    expect(screen.getByRole("button", { name: "The author" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("heading", { name: book.authorName })).toBeTruthy();
    await startEditing();
    expect((screen.getByLabelText("Summary") as HTMLTextAreaElement).value).toBe(book.blurb);
    fireEvent.click(screen.getByRole("button", { name: "Contents" }));
    expect((await titleField()).value).toBe(book.title);
    // No spread on a phone.
    expect(document.querySelector(".ib-page")).toBeNull();
  });

  it("opens a chapter on its own page, its title and text as labelled fields", async () => {
    show(client("shelf"));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Chapter 3" }));
    expect((screen.getByLabelText("Chapter 3 title") as HTMLTextAreaElement).value).toBe("Three");
    expect((screen.getByLabelText("Chapter 3 text") as HTMLTextAreaElement).value).toBe("About Three.");
    expect(screen.queryByLabelText("Title")).toBeNull();
  });

  it("changes the cover in the same Design studio: a design is tried, then used, and it saves", async () => {
    const save = vi.fn(async (edit: { design?: string }) => ({ ...book, design: edit.design ?? null }));
    show(client("shelf", { editBook: save }));
    await startEditing();
    fireEvent.click(await screen.findByRole("button", { name: "Contents" }));
    fireEvent.click(await screen.findByRole("button", { name: "Change the design" }));
    expect(await screen.findByRole("heading", { name: "Design studio" })).toBeTruthy();
    const current = artFor("nora-book");
    const options = [...document.querySelectorAll<HTMLButtonElement>(".ds-opt")];
    expect(options).toHaveLength(BOOK_ARTS.length);
    expect(
      options.filter((option) => option.getAttribute("aria-pressed") === "true").map((o) => o.ariaLabel),
    ).toEqual([current.name]);
    const next = BOOK_ARTS.find((art) => art.id !== current.id);
    fireEvent.click(screen.getByRole("button", { name: next?.name }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use this design" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ design: next?.id }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Design studio" })).toBeNull());
  });
});
