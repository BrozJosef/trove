import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { api, session } from "../../api/client";
import { BOOK_ARTS } from "../../ui/art/bookArt";
import type { MemberContext } from "../account/MemberContextFields";
import { AuthProvider } from "../auth/AuthProvider";
import { joinReturn, setJoinReturn } from "../auth/joinReturn";
import { clearAllDrafts, draftKeyFor } from "./AnswerPanel";
import { answerOf, setAnswer } from "./answerField.testing";
import { createFakeInterviewClient, resetFakeInterview } from "./fakeInterviewClient";
import { InterviewPage, takesReaction } from "./InterviewPage";
import {
  AwayError,
  type DraftBook,
  type InterviewClient,
  InterviewError,
  type InterviewState,
} from "./interviewClient";

function renderWith(
  client: InterviewClient,
  saveMemberContext: (context: MemberContext) => Promise<void> = async () => undefined,
) {
  return render(
    <AuthProvider>
      <MemoryRouter>
        <InterviewPage client={client} saveMemberContext={saveMemberContext} />
      </MemoryRouter>
    </AuthProvider>,
  );
}

/** Reduced motion: the screens that type or rise show their end state at once. */
function stillMotion() {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(prefers-reduced-motion: reduce)" }));
}

/** The welcome (InterviewWelcome): one line, and the setup card with Start live at once. */
async function skipIntro() {
  await screen.findByText("What you tell me becomes the chapters of your book.");
}

async function chooseStudent() {
  await skipIntro();
  fireEvent.click(await screen.findByLabelText("Current student"));
}

function fake() {
  return createFakeInterviewClient("Hana", 0);
}

function at(state: InterviewState | null, base = fake()): InterviewClient {
  return { ...base, current: async () => state };
}

const CHAPTER_TITLES = ["The morning after", "When the schedule slips", "Reading the chart", "Saying no"];

function bookWith(blurb: string | null, chapters = 4): DraftBook {
  return {
    title: "Finding the Step That Went Wrong",
    authorName: "Hana Okafor",
    blurb,
    chapters: CHAPTER_TITLES.slice(0, chapters).map((title, index) => ({
      id: String(index),
      title,
      text: "What I check first.",
      quotes: [`I said this about ${title}.`],
    })),
  };
}

function reviewing(blurb: string | null = "I fix schedules that slipped.", chapters = 4): InterviewState {
  return { id: "me", stage: "reviewing", book: bookWith(blurb, chapters) };
}

const asking: InterviewState = {
  id: "me",
  stage: "asking",
  phase: "sweep",
  question: "What do people come to you for?",
  canFinish: false,
  hasAnswers: false,
  lastTopic: null,
};

function settled() {
  return waitFor(() => expect(document.querySelector('main[aria-busy="true"]')).toBeNull());
}

async function type(text: string) {
  setAnswer(await screen.findByLabelText("Your answer"), text);
}

async function answer(text: string) {
  await type(text);
  fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
  await settled();
}

function stubHover(hover: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: hover && query === "(hover: hover)" }));
}

/** Where the app went after the interview. */
function WhereNow() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

