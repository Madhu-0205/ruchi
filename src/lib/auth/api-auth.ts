// ─────────────────────────────────────────────────────────────
// RUCHI — server-side API authentication (server-only)
// ─────────────────────────────────────────────────────────────
// The single auth gate for every user-scoped API route. The request's
// Supabase session Bearer is verified against Supabase Auth (the ONLY
// authority) and the route proceeds with the verified user — a
// client-supplied user_id is never trusted for ownership anywhere.
// Ownership itself stays enforced by RLS; this module answers only
// "who is calling?" so no route re-implements it.
//
// Failures return a generic 401 with no provider detail (same posture
// as the app's auth card: honest, non-enumerating, non-technical).

import { createClient } from "@supabase/supabase-js";

/**
 * Shape the routes need: the verified caller's RUCHI id.
 *
 * Phase 3.1 note: when Clerk is the identity authority, `provider` is `clerk`
 * and `subject` carries the Clerk user id. `id` is the resolved RUCHI UUID
 * when one exists, and `""` when the caller has no RUCHI account yet — an
 * empty id can never match a row, so ownership checks fail closed instead of
 * comparing against a subject. Routes that act on ownership must therefore
 * refuse when `id` is empty (account deletion does exactly that until 3.2).
 */
export interface AuthedUser {
  id: string;
  /** Clerk user id, present only on clerk-authenticated requests. */
  subject?: string;
  provider?: "clerk" | "supabase";
}

function supabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Accept both spellings of the publishable key; publishable is canonical.
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url, key };
}

function serviceRoleEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

/** True when Supabase env vars exist server-side. */
export function isSupabaseServerConfigured(): boolean {
  return supabaseEnv() !== null;
}

/**
 * Server-only client configured with the service-role key.
 * Used ONLY for privileged server operations (e.g. account deletion).
 * Never exposed to the browser and never constructed with a user-supplied key.
 */
export function createServiceRoleClient() {
  const env = serviceRoleEnv();
  if (!env) return null;
  return createClient(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** True when the service-role key is configured server-side. */
export function isServiceRoleConfigured(): boolean {
  return serviceRoleEnv() !== null;
}

export type ApiAuthResult =
  | { ok: true; user: AuthedUser }
  | { ok: false; status: 401 };

/**
 * Verify the request's Supabase session Bearer. Returns the verified
 * user, or a 401 the route can return verbatim. Never throws.
 */
export async function authenticateRequest(req: Request): Promise<ApiAuthResult> {
  // ── Clerk era (Phase 3.1+) ───────────────────────────────────
  // When Clerk accounts are enabled it is the ONLY authentication authority: no
  // Bearer fallback, because accepting both would mean a token minted by the
  // provider we are retiring still opens the API. A publishable key on its own
  // must not flip this switch — see `isClerkEnabled`.
  const { isClerkEnabled } = await import("./clerk-config");
  if (isClerkEnabled()) {
    // Imported lazily so the legacy path (and its tests) never loads the
    // Clerk server SDK.
    const { verifyClerkSession } = await import("./server-session");
    const session = await verifyClerkSession();
    if (!session.ok) return { ok: false, status: 401 };

    // Resolve the RUCHI UUID separately from the Clerk fact. A failed or
    // unavailable lookup yields "" (never the subject) — see AuthedUser.
    const { findRuchiUserIdByEmail } = await import("./ruchi-identity-lookup");
    const client = createServiceRoleClient();
    const lookup = client
      ? await findRuchiUserIdByEmail(client, session.session.email)
      : ({ status: "unavailable" } as const);

    return {
      ok: true,
      user: {
        id: lookup.status === "linked" ? lookup.userId : "",
        subject: session.session.subject,
        provider: "clerk",
      },
    };
  }

  const env = supabaseEnv();
  if (!env) return { ok: false, status: 401 };

  const auth = req.headers.get("Authorization");
  if (!auth || !auth.toLowerCase().startsWith("bearer ")) {
    return { ok: false, status: 401 };
  }

  // Scoped client carrying the caller's token — auth.getUser() verifies
  // the JWT against Supabase Auth server-side (signature + expiry) and
  // returns the canonical user, or errors for tampered/expired tokens.
  const supabase = createClient(env.url, env.key, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data, error } = await supabase.auth.getUser();
    const user = data?.user;
    if (error || !user) return { ok: false, status: 401 };
    return { ok: true, user: { id: user.id, provider: "supabase" } };
  } catch {
    return { ok: false, status: 401 };
  }
}
