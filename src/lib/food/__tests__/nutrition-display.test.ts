// ─────────────────────────────────────────────────────────────
// RUCHI — protein display regression
// ─────────────────────────────────────────────────────────────
// One rule for Home cards, recipe details and meal summaries:
//   • no substantiated value → "Protein unavailable" (never "0g")
//   • a partial value        → "~14g" with an explicit partial label
//   • a complete value       → the plain number
//
// The Maggi case was the real regression: the noodle packet and the oil
// had no evidence, so the total read "~0g". Both now carry estimated
// evidence (packet 70 g, oil density 0.91), so Maggi is complete. A partial
// total still keeps the ~ label and says what it covers.

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { computeNutritionBreakdown } from "@/lib/engine/nutrition";
import {
  proteinDisplay,
  recipePartialEvidence,
  type PartialEvidenceSummary,
} from "@/lib/food/partial-data";

describe("protein display", () => {
  it("no longer reads ~0g for Maggi: every line now resolves", () => {
    const recipe = getRecipe("maggi-masala");
    expect(recipe).toBeDefined();
    expect(recipePartialEvidence(recipe!, 2)).toBeNull();

    const nutrition = computeNutritionBreakdown(recipe!, 2);
    expect(nutrition.complete).toBe(true);
    expect(nutrition.perServing.protein).toBeGreaterThan(0);
    const display = proteinDisplay(true, nutrition.perServing.protein, null);
    expect(display.value.startsWith("~")).toBe(false);
    expect(display.label).toBe("Protein");
  });

  it("labels a partial total with ~ and says what it covers", () => {
    const gap: PartialEvidenceSummary = {
      items: [{ ingredientId: "paneer", name: "Paneer", kind: "density" }],
      count: 1,
      kinds: ["density"],
    };
    const display = proteinDisplay(true, 14, gap);
    expect(display.available).toBe(true);
    expect(display.value).toBe("~14g");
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
