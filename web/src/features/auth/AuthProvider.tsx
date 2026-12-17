import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, SESSION_ENDED, session } from "../../api/client";
import { errorMessage, pageErrorKind, requestRef, retryAfterMs } from "../../api/errors";
import type { components } from "../../api/schema";
import { clearAllDrafts } from "../interview/drafts";
import { useTimeZone } from "./useTimeZone";

type User = components["schemas"]["UserResponse"];

// Signing in with the right password before the emailed code is entered (the API answers 403).
export class NeedsVerification extends Error {
  constructor() {
    super("Please confirm your email first.");
  }
}

/** The account check couldn't be answered (a 5xx, the Librarian away, or no connection). That never signs anyone out:
 *  only a 401 does. Pages behind sign-in show the matching error page, with a retry, instead of sign-in. */
export interface Unreachable {
  kind: "broke" | "offline" | "away";
  ref: string | null;
  retryAfterMs: number | null;
}

interface AuthValue {
  user: User | null;
  loading: boolean;
  unreachable: Unreachable | null;
  // Nobody is known in this tab and the account couldn't be checked: maybe a member, maybe a visitor. The header
  // shows neither Join nor the member's places until the server answers.
  unsure: boolean;
  // Asks the server again, after `unreachable`.
  retry: () => Promise<void>;
  // The session ended on its own while the app was open (not a sign-out), so sign-in can say so.
  sessionEnded: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  // "verify" when a code was sent to the address; "signed-in" when the account is ready (verification off).
  signUp: (
    firstName: string,
    lastName: string,
    email: string,
    password: string,
    affiliations: ("current_student" | "alumni")[],
  ) => Promise<"verify" | "signed-in">;
  // `needsPassword`: the account has none now, and a reset code was emailed to set one.
  verifyEmail: (email: string, code: string) => Promise<{ needsPassword: boolean }>;
  signOut: () => Promise<void>;
  // Re-reads the account, for pages that change it (settings).
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

// How long the first quiet re-check of an unreachable account waits, and the longest it ever waits.
const QUIET_CHECK_MS = 5_000;
const QUIET_CHECK_MAX_MS = 60_000;

// When this browser last signed out on purpose, so another tab finding its session gone can tell a sign-out from a
// session that ran out (QC 2026-12-07): only the second is "Your session ended".
const SIGNED_OUT_AT = "trove_signed_out_at";

function signedOutAt(): number {
  try {
    return Number(localStorage.getItem(SIGNED_OUT_AT)) || 0;
  } catch {
    return 0;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // The session is an HttpOnly cookie, so only the server can say whether there is one.
  const [loading, setLoading] = useState(true);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [unreachable, setUnreachable] = useState<Unreachable | null>(null);
  // When this tab last knew the member was signed in.
  const signedInSeen = useRef(0);

  // Any call that finds the session gone signs the member out where they are (api/client.ts). Unlike signOut,
  // their unsent drafts stay: they are coming straight back. A sign-out in another tab since is no ended session.
  useEffect(() => {
    const ended = () => {
      setUser(null);
      setSessionEnded(signedOutAt() <= signedInSeen.current);
      setLoading(false);
    };
    window.addEventListener(SESSION_ENDED, ended);
    return () => window.removeEventListener(SESSION_ENDED, ended);
  }, []);

  /** Asks the server who is signed in. Only a 401 means nobody: anything else (a 5xx, the Librarian away, no
   *  connection) keeps whoever this tab knew and marks the check `unreachable` (design review, 2026-12-08: a 503
   *  during a reload landed on sign-in). True once the member is known to be signed in. */
  const loadUser = useCallback(async (): Promise<boolean> => {
    // A request that never got an answer (no connection) rejects.
    const answer = await api.GET("/auth/me").catch(() => null);
    if (!answer) {
      setUnreachable({ kind: "offline", ref: null, retryAfterMs: null });
      return false;
    }
    const { data, error, response } = answer;
    if (data) {
      signedInSeen.current = Date.now();
      session.set();
      setUnreachable(null);
      setUser(data);
      return true;
    }
    if (response.status === 401) {
      session.clear();
      setUnreachable(null);
      setUser(null);
      return false;
    }
    const kind = pageErrorKind(error, response);
    setUnreachable({
      kind: kind === "away" || kind === "offline" ? kind : "broke",
      ref: requestRef(response),
      retryAfterMs: retryAfterMs(response),
    });
    return false;
  }, []);

  useEffect(() => {
    loadUser().finally(() => setLoading(false));
  }, [loadUser]);

  // While the account can't be checked and nobody is known here, ask again quietly: when the connection comes back,
  // when the tab is looked at again, and every so often (QC 2026-12-08: a page stayed the visitor's after the API
  // recovered). The member's view comes back on its own once it answers; nothing else on screen changes meanwhile.
  const unsure = !user && unreachable !== null;
  const waitMs = useRef(QUIET_CHECK_MS);
  waitMs.current = Math.max(unreachable?.retryAfterMs ?? 0, QUIET_CHECK_MS);
  useEffect(() => {
    if (!unsure) return;
    let asking = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gap = waitMs.current;
    const ask = async () => {
      if (asking) return;
      asking = true;
      clearTimeout(timer);
      const back = await loadUser().finally(() => {
        asking = false;
      });
      if (back) return;
      // Gently: each quiet check waits longer, up to a minute.
      gap = Math.min(Math.max(gap * 2, waitMs.current), QUIET_CHECK_MAX_MS);
      timer = setTimeout(ask, gap);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void ask();
    };
    timer = setTimeout(ask, gap);
    window.addEventListener("online", ask);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", ask);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [unsure, loadUser]);

  const retry = useCallback(async () => {
    setLoading(true);
    await loadUser().finally(() => setLoading(false));
  }, [loadUser]);

  const refreshUser = useCallback(async () => {
    await loadUser();
  }, [loadUser]);

  /** After signing in or confirming: the account must load, or the form says why it couldn't. */
  const loadSignedIn = useCallback(async () => {
    if (!(await loadUser()))
      throw new Error(errorMessage({ detail: "Something’s wrong on our side. Try again in a minute." }));
  }, [loadUser]);

  // The browser's zone is the member's: sent whenever the account holds another (reminder emails read in it).
  useTimeZone(user?.id, user?.time_zone);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data, error, response } = await api.POST("/auth/login", { body: { email, password } });
      if (!data) {
        if (response?.status === 403) throw new NeedsVerification();
        throw new Error(errorMessage(error));
      }
      // The server set the session cookie.
      setSessionEnded(false);
      await loadSignedIn();
    },
    [loadSignedIn],
  );

  const signUp = useCallback(
    async (
      firstName: string,
      lastName: string,
      email: string,
      password: string,
      affiliations: ("current_student" | "alumni")[],
    ) => {
      const { data, error } = await api.POST("/auth/signup", {
        body: {
          first_name: firstName,
          last_name: lastName,
          email,
          password,
          who: { affiliations },
        },
      });
      if (!data) throw new Error(errorMessage(error));
      if (!data.verified) return "verify";
      await signIn(email, password);
      return "signed-in";
    },
    [signIn],
  );

  const verifyEmail = useCallback(
    async (email: string, code: string) => {
      const { data, error } = await api.POST("/auth/verify", { body: { email, code } });
      if (!data) throw new Error(errorMessage(error));
      await loadSignedIn();
      return { needsPassword: data.needs_password };
    },
    [loadSignedIn],
  );

  const signOut = useCallback(async () => {
    // Ends the session on the server and clears the cookie.
    await api.POST("/auth/logout").catch(() => undefined);
    session.clear();
    try {
      localStorage.setItem(SIGNED_OUT_AT, String(Date.now()));
    } catch {
      // Without storage, another tab says "Your session ended", which is still true enough.
    }
    // Unsent interview answers and edits stay in this browser's storage; on a shared computer the next
    // person shouldn't find them there.
    clearAllDrafts();
    setSessionEnded(false);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      unreachable,
      unsure,
      retry,
      sessionEnded,
      signIn,
      signUp,
      verifyEmail,
      signOut,
      refreshUser,
    }),
    [
      user,
      loading,
      unreachable,
      unsure,
      retry,
      sessionEnded,
      signIn,
      signUp,
      verifyEmail,
      signOut,
      refreshUser,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}
