import { useId, useRef, useState } from "react";
import { Button } from "../../ui/Button";
import { Floor } from "../../ui/Floor";
import { LibrarianRig } from "../../ui/rig";
import { type CwruDetails, CwruDetailsFields } from "../account/MemberContextFields";
import { ErrorMessage, IvTop } from "./InterviewFrame";
import { reducedMotion } from "./librarian/pen";
import "./Welcome.css";

// The welcome (InterviewWelcome, option 1; approved by Josef 2026-12-07): the Librarian arrives, says one line, and asks
// two things. One focal point: the spectacles, then the line in the serif. The setup is the white card on the floor of
// tone that becomes the answer box when the interview starts.

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const SEEN_KEY = "trove_welcome_seen:";

/** Where the spectacles and the card were when Start was pressed: the first question moves in from there. */
let intoPlaceFrom: { mark: DOMRect; card: DOMRect; floor: number } | null = null;
export function takeIntoPlace() {
  const from = intoPlaceFrom;
  intoPlaceFrom = null;
  return from;
}

/** The entrance plays on the first visit only; a return gets a hello in place. */
function firstVisit(userId: string): boolean {
  try {
    if (localStorage.getItem(SEEN_KEY + userId)) return false;
    localStorage.setItem(SEEN_KEY + userId, "1");
  } catch {
    // Without storage every visit is a first one: the entrance is short, and Start is live at once.
  }
  return true;
}

export function Welcome({
  userId,
  error,
  busy,
  initialDetails,
  onStart,
}: {
  userId: string;
  error: string | null;
  /** What the Librarian is doing after Start, said beside the button while it works. */
  busy: string | null;
  initialDetails: CwruDetails;
  onStart: (resume: File | null, details: CwruDetails) => void;
}) {
  const [details, setDetails] = useState(initialDetails);
  const [entrance] = useState(() => firstVisit(userId) && !reducedMotion());
  const [resume, setResume] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const titleId = useId();

  function pick(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setFileError("That isn’t a PDF. Choose a PDF, or start without one.");
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setFileError("That PDF is over 5 MB. Choose a smaller one, or start without it.");
      return;
    }
    setResume(file);
    // The picker is gone once a file is chosen; the keyboard goes to Remove, its way back.
    requestAnimationFrame(() => remove.current?.focus());
  }

  return (
    <div className="interview iv-welcome" data-entrance={entrance || undefined}>
      <IvTop />
      <Floor className="wl-floor" />
      {/* Outside the part that goes inert during the wait, so the wait is announced. */}
      <p className="iv-visually-hidden" role="status">
        {busy ?? ""}
      </p>
      <main className="wl-act" inert={Boolean(busy)} aria-busy={Boolean(busy)} aria-labelledby={titleId}>
        <div className="wl-who">
          <span className="wl-mark">
            <LibrarianRig expression={entrance ? "enter" : "hello"} then={busy ? "wink" : "listen"} floor />
          </span>
          <p className="wl-name">The Librarian</p>
        </div>
        <h1 id={titleId} className="wl-say iv-say" tabIndex={-1}>
          What you tell me becomes the chapters of your book.
        </h1>
        <div className="wl-card">
          <div className="wl-fields">
            <div className="wl-cwru">
              <CwruDetailsFields value={details} onChange={setDetails} />
            </div>
            <fieldset className="wl-resume">
              <legend>A résumé, if you like</legend>
              {/* biome-ignore lint/a11y/noStaticElementInteractions: a drop target for the mouse; "Choose a PDF" is the keyboard path */}
              <div
                className="wl-drop"
                data-dragging={dragging || undefined}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  pick(event.dataTransfer.files[0]);
                }}
              >
                {resume ? (
                  <>
                    <span className="wl-file">{resume.name}</span>
                    <button
                      ref={remove}
                      type="button"
                      className="button button-quiet"
                      onClick={() => {
                        setResume(null);
                        input.current?.focus();
                      }}
                    >
                      Remove
                    </button>
                  </>
                ) : (
                  <>
                    <span className="wl-drop-text">Drop a PDF here</span>
                    <label htmlFor={inputId} className="button button-secondary wl-choose">
                      Choose a PDF
                    </label>
                  </>
                )}
                <input
                  id={inputId}
                  ref={input}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="iv-visually-hidden"
                  tabIndex={resume ? -1 : undefined}
                  onChange={(event) => {
                    pick(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </div>
              {fileError && (
                <p className="message" role="status">
                  {fileError}
                </p>
              )}
            </fieldset>
            <ErrorMessage message={error} />
            {error && resume && (
              <button type="button" className="iv-textlink" onClick={() => onStart(null, details)}>
                Start without it
              </button>
            )}
          </div>
          <div className="wl-foot">
            {busy && (
              <span className="wl-wait" aria-hidden="true">
                {busy}
              </span>
            )}
            <Button
              onClick={() => {
                const mark = document.querySelector(".wl-mark svg");
                const card = document.querySelector(".wl-card");
                const floor = document.querySelector(".wl-floor");
                intoPlaceFrom =
                  mark && card && floor
                    ? {
                        mark: mark.getBoundingClientRect(),
                        card: card.getBoundingClientRect(),
                        floor: floor.getBoundingClientRect().height,
                      }
                    : null;
                onStart(resume, details);
              }}
              aria-busy={Boolean(busy)}
            >
              Start the interview
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}

/** While the interview loads: the welcome's floor and top, nothing on them. */
export function WelcomeShell({ children }: { children: string }) {
  return (
    <div className="interview iv-welcome" aria-busy="true">
      <IvTop />
      <Floor className="wl-floor" />
      <p className="iv-visually-hidden" role="status">
        {children}
      </p>
    </div>
  );
}

/** Coming back to an unfinished interview: Welcome 1's language, a return. The spectacles say hello in place (no
 * entrance), one line in the serif, where they left off in the sans, and one way back in. */
export function WelcomeBack({
  topic,
  error,
  onBack,
}: {
  /** What they were telling the Librarian last time; none when they left before saying anything of note. */
  topic: string | null;
  error: string | null;
  onBack: () => void;
}) {
  const titleId = useId();
  return (
    <div className="interview iv-welcome wl-back">
      <IvTop />
      <Floor className="wl-floor" />
      <main className="wl-act" aria-labelledby={titleId}>
        <div className="wl-who">
          <span className="wl-mark">
            <LibrarianRig expression="hello" then="listen" floor />
          </span>
          <p className="wl-name">The Librarian</p>
        </div>
        <h1 id={titleId} className="wl-say iv-say" tabIndex={-1}>
          Welcome back.
        </h1>
        {topic && <p className="wl-line">Last time you were telling me about {topic}.</p>}
        <ErrorMessage message={error} />
        <Button onClick={onBack}>Back to the question</Button>
      </main>
    </div>
  );
}
