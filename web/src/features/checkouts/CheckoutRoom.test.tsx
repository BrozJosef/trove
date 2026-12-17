import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetDesigns } from "./bookDesigns";
import { CheckoutRoom } from "./CheckoutRoom";
import { inDays, lending, meeting, message, reading, thread } from "./fixtures";
import { fakeApi } from "./testApi";

const api = vi.hoisted(() => ({}) as ReturnType<typeof import("./testApi").fakeApi>);
/** A Wednesday morning, set before the fixtures read the clock: free time two days out is then in the week the grid
 *  opens on, and that week still has afternoons left. On the real clock both fail from Saturday to Sunday night. */
const CLOCK = vi.hoisted(() => {
  const at = new Date(2026, 11, 9, 10, 0);
  vi.setSystemTime(at);
  return at;
});
vi.mock("../../api/client", () => ({ api }));
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u-bea", full_name: "Bea Okonkwo", email: "bea@example.org" } }),
}));
vi.mock("../../ui/rig", () => ({ LibrarianRig: () => <span /> }));

type Lists = { reading?: { id: string }[]; lending?: { id: string }[] };

/** GET /checkouts/{id} answers from these, as the API does: the reader's or the author's view, or 404. */
function serve(lists: Lists) {
  api.routes.GET["/checkouts/{checkout_id}"] = (options) => {
    const id = (options as { params: { path: { checkout_id: string } } }).params.path.checkout_id;
    const mine = lists.reading?.find((item) => item.id === id);
    const theirs = lists.lending?.find((item) => item.id === id);
    if (mine) return { data: { you_are: "reader", reading: mine, lending: null } };
    if (theirs) return { data: { you_are: "author", reading: null, lending: theirs } };
    return { status: 404, error: { detail: "Not found" } };
  };
}

function setUp(lists: Lists, convo = thread(), meet: unknown = null) {
  Object.assign(api, fakeApi());
  serve(lists);
  api.routes.GET["/messages/{checkout_id}"] = { data: convo };
  api.routes.GET["/meetings/{checkout_id}"] = meet
    ? { data: meet }
    : { status: 404, error: { detail: "Not found" } };
  api.routes.GET["/books/{book_id}"] = { data: { design: null } };
  api.routes.POST["/messages/{checkout_id}/read"] = { status: 204 };
}

