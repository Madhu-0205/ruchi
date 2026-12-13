import { describe, expect, it } from "vitest";
import { INGREDIENTS } from "@/lib/data/ingredients";
import { getRecipe } from "@/lib/data/recipes";
import { computeNutrition, computeNutritionBreakdown } from "@/lib/engine/nutrition";
import type { Recipe, RecipeIngredient } from "@/lib/types";
import {
  LEGACY_NUTRITION_VERSION,
  legacyCompositionDataset,
  traceConfidence,
  traceRecipeNutrition,
  type CompositionDataset,
} from "@/lib/food/nutrition-integration";
import { getNutrient, type NutrientId, type NutritionRecord, type NutritionSource } from "@/lib/food/nutrition-types";

// ── Fixtures ────────────────────────────────────────────────
// Composition values are fixture evidence. Engine expectations are
// hand-computed from the catalog values (egg: 155 kcal / 13 g protein per
// 100 g), never copied from the implementation.

const FIXTURE_SOURCE: NutritionSource = { id: "fixture-source", name: "Phase 1B.4 fixture source" };
const SECOND_SOURCE: NutritionSource = { id: "fixture-source-2", name: "Second fixture source" };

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

function dataset(records: NutritionRecord[], versionIds: string[] = ["nutrition-v2"]): CompositionDataset {
  return { versionIds, records, sources: [FIXTURE_SOURCE, SECOND_SOURCE] };
}

function makeRecipe(ingredients: RecipeIngredient[], servings = 2): Recipe {
  return {
    id: "fixture-recipe",
    name: "Fixture recipe",
    description: "integration fixture",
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

const eggRecipe = () => makeRecipe([{ ingredientId: "egg", qty: 200, unit: "g", scalable: true }]);
const fatOf = (trace: ReturnType<typeof traceRecipeNutrition>) =>
  trace.nutrients.find((n) => n.nutrientId === "fat")!;
const proteinOf = (trace: ReturnType<typeof traceRecipeNutrition>) =>
  trace.nutrients.find((n) => n.nutrientId === "protein")!;

// ── Engine parity ───────────────────────────────────────────
describe("engine integration — output preserved", () => {
  it("returns the engine's exact per-serving and total output", () => {
    const recipe = eggRecipe();
    const trace = traceRecipeNutrition(recipe, 2);
    const engine = computeNutritionBreakdown(recipe, 2);
    expect(trace.perServing).toEqual(engine.perServing);
    expect(trace.total).toEqual(engine.total);
    expect(trace.complete).toBe(engine.complete);
    expect(trace.unresolved).toEqual(engine.unresolved);
  });

  it("keeps a real recipe's calculated values unchanged", () => {
    const bhurji = getRecipe("paneer-egg-bhurji");
    if (!bhurji) throw new Error("paneer-egg-bhurji missing");
    const trace = traceRecipeNutrition(bhurji, 2);
    expect(trace.perServing).toEqual(computeNutrition(bhurji, 2));
    expect(trace.perServing.protein).toBeGreaterThan(30);
    expect(trace.perServing.protein).toBeLessThan(48);
  });

  it("does not mutate the recipe or the default dataset", () => {
    const recipe = eggRecipe();
    const before = JSON.stringify(recipe);
    const sizeBefore = legacyCompositionDataset().records.length;
    traceRecipeNutrition(recipe, 2);
    expect(JSON.stringify(recipe)).toBe(before);
    expect(legacyCompositionDataset().records.length).toBe(sizeBefore);
  });
});

// ── Traceability ────────────────────────────────────────────
describe("composition-to-calculation traceability", () => {
  it("traces each line to the records that back it", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2);
    expect(trace.lines).toHaveLength(1);
    expect(trace.lines[0]!).toMatchObject({
      effectiveIngredientId: "egg",
      grams: 200,
      provenance: "available",
    });
    expect(trace.lines[0]!.recordKeys).toContain(`${"protein"}@${LEGACY_NUTRITION_VERSION}`);
    expect(trace.lines[0]!.recordKeys).toContain("energy@nutrition-v1");
  });

  it("derives the same per-serving values the engine reports", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2);
    const protein = proteinOf(trace);
    expect(protein.calculatedPerServing).toBe(13);
    expect(protein.derivedPerServing).toBeCloseTo(13);
    expect(protein.matchesEngine).toBe(true);
  });

  it("traces manufactured servings through the same grams", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 4);
    expect(trace.lines[0]!.grams).toBe(400); // 200 g × 4/2
    expect(proteinOf(trace).calculatedPerServing).toBe(13); // per serving unchanged
    expect(proteinOf(trace).derivedPerServing).toBeCloseTo(13);
  });

  it("follows substitutions to the effective ingredient", () => {
    const recipe = makeRecipe([{ ingredientId: "paneer", qty: 100, unit: "g", scalable: true }]);
    const trace = traceRecipeNutrition(recipe, 2, { substitutions: { paneer: "tofu" } });
    expect(trace.lines[0]!.effectiveIngredientId).toBe("tofu");
    expect(trace.lines[0]!.recordKeys.some((k) => k.startsWith("protein@"))).toBe(true);
  });
});

