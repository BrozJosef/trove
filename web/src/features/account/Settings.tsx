import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../../api/client";
import { errorMessage, NO_CONNECTION } from "../../api/errors";
import { Button } from "../../ui/Button";
import { useAuth } from "../auth/AuthProvider";
import { LegalShort } from "../legal/LegalLinks";
import {
  type Affiliation,
  CwruDetailsFields,
  cwruBody,
  cwruDetailsOf,
  MemberContextFields,
  yearUnfinished,
} from "./MemberContextFields";
import "./Settings.css";

// Settings, under the book (docs/design/system.md, "Build handoff: your book and settings, one page"): one block, the
// interview's setup card, a row for each part and the account's way out in its sunk foot. Nothing has a Save button:
// a tick or a switch saves when it changes, a field when it's left or after a pause, and "✓ Saved" says so by the
// row's name. Contact details never appear on a book (docs/trove.md §9.1).

/** A field saves after this long without a keystroke. */
const PAUSE_MS = 1000;
/** "✓ Saved", and "✓ Copied", show this long. */
const SHOWN_MS = 2000;

/** How long "✓ Saved" takes to fade (Settings.css). */
const FADE_MS = 400;

type Saved = "on" | "fading" | null;

/** "✓ Saved" for a moment, then it fades; the words stay until the fade has ended. */
function useSaved(): [Saved, () => void] {
  const [saved, setSaved] = useState<Saved>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [
    saved,
    () => {
      setSaved("on");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setSaved("fading");
        timer.current = setTimeout(() => setSaved(null), FADE_MS);
      }, SHOWN_MS);
    },
  ];
}

/** The sign-in page's error box: white, the heavy line, an ink disc with "!". */
function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="set-m">
      <b aria-hidden="true">!</b>
      <span>{children}</span>
    </p>
  );
}

function Row({
  label,
  line,
  saved = null,
  children,
}: {
  label: string;
  line?: string;
  saved?: Saved;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="set-row" aria-labelledby={id}>
      <div className="set-rh">
        <h3 id={id} className="set-k">
          {label}
        </h3>
        <span className="set-saved" role="status" data-on={saved === "on" || undefined}>
          {saved ? "✓ Saved" : ""}
        </span>
        {line && <p>{line}</p>}
      </div>
      <div className="set-rb">{children}</div>
    </section>
  );
}

function PlaceRow() {
  const { user, refreshUser } = useAuth();
  const [affiliations, setAffiliations] = useState<Affiliation[]>(user?.affiliations ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, flash] = useSaved();
  // One save at a time, each for the latest choice, so quick ticks end where the boxes show.
  const latest = useRef<{ affiliations: Affiliation[] } | null>(null);
  const saving = useRef(false);

  // City, program and class year: saved on leaving a field or after a pause in typing, like the contact details.
  const [details, setDetails] = useState(() => cwruDetailsOf(user));
  const typedDetails = useRef(details);
  typedDetails.current = details;
  const keptDetails = useRef(JSON.stringify(cwruBody(details)));
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savingDetails = useRef(false);
  const detailsAgain = useRef(false);
  useEffect(() => () => clearTimeout(pause.current), []);

  async function saveDetails(paused = false) {
    clearTimeout(pause.current);
    // A class year half typed waits for the rest of it at a pause; leaving the field says why it can't be kept.
    if (yearUnfinished(typedDetails.current)) {
      if (!paused) setProblem("A class year is four digits, like 2019.");
      return;
    }
    if (savingDetails.current) {
      detailsAgain.current = true;
      return;
    }
    const body = cwruBody(typedDetails.current);
    if (JSON.stringify(body) === keptDetails.current) return;
    savingDetails.current = true;
    const { data, error } = await api
      .PUT("/auth/me/cwru", { body })
      .catch(() => ({ data: undefined, error: NO_CONNECTION }));
    savingDetails.current = false;
    if (!data) setProblem(errorMessage(error));
    else {
      keptDetails.current = JSON.stringify(body);
      setProblem(null);
      flash();
      await Promise.resolve(refreshUser()).catch(() => undefined);
    }
    if (detailsAgain.current) {
      detailsAgain.current = false;
      void saveDetails(paused);
    }
  }

  async function save(next: { affiliations: Affiliation[] }) {
    // A member always has a place, so with none there's nothing to save. A founder answer given earlier stays stored.
    if (next.affiliations.length === 0) return;
    latest.current = next;
    if (saving.current) return;
    saving.current = true;
    while (latest.current) {
      const body = latest.current;
      latest.current = null;
      setProblem(null);
      const { data, error } = await api
        .PUT("/auth/me/context", { body })
        .catch(() => ({ data: undefined, error: NO_CONNECTION }));
      if (!data) setProblem(errorMessage(error));
      else if (!latest.current) {
        flash();
        await Promise.resolve(refreshUser()).catch(() => undefined);
      }
    }
    saving.current = false;
  }

  return (
    <Row label="At CWRU" saved={saved}>
      <div className="set-chips">
        <MemberContextFields
          affiliations={affiliations}
          onAffiliationsChange={(next) => {
            // The last place stays ticked: the server keeps one, so the boxes do too.
            if (next.length === 0) return;
            setAffiliations(next);
            void save({ affiliations: next });
          }}
        />
      </div>
      <CwruDetailsFields
        value={details}
        onChange={(next) => {
          setDetails(next);
          clearTimeout(pause.current);
          pause.current = setTimeout(() => void saveDetails(true), PAUSE_MS);
        }}
        onBlur={() => void saveDetails()}
      />
      {problem && <Problem>{problem}</Problem>}
    </Row>
  );
}

