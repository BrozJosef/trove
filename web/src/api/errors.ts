/** For a call that never got an answer (the connection dropped): read like an API error, so one path shows it. */
export const NO_CONNECTION = { detail: "We couldn’t reach Trove. Check your connection and try again." };

/** What a member is told about a field they filled in wrong, the same before sending (the forms check first) and if
 *  the API refuses it (QC 2026-12-07: Pydantic's own words must never reach a page). */
export const FIELD_LINES = {
  password: "Your password needs at least 12 characters.",
  passwordLong: "Your password can be at most 128 characters.",
  passwordMissing: "Enter your password.",
  email: "Enter your email address.",
  emailInvalid: "That doesn’t look like an email address. Check it and try again.",
  names: "Enter your first and last name.",
  code: "Enter the 6-digit code from your email.",
} as const;

/** One issue from a FastAPI validation error (422). */
interface Issue {
  type?: string;
  loc?: (string | number)[];
  msg?: string;
  input?: unknown;
}

/** A field the member can see, by its API name, in their words. */
function fieldLine({ type = "", loc = [], input }: Issue): string | null {
  const field = String(loc.at(-1) ?? "");
  const missing = type === "missing" || type.endsWith("too_short") || input === "";
  if (field === "password" || field === "new_password") {
    if (type.endsWith("too_long")) return FIELD_LINES.passwordLong;
    return FIELD_LINES.password;
  }
  if (field === "email") return missing ? FIELD_LINES.email : FIELD_LINES.emailInvalid;
  if (field === "first_name" || field === "last_name") return FIELD_LINES.names;
  if (field === "code") return FIELD_LINES.code;
  return null;
}

/** Pydantic's built-in checks speak in types ("String should have at least 1 character"); said plainly instead. */
function plainLine({ type = "" }: Issue): string {
  if (type.endsWith("too_long")) return "That’s longer than Trove allows. Shorten it and try again.";
  if (type === "missing" || type.endsWith("too_short"))
    return "Something’s missing. Fill it in and try again.";
  return "Something here isn’t right. Check it and try again.";
}

function issueLine(issue: Issue): string {
  const known = fieldLine(issue);
  if (known) return known;
  // Our own validators' messages are written for members (Pydantic starts them "Value error, "); the field's API
  // name ("linkedin_url") is not, and nor is any of Pydantic's own wording.
  if (issue.type === "value_error" && issue.msg) return issue.msg.replace(/^Value error, /, "");
  return plainLine(issue);
}

// Turn a FastAPI error body ({"detail": ...}) into one sentence a member can read.
export function errorMessage(error: unknown): string {
  if (!error || typeof error !== "object" || !("detail" in error)) {
    return "Something went wrong. Please try again.";
  }
  const { detail } = error as { detail: unknown };
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // One line per problem, said once: two blank names are one "Enter your first and last name."
    const lines = [...new Set(detail.map((issue: Issue) => issueLine(issue ?? {})))];
    return lines.join(" ") || "Something went wrong. Please try again.";
  }
  return "Something went wrong. Please try again.";
}

/** The first thing wrong with a sign-in or join form, in the words the API's refusal would get, or null. Checked
 *  before sending, so a member hears about a short password at once rather than after a round trip. */
export function authFormProblem(fields: {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  /** A new password (join, reset): at least 12 characters. Otherwise any password but an empty one. */
  newPassword?: boolean;
  code?: string;
}): string | null {
  const { firstName, lastName, email, password, newPassword, code } = fields;
  if ((firstName !== undefined && !firstName.trim()) || (lastName !== undefined && !lastName.trim()))
    return FIELD_LINES.names;
  if (email !== undefined) {
    if (!email.trim()) return FIELD_LINES.email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return FIELD_LINES.emailInvalid;
  }
  if (code !== undefined && !/^[0-9]{6}$/.test(code.trim())) return FIELD_LINES.code;
  if (password !== undefined) {
    if (!password) return newPassword ? FIELD_LINES.password : FIELD_LINES.passwordMissing;
    if (newPassword && password.length < 12) return FIELD_LINES.password;
    if (password.length > 128) return FIELD_LINES.passwordLong;
  }
  return null;
}

/** Too many requests (429): said as what it is, never as a sign-in problem (QC 2026-12-06). */
export const BUSY_LINE = "The library is busy. Try again in a minute.";

/** How long a 429 asks us to wait, from its Retry-After, in milliseconds (at most `cap` seconds, two minutes by
 *  default); null if it says nothing usable. */
export function retryAfterMs(response: Response | undefined, cap = 120): number | null {
  const seconds = Number(response?.headers.get("Retry-After"));
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(seconds, cap) * 1000;
}

/** The API's one word for "the Librarian (the AI) is unavailable": a 503 with this code (ai-away contract). */
export const AI_UNAVAILABLE = "ai_unavailable";

/** Whether an error body says the Librarian is away. Its `detail` is a fallback the page never shows. */
export function isAway(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === AI_UNAVAILABLE);
}

export type AwayReason = "outage" | "billing" | "auth" | "budget";

const AWAY_REASONS: readonly unknown[] = ["outage", "billing", "auth", "budget"];

/** Why the Librarian is away, from an away error body; undefined for a reason this page doesn't know. */
export function awayReason(error: unknown): AwayReason | undefined {
  const reason = error && typeof error === "object" && "reason" in error ? error.reason : undefined;
  return AWAY_REASONS.includes(reason) ? (reason as AwayReason) : undefined;
}

/** The last four characters of the response's request id, for "Ref. 7Q2X" on the broke page; null without one. */
export function requestRef(response: Response | undefined): string | null {
  const id = response?.headers.get("X-Request-Id");
  return id ? id.slice(-4) : null;
}

/** Which error page a failed page load shows (docs/design/system.md, "when something goes wrong"). 404 and 403 look
 *  the same, so nobody learns that a page they can't open exists. */
export type PageErrorKind = "lost" | "broke" | "offline" | "away";

export function pageErrorKind(error: unknown, response: Response | undefined): PageErrorKind {
  if (!response) return "offline";
  if (response.status === 404 || response.status === 403) return "lost";
  if (response.status === 503 && isAway(error)) return "away";
  return "broke";
}
