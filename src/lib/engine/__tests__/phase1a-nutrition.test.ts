// Phase 1A regression coverage:
// - count → gram resolution never falls back to 1 g
// - one serving factor drives quantities and nutrition
// - optional lines are included only when selected
// - completion totals use the selected portion

import { describe, expect, it } from "vitest";
import { findIngredient } from "@/lib/data/ingredients";
import { getRecipe } from "@/lib/data/recipes";
import {
  computeCookedMealTotals,
  computeCost,
  computeNutrition,
  computeNutritionBreakdown,
} from "@/lib/engine/nutrition";
import { resolveGrams } from "@/lib/engine/units";
import type { Recipe, RecipeIngredient } from "@/lib/types";

const count = (ingredientId: string, qty: number): RecipeIngredient => ({
  ingredientId,
  qty,
  unit: "count",
  scalable: true,
});

function ingredient(id: string) {
  const ing = findIngredient(id);
  if (!ing) throw new Error(`missing test ingredient ${id}`);
  return ing;
}

function recipeWith(ingredients: RecipeIngredient[]): Recipe {
  return {
    id: "phase-1a-fixture",
    name: "Phase 1A fixture",
    description: "test",
    cuisine: "test",
    diet: "veg",
    category: "lunch",
    heroEmoji: "🍚",
    timeMin: 10,
    difficulty: "easy",
    servings: 2,
    ingredients,
    steps: [],
    nutritionPerServing: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    tags: [],
    equipment: [],
    beginnerTips: [],
    substitutions: [],
    deliveryCompare: { name: "test", cost: 100 },
  };
}

describe("count-to-gram resolution", () => {
  it("uses verified masses for bread, eggs, cheese, and spring onion", () => {
    expect(resolveGrams(count("bread", 4), 2, ingredient("bread")).grams).toBe(112);
    expect(resolveGrams(count("egg", 2), 2, ingredient("egg")).grams).toBe(100);
    expect(resolveGrams(count("cheese", 2), 2, ingredient("cheese")).grams).toBe(56);
    expect(resolveGrams(count("spring-onion", 2), 2, ingredient("spring-onion")).grams).toBe(30);
  });

  it("uses the estimated catalog piece masses for traditional count foods", () => {
    for (const [id, grams] of [
      ["brinjal", 250],
      ["chaat-papdi", 4],
      ["pani-puri-shells", 4.9],
      ["drumstick", 120],
    ] as const) {
      const result = resolveGrams(count(id, 1), 2, ingredient(id));
      expect(result.grams, id).toBe(grams);
    }
  });

  it("still returns an explicit unresolved state when no piece weight exists", () => {
    // Paneer is sold by weight; it has no piece mass, so one "paneer" stays
    // unresolved rather than becoming one gram.
    const result = resolveGrams(count("paneer", 1), 2, ingredient("paneer"));
    expect(result.grams).toBeNull();
    expect(result.reason).toBeTruthy();
  });

  it("accepts an explicit user-entered weight", () => {
    const result = resolveGrams(count("brinjal", 1), 2, ingredient("brinjal"), 125);
    expect(result.grams).toBe(125);
    expect(result.source).toBe("user-entered weight");
  });

  it("does not silently include unresolved lines in nutrition", () => {
    const recipe = recipeWith([
      { ingredientId: "egg", qty: 100, unit: "g", scalable: true },
      count("paneer", 1),
    ]);
    const n = computeNutrition(recipe, 2);
    expect(n.complete).toBe(false);
    expect(n.unresolved).toContain("paneer");
    // Egg still contributes; unresolved paneer contributes nothing.
    expect(n.protein).toBeGreaterThan(0);
  });
});

