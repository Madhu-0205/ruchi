// Phase 1A.2 serving contract:
// per-serving nutrition = whole-batch nutrition / selected servings, where
// the batch is the sum of the quantities actually used for that selection.

import { describe, expect, it } from "vitest";
import { findIngredient } from "@/lib/data/ingredients";
import { getRecipe } from "@/lib/data/recipes";
import {
  computeCookedMealTotals,
  computeCostBreakdown,
  computeNutritionBreakdown,
} from "@/lib/engine/nutrition";
import { resolveGrams } from "@/lib/engine/units";

const REPRESENTATIVE = [
  "masala-omelette",
  "paneer-curry",
  "dal-rice",
  "cheese-maggi",
] as const;

describe("batch and per-serving contract", () => {
  for (const id of REPRESENTATIVE) {
    it(`${id}: per-serving is batch divided by the selected servings`, () => {
      const recipe = getRecipe(id);
      if (!recipe) throw new Error(`${id} missing`);

      let previousTotal = 0;
      for (const servings of [1, 2, 3, 4]) {
        const nutrition = computeNutritionBreakdown(recipe, servings);
        const cost = computeCostBreakdown(recipe, servings);

        // M0-C: volume lines without a catalogued density stay unresolved, and
        // the completeness flag must say so rather than assume 5 g/tsp.
        expect(nutrition.complete, `${id} at ${servings}`).toBe(
          nutrition.unresolved.length === 0,
        );
        expect(cost.complete, `${id} at ${servings}`).toBe(cost.unresolved.length === 0);
        expect(
          Math.abs(nutrition.perServing.calories - nutrition.total.calories / servings),
          `${id} calories at ${servings}`,
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(nutrition.perServing.protein - nutrition.total.protein / servings),
          `${id} protein at ${servings}`,
        ).toBeLessThanOrEqual(1);
        expect(cost.perServing, `${id} cost at ${servings}`).toBe(
          Math.round(cost.total / servings),
        );
        expect(nutrition.total.calories).toBeGreaterThanOrEqual(previousTotal);
        previousTotal = nutrition.total.calories;
      }
    });
  }

  it("sums every included ingredient into the whole-batch total", () => {
    const recipe = getRecipe("masala-omelette");
    if (!recipe) throw new Error("masala-omelette missing");

    for (const servings of [1, 2, 3, 4]) {
      let kcal = 0;
      let protein = 0;
      for (const ri of recipe.ingredients) {
        const ing = findIngredient(ri.ingredientId);
        if (!ing) throw new Error(`${ri.ingredientId} missing`);
        const grams = resolveGrams(ri, servings, ing).grams;
        // Unresolved lines contribute nothing to either side of the sum.
        if (grams === null) continue;
        kcal += (grams / 100) * ing.nutritionPer100.kcal;
        protein += (grams / 100) * ing.nutritionPer100.protein;
      }

      const breakdown = computeNutritionBreakdown(recipe, servings);
      expect(breakdown.total.calories).toBe(Math.round(kcal));
      expect(breakdown.total.protein).toBe(Math.round(protein));
    }
  });
});

describe("optional selection consistency", () => {
  it("uses the same included ids for nutrition, cost and completion", () => {
    const recipe = getRecipe("masala-omelette");
    if (!recipe) throw new Error("masala-omelette missing");
    const withoutOptional = { includedOptionalIds: [] as string[] };
    const optionalIds = recipe.ingredients
      .filter((ri) => ri.optional)
      .map((ri) => ri.ingredientId);

    const included = computeNutritionBreakdown(recipe, 2);
    const excluded = computeNutritionBreakdown(recipe, 2, withoutOptional);
    const includedCost = computeCostBreakdown(recipe, 2);
    const excludedCost = computeCostBreakdown(recipe, 2, withoutOptional);
    const cooked = computeCookedMealTotals(recipe, 2);

    expect(optionalIds.length).toBeGreaterThan(0);
    expect(excluded.total.calories).toBeLessThan(included.total.calories);
    expect(excludedCost.total).toBeLessThan(includedCost.total);
    expect(cooked.calories).toBe(included.total.calories);
    expect(cooked.cost).toBe(includedCost.total);
    expect(cooked.proteinG).toBe(included.total.protein);
  });

  it("supports toggling a single optional ingredient without stale totals", () => {
    const recipe = getRecipe("masala-omelette");
    if (!recipe) throw new Error("masala-omelette missing");

    const all = computeNutritionBreakdown(recipe, 2);
    const noChili = computeNutritionBreakdown(recipe, 2, {
      includedOptionalIds: ["coriander-leaves", "milk"],
    });
    const back = computeNutritionBreakdown(recipe, 2, {
      includedOptionalIds: ["green-chili", "coriander-leaves", "milk"],
    });

    expect(noChili.total.calories).toBeLessThan(all.total.calories);
    expect(back.total.calories).toBe(all.total.calories);
  });
});

describe("unresolved and special scaling", () => {
  it("now resolves a counted brinjal with the estimated piece mass", () => {
    const recipe = getRecipe("baingan-bharta");
    if (!recipe) throw new Error("baingan-bharta missing");

    const breakdown = computeNutritionBreakdown(recipe, 2);
    expect(breakdown.complete).toBe(true);
    expect(breakdown.unresolved).toEqual([]);
    expect(breakdown.total.calories).toBeGreaterThan(0);
    expect(breakdown.perServing.calories).toBe(
      Math.round(breakdown.total.calories / 2),
    );
  });

  it("caps non-scalable seasoning above two servings and explains the batch", () => {
    const recipe = getRecipe("masala-omelette");
    if (!recipe) throw new Error("masala-omelette missing");
    const oil = recipe.ingredients.find((ri) => ri.ingredientId === "oil");
    if (!oil) throw new Error("oil missing");

    // Oil carries an estimated density (15 ml × 0.91 g/ml), not 1 g/ml.
    const oilGrams = resolveGrams(oil, 2, findIngredient("oil")!).grams;
    expect(oilGrams).not.toBeNull();
    expect(oilGrams!).toBeGreaterThan(0);
    expect(resolveGrams(oil, 2, findIngredient("oil")!).source).toMatch(/0\.91/);

    const four = computeNutritionBreakdown(recipe, 4);
    const two = computeNutritionBreakdown(recipe, 2);
    expect(four.total.calories).toBeGreaterThan(two.total.calories);
    expect(four.perServing.calories).toBeLessThanOrEqual(two.perServing.calories);
  });
});
