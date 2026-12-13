// ─────────────────────────────────────────────────────────────
// RUCHI — canonical identity core (SDK-free, pure)
// ─────────────────────────────────────────────────────────────
// Phase 2.2 §6, rules R1–R10, expressed as executable code:
//
//   A Neon `users.id` UUID is the identity. A Clerk subject is an *external
//   reference to* that identity, never the identity itself.
//
// This module is the single place that model is defined and checked. It has
// no SDK imports and no I/O, so the rules can be unit-tested directly and can
// survive the Phase 3.2 swap (Supabase lookup → Neon `resolve_user`).
//
// The two invariants enforced here:
//   1. `AccountUser.id` is never a Clerk subject (R1 / R3's consequence).
//   2. Local data ownership is a pure string comparison, not a heuristic
//      (it decides whether a device's history is preserved or neutralised).

/** The identity shape the app uses — no SDK types leak past the auth layer. */
export interface AccountUser {
  /** Canonical RUCHI UUID. NEVER a Clerk subject. */
  id: string;
  email: string | null;
  /** Display name: profile display name, Clerk name, or the email prefix. */
  displayName: string | null;
}

/** Whose on-device leftovers currently live in localStorage. */
export type LocalOwner = string | null;

/** What Clerk tells us about the person — an authentication fact, not an id. */
export interface ClerkIdentity {
  /** Clerk user id (`user_…`). An external reference, never stored as `id`. */
  subject: string;
  email: string | null;
  /** Clerk has verified the address. Unverified emails must never claim. */
  emailVerified: boolean;
  displayName: string | null;
}

/** Where a resolved RUCHI id came from. */
export type IdentitySource = "ruchi" | "provisional";

/**
 * Result of mapping a Clerk subject to a RUCHI identity.
 *
 * - `linked`       an existing RUCHI UUID was found for a verified email.
 * - `created`      no RUCHI account exists yet; a provisional id was minted.
 * - `unverified`   the email is not verified, so no claim was attempted.
 * - `unavailable`  the lookup could not run (not configured / network).
 *
 * `unverified`/`unavailable` still return a usable id so the person can cook;
 * they simply never bind to an existing account (rules R2–R5).
 */
export type IdentityResolution =
  | { status: "linked"; userId: string; source: "ruchi" }
  | { status: "created"; userId: string; source: "provisional" }
  | { status: "unverified"; userId: string; source: "provisional" }
  | { status: "unavailable"; userId: string; source: "provisional" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** True for a canonical RUCHI user id (any UUID version 1–8). */
export function isRuchiUserId(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * The ownership gate, exactly as the store has always applied it:
 * a fresh device (`null`), the same account, or the same account's guest era
 * (`anon:<id>`) means the local data belongs to whoever is signing in.
 *
 * A genuine different-owner sign-in returns false, which is what triggers the
 * neutralising reset — the one place local user data is discarded, and only
 * ever for a different person.
 */
export function ownsLocalData(localOwner: LocalOwner, userId: string): boolean {
  return localOwner === null || localOwner === userId || localOwner === `anon:${userId}`;
}

/** The label a signed-out device keeps for the account that just left. */
export function anonOwnerFor(userId: string): string {
  return `anon:${userId}`;
}

/** Lowercase + trim; the only form used for identity comparison. */
export function normaliseEmail(email: string | null | undefined): string | null {
  const value = (email ?? "").trim().toLowerCase();
  return value.length > 0 ? value : null;
}

/** Case-insensitive email equality. Two nulls are not the same person. */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normaliseEmail(a);
  const right = normaliseEmail(b);
  return left !== null && right !== null && left === right;
}

/** Fallback display name: explicit name, else the email prefix. */
export function displayNameFor(
  email: string | null,
  preferred?: string | null,
): string | null {
  const named = (preferred ?? "").trim();
  if (named.length > 0) return named;
  const address = normaliseEmail(email);
  if (!address) return null;
  const local = address.split("@")[0];
  return local && local.length > 0 ? local : null;
}

/**
 * Build the app-facing account from an authentication fact and a resolution.
 *
 * The guard is deliberate: using the Clerk subject as `AccountUser.id` is the
 * single mistake that would silently rewrite every existing user's identity,
 * so it throws here rather than depending on every caller remembering.
 */
export function accountUserFromIdentity(
  identity: ClerkIdentity,
  resolution: IdentityResolution,
): AccountUser {
  if (!resolution.userId || resolution.userId === identity.subject) {
    throw new Error(
      "identity violation: the Clerk subject must never be used as the RUCHI user id",
    );
  }
  return {
    id: resolution.userId,
    email: normaliseEmail(identity.email),
    displayName: displayNameFor(identity.email, identity.displayName),
  };
}
