// ─────────────────────────────────────────────────────────────
// Phase 1B.5.1 — legacy nutrition boundary
// ─────────────────────────────────────────────────────────────
// The mandated regression matrix. One rule runs through every case: a number
// is only shown when availability explicitly says it is data. Missing
// metadata, a coercing fallback and an ambiguous zero all render `—`.

import { describe, expect, it } from "vitest";
import { findIngredient } from "@/lib/data/ingredients";
import { proteinForSort } from "@/lib/data/taxonomy";
import { PROTEIN_MIN_G, recipeFactsFor } from "@/lib/context/attention";
import { proteinFacade, proteinScoreContribution } from "@/lib/engine/match";
import { proteinSearchCredit } from "@/lib/engine/search";
import {
  computeCookedMealTotals,
  computeNutrition,
  computeNutritionBreakdown,
  formatNutrient,
  isNutrientAvailable,
  normalizeNutrition,
  nutrientForRanking,
} from "@/lib/engine/nutrition";
import type { Recipe, RecipeIngredient } from "@/lib/types";

// ── Fixtures ────────────────────────────────────────────────

function makeRecipe(ingredients: RecipeIngredient[], servings = 2): Recipe {
  return {
    id: "phase-1b51-fixture",
    name: "Phase 1B.5.1 fixture",
    description: "legacy boundary fixture",
    cuisine: "test",
    diet: "egg",
    category: "lunch",
    heroEmoji: "🍳",
    timeMin: 1,
    difficulty: "easy",
    servings,
    ingredients,
    steps: [],
    nutritionPerServing: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    tags: [],
    equipment: [],
    beginnerTips: [],
    substitutions: [],
    deliveryCompare: { name: "none", cost: 0 },
  };
}

const grams = (ingredientId: string, qty: number): RecipeIngredient => ({
  ingredientId,
  qty,
  unit: "g",
  scalable: true,
});
const count = (ingredientId: string, qty: number): RecipeIngredient => ({
  ingredientId,
  qty,
  unit: "count",
  scalable: true,
});

const eggOnly = () => makeRecipe([grams("egg", 200)]);
const oilOnly = () => makeRecipe([grams("oil", 100)]);
const partialRecipe = () => makeRecipe([grams("paneer", 100), count("brinjal", 1)]);
const unresolvedOnly = () => makeRecipe([count("brinjal", 1)]);

// ── 1–4. New objects (engine-produced) ──────────────────────

describe("new nutrition objects", () => {
  it("displays a numeric value when the data is known", () => {
    const n = computeNutrition(eggOnly(), 2);
    expect(isNutrientAvailable(n.availability, "protein")).toBe(true);
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("13");
  });

  it("displays a genuine zero as 0", () => {
    const oil = findIngredient("oil");
    expect(oil?.nutritionPer100.protein).toBe(0); // fixture precondition
    const n = computeNutrition(oilOnly(), 2);
    expect(n.protein).toBe(0);
    expect(n.availability.protein).toBe("estimated");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("0");
  });

  it("keeps estimated values visible as numbers with estimate confidence", () => {
    const n = computeNutrition(eggOnly(), 2);
    expect(n.availability.protein).toBe("estimated");
    expect(n.confidence).toBe("calculated");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe(String(n.protein));
  });

  it("renders unavailable values as an em dash", () => {
    const n = computeNutrition(unresolvedOnly(), 2);
    expect(n.availability.protein).toBe("unavailable");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("—");
  });
});

// ── 5–10. Legacy objects through the normalization boundary ─

describe("legacy normalization", () => {
  it("preserves a positive legacy value as an estimate", () => {
    const n = normalizeNutrition(
      { calories: 500, protein: 20, carbs: 40, fat: 15 },
      { origin: "declared" },
    );
    expect(n.availability.protein).toBe("estimated");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("20");
    expect(n.confidence).toBe("estimated");
  });

  it("preserves a legacy zero when evidence says it is genuine", () => {
    const n = normalizeNutrition({ protein: 0 }, { origin: "history", genuineZero: ["protein"] });
    expect(n.availability.protein).toBe("estimated");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("0");
  });

  it("marks a coercing fallback zero unavailable", () => {
    // Exactly what the persistence mappers produce: Number(row.x ?? 0).
    const fallback: unknown = undefined;
    const n = normalizeNutrition(
      { protein: Number(fallback ?? 0), calories: Number(fallback ?? 0) },
      { origin: "history" },
    );
    expect(n.availability.protein).toBe("unavailable");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("—");
    expect(nutrientForRanking(n, "protein")).toBe(0);
  });

  it("marks an ambiguous zero unavailable", () => {
    const n = normalizeNutrition({ protein: 0 }, { origin: "unknown" });
    expect(n.availability.protein).toBe("unavailable");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("—");
  });

  it("marks a missing field unavailable and omits fibre", () => {
    const n = normalizeNutrition({ calories: 500 }, { origin: "declared" });
    expect(n.availability.protein).toBe("unavailable");
    expect(n.availability.fiber).toBe("unavailable");
    expect("fiber" in n).toBe(false);
    expect(formatNutrient(n.calories, n.availability.calories)).toBe("500");
  });

  it("normalizes an object with no metadata safely", () => {
    const n = normalizeNutrition({});
    expect(n.availability).toEqual({
      calories: "unavailable",
      protein: "unavailable",
      carbs: "unavailable",
      fat: "unavailable",
      fiber: "unavailable",
    });
    expect(formatNutrient(n.calories, n.availability.calories)).toBe("—");
    expect(formatNutrient(n.protein, n.availability.protein)).toBe("—");
    expect("fiber" in n).toBe(false);
  });

  it("leaves explicit availability untouched (idempotent boundary)", () => {
    const engine = computeNutrition(eggOnly(), 2);
    const normalized = normalizeNutrition(engine, { origin: "history" });
    expect(normalized.availability).toEqual(engine.availability);
    expect(normalized.protein).toBe(engine.protein);
    expect(normalized.confidence).toBe(engine.confidence);
  });

  it("never infers availability from the number alone", () => {
    expect(isNutrientAvailable(undefined, "protein")).toBe(false);
    expect(formatNutrient(20, undefined)).toBe("—");
    expect(nutrientForRanking({ calories: 500, protein: 20, carbs: 0, fat: 0 }, "protein")).toBe(0);
  });
});

