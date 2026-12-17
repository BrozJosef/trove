import type { AwayReason } from "../../api/errors";
// What the interview screens need from the backend. The screens talk only to this interface, so the
// local fake (fakeInterviewClient.ts) and the real API client are interchangeable.

export type Phase = "sweep" | "dig" | "shape";

export interface TitleOption {
  id: string;
  title: string;
  /** One line on why this title is the member. */
  why: string;
}

export interface DraftChapter {
  id: string;
  title: string;
  /** 3–5 sentences in the member's voice: what readers and the author both see. */
  text: string;
  /** The member's own words behind this chapter. Only they ever see them. */
  quotes: string[];
}

export interface DraftBook {
  title: string;
  authorName: string;
  /** The back-cover blurb, in the member's own voice. Null on books written before blurbs. */
  blurb: string | null;
  /** What to ask the author about: up to four short topics, on the author's plate. */
  askMeAbout?: string[];
  chapters: DraftChapter[];
  /** The book's id and chosen cover design, for its art (ui/art/bookArt.ts). Absent before the book is saved. */
  bookId?: string;
  design?: string | null;
  /** The plate's CWRU line, as readers see it ("Computer Science · 2027"); null when the member gave neither. */
  authorCwru?: { line: string; verified: boolean } | null;
}

/** One proposed change to a book on the shelf. Nothing here is live until the member confirms. */
export interface ProposedChange {
  id: string;
  kind: "new" | "improve" | "remove";
  /** One line, to the member, on what this adds. */
  note: string;
  title: string;
  text: string;
  /** What's in the book now. Null for a new chapter. A removal has only this. */
  now: { title: string; text: string } | null;
}

// ---------- The Librarian (docs/archive/librarian-plan.md) ----------

/** What the Librarian draws on the answer. A strike's note is the better word; a question's note is the question,
 *  over a dotted underline; a circle is a loop around a short phrase (LibMarks, Josef 2026-12-08). */
export type MarkMove = "underline" | "strike" | "note" | "circle" | "question" | "highlight";

/** A mark on the member's exact words: whole words, `occurrence` 1 for the first. */
export interface LibMark {
  id: string;
  move: MarkMove;
  anchor: string;
  occurrence: number;
  note: string | null;
}

/** Everything the Librarian left so far, so going back and resuming show exactly what was there. */
export interface LibrarianView {
  /** How many answers came before this one. The first question gets no idle lines. */
  answered: number;
  /** The marks on the answer being written. */
  marks: LibMark[];
  silent: boolean;
}

/** One look at the answer while the member types. */
export interface NotesLook {
  questionId: string;
  text: string;
  previousText: string;
  pasted: boolean;
  /** The member paused (typing or speaking) with a sentence still open: a look without a finished sentence. */
  paused?: boolean;
  /** The answer is being dictated: the Librarian reads past transcription slips and never marks one. */
  dictated?: boolean;
  /** Ids of the marks on screen. */
  shown: string[];
}

/** What the Librarian does now. Anything on screen that isn't kept or added is rubbed out. */
export interface NotesReply {
  silent: boolean;
  marks: { keep: string[]; add: LibMark[]; erase: string[] };
}