function open(id = "c1") {
  render(
    <MemoryRouter initialEntries={[`/checkouts/${id}`]}>
      <Routes>
        <Route path="/checkouts/:checkoutId" element={<CheckoutRoom />} />
        <Route path="/checkouts/new/:bookId" element={<p>Start page</p>} />
        <Route path="/checkouts" element={<p>Index</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  // Again each time: a test that goes back to real timers takes the clock with it.
  vi.setSystemTime(CLOCK);
  forgetDesigns();
});

describe("the reader's checkout", () => {
  it("waits for an answer with the box open, and can be cancelled once asked", async () => {
    setUp({ reading: [reading()] }, thread([message()]));
    open();
    expect(await screen.findByText("Waiting for an answer")).toBeTruthy();
    expect(screen.getByText(/You asked on December 5/)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Write to Ingrid" })).toBeTruthy();

    api.routes.POST["/checkouts/{checkout_id}/cancel"] = { status: 204 };
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel this checkout" }));
    // Asked once, in the box's place: no red, no dialog.
    expect(screen.getByText("Cancel your checkout of Check the slats first?")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Write to Ingrid" })).toBeNull();
    serve({
      reading: [
        reading({
          status: "cancelled",
          cancelled_by: "you",
          step: "closed",
          turn: null,
          ended: "checkout_cancelled",
          ended_at: "2026-12-06T15:00:00Z",
          can_check_out_again: true,
        }),
      ],
    });
    api.routes.GET["/messages/{checkout_id}"] = { data: thread([message()], { can_write: false }) };
    fireEvent.click(screen.getByRole("button", { name: "Cancel the checkout" }));
    expect(await screen.findByText("You cancelled")).toBeTruthy();
    expect(screen.getByText("December 6")).toBeTruthy();
    expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/cancel", {
      params: { path: { checkout_id: "c1" } },
      body: {},
    });
    // The box closed at once (A3).
    expect(screen.queryByRole("textbox", { name: /Write to Ingrid/ })).toBeNull();

    // Check out again starts the next checkout here, under a New checkout rule (F7).
    api.routes.GET["/checkouts/for-book/{book_id}"] = {
      data: { checkout_id: "c1", open: false, refused: null },
    };
    api.routes.POST["/checkouts/start-note"] = {
      data: { note: "The till, next.", chapter_title: null, from_your_book: false, from_last_time: true },
    };
    fireEvent.click(screen.getByRole("button", { name: "Check out again" }));
    expect(await screen.findByText(/^New checkout · /)).toBeTruthy();
    expect(
      await screen.findByText("I’ve started one from your last talk and Ingrid’s chapters."),
    ).toBeTruthy();
    expect(screen.getByText("This is the beginning of your conversation with Ingrid")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check out again" })).toBeNull();
  });

  it("is told only that a declined or lapsed book isn't available (A8)", async () => {
    setUp(
      {
        reading: [reading({ status: "unavailable", step: "closed", turn: null, ended: "unavailable" })],
      },
      thread([message()], { can_write: false }),
    );
    open();
    expect(await screen.findByText("This book isn’t available right now.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check out again" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("keeps the box open 7 days after the author cancels the meeting, and words it so (E4)", async () => {
    setUp(
      {
        reading: [
          reading({
            status: "cancelled",
            cancelled_by: "them",
            step: "closed",
            turn: null,
            ended: "meeting_cancelled",
            meeting_was: inDays(3, 16),
            can_check_out_again: true,
          }),
        ],
      },
      thread(
        [
          message(),
          message({
            id: "n1",
            kind: "note",
            from_me: false,
            text: "Ingrid cancelled the meeting.",
            event: { kind: "meeting_cancelled", by_me: false, at: null },
          }),
        ],
        { open_until: "2026-12-17T15:00:00Z" },
      ),
    );
    open();
    expect(await screen.findByText("Meeting cancelled")).toBeTruthy();
    expect(screen.getByText(/^It was /)).toBeTruthy();
    expect(screen.getByText(/Ingrid cancelled the meeting\./)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Write to Ingrid until December 17" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check out again" }).className).toContain("button-primary");
  });

  it("tells the reporter why it closed, and closes the box (E8)", async () => {
    setUp(
      {
        reading: [
          reading({ status: "cancelled", step: "closed", turn: null, ended: "closed", you_reported: true }),
        ],
      },
      thread(
        [
          message(),
          message({
            id: "n1",
            kind: "note",
            text: "You reported a problem.",
            event: { kind: "reported", by_me: true, at: null },
          }),
        ],
        { can_write: false },
      ),
    );
    open();
    expect(await screen.findByText("You reported a problem")).toBeTruthy();
    expect(screen.getByText(/You reported a problem\. The conversation is closed\./)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Check out again" })).toBeNull();
  });

  it("picks a half-hour in the author's free time and confirms it", async () => {
    const free = [{ start: inDays(2, 10), end: inDays(2, 12) }];
    setUp(
      { reading: [reading({ status: "accepted", step: "pick_time", turn: "yours" })] },
      thread([message()]),
      meeting({ their_free_time: free }),
    );
    open();
    expect(await screen.findByText("Ingrid’s free time")).toBeTruthy();
    const confirm = screen.getByRole("button", { name: "Pick a time" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);

    const slot = screen.getAllByRole("button", { name: /10:30 AM$/ })[0] as HTMLElement;
    fireEvent.click(slot);
    const go = screen.getByRole("button", { name: /^Confirm .* at 10:30$/ });
    expect(go.className).toContain("button-primary");

    api.routes.PUT["/meetings/{checkout_id}/pick"] = { data: meeting({ start: inDays(2, 10, 30) }) };
    fireEvent.click(go);
    await waitFor(() =>
      expect(api.PUT).toHaveBeenCalledWith("/meetings/{checkout_id}/pick", {
        params: { path: { checkout_id: "c1" } },
        body: { start: inDays(2, 10, 30) },
      }),
    );
  });

  it("says a half-hour was just taken, and takes it off the week", async () => {
    const free = [{ start: inDays(2, 10), end: inDays(2, 11) }];
    setUp(
      { reading: [reading({ status: "accepted", step: "pick_time", turn: "yours" })] },
      thread([message()]),
      meeting({ their_free_time: free }),
    );
    open();
    await screen.findByText("Ingrid’s free time");
    fireEvent.click(screen.getAllByRole("button", { name: /10:00 AM$/ })[0] as HTMLElement);
    api.routes.PUT["/meetings/{checkout_id}/pick"] = {
      status: 409,
      error: { detail: "That time was just taken." },
    };
    fireEvent.click(screen.getByRole("button", { name: /^Confirm/ }));
    expect(await screen.findByText(/at 10:00 was just taken\./)).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: /10:00 AM$/ })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Pick a time" })).toBeTruthy();
  });

  it("shows the confirmed time with the calendar file as the red step", async () => {
    const start = inDays(3, 16);
    setUp(
      { reading: [reading({ status: "accepted", step: "scheduled", turn: null, meeting_start: start })] },
      thread([message()]),
      meeting({ start, video_link: "https://meet.google.com/abc" }),
    );
    open();
    expect(await screen.findByText("4:00 to 4:30 PM")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Google Meet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add to my calendar" }).className).toContain("button-primary");
  });

  it("asks Did you meet? after the reading", async () => {
    setUp(
      {
        reading: [
          reading({
            status: "accepted",
            step: "did_you_meet",
            turn: "yours",
            meeting_start: inDays(-1),
            did_you_meet: { can_answer: true, my_answer: null },
          }),
        ],
      },
      thread([message()]),
      meeting({ start: inDays(-1) }),
    );
    api.routes.POST["/checkouts/{checkout_id}/met"] = { data: { can_answer: false, my_answer: "met" } };
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Yes, we met" }));
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/met", {
        params: { path: { checkout_id: "c1" } },
        body: { answer: "met" },
      }),
    );
  });

  it("words each line for its reader", async () => {
    setUp(
      { reading: [reading({ status: "accepted", step: "scheduled", turn: null })] },
      thread([
        message(),
        message({
          id: "n1",
          kind: "note",
          from_me: false,
          text: "Ingrid shared when they’re free.",
          event: { kind: "free_time_shared", by_me: false, at: null },
        }),
        message({
          id: "n0",
          kind: "note",
          from_me: false,
          text: "Ingrid said yes.",
          event: { kind: "said_yes", by_me: false, at: null },
        }),
        message({
          id: "n2",
          kind: "note",
          from_me: false,
          text: "Bea confirmed a time.",
          event: { kind: "time_confirmed", by_me: true, at: inDays(2, 16) },
        }),
      ]),
    );
    open();
    expect(await screen.findByText(/Ingrid shared when they’re free\./)).toBeTruthy();
    expect(screen.getByText(/Ingrid said yes and shared when they’re free\./)).toBeTruthy();
    expect(screen.getByText(/You confirmed .* at 4:00 PM\./)).toBeTruthy();
  });

  it("keeps a message that didn't send, faded, with Try again", async () => {
    setUp({ reading: [reading()] }, thread([message()]));
    api.routes.POST["/messages/{checkout_id}"] = { status: 500, error: { detail: "No" } };
    open();
    const box = await screen.findByRole("textbox", { name: "Write to Ingrid" });
    fireEvent.change(box, { target: { value: "One more thing" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.getByText("One more thing").closest("[data-failed]")).toBeTruthy();
  });

  it("says why a message didn't send, and drops the box once the conversation has closed", async () => {
    setUp({ reading: [reading()] }, thread([message()]));
    const why = "This conversation is closed. You can still read it.";
    api.routes.POST["/messages/{checkout_id}"] = () => {
      api.routes.GET["/messages/{checkout_id}"] = { data: thread([message()], { can_write: false }) };
      return { status: 409, error: { detail: why } };
    };
    open();
    const box = await screen.findByRole("textbox", { name: "Write to Ingrid" });
    fireEvent.change(box, { target: { value: "One more thing" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Write to Ingrid" })).toBeNull());
    expect(screen.getByText(`Not sent. ${why}`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("counts characters only near the limit", async () => {
    setUp({ reading: [reading()] }, thread([message()]));
    open();
    const box = await screen.findByRole("textbox", { name: "Write to Ingrid" });
    fireEvent.change(box, { target: { value: "a".repeat(899) } });
    expect(screen.queryByText(/\/ 1,000/)).toBeNull();
    fireEvent.change(box, { target: { value: "a".repeat(968) } });
    expect(screen.getByText("968 / 1,000")).toBeTruthy();
  });
});

describe("the author's checkout", () => {
  it("A7: a reader's cancel leaves no status card in the author's rail, only the line", async () => {
    setUp(
      {
        lending: [
          lending({
            status: "cancelled",
            cancelled_by: "them",
            step: "closed",
            turn: null,
            ended: "checkout_cancelled",
            ended_at: "2026-12-06T15:00:00Z",
          }),
        ],
      },
      thread([
        message({ from_me: false, sender_name: "Theo Lindqvist", text: "How do you plan twelve minutes?" }),
      ]),
    );
    open("c2");
    expect(await screen.findByText("How do you plan twelve minutes?")).toBeTruthy();
    expect(screen.queryByText("Theo cancelled")).toBeNull();
  });

  it("G1: a NEW rule stands over the first message not yet read", async () => {
    setUp(
      { reading: [reading({ new_messages: true })] },
      thread([
        message({ from_me: false, sender_name: "Ingrid Solberg", text: "How do you plan twelve minutes?" }),
        message({ id: "m2", kind: "message", from_me: true, sender_name: "Theo Lindqvist", text: "Gladly." }),
        message({
          id: "m3",
          kind: "message",
          from_me: false,
          sender_name: "Ingrid Solberg",
          text: "Thursday?",
        }),
      ]),
    );
    open();
    const rule = await screen.findByText("New");
    // Over Ingrid's newest, not the first: the reply had seen that.
    expect(rule.closest(".th-item")?.textContent).toContain("Thursday?");
  });

  it("shows the request, then says yes with the painted free time", async () => {
    setUp(
      { lending: [lending()] },
      thread(
        [
          message({ from_me: false, sender_name: "Theo Lindqvist", text: "How do you plan twelve minutes?" }),
          message({
            id: "m2",
            kind: "message",
            from_me: false,
            sender_name: "Theo Lindqvist",
            text: "Afternoons only.",
          }),
        ],
        { can_write: false },
      ),
    );
    open("c2");
    expect(await screen.findByText("Theo Lindqvist asks for your book.")).toBeTruthy();
    expect(screen.getByText("“Afternoons only.”")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Read Theo’s book" })).toBeTruthy();
    const yes = screen.getByRole("button", { name: "Say yes and send these" });
    expect((yes as HTMLButtonElement).disabled).toBe(true);

    // The keyboard paints a half-hour at a time.
    const cell = screen.getAllByRole("button", { name: /, 2:00 PM$/ }).at(-1) as HTMLElement;
    fireEvent.click(cell, { detail: 0 });
    expect(cell.getAttribute("aria-pressed")).toBe("true");

    api.routes.POST["/checkouts/{checkout_id}/accept"] = { data: lending({ status: "accepted" }) };
    fireEvent.click(yes);
    // The yes carries the free time ("Say yes and send these").
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/accept", {
        params: { path: { checkout_id: "c2" } },
        body: {
          stretches: [expect.objectContaining({ start: expect.any(String), end: expect.any(String) })],
        },
      }),
    );
  });

  it("starts the yes from her free time, so it keeps meetings in her other checkouts", async () => {
    setUp({ lending: [lending()] }, thread([], { can_write: false }));
    const start = inDays(2, 14);
    const end = new Date(new Date(start).getTime() + 3_600_000).toISOString();
    api.routes.GET["/meetings/free-time"] = { data: [{ start, end }] };
    open("c2");
    const yes = await screen.findByRole("button", { name: "Say yes and send these" });
    await waitFor(() => expect((yes as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(2);

    api.routes.POST["/checkouts/{checkout_id}/accept"] = { data: lending({ status: "accepted" }) };
    fireEvent.click(yes);
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/accept", {
        params: { path: { checkout_id: "c2" } },
        body: { stretches: [{ start: new Date(start).toISOString(), end }] },
      }),
    );
  });

  it("on a weekend, opens the yes on the week of her free time, not the one that's ending", async () => {
    vi.setSystemTime(new Date(2026, 11, 12, 12, 0)); // Saturday noon
    setUp({ lending: [lending()] }, thread([], { can_write: false }));
    const start = new Date(2026, 11, 15, 14, 0); // Tuesday of the next week
    const end = new Date(start.getTime() + 3_600_000);
    api.routes.GET["/meetings/free-time"] = {
      data: [{ start: start.toISOString(), end: end.toISOString() }],
    };
    open("c2");
    await screen.findByRole("button", { name: "Say yes and send these" });
    await waitFor(() => expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(2));
    expect(screen.getByRole("button", { name: /December 15, 2:00 PM$/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("on a Sunday evening with no free time yet, opens the yes on the week ahead", async () => {
    vi.setSystemTime(new Date(2026, 11, 13, 19, 0));
    setUp({ lending: [lending()] }, thread([], { can_write: false }));
    open("c2");
    await screen.findByRole("button", { name: "Say yes and send these" });
    expect(screen.getByRole("button", { name: /December 14, 2:00 PM$/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /December 13,/ })).toBeNull();
  });

  it("declines after asking once", async () => {
    setUp({ lending: [lending()] }, thread([], { can_write: false }));
    api.routes.POST["/checkouts/{checkout_id}/decline"] = { status: 204 };
    open("c2");
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    expect(screen.getByText("Decline Theo’s checkout?")).toBeTruthy();
    const foot = screen.getByText("Decline Theo’s checkout?").parentElement as HTMLElement;
    fireEvent.click(within(foot).getByRole("button", { name: "Decline" }));
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/decline", {
        params: { path: { checkout_id: "c2" } },
      }),
    );
  });

  it("waits for the reader to pick once her yes and free time are sent (I1)", async () => {
    setUp(
      { lending: [lending({ status: "accepted", step: "pick_time", turn: "theirs" })] },
      thread([
        message({
          kind: "note",
          text: "You said yes.",
          sent_at: "2026-12-06T15:00:00Z",
          event: { kind: "said_yes", by_me: true, at: null },
        }),
      ]),
      meeting({ my_free_time: [{ start: inDays(2, 14), end: inDays(2, 16) }] }),
    );
    open("c2");
    expect(await screen.findByText("Waiting for Theo")).toBeTruthy();
    expect(screen.getByText("You said yes on December 6")).toBeTruthy();
  });

  it("tells the author she declined (I7), not the reader's line about her own book", async () => {
    setUp(
      {
        lending: [
          lending({
            status: "closed",
            step: "closed",
            turn: null,
            ended: "unavailable",
            ended_at: "2026-12-06T15:00:00Z",
            unavailable_because: "declined",
          }),
        ],
      },
      thread([], { can_write: false }),
    );
    open("c2");
    expect(await screen.findByText("You declined")).toBeTruthy();
    expect(screen.getByText("December 6")).toBeTruthy();
    expect(screen.queryByText("This book isn’t available right now.")).toBeNull();
  });

  it("says a request that lapsed had no answer by its day (I8)", async () => {
    setUp(
      {
        lending: [
          lending({
            status: "closed",
            step: "closed",
            turn: null,
            ended: "unavailable",
            ended_at: "2026-12-12T15:00:00Z",
            unavailable_because: "expired",
          }),
        ],
      },
      thread([], { can_write: false }),
    );
    open("c2");
    expect(await screen.findByText("No answer by December 12")).toBeTruthy();
    expect(screen.getByText("Closed")).toBeTruthy();
  });

  it("reports a problem to the team, with block for authors", async () => {
    setUp(
      { lending: [lending({ status: "accepted", step: "shared_times", turn: "theirs" })] },
      thread([message({ from_me: false, sender_name: "Theo Lindqvist" })]),
      meeting(),
    );
    api.routes.POST["/checkouts/{checkout_id}/report"] = { status: 204 };
    open("c2");
    fireEvent.click(await screen.findByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Report a problem" }));
    const dialog = screen.getByRole("dialog", { name: "Report a problem" });
    fireEvent.click(within(dialog).getByLabelText("Theo is selling something"));
    fireEvent.click(within(dialog).getByLabelText("Don’t let Theo check out my book again"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Send the report" }));
    expect(await screen.findByText(/we’ll write to you at bea@example.org/)).toBeTruthy();
    expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/report", {
      params: { path: { checkout_id: "c2" } },
      body: { reason: "selling", details: null, cancel: false, block: true },
    });
  });

  it("keeps the page out of reach while the report is open, and gives focus back", async () => {
    setUp(
      { lending: [lending({ status: "accepted", step: "shared_times", turn: "theirs" })] },
      thread([message({ from_me: false, sender_name: "Theo Lindqvist" })]),
      meeting(),
    );
    open("c2");
    const more = await screen.findByRole("button", { name: "More" });
    const page = [...document.body.children].find((element) => element.contains(more)) as HTMLElement;
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: "Report a problem" }));
    const dialog = screen.getByRole("dialog", { name: "Report a problem" });
    expect(page.inert).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(page.inert).toBe(false);
    expect(document.activeElement).toBe(more);
  });

  it("offers the quiet Unblock where the author blocked a reader", async () => {
    setUp(
      {
        lending: [
          lending({
            status: "closed",
            step: "closed",
            turn: null,
            ended: "closed",
            you_reported: true,
            can_unblock: true,
          }),
        ],
      },
      thread([message({ from_me: false, sender_name: "Theo Lindqvist" })], { can_write: false }),
    );
    api.routes.POST["/checkouts/{checkout_id}/unblock"] = { status: 204 };
    open("c2");
    const unblock = await screen.findByRole("button", { name: "Unblock Theo" });
    expect(unblock.className).toContain("button-quiet");
    fireEvent.click(unblock);
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/checkouts/{checkout_id}/unblock", {
        params: { path: { checkout_id: "c2" } },
      }),
    );
  });

  it("says only that the conversation is closed to the one who didn't report", async () => {
    setUp(
      { lending: [lending({ status: "closed", step: "closed", turn: null, ended: "closed" })] },
      thread([message({ from_me: false, sender_name: "Theo Lindqvist" })], { can_write: false }),
    );
    open("c2");
    expect(await screen.findByText("This conversation is closed.")).toBeTruthy();
    expect(screen.queryByText(/reported/)).toBeNull();
  });
});

it("shows the site's lost page when the checkout isn't there", async () => {
  setUp({});
  open("gone");
  expect(
    await screen.findByRole("heading", { level: 1, name: "That page isn’t on the shelf." }),
  ).toBeTruthy();
});

describe("the conversation stays live", () => {
  const first = message();
  const reply = message({
    id: "m2",
    kind: "message",
    from_me: false,
    text: "Tuesday works",
    sent_at: "2026-12-06T15:00:00Z",
  });
  const asked = (path: string) => api.GET.mock.calls.filter(([called]) => called === path).length;

  afterEach(() => {
    vi.useRealTimers();
  });

  async function openRoom() {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setUp({ reading: [reading()] }, thread([first]));
    open();
    await screen.findByText("Waiting for an answer");
  }

  it("shows the other's message within seconds, reading only the conversation", async () => {
    await openRoom();
    api.routes.GET["/messages/{checkout_id}"] = { data: thread([first, reply]) };
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(screen.getByText("Tuesday works")).toBeTruthy();
    expect(asked("/checkouts/{checkout_id}")).toBe(1);
  });

  it("reads the checkout too when the app has written a line", async () => {
    await openRoom();
    const line = message({ id: "n1", kind: "note", text: "The meeting moved.", from_me: false });
    api.routes.GET["/messages/{checkout_id}"] = { data: thread([first, line]) };
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(asked("/checkouts/{checkout_id}")).toBe(2);
  });

  it("rests when nobody has stirred, and reads at once when they do", async () => {
    await openRoom();
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
    const rested = asked("/messages/{checkout_id}");
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    // The slow poll alone: three in a minute.
    expect(asked("/messages/{checkout_id}") - rested).toBe(3);
    const before = asked("/messages/{checkout_id}");
    await act(async () => {
      fireEvent.pointerMove(window);
    });
    expect(asked("/messages/{checkout_id}") - before).toBe(1);
  });

  it("asks for nothing while the tab is hidden", async () => {
    await openRoom();
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    // Only what is polled: the cover's design is fetched once, whenever its effect gets to it.
    const polled = () => asked("/checkouts/{checkout_id}") + asked("/messages/{checkout_id}");
    const before = polled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
      fireEvent.focus(window);
    });
    expect(polled()).toBe(before);
    hidden.mockRestore();
  });
});
