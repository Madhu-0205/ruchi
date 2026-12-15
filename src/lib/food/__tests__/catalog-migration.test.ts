// ─────────────────────────────────────────────────────────────
// Phase 1B.6 — catalog migration planning & dry run
// ─────────────────────────────────────────────────────────────
// The plan is read-only. These tests prove identity/provenance preservation,
// deterministic output and that the dry run never invents or zeroes data.

import { describe, expect, it } from "vitest";
import { INGREDIENTS } from "@/lib/data/ingredients";
import { RECIPES } from "@/lib/data/recipes";
import type { Ingredient, Recipe, RecipeIngredient } from "@/lib/types";
import {
  buildCatalogMigration,
  rollbackPlan,
  runMigrationDryRun,
  type CatalogMigrationPlan,
} from "@/lib/food/catalog-migration";

// ── Fixtures ────────────────────────────────────────────────

function ing(overrides: Partial<Ingredient> & { id: string }): Ingredient {
  const { id, ...rest } = overrides;
  return {
    id,
    name: id,
    aliases: [id],
    category: "vegetable",
    nutritionPer100: { kcal: 100, protein: 5, carbs: 10, fat: 2 },
    costPer100: 10,
    tags: [],
    ...rest,
  };
}

const line = (ingredientId: string, over: Partial<RecipeIngredient> = {}): RecipeIngredient => ({
  ingredientId,
  qty: 100,
  unit: "g",
  scalable: true,
  ...over,
});

function recipe(id: string, lines: RecipeIngredient[]): Recipe {
  return {
    id,
    name: id,
    description: "fixture",
    cuisine: "test",
    diet: "veg",
    category: "lunch",
    heroEmoji: "🍚",
    timeMin: 5,
    difficulty: "easy",
    servings: 2,
    ingredients: lines,
    steps: [],
    nutritionPerServing: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    tags: [],
    equipment: [],
    beginnerTips: [],
    substitutions: [],
    deliveryCompare: { name: "none", cost: 0 },
  };
}

const realPlan = (): CatalogMigrationPlan => buildCatalogMigration();
const entryOf = (plan: CatalogMigrationPlan, id: string) =>
  plan.entries.find((entry) => entry.canonicalId === id)!;

// ── 1. Canonical identity preservation ──────────────────────

