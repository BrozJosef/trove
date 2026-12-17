import { type FormEvent, useEffect, useState } from "react";
import { Link, type Location, useLocation, useNavigate } from "react-router-dom";
import { authFormProblem } from "../../api/errors";
import { PageLoading } from "../../ui/Loading";
import { TextField } from "../../ui/TextField";
import { usePageTitle } from "../../ui/usePageTitle";
import { JoinAgreement } from "../legal/LegalLinks";
import { AuthLayout, AuthMessage, AuthSubmit, keepJoiningName, PasswordField, QuietLink } from "./AuthLayout";
import { NeedsVerification, useAuth } from "./AuthProvider";
import { CwruChoice, type JoinAffiliation } from "./CwruChoice";
import {
  forgetJoin,
  joinDraft,
  joinReturn,
  keepJoinDraft,
  markFinishLater,
  takeJoinReturn,
} from "./joinReturn";
import { useRequestedBook } from "./RequestedBook";

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  usePageTitle(mode === "sign-up" ? "Join" : "Sign in");
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  // Sent here from a page (RequireAuth): go back to it after signing in.
  // `joining`: sent to sign in from the join page or sheet, so the book or search they joined for still counts.
  const arrival = useLocation().state as {
    from?: Location;
    joining?: boolean;
    sessionEnded?: boolean;
  } | null;
  const back = arrival?.from ? `${arrival.from.pathname}${arrival.from.search}${arrival.from.hash}` : "/";
  const signingUp = mode === "sign-up";
  // A join form keeps what was typed while the visitor reads the Terms or the Privacy Policy (joinDraft).
  const [draft] = useState(() => (signingUp ? joinDraft() : null));
  const [firstName, setFirstName] = useState(draft?.firstName ?? "");
  const [lastName, setLastName] = useState(draft?.lastName ?? "");
  const [email, setEmail] = useState(draft?.email ?? "");
  const [affiliations, setAffiliations] = useState<JoinAffiliation[]>(draft?.affiliations ?? []);
  // "Neither" is an answer, but for now it is the end of the form: only CWRU students and alumni can join (trove.md §9.2).
  const [neither, setNeither] = useState(draft?.neither ?? false);
  // Create account with no choice made: said under the chips, until one is ticked.
  const [choose, setChoose] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (signingUp) keepJoinDraft({ firstName, lastName, email, affiliations, neither });
  }, [signingUp, firstName, lastName, email, affiliations, neither]);
  // Only joining uses the kept return; a plain sign-in never lands on an abandoned join's book (QC 2026-12-06).
  const joining = signingUp || Boolean(arrival?.joining);
  // A visitor who asked to check out a book: it heads the page, and they land on its request.
  const [requestedId] = useState(() => {
    const next = joining ? joinReturn() : null;
    return next?.kind === "checkout" ? next.bookId : null;
  });
  const requested = useRequestedBook(requestedId);

  /** Signed in: back to the page that sent them here, else where joining was for, else (joining) the interview. */
  function land() {
    if (arrival?.from) return navigate(back);
    const next = joining ? takeJoinReturn() : null;
    forgetJoin();
    if (next) return navigate(next.to, { state: next.state });
    if (!signingUp) return navigate("/");
    markFinishLater(true);
    navigate("/interview");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (signingUp && affiliations.length === 0) {
      setChoose(true);
      setError(null);
      return;
    }
    // Said here, at once and in plain words, rather than after a round trip (the button stays red throughout).
    const problem = authFormProblem({
      ...(signingUp ? { firstName, lastName } : {}),
      email,
      password,
      newPassword: signingUp,
    });
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let next = "signed-in";
      if (signingUp) {
        next = await signUp(firstName, lastName, email, password, affiliations);
        keepJoinDraft(null);
      } else await signIn(email, password);
      // The confirm page keeps the name on the book: it travels in the navigation and this tab's storage, not the
      // address.
      if (next === "verify") {
        keepJoiningName(`${firstName.trim()} ${lastName.trim()}`.trim());
        navigate(`/verify?email=${encodeURIComponent(email)}`, {
          state: { name: `${firstName.trim()} ${lastName.trim()}`.trim() },
        });
      } else land();
    } catch (caught) {
      // Signed up earlier but never confirmed: that code may be long gone, so the confirm page sends a fresh one.
      if (caught instanceof NeedsVerification)
        navigate(`/verify?email=${encodeURIComponent(email)}`, { state: { sendCode: true, joining } });
      else setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (requested === undefined) return <PageLoading />;
  return (
    <AuthLayout
      title={signingUp ? (requested ? "Join Trove to ask." : "Join Trove.") : "Welcome back."}
      line={
        signingUp
          ? "Your next chapter, from someone who lived it."
          : arrival?.sessionEnded
            ? "Your session ended. Sign in to pick up where you left off."
            : null
      }
      requested={requested}
      // Joining to ask for a book, Sign in sits beside Create account, as on the phone's join sheet (open browsing).
      across={
        signingUp
          ? requested
            ? null
            : // Still joining: the search words (or book) they joined for survive signing in instead.
              { to: "/sign-in", label: "Sign in", state: { joining: true }, off: busy }
          : { to: "/sign-up", label: "Create an account", off: busy }
      }
      author={signingUp ? `${firstName.trim()} ${lastName.trim()}`.trim() : undefined}
    >
      <form onSubmit={submit} className="auth-form">
        {signingUp && (
          <CwruChoice
            affiliations={affiliations}
            neither={neither}
            onChange={(next) => {
              setAffiliations(next.affiliations);
              setNeither(next.neither);
              if (next.affiliations.length > 0) setChoose(false);
            }}
          />
        )}
        {signingUp && choose && !neither && affiliations.length === 0 && (
          <AuthMessage>Choose Student, Alum or Neither.</AuthMessage>
        )}
        {/* Always present, so a screen reader hears the line arrive. */}
        <div aria-live="polite" className="auth-neither">
          {signingUp && neither && (
            <p>Only CWRU students and alumni can join, for now. You can still open any book.</p>
          )}
        </div>
        {signingUp && neither ? (
          <div className="auth-go">
            <Link to="/" className="button button-primary" onClick={() => forgetJoin()}>
              Browse the shelf
            </Link>
            {requested && (
              <QuietLink to="/sign-in" state={{ joining: true }}>
                I have an account · Sign in
              </QuietLink>
            )}
          </div>
        ) : (
          <>
            {signingUp && (
              <div className="auth-names">
                <TextField
                  label="First name"
                  value={firstName}
                  onChange={setFirstName}
                  autoComplete="given-name"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <TextField
                  label="Last name"
                  value={lastName}
                  onChange={setLastName}
                  autoComplete="family-name"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>
            )}
            <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
            <PasswordField
              value={password}
              onChange={setPassword}
              autoComplete={signingUp ? "new-password" : "current-password"}
              hint={signingUp ? "At least 12 characters." : undefined}
            />
            {error && <AuthMessage>{error}</AuthMessage>}
            <div className="auth-go">
              <AuthSubmit busy={busy}>{signingUp ? "Create account" : "Sign in"}</AuthSubmit>
              {signingUp && <JoinAgreement />}
              {signingUp && requested && (
                <QuietLink to="/sign-in" state={{ joining: true }} off={busy}>
                  I have an account · Sign in
                </QuietLink>
              )}
              {!signingUp && (
                <QuietLink to="/reset-password" state={{ email: email.trim() }} off={busy}>
                  Forgot your password?
                </QuietLink>
              )}
            </div>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
