// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk → RUCHI identity resolver (browser)
// ─────────────────────────────────────────────────────────────
// The integration boundary Phase 3.2 replaces. Today it asks a same-origin
// server route (which can read the existing Supabase identity by verified
// email); in 3.2 the same call becomes Neon `resolve_user` and this module's
// shape does not change.
//
// The ladder, in order (Phase 2.2 §6.2):
//   1. no verified email            → provisional id, status `unverified`
//      (never claim on an unverified address — rule R3)
//   2. server says an account exists → `linked`, canonical UUID returned
//   3. server says no account        → provisional id, status `created`
//   4. lookup unavailable/errors     → provisional id, status `unavailable`
//
// The resolver never invents a "linked" result: only a validated UUID from the
// server can produce one, and the subject can never be that UUID.

import { isClerkEnabled } from "./clerk-config";
import { isRuchiUserId, type ClerkIdentity, type IdentityResolution } from "./identity";
import { provisionalUserIdFor } from "./provisional-identity";

/** Same-origin endpoint that resolves the caller's own identity. */
export const IDENTITY_ENDPOINT = "/api/auth/identity";

interface LookupBody {
  status?: unknown;
  userId?: unknown;
}

export interface ResolveOptions {
  /** Injected for tests; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

/**
 * Resolve the RUCHI identity for an authenticated Clerk user.
 * Never throws: every failure lands on a usable provisional id.
 */
export async function resolveClerkIdentity(
  identity: ClerkIdentity,
  options: ResolveOptions = {},
): Promise<IdentityResolution> {
  const provisional = (status: "created" | "unverified" | "unavailable"): IdentityResolution => ({
    status,
    userId: provisionalUserIdFor(identity.subject),
    source: "provisional",
  });

  if (!isClerkEnabled()) return provisional("unavailable");
  if (!identity.emailVerified) return provisional("unverified");

  const doFetch = options.fetchImpl ?? (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return provisional("unavailable");

  try {
    const response = await doFetch(IDENTITY_ENDPOINT, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return provisional("unavailable");

    const body = (await response.json().catch(() => null)) as LookupBody | null;
    if (!body || typeof body.status !== "string") return provisional("unavailable");

    if (body.status === "unverified") return provisional("unverified");

    if (body.status === "linked") {
      const userId = body.userId;
      // Defence in depth: a malformed or self-referential id is not a claim.
      if (isRuchiUserId(userId) && userId !== identity.subject) {
        return { status: "linked", userId, source: "ruchi" };
      }
      return provisional("unavailable");
    }

    if (body.status === "new") return provisional("created");
    return provisional("unavailable");
  } catch {
    return provisional("unavailable");
  }
}
