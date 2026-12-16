import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookCard } from "../BookReader";
import { browseStep, VisitorWheel } from "./VisitorWheel";

const book = (id: string): BookCard =>
  ({
    id,
    title: `Book ${id}`,
    author_name: `Author ${id}`,
    cover_style: "cover-1",
    design: null,
    blurb: null,
    unclaimed: false,
  }) as BookCard;

const CATALOG = ["b0", "b1", "b2", "b3", "b4", "b5", "b6"].map(book);

const settle = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

// Midway between Join and the books at 900px tall, half the spectacles stand on the lifted book.
const LIFT = 86;
const expression = () => document.querySelector(".sh-specs")?.getAttribute("data-expression");
/** How far a book stands above its place in the fan (its first translate's y). */
const liftOf = (id: string) => {
  const style = document.querySelector<HTMLElement>(`.sh-book[data-id="${id}"]`)?.style.transform ?? "";
  return -Number(/^translate\([-\d.]+px, (-?[\d.]+)px\)/.exec(style)?.[1] ?? 0);
};

// The board's window: at 900px tall nothing has to close up (fit.ts), so the numbers are the design's.
const height = window.innerHeight;
beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, "innerHeight", { value: 900, configurable: true });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("browseStep", () => {
  it("goes out and back along the wheel, never past its reach", () => {
    expect(Array.from({ length: 9 }, (_, at) => browseStep(at, 2))).toEqual([0, 1, 2, 1, 0, -1, -2, -1, 0]);
    expect(Array.from({ length: 5 }, (_, at) => browseStep(at, 1))).toEqual([0, 1, 0, -1, 0]);
    expect(browseStep(3, 0)).toBe(0);
  });
});

describe("the Librarian browses for a visitor", () => {
  it("says hello, reads its way along the wheel, and stops with a nod on the first key", async () => {
    const onJoin = vi.fn();
    const { rerender } = render(<VisitorWheel catalog={CATALOG} typed={false} onJoin={onJoin} />);
    expect(screen.queryByText(/Join, then tell me/)).toBeNull();
    // The books land (600ms, 40ms apart outwards), then the line (200ms on), Join (200ms after) and the spectacles.
    await settle(1400);
    expect(screen.getByText("Join, then tell me what you’re trying to figure out.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Join" })).toBeTruthy();
    expect(expression()).toBe("hello");
    // After hello, the middle book lifts and they read it.
    await settle(2000);
    expect(expression()).toBe("read");
    expect(liftOf("b0")).toBeCloseTo(LIFT, 0);
    // 4s on, they glide to the next book to the right (900ms): the first sinks back and the next lifts.
    await settle(5000);
    expect(liftOf("b0")).toBeCloseTo(0);
    expect(liftOf("b1")).toBeCloseTo(LIFT, 0);
    rerender(<VisitorWheel catalog={CATALOG} typed onJoin={onJoin} />);
    expect(expression()).toBe("nod");
    expect(liftOf("b1")).toBeCloseTo(0);
    // The browse is over; the line and Join stay.
    await settle(8000);
    expect(liftOf("b2")).toBeCloseTo(0);
    expect(screen.getByRole("button", { name: "Join" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(onJoin).toHaveBeenCalledOnce();
  });

  it("stops on a hover over Join", async () => {
    render(<VisitorWheel catalog={CATALOG} typed={false} onJoin={vi.fn()} />);
    await settle(3400);
    expect(expression()).toBe("read");
    fireEvent.pointerEnter(screen.getByRole("button", { name: "Join" }));
    expect(expression()).toBe("nod");
  });
});