describe("canonical identity preservation", () => {
  it("keeps every existing ingredient id as the canonical id", () => {
    const plan = realPlan();
    expect(plan.entries).toHaveLength(INGREDIENTS.length);
    for (const entry of plan.entries) {
      expect(entry.canonicalId, entry.ingredientId).toBe(entry.ingredientId);
      expect(entry.canonicalName.length).toBeGreaterThan(0);
      expect(entry.normalizedName).toBe(entry.normalizedName.toLowerCase());
    }
    const ids = plan.entries.map((entry) => entry.canonicalId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never renames or merges a food", () => {
    const plan = realPlan();
    for (const ingredient of INGREDIENTS) {
      expect(entryOf(plan, ingredient.id).canonicalName).toBe(ingredient.name);
    }
    expect(plan.identityIssues).toEqual([]);
  });
});

// ── 2. Alias collision detection ────────────────────────────

describe("alias collision detection", () => {
  it("surfaces a shared alias instead of silently merging foods", () => {
    const plan = buildCatalogMigration(
      [
        ing({ id: "chicken-breast", name: "Chicken", aliases: ["chicken", "murgh"] }),
        ing({ id: "chicken-thigh", name: "Chicken thigh", aliases: ["chicken", "thigh"] }),
      ],
      [],
    );
    const collision = plan.aliasCollisions.find((c) => c.normalized === "chicken");
    expect(collision?.ingredientIds).toEqual(["chicken-breast", "chicken-thigh"]);
    expect(plan.entries.every((entry) => entry.action !== "keep")).toBe(true);
    expect(entryOf(plan, "chicken-thigh").reasons.join(" ")).toContain("chicken-breast");
    // The ids themselves are never rewritten by the collision.
    expect(plan.entries.map((entry) => entry.canonicalId).sort()).toEqual([
      "chicken-breast",
      "chicken-thigh",
    ]);
  });
});

// ── 3. Duplicate candidates ─────────────────────────────────

describe("duplicate candidates", () => {
  it("flags an identical display name as a duplicate candidate", () => {
    const plan = buildCatalogMigration(
      [
        ing({ id: "paneer-a", name: "Paneer", aliases: ["paneer a"] }),
        ing({ id: "paneer-b", name: "paneer", aliases: ["paneer b"] }),
      ],
      [],
    );
    expect(plan.duplicateCandidates).toEqual([
      { ingredientIds: ["paneer-a", "paneer-b"], normalizedName: "paneer", evidence: "display_name" },
    ]);
    // Reported, never merged.
    expect(plan.entries).toHaveLength(2);
  });

  it("flags foods sharing two or more aliases", () => {
    const plan = buildCatalogMigration(
      [
        ing({ id: "ghee-a", name: "Ghee", aliases: ["ghee", "clarified butter", "a"] }),
        ing({ id: "ghee-b", name: "Ghee brand", aliases: ["ghee", "clarified butter", "b"] }),
      ],
      [],
    );
    expect(plan.duplicateCandidates.some((c) => c.evidence === "shared_alias")).toBe(true);
  });

  it("finds no duplicate candidates in the current catalog", () => {
    expect(realPlan().duplicateCandidates).toEqual([]);
  });
});

// ── 4. Missing ingredient references ────────────────────────

describe("missing ingredient references", () => {
  it("lists unknown ids without dropping the line", () => {
    const plan = buildCatalogMigration([ing({ id: "rice" })], [
      recipe("fixture", [line("rice"), line("ghost-food", { qty: 2, unit: "count" })]),
    ]);
    expect(plan.recipes[0]!.unknownIngredientIds).toEqual(["ghost-food"]);
    const run = runMigrationDryRun(plan, [ing({ id: "rice" })], [
      recipe("fixture", [line("rice"), line("ghost-food", { qty: 2, unit: "count" })]),
    ]);
    expect(run.ok).toBe(false);
    expect(run.checks.find((c) => c.id === "references_resolve")?.ok).toBe(false);
  });
});

// ── 5. Recipe relationship integrity ────────────────────────

describe("recipe relationship integrity", () => {
  it("resolves every real recipe line and reports no unit/quantity faults", () => {
    const plan = realPlan();
    expect(plan.summary.recipes).toBe(RECIPES.length);
    expect(plan.summary.recipeLines).toBe(
      RECIPES.reduce((sum, r) => sum + r.ingredients.length, 0),
    );
    expect(plan.summary.recipesWithUnknownIngredients).toBe(0);
    for (const audit of plan.recipes) {
      expect(audit.invalidUnits, audit.recipeId).toEqual([]);
      expect(audit.invalidQuantities, audit.recipeId).toEqual([]);
      expect(audit.duplicateLines, audit.recipeId).toEqual([]);
      expect(audit.servingScalingConsistent, audit.recipeId).toBe(true);
    }
  });

  it("reports unresolved lines without altering quantities", () => {
    const plan = realPlan();
    const unresolved = plan.recipes.filter((r) => r.unresolvedLines.length > 0);
    expect(unresolved.length).toBe(plan.summary.recipesWithUnresolvedLines);
    for (const audit of unresolved) {
      const source = RECIPES.find((r) => r.id === audit.recipeId)!;
      expect(audit.lineCount).toBe(source.ingredients.length);
    }
  });
});

// ── 6. Measurement provenance preservation ─────────────────

describe("measurement provenance", () => {
  it("keeps a verified piece mass and its source", () => {
    const plan = realPlan();
    const egg = entryOf(plan, "egg");
    expect(egg.measurement.status).toBe("verified");
    expect(egg.measurement.pieceMass?.grams).toBe(50);
    expect(egg.measurement.pieceMass?.confidence).toBe("verified");
    expect(egg.measurement.pieceMass?.source).toContain("USDA");
  });

  it("keeps a legacy avgPieceG as estimated, never verified", () => {
    const plan = realPlan();
    const estimated = plan.entries.find((e) => e.measurement.status === "estimated")!;
    expect(estimated).toBeDefined();
    expect(estimated.measurement.pieceMass?.confidence).toBe("estimated");
    expect(estimated.measurement.pieceMass?.source).toContain("legacy");
    const source = INGREDIENTS.find((i) => i.id === estimated.ingredientId)!;
    expect(estimated.measurement.pieceMass?.grams).toBe(source.avgPieceG);
  });

  it("never invents a mass when the catalog has none", () => {
    const plan = buildCatalogMigration(
      [ing({ id: "mystery", name: "Mystery", aliases: ["mystery"] })],
      [recipe("fixture", [line("mystery", { qty: 1, unit: "count" })])],
    );
    const entry = entryOf(plan, "mystery");
    expect(entry.measurement.status).toBe("unresolved");
    expect(entry.measurement.pieceMass).toBeUndefined();
    expect(entry.measurement.requiredByRecipes).toBe(true);
    expect(entry.action).toBe("review");
  });
});

// ── 7. Nutrition provenance preservation ───────────────────

describe("nutrition provenance", () => {
  it("keeps every legacy value estimated with the legacy source and version", () => {
    const plan = realPlan();
    for (const entry of plan.entries) {
      const ingredient = INGREDIENTS.find((i) => i.id === entry.ingredientId);
      if (ingredient?.dataStatus === "unavailable") {
        // No composition data: the entry is unavailable, never "0 estimated".
        expect(entry.nutrition.status, entry.ingredientId).toBe("unavailable");
        expect(entry.nutrition.recordCount, entry.ingredientId).toBe(0);
        continue;
      }
      expect(entry.nutrition.status, entry.ingredientId).toBe("estimated");
      expect(entry.nutrition.sourceId, entry.ingredientId).toBe("ruchi-legacy-catalog");
      expect(entry.nutrition.verification, entry.ingredientId).toBe("unreviewed");
      expect(entry.nutrition.versionId, entry.ingredientId).toBe("nutrition-v1");
      expect(entry.datasetVersion).toBe("nutrition-v1");
    }
    expect(plan.summary.verifiedNutrition).toBe(0);
    // dosakaya: explicitly unavailable, not zero calories.
    expect(plan.summary.unavailableNutrition).toBe(1);
  });

  it("records exactly the nutrients the catalog stores", () => {
    const plan = realPlan();
    for (const ingredient of INGREDIENTS) {
      if (ingredient.dataStatus === "unavailable") {
        expect(entryOf(plan, ingredient.id).nutrition.recordCount).toBe(0);
        continue;
      }
      const expected =
        4 + (typeof ingredient.nutritionPer100.fiber === "number" ? 1 : 0);
      expect(entryOf(plan, ingredient.id).nutrition.recordCount, ingredient.id).toBe(expected);
    }
  });
});

// ── 8. Per-nutrient availability preservation ──────────────

describe("per-nutrient availability", () => {
  it("states availability for all five nutrients on every entry", () => {
    const plan = realPlan();
    for (const entry of plan.entries) {
      expect(Object.keys(entry.nutrition.availability).sort()).toEqual([
        "calories",
        "carbs",
        "fat",
        "fiber",
        "protein",
      ]);
      for (const state of Object.values(entry.nutrition.availability)) {
        expect(["known", "estimated", "unavailable"]).toContain(state);
      }
    }
  });

  it("marks fibre unavailable exactly when the catalog has no fibre datum", () => {
    const plan = realPlan();
    for (const ingredient of INGREDIENTS) {
      const hasFiber = typeof ingredient.nutritionPer100.fiber === "number";
      expect(
        entryOf(plan, ingredient.id).nutrition.availability.fiber,
        ingredient.id,
      ).toBe(hasFiber ? "estimated" : "unavailable");
    }
    // A concrete pair: egg has no fibre, oats does.
    expect(entryOf(plan, "egg").nutrition.availability.fiber).toBe("unavailable");
    expect(entryOf(plan, "oats").nutrition.availability.fiber).toBe("estimated");
  });
});

// ── 9. Unresolved measurements ──────────────────────────────

describe("unresolved measurements", () => {
  it("now resolves every count-requested food with an estimated piece mass", () => {
    const plan = realPlan();
    expect(plan.entries.filter((entry) => entry.action === "review")).toEqual([]);
    for (const id of ["brinjal", "chaat-papdi", "curry-leaves", "drumstick", "pani-puri-shells"]) {
      const entry = entryOf(plan, id);
      expect(entry.measurement.status, id).toBe("estimated");
      expect(entry.measurement.requiredByRecipes, id).toBe(true);
      expect(entry.measurement.pieceMass?.grams, id).toBeGreaterThan(0);
      expect(entry.measurement.countResolvable, id).toBe(true);
    }
  });

  it("does not flag foods that recipes never count", () => {
    const plan = realPlan();
    for (const entry of plan.entries) {
      if (!entry.measurement.requiredByRecipes) expect(entry.action).toBe("keep");
    }
  });
});

// ── 10. Unavailable nutrition ───────────────────────────────

describe("unavailable nutrition", () => {
  it("reports an all-unknown recipe as unavailable rather than zero", () => {
    const plan = buildCatalogMigration([ing({ id: "rice" })], [
      recipe("ghost-only", [line("ghost-food", { qty: 1, unit: "count" })]),
    ]);
    const audit = plan.recipes[0]!;
    expect(audit.nutritionComplete).toBe(false);
    expect(Object.values(audit.availability)).toEqual([
      "unavailable",
      "unavailable",
      "unavailable",
      "unavailable",
      "unavailable",
    ]);
  });
});

// ── 11. Deterministic migration output ──────────────────────

describe("determinism", () => {
  it("produces identical plans and fingerprints across builds", () => {
    const a = realPlan();
    const b = realPlan();
    expect(b.fingerprint).toBe(a.fingerprint);
    expect(b.entries).toEqual(a.entries);
    expect(b.recipes).toEqual(a.recipes);
    expect(a.entries.map((e) => e.canonicalId)).toEqual(
      [...a.entries.map((e) => e.canonicalId)].sort((x, y) => x.localeCompare(y)),
    );
  });

  it("changes the fingerprint when the catalog changes", () => {
    const base = buildCatalogMigration([ing({ id: "rice", name: "Rice" })], []);
    const changed = buildCatalogMigration([ing({ id: "rice", name: "Basmati rice" })], []);
    expect(changed.fingerprint).not.toBe(base.fingerprint);
  });
});

// ── 12. Dry-run repeatability ───────────────────────────────

describe("dry run", () => {
  it("is repeatable, writes nothing and passes every check on the real catalog", () => {
    const plan = realPlan();
    const first = runMigrationDryRun(plan);
    const second = runMigrationDryRun(plan);
    expect(first.ok).toBe(true);
    expect(first.checks.filter((check) => !check.ok)).toEqual([]);
    expect(first.checks.every((check) => check.ok)).toBe(true);
    expect(first.appliedWrites).toBe(0);
    expect(second.fingerprint).toBe(first.fingerprint);
    expect(second.checks).toEqual(first.checks);
    expect(second.appliedWrites).toBe(0);
  });

  it("does not mutate the plan it validates", () => {
    const plan = realPlan();
    const before = JSON.stringify(plan);
    runMigrationDryRun(plan);
    expect(JSON.stringify(plan)).toBe(before);
  });
});

// ── 13. Rollback plan consistency ───────────────────────────

describe("rollback plan", () => {
  it("describes a no-op rollback for a plan that was never applied", () => {
    const plan = realPlan();
    const rollback = rollbackPlan(plan);
    expect(rollback.appliedWrites).toBe(0);
    expect(rollback.requiresRestore).toBe(false);
    expect(rollback.steps.map((s) => s.order)).toEqual([1, 2, 3]);
    expect(rollback.steps[0]!.action).toBe("no-op");
    expect(rollback.verification.join(" ")).toContain(plan.fingerprint);
  });

  it("is embedded in the dry-run report and matches a standalone call", () => {
    const plan = realPlan();
    expect(runMigrationDryRun(plan).rollback).toEqual(rollbackPlan(plan));
  });
});
