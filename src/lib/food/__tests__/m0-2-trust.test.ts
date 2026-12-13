// ─────────────────────────────────────────────────────────────
// RUCHI — M0.2 trust remediation tests
// ─────────────────────────────────────────────────────────────
// One file per finding, exercising the real call paths rather than helpers in
// isolation:
//   F-01  missing allergy marker fails closed, confirmed users unaffected
//   F-02  featured hero qualifies partial nutrition and partial cost
//   F-03  no saving claim from an incomplete cost
//   F-05  partial-data copy names the actual missing input
//   F-06  a persisted total carries its completeness
//
// Synthetic recipes are built by overriding one recipe's ingredient lines, so
// each assertion is about the code path, not about today's catalog evidence.

import { describe, expect, it, vi } from "vitest";

// zustand's persist middleware touches localStorage as soon as the store
// module is evaluated; Node has no Storage. In-memory only.
vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

import { RECIPES } from "@/lib/data/recipes";
import { discoverCategories } from "@/lib/data/taxonomy";
import { searchRecipes } from "@/lib/engine/search";
import {
  computeCostBreakdown,
  computeNutritionBreakdown,
} from "@/lib/engine/nutrition";
import { allergyPreferenceState } from "@/lib/food/allergens";
import {
  featuredEstimateNote,
  featuredMealClaims,
  partialEstimateNotice,
  recipePartialEvidence,
} from "@/lib/food/partial-data";
import {
  browseCatalog,
  dietAllows,
  evaluateCooking,
  evaluateRecipe,
  filterForUser,
} from "@/lib/food/recommendation-policy";
import { defensibleSavings } from "@/lib/personality";
import { weeklyProgress, useRuchi } from "@/lib/store";
import { normalizeSnapshot } from "@/lib/store/persistence/envelope";
import type {
  AllergyPreferenceStatus,
  MealHistoryEntry,
  Recipe,
  RecipeIngredient,
  UserPreferences,
} from "@/lib/types";

const BASE = RECIPES[0]!;

/** A recipe whose only difference is its ingredient lines. */
function withLines(lines: RecipeIngredient[]): Recipe {
  return { ...BASE, ingredients: lines };
}

const line = (
  ingredientId: string,
  unit: RecipeIngredient["unit"],
  qty = 1,
): RecipeIngredient => ({ ingredientId, qty, unit, scalable: true });

/** Every ingredient resolves to grams and has a price. */
const COMPLETE = withLines([line("rice", "g", 100)]);
/**
 * One measurable line plus one volume line with no sourced density, so the
 * totals are partial while a real protein/cost figure still exists.
 */
const PARTIAL = withLines([line("rice", "g", 100), line("oil", "tsp", 1)]);
/** Countable food with no clove mass on record. */
const PIECE_GAP = withLines([line("onion", "clove", 1)]);
/** Catalogued food that carries no nutrition composition (dosakaya). */
const COMPOSITION_GAP = withLines([line("dosakaya", "g", 100)]);
/** An id that is not in the catalog at all. */
const UNKNOWN = withLines([line("mystery-powder", "g", 100)]);

const prefs = (
  allergies: string[],
  allergyStatus: AllergyPreferenceStatus = "needs_review",
  diet: UserPreferences["diet"] = "eggetarian",
): UserPreferences => ({
  diet,
  allergies,
  allergyStatus,
  fitnessGoal: "none",
  skill: "beginner",
  defaultServings: 1,
  budget: 100,
  cuisines: ["Indian"],
  equipment: ["stove", "pan", "pot"],
});

// ── F-01 ────────────────────────────────────────────────────