// ── Provenance and confidence ───────────────────────────────
describe("provenance semantics", () => {
  it("labels legacy catalog data as estimated and never verified", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2);
    const protein = proteinOf(trace);
    expect(protein.status).toBe("estimated");
    expect(protein.sourceIds).toEqual(["ruchi-legacy-catalog"]);
    expect(protein.versionIds).toEqual([LEGACY_NUTRITION_VERSION]);
    expect(traceConfidence(trace)).toBe("estimated");
    expect(traceConfidence(trace)).not.toBe("verified");
  });

  it("reports verified only when every relevant record is reviewed and verified", () => {
    const verified = [
      record("energy", 155, { amount: { status: "verified", value: 155 }, verification: "reviewed" }),
      record("protein", 13, { amount: { status: "verified", value: 13 }, verification: "reviewed" }),
      record("carbohydrate", 1.1, { amount: { status: "verified", value: 1.1 }, verification: "reviewed" }),
      record("fat", 11, { amount: { status: "verified", value: 11 }, verification: "reviewed" }),
    ];
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset(verified) });
    const relevant = trace.nutrients.filter(
      (n) => (n.calculatedPerServing ?? 0) > 0 || n.derivedPerServing !== null,
    );
    expect(relevant.every((n) => n.status === "verified")).toBe(true);
    expect(traceConfidence(trace)).toBe("verified");
  });

  it("reports mixed when verified and estimated sources combine", () => {
    const records = [
      record("energy", 155, { amount: { status: "verified", value: 155 }, verification: "reviewed" }),
      record("protein", 13, { sourceId: SECOND_SOURCE.id }),
      record("carbohydrate", 1.1),
      record("fat", 11),
    ];
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset(records) });
    expect(trace.nutrients.find((n) => n.nutrientId === "energy")?.status).toBe("verified");
    expect(proteinOf(trace).status).toBe("estimated");
    expect(traceConfidence(trace)).toBe("mixed");
  });

  it("never upgrades an estimated record when a source is present", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset([record("protein", 13, { sourceId: SECOND_SOURCE.id, verification: "unreviewed" })]),
    });
    expect(proteinOf(trace).status).not.toBe("verified");
  });
});

