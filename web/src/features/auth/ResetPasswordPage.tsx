import { type FormEvent, useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { authFormProblem, errorMessage } from "../../api/errors";
import { TextField } from "../../ui/TextField";
import { usePageTitle } from "../../ui/usePageTitle";
import {
  Address,
  AuthLayout,
  AuthMessage,
  AuthSubmit,
  CodeField,
  PasswordField,
  QuietButton,
} from "./AuthLayout";
import { NeedsVerification, useAuth } from "./AuthProvider";
import { finishJoin } from "./joinReturn";

// "Forgot your password?" (approved by Josef 2026-11-24), in the sign-in page's two halves: the email, then the
// emailed code in six boxes with a new password, then signed in. Asking says the same thing whether or not the
// account exists. The email's link opens this page with the address filled in, straight at the code. Confirming an
// account that was left with no password lands here too (`choose`), its code already sent.

type Step = "ask" | "code";

export function ResetPasswordPage() {
  usePageTitle("Reset your password");
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const linked = params.get("email");
  const location = useLocation();
  // From the sign-in page, whatever was typed there comes along (in the navigation, not the address).
  const arrival = location.state as { email?: string; choose?: boolean; joining?: boolean } | null;
  const typed = arrival?.email;
  const choose = Boolean(arrival?.choose);
  // The email's link carries its code after the # (Josef, 2026-12-08), which never reaches a server's logs. It
  // fills the boxes and then leaves the address bar.
  const [linkedCode] = useState(() => /(?:^#|&)code=(\d{6})(?:&|$)/.exec(location.hash)?.[1] ?? null);
  const [email, setEmail] = useState(linked ?? typed ?? "");
  const [step, setStep] = useState<Step>(linked ? "code" : "ask");
  const [fromLink, setFromLink] = useState(Boolean(linked));
  const [code, setCode] = useState(linkedCode ?? "");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the code leaves the address once, on arrival
  useEffect(() => {
    if (location.hash)
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: location.state },
      );
  }, []);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  // The news of a new code has done its job once its code is being typed.
  const typeCode = (next: string) => {
    setCode(next);
    setResent(false);
  };
  const [busy, setBusy] = useState(false);

  async function ask(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return false;
    const problem = authFormProblem({ email });
    if (problem) {
      setError(problem);
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      const { response, error: problem } = await api.POST("/auth/password/forgot", {
        body: { email: email.trim() },
      });
      if (!response.ok) {
        setError(errorMessage(problem));
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const missing = authFormProblem({ code, password, newPassword: true });
    if (missing) {
      setError(missing);
      setResent(false);
      return;
    }
    setBusy(true);
    setError(null);
    setResent(false);
    try {
      const { response, error: problem } = await api.POST("/auth/password/reset", {
        body: { email: email.trim(), code, new_password: password },
      });
      if (!response.ok) {
        setError(errorMessage(problem));
        return;
      }
      // Every session was signed out, this one too: sign in again with the new password.
      try {
        await signIn(email.trim(), password);
        const next = choose ? finishJoin(Boolean(arrival?.joining)) : { to: "/", state: undefined };
        navigate(next.to, { state: next.state });
      } catch (caught) {
        if (caught instanceof NeedsVerification)
          navigate(`/verify?email=${encodeURIComponent(email.trim())}`, { state: { sendCode: true } });
        else navigate("/sign-in");
      }
    } finally {
      setBusy(false);
    }
  }

  const layout = {
    title: choose ? "Choose a password." : "Reset your password.",
    // Choosing one, the member is already signed in: no way across.
    across: choose ? null : { to: "/sign-in", label: "Sign in", off: busy },
  };

  if (step === "ask") {
    return (
      <AuthLayout {...layout}>
        <form
          className="auth-form"
          onSubmit={async (event) => {
            if (await ask(event)) {
              setFromLink(false);
              setStep("code");
            }
          }}
        >
          <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
          {error && <AuthMessage>{error}</AuthMessage>}
          <div className="auth-go">
            <AuthSubmit busy={busy}>Send me a code</AuthSubmit>
          </div>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout {...layout}>
      <p className="auth-sub">
        <span className="auth-hug">
          {fromLink ? (
            <>
              Enter the 6-digit code we emailed to <Address email={email} />.
            </>
          ) : (
            <>
              If <Address email={email} /> has a Trove account, we sent it a 6-digit code.
            </>
          )}{" "}
          It works for 15 minutes.
        </span>
      </p>
      <form className="auth-form" onSubmit={reset}>
        <CodeField value={code} onChange={typeCode} focusOnShow />
        <PasswordField
          label={choose ? "Password" : "New password"}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint="At least 12 characters."
        />
        {error && <AuthMessage>{error}</AuthMessage>}
        {resent && (
          <AuthMessage kind="news">
            If that address has an account, a new code is on its way. You can ask once a minute.
          </AuthMessage>
        )}
        <div className="auth-go">
          <AuthSubmit busy={busy}>{choose ? "Set password" : "Reset password"}</AuthSubmit>
          <QuietButton
            off={busy}
            onClick={async () => {
              setResent(false);
              if (await ask()) setResent(true);
            }}
          >
            Send me a new code
          </QuietButton>
        </div>
      </form>
      {!choose && (
        <p className="auth-foot">
          <span className="auth-hug">
            Wrong address?{" "}
            <button
              type="button"
              className="auth-textlink"
              onClick={() => {
                setCode("");
                setError(null);
                setResent(false);
                setStep("ask");
              }}
            >
              Start over
            </button>
          </span>
        </p>
      )}
    </AuthLayout>
  );
}
