// ─────────────────────────────────────────────────────────────
// RUCHI — read-only identity lookup (server-only)
// ─────────────────────────────────────────────────────────────
// Maps a *verified* email to an existing RUCHI UUID, using the Supabase admin
// API. This is a READ. It creates nothing, changes nothing and deletes
// nothing; it exists so that Phase 3.1 can preserve existing user identities
// before the Neon mapping table exists (Phase 3.2 replaces this module).
//
// Why the admin API: `auth.users` is not exposed through PostgREST, and the
// client's anon key cannot read it. The service-role client already exists for
// account deletion and is the only credential that can answer this question.
//
// Cost: GoTrue has no documented email filter, so this pages through users and
// compares normalised emails. Results (positive AND negative) are cached in
// process for five minutes, so a signing-in user costs one scan at most, and
// the scan is bounded (10 × 200) so a huge project degrades to `unavailable`
// rather than an unbounded loop.

import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseEmail } from "./identity";

export type IdentityLookup =
  | { status: "linked"; userId: string }
  | { status: "new" }
  | { status: "unavailable" };

const PAGE_SIZE = 200;
const MAX_PAGES = 10;
const CACHE_TTL_MS = 5 * 60 * 1000;

const cache = new Map<string, { at: number; result: IdentityLookup }>();

function readCache(email: string): IdentityLookup | null {
  const hit = cache.get(email);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(email);
    return null;
  }
  return hit.result;
}

function writeCache(email: string, result: IdentityLookup): void {
  cache.set(email, { at: Date.now(), result });
}

/** Test hook: forget cached lookups. */
export function resetIdentityLookupCacheForTests(): void {
  cache.clear();
}

/**
 * Find the existing RUCHI user id for a normalised email.
 * Never throws; a provider error is `unavailable`, which the caller reports
 * honestly instead of guessing a mapping.
 */
export async function findRuchiUserIdByEmail(
  client: SupabaseClient,
  email: string | null,
): Promise<IdentityLookup> {
  const normalised = normaliseEmail(email);
  if (!normalised) return { status: "unavailable" };

  const cached = readCache(normalised);
  if (cached) return cached;

  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const { data, error } = await client.auth.admin.listUsers({
        page,
        perPage: PAGE_SIZE,
      });
      if (error) {
        writeCache(normalised, { status: "unavailable" });
        return { status: "unavailable" };
      }
      const users = data?.users ?? [];
      const match = users.find((u) => normaliseEmail(u.email) === normalised);
      if (match && typeof match.id === "string" && match.id.length > 0) {
        const result: IdentityLookup = { status: "linked", userId: match.id };
        writeCache(normalised, result);
        return result;
      }
      if (users.length < PAGE_SIZE) break;
    }
    writeCache(normalised, { status: "new" });
    return { status: "new" };
  } catch {
    writeCache(normalised, { status: "unavailable" });
    return { status: "unavailable" };
  }
}
