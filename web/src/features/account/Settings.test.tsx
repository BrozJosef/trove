import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Settings } from "./Settings";

const api = vi.hoisted(() => ({ GET: vi.fn(), PUT: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
const auth = vi.hoisted(() => ({
  user: {
    id: "u1",
    email: "maya@example.com",
    email_notifications: true,
    affiliations: null as ("current_student" | "alumni" | "not_cwru")[] | null,
    founder: null as boolean | null,
    city: null as string | null,
    program: null as string | null,
    class_year: null as number | null,
  },
  signOut: vi.fn(),
  refreshUser: vi.fn(),
}));

vi.mock("../../api/client", () => ({ api }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => auth }));

const contact = { email: "maya@example.com", linkedin_url: null, phone: null };

beforeEach(() => {
  vi.resetAllMocks();
  auth.user = {
    id: "u1",
    email: "maya@example.com",
    email_notifications: true,
    affiliations: null,
    founder: null,
    city: null,
    program: null,
    class_year: null,
  };
  api.GET.mockResolvedValue({ data: contact });
});

afterEach(() => {
  vi.useRealTimers();
});

function show() {
  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>,
  );
}

const phone = () => screen.getByLabelText("Phone (optional)") as HTMLInputElement;

describe("Settings", () => {
  it("has no Save buttons, and the sign-in email is a locked field, always shared", async () => {
    api.GET.mockResolvedValue({
      data: { ...contact, phone: "216-555-0142", linkedin_url: "https://www.linkedin.com/in/maya" },
    });
    show();
    expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
    expect(screen.getByText("Always shared")).toBeTruthy();
    expect(screen.getByText("maya@example.com")).toBeTruthy();
    expect(await screen.findByDisplayValue("216-555-0142")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
  });

  it("saves a field when it is left, sending a cleared field as nothing, and says so", async () => {
    api.PUT.mockResolvedValue({ data: { ...contact, phone: "216-555-0142" } });
    show();
    await waitFor(() => expect(phone().disabled).toBe(false));
    fireEvent.change(phone(), { target: { value: "216-555-0142" } });
    fireEvent.blur(phone());
    expect(api.PUT).toHaveBeenCalledWith("/auth/me/contact", {
      body: { linkedin_url: null, phone: "216-555-0142" },
    });
    expect(await screen.findByText("✓ Saved")).toBeTruthy();
  });

  it("saves a field after a pause in typing, and not again for leaving it unchanged", async () => {
    api.PUT.mockResolvedValue({ data: { ...contact, phone: "216-555-0142" } });
    show();
    await waitFor(() => expect(phone().disabled).toBe(false));
    vi.useFakeTimers();
    fireEvent.change(phone(), { target: { value: "216-555-0142" } });
    expect(api.PUT).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(api.PUT).toHaveBeenCalledTimes(1);
    fireEvent.blur(phone());
    expect(api.PUT).toHaveBeenCalledTimes(1);
  });

  it("keeps the value as typed and shows the reason when a detail is refused", async () => {
    api.PUT.mockResolvedValue({ error: { detail: "Enter a phone number with 7 to 15 digits." } });
    show();
    await waitFor(() => expect(phone().disabled).toBe(false));
    fireEvent.change(phone(), { target: { value: "12" } });
    fireEvent.blur(phone());
    expect((await screen.findByRole("alert")).textContent).toContain("7 to 15 digits");
    expect(phone().value).toBe("12");
  });

  it("holds a refusal from a pause in typing until the field is left", async () => {
    api.PUT.mockResolvedValue({ error: { detail: "Use the link to your LinkedIn profile." } });
    show();
    const linkedin = screen.getByLabelText("LinkedIn (optional)") as HTMLInputElement;
    await waitFor(() => expect(linkedin.disabled).toBe(false));
    vi.useFakeTimers();
    fireEvent.change(linkedin, { target: { value: "linkedin.com/in/ma" } });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(api.PUT).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    vi.useRealTimers();
    fireEvent.blur(linkedin);
    expect((await screen.findByRole("alert")).textContent).toContain("LinkedIn profile");
  });

  it("shows the address as the API keeps it once the field is left", async () => {
    api.PUT.mockResolvedValue({ data: { ...contact, linkedin_url: "https://www.linkedin.com/in/maya" } });
    show();
    const linkedin = screen.getByLabelText("LinkedIn (optional)") as HTMLInputElement;
    await waitFor(() => expect(linkedin.disabled).toBe(false));
    fireEvent.change(linkedin, { target: { value: "linkedin.com/in/maya" } });
    fireEvent.blur(linkedin);
    await waitFor(() => expect(linkedin.value).toBe("https://www.linkedin.com/in/maya"));
  });

  it("keeps ✓ Saved's words until its fade has ended", async () => {
    api.PUT.mockResolvedValue({ data: { ...contact, phone: "216-555-0142" } });
    show();
    await waitFor(() => expect(phone().disabled).toBe(false));
    vi.useFakeTimers();
    fireEvent.change(phone(), { target: { value: "216-555-0142" } });
    fireEvent.blur(phone());
    await act(async () => {
      await Promise.resolve();
    });
    const saved = screen.getByText("✓ Saved");
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(saved.hasAttribute("data-on")).toBe(false);
    expect(saved.textContent).toBe("✓ Saved");
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(saved.textContent).toBe("");
  });

  it("says the connection dropped", async () => {
    api.PUT.mockRejectedValue(new TypeError("Failed to fetch"));
    show();
    await waitFor(() => expect(phone().disabled).toBe(false));
    fireEvent.change(phone(), { target: { value: "216-555-0142" } });
    fireEvent.blur(phone());
    expect((await screen.findByRole("alert")).textContent).toContain("couldn’t reach Trove");
  });

  it("turns email notifications off with the switch, at once", async () => {
    api.PUT.mockResolvedValue({ data: { email_notifications: false } });
    show();
    const toggle = screen.getByRole("switch", { name: "Email me about checkouts and messages" });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(api.PUT).toHaveBeenCalledWith("/auth/me/notifications", { body: { email_notifications: false } });
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalled());
  });

  it("saves the member's place as each box is ticked", async () => {
    api.PUT.mockImplementation(async (_path: string, { body }: { body: unknown }) => ({ data: body }));
    show();
    fireEvent.click(screen.getByLabelText("Current student"));
    await waitFor(() =>
      expect(api.PUT).toHaveBeenLastCalledWith("/auth/me/context", {
        body: { affiliations: ["current_student"] },
      }),
    );
    fireEvent.click(screen.getByLabelText("Alumni"));
    await waitFor(() =>
      expect(api.PUT).toHaveBeenLastCalledWith("/auth/me/context", {
        body: { affiliations: ["current_student", "alumni"] },
      }),
    );
  });

  it("is titled At CWRU, and no longer asks whether a member is a founder", () => {
    auth.user = { ...auth.user, affiliations: ["alumni"], founder: true };
    show();
    expect(screen.getAllByText("At CWRU").length).toBeGreaterThan(0);
    expect(screen.queryByText("Your place at CWRU")).toBeNull();
    expect(screen.queryByLabelText("I am a founder")).toBeNull();
    // An answer given earlier is neither shown nor changed: saving a place leaves it out of the request.
  });

  it("saves city, program and class year on leaving a field, shown as kept, clearing an emptied one", async () => {
    auth.user = {
      ...auth.user,
      affiliations: ["alumni"],
      founder: false,
      city: "Akron",
      program: null,
      class_year: 2019,
    };
    api.PUT.mockImplementation(async (_path: string, { body }: { body: unknown }) => ({ data: body }));
    show();
    expect((screen.getByLabelText("City and state") as HTMLInputElement).value).toBe("Akron");
    expect((screen.getByLabelText("Class year") as HTMLInputElement).value).toBe("2019");
    fireEvent.change(screen.getByLabelText("City and state"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Program"), { target: { value: "MBA " } });
    fireEvent.blur(screen.getByLabelText("Program"));
    expect(api.PUT).toHaveBeenCalledWith("/auth/me/cwru", {
      body: { city: null, program: "MBA", class_year: 2019 },
    });
    expect(await screen.findByText("✓ Saved")).toBeTruthy();
    // Leaving again with nothing changed sends nothing.
    fireEvent.blur(screen.getByLabelText("City and state"));
    expect(api.PUT).toHaveBeenCalledTimes(1);
  });

  it("waits for a class year's four digits, and says so only on leaving the field", async () => {
    vi.useFakeTimers();
    auth.user = { ...auth.user, affiliations: ["alumni"], founder: false };
    show();
    fireEvent.change(screen.getByLabelText("Class year"), { target: { value: "20" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(api.PUT).not.toHaveBeenCalledWith("/auth/me/cwru", expect.anything());
    expect(screen.queryByText("A class year is four digits, like 2019.")).toBeNull();
    fireEvent.blur(screen.getByLabelText("Class year"));
    expect(screen.getByText("A class year is four digits, like 2019.")).toBeTruthy();
  });

  it("keeps the last place ticked, as the server does", () => {
    auth.user = { ...auth.user, affiliations: ["alumni"], founder: false };
    show();
    const alumni = screen.getByLabelText("Alumni") as HTMLInputElement;
    fireEvent.click(alumni);
    expect(alumni.checked).toBe(true);
    expect(api.PUT).not.toHaveBeenCalled();
  });

  it("still lets a member who joined before the rule say they are not part of CWRU, which clears student and alumni", async () => {
    api.PUT.mockImplementation(async (_path: string, { body }: { body: unknown }) => ({ data: body }));
    show();
    const student = screen.getByLabelText("Current student") as HTMLInputElement;
    const outside = screen.getByLabelText("Not part of CWRU") as HTMLInputElement;
    fireEvent.click(student);
    fireEvent.click(outside);
    expect(student.checked).toBe(false);
    expect(outside.checked).toBe(true);
    await waitFor(() =>
      expect(api.PUT).toHaveBeenLastCalledWith("/auth/me/context", {
        body: { affiliations: ["not_cwru"] },
      }),
    );
  });

  it("copies the plain sign-up link, as often as asked, with no API call", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    show();
    const copy = screen.getByRole("button", { name: "Copy an invite link" });
    fireEvent.click(copy);
    expect(await screen.findByRole("button", { name: "✓ Copied" })).toBeTruthy();
    fireEvent.click(copy);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/sign-up`);
    expect(api.POST).not.toHaveBeenCalled();
    expect(screen.queryByText(/14 days/)).toBeNull();
  });

  it("keeps both labels in the button, so it keeps its width on ✓ Copied", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    show();
    const copy = screen.getByRole("button", { name: "Copy an invite link" });
    fireEvent.click(copy);
    await screen.findByRole("button", { name: "✓ Copied" });
    expect(copy.textContent).toContain("Copy an invite link");
  });

  it("shows the link to copy by hand when the clipboard refuses it", async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("NotAllowed")) },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Copy an invite link" }));
    const link = (await screen.findByLabelText("Your invite link")) as HTMLInputElement;
    expect(link.value).toBe(`${window.location.origin}/sign-up`);
    expect(link.readOnly).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("signs out from the foot", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(auth.signOut).toHaveBeenCalled();
  });

  it("opens the delete confirmation in the foot, and deletes only once the email is typed", async () => {
    api.DELETE.mockResolvedValue({ response: { ok: true } });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Delete your account" }));
    const typed = screen.getByLabelText("Type your email to confirm");
    const remove = screen.getByRole("button", { name: "Delete my account" });
    expect(remove.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(remove);
    expect(api.DELETE).not.toHaveBeenCalled();

    fireEvent.change(typed, { target: { value: "Maya@Example.com" } });
    expect(remove.getAttribute("aria-disabled")).toBe("false");
    fireEvent.click(remove);
    expect(api.DELETE).toHaveBeenCalledWith("/auth/me", { body: { email: "Maya@Example.com" } });
    await waitFor(() => expect(auth.signOut).toHaveBeenCalled());
  });

  it("keeps the account, closing the confirmation", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Delete your account" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep my account" }));
    expect(screen.queryByLabelText("Type your email to confirm")).toBeNull();
    expect(screen.getByRole("button", { name: "Delete your account" })).toBeTruthy();
  });

  it("stays signed in when deleting fails", async () => {
    api.DELETE.mockResolvedValue({ response: { ok: false }, error: { detail: "Please sign in again." } });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Delete your account" }));
    fireEvent.change(screen.getByLabelText("Type your email to confirm"), {
      target: { value: "maya@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Please sign in again.");
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
