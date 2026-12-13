// ─────────────────────────────────────────────────────────────
// RUCHI — what a savings figure is allowed to say
// ─────────────────────────────────────────────────────────────
// Migration 0008 makes `cooking_stats.total_saved` a VERIFIED-only aggregate
// and appends `verified_meals` / `unverified_saved`. Three things must never
// be confused, so the decision lives in one pure function instead of in each
// screen's JSX:
//
//   • no verified data at all      → say nothing
//   • ₹0 verified, verified rows   → say nothing (never "₹0 saved")
//   • unverified history exists    → say nothing as a claim (owner decision:
//                                    historical savings stay suppressed)
//   • verified rows and a positive total → that is the only claim allowed
//
// A response from a server that predates 0008 has no `verified_meals` key at
// all. That is "cannot verify", NOT "zero verified meals", so it also renders
// nothing — there is no fallback that revives the old unqualified meaning of
// `total_saved`.

export type SavingsDisplay =
  | { kind: "none" }
  | { kind: "verified"; amount: number }
  | { kind: "unverifiedOnly"; amount: number };

/** The subset of the server stats row this decision needs. */
export interface SavingsSource {
  totalSaved?: number | null;
  /** Absent when the server's response has no 0008 contract. */
  verifiedMeals?: number | null;
  /** Preserved outside the verified total. Never rendered as a claim. */
  unverifiedSaved?: number | null;
}

function finiteOrNull(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function savingsDisplay(
  source: SavingsSource | null | undefined,
): SavingsDisplay {
  if (!source) return { kind: "none" };

  const verified = finiteOrNull(source.verifiedMeals);
  // No completeness contract in the response: nothing about this total can be
  // verified, so nothing may be claimed.
  if (verified === null) return { kind: "none" };

  const unverified = finiteOrNull(source.unverifiedSaved) ?? 0;
  if (verified <= 0) {
    return unverified > 0
      ? { kind: "unverifiedOnly", amount: unverified }
      : { kind: "none" };
  }

  const amount = finiteOrNull(source.totalSaved) ?? 0;
  // Verified rows exist but they add up to nothing: still not a claim.
  return amount > 0 ? { kind: "verified", amount } : { kind: "none" };
}
