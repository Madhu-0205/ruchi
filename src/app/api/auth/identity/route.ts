// ─────────────────────────────────────────────────────────────
// RUCHI — POST /api/auth/identity (server-only)
// ─────────────────────────────────────────────────────────────
// "Which existing RUCHI user is this Clerk session?" — answered only for the
// caller themselves, only from a verified session, and only from a verified
// email. The request carries no identifier: adding an email or user id to the
// body is ignored by construction, because nothing in this handler reads one.
//
// This is the Phase 3.1 stand-in for the Neon `resolve_user` contract (Phase
// 2.2 §7, T1). It is READ-ONLY: no user is created, no mapping is written, no
// Supabase row is touched. That is why it can exist before Phase 3.2.
//
// Responses
//   200 { status: "linked", userId }   existing RUCHI UUID for this email
//   200 { status: "new" }              no RUCHI account with this email
//   200 { status: "unverified" }       email not verified → never claim
//   200 { status: "unavailable" }      lookup could not run (no credential)
//   401 { status: "unauthorized" }     no valid Clerk session
//   403 { status: "forbidden" }        cross-origin caller
//   503 { status: "unavailable" }      Clerk not configured for this server
//
// The body is never cached and never includes the email.

import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/auth/api-auth";
import { findRuchiUserIdByEmail } from "@/lib/auth/ruchi-identity-lookup";
import { verifyClerkSession } from "@/lib/auth/server-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Same-origin check for a state-free POST. A missing Origin is allowed (some
 * same-origin fetches omit it and no CORS relaxation exists); a present but
 * foreign Origin is refused.
 */
function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!isSameOrigin(req)) return json({ status: "forbidden" }, 403);

  const session = await verifyClerkSession();
  if (!session.ok) {
    if (session.status === 503) return json({ status: "unavailable" }, 503);
    return json({ status: "unauthorized" }, 401);
  }

  const { email, emailVerified } = session.session;
  // Rule R3: an unverified address can never claim anything.
  if (!emailVerified || !email) return json({ status: "unverified" });

  const supabase = createServiceRoleClient();
  if (!supabase) return json({ status: "unavailable" });

  const lookup = await findRuchiUserIdByEmail(supabase, email);
  if (lookup.status === "linked") {
    return json({ status: "linked", userId: lookup.userId });
  }
  if (lookup.status === "new") return json({ status: "new" });
  return json({ status: "unavailable" });
}
