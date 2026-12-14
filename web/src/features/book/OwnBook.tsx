import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import type { BookArt } from "../../ui/art/bookArt";
import { pageInk } from "../../ui/art/bookArt";
import { useNarrow } from "../../ui/useNarrow";
import {
  AuthorPlate,
  ChapterText,
  Contents,
  type ContentsChapter,
  Scene,
  Topics,
} from "../discovery/BookPages";
import { COUNT_BLURB_FROM, MAX_BLURB, MAX_BOOK_TITLE, MAX_CHAPTER_TITLE } from "../interview/InterviewPage";
import type { BookEdit, ChapterEdit, DraftBook } from "../interview/interviewClient";
import { AutoField, OpenBook, type OpeningFrom } from "../interview/RevealParts";
import { type BookSaves, useBookSaves } from "./useBookSaves";
import "./OwnBook.css";

// My book (board MyBookEdit, approved by Josef 2026-12-09; docs/design/system.md, "Build handoff: the book, reading and
// editing"): the member's book set exactly as readers see it, the same pages as the reader (BookPages.tsx). Edit, in
// the page's header, puts a field on everything that can be changed, where it is: the summary and the topics on the
// plate, the title, each chapter's title and text, and a brush on the scene for the design. Everything saves as it's
// typed. On a phone, one page at a time under tabs: the author, the contents, a chapter.

type Page = { kind: "author" } | { kind: "contents" } | { kind: "chapter"; id: string };

/** As many topics as the plate shows (Josef, 2026-12-09: up to 3), each short enough for one chip (24, books/models.py). */
const MAX_TOPICS = 3;
const MAX_TOPIC = 24;

function BrushIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M14.5 4.5l5 5-7.5 7.5-5-5z" strokeWidth="2" strokeLinejoin="round" />
      <path d="M7 12c-2.5 0-4 1.6-4 4v4h4c2.4 0 4-1.5 4-4" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function Cross() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M2 2l8 8M10 2l-8 8" strokeWidth="2" />
    </svg>
  );
}

/** The topics, editing: a cross in each chip, and while there's room a dashed "+ Add a topic" that becomes the input.
 *  Enter adds what's written; Escape, or leaving it empty, drops it. Every change saves the whole list. */
function TopicsEditor({
  topics,
  onSave,
  track,
}: {
  topics: readonly string[];
  onSave: (topics: string[]) => Promise<void>;
  track: (save: Promise<void>) => void;
}) {
  const [list, setList] = useState<string[]>([...topics]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const joined = topics.join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the saved list, by its content
  useEffect(() => setList([...topics]), [joined]);
  const save = (next: string[]) => {
    setList(next);
    track(onSave(next));
  };
  const finish = (keep: boolean) => {
    const topic = draft.trim();
    setAdding(false);
    setDraft("");
    if (keep && topic && !list.some((item) => item.toLowerCase() === topic.toLowerCase()))
      save([...list, topic]);
    requestAnimationFrame(() => addButton.current?.focus());
  };
  return (
    <Topics topics={list}>
      <ul className="bp-chips mb-chips">
        {list.map((topic) => (
          <li key={topic}>
            <span>{topic}</span>
            <button
              type="button"
              aria-label={`Remove ${topic}`}
              onClick={() => save(list.filter((item) => item !== topic))}
            >
              <Cross />
            </button>
          </li>
        ))}
        {list.length < MAX_TOPICS &&
          (adding ? (
            <li className="mb-adding">
              <input
                // biome-ignore lint/a11y/noAutofocus: the chip the member just pressed becomes this input
                autoFocus
                aria-label="New topic"
                maxLength={MAX_TOPIC}
                size={Math.max(8, draft.length + 1)}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    finish(true);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    finish(false);
                  }
                }}
                onBlur={() => finish(true)}
              />
            </li>
          ) : (
            <li className="mb-add">
              <button type="button" ref={addButton} onClick={() => setAdding(true)}>
                + Add a topic
              </button>
            </li>
          ))}
      </ul>
    </Topics>
  );
}