export type InterviewState =
  | {
      id: string;
      stage: "asking";
      /** The Librarian's marks. Absent where the API has none to give. */
      librarian?: LibrarianView | null;
      /** "adding" is a short new round on a shelved book: no phases, and a different way out. */
      round?: "first" | "adding";
      phase: Phase;
      question: string;
      /** Tells a repeated question from the one before. */
      questionId?: string;
      /** Adding to a book: "That's enough. Write the changes" may be offered. Always false in the first interview. */
      canFinish: boolean;
      /** True when there are answers from an earlier visit. */
      hasAnswers: boolean;
      /** "Last time you were telling me about…", for coming back. Null on a fresh interview. */
      lastTopic: string | null;
      /** A draft found too little, so the Librarian is asking for more. */
      needsMore?: boolean;
      /** Asking on past the turn-limit pause: no question count. The API's word, so a reload keeps it. */
      pastLimit?: boolean;
      /** "Most of the way there." The API's word, never a count. */
      nearlyDone?: boolean;
      /** The first interview's "Question N" from the API, counted as its hard stop counts; null in adding. */
      questionNumber?: number | null;
    }
  | {
      id: string;
      stage: "choosing";
      titles: TitleOption[];
      /** The book's one inside is written (it is the same under every title): Open my book opens at once. */
      insideReady?: boolean;
    }
  | {
      id: string;
      stage: "reviewing";
      book: DraftBook;
    }
  | { id: string; stage: "done"; book: DraftBook }
  /** The changes are being written in the background; `away`, they wait for the Librarian to come back. */
  | { id: string; stage: "writing"; away?: boolean; awayReason?: AwayReason }
  /** The first book's titles or chapters are being written, and the page was refreshed or left. */
  | {
      id: string;
      stage: "drafting";
      about: "titles" | "book";
      failed?: boolean;
      /** The writing stopped because the Librarian is away; it carries on once they're back and the page looks. */
      away?: boolean;
      awayReason?: AwayReason;
      retryTitle?: string;
      /** While the book is written: the three titles and the design chosen at the reveal, for the waiting book. */
      titles?: TitleOption[];
      design?: string | null;
      /** The Librarian's last line, held at the top during the wait. */
      closingLine?: string;
    }
  /** Paused at the turn limit with too few answers for a book, everything saved. Keep answering asks on until
   *  there are enough (the hard stop, Josef 2026-12-07). */
  | { id: string; stage: "notEnough" }
  | { id: string; stage: "writeFailed" }
  | {
      id: string;
      stage: "proposing";
      changes: ProposedChange[];
      /** The back cover as it stands. */
      blurb: string | null;
      /** What the member approved on an earlier visit, if they've decided anything. */
      approved?: string[] | null;
    }
  /** A round that earned no changes. The book is as it was. */
  | {
      id: string;
      stage: "nothing";
      /** The only thing to come of it named someone or somewhere, so it was left out. */
      droppedForNames?: boolean;
      /** What was caught, and what the member said, so they needn't retype it. */
      droppedWords?: string[];
    }
  /** Approved changes just went live. */
  | { id: string; stage: "updated"; book: DraftBook; canUndo: boolean };

/** Where a member's book stands, for My book. Reading this never asks the Librarian for anything. */
export type BookStage =
  | "none"
  | "interviewing"
  | "writingTitles"
  | "titles"
  | "writingBook"
  | "draft"
  | "shelf"
  | "adding"
  | "writing"
  | "writeFailed"
  | "changesWaiting";

export interface LastRound {
  empty: boolean;
  droppedForNames?: boolean;
  droppedWords?: string[];
}

/** The book's own text, as the member writes it. Saved means live on a shelved book. */
export interface BookEdit {
  title?: string;
  blurb?: string;
  /** The whole list of topics as it should be. */
  askMeAbout?: string[];
  /** A cover design: an art's id from ui/art/bookArt.ts. */
  design?: string;
}

export interface ChapterEdit {
  title?: string;
  text?: string;
}

export interface MyBook extends DraftBook {
  /** A book off the shelf can still be edited and added to; it just takes no new checkouts. */
  status: "draft" | "on_shelf" | "off_shelf";
  /** The last approved changes can still be taken back. */
  canUndo: boolean;
  /** When they were applied. */
  changedAt?: string | null;
  /** The cover design the author chose; none means the art comes from the book's id. */
  design?: string | null;
}

export interface Spark {
  id: string;
  chapterTitle: string;
}

/** My book's Librarian question: a round's waiting question, or the next round's, drawn ahead. */
export interface NextQuestion {
  questionId: string;
  question: string;
  roundOpen: boolean;
}

/** A failed call. Retryable when the Librarian (Claude) failed and nothing the member said was lost. */
export class InterviewError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
    /** 409: the interview isn't where this screen thought it was. */
    readonly conflict = false,
    /** On that 409, what was sent is what's already saved for that question. */
    readonly alreadySaved = false,
  ) {
    super(message);
  }
}

/** The call may never have reached the API, or its reply never came back: nobody knows what was saved. */
export class LostError extends Error {}

