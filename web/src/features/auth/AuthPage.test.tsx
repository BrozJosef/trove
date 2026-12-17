import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";
import { NeedsVerification } from "./AuthProvider";
import { joinReturn, setJoinReturn } from "./joinReturn";

const api = vi.hoisted(() => ({ POST: vi.fn(), GET: vi.fn() }));
const auth = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn() }));

vi.mock("../../api/client", () => ({ api }));
vi.mock("./AuthProvider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./AuthProvider")>()),
  useAuth: () => auth,
}));

function Where() {
  const location = useLocation();
  return (
    <p>
      at {location.pathname}
      {location.search}
    </p>
  );
}

function renderPage(mode: "sign-in" | "sign-up", url: string | { pathname: string; state: unknown } = "/") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="*" element={<AuthPage mode={mode} />} />
        <Route path="/verify" element={<Where />} />
        <Route path="/done" element={<Where />} />
        <Route path="/interview" element={<Where />} />
        <Route path="/checkouts/new/:bookId" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

function fillIn(email: string, tick: string | null = "Alum") {
  if (tick) fireEvent.click(screen.getByLabelText(tick));
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Lee" } });
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "a long test passphrase" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

function linkHref(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("AuthPage", () => {
  it("never sends a plain sign-in to an abandoned join's book, and forgets it", async () => {
    setJoinReturn({ kind: "checkout", bookId: "b1" });
    auth.signIn.mockResolvedValue(undefined);
    renderPage("sign-in", "/sign-in");
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "sam@case.edu" } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "a long test passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(auth.signIn).toHaveBeenCalled());
    expect(screen.queryByText(/at \/checkouts/)).toBeNull();
    expect(joinReturn()).toBeNull();
  });

  it("keeps the button red while signing in, and dims the way across so it can't be followed", async () => {
    auth.signIn.mockReturnValue(new Promise(() => {}));
    renderPage("sign-in", "/sign-in");
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "sam@case.edu" } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "a long test passphrase" } });
    const button = screen.getByRole("button", { name: "Sign in" });
    fireEvent.click(button);
    await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("true"));
    // aria-disabled would draw the button grey; it stays the red button with its dots.
    expect(button.hasAttribute("aria-disabled")).toBe(false);
    const across = screen.getByRole("link", { name: "Create an account" });
    expect(across.hasAttribute("data-off")).toBe(true);
    expect(across.getAttribute("tabindex")).toBe("-1");
    fireEvent.click(across);
    expect(screen.queryByText(/at \/sign-up/)).toBeNull();
  });

  it("forgets a kept return after half an hour", () => {
    vi.useFakeTimers();
    setJoinReturn({ kind: "search", query: "night shifts" });
    expect(joinReturn()).toEqual({ kind: "search", query: "night shifts" });
    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(joinReturn()).toBeNull();
    vi.useRealTimers();
  });

  it("asks for a first and last name when signing up", () => {
    renderPage("sign-up");
    expect(screen.getByLabelText("First name")).toBeTruthy();
    expect(screen.getByLabelText("Last name")).toBeTruthy();
  });

  it("letters the name onto the book's cover as it's typed", () => {
    renderPage("sign-up");
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Ingrid" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Solberg" } });
    expect(document.querySelector(".auth-author")?.textContent).toBe("Ingrid Solberg");
  });

  it("letters the book's working title on the cover, with no caption box over the book", () => {
    renderPage("sign-in");
    expect(document.querySelector(".auth-booktitle")?.textContent).toBe("What Only You Know");
    expect(document.querySelector(".auth-cap")).toBeNull();
    expect(screen.queryByText("Your book is where you left it.")).toBeNull();
  });

  it("shows the password on request", () => {
    renderPage("sign-in");
    const field = screen.getByLabelText(/^Password/) as HTMLInputElement;
    expect(field.type).toBe("password");
    const show = screen.getByRole("button", { name: "Show password" });
    fireEvent.click(show);
    expect(field.type).toBe("text");
    expect(show.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(show);
    expect(field.type).toBe("password");
  });

  it("offers a way back in for a forgotten password", () => {
    renderPage("sign-in");
    expect(linkHref("Forgot your password?")).toBe("/reset-password");
  });

  it("doesn't ask for a name when signing in", () => {
    renderPage("sign-in");
    expect(screen.queryByLabelText("First name")).toBeNull();
    expect(screen.queryByLabelText("Last name")).toBeNull();
  });

  it("takes any email address, with no case.edu or invite instructions", () => {
    renderPage("sign-up");
    expect(screen.queryByText(/case\.edu/)).toBeNull();
    expect(screen.queryByText(/invite link/)).toBeNull();
  });

  it("sends a student to the code page after signing up", async () => {
    auth.signUp.mockResolvedValue("verify");
    renderPage("sign-up");
    fillIn("sam@case.edu");
    expect(await screen.findByText("at /verify?email=sam%40case.edu")).toBeTruthy();
    expect(auth.signUp).toHaveBeenCalledWith("Sam", "Lee", "sam@case.edu", "a long test passphrase", [
      "alumni",
    ]);
  });

  describe("the CWRU question", () => {
    it("comes first, as At CWRU with Student, Alum and Neither, none ticked", () => {
      renderPage("sign-up");
      const group = screen.getByRole("group", { name: "At CWRU" });
      expect(group.querySelectorAll("input[type=checkbox]")).toHaveLength(3);
      for (const name of ["Student", "Alum", "Neither"])
        expect((screen.getByLabelText(name) as HTMLInputElement).checked).toBe(false);
      // Before the names in the page, so nobody types their details only to be turned away.
      expect(
        group.compareDocumentPosition(screen.getByLabelText("First name")) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // Sign-in doesn't ask.
      cleanup();
      renderPage("sign-in");
      expect(screen.queryByText("At CWRU")).toBeNull();
    });

    it("says what to do under the chips when Create account is pressed with none ticked, until one is", async () => {
      renderPage("sign-up");
      fillIn("sam@case.edu", null);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("Choose Student, Alum or Neither.");
      expect(auth.signUp).not.toHaveBeenCalled();
      // Directly under the chips: the next thing after the group.
      expect(screen.getByRole("group", { name: "At CWRU" }).nextElementSibling).toBe(alert);
      fireEvent.click(screen.getByLabelText("Student"));
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("takes Student and Alum together, and sends both", async () => {
      auth.signUp.mockResolvedValue("verify");
      renderPage("sign-up");
      fireEvent.click(screen.getByLabelText("Alum"));
      fillIn("sam@case.edu", "Student");
      await waitFor(() => expect(auth.signUp).toHaveBeenCalled());
      expect(auth.signUp.mock.calls[0]?.[4]).toEqual(["current_student", "alumni"]);
    });

    it("gives the form's place to a line and Browse the shelf for Neither, and brings it back as typed", async () => {
      setJoinReturn({ kind: "checkout", bookId: "b1" });
      api.GET.mockResolvedValue({ data: { id: "b1", title: "A Book", design: null } });
      renderPage("sign-up");
      fireEvent.click(await screen.findByLabelText("Student"));
      fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Sam" } });
      fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "sam@case.edu" } });
      const neither = screen.getByLabelText("Neither") as HTMLInputElement;
      fireEvent.click(neither);
      // Neither clears Student; the chips stay, the rest of the form is gone, and nothing was sent.
      expect((screen.getByLabelText("Student") as HTMLInputElement).checked).toBe(false);
      expect(neither.checked).toBe(true);
      expect(screen.queryByLabelText("First name")).toBeNull();
      expect(screen.queryByRole("button", { name: "Create account" })).toBeNull();
      expect(screen.queryByText(/By joining you agree/)).toBeNull();
      expect(
        screen.getByText("Only CWRU students and alumni can join, for now. You can still open any book."),
      ).toBeTruthy();
      expect(auth.signUp).not.toHaveBeenCalled();
      // The line is announced politely, from a region that was there before it.
      expect(
        screen
          .getByText(/Only CWRU students/)
          .closest("[aria-live]")
          ?.getAttribute("aria-live"),
      ).toBe("polite");
      // Browse the shelf goes to the shelf and forgets the book kept for after joining.
      const browse = screen.getByRole("link", { name: "Browse the shelf" });
      expect(browse.getAttribute("href")).toBe("/");
      fireEvent.click(browse);
      expect(joinReturn()).toBeNull();
      // Unticking Neither brings it all back, typed text and all.
      fireEvent.click(neither);
      expect((screen.getByLabelText("First name") as HTMLInputElement).value).toBe("Sam");
      expect((screen.getByLabelText(/^Email/) as HTMLInputElement).value).toBe("sam@case.edu");
      expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
    });

    it("keeps the choice with the name and email for reading the Terms, or a reload", () => {
      renderPage("sign-up");
      fireEvent.click(screen.getByLabelText("Student"));
      fireEvent.click(screen.getByLabelText("Alum"));
      cleanup();
      renderPage("sign-up");
      expect((screen.getByLabelText("Student") as HTMLInputElement).checked).toBe(true);
      expect((screen.getByLabelText("Alum") as HTMLInputElement).checked).toBe(true);
      fireEvent.click(screen.getByLabelText("Neither"));
      cleanup();
      renderPage("sign-up");
      expect((screen.getByLabelText("Neither") as HTMLInputElement).checked).toBe(true);
      expect(screen.queryByLabelText("First name")).toBeNull();
    });

    it("still offers Sign in to someone who ticks Neither while joining for a book", async () => {
      // A member from before the rule may be neither; their way to an account they have is not taken away.
      setJoinReturn({ kind: "checkout", bookId: "b1" });
      api.GET.mockResolvedValue({ data: { id: "b1", title: "A Book", design: null } });
      renderPage("sign-up");
      fireEvent.click(await screen.findByLabelText("Neither"));
      expect(screen.getAllByRole("link", { name: /Sign in/ }).length).toBeGreaterThan(0);
    });
  });

  it("goes back to the page the member was on after the session ended", async () => {
    auth.signIn.mockResolvedValue(undefined);
    renderPage("sign-in", {
      pathname: "/sign-in",
      state: { from: { pathname: "/interview", search: "", hash: "" }, sessionEnded: true },
    });
    expect(screen.queryByText("Your book is where you left it.")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "sam@case.edu" } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "a long test passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("at /interview")).toBeTruthy();
  });

  it("sends someone who signs in before confirming to the code page", async () => {
    auth.signIn.mockRejectedValue(new NeedsVerification());
    renderPage("sign-in");
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "sam@case.edu" } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "a long test passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("at /verify?email=sam%40case.edu")).toBeTruthy();
  });

  it("shows the reason when sign-up is refused", async () => {
    auth.signUp.mockRejectedValue(new Error("An account with this email already exists."));
    renderPage("sign-up");
    fillIn("ada@gmail.com");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "An account with this email already exists.",
    );
  });
});