function Field({
  label,
  value,
  onChange,
  onBlur,
  autoComplete,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  autoComplete: string;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="field">
      <span>{label}</span>
      <input
        id={id}
        value={value}
        autoComplete={autoComplete}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </label>
  );
}

function ContactRow({ email }: { email: string }) {
  const [linkedin, setLinkedin] = useState("");
  const [phone, setPhone] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, flash] = useSaved();
  // What the server has, so leaving a field that didn't change saves nothing.
  const kept = useRef({ linkedin: "", phone: "" });
  const now = useRef({ linkedin: "", phone: "" });
  now.current = { linkedin, phone };
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef(false);
  const again = useRef(false);

  useEffect(() => {
    // A response from an earlier request must not overwrite what the member has since typed.
    let stale = false;
    api.GET("/auth/me/contact").then(({ data }) => {
      if (stale) return;
      if (data) {
        const got = { linkedin: data.linkedin_url ?? "", phone: data.phone ?? "" };
        kept.current = got;
        setLinkedin(got.linkedin);
        setPhone(got.phone);
        setLoaded(true);
      } else {
        setProblem("We couldn’t load your contact details. Please refresh.");
      }
    });
    return () => {
      stale = true;
      clearTimeout(pause.current);
    };
  }, []);

  /** `paused`: saved at a pause in typing. A half-typed address or number fails the check, so a refusal then waits:
   *  leaving the field sends it again and shows why. */
  async function save(paused = false) {
    clearTimeout(pause.current);
    if (saving.current) {
      again.current = true;
      return;
    }
    const typed = { linkedin: now.current.linkedin.trim(), phone: now.current.phone.trim() };
    if (typed.linkedin === kept.current.linkedin && typed.phone === kept.current.phone) return;
    saving.current = true;
    const { data, error } = await api
      .PUT("/auth/me/contact", { body: { linkedin_url: typed.linkedin || null, phone: typed.phone || null } })
      .catch(() => ({ data: undefined, error: NO_CONNECTION }));
    saving.current = false;
    // The value stays as typed either way; only what the server keeps is noted.
    if (!data) {
      if (!paused || error === NO_CONNECTION) setProblem(errorMessage(error));
    } else {
      kept.current = { linkedin: data.linkedin_url ?? "", phone: data.phone ?? "" };
      // The API writes a LinkedIn address in one form; the field shows that once the member has left it.
      if (!paused) setLinkedin(kept.current.linkedin);
      setProblem(null);
      flash();
    }
    if (again.current) {
      again.current = false;
      void save();
    }
  }

  function typed(set: (value: string) => void) {
    return (value: string) => {
      set(value);
      clearTimeout(pause.current);
      pause.current = setTimeout(() => void save(true), PAUSE_MS);
    };
  }

  return (
    <Row
      label="Contact details"
      line="Shared only with someone whose checkout you accept, or the author who accepts yours. Never on your book."
      saved={saved}
    >
      <div className="field set-lock">
        <span>Email</span>
        <p className="set-lock-in">
          <span>{email}</span>
          <span className="set-lock-tag">Always shared</span>
        </p>
      </div>
      <div className="set-pair">
        <Field
          label="LinkedIn (optional)"
          value={linkedin}
          onChange={typed(setLinkedin)}
          onBlur={() => void save()}
          autoComplete="url"
          disabled={!loaded}
        />
        <Field
          label="Phone (optional)"
          value={phone}
          onChange={typed(setPhone)}
          onBlur={() => void save()}
          autoComplete="tel"
          disabled={!loaded}
        />
      </div>
      {problem && <Problem>{problem}</Problem>}
    </Row>
  );
}

function EmailRow() {
  const { user, refreshUser } = useAuth();
  const [on, setOn] = useState(user?.email_notifications ?? true);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, flash] = useSaved();
  const latest = useRef<boolean | null>(null);
  const saving = useRef(false);

  async function change(next: boolean) {
    setOn(next);
    latest.current = next;
    if (saving.current) return;
    saving.current = true;
    while (latest.current !== null) {
      const wanted = latest.current;
      latest.current = null;
      setProblem(null);
      const { data, error } = await api
        .PUT("/auth/me/notifications", { body: { email_notifications: wanted } })
        .catch(() => ({ data: undefined, error: NO_CONNECTION }));
      if (!data) setProblem(errorMessage(error));
      else if (latest.current === null) {
        flash();
        await Promise.resolve(refreshUser()).catch(() => undefined);
      }
    }
    saving.current = false;
  }

  return (
    <Row label="Email" saved={saved}>
      <button
        type="button"
        role="switch"
        className="set-switch"
        aria-checked={on}
        onClick={() => void change(!on)}
      >
        <i aria-hidden="true" />
        <span>Email me about checkouts and messages</span>
      </button>
      {problem && <Problem>{problem}</Problem>}
    </Row>
  );
}

