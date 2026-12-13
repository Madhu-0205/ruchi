// ─────────────────────────────────────────────────────────────
// RUCHI — savings display selector (migration 0008 contract)
// ─────────────────────────────────────────────────────────────
// Pins the one rule the money surfaces follow: a rupee claim exists only when
// the server's verified aggregate says at least one record was counted AND
// the total is positive. Everything else says nothing.

import { describe, expect, it } from "vitest";
import { savingsDisplay } from "../savings-display";

describe("savingsDisplay", () => {
  it("claims nothing for an older response shape without verified_meals", () => {
    // Pre-0008 server: total_saved still exists but is the unqualified figure.
    // Treating a missing key as 0 verified would be a different mistake; the
    // only safe reading is "cannot verify".
    expect(savingsDisplay({ totalSaved: 421 })).toEqual({ kind: "none" });
    expect(savingsDisplay({ totalSaved: 421, verifiedMeals: null })).toEqual({
      kind: "none",
    });
  });

  it("claims nothing when there are no stats at all", () => {
    expect(savingsDisplay(null)).toEqual({ kind: "none" });
    expect(savingsDisplay(undefined)).toEqual({ kind: "none" });
  });

  it("separates unverified historical savings from a claim", () => {
    // The owner's decision: this data is preserved but rendered as nothing.
    expect(
      savingsDisplay({ verifiedMeals: 0, totalSaved: 0, unverifiedSaved: 421 }),
    ).toEqual({ kind: "unverifiedOnly", amount: 421 });
  });

  it("claims nothing for a brand-new account with no rows", () => {
    expect(
      savingsDisplay({ verifiedMeals: 0, totalSaved: 0, unverifiedSaved: 0 }),
    ).toEqual({ kind: "none" });
    expect(savingsDisplay({ verifiedMeals: 0, totalSaved: 0 })).toEqual({
      kind: "none",
    });
  });

  it("never renders a verified zero as a saving", () => {
    // Verified rows exist but every one cost more than delivery, or was
    // clamped to 0. "₹0 kept in your pocket" would be a false statement.
    expect(
      savingsDisplay({ verifiedMeals: 3, totalSaved: 0, unverifiedSaved: 0 }),
    ).toEqual({ kind: "none" });
  });

  it("claims the verified amount when verified rows carry value", () => {
    expect(
      savingsDisplay({ verifiedMeals: 3, totalSaved: 421, unverifiedSaved: 900 }),
    ).toEqual({ kind: "verified", amount: 421 });
  });

  it("never lets an unverified amount leak into the verified claim", () => {
    const shown = savingsDisplay({
      verifiedMeals: 1,
      totalSaved: 120,
      unverifiedSaved: 5000,
    });
    expect(shown).toEqual({ kind: "verified", amount: 120 });
    expect(shown.kind === "verified" && shown.amount).not.toBe(5120);
  });

  it("ignores non-finite values instead of printing them", () => {
    expect(
      savingsDisplay({ verifiedMeals: 2, totalSaved: Number.NaN }),
    ).toEqual({ kind: "none" });
    expect(
      savingsDisplay({ verifiedMeals: Number.NaN, totalSaved: 100 }),
    ).toEqual({ kind: "none" });
    expect(
      savingsDisplay({ verifiedMeals: 1, totalSaved: 50, unverifiedSaved: Number.NaN }),
    ).toEqual({ kind: "verified", amount: 50 });
  });
});