describe("F-01: a missing allergy marker never becomes confirmed", () => {
  it("the primitive itself fails closed", () => {
    expect(allergyPreferenceState({ allergies: [] })).toBe("needs_review");
    expect(allergyPreferenceState({ allergies: ["milk"] })).toBe("needs_review");
    expect(allergyPreferenceState({ allergies: [], allergyStatus: null })).toBe("needs_review");
  });

  it("every policy entry point refuses a marker-less preference set", () => {
    const trustNothing = { diet: "eggetarian" as const, allergies: [] as string[] };
    expect(evaluateRecipe(BASE, trustNothing).allowed).toBe(false);
    expect(evaluateRecipe(BASE, trustNothing).kind).toBe("preferences_review_required");
    expect(evaluateCooking(BASE, trustNothing).allowed).toBe(false);
    expect(filterForUser(RECIPES, trustNothing).allowed).toEqual([]);
    expect(searchRecipes("", trustNothing)).toEqual([]);
    expect(discoverCategories(trustNothing)).toEqual([]);
  });

  it("keeps confirmed users working exactly as before", () => {
    const none = prefs([], "confirmed_none");
    expect(evaluateRecipe(BASE, none).kind).not.toBe("preferences_review_required");
    expect(filterForUser(RECIPES, none).allowed.length).toBeGreaterThan(0);

    const milkFree = prefs(["milk"], "confirmed_selection");
    const paneer = RECIPES.find((r) => r.ingredients.some((i) => i.ingredientId === "paneer"))!;
    expect(evaluateRecipe(paneer, milkFree).allowed).toBe(false);
    expect(evaluateRecipe(paneer, milkFree).kind).toBe("allergen");
    expect(evaluateRecipe(paneer, none).allowed).toBe(true);
  });

  it("keeps unknown identifiers fail-closed", () => {
    expect(allergyPreferenceState({ allergies: ["dairy"] })).toBe("unrecognized");
    expect(evaluateCooking(BASE, prefs(["dairy"])).allowed).toBe(false);
    expect(browseCatalog(RECIPES, prefs(["dairy"]))).toEqual([]);
  });

  it("still allows general browsing, diet-filtered, while review is pending", () => {
    const pending = prefs([]);
    const browsed = browseCatalog(RECIPES, pending);
    expect(browsed.length).toBeGreaterThan(0);
    expect(browsed.every((r) => dietAllows(r, pending.diet))).toBe(true);
  });

  it("still blocks cooking while review is pending", () => {
    const decision = evaluateCooking(BASE, prefs([]));
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/cooking stays blocked/i);
  });
});

// ── F-02 ────────────────────────────────────────────────────

describe("F-02: the featured hero qualifies its numbers", () => {
  it("keeps the clean presentation when both figures are complete", () => {
    const claims = featuredMealClaims(COMPLETE, 1);
    expect(claims.nutritionComplete).toBe(true);
    expect(claims.costComplete).toBe(true);
    expect(claims.proteinLabel).toBe(`${claims.protein}g protein`);
    expect(claims.costLabel).toBe(`~₹${claims.costPerServing}`);
    expect(claims.note).toBeNull();
  });

  it("marks partial nutrition and partial cost together", () => {
    const claims = featuredMealClaims(PARTIAL, 1);
    expect(claims.nutritionComplete).toBe(false);
    expect(claims.costComplete).toBe(false);
    expect(claims.proteinLabel.startsWith("~")).toBe(true);
    expect(claims.costLabel.startsWith("from ₹")).toBe(true);
    expect(claims.note).toMatch(/nutrition and cost/i);
    expect(claims.note).toMatch(/partial/i);
  });

  it("states each limitation on its own", () => {
    expect(featuredEstimateNote(true, true)).toBeNull();
    expect(featuredEstimateNote(false, true)).toMatch(/nutrition leaves out/i);
    expect(featuredEstimateNote(true, false)).toMatch(/cost leaves out/i);
  });

  it("never renders an unavailable nutrient as zero", () => {
    const claims = featuredMealClaims(UNKNOWN, 1);
    expect(claims.proteinAvailable).toBe(false);
    expect(claims.proteinLabel).toBe("— protein");
    expect(claims.proteinLabel).not.toContain("0g");
  });

  it("agrees with the real catalog: the normal case is partial", () => {
    const partialCount = RECIPES.filter(
      (r) => !computeNutritionBreakdown(r, 1).complete,
    ).length;
    expect(partialCount).toBeGreaterThan(0);
    const sample = RECIPES.find((r) => !computeNutritionBreakdown(r, 1).complete)!;
    expect(featuredMealClaims(sample, 1).note).not.toBeNull();
  });
});

// ── F-03 ────────────────────────────────────────────────────

describe("F-03: no saving claim from an incomplete cost", () => {
  it("shows the saving when the cost covers every ingredient", () => {
    expect(computeCostBreakdown(COMPLETE, 1).complete).toBe(true);
    expect(defensibleSavings(26, 140, true)).toBe(114);
  });

  it("claims nothing when the cost is partial", () => {
    const cost = computeCostBreakdown(PARTIAL, 1);
    expect(cost.complete).toBe(false);
    expect(defensibleSavings(cost.total, 140, cost.complete)).toBeNull();
  });

  it("claims nothing with no delivery comparison", () => {
    expect(defensibleSavings(26, 0, true)).toBeNull();
  });

  it("treats an unresolved ingredient as unpriced, never free", () => {
    const full = computeCostBreakdown(COMPLETE, 1);
    const gapped = computeCostBreakdown(PARTIAL, 1);
    expect(gapped.unresolved).toContain("oil");
    expect(gapped.complete).toBe(false);
    expect(defensibleSavings(gapped.total, 140, gapped.complete)).toBeNull();
    // The measurable part is still reported, so the UI can say "at least ₹X".
    expect(gapped.total).toBe(full.total);
  });
});

