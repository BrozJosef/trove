import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/client";
import type { components } from "../../api/schema";
import { useAuth } from "../auth/AuthProvider";
import { attempt } from "./Thread";
import { type Checkout, firstName } from "./useCheckout";

// Report a problem (E5–E7): to the Trove team only. A dialog on a dot scrim; on a phone it rises from the bottom.

type Reason = components["schemas"]["ReportRequest"]["reason"];

export function ReportDialog({
  checkout,
  meeting,
  onClose,
  onSent,
}: {
  checkout: Checkout;
  /** After the yes (or after its end), the checkout can be closed with the report: Also cancel the meeting. */
  meeting: boolean;
  onClose: () => void;
  /** The report went, and changed the checkout (a cancel): reload. */
  onSent: (changed: boolean) => void;
}) {
  const { user } = useAuth();
  const other = firstName(checkout.otherName);
  const reasons: [Reason, string][] = [
    ["didnt_come", `${other} didn’t come to the meeting`],
    ["uncomfortable", `Something ${other} said or did made me uncomfortable`],
    ["selling", `${other} is selling something`],
    ["other", "Something else"],
  ];
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const done = useRef<HTMLButtonElement>(null);

  // The dialog sits beside the app in the body, so everything else can go inert while it is open. Closing gives focus
  // back to what opened it. Before the effect below, which moves focus in.
  useEffect(() => {
    const opener = document.activeElement;
    const behind = [...document.body.children].filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && element !== box.current && !element.inert,
    );
    for (const element of behind) element.inert = true;
    return () => {
      for (const element of behind) element.inert = false;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // Focus moves when what the dialog says changes.
  useEffect(() => {
    (sent ? done.current : heading.current)?.focus();
  }, [sent]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function send() {
    if (!reason) return;
    setBusy(true);
    setProblem(null);
    const failure = await attempt(() =>
      api.POST("/checkouts/{checkout_id}/report", {
        params: { path: { checkout_id: checkout.id } },
        body: {
          reason,
          details: details.trim() || null,
          cancel: meeting && cancel,
          block: checkout.role === "author" && block,
        },
      }),
    );
    setBusy(false);
    if (failure) return setProblem(failure);
    setSent(true);
  }

  const changed = (meeting && cancel) || (checkout.role === "author" && block);
  return createPortal(
    <div ref={box} className="rp-scrim scrim">
      <div className="rp" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {sent ? (
          <>
            <h2 id={titleId} className="rp-h" tabIndex={-1}>
              Thank you
            </h2>
            <p className="rp-sub">
              We will review your report. If we need more, we’ll write to you at {user?.email ?? "your email"}
              .
            </p>
            <div className="rp-acts">
              <button
                ref={done}
                type="button"
                className="button button-secondary"
                onClick={() => {
                  onSent(changed);
                  onClose();
                }}
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id={titleId} ref={heading} className="rp-h" tabIndex={-1}>
              Report a problem
            </h2>
            <p className="rp-sub">Only the Trove team reads this.</p>
            <fieldset className="rp-reasons">
              <legend className="rp-hidden">What’s the problem?</legend>
              {reasons.map(([code, text]) => (
                <label key={code} className="rp-radio">
                  <input
                    type="radio"
                    name="reason"
                    checked={reason === code}
                    onChange={() => setReason(code)}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </fieldset>
            <textarea
              className="rp-details"
              rows={3}
              placeholder="What happened?"
              aria-label="What happened?"
              maxLength={2000}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
            />
            {checkout.role === "author" && (
              <label className="rp-check">
                <input type="checkbox" checked={block} onChange={(event) => setBlock(event.target.checked)} />
                <span>Don’t let {other} check out my book again</span>
              </label>
            )}
            {meeting && (
              <label className="rp-check">
                <input
                  type="checkbox"
                  checked={cancel}
                  onChange={(event) => setCancel(event.target.checked)}
                />
                <span>Also cancel the meeting</span>
              </label>
            )}
            {problem && (
              <p role="alert" className="rp-err">
                {problem}
              </p>
            )}
            <div className="rp-acts">
              <button type="button" className="button button-quiet" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={!reason || busy}
                aria-busy={busy || undefined}
                onClick={send}
              >
                Send the report
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export type MoreItem = { label: string; onSelect: () => void; rule?: boolean };

/** ••• in the Messages bar (A6, E1, F6): a small menu, plain items. */
export function MoreMenu({ items }: { items: MoreItem[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", onKey);
    wrap.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!items.length) return null;
  return (
    <div className="more" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="more-b"
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 20 4" aria-hidden="true">
          <circle cx="2" cy="2" r="2" />
          <circle cx="10" cy="2" r="2" />
          <circle cx="18" cy="2" r="2" />
        </svg>
      </button>
      {open && (
        <div className="more-m" role="menu" id={menuId}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className="more-i"
              data-rule={item.rule || undefined}
              onClick={() => {
                setOpen(false);
                // The item is about to go: focus waits on ••• for whatever opens, to come back to.
                button.current?.focus();
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
