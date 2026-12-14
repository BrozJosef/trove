import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { api } from "../../api/client";
import { errorMessage, NO_CONNECTION } from "../../api/errors";
import { dayAt, dayAtShort, monthDay, parseApiDate, shortDay } from "./time";
import { type Checkout, firstName, type Thread as ThreadData, type ThreadMessage } from "./useCheckout";

// The conversation (boards CheckoutsReview, G1–G4): a quiet line at its beginning, bubbles (mine on the right, on
// the sunk paper), and centred lines for what someone did, worded for whoever is reading. The step that's due
// arrives as the newest item, under the last message; the box is docked at the foot.

/** The box's limit, and where its count starts to show (G2). */
export const MAX_MESSAGE = 1000;
const COUNT_FROM = 900;

/** What a line says, for this reader of it (checkouts-v2-api.md, Conversation). The API's text is the fallback. */
export function lineFor(message: ThreadMessage, checkout: Checkout): string {
  const event = message.event;
  const other = firstName(checkout.otherName);
  if (!event) return message.text;
  const mine = event.by_me;
  const who = mine ? "You" : other;
  const at = event.at ? parseApiDate(event.at) : null;
  switch (event.kind) {
    case "said_yes":
      return mine
        ? "You said yes and shared when you’re free."
        : `${other} said yes and shared when they’re free.`;
    case "checkout_cancelled":
      return `${who} cancelled the checkout.`;
    case "meeting_cancelled":
      return `${who} cancelled the meeting.`;
    case "free_time_shared":
      return mine ? "You shared when you’re free." : `${other} shared when they’re free.`;
    case "free_time_changed": {
      const off = at ? ` ${dayAtShort(at)} is off.` : "";
      return mine ? `You changed your free time.${off}` : `${other} changed their free time.${off}`;
    }
    case "time_confirmed":
      return at ? `${who} confirmed ${dayAt(at)}.` : `${who} confirmed a time.`;
    case "time_moved":
      return at ? `${who} moved the meeting to ${dayAt(at)}.` : `${who} moved the meeting.`;
    case "said_not_yet":
      return "You said you haven’t met yet.";
    case "said_didnt_meet":
      return "You said you didn’t meet.";
    case "said_met":
      return "You said you met.";
    case "both_met":
      return "You both said you met.";
    case "reported":
      return "You reported a problem. The conversation is closed.";
    default:
      return message.text;
  }
}

type Pending = { key: string; text: string; failed: boolean; why?: string };

export function Conversation({
  checkout,
  thread,
  step,
  dock,
  onSent,
  onRefused,
  newSince,
  closedNote,
  noBox = false,
}: {
  checkout: Checkout;
  thread: ThreadData | null;
  /** The step that's due, under the last message. */
  step?: ReactNode;
  /** Something docked in the box's place (asking once before a cancel). */
  dock?: ReactNode;
  onSent: (message: ThreadMessage) => void;
  /** A send the API refused: the conversation may have closed, so read it again. */
  onRefused?: () => void;
  /** The first message that arrived since the last visit, for the New rule. */
  newSince: string | null;
  /** Said in the box's place when it can't be written in (E8, the other side). */
  closedNote?: string | null;
  /** No box at all: the start below has its own (F7). */
  noBox?: boolean;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const messages = thread?.messages ?? [];
  const other = firstName(checkout.otherName);

  // Stay at the newest, as a conversation does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new item is what moves it
  useLayoutEffect(() => {
    const element = list.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages.length, pending.length, Boolean(step)]);

  async function send(text: string, key = `p${Date.now()}`) {
    setPending((was) => [...was.filter((item) => item.key !== key), { key, text, failed: false }]);
    const { data, error } = await api
      .POST("/messages/{checkout_id}", { params: { path: { checkout_id: checkout.id } }, body: { text } })
      .catch(() => ({ data: undefined, error: NO_CONNECTION }));
    if (data) {
      setPending((was) => was.filter((item) => item.key !== key));
      onSent(data);
    } else {
      const why = errorMessage(error);
      setPending((was) => was.map((item) => (item.key === key ? { ...item, failed: true, why } : item)));
      if (error !== NO_CONNECTION) onRefused?.();
    }
  }

  const writable = Boolean(thread?.can_write);
  const until = thread?.open_until ? parseApiDate(thread.open_until) : null;
  const placeholder = until ? `Write to ${other} until ${monthDay(until)}` : `Write to ${other}`;

  return (
    <div className="th">
      <div className="th-l" ref={list} aria-live="polite">
        <p className="th-0">This is the beginning of your conversation with {other}</p>
        {messages.map((message) => {
          const rule = newSince === message.id ? <p className="th-new">New</p> : null;
          if (message.kind === "new_checkout") {
            // F7: Check out again continues this conversation under a rule.
            return (
              <div key={message.id} className="th-item">
                {rule}
                <p className="th-again">New checkout · {monthDay(parseApiDate(message.sent_at))}</p>
              </div>
            );
          }
          if (message.kind === "note") {
            return (
              <div key={message.id} className="th-item">
                {rule}
                <p className="th-line">
                  {lineFor(message, checkout)}{" "}
                  <span className="th-when">{shortDay(parseApiDate(message.sent_at))}</span>
                </p>
              </div>
            );
          }
          return (
            <div key={message.id} className="th-item">
              {rule}
              <Bubble mine={message.from_me} name={message.sender_name} when={parseApiDate(message.sent_at)}>
                {message.text}
              </Bubble>
            </div>
          );
        })}
        {pending.map((item) => (
          <div key={item.key} className="th-item">
            <Bubble mine name="" when={null} failed={item.failed}>
              {item.text}
            </Bubble>
            {item.failed && (
              <p className="th-fail">
                Not sent. {item.why}{" "}
                {writable && (
                  <button type="button" className="th-retry" onClick={() => send(item.text, item.key)}>
                    Try again
                  </button>
                )}
              </p>
            )}
          </div>
        ))}
        {step && <div className="th-step">{step}</div>}
      </div>
      {noBox
        ? null
        : (dock ??
          (writable ? (
            <Composer placeholder={placeholder} onSend={(text) => send(text)} />
          ) : (
            closedNote && <p className="th-closed">{closedNote}</p>
          )))}
    </div>
  );
}

function Bubble({
  mine,
  name,
  when,
  failed,
  children,
}: {
  mine: boolean;
  name: string;
  when: Date | null;
  failed?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="th-msg" data-mine={mine || undefined} data-failed={failed || undefined}>
      {(name || when) && (
        <p className="th-msg-h">
          {name && <b>{name}</b>}
          {when ? shortDay(when) : "Just now"}
        </p>
      )}
      <p className="th-msg-t">{children}</p>
    </div>
  );
}

let measuring: HTMLCanvasElement | null = null;

/** The placeholder as long as the field's content box holds, measured in its own type, ending in "…" as
 *  text-overflow would. */
function useFittedPlaceholder(field: { current: HTMLTextAreaElement | null }, placeholder: string): string {
  const [shown, setShown] = useState(placeholder);
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    const shorten = () => {
      measuring ??= document.createElement("canvas");
      const paint = measuring.getContext?.("2d");
      if (!paint) return setShown(placeholder);
      const style = getComputedStyle(element, "::placeholder");
      const box = getComputedStyle(element);
      paint.font = style.font || box.font;
      const room =
        element.clientWidth -
        (Number.parseFloat(box.paddingLeft) || 0) -
        (Number.parseFloat(box.paddingRight) || 0);
      if (!room || paint.measureText(placeholder).width <= room) return setShown(placeholder);
      let end = placeholder.length;
      while (end > 1 && paint.measureText(`${placeholder.slice(0, end).trimEnd()}…`).width > room) end--;
      setShown(`${placeholder.slice(0, end).trimEnd()}…`);
    };
    shorten();
    void document.fonts?.ready.then(shorten);
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(shorten);
    watch?.observe(element);
    return () => watch?.disconnect();
  }, [field, placeholder]);
  return shown;
}

