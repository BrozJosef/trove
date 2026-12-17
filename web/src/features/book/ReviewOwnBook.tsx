import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { BOOK_ARTS, type BookArt } from "../../ui/art/bookArt";
import { Button } from "../../ui/Button";
import { useNarrow } from "../../ui/useNarrow";
import type { BookEdit, ChapterEdit, DraftBook } from "../interview/interviewClient";
import { reducedMotion } from "../interview/librarian/pen";
import type { OpeningFrom } from "../interview/RevealParts";
import { OwnBook } from "./OwnBook";
import { DesignStudio } from "./studio/DesignStudio";
import { useBookSaves } from "./useBookSaves";
import "./MyBookPage.css";
import "./ReviewOwnBook.css";

// The book before it goes on the shelf: My book's own book and its Edit toggle (Josef, 2026-12-10: "updated with the
// new My Book editable version"), with Put it on the shelf under it.

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M4 20l1.2-4.6L15.8 4.8a2 2 0 012.8 0l.6.6a2 2 0 010 2.8L8.6 18.8z" strokeWidth="2.4" />
    </svg>
  );
}

/** The spread's scale: the book screen's own way of fitting (1180 x 724, as one object), with room kept for what
 *  sits above the book and the row under it. */
function useSpreadScale() {
  const measure = () =>
    Math.max(0.7, Math.min(1, (window.innerWidth - 48) / 1180, (window.innerHeight - 210) / 724));
  const [scale, setScale] = useState(measure);
  useEffect(() => {
    const resized = () => setScale(measure());
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  });
  return scale;
}

export function ReviewOwnBook({
  book,
  art,
  opening,
  openFrom,
  canRemove,
  onEditBook,
  onEditChapter,
  onRemove,
  onShelve,
  busy,
  others,
  notes,
}: {
  book: DraftBook;
  /** The reveal's watercolour, until the book has one of its own. */
  art?: BookArt;
  /** Arriving straight from the pick: the book comes forward closed and opens. */
  opening?: boolean;
  /** Opening from the reveal's book: the closed cover starts over this box. */
  openFrom?: OpeningFrom | null;
  canRemove: boolean;
  onEditBook: (edit: BookEdit) => Promise<void>;
  onEditChapter: (chapterId: string, edit: ChapterEdit) => Promise<void>;
  onRemove: (chapterId: string) => Promise<unknown>;
  /** Put it on the shelf: only once every save under way has landed. */
  onShelve: () => void;
  busy: boolean;
  /** See the other titles, in the row under the book. */
  others: ReactNode;
  /** Said under the book after a change. */
  notes?: ReactNode;
}) {
  const narrow = useNarrow();
  const scale = useSpreadScale();
  const [editing, setEditing] = useState(false);
  const [designing, setDesigning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [designProblem, setDesignProblem] = useState<string | null>(null);
  const shown = BOOK_ARTS.find((item) => item.id === book.design) ?? art ?? null;
  // Out of the designs, the keyboard goes back to the brush that opened them.
  const backToBrush = useRef(false);
  useEffect(() => {
    if (designing || !backToBrush.current) return;
    backToBrush.current = false;
    document.querySelector<HTMLElement>(".mb-design button")?.focus({ preventScroll: true });
  }, [designing]);
  const closeDesigns = () => {
    setDesignProblem(null);
    backToBrush.current = true;
    setDesigning(false);
  };
  const saves = useBookSaves();
  const shelvingNow = useRef(false);
  const page = useRef<HTMLDivElement>(null);
  // From the shelf's "Finish and shelve": "Put it on the shelf" comes into view, rather than waiting below the fold.
  const shelving = Boolean((useLocation().state as { shelve?: boolean } | null)?.shelve);
  const under = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on arrival
  useEffect(() => {
    if (!shelving) return;
    const timer = setTimeout(
      () =>
        under.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" }),
      opening ? 900 : 0,
    );
    return () => clearTimeout(timer);
  }, []);

  const onward = (
    <Button
      aria-busy={busy}
      onClick={async () => {
        if (shelvingNow.current) return;
        shelvingNow.current = true;
        // Never ahead of the member's last words, nor without them.
        const ready = await saves.readyToShelve();
        shelvingNow.current = false;
        if (ready) return onShelve();
        requestAnimationFrame(() =>
          page.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: "nearest" }),
        );
      }}
    >
      Put it on the shelf
    </Button>
  );

  return (
    <div
      ref={page}
      className="rev-own"
      data-opening={opening || undefined}
      style={{ "--rev-k": scale } as CSSProperties}
    >
      {/* Nothing is written above the book, but a screen reader still needs the page's heading, and arriving starts the
          keyboard there. */}
      <h1 className="iv-say iv-visually-hidden" tabIndex={-1}>
        Your book
      </h1>
      {designing && shown ? (
        <DesignStudio
          current={shown}
          title={book.title}
          author={book.authorName}
          busy={saving}
          error={designProblem}
          onBack={closeDesigns}
          onUse={async (chosen) => {
            if (chosen.id === shown.id) return closeDesigns();
            setSaving(true);
            setDesignProblem(null);
            try {
              await saves.wait(onEditBook({ design: chosen.id }));
              closeDesigns();
            } catch (reason) {
              setDesignProblem(reason instanceof Error ? reason.message : "That didn’t save. Try again.");
            } finally {
              setSaving(false);
            }
          }}
        />
      ) : (
        <>
          {/* Edit where My book has it: above the book, at its right (QC 2026-12-10). */}
          <div className="rev-head">
            <button
              type="button"
              className="button button-secondary mb-edit"
              aria-pressed={editing}
              onClick={() => setEditing((was) => !was)}
            >
              {!editing && <PencilIcon />}
              {editing ? "Done" : "Edit"}
            </button>
          </div>
          {/* A phone's pages aren't an OpenBook, and the way to the shelf finds the book by this class (shelveAway.ts). */}
          <div className={narrow ? "rev-book rv-open" : "rev-book"}>
            <OwnBook
              book={book}
              art={shown}
              editing={editing}
              canRemove={canRemove}
              saves={saves}
              onEditBook={onEditBook}
              onEditChapter={onEditChapter}
              onRemove={async (chapterId) => {
                await onRemove(chapterId);
              }}
              onDesign={() => setDesigning(true)}
              opening={
                opening ? { title: book.title, author: book.authorName, art: art, from: openFrom } : null
              }
            />
          </div>
          {notes}
          {/* The red button ends the row, under the book's right edge (Josef, 2026-12-07). */}
          <div className="rv-under" ref={under}>
            {/* A phone: the way on comes first, across the page, so it is in the first view under the book. */}
            {narrow && onward}
            {others}
            {!narrow && onward}
          </div>
        </>
      )}
    </div>
  );
}