// ── Missingness ─────────────────────────────────────────────
describe("missing and unknown values", () => {
  it("reports unavailable when a nutrient has no record and does not treat it as zero", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset([record("protein", 13)]) });
    const carbs = trace.nutrients.find((n) => n.nutrientId === "carbohydrate")!;
    expect(carbs.status).toBe("unavailable");
    expect(carbs.derivedPerServing).toBeNull();
    expect(carbs.calculatedPerServing).toBe(1); // engine value still shown, unchanged
    expect(carbs.matchesEngine).toBeNull();
    expect(trace.lines[0]!.provenance).toBe("partial");
  });

  it("keeps a true zero distinct from an unknown value", () => {
    const zero = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset([record("fat", 0)]) });
    expect(fatOf(zero).derivedPerServing).toBe(0);
    expect(fatOf(zero).status).toBe("estimated");
    expect(fatOf(zero).complete).toBe(true);

    const unknown = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset([{ ...record("fat", 0), amount: { status: "unknown", value: null } }]),
    });
    expect(fatOf(unknown).derivedPerServing).toBeNull();
    expect(fatOf(unknown).status).toBe("unavailable");
    expect(fatOf(unknown).reasons.some((r) => /unknown/i.test(r))).toBe(true);
  });

  it("treats not-applicable as no value, not as zero", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset([{ ...record("fat", 0), amount: { status: "not_applicable", value: null } }]),
    });
    expect(fatOf(trace).derivedPerServing).toBeNull();
    expect(fatOf(trace).status).toBe("unavailable");
  });

  it("reports unresolved recipe lines without inventing grams", () => {
    const recipe = makeRecipe([{ ingredientId: "paneer", qty: 1, unit: "count", scalable: true }]);
    const trace = traceRecipeNutrition(recipe, 2);
    expect(trace.lines[0]!.grams).toBeNull();
    expect(trace.lines[0]!.provenance).toBe("unavailable");
    expect(trace.unresolved).toContain("paneer");
    expect(trace.nutrients.every((n) => n.derivedPerServing === null)).toBe(true);
  });

  it("reports an unknown ingredient as unavailable", () => {
    const recipe = makeRecipe([{ ingredientId: "mystery-food", qty: 100, unit: "g", scalable: true }]);
    const trace = traceRecipeNutrition(recipe, 2);
    expect(trace.lines[0]!.provenance).toBe("unavailable");
    expect(trace.lines[0]!.reason).toMatch(/Unknown ingredient/);
    expect(trace.unresolved).toContain("mystery-food");
  });
});

// ── Basis handling ──────────────────────────────────────────
describe("measurement basis handling", () => {
  it("handles per-100 g records directly", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset([record("protein", 13)]) });
    expect(proteinOf(trace).derivedPerServing).toBeCloseTo(13);
  });

  it("handles per-serving records through their serving mass", () => {
    // 12 g protein per 50 g serving → 24 g per 100 g → 48 g total → 24 g/serving
    const trace = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset([record("protein", 12, { basis: { kind: "per_serving", servingGrams: 50 } })]),
    });
    expect(proteinOf(trace).derivedPerServing).toBeCloseTo(24);
    expect(proteinOf(trace).calculatedPerServing).toBe(13);
    expect(proteinOf(trace).matchesEngine).toBe(false);
  });

  it("refuses per-100 ml without a density", () => {
    const recipe = makeRecipe([{ ingredientId: "oil", qty: 100, unit: "g", scalable: true }]);
    const trace = traceRecipeNutrition(recipe, 2, {
      dataset: dataset([record("fat", 92, { foodId: "oil", basis: { kind: "per_100_ml" } })]),
    });
    expect(fatOf(trace).status).toBe("unavailable");
    expect(fatOf(trace).derivedPerServing).toBeNull();
    expect(fatOf(trace).reasons.some((r) => /density/i.test(r))).toBe(true);
  });

  it("handles per-100 ml with an explicit density", () => {
    const recipe = makeRecipe([{ ingredientId: "oil", qty: 100, unit: "g", scalable: true }]);
    const trace = traceRecipeNutrition(recipe, 2, {
      dataset: dataset([record("fat", 92, { foodId: "oil", basis: { kind: "per_100_ml" } })]),
      densityGramsPerMl: { oil: 0.92 },
    });
    // 92 per 100 ml ÷ 0.92 g/ml = 100 g per 100 g → 100 g total → 50 g/serving
    expect(fatOf(trace).derivedPerServing).toBeCloseTo(50);
    expect(fatOf(trace).matchesEngine).toBe(true);
  });
});