function Composer({ placeholder, onSend }: { placeholder: string; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  // The box grows with what's typed, up to a few lines.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the text changing is what resizes it
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [text]);

  // A narrow phone has no room for the whole of "Write to Ingrid until December 15": it ends in an ellipsis inside the
  // box's room, as an input's would. A textarea's placeholder ignores text-overflow, so the words would run on under
  // its edge; it is shortened to fit here, its whole self kept as the box's name.
  const shown = useFittedPlaceholder(box, placeholder);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const clean = text.trim();
    if (!clean || clean.length > MAX_MESSAGE) return;
    onSend(clean);
    setText("");
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  const ready = text.trim().length > 0 && text.length <= MAX_MESSAGE;
  return (
    <form className="cmp" onSubmit={submit}>
      <textarea
        ref={box}
        className="cmp-in"
        rows={1}
        value={text}
        aria-label={placeholder}
        placeholder={shown}
        maxLength={MAX_MESSAGE}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKey}
      />
      {text.length >= COUNT_FROM && (
        <span className="cmp-count">
          {text.length.toLocaleString("en-US")} / {MAX_MESSAGE.toLocaleString("en-US")}
        </span>
      )}
      <button type="submit" className="button button-secondary cmp-go" disabled={!ready}>
        Send
      </button>
    </form>
  );
}

/** Asking once, docked in the box's place (A2, A5, E2): a serif question, an optional note, and the two answers. */
export function AskOnce({
  question,
  noteLabel,
  keep,
  go,
  onKeep,
  onGo,
}: {
  question: string;
  /** A box for an optional note, labelled with this. */
  noteLabel?: string;
  keep: string;
  go: string;
  onKeep: () => void;
  onGo: (note: string) => Promise<string | null>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const heading = useRef<HTMLParagraphElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="ask1" aria-label={question}>
      <p className="ask1-q" ref={heading} tabIndex={-1}>
        {question}
      </p>
      {noteLabel && (
        <textarea
          className="ask1-note"
          rows={2}
          value={note}
          placeholder={noteLabel}
          aria-label={noteLabel}
          maxLength={MAX_MESSAGE}
          onChange={(event) => setNote(event.target.value)}
        />
      )}
      {problem && (
        <p role="alert" className="ask1-err">
          {problem}
        </p>
      )}
      <div className="ask1-acts">
        <button type="button" className="button button-quiet" onClick={onKeep} disabled={busy}>
          {keep}
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={async () => {
            setBusy(true);
            setProblem(null);
            const failure = await onGo(note.trim());
            setBusy(false);
            if (failure) setProblem(failure);
          }}
        >
          {go}
        </button>
      </div>
    </section>
  );
}

/** Calls the API and turns a failure into a sentence, or null when it went through. */
export async function attempt(
  call: () => Promise<{ error?: unknown; response?: Response }>,
): Promise<string | null> {
  try {
    const { error, response } = await call();
    if (response?.ok) return null;
    return errorMessage(error);
  } catch {
    return errorMessage(NO_CONNECTION);
  }
}
