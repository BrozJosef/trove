import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WeekGrid } from "./WeekGrid";

const FROM = new Date(2026, 11, 9, 10, 0); // a Wednesday
const UNTIL = new Date(2026, 11, 30, 10, 0);
const EVENING = new Set([new Date(2026, 11, 10, 18, 0).getTime()]);

const grid = (slots: Set<number>) => (
  <WeekGrid mode="paint" slots={slots} from={FROM} until={UNTIL} onPaint={() => {}} narrow={false} />
);

/** The grid as it opens with no free time yet, its scroll position kept (a test's DOM has no layout to keep it). */
function openGrid() {
  const view = render(grid(new Set()));
  const body = view.container.querySelector(".wk-body") as HTMLElement;
  let top = body.scrollTop; // where it opened: 9 AM
  Object.defineProperty(body, "scrollTop", {
    get: () => top,
    set: (value: number) => {
      top = value;
    },
  });
  return { view, body };
}

afterEach(cleanup);

describe("the painting grid, when free time arrives after it", () => {
  it("scrolls to it", () => {
    const { view, body } = openGrid();
    view.rerender(grid(EVENING));
    // The latest hour the grid opens at (3 PM), which shows 6 PM.
    expect(body.scrollTop).toBe(276);
  });

  it("stays where the member scrolled to", () => {
    const { view, body } = openGrid();
    body.scrollTop = 40;
    view.rerender(grid(EVENING));
    expect(body.scrollTop).toBe(40);
  });

  it("stays put once they have painted", () => {
    const { view, body } = openGrid();
    fireEvent.click(screen.getByRole("button", { name: /December 10, 2:00 PM$/ }), { detail: 0 });
    view.rerender(grid(EVENING));
    expect(body.scrollTop).toBe(60);
  });
});
