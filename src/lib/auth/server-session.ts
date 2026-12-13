// ─────────────────────────────────────────────────────────────
// RUCHI — server-side Clerk session verification (server-only)
// ─────────────────────────────────────────────────────────────
// The one place a route asks "is there a real Clerk session, and what does it
// verify?". It answers with facts only — a Clerk subject and the email
// verification state — never with a RUCHI identity. Resolving the RUCHI UUID is
// a separate step (see `ruchi-identity-lookup`), so no route can accidentally
// treat an authentication fact as an ownership decision.
//
// Failure semantics are deliberate and distinct:
//   • `503` — Clerk accounts are not enabled in this build (no key, or no
//     explicit opt-in). That is a deployment fact, not a signed-out user, and
//     pretending otherwise would tell the browser to re-authenticate against
//     something that does not exist.
//   • `401` — a session was expected and is missing, invalid or expired.
//
// The helper never trusts a request body, a query parameter, or an
// `X-User-Id`-style header: identity comes only from the verified session.

import { auth, clerkClient } from "@clerk/nextjs/server";
import { isClerkEnabled } from "./clerk-config";

export interface VerifiedClerkSession {
  /** Clerk user id. An external reference, never a RUCHI user id. */
  subject: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
}

export type ClerkSessionResult =
  | { ok: true; session: VerifiedClerkSession }
  | { ok: false; status: 401 | 503 };

/**
 * Verify the current request's Clerk session.
 * Never throws: an SDK/transport failure is a 401 (fail closed).
 */
export async function verifyClerkSession(): Promise<ClerkSessionResult> {
  if (!isClerkEnabled()) return { ok: false, status: 503 };

  try {
    const { userId } = await auth();
    if (!userId) return { ok: false, status: 401 };

    const client = await clerkClient();
    const user = await client.users.getUser(userId);

    const primary =
      user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId) ??
      user.emailAddresses[0] ??
      null;

    const composed = [user.firstName, user.lastName]
      .map((part) => (part ?? "").trim())
      .filter((part) => part.length > 0)
      .join(" ");

    return {
      ok: true,
      session: {
        subject: userId,
        email: primary?.emailAddress ?? null,
        // Clerk's own verification state. Anything other than `verified` is
        // treated as unverified, which forbids claiming an existing account.
        emailVerified: primary?.verification?.status === "verified",
        displayName: composed.length > 0 ? composed : (user.username ?? null),
      },
    };
  } catch {
    return { ok: false, status: 401 };
  }
}
