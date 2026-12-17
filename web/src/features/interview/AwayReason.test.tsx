// Issue #15: under the Librarian's "stepped away" line, a short plain explanation of what went wrong.
// The API contract: the 503 ai_unavailable body has `reason`, and GET /interview has `away_reason`
// ("outage" | "billing" | "auth" | "budget"). Copy isn't pinned: the explanation is whatever text a reason adds.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { api } from "../../api/client";
import { AuthProvider } from "../auth/AuthProvider";
import { clearAllDrafts } from "./AnswerPanel";
import { setAnswer } from "./answerField.testing";
import { apiInterviewClient } from "./apiInterviewClient";
import { InterviewPage } from "./InterviewPage";

type Reason = "outage" | "billing" | "auth" | "budget";

const IN_PLACE = "I’ve stepped away for a little while. Everything you’ve said is kept.";
const FULL_PAGE = "I’ve stepped away from my desk for a little while.";
const INTERNAL =
  /anthropic|api[ _-]?key|\.env|ai_unavailable|\b50\d\b|\b40\d\b|traceback|exception|credit balance|\$\d|^(auth|outage|billing|budget)$/i;

const reply = (status: number, data?: unknown, error?: unknown) =>
  Promise.resolve({ data, error, response: new Response(null, { status }) });

const away = (reason?: string) =>
  reply(503, undefined, {
    // The API's developer wording, which a member must never be shown.
    detail: "AI isn’t set up. Add ANTHROPIC_API_KEY to .env and restart.",
    code: "ai_unavailable",
    ...(reason ? { reason } : {}),
  });

const interview = (over: object) => ({
  stage: "interviewing",
  question: { question_id: "q0", text: "What do people come to you for?", phase: "sweep" },
  has_answers: false,
  can_finish: false,
  ready_for_reveal: false,
  at_limit: false,
  step_status: null,
  revision_status: null,
  away_reason: null,
  titles: null,
  changes: null,
  ...over,
});

function serve(getInterview: () => Promise<unknown>, post: () => Promise<unknown> = () => away()) {
  vi.spyOn(api, "GET").mockImplementation(((path: string) => {
    if (path === "/interview") return getInterview();
    if (path === "/status") return reply(200, { librarian: "away" });
    return reply(404, undefined, { detail: "Not found" });
  }) as never);
  vi.spyOn(api, "POST").mockImplementation(post as never);
}

function open() {
  render(
    <AuthProvider>
      <MemoryRouter>
        <InterviewPage client={apiInterviewClient} saveMemberDetails={async () => undefined} />
      </MemoryRouter>
    </AuthProvider>,
  );
}

type Screen = { heading: HTMLElement; added: Element[]; text: string };

/** The explanation: the plain text under the big line (links, buttons and decoration aside). */
async function shown(line: string): Promise<Screen> {
  const heading = await screen.findByRole("heading", { level: 1, name: line });
  const added = [...(heading.closest("main") ?? document.body).querySelectorAll("*")].filter(
    (element) =>
      !heading.contains(element) &&
      heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING &&
      !element.closest("a, button, nav, header, footer, [aria-hidden='true']") &&
      [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()),
  );
  return { heading, added, text: added.map((element) => element.textContent?.trim()).join(" ") };
}

/** Daniel's path: an answer is sent and the Librarian is away. */
async function answeringAway(reason?: string) {
  serve(
    () => reply(200, interview({})),
    () => away(reason),
  );
  open();
  setAnswer(await screen.findByLabelText("Your answer"), "I keep the spare keys for the whole floor.");
  fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
  return shown(IN_PLACE);
}

async function fresh<T>(run: () => Promise<T>): Promise<T> {
  const result = await run();
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  clearAllDrafts();
  return result;
}

function expectPlainAndUnder({ added, text }: Screen) {
  expect(text.length, "an explanation is shown").toBeGreaterThan(15);
  expect(text.length, "and it's short").toBeLessThan(220);
  expect(text).not.toMatch(/ANTHROPIC|\.env/);
  for (const element of added) {
    expect(element.closest("h1, h2, h3"), "it's smaller text, not a heading").toBeNull();
    expect(element.textContent?.trim()).not.toMatch(INTERNAL);
  }
}

describe("why the Librarian is away", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAllDrafts();
    // Reduced motion: lines that type show whole at once.
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
    }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each<Reason>(["outage", "billing", "auth", "budget"])(
    "explains %s plainly under the friendly line",
    async (reason) => {
      expectPlainAndUnder(await answeringAway(reason));
    },
  );

  it.each<Reason>(["billing", "auth", "budget"])(
    "says %s is for Trove to fix, unlike a short outage",
    async (reason) => {
      const outage = (await fresh(() => answeringAway("outage"))).text;
      const ours = (await answeringAway(reason)).text;
      expect(ours).not.toBe(outage);
      expect(ours).toMatch(/\b(team|our|us|we|we’re|we've|we’ve|Trove)\b/i);
    },
  );

  it("explains it too when the interview opens onto an away Librarian", async () => {
    serve(() => away("billing"));
    open();
    expectPlainAndUnder(await shown(IN_PLACE));
  });

  it("explains it on the full page, when the writing is what's waiting", async () => {
    serve(() =>
      reply(
        200,
        interview({ stage: "drafting", question: null, step_status: "away", away_reason: "billing" }),
      ),
    );
    open();
    expectPlainAndUnder(await shown(FULL_PAGE));
  });

  it("keeps the friendly line, and shows no code word, for a reason it doesn't know", async () => {
    await answeringAway("quantum_flux");
    expect(document.body.textContent).not.toMatch(/quantum_flux|ANTHROPIC|\.env/);
  });
});