describe("serving consistency", () => {
  it("uses one scaling contract for total nutrition and per-serving nutrition", () => {
    const recipe = recipeWith([
      { ingredientId: "paneer", qty: 100, unit: "g", scalable: true },
      { ingredientId: "oil", qty: 1, unit: "tbsp", scalable: false },
    ]);

    const b1 = computeNutritionBreakdown(recipe, 1);
    const b2 = computeNutritionBreakdown(recipe, 2);
    const b4 = computeNutritionBreakdown(recipe, 4);

    expect(b2.total.calories).toBeGreaterThan(b1.total.calories);
    expect(b4.total.calories).toBeGreaterThan(b2.total.calories);
    expect(b4.perServing.calories).toBeGreaterThan(0);
    expect(b4.total.calories).toBeGreaterThanOrEqual(b4.perServing.calories);
  });

  it("scales the named representative recipes without a per-serving collapse", () => {
    for (const id of [
      "masala-omelette",
      "paneer-curry",
      "dal-rice",
      "masala-egg-sandwich",
    ]) {
      const recipe = getRecipe(id);
      if (!recipe) continue;
      const two = computeNutritionBreakdown(recipe, 2);
      const four = computeNutritionBreakdown(recipe, 4);
      expect(four.total.calories, id).toBeGreaterThanOrEqual(two.total.calories);
      expect(four.perServing.calories, id).toBeGreaterThanOrEqual(
        Math.floor(two.perServing.calories * 0.85),
      );
    }
  });

  it("keeps total cost non-decreasing as servings grow", () => {
    const recipe = getRecipe("egg-fried-rice");
    if (!recipe) return;
    expect(computeCost(recipe, 4)).toBeGreaterThanOrEqual(computeCost(recipe, 2));
  });
});

describe("optional ingredient selection", () => {
  const recipe = recipeWith([
    { ingredientId: "paneer", qty: 400, unit: "g", scalable: true },
    { ingredientId: "egg", qty: 4, unit: "count", scalable: true, optional: true },
    { ingredientId: "butter", qty: 20, unit: "g", scalable: true, optional: true },
  ]);

  it("includes optional lines by default (visible default in the UI)", () => {
    const all = computeNutrition(recipe, 2);
    expect(all.protein).toBeGreaterThan(50);
  });

  it("excludes all optional lines when none are selected", () => {
    const none = computeNutrition(recipe, 2, { includedOptionalIds: [] });
    expect(none.protein).toBeLessThan(45);
  });

  it("supports a partial optional selection", () => {
    const eggOnly = computeNutrition(recipe, 2, { includedOptionalIds: ["egg"] });
    const all = computeNutrition(recipe, 2);
    expect(eggOnly.protein).toBeGreaterThan(45);
    expect(eggOnly.calories).toBeLessThan(all.calories);
  });

  it("recalculates total nutrition with a serving change and the same selection", () => {
    const options = { includedOptionalIds: ["egg"] };
    const one = computeNutritionBreakdown(recipe, 1, options);
    const four = computeNutritionBreakdown(recipe, 4, options);
    expect(four.total.calories).toBeGreaterThan(one.total.calories);
    // Scalable lines keep per-serving nutrition stable, not silently reduced.
    expect(four.perServing.calories).toBeGreaterThanOrEqual(one.perServing.calories);
  });
});

describe("cooked meal completion totals", () => {
  const recipe = getRecipe("paneer-egg-bhurji");

  it("records the selected 1, 2, 3 and 4 portion counts", () => {
    if (!recipe) throw new Error("paneer-egg-bhurji missing");
    for (const servings of [1, 2, 3, 4]) {
      const cooked = computeCookedMealTotals(recipe, servings);
      expect(cooked.servings).toBe(servings);
      expect(cooked.calories).toBeGreaterThan(0);
      expect(cooked.proteinG).toBeGreaterThan(0);
      expect(cooked.cost).toBeGreaterThan(0);
      expect(cooked.deliveryCompareCost).toBe(recipe.deliveryCompare.cost);
    }
  });

  it("records the whole batch; per-serving drift stays within the documented cap", () => {
    if (!recipe) throw new Error("paneer-egg-bhurji missing");
    const two = computeCookedMealTotals(recipe, 2);
    const four = computeCookedMealTotals(recipe, 4);
    expect(four.calories).toBeGreaterThan(two.calories);
    expect(four.proteinG).toBeGreaterThan(two.proteinG);
    // Non-scalable oil/spices cap at 1.5×, so four servings can differ from
    // the two-serving per-person figure, but only within that documented cap.
    expect(Math.abs(four.calories / 4 - two.calories / 2)).toBeLessThanOrEqual(
      Math.max(30, (two.calories / 2) * 0.15),
    );
  });

  it("uses the same optional selection for the recorded batch", () => {
    const optionalRecipe = recipeWith([
      { ingredientId: "paneer", qty: 400, unit: "g", scalable: true },
      { ingredientId: "egg", qty: 4, unit: "count", scalable: true, optional: true },
    ]);
    const without = computeCookedMealTotals(optionalRecipe, 2, { includedOptionalIds: [] });
    const withEgg = computeCookedMealTotals(optionalRecipe, 2, { includedOptionalIds: ["egg"] });
    expect(withEgg.proteinG).toBeGreaterThan(without.proteinG);
  });
});
