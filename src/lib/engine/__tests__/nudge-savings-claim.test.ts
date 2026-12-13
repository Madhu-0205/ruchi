// ─────────────────────────────────────────────────────────────
// RUCHI — the nudge engine must never make a money claim
// ─────────────────────────────────────────────────────────────
// M0.3.1 C3. The engine used to build "You saved ₹X this week." from a raw weekly figure, with
// no notion of verified completeness — a claim that bypassed savingsDisplay() entirely. It was
// removed rather than routed, because buildNudges() has no consumer (the in-app suggestion panel
// was removed; see audit-work/PROFILE_AND_BRAND_REVIEW.md).
//
// These assertions are deliberately about the OUTPUT, not about the deleted branch: whatever a
// future edit adds, no nudge may emit a rupee amount unless it goes through the selector.

import { describe, expect, it } from "vitest";
import type { NudgeKind } from "@/lib/types";
import { buildNudges } from "../nudge";

const at = (hour: number) => new Date(2026, 8, 16, hour, 30).getTime();

/** Every trigger satisfied at once, so any live nudge is produced. */
const allEligible = {
  inventoryNames: ["Eggs", "Tomato", "Onion", "Paneer"],
  expiringSoonNames: ["Tomato", "Spinach"],
  hasCookedBefore: true,
  mealsThisWeek: 5,
  lastCookedAt: at(19) - 5 * 24 * 60 * 60 * 1000,
  lastNudges: {} as Record<NudgeKind, number>,
};

/** Rupee amounts as a user would read them: "₹221", "₹ 221", "₹1,840". */
const MONEY = /₹\s*\d/;

describe("buildNudges — no unverified savings claim", () => {
  it("emits no rupee amount at any hour, with every trigger satisfied", () => {
    for (let hour = 0; hour < 24; hour++) {
      for (const n of buildNudges({ ...allEligible, now: at(hour) })) {
        expect(`${n.title} ${n.body}`).not.toMatch(MONEY);
      }
    }
  });

  it("never produces the removed after-cook savings nudge", () => {
    // 17:00-22:00 was the old savings window, with a cook in the past.
    for (const hour of [17, 18, 19, 20, 21, 22]) {
      const kinds = buildNudges({ ...allEligible, now: at(hour) }).map((n) => n.kind);
      expect(kinds).not.toContain("after-cook");
    }
  });

  it("still produces the non-monetary nudges it is meant to", () => {
    const kinds = buildNudges({ ...allEligible, now: at(19) }).map((n) => n.kind);
    expect(kinds).toContain("evening-dinner");
    expect(kinds).toContain("expiry");
    expect(kinds).toContain("habit");
    expect(kinds.length).toBeGreaterThan(0);
  });
});
