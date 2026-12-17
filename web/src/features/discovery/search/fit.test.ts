import { describe, expect, it } from "vitest";
import {
  between,
  fitAboveKeys,
  fitStage,
  frontHeight,
  KEYS_MIN_W,
  type Stack,
  underPanel,
  widest,
} from "./fit";

const STACK: Stack = { roomy: 443, tight: 204, lineless: 154 };
const front = (page: number, W: number) => page - frontHeight(W);

describe("fitting search to the window's height (Josef 2026-12-08)", () => {
  it("leaves a tall window as designed", () => {
    expect(fitStage(900, STACK, 300, 120)).toEqual({ squeeze: 0, W: 300, line: true });
  });

  it("closes the stack up first, keeping the books whole, just as far as it must", () => {
    const fit = fitStage(720, STACK, 300, 120);
    expect(fit.W).toBe(300);
    expect(fit.line).toBe(true);
    expect(fit.squeeze).toBeGreaterThan(0);
    expect(fit.squeeze).toBeLessThan(1);
    // The front book's top meets the stack's foot exactly.
    expect(front(720, 300)).toBeCloseTo(between(STACK.roomy, STACK.tight, fit.squeeze));
  });

  it("then makes the books smaller, never past the stack", () => {
    for (const page of [600, 500, 390]) {
      const fit = fitStage(page, STACK, 300, 120);
      expect(fit.squeeze).toBe(1);
      expect(fit.W).toBeLessThan(300);
      expect(front(page, fit.W)).toBeGreaterThanOrEqual(STACK.tight);
    }
  });

  it("then lets the line go, the books at their smallest", () => {
    const fit = fitStage(340, STACK, 300, 120);
    expect(fit).toEqual({ squeeze: 1, W: 120, line: false });
    expect(front(340, fit.W)).toBeGreaterThanOrEqual(STACK.lineless as number);
  });

  it("keeps a line that never goes, the books at their smallest", () => {
    const fit = fitStage(300, { roomy: 475, tight: 232 }, 300, 120);
    expect(fit).toEqual({ squeeze: 1, W: 120, line: true });
  });

  it("shrinks smoothly as the window does: nothing jumps", () => {
    let was = fitStage(1000, STACK, 300, 120);
    for (let page = 999; page >= 360; page--) {
      const fit = fitStage(page, STACK, 300, 120);
      expect(fit.squeeze).toBeGreaterThanOrEqual(was.squeeze);
      expect(was.W - fit.W).toBeLessThanOrEqual(1);
      expect(fit.W).toBeLessThanOrEqual(was.W);
      if (!was.line) expect(fit.line).toBe(false);
      was = fit;
    }
  });
});

describe("the books in a short window (Josef 2026-12-16)", () => {
  it("get smaller before they crowd the line, and keep the design's size at its own heights", () => {
    expect(widest(900, 80, 300, 120, false)).toBe(300);
    expect(widest(720, 80, 300, 120, false)).toBe(266);
    expect(widest(750, 56, 196, 110, true)).toBe(196);
    expect(widest(553, 56, 196, 110, true)).toBe(170);
    expect(widest(200, 80, 300, 120, false)).toBe(120);
  });
});

describe("search above a touch keyboard (Josef 2026-12-16)", () => {
  const PHONE: Stack = { roomy: 359, tight: 173, lineless: 112 };

  it("makes the books smaller, with the line gone and over a third of the height left for the spectacles", () => {
    for (const page of [251, 293, 414, 486]) {
      const fit = fitAboveKeys(page, 56, PHONE, 196, 110, false);
      expect(fit.line).toBe(false);
      expect(fit.W).toBeLessThan(196);
      expect(front(page, fit.W) - 56).toBeGreaterThan(0.36 * (page - 56));
    }
  });

  it("keeps the line on a tall tablet, where the stage above the keyboard still has room for it", () => {
    expect(fitAboveKeys(776, 80, STACK, 300, 120, true)).toEqual(fitStage(776, STACK, 259, 120));
    expect(fitAboveKeys(326, 80, STACK, 300, 120, true).line).toBe(false);
  });

  it("never makes them larger than without it, nor smaller than their least", () => {
    expect(fitAboveKeys(900, 56, PHONE, 140, 110, false).W).toBe(140);
    expect(fitAboveKeys(150, 80, STACK, 120, 120, true).W).toBe(KEYS_MIN_W);
  });
});

describe("the wheel under the Librarian's question (800x500 and 844x390)", () => {
  const room = { gap: 24, shown: 12, lift: 46, clear: 8 };

  it("doesn't move when the books already stand clear of the panel", () => {
    expect(underPanel(497, 390, 900, room)).toEqual({ sink: 0, lift: 46 });
  });

  it("sinks just far enough that the panel and the books don't meet (800x500)", () => {
    // The panel ends at 366; the front book's top at its smallest would be at 339.
    const { sink, lift } = underPanel(339, 366, 500, room);
    expect(339 + sink).toBe(366 + 24);
    // A hovered choice's books come up, but stay under the panel.
    expect(339 + sink - lift).toBeGreaterThanOrEqual(366 + 8);
    expect(lift).toBeGreaterThan(0);
  });

  it("keeps the front book's top in view when the window has no room under the panel (844x390)", () => {
    const { sink, lift } = underPanel(300, 366, 390, room);
    expect(300 + sink).toBe(390 - 12);
    expect(300 + sink).toBeGreaterThan(366);
    expect(300 + sink - lift).toBeGreaterThanOrEqual(366 + 8);
  });
});