// ── F-05 ────────────────────────────────────────────────────

describe("F-05: partial-data copy names the real missing input", () => {
  it("names a missing density, not a piece weight", () => {
    const summary = recipePartialEvidence(PARTIAL, 1);
    expect(summary?.kinds).toEqual(["density"]);
    const notice = partialEstimateNotice(summary)!;
    expect(notice).toMatch(/no density on record/i);
    expect(notice).not.toMatch(/piece weight/i);
  });

  it("names a missing piece mass for a countable food", () => {
    const summary = recipePartialEvidence(PIECE_GAP, 1);
    expect(summary?.kinds).toEqual(["piece_mass"]);
    expect(partialEstimateNotice(summary)).toMatch(/no piece weight on record/i);
  });

  it("names missing composition data", () => {
    const summary = recipePartialEvidence(COMPOSITION_GAP, 1);
    expect(summary?.kinds).toEqual(["composition"]);
    expect(partialEstimateNotice(summary)).toMatch(/no nutrition composition/i);
  });

  it("names an uncatalogued ingredient", () => {
    const summary = recipePartialEvidence(UNKNOWN, 1);
    expect(summary?.kinds).toEqual(["unknown_ingredient"]);
    expect(partialEstimateNotice(summary)).toMatch(/not in the ingredient catalog/i);
  });

  it("returns nothing for a complete recipe", () => {
    expect(recipePartialEvidence(COMPLETE, 1)).toBeNull();
    expect(partialEstimateNotice(null)).toBeNull();
  });
});

// ── F-06 ────────────────────────────────────────────────────

describe("F-06: a persisted total carries its completeness", () => {
  const historyRow = (over: Partial<MealHistoryEntry> = {}): MealHistoryEntry => ({
    id: "h1",
    recipeId: "egg-rice",
    recipeName: "Egg rice",
    cookedAt: Date.now(),
    servings: 1,
    proteinG: 12,
    calories: 300,
    cost: 50,
    deliveryCompareCost: 120,
    ...over,
  });

  it("keeps the markers through persistence hydration", () => {
    const { snapshot } = normalizeSnapshot(
      {
        history: [
          historyRow({ id: "a", nutritionComplete: true, costComplete: true }),
          historyRow({ id: "b", nutritionComplete: false, costComplete: false }),
        ],
      },
      Date.now(),
    );
    expect(snapshot.history[0]?.nutritionComplete).toBe(true);
    expect(snapshot.history[0]?.costComplete).toBe(true);
    expect(snapshot.history[1]?.nutritionComplete).toBe(false);
    expect(snapshot.history[1]?.costComplete).toBe(false);
  });

  it("leaves a historical row's completeness unknown rather than inventing one", () => {
    const { snapshot } = normalizeSnapshot({ history: [historyRow({ id: "old" })] }, Date.now());
    const row = snapshot.history[0]!;
    expect(row).not.toHaveProperty("nutritionComplete");
    expect(row).not.toHaveProperty("costComplete");
    // Still readable: the meal is counted, only the money claim is withheld.
    expect(row.proteinG).toBe(12);
    const week = weeklyProgress({ history: snapshot.history });
    expect(week.meals).toBe(1);
    expect(week.saved).toBe(0);
  });

  it("persists a partial cook as partial", () => {
    useRuchi.setState({ history: [] });
    useRuchi.getState().logCookedMeal({
      recipeId: "oil-tadka-test",
      recipeName: "Oil tadka test",
      servings: 1,
      proteinG: 3,
      calories: 120,
      cost: 12,
      deliveryCompareCost: 140,
      nutritionComplete: false,
      costComplete: false,
    });
    const logged = useRuchi.getState().history[0]!;
    expect(logged.costComplete).toBe(false);
    expect(logged.nutritionComplete).toBe(false);
  });

  it("counts a complete cook's saving and ignores a partial one", () => {
    const week = weeklyProgress({
      history: [
        historyRow({ id: "complete", costComplete: true, nutritionComplete: true }),
        historyRow({ id: "partial", recipeId: "dal-rice", cost: 20, costComplete: false }),
      ],
    });
    expect(week.meals).toBe(2);
    expect(week.saved).toBe(70); // 120 − 50, from the complete row only
  });
});
