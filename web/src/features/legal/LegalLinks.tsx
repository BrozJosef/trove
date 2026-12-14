import { Link } from "react-router-dom";
import "./LegalLinks.css";

// Where the Terms of Use and the Privacy Policy are reached (board LegalLinks, approved by Josef 2026-12-08;
// docs/design/system.md, "Build handoff: where the Terms of Use and Privacy Policy links live"). There is no site
// footer: a visitor meets them under Create account; a member also finds them in Settings and the phone menu.

/** The line under Create account. Joining is the yes, so there is no checkbox. */
export function JoinAgreement() {
  return (
    <p className="legal-agree">
      {/* One inline run, so a highlight can hug its lines (Auth.css). */}
      <span>
        By joining you agree to the <Link to="/terms">Terms of Use</Link> and the{" "}
        <Link to="/privacy">Privacy Policy</Link>.
      </span>
    </p>
  );
}

/** "Terms" and "Privacy", the quietest thing where they sit: the Settings foot and the phone menu. */
export function LegalShort({ className = "" }: { className?: string }) {
  return (
    <span className={`legal-short ${className}`.trim()}>
      <Link to="/terms">Terms</Link>
      <Link to="/privacy">Privacy</Link>
    </span>
  );
}
