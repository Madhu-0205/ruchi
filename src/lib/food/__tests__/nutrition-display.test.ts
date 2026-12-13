// ─────────────────────────────────────────────────────────────
// RUCHI — protein display regression
// ─────────────────────────────────────────────────────────────
// One rule for Home cards, recipe details and meal summaries:
//   • no substantiated value → "Protein unavailable" (never "0g")
//   • a partial value        → "~14g" with an explicit partial label
//   • a complete value       → the plain number
//
// The Maggi case is the real regression: the noodle pack has evidence, the
// oil does not, so the total is meaningful but incomplete. It must read as a
// qualified number, not as a measurement and not as zero.

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { computeNutritionBreakdown } from "@/lib/engine/nutrition";
import {
  proteinDisplay,
  recipePartialEvidence,
} from "@/lib/food/partial-data";

describe("protein display", () => {
  it("labels a Maggi-style partial total with ~ and says what it covers", () => {
    const recipe = getRecipe("maggi-masala");
    expect(recipe).toBeDefined();
    const gap = recipePartialEvidence(recipe!, 2);
    expect(gap).not.toBeNull();

    const nutrition = computeNutritionBreakdown(recipe!, 2);
    const available = nutrition.perServing.availability.protein !== "unavailable";
    const display = proteinDisplay(available, nutrition.perServing.protein, gap);

    expect(display.available).toBe(true);
    expect(display.value.startsWith("~")).toBe(true);
    expect(display.label).toBe("Protein (partial)");
    expect(display.note).toBe("Covers only the measured ingredients.");
  });

  it("says 'Protein unavailable' when nothing can be substantiated", () => {
    const display = proteinDisplay(false, 0, null);
    expect(display.value).toBe("Unavailable");
    expect(display.label).toBe("Protein unavailable");
    expect(display.value).not.toBe("0g");
  });

  it("keeps a complete total unqualified", () => {
    const display = proteinDisplay(true, 27, null);
    expect(display).toMatchObject({
      available: true,
      value: "27g",
      label: "Protein",
      note: null,
    });
  });
});
