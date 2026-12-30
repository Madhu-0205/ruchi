import { describe, expect, it } from "vitest";
import { recommendationGroups, type MatchFilters } from "@/lib/engine/match";
import { evaluateIngredientReadiness } from "@/lib/cooking/readiness";

function filters(hasIds: string[], extra: Partial<MatchFilters> = {}): MatchFilters {
  return {
    hasIds,
    intents: [],
    timeMax: 0,
    budgetMax: 0,
    servings: 2,
    diet: "non-vegetarian",
    allergyStatus: "confirmed_none",
    ...extra,
  };
}

describe("V3.2.1 recommendation groups", () => {
  it("keeps near-miss dishes in labelled groups instead of hiding them", () => {
    const groups = recommendationGroups(filters(["paneer", "onion", "tomato"]));
    expect(groups.readyToCook.length).toBeGreaterThan(0);
    expect(groups.readyToCook.every((r) => r.missing.length === 0)).toBe(true);
    // Kadai paneer needs capsicum; it must not be called ready.
    const kadai = groups.cookWithReplacement.find((r) => r.recipe.id === "kadai-paneer");
    expect(kadai).toBeDefined();
    expect(kadai!.missing).toContain("capsicum");
  });

  it("puts quantity-short dishes in ready-after-checking, not ready-to-cook", () => {
    const now = Date.now();
    const pantry = [
      { id: "p1", ingredientId: "paneer", name: "Paneer", quantity: 150, unit: "g" as const, category: "dairy" as const, storage: "fridge" as const, updatedAt: now },
      { id: "p2", ingredientId: "onion", name: "Onion", quantity: 2, unit: "piece" as const, category: "vegetables" as const, storage: "pantry" as const, updatedAt: now },
      { id: "p3", ingredientId: "tomato", name: "Tomato", quantity: 2, unit: "piece" as const, category: "vegetables" as const, storage: "pantry" as const, updatedAt: now },
    ];
    const groups = recommendationGroups(filters(["paneer", "onion", "tomato"], { pantry, now }), 100);
    expect(groups.readyToCook.some((r) => r.recipe.id === "paneer-bhurji")).toBe(false);
    expect(groups.readyAfterCheckingQuantities.some((r) => r.recipe.id === "paneer-bhurji")).toBe(true);
    const readiness = evaluateIngredientReadiness({
      recipe: groups.readyAfterCheckingQuantities.find((r) => r.recipe.id === "paneer-bhurji")!.recipe,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"],
      pantry,
      prefs: { diet: "non-vegetarian", allergies: [], allergyStatus: "confirmed_none" },
      now,
    });
    expect(readiness.readyForCooking).toBe(false);
  });

  it("creates a scanned-ingredient group when scannedIds are supplied", () => {
    const groups = recommendationGroups(
      filters(["potato", "tomato", "onion", "green-chili"], {
        context: "scan",
        scannedIds: ["potato", "tomato", "onion", "green-chili"],
      }),
    );
    expect(groups.moreUsingScannedIngredients.length).toBeGreaterThan(0);
    expect(groups.moreUsingScannedIngredients.every((r) => r.missing.length >= 1)).toBe(true);
  });

  it("does not duplicate recipes across groups", () => {
    const groups = recommendationGroups(filters(["paneer", "onion", "tomato"]));
    const ids = [
      ...groups.readyToCook,
      ...groups.readyAfterCheckingQuantities,
      ...groups.cookWithReplacement,
      ...groups.oneIngredientMissing,
      ...groups.twoIngredientsMissing,
      ...groups.moreUsingScannedIngredients,
    ].map((r) => r.recipe.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
