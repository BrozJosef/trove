import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeAuth, signedIn, signedOut, unsure } from "../../test/fakeAuth";
import { joinReturn } from "../auth/joinReturn";
import { AskButton } from "./AskButton";

vi.mock("../auth/AuthProvider", async (original) => ({
  ...(await original<typeof import("../auth/AuthProvider")>()),
  useAuth: () => fakeAuth.value,
}));

afterEach(cleanup);

function renderButton(canCheckOut: boolean) {
  render(
    <MemoryRouter>
      <AskButton bookId="b1" canCheckOut={canCheckOut} />
    </MemoryRouter>,
  );
}

describe("Ask to check out on a book that can't be checked out (unclaimed or a sample)", () => {
  it.each([
    ["a member", signedIn],
    ["a visitor", signedOut],
  ])("is shown disabled to %s, with nothing to follow", (_who, signIn) => {
    signIn();
    renderButton(false);
    const button = screen.getByRole("button", { name: "Ask to check out" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stays a link on any other book", () => {
    signedIn();
    renderButton(true);
    expect(screen.getByRole("link", { name: "Ask to check out" }).getAttribute("href")).toBe(
      "/checkouts/new/b1",
    );
  });
});

describe("Ask to check out as a visitor", () => {
  it("opens Join with the book kept for after the code, on a phone as on desktop", () => {
    signedOut();
    renderButton(true);
    const link = screen.getByRole("link", { name: "Ask to check out" });
    expect(link.getAttribute("href")).toBe("/sign-up");
    fireEvent.click(link);
    expect(joinReturn()).toEqual({ kind: "checkout", bookId: "b1", title: undefined });
  });
});

describe("Ask to check out while the account can't be checked", () => {
  it("goes to the request, which retries by itself, never to Join", () => {
    unsure();
    renderButton(true);
    expect(screen.getByRole("link", { name: "Ask to check out" }).getAttribute("href")).toBe(
      "/checkouts/new/b1",
    );
  });
});
