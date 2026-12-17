import { type FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { authFormProblem, errorMessage } from "../../api/errors";
import { PageLoading } from "../../ui/Loading";
import { TextField } from "../../ui/TextField";
import { usePageTitle } from "../../ui/usePageTitle";
import {
  Address,
  AuthLayout,
  AuthMessage,
  AuthSubmit,
  CodeField,
  joiningName,
  QuietButton,
} from "./AuthLayout";
import { useAuth } from "./AuthProvider";
import { finishJoin, joinReturn } from "./joinReturn";
import { useRequestedBook } from "./RequestedBook";

// A new member confirms the code we emailed to their address (docs/trove.md §9.2).
export function VerifyPage() {
  usePageTitle("Confirm your email");
  const { verifyEmail } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const knownEmail = params.get("email");
  // The name joining lettered onto the book, so the book keeps it here.
  const arrival = useLocation().state as { name?: string; sendCode?: boolean; joining?: boolean } | null;
  // Here from a plain sign-in (an account never confirmed), not from joining: no kept return applies. Opened from
  // the code email in a new tab there is no state, and the return kept in local storage still does.
  const joining = !arrival?.sendCode || Boolean(arrival.joining);
  const name = arrival?.name || joiningName();
  const [email, setEmail] = useState(knownEmail ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  // The news of a new code has done its job once its code is being typed.
  const typeCode = (next: string) => {
    setCode(next);
    setResent(false);
  };
  const [busy, setBusy] = useState(false);
  // The book a visitor asked for heads this step too, so the reason they're here never leaves.
  const [requestedId] = useState(() => {
    const next = joining ? joinReturn() : null;
    return next?.kind === "checkout" ? next.bookId : null;
  });
  const requested = useRequestedBook(requestedId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const problem = authFormProblem({ email, code });
    if (problem) {
      setError(problem);
      setResent(false);
      return;
    }
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      const { needsPassword } = await verifyEmail(email.trim(), code.trim());
      // Two sign-ups with different passwords left the account with none: choose one before going on.
      if (needsPassword) {
        navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`, {
          state: { choose: true, joining },
        });
        return;
      }
      // On to the checkout or the search they joined for; joining from the front page goes into the interview.
      const next = finishJoin(joining);
      navigate(next.to, { state: next.state });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function resend(quietly = false) {
    setError(null);
    setResent(false);
    const missing = authFormProblem({ email });
    if (missing) {
      if (!quietly) setError(missing);
      return;
    }
    const { response, error: problem } = await api.POST("/auth/verify/resend", {
      body: { email: email.trim() },
    });
    if (response.ok) setResent(!quietly);
    else setError(errorMessage(problem));
  }

  // Sent here from signing in or a reset, not from joining: no code was just sent, so one goes now, and the line
  // above the boxes stays true.
  const sendNow = Boolean(arrival?.sendCode && knownEmail);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on arrival
  useEffect(() => {
    if (sendNow) resend(true);
  }, []);

  if (requested === undefined) return <PageLoading />;
  return (
    <AuthLayout
      requested={requested}
      title="Confirm your email."
      author={name || undefined}
      across={{ to: "/sign-in", label: "Sign in", off: busy }}
    >
      <p className="auth-sub">
        <span className="auth-hug">
          {knownEmail ? (
            <>
              We sent a 6-digit code to <Address email={knownEmail} />.
            </>
          ) : (
            "Enter the 6-digit code we emailed you."
          )}{" "}
          It works for 15 minutes.
        </span>
      </p>
      <form onSubmit={submit} className="auth-form">
        {!knownEmail && (
          <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        )}
        <CodeField value={code} onChange={typeCode} />
        {error && <AuthMessage>{error}</AuthMessage>}
        {resent && (
          <AuthMessage kind="news">
            If that address is waiting for a code, a new one is on its way. You can ask once a minute.
          </AuthMessage>
        )}
        <div className="auth-go">
          {/* Red in every state (AuthUp); what's missing is said on press. */}
          <AuthSubmit busy={busy}>Confirm</AuthSubmit>
          <QuietButton off={busy} onClick={() => resend()}>
            Send me a new code
          </QuietButton>
        </div>
      </form>
      <p className="auth-foot">
        <span className="auth-hug">
          Wrong address? <Link to="/sign-up">Start over</Link>
        </span>
      </p>
    </AuthLayout>
  );
}