describe("InterviewPage", () => {
  beforeEach(() => {
    resetFakeInterview();
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    session.clear();
  });

  describe("the opening (StartOpen)", () => {
    function signIn() {
      session.set();
      vi.spyOn(api, "GET").mockResolvedValue({
        data: {
          id: "u1",
          first_name: "Ingrid",
          last_name: "Solberg",
          full_name: "Ingrid Solberg",
          email: "i@example.com",
          created_at: "2026-11-07T00:00:00Z",
        },
        response: new Response(null, { status: 200 }),
      } as never);
    }
    async function chooseAndStart() {
      await chooseStudent();
      fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
    }
    function stubMotion(reduce: boolean) {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(hover: hover)" || (reduce && query === "(prefers-reduced-motion: reduce)"),
      }));
    }

    it("types the first question in", async () => {
      signIn();
      stubMotion(false);
      renderWith(fake());
      await chooseAndStart();
      await waitFor(() => expect(document.querySelector(".iv-q")).toBeTruthy());
      expect(screen.queryByText("hello, ingrid.")).toBeNull();
      // The question's place keeps two lines while its letters type in; readers get it whole at once.
      const question = document.querySelector(".iv-q");
      expect(question?.hasAttribute("data-typing")).toBe(true);
      // The whole question is one run of text from the first letter, its untyped letters only painted out, so every
      // word is laid out where it ends (Josef, 2026-12-10).
      const typed = question?.querySelector(".iv-typed-now");
      expect(typed?.childNodes).toHaveLength(1);
      expect(typed?.textContent).toMatch(/spent years getting good at/);
    });

    it("with reduced motion, shows the whole question at once", async () => {
      signIn();
      stubMotion(true);
      renderWith(fake());
      await chooseAndStart();
      await waitFor(() => expect(document.querySelector(".iv-q")).toBeTruthy());
      const question = document.querySelector(".iv-q");
      expect(question?.hasAttribute("data-typing")).toBe(false);
      expect(question?.querySelector(".iv-caret")).toBeNull();
      expect(question?.textContent).toMatch(/spent years getting good at/);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Your answer")));
    });

    it("leaves the keyboard where the member put it when the question finishes typing", async () => {
      signIn();
      stubMotion(false);
      renderWith(fake());
      await chooseAndStart();
      const skip = await screen.findByRole("button", { name: "Skip" });
      skip.focus();
      await waitFor(() => expect(document.querySelector(".iv-q")?.hasAttribute("data-typing")).toBe(false), {
        timeout: 6000,
      });
      expect(document.activeElement).toBe(skip);
    });

    it("skips the welcome when the member comes back to an interview under way", async () => {
      signIn();
      stubMotion(false);
      renderWith(at(asking));
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(screen.queryByText("hello, ingrid.")).toBeNull();
      expect(document.querySelector(".iv-q")?.hasAttribute("data-typing")).toBe(false);
    });
  });

  describe("start", () => {
    it("welcomes with the Librarian's one line, then asks the member's place at CWRU before Start", async () => {
      const saveContext = vi.fn(async () => undefined);
      renderWith(fake(), saveContext);
      expect(
        await screen.findByRole("heading", { name: "What you tell me becomes the chapters of your book." }),
      ).toBeTruthy();
      expect(screen.getByText("The Librarian")).toBeTruthy();
      // Start is there at once and always live (Josef, 2026-12-08): with no place chosen it points at the chips.
      const start = screen.getByRole("button", { name: "Start the interview" });
      expect((start as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(start);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Current student")));
      expect(screen.getByRole("alert").textContent).toBe("Choose your place at CWRU.");
      expect(saveContext).not.toHaveBeenCalled();
      // Josef dropped both helper lines.
      expect(screen.queryByText(/Choose both when both apply/)).toBeNull();
      expect(screen.queryByText(/not shown on your book/)).toBeNull();
      // The résumé is one optional line in the book, sent with Start.
      expect(screen.getByText("A résumé, if you like")).toBeTruthy();
      expect(screen.getByText("Drop a PDF here")).toBeTruthy();
      fireEvent.click(screen.getByLabelText("Current student"));
      expect(screen.queryByRole("alert")).toBeNull();
      fireEvent.click(screen.getByLabelText("Alumni"));
      fireEvent.click(screen.getByLabelText("I am a founder"));
      fireEvent.click(start);
      expect(await screen.findByText(/spent years getting good at/)).toBeTruthy();
      expect(saveContext).toHaveBeenCalledWith(
        { affiliations: ["current_student", "alumni"], founder: true },
        { city: "", program: "", classYear: "" },
      );
    });

    it("asks City, Program and Class year under the places, optional, and starts with what was typed", async () => {
      const saveContext = vi.fn(async () => undefined);
      renderWith(fake(), saveContext);
      await skipIntro();
      fireEvent.click(screen.getByLabelText("Alumni"));
      fireEvent.change(screen.getByLabelText("City"), { target: { value: "Cleveland, OH" } });
      fireEvent.change(screen.getByLabelText("Program"), { target: { value: "MBA" } });
      // Only digits, four at most.
      fireEvent.change(screen.getByLabelText("Class year"), { target: { value: "2019a9" } });
      expect((screen.getByLabelText("Class year") as HTMLInputElement).value).toBe("2019");
      fireEvent.click(screen.getByRole("button", { name: /start the interview/i }));
      await waitFor(() =>
        expect(saveContext).toHaveBeenCalledWith(
          { affiliations: ["alumni"], founder: false },
          { city: "Cleveland, OH", program: "MBA", classYear: "2019" },
        ),
      );
    });

    it("clears a file's error when another is picked", async () => {
      renderWith(fake());
      await skipIntro();
      const picker = screen.getByLabelText("Choose a PDF");
      fireEvent.change(picker, { target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] } });
      expect(screen.getByText(/isn’t a PDF/)).toBeTruthy();
      fireEvent.change(picker, {
        target: { files: [new File(["x"], "cv.pdf", { type: "application/pdf" })] },
      });
      expect(screen.queryByText(/isn’t a PDF/)).toBeNull();
    });

    it("offers to start without a résumé that failed", async () => {
      const client = fake();
      const start = vi
        .spyOn(client, "start")
        .mockRejectedValueOnce(new InterviewError("That PDF couldn’t be read."))
        .mockResolvedValue(asking);
      renderWith(client);
      await chooseStudent();
      const cv = new File(["x"], "cv.pdf", { type: "application/pdf" });
      fireEvent.change(screen.getByLabelText("Choose a PDF"), { target: { files: [cv] } });
      fireEvent.click(screen.getByRole("button", { name: "Start the interview" }));
      fireEvent.click(await screen.findByRole("button", { name: "Start without it" }));
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(start).toHaveBeenLastCalledWith(null);
    });

    it("when the first question fails, offers only Try again, not a second Start", async () => {
      const client = fake();
      vi.spyOn(client, "start").mockRejectedValueOnce(
        new InterviewError("The Librarian couldn’t answer just now. Please try again.", true),
      );
      const askAgain = vi.spyOn(client, "askAgain").mockResolvedValue(asking);
      renderWith(client);
      await chooseStudent();
      fireEvent.click(await screen.findByRole("button", { name: "Start the interview" }));
      const retry = await screen.findByRole("button", { name: "Try again" });
      expect(screen.queryByRole("button", { name: "Start the interview" })).toBeNull();
      expect(screen.queryByText("Choose a PDF")).toBeNull();
      fireEvent.click(retry);
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(askAgain).toHaveBeenCalledTimes(1);
    });

    it("when an earlier Start already got through, opens that interview instead of refusing", async () => {
      const client = fake();
      vi.spyOn(client, "start").mockRejectedValueOnce(
        new InterviewError("You’ve already started your interview.", false, true),
      );
      vi.spyOn(client, "current").mockResolvedValueOnce(null).mockResolvedValue(asking);
      renderWith(client);
      await chooseStudent();
      fireEvent.click(await screen.findByRole("button", { name: "Start the interview" }));
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/already started/);
    });

    it("turns down a résumé over the size limit in a plain sentence", async () => {
      renderWith(fake());
      await skipIntro();
      const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf", { type: "application/pdf" });
      fireEvent.change(screen.getByLabelText("Choose a PDF"), { target: { files: [big] } });
      expect(screen.getByText(/over 5 MB/)).toBeTruthy();
      expect(screen.queryByText("big.pdf")).toBeNull();
    });
  });

  describe("answering", () => {
    it("hides Speak where the browser has no speech recognition", async () => {
      renderWith(at(asking));
      await screen.findByLabelText("Your answer");
      expect(screen.queryByRole("button", { name: /Speak/ })).toBeNull();
    });

    it("offers no way out early, however many answers, and never counts", async () => {
      const client = fake();
      await client.start(null);
      renderWith(client);
      await screen.findByLabelText("Your answer");
      for (let i = 0; i < 10; i++) await answer(`Answer ${i}`);
      expect(screen.queryByRole("button", { name: /I’ve said enough|show me my book/ })).toBeNull();
      expect(document.body.textContent).not.toMatch(/\b10\b/);
    }, 20_000);

    it("asks on a plain page: the question as words and the answer card, with no progress line or way out", async () => {
      renderWith(at({ ...asking, phase: "dig", canFinish: true, nearlyDone: true }));
      await screen.findByLabelText("Your answer");
      // LibDesktop: no band and no step names on the question screen.
      expect(screen.queryByRole("list", { name: "Where we are" })).toBeNull();
      expect(screen.getByText("Question")).toBeTruthy();
      expect(screen.getByRole("heading", { level: 1, name: asking.question })).toBeTruthy();
      expect(screen.queryByText("Most of the way there.")).toBeNull();
      expect(screen.queryByRole("button", { name: /I’ve said enough|show me my book/ })).toBeNull();
    });

    it("rests after 15 seconds alone only over an empty box", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      renderWith(at(asking));
      await screen.findByLabelText("Your answer");
      const mark = () => document.querySelector(".iv-qmark svg")?.getAttribute("data-expression");
      // Words waiting in the box: the member is still at it (UI Design, 2026-12-08).
      await type("Still thinking about the fryer");
      await act(() => vi.advanceTimersByTimeAsync(16_000));
      expect(mark()).not.toBe("rest");
      await type("");
      await act(() => vi.advanceTimersByTimeAsync(16_000));
      expect(mark()).toBe("rest");
    });

    it("adding to a book, stopping with words in the field sends them, never drops them", async () => {
      const client = at({ ...asking, round: "adding", canFinish: true });
      const finish = vi.spyOn(client, "finish").mockResolvedValue(asking);
      renderWith(client);
      await screen.findByRole("button", { name: "That’s enough. Write the changes" });
      await type("My last thought");
      fireEvent.click(screen.getByRole("button", { name: "Send this, then write the changes" }));
      expect(finish).toHaveBeenCalledWith("me", "My last thought");
    });

    it("adding to a book, a failed end says so under the answer, keeps the words, and a second press tries again", async () => {
      const client = at({ ...asking, round: "adding", canFinish: true });
      const finish = vi
        .spyOn(client, "finish")
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValue(asking);
      renderWith(client);
      await type("One more thing");
      fireEvent.click(await screen.findByRole("button", { name: "Send this, then write the changes" }));
      expect((await screen.findByRole("alert")).textContent).toContain(
        "I couldn’t write the changes. Your answers are kept.",
      );
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(answerOf(screen.getByLabelText("Your answer"))).toBe("One more thing");
      fireEvent.click(screen.getByRole("button", { name: "Send this, then write the changes" }));
      await waitFor(() => expect(finish).toHaveBeenCalledTimes(2));
    });

    it("asks for more, with the question still there, when a draft found too little", async () => {
      renderWith(at({ ...asking, needsMore: true }));
      expect(await screen.findByText(/I need a little more before I can write your book/)).toBeTruthy();
      expect(screen.getByText(asking.question)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });

    it("blocks an answer past the limit without losing it", async () => {
      renderWith(at(asking));
      const long = "x".repeat(5001);
      await type(long);
      expect(screen.getByText(/longer than I can take in one go/)).toBeTruthy();
      const send = screen.getByRole("button", { name: "Send answer" }) as HTMLButtonElement;
      expect(send.disabled).toBe(true);
      expect(answerOf(screen.getByLabelText("Your answer"))).toBe(long);
    });

    it("sends with Ctrl or Cmd and Enter", async () => {
      const client = at(asking);
      const send = vi.spyOn(client, "answer").mockResolvedValue(asking);
      renderWith(client);
      await type("My answer");
      fireEvent.keyDown(screen.getByLabelText("Your answer"), { key: "Enter", ctrlKey: true });
      expect(send).toHaveBeenCalledWith("me", "My answer");
    });

    it("keeps each member's drafts apart, and sign-out can clear them", () => {
      const first = draftKeyFor("member-1", "Same question?");
      const second = draftKeyFor("member-2", "Same question?");
      expect(first).not.toBe(second);
      localStorage.setItem(first, "Private words");
      localStorage.setItem("something-else", "Stays");
      clearAllDrafts();
      expect(localStorage.getItem(first)).toBeNull();
      expect(localStorage.getItem("something-else")).toBe("Stays");
    });
  });

  describe("Skip", () => {
    it("goes to the next question with nothing marking it", async () => {
      const client = fake();
      await client.start(null);
      const send = vi.spyOn(client, "answer");
      renderWith(client);
      const first = (await screen.findByText(/spent years getting good at/)).textContent ?? "";
      fireEvent.click(screen.getByRole("button", { name: "Skip" }));
      await waitFor(() => expect(screen.queryByText(first)).toBeNull());
      await settled();
      expect(send).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/skipped/i);
    });

    it("is there only while the field is empty, so it can't cost a typed answer", async () => {
      renderWith(at(asking));
      await type("Half a thought");
      expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
      await type("   ");
      expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy();
    });

    it("doesn't count toward the way out", async () => {
      const client = fake();
      await client.start(null);
      renderWith(client);
      await screen.findByLabelText("Your answer");
      for (let i = 0; i < 10; i++) {
        fireEvent.click(screen.getByRole("button", { name: "Skip" }));
        await settled();
        await screen.findByRole("button", { name: "Skip" });
      }
      expect(screen.queryByRole("button", { name: /I’ve said enough/ })).toBeNull();
    });
  });

  describe("Shape", () => {
    it("is an ordinary question, with nothing played back to confirm", async () => {
      const question = "What do the two offers have in common, if anything?";
      const client = at({ ...asking, phase: "shape", question });
      const send = vi.spyOn(client, "answer");
      renderWith(client);
      await screen.findByText(question);
      expect(screen.queryByRole("button", { name: "Yes, that’s me" })).toBeNull();
      await type("Both paid more than they taught");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(send).toHaveBeenCalledWith("me", "Both paid more than they taught");
    });
  });

  describe("when something fails", () => {
    const stuck = new InterviewError("The Librarian couldn’t answer just now. Please try again.", true);

    it("after a saved answer, says so and asks for the next question instead of resending", async () => {
      const client = at(asking);
      const send = vi.spyOn(client, "answer").mockRejectedValueOnce(stuck);
      const askAgain = vi
        .spyOn(client, "askAgain")
        .mockResolvedValue({ ...asking, question: "The next question?" });
      renderWith(client);
      await type("An answer");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(
        await screen.findByText(/Your answer is saved. The next question didn’t come through/),
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Send answer" })).toBeNull();
      expect(localStorage.getItem(draftKeyFor("anon", asking.question))).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Ask me the next question" }));
      expect(await screen.findByText("The next question?")).toBeTruthy();
      expect(askAgain).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledTimes(1);
    });

    const next = { ...asking, question: "The next question?" };
    const stale = (alreadySaved: boolean) =>
      new InterviewError("That isn’t the question waiting.", false, true, alreadySaved);
    const moved = (error: InterviewError) => {
      const client = fake();
      vi.spyOn(client, "current").mockResolvedValueOnce(asking).mockResolvedValue(next);
      vi.spyOn(client, "answer").mockRejectedValueOnce(error);
      return client;
    };

    it("a refused resend moves to the current question and says the answer was saved", async () => {
      renderWith(moved(stale(true)));
      await type("My answer");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(await screen.findByText("The next question?")).toBeTruthy();
      expect(screen.getByText("Your answer was saved.")).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(answerOf(screen.getByLabelText("Your answer"))).toBe("");
      expect(localStorage.getItem(draftKeyFor("anon", asking.question))).toBeNull();
    });

    it("answering a question another screen already answered keeps the words", async () => {
      renderWith(moved(stale(false)));
      await type("My careful answer");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(await screen.findByText("The next question?")).toBeTruthy();
      expect(screen.getByText(/already moved past that question on another screen/)).toBeTruthy();
      expect(screen.queryByText("Your answer was saved.")).toBeNull();
      expect(answerOf(screen.getByLabelText("Your answer"))).toBe("My careful answer");
      expect(localStorage.getItem(draftKeyFor("anon", next.question))).toBe("My careful answer");
    });

    const lost = () => new TypeError("Failed to fetch");

    it("after a lost reply there's no Try again: Send sends what's in the field now", async () => {
      const client = at(asking);
      const send = vi.spyOn(client, "answer").mockRejectedValueOnce(lost()).mockResolvedValue(next);
      renderWith(client);
      await type("Old words");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect((await screen.findByRole("alert")).textContent).toMatch(/Your answer is still here/);
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      await type("New better words");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(await screen.findByText("The next question?")).toBeTruthy();
      expect(send).toHaveBeenLastCalledWith("me", "New better words");
    });

    const arrivedAnyway = () => {
      const client = fake();
      vi.spyOn(client, "current").mockResolvedValueOnce(asking).mockResolvedValue(next);
      const send = vi.spyOn(client, "answer").mockRejectedValueOnce(lost());
      return { client, send };
    };

    it("if the first try did arrive and the words are the same, says it was saved", async () => {
      const { client, send } = arrivedAnyway();
      renderWith(client);
      await type("My answer");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      await screen.findByRole("alert");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(await screen.findByText("The next question?")).toBeTruthy();
      expect(screen.getByText("Your answer was saved.")).toBeTruthy();
      expect(send).toHaveBeenCalledTimes(1);
    });

    it("if the first try did arrive and the words were edited, keeps the edit", async () => {
      const { client, send } = arrivedAnyway();
      renderWith(client);
      await type("Old words");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      await screen.findByRole("alert");
      await type("New better words");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(await screen.findByText("The next question?")).toBeTruthy();
      expect(screen.getByText(/Your first version was saved. Your changes are still here/)).toBeTruthy();
      expect(answerOf(screen.getByLabelText("Your answer"))).toBe("New better words");
      expect(send).toHaveBeenCalledTimes(1);
    });

    it("a repeated question opens with an empty field, thanks to its id", async () => {
      const client = at({ ...asking, questionId: "q1" });
      vi.spyOn(client, "answer").mockResolvedValue({ ...asking, questionId: "q2" });
      renderWith(client);
      await type("My answer");
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      await waitFor(() => expect(answerOf(screen.getByLabelText("Your answer"))).toBe(""));
    });

    it("says so when asking for the next question fails again", async () => {
      const client = at(asking);
      vi.spyOn(client, "skip").mockRejectedValueOnce(stuck);
      vi.spyOn(client, "askAgain").mockRejectedValueOnce(stuck);
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
      fireEvent.click(await screen.findByRole("button", { name: "Ask me the next question" }));
      expect(await screen.findByText("That didn’t work either. Try again in a moment.")).toBeTruthy();
    });

    it("a refused pick of a title shows what's true, not the refusal", async () => {
      const titles = [{ id: "0", title: "A title", why: "Because." }];
      const choosing: InterviewState = { id: "me", stage: "choosing", titles };
      const client = fake();
      vi.spyOn(client, "current").mockResolvedValueOnce(choosing).mockResolvedValue(reviewing());
      vi.spyOn(client, "chooseTitle").mockRejectedValueOnce(
        new InterviewError("You already have a book.", false, true),
      );
      stillMotion();
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Open my book" }));
      expect(await screen.findByRole("heading", { name: bookWith(null).title })).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/already have a book/);
    });

    it("a 409 where nothing has moved still says why", async () => {
      const client = at(reviewing("Blurb.", 4));
      vi.spyOn(client, "putOnShelf").mockRejectedValueOnce(
        new InterviewError("A book needs at least 3 chapters.", false, true),
      );
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Put it on the shelf" }));
      expect((await screen.findByRole("alert")).textContent).toMatch(/at least 3 chapters/);
    });

    it("waits and looks again when the book is being written after a refresh", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const client = fake();
      const drafting: InterviewState = { id: "me", stage: "drafting", about: "book" };
      vi.spyOn(client, "current").mockResolvedValueOnce(drafting).mockResolvedValue(reviewing());
      renderWith(client);
      expect(await screen.findByText("The Librarian is writing your book…")).toBeTruthy();
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(screen.getByRole("heading", { name: bookWith(null).title })).toBeTruthy();
    });

    it("when writing failed twice, offers the same step again", async () => {
      const client = at({ id: "me", stage: "drafting", about: "book", failed: true, retryTitle: "2" });
      const retry = vi.spyOn(client, "retryDrafting").mockResolvedValue(reviewing());
      renderWith(client);
      expect(await screen.findByText("I couldn’t finish writing your book.")).toBeTruthy();
      expect(screen.getByText("Everything you’ve said is saved.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(retry).toHaveBeenCalledWith("book", "2");
      expect(await screen.findByRole("heading", { name: bookWith(null).title })).toBeTruthy();
    });

    it("at the limit with too little, the Librarian says so in the question's place, and it's never a dead end", async () => {
      const client = at({ id: "me", stage: "notEnough" });
      const ask = vi.spyOn(client, "askAgain").mockResolvedValue({ ...asking, needsMore: true });
      renderWith(client);
      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "I need a few more moments, in your own words, before I can write your book.",
        }),
      ).toBeTruthy();
      expect(screen.getByText("The interview")).toBeTruthy();
      expect(screen.queryByLabelText("Your answer")).toBeNull();
      expect(screen.queryByText(/saved/)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Keep answering" }));
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(ask).toHaveBeenCalledTimes(1);
      // The limit has just said it needs more: the question doesn't say it again.
      expect(screen.queryByText(/I need a little more/)).toBeNull();
      // And the count stops: the eyebrow stays "The interview".
      expect(screen.getByText("The interview")).toBeTruthy();
      expect(screen.queryByText(/^Question/)).toBeNull();
    });

    it("with the Librarian away mid-interview, dozes in the question's place and keeps nothing waiting", async () => {
      const client = fake();
      vi.spyOn(client, "current").mockRejectedValue(new AwayError(60_000));
      renderWith(client);
      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "I’ve stepped away for a little while. Everything you’ve said is kept.",
        }),
      ).toBeTruthy();
      expect(screen.getByText("The interview")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Browse the shelf" }).getAttribute("href")).toBe("/");
      expect(screen.queryByLabelText("Your answer")).toBeNull();
      // One pair of spectacles: the dozing one, none beside the line.
      expect(document.querySelectorAll("svg[data-expression]")).toHaveLength(1);
      expect(document.querySelector("svg[data-expression]")?.getAttribute("data-expression")).toBe("rest");
    });

    it("when the Librarian is back, the interview carries on where it was, with nothing to press", async () => {
      stillMotion();
      // /status says they're back; every other read through the API is left alone.
      const read = api.GET;
      vi.spyOn(api, "GET").mockImplementation(((path: string, ...rest: unknown[]) =>
        path === "/status"
          ? Promise.resolve({ data: { librarian: "ok" }, response: new Response(null, { status: 200 }) })
          : (read as (...args: unknown[]) => unknown)(path, ...rest)) as never);
      const client = fake();
      vi.spyOn(client, "current").mockRejectedValueOnce(new AwayError(10)).mockResolvedValue(asking);
      renderWith(client);
      expect(await screen.findByText(/I’ve stepped away for a little while/)).toBeTruthy();
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(screen.queryByText(/I’ve stepped away/)).toBeNull();
      expect(screen.getByLabelText("Your answer")).toBeTruthy();
    });

    it("when an answer finds the Librarian away, the next question waits in place", async () => {
      const client = at(asking);
      vi.spyOn(client, "answer").mockRejectedValue(new AwayError(null));
      renderWith(client);
      await type("I keep the spare keys for the whole floor.");
      // Long enough for the words to be kept as a draft.
      await waitFor(() =>
        expect(Object.keys(localStorage).some((key) => key.startsWith("trove_interview_draft:"))).toBe(true),
      );
      fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
      expect(await screen.findByText(/I’ve stepped away for a little while/)).toBeTruthy();
      // The answer was saved before they went: no draft of it is left to come back after a refresh.
      expect(Object.keys(localStorage).filter((key) => key.startsWith("trove_interview_draft:"))).toEqual([]);
    });

    it("writing that waits for the Librarian is the sitewide away page, under the site's header", async () => {
      const client = at({ id: "me", stage: "drafting", about: "book", away: true });
      renderWith(client);
      expect(await screen.findByText("The Librarian is away")).toBeTruthy();
      expect(
        screen.getByRole("heading", { level: 1, name: "I’ve stepped away from my desk for a little while." }),
      ).toBeTruthy();
      expect(screen.getByRole("link", { name: "Your checkouts" })).toBeTruthy();
    });

    it("after a skip, doesn't claim an answer was saved", async () => {
      const client = at(asking);
      vi.spyOn(client, "skip").mockRejectedValueOnce(stuck);
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
      expect(await screen.findByText(/The next question didn’t come through/)).toBeTruthy();
      expect(screen.queryByText(/Your answer is saved/)).toBeNull();
    });

    it("on a developer's machine, says why the interview couldn't be loaded", async () => {
      vi.stubEnv("DEV", true);
      const client = fake();
      vi.spyOn(client, "current").mockRejectedValueOnce(
        new InterviewError("AI_MODE=scripted only runs on a trove_dev database, not alvisa."),
      );
      renderWith(client);
      expect(await screen.findByText(/only runs on a trove_dev database/)).toBeTruthy();
      vi.unstubAllEnvs();
    });

    it("never shows a member the reason behind a failed load", async () => {
      vi.stubEnv("DEV", false);
      const client = fake();
      vi.spyOn(client, "current").mockRejectedValueOnce(new InterviewError("database connection failed"));
      renderWith(client);
      expect(await screen.findByText(/Nothing you’ve said is lost/)).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/database connection failed/);
      vi.unstubAllEnvs();
    });

    it("when the interview can't be loaded, offers Try again rather than the start screen", async () => {
      const client = fake();
      vi.spyOn(client, "current")
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce(null);
      renderWith(client);
      expect(await screen.findByText(/Nothing you’ve said is lost/)).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/Failed to fetch/);
      expect(screen.queryByRole("button", { name: "Start the interview" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await skipIntro();
      expect(await screen.findByRole("button", { name: "Start the interview" })).toBeTruthy();
    });
  });

  describe("waiting", () => {
    // The clock is the test's alone from the press on. A clock that also ran with real time (shouldAdvanceTime) let a
    // busy machine carry a wait past the line it tests, and the waiting lines showed early under the full suite.
    async function pressSkip() {
      const skip = await screen.findByRole("button", { name: "Skip" });
      vi.useFakeTimers();
      fireEvent.click(skip);
    }

    it("shows no waiting line for a reply that comes back at once", async () => {
      const client = at(asking);
      let reply: (state: InterviewState) => void = () => undefined;
      vi.spyOn(client, "skip").mockReturnValue(new Promise((done) => (reply = done)));
      renderWith(client);
      await pressSkip();
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(screen.queryByText("The Librarian is thinking…")).toBeNull();
      expect(screen.getByRole("heading", { name: asking.question })).toBeTruthy();
      await act(async () => reply({ ...asking, question: "The next question?" }));
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(screen.getByText("The next question?")).toBeTruthy();
    });

    it("sends once on a double press", async () => {
      const client = at(asking);
      const skip = vi.spyOn(client, "skip").mockReturnValue(new Promise(() => {}));
      renderWith(client);
      const button = await screen.findByRole("button", { name: "Skip" });
      fireEvent.click(button);
      fireEvent.click(button);
      expect(skip).toHaveBeenCalledTimes(1);
    });

    it("says it's still working once a wait runs long", async () => {
      const client = at(asking);
      vi.spyOn(client, "skip").mockReturnValue(new Promise(() => {}));
      renderWith(client);
      await pressSkip();
      await act(() => vi.advanceTimersByTimeAsync(9_000));
      expect(screen.queryByText(/Still working/)).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(2_000));
      expect(screen.getByText("Still working. Your answers are saved.")).toBeTruthy();
      await act(() => vi.advanceTimersByTimeAsync(110_000));
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.queryByText(/Still working/)).toBeNull();
    });
  });

  describe("focus", () => {
    const next = { ...asking, question: "The next question?" };

    it("puts a keyboard user straight into the field on a new question", async () => {
      stubHover(true);
      const client = at(asking);
      vi.spyOn(client, "skip").mockResolvedValue(next);
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
      await screen.findByText("The next question?");
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Your answer")));
    });

    it("on a phone, goes to the question rather than opening the keyboard over it", async () => {
      stubHover(false);
      const client = at(asking);
      vi.spyOn(client, "skip").mockResolvedValue(next);
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
      // The new question types in; the keyboard waits at its heading.
      const question = await screen.findByRole("heading", { name: "The next question?" });
      await waitFor(() => expect(document.activeElement).toBe(question));
    });

    it("starts a new question at the top of the page", async () => {
      const client = at(asking);
      vi.spyOn(client, "skip").mockResolvedValue(next);
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
      document.documentElement.scrollTop = 400;
      await screen.findByText("The next question?");
      await waitFor(() => expect(document.documentElement.scrollTop).toBe(0));
    });
  });

  describe("coming back", () => {
    const returning = { ...asking, hasAnswers: true, lastTopic: "the machining schedule" };

    it("welcomes a member back after time away, with one way forward", async () => {
      renderWith(at(returning));
      expect(await screen.findByRole("heading", { name: "Welcome back." })).toBeTruthy();
      expect(screen.getByText("Last time you were telling me about the machining schedule.")).toBeTruthy();
      expect(screen.queryByText(/so far is saved/)).toBeNull();
      // A return: hello in place, never the first visit's entrance.
      expect(document.querySelector(".wl-mark svg")?.getAttribute("data-expression")).toBe("hello");
      expect(document.querySelector(".iv-welcome[data-entrance]")).toBeNull();
      expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Back to the question",
      ]);
      fireEvent.click(screen.getByRole("button", { name: "Back to the question" }));
      expect(await screen.findByText(asking.question)).toBeTruthy();
    });

    it("leaves out where they left off when there's no topic yet", async () => {
      renderWith(at({ ...returning, lastTopic: null }));
      expect(await screen.findByRole("heading", { name: "Welcome back." })).toBeTruthy();
      expect(screen.queryByText(/Last time you were telling me/)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Back to the question" }));
      expect(await screen.findByText(asking.question)).toBeTruthy();
    });

    it("doesn't on a refresh moments later", async () => {
      localStorage.setItem("trove_interview_seen:anon", String(Date.now() - 60_000));
      renderWith(at(returning));
      expect(await screen.findByText(asking.question)).toBeTruthy();
      expect(screen.queryByText(/Welcome back/)).toBeNull();
    });

    it("does once more than an hour has passed", async () => {
      localStorage.setItem("trove_interview_seen:anon", String(Date.now() - 2 * 60 * 60 * 1000));
      renderWith(at(returning));
      expect(await screen.findByText(/Welcome back/)).toBeTruthy();
    });
  });

  describe("the title reveal", () => {
    const titles = [{ id: "0", title: "Finding the Step That Went Wrong", why: "You fix schedules." }];

    it("signs the title choices with the member's full name", async () => {
      session.set();
      vi.spyOn(api, "GET").mockResolvedValue({
        data: {
          id: "u1",
          first_name: "Alexandra",
          last_name: "Okonkwo-Brennan",
          full_name: "Alexandra Okonkwo-Brennan",
          email: "a@example.com",
          created_at: "2026-11-07T00:00:00Z",
        },
        response: new Response(null, { status: 200 }),
      } as never);
      renderWith(at({ id: "me", stage: "choosing", titles }));
      expect(await screen.findAllByText("Alexandra Okonkwo-Brennan")).not.toHaveLength(0);
    });

    it("shows one book, the lead title chosen, the way to the studio, and Open my book", async () => {
      stillMotion();
      const three = [
        ...titles,
        { id: "1", title: "Second Title", why: "." },
        { id: "2", title: "Third Title", why: "." },
      ];
      renderWith(at({ id: "me", stage: "choosing", titles: three }));
      expect(await screen.findByRole("heading", { name: "Here is your book." })).toBeTruthy();
      const lead = screen.getByRole("radio", { name: titles[0]?.title }) as HTMLInputElement;
      expect(lead.checked).toBe(true);
      fireEvent.click(screen.getByRole("radio", { name: "Second Title" }));
      expect((screen.getByRole("radio", { name: "Second Title" }) as HTMLInputElement).checked).toBe(true);
      expect(document.querySelector(".b3 .b3-lettering:not([data-out]) .book-title")?.textContent).toBe(
        "Second Title",
      );
      expect(screen.queryByRole("link", { name: "Leave for now" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Leave for now" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /Edit design/ }));
      expect(await screen.findByRole("heading", { name: "Design studio" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Back to your book" }));
      expect(await screen.findByRole("button", { name: "Open my book" })).toBeTruthy();
    });

    it("keeps its first cover in the browser, so a new tab shows the same one", async () => {
      stillMotion();
      localStorage.clear();
      const stored = () =>
        Object.keys(localStorage)
          .filter((key) => key.startsWith("trove_reveal:"))
          .map((key) => (JSON.parse(localStorage.getItem(key) ?? "{}") as { design?: string }).design);
      const first = renderWith(at({ id: "me", stage: "choosing", titles }));
      await screen.findByRole("heading", { name: "Here is your book." });
      const drawn = stored();
      expect(drawn).toHaveLength(1);
      first.unmount();
      sessionStorage.clear();
      renderWith(at({ id: "me", stage: "choosing", titles }));
      await screen.findByRole("heading", { name: "Here is your book." });
      expect(stored()).toEqual(drawn);
    });

    it("takes a title of the member's own: the cover follows, and an empty one falls back", async () => {
      stillMotion();
      sessionStorage.clear();
      localStorage.clear();
      const client = at({ id: "own", stage: "choosing", titles });
      const choose = vi.spyOn(client, "chooseTitle").mockResolvedValue(reviewing());
      renderWith(client);
      const field = await screen.findByLabelText("My own title");
      fireEvent.focus(field);
      expect((screen.getByRole("radio", { name: "Use my own title" }) as HTMLInputElement).checked).toBe(
        true,
      );
      // Nothing typed yet: the cover keeps the title chosen before.
      expect(document.querySelector(".b3 .b3-lettering:not([data-out]) .book-title")?.textContent).toBe(
        titles[0]?.title,
      );
      fireEvent.change(field, { target: { value: "Notes From the Fry Stand" } });
      expect(document.querySelector(".b3 .b3-lettering:not([data-out]) .book-title")?.textContent).toBe(
        "Notes From the Fry Stand",
      );
      fireEvent.click(screen.getByRole("button", { name: "Open my book" }));
      await waitFor(() =>
        expect(choose).toHaveBeenCalledWith("own", "0", expect.any(String), "Notes From the Fry Stand"),
      );
    });

    it("moves the tick back to the title before when the member's own is left empty", async () => {
      stillMotion();
      sessionStorage.clear();
      localStorage.clear();
      renderWith(at({ id: "own", stage: "choosing", titles }));
      const field = await screen.findByLabelText("My own title");
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value: "Notes" } });
      // Typed, the title changes at once rather than crossfading under every key.
      expect(document.querySelectorAll(".b3 .book-title")).toHaveLength(1);
      fireEvent.change(field, { target: { value: "" } });
      fireEvent.blur(field);
      expect((screen.getByRole("radio", { name: titles[0]?.title ?? "" }) as HTMLInputElement).checked).toBe(
        true,
      );
      expect(document.querySelector(".b3 .b3-lettering:not([data-out]) .book-title")?.textContent).toBe(
        titles[0]?.title,
      );
    });

    it("sends the chosen title with the design the book wears", async () => {
      stillMotion();
      const client = at({ id: "me", stage: "choosing", titles });
      const choose = vi.spyOn(client, "chooseTitle").mockResolvedValue(reviewing());
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: /Edit design/ }));
      const next = await screen.findByRole("button", { name: BOOK_ARTS[3]?.name });
      fireEvent.click(next);
      fireEvent.click(screen.getByRole("button", { name: "Use this design" }));
      fireEvent.click(await screen.findByRole("button", { name: "Open my book" }));
      await waitFor(() => expect(choose).toHaveBeenCalledWith("me", "0", BOOK_ARTS[3]?.id));
    });

    it("waits for the three titles with no waiting line, only the closing line when there is one", async () => {
      renderWith(at({ id: "me", stage: "drafting", about: "titles", failed: false }));
      await waitFor(() => expect(document.querySelector(".end-act[aria-busy='true']")).toBeTruthy());
      expect(screen.queryByText(/The Librarian is/)).toBeNull();
      expect(document.querySelector(".iv-line")).toBeNull();
    });

    it("holds on its cover while the inside is written: the titles grey out and the button stays pressed", async () => {
      stillMotion();
      const client = at({ id: "me", stage: "choosing", titles });
      vi.spyOn(client, "chooseTitle").mockReturnValue(new Promise(() => undefined));
      renderWith(client);
      const open = await screen.findByRole("button", { name: "Open my book" });
      fireEvent.click(open);
      expect(await screen.findByRole("heading", { name: /finishing your book/ })).toBeTruthy();
      expect(open.getAttribute("aria-busy")).toBe("true");
      expect(screen.getByRole("radio", { name: titles[0]?.title }).matches(":disabled")).toBe(true);
    });

    it("with the inside already written, opens at once: no hold, and a second press sends nothing", async () => {
      stillMotion();
      const client = at({ id: "me", stage: "choosing", titles, insideReady: true });
      const choose = vi.spyOn(client, "chooseTitle").mockReturnValue(new Promise(() => undefined));
      renderWith(client);
      const open = await screen.findByRole("button", { name: "Open my book" });
      fireEvent.click(open);
      fireEvent.click(open);
      expect(screen.queryByRole("heading", { name: /finishing your book/ })).toBeNull();
      expect(open.hasAttribute("data-waiting")).toBe(false);
      expect(screen.getByRole("radio", { name: titles[0]?.title }).matches(":disabled")).toBe(false);
      expect(choose).toHaveBeenCalledTimes(1);
    });
  });

  describe("the book opens after the pick", () => {
    it("opens the chosen book on review, once", async () => {
      stillMotion();
      const titles = [{ id: "0", title: bookWith(null).title, why: "Because." }];
      const client = at({ id: "me", stage: "choosing", titles });
      vi.spyOn(client, "chooseTitle").mockResolvedValue(reviewing());
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "Open my book" }));
      expect(await screen.findByRole("heading", { name: bookWith(null).title })).toBeTruthy();
      expect(document.querySelector(".rv-open[data-opening]")).toBeTruthy();
      await waitFor(() => expect(document.querySelector(".rv-open[data-opening]")).toBeNull(), {
        timeout: 2000,
      });
    });

    it("never opens a book that was already open after a reload", async () => {
      renderWith(at(reviewing()));
      await screen.findByRole("heading", { name: bookWith(null).title });
      expect(document.querySelector(".rv-open[data-opening]")).toBeNull();
    });
  });

  describe("reviewing the book", () => {
    async function openChapter(index: number) {
      fireEvent.click(await screen.findByRole("button", { name: new RegExp(CHAPTER_TITLES[index] ?? "") }));
    }
    const edit_ = async () => fireEvent.click(await screen.findByRole("button", { name: "Edit" }));

    it("is My book's book, read until Edit is pressed, with no back cover", async () => {
      renderWith(at(reviewing()));
      expect(await screen.findByRole("heading", { name: bookWith(null).title })).toBeTruthy();
      // No line above the book (StartRevealOne frame 5): only a heading for screen readers.
      expect(screen.getByRole("heading", { level: 1, name: "Your book" })).toBeTruthy();
      for (const title of CHAPTER_TITLES)
        expect(screen.getByRole("button", { name: new RegExp(title) })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Back cover" })).toBeNull();
      expect(screen.queryByLabelText("Title")).toBeNull();
      await edit_();
      expect(screen.getByLabelText("Title")).toBeTruthy();
      expect(screen.getByLabelText("Summary")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Done" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("saves the title as the member types it", async () => {
      const client = at(reviewing());
      const edit = vi.spyOn(client, "editBook").mockResolvedValue({
        ...bookWith("I fix schedules that slipped."),
        title: "My Own Title",
        canUndo: false,
        status: "draft",
      });
      renderWith(client);
      await edit_();
      const title = screen.getByLabelText("Title");
      fireEvent.focus(title);
      fireEvent.change(title, { target: { value: "My Own Title" } });
      fireEvent.blur(title);
      await waitFor(() => expect(edit).toHaveBeenCalledWith({ title: "My Own Title" }));
    });

    it("opens a chapter to its title and text, and saves its words", async () => {
      const client = at(reviewing());
      const edit = vi.spyOn(client, "editChapter").mockResolvedValue({
        ...bookWith("I fix schedules that slipped."),
        chapters: bookWith(null).chapters.map((chapter, index) =>
          index === 0 ? { ...chapter, text: "In my own words." } : chapter,
        ),
        canUndo: false,
        status: "draft",
      });
      renderWith(client);
      await edit_();
      await openChapter(0);
      const text = screen.getByLabelText("Chapter 1 text");
      fireEvent.focus(text);
      fireEvent.change(text, { target: { value: "In my own words." } });
      fireEvent.blur(text);
      await waitFor(() => expect(edit).toHaveBeenCalledWith("0", { text: "In my own words." }));
      expect(screen.getByLabelText("Chapter 1 title")).toBeTruthy();
    });

    it("an edit refused while changes wait keeps the words and says why", async () => {
      const client = at(reviewing());
      vi.spyOn(client, "editBook").mockRejectedValue(
        new InterviewError("Decide on the waiting changes first.", false, true),
      );
      renderWith(client);
      await edit_();
      const summary = screen.getByLabelText("Summary");
      fireEvent.focus(summary);
      fireEvent.change(summary, { target: { value: "My summary" } });
      fireEvent.blur(summary);
      expect((await screen.findByRole("alert")).textContent).toMatch(/waiting changes/);
      expect((screen.getByLabelText("Summary") as HTMLTextAreaElement).value).toBe("My summary");
    });

    it("says so when a removal rewrote the summary", async () => {
      const client = at(reviewing("The old blurb."));
      vi.spyOn(client, "removeChapter").mockResolvedValue(reviewing("The shorter blurb.", 3));
      renderWith(client);
      const title = CHAPTER_TITLES[0] ?? "";
      await edit_();
      await openChapter(0);
      fireEvent.click(screen.getByRole("button", { name: "Remove this chapter" }));
      fireEvent.click(screen.getByRole("button", { name: `Remove ${title}` }));
      expect(await screen.findByText("Summary rewritten to match.")).toBeTruthy();
    });

    it("goes back to the other titles, and changing one changes only the title", async () => {
      const client = at(reviewing());
      vi.spyOn(client, "otherTitles").mockResolvedValue([
        { id: "0", title: bookWith(null).title, why: "The one you have." },
        { id: "1", title: "Another Title", why: "Because." },
      ]);
      const change = vi.spyOn(client, "changeTitle").mockResolvedValue({
        id: "me",
        stage: "reviewing",
        book: { ...bookWith(null), title: "Another Title" },
      });
      renderWith(client);
      fireEvent.click(await screen.findByRole("button", { name: "See the other titles" }));
      expect(await screen.findByRole("button", { name: /Another Title/ })).toBeTruthy();
      // One inside under every title (Josef, 2026-12-07): nothing is rewritten, so nothing warns that it is.
      expect(screen.queryByText(/rewrites/)).toBeNull();
      expect(screen.queryByText("The one you have.")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /Another Title/ }));
      expect(await screen.findByRole("heading", { name: "Another Title" })).toBeTruthy();
      expect(change).toHaveBeenCalledWith("me", "1");
    });

    it("asks on the chapter's page before removing it", async () => {
      const client = at(reviewing());
      const remove = vi.spyOn(client, "removeChapter").mockResolvedValue(reviewing("Blurb.", 3));
      renderWith(client);
      const title = CHAPTER_TITLES[0] ?? "";
      await edit_();
      await openChapter(0);
      fireEvent.click(screen.getByRole("button", { name: "Remove this chapter" }));
      expect(remove).not.toHaveBeenCalled();
      expect(screen.getByText("Remove this chapter?")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
      expect(screen.queryByText("Remove this chapter?")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Remove this chapter" }));
      fireEvent.click(screen.getByRole("button", { name: `Remove ${title}` }));
      await waitFor(() => expect(remove).toHaveBeenCalledWith("me", "0"));
    });

    it("at three chapters, a chapter's page has no Remove", async () => {
      renderWith(at(reviewing("Blurb.", 3)));
      await edit_();
      await openChapter(0);
      expect(screen.getByLabelText("Chapter 1 text")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
    });
  });

  /** The interview at /interview, with where the app went next. */
  function renderRouted(client: InterviewClient) {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/interview"]}>
          <Routes>
            <Route path="/interview" element={<InterviewPage client={client} />} />
            <Route path="*" element={<WhereNow />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
  }

  // Put it on the shelf has no screen of its own (Josef, 2026-12-10): the member simply ends up in the library.
  it("puts the book on the shelf and goes to the library, with no done screen", async () => {
    stillMotion();
    const client = at(reviewing());
    const shelve = vi.spyOn(client, "putOnShelf").mockResolvedValue({
      id: "me",
      stage: "done",
      book: bookWith("I fix schedules."),
    });
    renderRouted(client);
    fireEvent.click(await screen.findByRole("button", { name: "Put it on the shelf" }));
    expect((await screen.findByTestId("where")).textContent).toBe("/");
    expect(shelve).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Your book is on the shelf.")).toBeNull();
    // The copies laid over the page for the dissolve are gone once it's over.
    await waitFor(() => expect(document.querySelector(".shelve-away")).toBeNull());
  });

  it("stays off the shelf while an edit can't be saved, and shelves once it has", async () => {
    stillMotion();
    const client = at(reviewing());
    const shelve = vi.spyOn(client, "putOnShelf").mockResolvedValue({
      id: "me",
      stage: "done",
      book: bookWith("I fix schedules."),
    });
    const edit = vi.spyOn(client, "editBook").mockRejectedValue(new InterviewError("That didn’t save."));
    renderRouted(client);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const summary = screen.getByLabelText("Summary");
    fireEvent.change(summary, { target: { value: "My last words." } });
    fireEvent.blur(summary);
    fireEvent.click(screen.getByRole("button", { name: "Put it on the shelf" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/didn’t save/);
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(2));
    expect(shelve).not.toHaveBeenCalled();

    edit.mockResolvedValue(bookWith("My last words.") as never);
    fireEvent.click(screen.getByRole("button", { name: "Put it on the shelf" }));
    await waitFor(() => expect(shelve).toHaveBeenCalledTimes(1));
  });

  it("a failed save whose field has gone holds up the shelf once, with its message", async () => {
    stillMotion();
    const client = at(reviewing());
    const shelve = vi.spyOn(client, "putOnShelf").mockResolvedValue({
      id: "me",
      stage: "done",
      book: bookWith("I fix schedules."),
    });
    vi.spyOn(client, "editBook").mockRejectedValue(new InterviewError("That didn’t save."));
    renderRouted(client);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "My last words." } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Put it on the shelf" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/didn’t save/);
    expect(shelve).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Put it on the shelf" }));
    await waitFor(() => expect(shelve).toHaveBeenCalledTimes(1));
  });

  it("after the own-book gate, goes back to that checkout instead", async () => {
    stillMotion();
    setJoinReturn({ kind: "checkout", bookId: "book-ingrid" });
    const client = at(reviewing());
    vi.spyOn(client, "putOnShelf").mockResolvedValue({
      id: "me",
      stage: "done",
      book: bookWith("I fix schedules."),
    });
    renderRouted(client);
    fireEvent.click(await screen.findByRole("button", { name: "Put it on the shelf" }));
    expect((await screen.findByTestId("where")).textContent).toBe("/checkouts/new/book-ingrid");
    expect(joinReturn()).toBeNull();
  });
});

describe("takesReaction", () => {
  it("lets a mark react after Start's wink, on its way to the first question's tilt", () => {
    expect(takesReaction({ expression: "wink", next: "curious" })).toBe(true);
    expect(takesReaction({ expression: "curious" })).toBe(true);
    expect(takesReaction({ expression: "hello", next: "listen" })).toBe(true);
  });

  it("never cuts a nod, a read or the end's wink short", () => {
    expect(takesReaction({ expression: "nod" })).toBe(false);
    expect(takesReaction({ expression: "wink", next: "read" })).toBe(false);
  });
});
