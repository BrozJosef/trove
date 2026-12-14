import type { components } from "../../../api/schema";

// The Librarian's search events (docs/design/smart-search.md, "The API"). The route declares each event's model, so
// they come from the generated schema; only the pairing of an SSE event name with its data is written here.

type Schemas = components["schemas"];

export type Decision = Schemas["DoneEvent"]["decision"];
export type Option = Schemas["QuestionOption"];
/** The refine question: after the books, only for a vague need (Josef, 2026-12-10). */
export type Question = Schemas["RefineEvent"];
export type QuestionKind = Question["kind"];
export type Pick = Schemas["PickEvent"];
export type Thread = Schemas["SearchThread"];
export type LibrarianRequest = Schemas["LibrarianRequest"];
export type WordsResponse = Schemas["WordsResponse"];
export type WordsQuote = Schemas["WordsQuote"];

export type LibrarianEvent =
  | { event: "words"; data: Schemas["WordsEvent"] }
  | { event: "decision"; data: Schemas["DecisionEvent"] }
  | { event: "refine"; data: Question }
  | { event: "pick"; data: Pick }
  | { event: "heading"; data: Schemas["HeadingEvent"] }
  | { event: "try"; data: Schemas["TryEvent"] }
  | { event: "done"; data: Schemas["DoneEvent"] };
