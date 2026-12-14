import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NeedsVerification } from "./AuthProvider";
import { ResetPasswordPage } from "./ResetPasswordPage";

const api = vi.hoisted(() => ({ POST: vi.fn() }));
const auth = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("../../api/client", () => ({ api }));
vi.mock("./AuthProvider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./AuthProvider")>()),
  useAuth: () => auth,
}));

function renderPage(url: string | { pathname: string; state: unknown } = "/reset-password") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/" element={<p>Home</p>} />
        <Route path="/sign-in" element={<p>Sign in page</p>} />
        <Route path="/verify" element={<p>Verify page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const ok = { response: { ok: true } };

/** Where the router is now, address and all. */
const where = { now: "" };
function Where() {
  const location = useLocation();
  where.now = location.pathname + location.search + location.hash;
  return null;
}

function enterCodeAndPassword() {
  fireEvent.change(screen.getByLabelText("Code"), { target: { value: "123456" } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: "a long new passphrase" } });
  fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
}

beforeEach(() => vi.resetAllMocks());

describe("ResetPasswordPage", () => {
  it("asks for the email, then says the same thing whether or not there's an account", async () => {
    api.POST.mockResolvedValue(ok);
    renderPage({ pathname: "/reset-password", state: { email: "sam@case.edu" } });
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("sam@case.edu");
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
    expect(await screen.findByText(/has a Trove account, we sent it a 6-digit code/)).toBeTruthy();
    expect(api.POST).toHaveBeenCalledWith("/auth/password/forgot", { body: { email: "sam@case.edu" } });
  });

  it("opens straight at the code from the email's link", () => {
    renderPage("/reset-password?email=sam%40case.edu");
    expect(document.querySelector(".auth-email")?.textContent).toBe("sam@case.edu");
    expect(screen.getByText(/Enter the 6-digit code we emailed/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Code"));
  });

  it("fills the boxes from the code after the link's #, then takes it out of the address", async () => {
    render(
      <MemoryRouter initialEntries={["/reset-password?email=sam%40case.edu#code=123456"]}>
        <Routes>
          <Route
            path="/reset-password"
            element={
              <>
                <ResetPasswordPage />
                <Where />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect((screen.getByLabelText("Code") as HTMLInputElement).value).toBe("123456");
    await waitFor(() => expect(where.now).toBe("/reset-password?email=sam%40case.edu"));
  });

  it("resets the password and signs in with it", async () => {
    api.POST.mockResolvedValue(ok);
    auth.signIn.mockResolvedValue(undefined);
    renderPage("/reset-password?email=sam%40case.edu");
    enterCodeAndPassword();
    expect(await screen.findByText("Home")).toBeTruthy();
    expect(api.POST).toHaveBeenCalledWith("/auth/password/reset", {
      body: { email: "sam@case.edu", code: "123456", new_password: "a long new passphrase" },
    });
    expect(auth.signIn).toHaveBeenCalledWith("sam@case.edu", "a long new passphrase");
  });

  it("sends an account still waiting for its sign-up code to confirm it", async () => {
    api.POST.mockResolvedValue(ok);
    auth.signIn.mockRejectedValue(new NeedsVerification());
    renderPage("/reset-password?email=sam%40case.edu");
    enterCodeAndPassword();
    expect(await screen.findByText("Verify page")).toBeTruthy();
  });

  it("says why a code is refused, and keeps what was typed", async () => {
    api.POST.mockResolvedValue({
      response: { ok: false },
      error: { detail: "That code isn’t right, or it has expired." },
    });
    renderPage("/reset-password?email=sam%40case.edu");
    enterCodeAndPassword();
    expect((await screen.findByRole("alert")).textContent).toContain("isn’t right");
    expect((screen.getByLabelText("New password") as HTMLInputElement).value).toBe("a long new passphrase");
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("sends a new code on request, and Start over goes back to the email", async () => {
    api.POST.mockResolvedValue(ok);
    renderPage("/reset-password?email=sam%40case.edu");
    fireEvent.click(screen.getByRole("button", { name: "Send me a new code" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.getByRole("button", { name: "Send me a code" })).toBeTruthy();
  });

  it("chooses a password straight after confirming, then goes on into the interview", async () => {
    api.POST.mockResolvedValue(ok);
    auth.signIn.mockResolvedValue(undefined);
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/reset-password",
            search: "?email=sam%40case.edu",
            state: { choose: true, joining: true },
          },
        ]}
      >
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/interview" element={<p>Interview</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Choose a password." })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "123456" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long new passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Set password" }));
    expect(await screen.findByText("Interview")).toBeTruthy();
  });
});
