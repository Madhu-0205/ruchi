// Independent reference fixtures for Phase 1A.
//
// These expected values are hard-coded from the cited reference, not produced
// by computeNutrition(). They check the arithmetic/conversion path against a
// documented source. This is not a full food-composition validation; Phase 1B
// owns source-level verification and provenance.

import { describe, expect, it } from "vitest";
import { computeNutritionBreakdown } from "@/lib/engine/nutrition";
import type { Recipe } from "@/lib/types";

interface ReferenceFixture {
  food: string;
  source: string;
  identifier: string;
  preparation: string;
  edibleGrams: number;
  servingGrams: number;
  reference: { calories: number; protein: number; carbs: number; fat: number };
  tolerance: number;
  method: string;
}

const FIXTURES: ReferenceFixture[] = [
  {
    food: "Egg",
    source: "USDA FoodData Central, large egg",
    identifier: "egg",
    preparation: "raw, edible portion",
    edibleGrams: 100,
    servingGrams: 100,
    reference: { calories: 155, protein: 13, carbs: 1.1, fat: 11 },
    tolerance: 1,
    method: "100 g edible portion, direct per-100 g reference",
  },
  {
    food: "Bread",
    source: "USDA FoodData Central, commercially prepared bread",
    identifier: "bread",
    preparation: "ready to eat",
    edibleGrams: 56,
    servingGrams: 56,
    reference: { calories: 148, protein: 5, carbs: 27.4, fat: 1.8 },
    tolerance: 2,
    method: "two 28 g slices; per-100 g × 0.56",
  },
  {
    food: "Paneer",
    source: "RUCHI catalog reference value (pending Phase 1B IFCT verification)",
    identifier: "paneer",
    preparation: "raw",
    edibleGrams: 100,
    servingGrams: 100,
    reference: { calories: 296, protein: 20, carbs: 3.4, fat: 22 },
    tolerance: 1,
    method: "100 g edible portion, catalog reference",
  },
];

function fixtureRecipe(f: ReferenceFixture): Recipe {
  return {
    id: `fixture-${f.identifier}`,
    name: f.food,
    description: "reference fixture",
    cuisine: "test",
    diet: "veg",
    category: "lunch",
    heroEmoji: "🍽️",
    timeMin: 1,
    difficulty: "easy",
    servings: 2,
    ingredients: [
      // The recipe baseline is two servings; double the edible weight so a
      // one-serving calculation yields exactly the reference portion.
      { ingredientId: f.identifier, qty: f.edibleGrams * 2, unit: "g", scalable: true },
    ],
    steps: [],
    nutritionPerServing: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    tags: [],
    equipment: [],
    beginnerTips: [],
    substitutions: [],
    deliveryCompare: { name: "test", cost: 0 },
  };
}

describe("independent nutrition reference fixtures", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.food}: arithmetic matches ${fixture.source}`, () => {
      const total = computeNutritionBreakdown(fixtureRecipe(fixture), 1).total;
      expect(Math.abs(total.calories - fixture.reference.calories)).toBeLessThanOrEqual(
        fixture.tolerance,
      );
      expect(Math.abs(total.protein - fixture.reference.protein)).toBeLessThanOrEqual(
        fixture.tolerance,
      );
      expect(Math.abs(total.carbs - fixture.reference.carbs)).toBeLessThanOrEqual(
        fixture.tolerance,
      );
      expect(Math.abs(total.fat - fixture.reference.fat)).toBeLessThanOrEqual(
        fixture.tolerance,
      );
    });
  }
});
