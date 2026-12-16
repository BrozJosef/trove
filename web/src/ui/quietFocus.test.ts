import { afterEach, describe, expect, it } from "vitest";
import { returnFocus, usingKeys } from "./quietFocus";

const book = () => {
  const button = document.createElement("button");
  document.body.append(button);
  return button;
};
const press = (key: string, repeat = false) =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key, repeat }));

describe("returnFocus", () => {
  afterEach(() => document.body.replaceChildren());

  it("tells a key from a pointer", () => {
    press("Enter");
    expect(usingKeys()).toBe(true);
    window.dispatchEvent(new Event("pointerdown"));
    expect(usingKeys()).toBe(false);
  });

  it("gives a book opened by keys its focus back as it was", () => {
    const opener = book();
    returnFocus(opener, true);
    expect(document.activeElement).toBe(opener);
    expect(opener.dataset.quiet).toBeUndefined();
  });

  it("gives one opened by a pointer its focus quietly, until focus moves", () => {
    const opener = book();
    returnFocus(opener, false);
    expect(document.activeElement).toBe(opener);
    expect(opener.dataset.quiet).toBe("");
    opener.blur();
    expect(opener.dataset.quiet).toBeUndefined();
  });

  it("shows where focus is at the next key, but not for an Esc still held", () => {
    const opener = book();
    returnFocus(opener, false);
    press("Escape", true);
    expect(opener.dataset.quiet).toBe("");
    press("ArrowRight");
    expect(opener.dataset.quiet).toBeUndefined();
  });
});