// ── 11–14. Recipes / servings / completion ──────────────────

describe("recipe-level availability", () => {
  it("handles each nutrient independently in a partially available recipe", () => {
    const n = computeNutrition(partialRecipe(), 2);
    expect(n.complete).toBe(false);
    expect(n.availability.protein).toBe("estimated");
    expect(n.protein).toBeGreaterThan(0);
    expect(formatNutrient(n.protein, n.availability.protein)).toBe(String(n.protein));
  });

  it("presents no false zero for an entirely unavailable recipe", () => {
    const n = computeNutrition(unresolvedOnly(), 2);
    expect(Object.values(n.availability)).toEqual([
      "unavailable",
      "unavailable",
      "unavailable",
      "unavailable",
      "unavailable",
    ]);
    expect(formatNutrient(n.calories, n.availability.calories)).toBe("—");
    expect(formatNutrient(n.fat, n.availability.fat)).toBe("—");
  });

  it("preserves availability at every serving count", () => {
    const one = computeNutritionBreakdown(eggOnly(), 1);
    const four = computeNutritionBreakdown(eggOnly(), 4);
    expect(one.perServing.availability).toEqual(four.perServing.availability);
    expect(one.total.availability).toEqual(four.total.availability);
    expect(one.perServing.availability.fiber).toBe("unavailable");
    expect(four.perServing.availability.fiber).toBe("unavailable");
  });

  it("preserves availability through cooking completion", () => {
    const resolved = computeNutritionBreakdown(eggOnly(), 2);
    const cooked = computeCookedMealTotals(eggOnly(), 2);
    expect(cooked.proteinG).toBe(resolved.total.protein);

    const missing = computeNutrition(unresolvedOnly(), 2);
    const missingCooked = computeCookedMealTotals(unresolvedOnly(), 2);
    expect(formatNutrient(missingCooked.proteinG, missing.availability.protein)).toBe("—");
  });
});

// ── 15. Historical meals ───────────────────────────────────

describe("historical meals", () => {
  it("never presents a history row as verified", () => {
    const row = normalizeNutrition({ protein: 20, calories: 500 }, { origin: "history" });
    expect(row.confidence).toBe("estimated");
    expect(Object.values(row.availability)).not.toContain("known");
    expect(formatNutrient(row.protein, row.availability.protein)).toBe("20");
  });

  it("treats an unidentifiable historical zero as unavailable", () => {
    const row = normalizeNutrition({ protein: 0, calories: 0 }, { origin: "history" });
    expect(row.availability.protein).toBe("unavailable");
    expect(formatNutrient(row.protein, row.availability.protein)).toBe("—");
  });
});

// ── 16–19. Downstream consumers ────────────────────────────

describe("downstream consumers", () => {
  it("awards no match credit for unavailable protein", () => {
    const unavailable = computeNutrition(unresolvedOnly(), 2);
    expect(proteinScoreContribution(unavailable)).toBe(0);
    expect(proteinFacade(unavailable)).toEqual({
      protein: 0,
      proteinAvailability: "unavailable",
    });

    const positive = computeNutrition(eggOnly(), 2);
    expect(proteinScoreContribution(positive)).toBeCloseTo((13 / 50) * 8, 5);
    expect(proteinFacade(positive).proteinAvailability).toBe("estimated");
  });

  it("awards no search credit for unavailable protein", () => {
    const unavailable = computeNutrition(unresolvedOnly(), 2);
    expect(proteinSearchCredit(unavailable)).toBe(0);
    expect(proteinSearchCredit(normalizeNutrition({ protein: 20 }, { origin: "declared" }))).toBe(8);
    expect(proteinSearchCredit(normalizeNutrition({ protein: 10 }, { origin: "declared" }))).toBe(0);
  });

  it("gives unavailable protein no taxonomy-sort advantage", () => {
    const unavailable = proteinForSort(unresolvedOnly());
    const known = proteinForSort(eggOnly());
    expect(unavailable).toBe(0);
    expect(known).toBe(13);
    const ordered = [unresolvedOnly(), eggOnly()].sort((a, b) => proteinForSort(b) - proteinForSort(a));
    expect(ordered[0]!.ingredients[0]!.ingredientId).toBe("egg");
  });

  it("makes no misleading protein claim in notification facts", () => {
    const facts = recipeFactsFor(unresolvedOnly());
    expect(facts.proteinPerServing).toBe(0);
    // The protein opportunity threshold cannot be met by a fallback value.
    expect(facts.proteinPerServing).toBeLessThan(PROTEIN_MIN_G);
  });
});