export function OwnBook({
  book,
  art,
  editing,
  canRemove,
  onEditBook,
  onEditChapter,
  onRemove,
  onDesign,
  opening,
  saves: given,
}: {
  book: DraftBook;
  art: BookArt | null;
  /** Edit is pressed: everything that can be changed is a field. */
  editing: boolean;
  canRemove: boolean;
  onEditBook: (edit: BookEdit) => Promise<void>;
  onEditChapter: (chapterId: string, edit: ChapterEdit) => Promise<void>;
  /** Saves under way have landed by the time this is called. */
  onRemove: (chapterId: string) => Promise<void>;
  /** The brush on the scene: the designs open. */
  onDesign: () => void;
  /** Before it's shelved, arriving from the reveal: the spread opens from the closed cover (OpenBook). */
  opening?: { title: string; author: string; art?: BookArt; from?: OpeningFrom | null } | null;
  /** Kept by the page when it needs to know what's unsaved (Put it on the shelf). */
  saves?: BookSaves;
}) {
  const narrow = useNarrow();
  const [chosenPage, setPage] = useState<Page>(() => ({ kind: narrow ? "author" : "contents" }));
  // The spread has no page of its own for the author: the plate is the contents' left-hand page.
  const page: Page = !narrow && chosenPage.kind === "author" ? { kind: "contents" } : chosenPage;
  const tabRow = useRef<HTMLElement>(null);
  const [confirming, setConfirming] = useState(false);
  const own = useBookSaves();
  const { track, report, settled, lost, failed } = given ?? own;
  /** A field's two lines to the book: its saves, and whether it can't save. */
  const tracked = (key: string) => ({
    track: (save: Promise<void>) => track(key, save),
    onProblem: (problem: string | null, retry: () => void) => report(key, problem ? retry : null),
  });
  // Moving to another page puts the keyboard on its heading, rather than on a button that's gone.
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the page changes, by design
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    const row = tabRow.current;
    if (!row) return;
    // A new page starts at its top, under the tabs, and its tab is in view in the row.
    const holder = row.parentElement;
    if (holder && holder.getBoundingClientRect().top < 0)
      window.scrollTo({ top: window.scrollY + holder.getBoundingClientRect().top });
    row
      .querySelector<HTMLElement>("[aria-current]")
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [chosenPage]);
  const chapter = page.kind === "chapter" ? book.chapters.find((item) => item.id === page.id) : undefined;
  const at = chapter ? book.chapters.indexOf(chapter) : -1;
  useEffect(() => {
    if (page.kind === "chapter" && !chapter) setPage({ kind: "contents" });
  }, [page, chapter]);
  useEffect(() => {
    if (!editing) setConfirming(false);
  }, [editing]);
  const go = (next: Page) => {
    moved.current = true;
    setConfirming(false);
    setPage(next);
  };
  const current = (next: Page) =>
    next.kind === page.kind && (next.kind !== "chapter" || (page.kind === "chapter" && page.id === next.id))
      ? true
      : undefined;
  // The pages in order, for the lifted corners: the contents, then each chapter.
  const order: Page[] = [
    { kind: "contents" },
    ...book.chapters.map((item): Page => ({ kind: "chapter", id: item.id })),
  ];
  const here = order.findIndex((item) => current(item));
  const after = order[here + 1];
  const before = here > 0 ? order[here - 1] : undefined;
  const toChapter = (number: number) => {
    const target = book.chapters[number - 1];
    if (target) go({ kind: "chapter", id: target.id });
  };
  const listed: ContentsChapter[] = book.chapters.map((item) => ({
    id: item.id,
    title: item.title,
  }));
  const topics = book.askMeAbout ?? [];

  const tabs = (
    <nav className="rv-tabs" aria-label="Pages of this book">
      <button
        type="button"
        aria-current={current({ kind: "contents" }) && "page"}
        onClick={() => go({ kind: "contents" })}
      >
        Contents
      </button>
      {book.chapters.map((item, index) => (
        <button
          key={item.id}
          type="button"
          aria-label={`Chapter ${index + 1}`}
          aria-current={current({ kind: "chapter", id: item.id }) && "page"}
          onClick={() => go({ kind: "chapter", id: item.id })}
        >
          {index + 1}
        </button>
      ))}
    </nav>
  );

  /** The author's plate: as readers see it, or with the summary and the topics as fields. */
  const plate = (
    // On a phone the plate has no box and My book no fixed foot, so the sun would sit behind the words: none there.
    // With its CWRU line, as readers see it: without it, the book screen taking over the review for Put it on the shelf
    // added it mid-close (QC, 2026-12-10).
    <AuthorPlate
      author={book.authorName}
      cwru={book.authorCwru}
      summary={book.blurb}
      topics={topics}
      withSun={!narrow}
    >
      {editing ? (
        <>
          <AutoField
            label="Summary"
            {...tracked("summary")}
            grow
            className="mb-f-summary"
            max={MAX_BLURB}
            countFrom={COUNT_BLURB_FROM}
            value={book.blurb ?? ""}
            onSave={(blurb) => onEditBook({ blurb })}
          />
          <TopicsEditor
            topics={topics}
            track={(save) => track("topics", save)}
            onSave={(askMeAbout) => onEditBook({ askMeAbout })}
          />
        </>
      ) : undefined}
    </AuthorPlate>
  );

  const bookTitle = (level: 1 | 2) =>
    editing ? (
      <>
        <h2 className="visually-hidden" ref={heading} tabIndex={-1}>
          Contents
        </h2>
        <AutoField
          label="Title"
          {...tracked("title")}
          grow
          className="mb-f-title"
          max={MAX_BOOK_TITLE}
          value={book.title}
          onSave={(title) => onEditBook({ title })}
        />
      </>
    ) : level === 1 ? (
      <h2 className="mb-book-title" ref={heading} tabIndex={-1}>
        {book.title}
      </h2>
    ) : (
      <h2 className="mb-book-title" ref={heading} tabIndex={-1}>
        {book.title}
      </h2>
    );

  /** The scene at a page's foot; editing, the brush that changes the design sits in its corner. */
  const scene = (withBrush: boolean) => (
    <>
      {art && <Scene src={art.page} whole={withBrush} />}
      {withBrush && editing && (
        <span className="mb-design">
          <button type="button" aria-label="Change the design" onClick={onDesign}>
            <BrushIcon />
          </button>
          <span className="mb-tip" aria-hidden="true">
            Change the design
          </span>
        </span>
      )}
    </>
  );

  const removal = chapter && editing && canRemove && !failed && (
    <div className="mb-remove">
      {confirming ? (
        <>
          <b>Remove this chapter?</b>
          <button
            type="button"
            className="button button-quiet"
            aria-label={`Remove ${chapter.title}`}
            onClick={async () => {
              setConfirming(false);
              await settled();
              moved.current = true;
              await onRemove(chapter.id);
            }}
          >
            Remove
          </button>
          <button type="button" className="button button-quiet" onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" className="button button-quiet" onClick={() => setConfirming(true)}>
          Remove this chapter
        </button>
      )}
    </div>
  );

  /** A chapter's own page: Chapter N, its title and its words, as fields while editing. */
  const chapterPage = chapter && (
    <article className="mb-chapter" aria-label={chapter.title}>
      <p className="mb-chapter-k">Chapter {at + 1}</p>
      {editing ? (
        <>
          <h2 className="visually-hidden" ref={heading} tabIndex={-1}>
            Chapter {at + 1}
          </h2>
          <AutoField
            key={`t-${chapter.id}`}
            label={`Chapter ${at + 1} title`}
            {...tracked(`title:${chapter.id}`)}
            grow
            className="mb-f-chtitle"
            max={MAX_CHAPTER_TITLE}
            value={chapter.title}
            onSave={(title) => onEditChapter(chapter.id, { title })}
          />
          <AutoField
            key={`s-${chapter.id}`}
            label={`Chapter ${at + 1} text`}
            {...tracked(`text:${chapter.id}`)}
            grow
            className="mb-f-text"
            value={chapter.text}
            onSave={(text) => onEditChapter(chapter.id, { text })}
          />
          {removal}
        </>
      ) : (
        <>
          <h2 className="mb-chapter-title" ref={heading} tabIndex={-1}>
            {chapter.title}
          </h2>
          {chapter.text && <ChapterText text={chapter.text} />}
        </>
      )}
    </article>
  );

  const problem = lost && !failed && (
    <p className="message message-error rv-problem" role="alert">
      <span>!</span>
      <span>{lost}</span>
    </p>
  );

  if (narrow) {
    const tab = (target: Page, name: ReactNode, label?: string) => (
      <button
        type="button"
        aria-label={label}
        aria-current={current(target) && "page"}
        onClick={() => go(target)}
      >
        {name}
      </button>
    );
    let leaf: ReactNode;
    if (page.kind === "author") {
      leaf = (
        <>
          <h2 className="visually-hidden" ref={heading} tabIndex={-1}>
            The author
          </h2>
          <div className="mb-phone-plate">{plate}</div>
        </>
      );
    } else if (page.kind === "contents") {
      leaf = (
        <div className="mb-phone-contents">
          {bookTitle(2)}
          <Contents chapters={listed} onOpen={toChapter} />
          {scene(true)}
        </div>
      );
    } else {
      leaf = chapterPage;
    }
    return (
      <div
        className="mb-own mb-phone"
        data-page={page.kind}
        data-editing={editing || undefined}
        style={art ? pageInk(art) : undefined}
      >
        <nav className="mb-tabs" aria-label="Pages of this book" ref={tabRow}>
          {tab({ kind: "author" }, "The author")}
          {tab({ kind: "contents" }, "Contents")}
          {book.chapters.map((item, index) => (
            <Fragment key={item.id}>
              {tab({ kind: "chapter", id: item.id }, index + 1, `Chapter ${index + 1}`)}
            </Fragment>
          ))}
        </nav>
        <div className="mb-leaf">{leaf}</div>
        {problem}
      </div>
    );
  }

  const left =
    page.kind === "contents" ? (
      <div className="mb-plate-side">{plate}</div>
    ) : (
      <>
        <div className="mb-words">
          <p className="mb-side-title">{book.title}</p>
          <p className="mb-side-by">{book.authorName}</p>
          <Contents chapters={listed} current={at + 1} onOpen={toChapter} />
        </div>
        {scene(false)}
      </>
    );
  const right =
    page.kind === "contents" ? (
      <>
        <div className="mb-words">
          {bookTitle(1)}
          <Contents chapters={listed} onOpen={toChapter} />
        </div>
        {scene(true)}
      </>
    ) : (
      chapterPage
    );

  return (
    <div
      className="mb-own"
      data-page={page.kind}
      data-editing={editing || undefined}
      style={art ? pageInk(art) : undefined}
    >
      <OpenBook
        label="Your book"
        opening={opening}
        left={
          <>
            {left}
            {before && (
              <button
                type="button"
                className="mb-curl mb-curl-back"
                aria-label="Turn back a page"
                onClick={() => go(before)}
              />
            )}
          </>
        }
        right={
          <>
            <div className="ib-head ib-head-right">{tabs}</div>
            {right}
            {/* Editing, the brush has the contents' corner. */}
            {after && !(editing && page.kind === "contents") && (
              <button
                type="button"
                className="mb-curl"
                aria-label="Turn the page"
                onClick={() => go(after)}
              />
            )}
          </>
        }
      />
      {problem}
    </div>
  );
}