// An invite is just the way in (Josef, 2026-12-07): the site's sign-up link, the same for everyone, with nothing
// made, counted or expiring. If the clipboard refuses it, it shows in a read-only field to copy by hand.
function InviteRow() {
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  async function copy() {
    const link = `${window.location.origin}/sign-up`;
    setCopied(false);
    setByHand(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), SHOWN_MS);
    } catch {
      setByHand(link);
      requestAnimationFrame(() => field.current?.select());
    }
  }

  return (
    <Row label="Invite an alum">
      <div>
        {/* Both labels share one cell, so the button keeps the longer one's width when it says "✓ Copied". */}
        <Button variant="secondary" className="set-copy" onClick={copy}>
          <span data-on={!copied || undefined} aria-hidden={copied || undefined}>
            Copy an invite link
          </span>
          <span data-on={copied || undefined} aria-hidden={!copied || undefined}>
            ✓ Copied
          </span>
        </Button>
      </div>
      {byHand && (
        <input
          ref={field}
          className="set-link"
          aria-label="Your invite link"
          readOnly
          value={byHand}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </Row>
  );
}

/** The card's sunk foot: Sign out, and Delete your account, whose confirmation opens in the foot itself. */
function Foot({ email }: { email: string }) {
  const { signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const typedId = useId();
  const labelId = useId();
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  useEffect(() => {
    if (deleting) field.current?.focus();
  }, [deleting]);

  async function remove() {
    if (!matches || busy) return;
    setBusy(true);
    setProblem(null);
    const { response, error } = await api
      .DELETE("/auth/me", { body: { email: typed.trim() } })
      .catch(() => ({ response: undefined, error: NO_CONNECTION }));
    if (!response?.ok) {
      setBusy(false);
      return setProblem(errorMessage(error));
    }
    await signOut();
  }

  if (deleting) {
    return (
      <section className="set-foot" data-deleting aria-labelledby={labelId}>
        <form
          className="set-del"
          onSubmit={(event) => {
            event.preventDefault();
            void remove();
          }}
        >
          <h3 id={labelId} className="set-k">
            Delete your account
          </h3>
          <p>
            This removes your account, your book, and your checkouts and meetings, for the other person too.
            It can’t be undone.
          </p>
          <label htmlFor={typedId} className="field">
            <span>Type your email to confirm</span>
            <input
              ref={field}
              id={typedId}
              type="email"
              value={typed}
              autoComplete="off"
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          {problem && <Problem>{problem}</Problem>}
          <div className="set-acts">
            <Button
              type="submit"
              variant="secondary"
              aria-disabled={!matches || busy}
              data-off={!matches || undefined}
              aria-busy={busy}
            >
              Delete my account
            </Button>
            <Button
              variant="quiet"
              onClick={() => {
                setDeleting(false);
                setTyped("");
                setProblem(null);
                requestAnimationFrame(() => opener.current?.focus());
              }}
            >
              Keep my account
            </Button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <div className="set-foot">
      <Button
        variant="secondary"
        disabled={leaving}
        aria-busy={leaving}
        onClick={() => {
          setLeaving(true);
          void signOut();
        }}
      >
        Sign out
      </Button>
      <button ref={opener} type="button" className="button button-quiet" onClick={() => setDeleting(true)}>
        Delete your account
      </button>
      <LegalShort className="set-legal" />
    </div>
  );
}

/** Settings, under the book. `/settings` lands here (#settings). */
export function Settings() {
  const { user } = useAuth();
  // `key` is new on every navigation, so choosing Settings again while the address already ends in #settings still
  // brings it back into view.
  const { hash, key } = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const signedIn = Boolean(user);

  // Sent here for Settings: in view, with the keyboard at its heading.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each navigation (key) is a fresh request for Settings.
  useEffect(() => {
    if (hash !== "#settings" || !signedIn) return;
    const frame = requestAnimationFrame(() => {
      heading.current?.scrollIntoView({ block: "start" });
      heading.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key, signedIn]);

  if (!user) return null;
  return (
    <section id="settings" className="set" aria-labelledby="settings-heading">
      <h2 id="settings-heading" className="set-title" ref={heading} tabIndex={-1}>
        Settings
      </h2>
      <div className="set-card">
        <div className="set-body">
          <PlaceRow />
          <ContactRow email={user.email} />
          <EmailRow />
          <InviteRow />
        </div>
        <Foot email={user.email} />
      </div>
    </section>
  );
}