// ── Versions and sources ────────────────────────────────────
describe("dataset version propagation", () => {
  it("propagates every version used", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset(
        [record("protein", 13, { version: "nutrition-v2" }), record("fat", 11, { version: "nutrition-v3" })],
        ["nutrition-v2", "nutrition-v3"],
      ),
    });
    expect(trace.versionIds).toEqual(["nutrition-v2", "nutrition-v3"]);
    expect(fatOf(trace).versionIds).toEqual(["nutrition-v3"]);
  });

  it("prefers the dataset's earlier version deterministically", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset(
        [
          record("protein", 13, { version: "nutrition-v2" }),
          record("protein", 20, { version: "nutrition-v3" }),
        ],
        ["nutrition-v2", "nutrition-v3"],
      ),
    });
    expect(proteinOf(trace).versionIds).toEqual(["nutrition-v2"]);
    expect(proteinOf(trace).derivedPerServing).toBeCloseTo(13);
  });

  it("summarizes all sources used in a mixed-source calculation", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, {
      dataset: dataset([record("protein", 13, { sourceId: FIXTURE_SOURCE.id }), record("fat", 11, { sourceId: SECOND_SOURCE.id })]),
    });
    expect(trace.sourceIds).toEqual(["fixture-source", "fixture-source-2"]);
  });
});

// ── Safety ──────────────────────────────────────────────────
describe("invalid records and no fabrication", () => {
  it("does not trust invalid composition records", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset([record("protein", -5)]) });
    expect(trace.recordIssues.some((i) => i.includes("negative_value"))).toBe(true);
    expect(proteinOf(trace).status).toBe("unavailable");
    expect(proteinOf(trace).derivedPerServing).toBeNull();
  });

  it("never reports a derived value without a usable record", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset([]) });
    for (const nutrient of trace.nutrients) {
      expect(nutrient.derivedPerServing).toBeNull();
      expect(nutrient.status).toBe("unavailable");
    }
    expect(traceConfidence(trace)).toBe("unavailable");
  });

  it("does not fabricate a source or version when nothing is traceable", () => {
    const trace = traceRecipeNutrition(eggRecipe(), 2, { dataset: dataset([]) });
    expect(trace.sourceIds).toEqual([]);
    expect(trace.versionIds).toEqual([]);
  });
});

// ── Optional handling ──────────────────────────────────────
describe("optional ingredient handling", () => {
  it("excludes unselected optional lines from traces and totals", () => {
    const recipe = makeRecipe([
      { ingredientId: "egg", qty: 200, unit: "g", scalable: true, optional: true },
    ]);
    const trace = traceRecipeNutrition(recipe, 2, { includedOptionalIds: [] });
    expect(trace.lines).toHaveLength(0);
    expect(trace.perServing.calories).toBe(0);

    const included = traceRecipeNutrition(recipe, 2, { includedOptionalIds: ["egg"] });
    expect(included.lines).toHaveLength(1);
    expect(included.perServing.calories).toBe(155);
  });
});

// ── Default dataset ────────────────────────────────────────
describe("default composition dataset", () => {
  it("is the honest legacy catalog, cached and versioned", () => {
    const first = legacyCompositionDataset();
    const second = legacyCompositionDataset();
    expect(first).toBe(second);
    expect(first.versionIds).toEqual([LEGACY_NUTRITION_VERSION]);
    expect(first.sources.map((s) => s.id)).toEqual(["ruchi-legacy-catalog"]);
    expect(first.records.length).toBeGreaterThan(0);
  });

  it("covers every ingredient with composition data in the catalog", () => {
    // A food marked `dataStatus: "unavailable"` contributes NO composition
    // records — its placeholder zeros must never become provenance (M0-E).
    const withComposition = INGREDIENTS.filter((i) => i.dataStatus !== "unavailable");
    const foodIds = new Set(legacyCompositionDataset().records.map((r) => r.foodId));
    expect(foodIds.size).toBe(withComposition.length);
    for (const ingredient of withComposition) {
      expect(foodIds.has(ingredient.id)).toBe(true);
    }
    for (const ingredient of INGREDIENTS.filter((i) => i.dataStatus === "unavailable")) {
      expect(foodIds.has(ingredient.id)).toBe(false);
    }
  });
});
