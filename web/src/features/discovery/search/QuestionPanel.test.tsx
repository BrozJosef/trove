import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Question } from "./contract";
import { QuestionPanel, shortLabel } from "./QuestionPanel";

const options = [
  { label: "Getting in, and the first year", token: "Getting in", book_ids: ["a"] },
  { label: "Staying", token: "Staying", book_ids: ["b", "c"] },
  { label: "Leaving", token: "Leaving", book_ids: ["c"] },
];
const asked = { type: "refine", need_token: "pre-med" } as const;

function show(question: Question) {
  const onAnswer = vi.fn();
  const onDismiss = vi.fn();
  render(<QuestionPanel question={question} onAnswer={onAnswer} onDismiss={onDismiss} />);
  return { onAnswer, onDismiss };
}

afterEach(cleanup);

describe("shortLabel", () => {
  it("keeps an answer's words up to the first comma", () => {
    expect(shortLabel("For a cause, not for profit")).toBe("For a cause");
    expect(shortLabel("Staying")).toBe("Staying");
  });
});

describe("QuestionPanel", () => {
  it("answers with a row's books, by click or by its number key", () => {
    const { onAnswer } = show({ question: "Which part?", kind: "choose", options, ...asked });
    // The focus stays where it was (the book up top and its Open): the number keys work from anywhere.
    expect(screen.getByRole("region", { name: "Which part?" })).not.toBe(document.activeElement);
    fireEvent.click(screen.getByRole("button", { name: /Staying/ }));
    expect(onAnswer).toHaveBeenLastCalledWith({
      reply: "Staying",
      label: "Staying",
      short: "Staying",
      bookIds: ["b", "c"],
    });
    fireEvent.keyDown(document, { key: "1" });
    expect(onAnswer).toHaveBeenLastCalledWith({
      reply: "Getting in, and the first year",
      label: "Getting in, and the first year",
      short: "Getting in",
      bookIds: ["a"],
    });
  });

  it("closes by its × or Esc, answering nothing (the books it refines stay up)", () => {
    const { onAnswer, onDismiss } = show({ question: "Which part?", kind: "choose", options, ...asked });
    fireEvent.click(screen.getByRole("button", { name: "Close the question" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledTimes(2);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("turns Something else into a field whose answer brings no books forward", () => {
    const { onAnswer } = show({ question: "Which part?", kind: "choose", options, ...asked });
    fireEvent.keyDown(document, { key: "4" });
    const field = screen.getByRole("textbox", { name: "Something else" });
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: "1" });
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "Moving abroad" } });
    fireEvent.submit(field);
    expect(onAnswer).toHaveBeenCalledWith({
      reply: "Moving abroad",
      label: "Moving abroad",
      short: "Moving abroad",
      bookIds: [],
    });
  });

  it("closes on Esc", () => {
    const { onDismiss } = show({ question: "Which part?", kind: "choose", options, ...asked });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalled();
  });

  it("answers a scale from the keyboard", () => {
    const { onAnswer } = show({ question: "How far in?", kind: "scale", options, ...asked });
    const slider = screen.getByRole("slider", { name: "Your answer" });
    expect(slider.getAttribute("aria-valuetext")).toBe("Staying");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    fireEvent.keyDown(slider, { key: "Enter" });
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ reply: "Leaving", bookIds: ["c"] }));
  });

  it("joins any number of choices, each book once", () => {
    const { onAnswer } = show({ question: "Which?", kind: "any", options, ...asked });
    const done = screen.getByRole("button", { name: "Done" }) as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Staying/ }));
    fireEvent.click(screen.getByRole("button", { name: /Leaving/ }));
    fireEvent.click(done);
    expect(onAnswer).toHaveBeenCalledWith({
      reply: ["Staying", "Leaving"],
      label: "Staying, Leaving",
      short: "Staying",
      bookIds: ["b", "c"],
    });
  });

  it("toggles a choose-any row by its number key", () => {
    const { onAnswer } = show({ question: "Which?", kind: "any", options, ...asked });
    fireEvent.keyDown(document, { key: "1" });
    fireEvent.keyDown(document, { key: "3" });
    fireEvent.keyDown(document, { key: "1" });
    expect(screen.getByRole("button", { name: /Getting in/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: /Leaving/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ reply: ["Leaving"] }));
  });
});
