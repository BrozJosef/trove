import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Spectacles } from "../../../ui/Spectacles";
import type { Option, Question } from "./contract";
import type { Answer } from "./useLibrarianSearch";

// The Librarian's one question (system.md, "The question" and Additions, "A question beside the answer"): it unfolds
// from the field's bottom edge, at the field's width. Since 2026-12-10 it refines books already on screen, so it can
// always be closed (its X, under the field's, or Esc) and they stay; the focus stays on the book and its Open. Its
// choices are groups of the matching books, so every answer has a book behind it. Three kinds: choose one (a wrapping
// row with number keys, the last "Something else" turning into a field), a scale (a slider with a notch per answer)
// and choose any (toggles, then Done). No counts, ever.

const MAX_CHOICES = 5;

/** How an answer reads in the field on a phone: its words up to the first comma, always in full. */
export function shortLabel(label: string): string {
  return label.split(",")[0]?.trim() || label.trim();
}

function single(option: Option): Answer {
  return {
    reply: option.label,
    label: option.label,
    short: shortLabel(option.label),
    bookIds: option.book_ids,
  };
}

export function QuestionPanel({
  question,
  onAnswer,
  onDismiss,
  mark,
  onPreview,
}: {
  question: Question;
  /** The reply, how it reads in the field, and the books it brings forward. */
  onAnswer: (answer: Answer) => void;
  onDismiss: () => void;
  /** Round 2: the Librarian's one pair of spectacles flies into this mark, so the panel draws none of its own. */
  mark?: (element: HTMLSpanElement | null) => void;
  /** Round 2: pointing or arrowing at an answer lifts its books out of the wheel; null when it leaves. */
  onPreview?: (bookIds: string[] | null) => void;
}) {
  const options = question.options.slice(0, MAX_CHOICES);
  const kind = question.kind;

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onDismiss]);

  return (
    <section className="sh-question" aria-labelledby="sh-question-line">
      <p className="sh-question-line">
        {mark ? <span className="sh-mark" ref={mark} aria-hidden="true" /> : <Spectacles />}
        <span className="sh-question-words" id="sh-question-line">
          {question.question}
        </span>
        <button
          type="button"
          className="sh-question-close"
          aria-label="Close the question"
          onClick={onDismiss}
        >
          {/* The field's own cross. */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
      </p>
      {kind === "scale" ? (
        <Scale options={options} onAnswer={onAnswer} />
      ) : kind === "any" ? (
        <Any options={options} onAnswer={onAnswer} />
      ) : (
        <Choose options={options} onAnswer={onAnswer} onPreview={onPreview} />
      )}
    </section>
  );
}

function Choose({
  options,
  onAnswer,
  onPreview,
}: {
  options: Option[];
  onAnswer: (answer: Answer) => void;
  onPreview?: (bookIds: string[] | null) => void;
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [own, setOwn] = useState("");
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const ownField = useRef<HTMLInputElement>(null);
  // "Something else" takes the last number.
  const elseKey = options.length + 1;

  function pick(index: number) {
    const option = options[index];
    if (!option) return;
    setChosen(index);
    onAnswer(single(option));
  }

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea")) return;
      const number = Number(event.key);
      if (!Number.isInteger(number) || number < 1) return;
      if (number <= options.length) {
        event.preventDefault();
        pick(number - 1);
      } else if (number === elseKey) {
        event.preventDefault();
        setWriting(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (writing) ownField.current?.focus();
  }, [writing]);

  return (
    <ol className="sh-choices">
      {options.map((option, index) => (
        <li key={option.label} style={{ "--at": index } as CSSProperties}>
          <button
            ref={(element) => {
              rows.current[index] = element;
            }}
            type="button"
            className="sh-choice"
            aria-pressed={chosen === index}
            onClick={() => pick(index)}
            onPointerEnter={() => onPreview?.(option.book_ids)}
            onPointerLeave={() => onPreview?.(null)}
            onFocus={() => onPreview?.(option.book_ids)}
            onBlur={() => onPreview?.(null)}
          >
            <span className="sh-choice-key" aria-hidden="true">
              {index + 1}
            </span>
            <span>{option.label}</span>
          </button>
        </li>
      ))}
      <li style={{ "--at": options.length } as CSSProperties}>
        {writing ? (
          <form
            className="sh-choice sh-choice-own"
            onSubmit={(event) => {
              event.preventDefault();
              const words = own.trim();
              if (words) onAnswer({ reply: words, label: words, short: shortLabel(words), bookIds: [] });
            }}
          >
            <span className="sh-choice-key" aria-hidden="true">
              {elseKey}
            </span>
            <input
              ref={ownField}
              value={own}
              onChange={(event) => setOwn(event.target.value)}
              aria-label="Something else"
              maxLength={200}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !own) {
                  event.stopPropagation();
                  setWriting(false);
                }
              }}
            />
          </form>
        ) : (
          <button type="button" className="sh-choice sh-choice-else" onClick={() => setWriting(true)}>
            <span className="sh-choice-key" aria-hidden="true">
              {elseKey}
            </span>
            <span>Something else</span>
          </button>
        )}
      </li>
    </ol>
  );
}

