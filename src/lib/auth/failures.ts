// ─────────────────────────────────────────────────────────────
// RUCHI — auth failure vocabulary (shared, SDK-free)
// ─────────────────────────────────────────────────────────────
// The UI never renders provider text. Every failure is classified into one
// of these stable kinds and mapped to fixed human copy. Both auth eras use
// this module: the Supabase layer (still present until Phase 3.2/3.3) and the
// Clerk layer. Adding a kind here is the only way a new failure can reach a
// user, which keeps the copy auditable.

/** Stable, user-facing failure kinds. Never a raw provider/SDK error. */
export type AuthFailure =
  | "invalid-credentials"
  | "email-not-confirmed"
  | "email-taken"
  | "weak-password"
  | "password-reuse"
  | "rate-limited"
  | "network"
  | "unconfigured"
  | "error"
  // ── Clerk email-code + OAuth (Phase 3.1) ──────────────────
  /** The submitted code is wrong (typo, or from an older email). */
  | "code-invalid"
  /** The code has expired; a fresh one is needed. */
  | "code-expired"
  /** Too many code requests/attempts in a short window. */
  | "too-many-attempts"
  /** The OAuth popup/redirect was abandoned before completion. */
  | "oauth-cancelled"
  /** The local session ended while an authenticated action was in flight. */
  | "session-expired"
  /**
   * The provider created a sign-up but still wants information RUCHI does not
   * collect — e.g. a password that the Clerk instance requires while the
   * product is deliberately passwordless. The account cannot be finished with
   * an email code alone, so the user is told what to try instead.
   */
  | "sign-up-incomplete";

const friendlyMessage: Record<AuthFailure, string> = {
  "invalid-credentials": "That email and password don't match an account.",
  "email-not-confirmed": "Confirm your email first — the link is in your inbox.",
  "email-taken": "An account with this email already exists. Try signing in instead.",
  "weak-password": "Choose a stronger password — at least 6 characters.",
  "password-reuse": "Pick a password you haven't used before.",
  "rate-limited": "Too many attempts just now. Wait a minute and try again.",
  network: "Couldn't reach the account service. Check your connection.",
  unconfigured: "Accounts aren't set up in this build yet.",
  error: "Something went wrong. Try again in a bit.",
  "code-invalid": "That code doesn't match. Check the latest email and try again.",
  "code-expired": "That code has expired. Send a new one and try again.",
  "too-many-attempts": "Too many codes requested. Wait a minute and try again.",
  "oauth-cancelled": "Google sign-in was cancelled. You can try again or use email.",
  "session-expired": "Your session ended. Sign in again to continue.",
  "sign-up-incomplete":
    "We couldn't finish creating your account — this sign-in service needs more than an email code. Try \u201cContinue with Google\u201d, or keep cooking as a guest.",
};

/** User-facing copy for a failure — never a raw provider/SDK error. */
export function authErrorMessage(kind: AuthFailure): string {
  return friendlyMessage[kind];
}
