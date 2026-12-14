import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { finishingLater, setJoinReturn } from "./joinReturn";
import { VerifyPage } from "./VerifyPage";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
const auth = vi.hoisted(() => ({ verifyEmail: vi.fn() }));

vi.mock("../../api/client", () => ({ api }));
vi.mock("./AuthProvider", () => ({ useAuth: () => auth }));

function renderPage(url = "/verify?email=sam%40case.edu") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/" element={<p>Home</p>} />
        <Route path="/interview" element={<p>Interview</p>} />
        <Route path="/checkouts/new/:bookId" element={<p>Checkout form</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.verifyEmail.mockResolvedValue({ needsPassword: false });
  sessionStorage.clear();
});

describe("VerifyPage", () => {
  it("names the address the code went to and doesn't ask for it again", () => {
    renderPage();
    expect(document.querySelector(".auth-email")?.textContent).toBe("sam@case.edu");
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("fills all six boxes from a pasted code with a space in front", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: " 482915" } });
    expect((screen.getByLabelText("Code") as HTMLInputElement).value).toBe("482915");
    expect((screen.getByRole("button", { name: "Confirm" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps the joining name on the book through a reload", () => {
    sessionStorage.setItem("trove_joining_name", "Ingrid Solberg");
    renderPage();
    expect(document.querySelector(".auth-author")?.textContent).toBe("Ingrid Solberg");
    sessionStorage.clear();
  });

  it("sends a fresh code when sent here from signing in", async () => {
    api.POST.mockResolvedValue({ response: { ok: true } });
    render(
      <MemoryRouter
        initialEntries={[{ pathname: "/verify", search: "?email=sam%40case.edu", state: { sendCode: true } }]}
      >
        <Routes>
          <Route path="/verify" element={<VerifyPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/auth/verify/resend", { body: { email: "sam@case.edu" } }),
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("doesn't send another code straight after joining", () => {
    renderPage();
    expect(api.POST).not.toHaveBeenCalled();
  });

  it("asks for the email when the page is opened without one", () => {
    renderPage("/verify");
    expect(screen.getByLabelText("Email")).toBeTruthy();
  });

  it("keeps Confirm red, and on a short code says what's missing without sending it", async () => {
    renderPage();
    const confirm = screen.getByRole("button", { name: "Confirm" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "12345" } });
    fireEvent.click(confirm);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Enter the 6-digit code from your email.",
    );
    expect(auth.verifyEmail).not.toHaveBeenCalled();
  });

  it("has Sign in at the right of the header", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
  });

  it("confirms the code and goes into the interview, which can be finished later", async () => {
    auth.verifyEmail.mockResolvedValue({ needsPassword: false });
    renderPage();
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Interview")).toBeTruthy();
    expect(auth.verifyEmail).toHaveBeenCalledWith("sam@case.edu", "123456");
    expect(finishingLater()).toBe(true);
  });

  it("lands a visitor who asked for a book on that book's checkout", async () => {
    setJoinReturn({ kind: "checkout", bookId: "b1" });
    api.GET.mockResolvedValue({
      data: { id: "b1", title: "Small Town, Big Contracts", author_name: "Ana Diaz" },
    });
    auth.verifyEmail.mockResolvedValue({ needsPassword: false });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Checkout form")).toBeTruthy();
    expect(finishingLater()).toBe(false);
  });

  it("shows the reason when the code is wrong", async () => {
    auth.verifyEmail.mockRejectedValue(new Error("That code isn’t right, or it has expired."));
    renderPage();
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect((await screen.findByRole("alert")).textContent).toContain("isn’t right");
  });

  it("sends a new code on request", async () => {
    api.POST.mockResolvedValue({ response: { ok: true } });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Send me a new code" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(api.POST).toHaveBeenCalledWith("/auth/verify/resend", { body: { email: "sam@case.edu" } });
    // Typing the new code puts the news away.
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "4" } });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the reason when asking for codes too often", async () => {
    api.POST.mockResolvedValue({
      response: { ok: false },
      error: { detail: "Too many attempts. Please try again later." },
    });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Send me a new code" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Too many attempts");
  });

  it("goes on to choosing a password when the account was left without one", async () => {
    auth.verifyEmail.mockResolvedValue({ needsPassword: true });
    render(
      <MemoryRouter initialEntries={["/verify?email=sam%40case.edu"]}>
        <Routes>
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/reset-password" element={<p>Choose one</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "482915" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.getByText("Choose one")).toBeTruthy());
  });
});
