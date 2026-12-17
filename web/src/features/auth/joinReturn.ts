// Where a visitor goes once they have joined (open browsing, docs/design/system.md Additions, approved by Josef
// 2026-12-06).
//   - "checkout": they asked to check out a book; they land on that book's request.
//   - "search": they focused search while signed out; they land back in search, with their words in the field.
// With neither, joining goes straight into the interview, with "Finish later" in its bar. The own-book gate keeps a
// "checkout" too, for longer: shelving the book leads back to that checkout (Josef, 2026-12-08).
// It is kept in local storage, not this tab's, because the code email's link opens a new tab (QC 2026-12-06), and
// for half an hour only, so an abandoned join can't steer a sign-in much later. Only the join flow reads it.

export type JoinReturn =
  | { kind: "checkout"; bookId: string; title?: string }
  | { kind: "search"; query?: string };

const RETURN_KEY = "trove_join_return";
const FINISH_LATER_KEY = "trove_finish_later";
// The name typed on the join page, kept for the code step's book (AuthLayout's keepJoiningName).
export const JOINING_NAME_KEY = "trove_joining_name";
const RETURN_MS = 30 * 60 * 1000;

function read(key: string, store: "local" | "session" = "session"): string | null {
  try {
    return (store === "local" ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null, store: "local" | "session" = "session"): void {
  try {
    const kept = store === "local" ? localStorage : sessionStorage;
    if (value === null) kept.removeItem(key);
    else kept.setItem(key, value);
  } catch {
    // Storage blocked: joining still works, and lands on the shelf.
  }
}

/** `lasts`: how long it's kept. A join is half an hour; the own-book gate's way back outlasts an interview. */
export function setJoinReturn(next: JoinReturn | null, lasts = RETURN_MS): void {
  write(RETURN_KEY, next ? JSON.stringify({ ...next, until: Date.now() + lasts }) : null, "local");
}

export function joinReturn(): JoinReturn | null {
  const kept = read(RETURN_KEY, "local");
  if (!kept) return null;
  try {
    const value = JSON.parse(kept) as JoinReturn & { until?: number };
    if (typeof value.until !== "number" || value.until < Date.now()) {
      setJoinReturn(null);
      return null;
    }
    if (value.kind === "checkout" && typeof value.bookId === "string")
      return {
        kind: "checkout",
        bookId: value.bookId,
        title: typeof value.title === "string" ? value.title : undefined,
      };
    if (value.kind === "search")
      return { kind: "search", query: typeof value.query === "string" ? value.query : undefined };
  } catch {
    // Unreadable: as if there were none.
  }
  return null;
}

export type Landing = { to: string; state?: { openSearch: true; query?: string } };

/** The place to land once joined, and the state to land with; the kept return is used up. */
export function takeJoinReturn(): Landing | null {
  const next = joinReturn();
  setJoinReturn(null);
  if (!next) return null;
  if (next.kind === "checkout") return { to: `/checkouts/new/${encodeURIComponent(next.bookId)}` };
  return { to: "/", state: { openSearch: true, query: next.query } };
}

/** Joined from the front page or "Create your own book": the interview offers "Finish later" instead of "Leave". */
export function markFinishLater(on: boolean): void {
  write(FINISH_LATER_KEY, on ? "1" : null);
}

export function finishingLater(): boolean {
  return read(FINISH_LATER_KEY) === "1";
}

/** The join is over, used or abandoned: forget where it was going and the name it was carrying. */
export function forgetJoin(): void {
  setJoinReturn(null);
  write(JOINING_NAME_KEY, null);
  write(JOIN_DRAFT_KEY, null);
}

/** Where a newly confirmed member goes, ending the join: the checkout or search they joined for, else the interview.
 *  `joining` false (a plain sign-in that still had to confirm) ignores any kept return. */
export function finishJoin(joining: boolean): Landing {
  const next = joining ? takeJoinReturn() : null;
  forgetJoin();
  if (next) return next;
  markFinishLater(true);
  return { to: "/interview" };
}

// What's typed into a join form, kept in this tab while the visitor reads the Terms of Use or the Privacy Policy and
// comes back (board LegalLinks, approved by Josef 2026-12-08). Never the password.
const JOIN_DRAFT_KEY = "trove_join_draft";
export type JoinDraft = {
  firstName: string;
  lastName: string;
  email: string;
  /** "At CWRU": Student and/or Alum, and Neither, which counts as an answer here but is never sent. */
  affiliations: ("current_student" | "alumni")[];
  neither: boolean;
};

export function joinDraft(): JoinDraft {
  try {
    const kept = JSON.parse(read(JOIN_DRAFT_KEY) ?? "null");
    if (kept && typeof kept === "object")
      return {
        firstName: String(kept.firstName ?? ""),
        lastName: String(kept.lastName ?? ""),
        email: String(kept.email ?? ""),
        affiliations: Array.isArray(kept.affiliations)
          ? (["current_student", "alumni"] as const).filter((one) => kept.affiliations.includes(one))
          : [],
        neither: kept.neither === true,
      };
  } catch {
    // Unreadable: start empty.
  }
  return { firstName: "", lastName: "", email: "", affiliations: [], neither: false };
}

export function keepJoinDraft(draft: JoinDraft | null): void {
  const empty =
    !draft ||
    (!draft.firstName &&
      !draft.lastName &&
      !draft.email &&
      draft.affiliations.length === 0 &&
      !draft.neither);
  write(JOIN_DRAFT_KEY, empty ? null : JSON.stringify(draft));
}
