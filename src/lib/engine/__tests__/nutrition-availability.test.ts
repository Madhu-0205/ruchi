// ─────────────────────────────────────────────────────────────
// Phase 1B.5 — nutrition availability
// ─────────────────────────────────────────────────────────────
// These tests exist to prove one thing end to end: an unavailable nutrient is
// never a zero. They cover the data layer (engine + trace), the presentation
// helpers (which every screen uses), and the downstream ranking policy.

import { describe, expect, it } from "vitest";
import { findIngredient } from "@/lib/data/ingredients";
import {
  computeCookedMealTotals,
  computeNutrition,
  computeNutritionBreakdown,
  formatNutrient,
  isNutrientAvailable,
  normalizeNutrition,
  nutrientForRanking,
  resolveRecipeLines,
} from "@/lib/engine/nutrition";
import {
  traceRecipeNutrition,
  type CompositionDataset,
} from "@/lib/food/nutrition-integration";
import {
  getNutrient,
  type NutrientId,
  type NutritionRecord,
  type NutritionSource,
} from "@/lib/food/nutrition-types";
import type { Nutrition, Recipe, RecipeIngredient } from "@/lib/types";

// ── Fixtures ────────────────────────────────────────────────

function makeRecipe(ingredients: RecipeIngredient[], servings = 2): Recipe {
  return {
    id: "phase-1b5-fixture",
    name: "Phase 1B.5 fixture",
    description: "availability fixture",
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

/** Egg + spinach: every line resolves, and spinach carries a fibre datum. */
const completeRecipe = () => makeRecipe([grams("egg", 100), grams("spinach", 100)]);
/** Egg only: everything resolves but the catalog has no fibre for egg. */
const eggOnly = () => makeRecipe([grams("egg", 200)]);
/** Egg resolves; paneer is counted without a piece weight, so it stays unresolved. */
const partialRecipe = () =>
  makeRecipe([grams("egg", 100), count("paneer", 1)]);
/** Nothing resolves: paneer has no piece mass. */
const unresolvedOnly = () => makeRecipe([count("paneer", 1)]);

const FIXTURE_SOURCE: NutritionSource = { id: "fixture-source", name: "Phase 1B.5 fixture source" };

function record(
  nutrientId: NutrientId,
  value: number,
  overrides: Partial<NutritionRecord> = {},
): NutritionRecord {
  const definition = getNutrient(nutrientId);
  if (!definition) throw new Error(`unknown nutrient ${nutrientId}`);
  return {
    foodId: "egg",
    nutrientId,
    amount: { status: "estimated", value },
    unit: definition.unit,
    basis: { kind: "per_100_g" },
    preparation: "raw",
    sourceId: FIXTURE_SOURCE.id,
    verification: "unreviewed",
    version: "nutrition-v2",
    ...overrides,
  };
}

function dataset(records: NutritionRecord[]): CompositionDataset {
  return { versionIds: ["nutrition-v2"], records, sources: [FIXTURE_SOURCE] };
}

const nutrient = (trace: ReturnType<typeof traceRecipeNutrition>, id: NutrientId) =>
  trace.nutrients.find((n) => n.nutrientId === id)!;

// ── 1. Fully known nutrition ────────────────────────────────

describe("fully known nutrition", () => {
  it("marks every nutrient estimated (never 'known' without verified records)", () => {
    const n = computeNutrition(completeRecipe(), 2);
    expect(n.complete).toBe(true);
    expect(n.availability).toEqual({
      calories: "estimated",
      protein: "estimated",
      carbs: "estimated",
      fat: "estimated",
      fiber: "estimated",
    });
    // Catalog data is estimate-grade; nothing here may claim verified.
    expect(Object.values(n.availability!)).not.toContain("known");
  });

  it("keeps real numbers when everything resolves", () => {
    const n = computeNutrition(completeRecipe(), 2);
    expect(n.protein).toBeGreaterThan(0);
    expect(n.calories).toBeGreaterThan(0);
    expect(typeof n.fiber).toBe("number");
    expect(formatNutrient(n.fiber, n.availability?.fiber)).not.toBe("—");
  });
});

// ── 2. Partially known nutrition ────────────────────────────

describe("partially known nutrition", () => {
  it("keeps the known part and flags the unresolved line", () => {
    const n = computeNutrition(partialRecipe(), 2);
    expect(n.complete).toBe(false);
    expect(n.unresolved).toContain("paneer");
    // The resolvable line still counts: availability is not all-or-nothing.
    expect(isNutrientAvailable(n.availability, "protein")).toBe(true);
    expect(n.availability?.protein).toBe("estimated");
    expect(n.protein).toBeGreaterThan(0);
  });

  it("never hides a valid nutrient because another line is unresolved", () => {
    const n = computeNutrition(partialRecipe(), 2);
    expect(formatNutrient(n.protein, n.availability?.protein)).toBe(String(n.protein));
    expect(formatNutrient(n.calories, n.availability?.calories)).toBe(String(n.calories));
  });
});

// ── 3. Entirely unavailable nutrition ───────────────────────

describe("entirely unavailable nutrition", () => {
  it("marks every nutrient unavailable instead of presenting zeros as data", () => {
    const n = computeNutrition(unresolvedOnly(), 2);
    expect(n.complete).toBe(false);
    expect(n.unresolved).toEqual(["paneer"]);
    expect(n.availability).toEqual({
      calories: "unavailable",
      protein: "unavailable",
      carbs: "unavailable",
      fat: "unavailable",
      fiber: "unavailable",
    });
    // The numeric fields exist for backwards compatibility, but every
    // presentation path is forced to `—` by the availability state.
    expect(formatNutrient(n.calories, n.availability?.calories)).toBe("—");
    expect(formatNutrient(n.protein, n.availability?.protein)).toBe("—");
    expect(nutrientForRanking(n, "protein")).toBe(0);
  });

  it("omits fibre entirely rather than emitting 0", () => {
    const n = computeNutrition(unresolvedOnly(), 2);
    expect("fiber" in n).toBe(false);
    expect(n.fiber).toBeUndefined();
  });
});

// ── 4. Genuine zero values ──────────────────────────────────

describe("genuine zero values", () => {
  it("renders a real catalog zero as 0, not as unknown", () => {
    const oil = findIngredient("oil");
    expect(oil).toBeDefined();
    if (!oil) return;
    // Precondition: the catalog really reports zero protein for oil.
    expect(oil.nutritionPer100.protein).toBe(0);

    const n = computeNutrition(makeRecipe([grams("oil", 100)]), 2);
    expect(n.protein).toBe(0);
    expect(n.availability?.protein).toBe("estimated");
    expect(formatNutrient(n.protein, n.availability?.protein)).toBe("0");
    expect(nutrientForRanking(n, "protein")).toBe(0);
  });

  it("keeps genuine zero and unavailable distinguishable in the same result", () => {
    // Oil: protein known-zero, fibre missing.
    const n = computeNutrition(makeRecipe([grams("oil", 100)]), 2);
    expect(formatNutrient(n.protein, n.availability?.protein)).toBe("0");
    expect(formatNutrient(n.fiber, n.availability?.fiber)).toBe("—");
    expect("fiber" in n).toBe(false);
  });
});

// ── 5. Estimated values ─────────────────────────────────────

describe("estimated values", () => {
  it("labels catalog-derived numbers estimated and keeps them readable", () => {
    const n = computeNutrition(eggOnly(), 2);
    expect(n.availability?.protein).toBe("estimated");
    expect(formatNutrient(n.protein, n.availability?.protein)).toBe(String(n.protein));
    expect(n.confidence).toBe("calculated");
  });
});

// ── 6. Mixed confidence across nutrients ────────────────────

describe("mixed confidence across nutrients", () => {
  it("upgrades a nutrient to 'known' only when a verified record backs it", () => {
    const trace = traceRecipeNutrition(
      eggOnly(),
      2,
      {
        dataset: dataset([
          record("energy", 155, {
            amount: { status: "verified", value: 155 },
            verification: "reviewed",
          }),
          record("protein", 13),
        ]),
      },
    );

    expect(nutrient(trace, "energy").availability).toBe("known");
    expect(nutrient(trace, "protein").availability).toBe("estimated");
    expect(nutrient(trace, "fiber").availability).toBe("unavailable");

    // Engine numbers still authoritative and unchanged.
    expect(trace.perServing.calories).toBe(155);
    expect(trace.perServing.protein).toBe(13);
    expect(trace.perServing.availability?.calories).toBe("estimated");
  });

  it("reports unavailable for every nutrient when no record exists", () => {
    const trace = traceRecipeNutrition(eggOnly(), 2, { dataset: dataset([]) });
    for (const n of trace.nutrients) {
      expect(n.availability, n.nutrientId).toBe("unavailable");
      expect(n.derivedPerServing, n.nutrientId).toBeNull();
    }
    // The engine value is untouched and never attributed to a source.
    expect(trace.perServing.protein).toBe(13);
  });
});

// ── 7. Missing fibre ────────────────────────────────────────

describe("missing fibre", () => {
  it("does not fold an absent fibre datum into numeric zero", () => {
    const n = computeNutrition(eggOnly(), 2);
    expect("fiber" in n).toBe(false);
    expect(n.availability?.fiber).toBe("unavailable");
    expect(formatNutrient(n.fiber, n.availability?.fiber)).toBe("—");
    // Other nutrients are unaffected by fibre's absence.
    expect(n.availability?.protein).toBe("estimated");
    expect(n.protein).toBe(13);
  });

  it("still reports fibre when a line does carry it", () => {
    const n = computeNutrition(completeRecipe(), 2);
    expect(typeof n.fiber).toBe("number");
    expect(n.availability?.fiber).toBe("estimated");
  });
});

// ── 8. Unresolved recipe ingredients ────────────────────────

describe("unresolved recipe ingredients", () => {
  it("reports grams as null and never substitutes a weight", () => {
    const lines = resolveRecipeLines(partialRecipe(), 2);
    const paneer = lines.find((l) => l.effectiveIngredientId === "paneer")!;
    expect(paneer.grams).toBeNull();
    expect(paneer.reason).toBeTruthy();
    const egg = lines.find((l) => l.effectiveIngredientId === "egg")!;
    expect(egg.grams).toBe(100);
  });

  it("excludes unresolved lines from totals and lists them", () => {
    const breakdown = computeNutritionBreakdown(partialRecipe(), 2);
    expect(breakdown.unresolved).toEqual(["paneer"]);
    expect(breakdown.perServing.availability?.protein).toBe("estimated");
    expect(breakdown.complete).toBe(false);
  });
});

// ── 9. Serving scaling ──────────────────────────────────────

describe("serving scaling", () => {
  it("keeps availability stable and scales totals with servings", () => {
    const one = computeNutritionBreakdown(completeRecipe(), 1);
    const four = computeNutritionBreakdown(completeRecipe(), 4);

    expect(one.perServing.availability).toEqual(four.perServing.availability);
    expect(four.total.protein).toBeGreaterThan(one.total.protein);
    expect(Math.abs(four.perServing.protein - one.perServing.protein)).toBeLessThanOrEqual(2);
    expect(one.perServing.availability?.fiber).toBe("estimated");
    expect(four.perServing.availability?.fiber).toBe("estimated");
  });

  it("keeps an unavailable fibre unavailable at every serving count", () => {
    for (const servings of [1, 2, 4]) {
      const n = computeNutrition(eggOnly(), servings);
      expect(n.availability?.fiber, `servings ${servings}`).toBe("unavailable");
      expect("fiber" in n, `servings ${servings}`).toBe(false);
    }
  });
});

// ── 10. Cooking completion ──────────────────────────────────

describe("cooking completion", () => {
  it("uses the same totals the nutrition band shows", () => {
    const breakdown = computeNutritionBreakdown(completeRecipe(), 2);
    const cooked = computeCookedMealTotals(completeRecipe(), 2);
    expect(cooked.calories).toBe(breakdown.total.calories);
    expect(cooked.proteinG).toBe(breakdown.total.protein);
    expect(cooked.servings).toBe(2);
  });

  it("never claims a measured value when the recipe could not be resolved", () => {
    const cooked = computeCookedMealTotals(unresolvedOnly(), 2);
    const n = computeNutrition(unresolvedOnly(), 2);
    // History stores plain numbers (persisted contract), so the 0 it records
    // is only safe because availability marks it unavailable — never data.
    expect(cooked.proteinG).toBe(0);
    expect(n.availability?.protein).toBe("unavailable");
    expect(formatNutrient(cooked.proteinG, n.availability?.protein)).toBe("—");
  });
});

// ── 11. Downstream consumers ────────────────────────────────

describe("downstream consumers", () => {
  it("treats unavailable as 'no value' for ranking, never as a real zero", () => {
    const unavailable = computeNutrition(unresolvedOnly(), 2);
    const genuineZero = computeNutrition(makeRecipe([grams("oil", 100)]), 2);
    const known = computeNutrition(eggOnly(), 2);

    expect(isNutrientAvailable(unavailable.availability, "protein")).toBe(false);
    expect(nutrientForRanking(unavailable, "protein")).toBe(0);
    // Both produce 0 for scoring, but only the genuine zero is real data —
    // the boolean is what callers must branch on before displaying anything.
    expect(nutrientForRanking(genuineZero, "protein")).toBe(0);
    expect(isNutrientAvailable(genuineZero.availability, "protein")).toBe(true);
    expect(nutrientForRanking(known, "protein")).toBe(13);
  });

  it("formats each state distinctly", () => {
    expect(formatNutrient(0, "unavailable")).toBe("—");
    expect(formatNutrient(0, "estimated")).toBe("0");
    expect(formatNutrient(0, "known")).toBe("0");
    expect(formatNutrient(13, "estimated")).toBe("13");
    expect(formatNutrient(undefined, "estimated")).toBe("—");
    expect(formatNutrient(undefined, undefined)).toBe("—");
  });

  it("never treats missing availability as available (legacy boundary)", () => {
    const legacy: Nutrition = { calories: 500, protein: 20, carbs: 40, fat: 15 };
    // No metadata: nothing may be read as a value.
    expect(isNutrientAvailable(legacy.availability, "protein")).toBe(false);
    expect(nutrientForRanking(legacy, "protein")).toBe(0);
    expect(formatNutrient(legacy.protein, legacy.availability?.protein)).toBe("—");

    // Explicit normalisation restores the numbers as estimates.
    const normalized = normalizeNutrition(legacy, { origin: "declared" });
    expect(normalized.availability.protein).toBe("estimated");
    expect(formatNutrient(normalized.protein, normalized.availability.protein)).toBe("20");
  });
});