/** The Librarian (the AI) is away: the API's 503 `ai_unavailable`. Whatever the member sent was saved first. */
export class AwayError extends InterviewError {
  constructor(
    /** When to look again, from the 503's Retry-After; null when it gave none. */
    readonly retryAfterMs: number | null = null,
    readonly reason?: AwayReason,
  ) {
    super("The Librarian has stepped away for a little while.");
  }
}

export interface InterviewClient {
  /** The member's interview in progress, or null if they haven't started one. */
  current(): Promise<InterviewState | null>;
  start(resume: File | null): Promise<InterviewState>;
  answer(id: string, text: string): Promise<InterviewState>;
  /** Move past this question. Skips are never shown or counted. */
  skip(id: string): Promise<InterviewState>;
  /** The Librarian reads the answer as it's typed. Never throws for want of AI: it just adds nothing. */
  notes(look: NotesLook, signal?: AbortSignal): Promise<NotesReply>;
  /** Write the waiting question again, after an answer was saved but the next question failed. */
  askAgain(id: string): Promise<InterviewState>;
  /** Adding to a book: "That's enough. Write the changes." Words still in the field are saved first. */
  finish(id: string, answer?: string): Promise<InterviewState>;
  /** The title, and the cover design chosen with it at the reveal (set on the new book as it is saved). `ownTitle`, the
   * member's own words, takes the place of the chosen title when given. */
  chooseTitle(
    id: string,
    titleId: string,
    design?: string | null,
    ownTitle?: string,
  ): Promise<InterviewState>;
  /** The titles the member can still go back to, while reviewing. */
  otherTitles(id: string): Promise<TitleOption[]>;
  /** Pick another title. This writes the book again, so chapter edits may be replaced. */
  changeTitle(id: string, titleId: string): Promise<InterviewState>;
  removeChapter(id: string, chapterId: string): Promise<InterviewState>;
  putOnShelf(id: string): Promise<InterviewState>;

  // ---------- A book that grows (trove.md §3, §4) ----------
  stage(): Promise<BookStage>;
  /** The Librarian's next question for My book, or null when there is none to ask there. */
  nextQuestion(): Promise<NextQuestion | null>;
  /** Answers that question from My book: "saved" goes on to the interview; "stale" means the round moved on since it
   *  was drawn and nothing was saved. */
  answerNext(questionId: string, text: string): Promise<"saved" | "stale">;
  /** The member's book as it stands, or null. */
  myBook(): Promise<MyBook | null>;
  /** Open a short new round of questions on a shelved book. */
  reopen(): Promise<InterviewState>;
  retryWriting(id: string): Promise<InterviewState>;
  /** Try writing the first titles or book again, after it failed twice. */
  retryDrafting(about: "titles" | "book", titleId?: string): Promise<InterviewState>;
  /** Saved as the member presses, so "Decide later" means it on any device. */
  saveChoices(approved: string[]): Promise<void>;
  /** The back cover for exactly these approved changes. Null means there's nothing to rewrite. */
  blurbFor(approved: string[]): Promise<string | null>;
  /** `blurb` is text the member was shown and approved. Null keeps the back cover as it is. */
  applyChanges(approved: string[], blurb: string | null): Promise<InterviewState>;
  undoChanges(): Promise<void>;
  /** The back cover for the book without this chapter. */
  blurbWithout(chapterId: string): Promise<string | null>;
  removeFromShelf(chapterId: string, blurb: string | null): Promise<void>;
  /** A removal the member started and hasn't finished, if the only open change is that. */
  openRemoval(): Promise<{ chapterId: string; title: string } | null>;
  editBook(edit: BookEdit): Promise<MyBook>;
  editChapter(chapterId: string, edit: ChapterEdit): Promise<MyBook>;
  takeOffShelf(): Promise<MyBook>;
  putBackOnShelf(): Promise<MyBook>;
  /** Back out of a removal, leaving everything as it was and recording nothing as declined. */
  cancelRemoval(): Promise<void>;
  /** The last round changed nothing, so My book can say so rather than look untouched. */
  lastRound(): Promise<LastRound>;
  sparks(): Promise<Spark[]>;
  removeSpark(sparkId: string): Promise<void>;
}