function Scale({ options, onAnswer }: { options: Option[]; onAnswer: (answer: Answer) => void }) {
  const [at, setAt] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const last = Math.max(1, options.length - 1);
  const shown = at ?? Math.floor(last / 2);

  function choose(index: number) {
    const clamped = Math.max(0, Math.min(options.length - 1, index));
    setAt(clamped);
    const option = options[clamped];
    if (option) onAnswer(single(option));
  }

  function fromPointer(clientX: number): number {
    const box = track.current?.getBoundingClientRect();
    if (!box || box.width === 0) return shown;
    return Math.round(((clientX - box.left) / box.width) * last);
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
    if (event.key in moves) {
      event.preventDefault();
      setAt(Math.max(0, Math.min(last, shown + (moves[event.key] ?? 0))));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(shown);
    }
  }

  return (
    <div
      className="sh-scale"
      data-untouched={at === null || undefined}
      style={{ "--at": shown / last } as CSSProperties}
    >
      <div
        ref={track}
        className="sh-scale-track"
        role="slider"
        tabIndex={0}
        aria-label="Your answer"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={shown}
        aria-valuetext={options[shown]?.label}
        onKeyDown={onKey}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setAt(fromPointer(event.clientX));
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) setAt(fromPointer(event.clientX));
        }}
        onPointerUp={(event) => choose(fromPointer(event.clientX))}
      >
        <span className="sh-scale-fill" />
        {options.map((option, index) => (
          <span
            key={option.label}
            className="sh-scale-notch"
            style={{ "--n": index / last } as CSSProperties}
          />
        ))}
        <span className="sh-scale-thumb" />
      </div>
      <div className="sh-scale-labels">
        {options.map((option, index) => (
          <button
            key={option.label}
            type="button"
            tabIndex={-1}
            style={{ "--n": index / last } as CSSProperties}
            data-end={index === 0 ? "start" : index === last ? "end" : undefined}
            onClick={() => choose(index)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Any({ options, onAnswer }: { options: Option[]; onAnswer: (answer: Answer) => void }) {
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  function toggle(index: number) {
    setChosen((now) => {
      const next = new Set(now);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }
  // Each row's number toggles it, as the badges say.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea")) return;
      const number = Number(event.key);
      if (!Number.isInteger(number) || number < 1 || number > options.length) return;
      event.preventDefault();
      toggle(number - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const picked = options.filter((_, index) => chosen.has(index));
  return (
    <div className="sh-any">
      <ul className="sh-choices">
        {options.map((option, index) => (
          <li key={option.label} style={{ "--at": index } as CSSProperties}>
            <button
              type="button"
              className="sh-choice"
              aria-pressed={chosen.has(index)}
              onClick={() => toggle(index)}
            >
              <span className="sh-choice-key sh-choice-check" aria-hidden="true">
                {chosen.has(index) ? "✓" : index + 1}
              </span>
              <span>{option.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="button button-secondary sh-any-done"
        disabled={!picked.length}
        onClick={() =>
          onAnswer({
            reply: picked.map((option) => option.label),
            label: picked.map((option) => option.label).join(", "),
            short: shortLabel(picked[0]?.label ?? ""),
            bookIds: [...new Set(picked.flatMap((option) => option.book_ids))],
          })
        }
      >
        Done
      </button>
    </div>
  );
}
