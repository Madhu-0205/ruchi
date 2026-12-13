import { describe, expect, it } from "vitest";
import { INGREDIENTS, findIngredient } from "@/lib/data/ingredients";
import { computeNutrition } from "@/lib/engine/nutrition";
import { resolveMeasurement } from "@/lib/food/measurement-resolver";
import {
  LEGACY_CATALOG_SOURCE,
  createNutritionSource,
  isSourceComplete,
  recordsFromLegacyCatalog,
  recordsFromLegacyIngredient,
  summarizeProvenance,
} from "@/lib/food/nutrition-provenance";
import {
  ATWATER_KCAL_PER_G,
  NUTRIENTS,
  UNKNOWN_AMOUNT,
  basisKey,
  canCompareBasis,
  getNutrient,
  isNutrientId,
  kcalToKj,
  makeAmount,
  sodiumMgToSaltG,
  valuePer100Grams,
  type NutrientDefinition,
  type NutritionRecord,
  type NutritionSource,
} from "@/lib/food/nutrition-types";
import {
  ENERGY_CONSISTENCY_TOLERANCE,
  hasBlockingErrors,
  nutritionErrors,
  validateNutrientDefinitions,
  validateNutritionRecord,
  validateNutritionRecords,
} from "@/lib/food/nutrition-validation";
import type { Recipe } from "@/lib/types";

// ── Independent fixtures ──────────────────────────────────────
// Values are hand-computed from the fixture numbers, not produced by the
// implementation under test.

const FIXTURE_SOURCE: NutritionSource = {
  id: "fixture-source",
  name: "Phase 1B.3 fixture source (independent)",
};

const rec = (overrides: Partial<NutritionRecord> = {}): NutritionRecord => ({
  foodId: "fixture-food",
  nutrientId: "protein",
  amount: { status: "estimated", value: 18 },
  unit: "g",
  basis: { kind: "per_100_g" },
  preparation: "raw",
  sourceId: FIXTURE_SOURCE.id,
  verification: "unreviewed",
  version: "nutrition-v1",
  ...overrides,
});

const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

// ── Nutrient identity ────────────────────────────────────────
describe("nutrient identity", () => {
  it("has stable, unique nutrient ids", () => {
    const ids = NUTRIENTS.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("energy");
    expect(ids).toContain("protein");
    expect(ids).toContain("carbohydrate");
    expect(ids).toContain("fat");
    expect(ids).toContain("fiber");
    expect(ids).toContain("sugars");
    expect(ids).toContain("saturated_fat");
    expect(ids).toContain("sodium");
  });

  it("uses one canonical unit per nutrient", () => {
    expect(getNutrient("energy")?.unit).toBe("kcal");
    expect(getNutrient("protein")?.unit).toBe("g");
    expect(getNutrient("sodium")?.unit).toBe("mg");
    expect(getNutrient("vitamin_b12")?.unit).toBe("µg");
  });

  it("keeps sodium distinct from salt", () => {
    // 1000 mg sodium = 1 g sodium = 2.5 g salt (documented factor)
    expect(sodiumMgToSaltG(1000)).toBeCloseTo(2.5);
    expect(isNutrientId("salt")).toBe(false);
    expect(getNutrient("salt")).toBeUndefined();
  });

  it("keeps kcal distinct from kJ", () => {
    expect(kcalToKj(100)).toBeCloseTo(418.4);
    expect(getNutrient("energy")?.unit).toBe("kcal");
  });

  it("guards supported and unsupported nutrient ids", () => {
    expect(isNutrientId("fiber")).toBe(true);
    expect(isNutrientId("vitamin_d")).toBe(true);
    expect(isNutrientId("unobtainium")).toBe(false);
    expect(getNutrient("unobtainium")).toBeUndefined();
  });

  it("validates the real registry without errors", () => {
    const issues = validateNutrientDefinitions(NUTRIENTS);
    expect(nutritionErrors(issues)).toEqual([]);
  });

  it("detects duplicate nutrient ids", () => {
    const duplicate: NutrientDefinition[] = [
      { id: "protein", displayName: "Protein", unit: "g", category: "macronutrient" },
      { id: "protein", displayName: "Protein again", unit: "g", category: "macronutrient" },
    ];
    expect(codes(validateNutrientDefinitions(duplicate))).toContain("duplicate_nutrient_id");
  });

  it("detects non-canonical ids and unsupported units", () => {
    const bad: NutrientDefinition[] = [
      { id: "Protein", displayName: "Protein", unit: "g", category: "macronutrient" },
      { id: "salt", displayName: "Salt", unit: "kg" as never, category: "micronutrient" },
    ];
    const found = codes(validateNutrientDefinitions(bad));
    expect(found).toContain("non_canonical_nutrient_id");
    expect(found).toContain("invalid_nutrient_unit");
  });
});

// ── Amounts and missingness ──────────────────────────────────
describe("nutrition amounts", () => {
  it("keeps unknown distinct from zero", () => {
    expect(UNKNOWN_AMOUNT.value).toBeNull();
    expect(UNKNOWN_AMOUNT.value).not.toBe(0);
    const zero = makeAmount("estimated", 0);
    expect(zero.value).toBe(0);
    expect(zero.status).toBe("estimated");
  });

  it("rejects invalid constructed amounts", () => {
    expect(() => makeAmount("estimated", -1)).toThrow();
    expect(() => makeAmount("estimated", Number.NaN)).toThrow();
    expect(() => makeAmount("verified", Number.POSITIVE_INFINITY)).toThrow();
  });

  it("accepts a true zero record", () => {
    const issues = validateNutritionRecord(rec({ amount: { status: "estimated", value: 0 } }));
    expect(nutritionErrors(issues)).toEqual([]);
  });
});

// ── Measurement basis ────────────────────────────────────────
describe("measurement basis", () => {
  it("treats bases as comparable only when identical", () => {
    expect(canCompareBasis({ kind: "per_100_g" }, { kind: "per_100_g" })).toBe(true);
    expect(canCompareBasis({ kind: "per_100_g" }, { kind: "per_100_ml" })).toBe(false);
    expect(basisKey({ kind: "per_serving", servingGrams: 50 })).toBe("per_serving:50");
  });

  it("converts per-100 g values unchanged", () => {
    const result = valuePer100Grams(18, { kind: "per_100_g" });
    expect(result).toEqual({ outcome: "resolved", value: 18 });
  });

  it("converts per-serving values using the serving mass", () => {
    // 12 g protein in a 50 g serving → 24 g per 100 g
    const result = valuePer100Grams(12, { kind: "per_serving", servingGrams: 50 });
    expect(result).toEqual({ outcome: "resolved", value: 24 });
  });

  it("rejects a per-serving basis without a positive serving mass", () => {
    expect(valuePer100Grams(12, { kind: "per_serving", servingGrams: 0 }).outcome).toBe("invalid_input");
    expect(valuePer100Grams(12, { kind: "per_serving", servingGrams: Number.NaN }).outcome).toBe("invalid_input");
  });

  it("refuses per-100 ml to per-100 g without a density", () => {
    const result = valuePer100Grams(46, { kind: "per_100_ml" });
    expect(result.outcome).toBe("unresolved");
  });

  it("converts per-100 ml with a density (Phase 1B.2 rule)", () => {
    // 46 g fat per 100 ml oil at 0.92 g/ml → 50 g per 100 g
    const result = valuePer100Grams(46, { kind: "per_100_ml" }, { densityGramsPerMl: 0.92 });
    expect(result).toEqual({ outcome: "resolved", value: 50 });
  });

  it("rejects negative values", () => {
    expect(valuePer100Grams(-1, { kind: "per_100_g" }).outcome).toBe("invalid_input");
  });
});

// ── Record validation ────────────────────────────────────────
describe("record validation", () => {
  it("accepts a verified record with a reviewed source", () => {
    const issues = validateNutritionRecord(
      rec({ amount: { status: "verified", value: 18 }, verification: "reviewed" }),
    );
    expect(issues).toEqual([]);
  });

  it("accepts an estimated record", () => {
    expect(validateNutritionRecord(rec())).toEqual([]);
  });

  it("accepts unknown and not-applicable records without a source", () => {
    const unknown = rec({ amount: { status: "unknown", value: null }, sourceId: null });
    const na = rec({ amount: { status: "not_applicable", value: null }, sourceId: null });
    expect(nutritionErrors(validateNutritionRecord(unknown))).toEqual([]);
    expect(nutritionErrors(validateNutritionRecord(na))).toEqual([]);
  });

  it("rejects negative, NaN and Infinity values", () => {
    for (const value of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const found = codes(validateNutritionRecord(rec({ amount: { status: "estimated", value } as never })));
      expect(found.some((c) => c === "negative_value" || c === "invalid_value")).toBe(true);
    }
  });

  it("rejects an invalid unit for the nutrient", () => {
    expect(codes(validateNutritionRecord(rec({ unit: "mg" })))).toContain("unit_mismatch");
  });

  it("rejects a missing basis", () => {
    expect(codes(validateNutritionRecord(rec({ basis: undefined as never })))).toContain("missing_basis");
  });

  it("rejects an invalid per-serving basis", () => {
    const found = codes(
      validateNutritionRecord(rec({ basis: { kind: "per_serving", servingGrams: 0 } })),
    );
    expect(found).toContain("invalid_basis");
  });

  it("rejects an unsupported nutrient id", () => {
    expect(codes(validateNutritionRecord(rec({ nutrientId: "salt" as never })))).toContain(
      "unsupported_nutrient",
    );
  });

  it("rejects a verified value that has not been reviewed", () => {
    const found = codes(
      validateNutritionRecord(rec({ amount: { status: "verified", value: 18 }, verification: "unreviewed" })),
    );
    expect(found).toContain("unreviewed_verified_value");
  });

  it("requires a source for numeric values but not for unknown values", () => {
    expect(codes(validateNutritionRecord(rec({ sourceId: null })))).toContain("missing_source");
    expect(
      nutritionErrors(
        validateNutritionRecord(
          rec({ amount: { status: "unknown", value: null }, sourceId: null }),
        ),
      ),
    ).toEqual([]);
  });

  it("requires a version", () => {
    expect(codes(validateNutritionRecord(rec({ version: "" })))).toContain("missing_version");
  });

  it("rejects an unsupported preparation state", () => {
    expect(codes(validateNutritionRecord(rec({ preparation: "fermented" as never })))).toContain(
      "invalid_preparation",
    );
  });

  it("rejects a numeric value attached to an unknown status", () => {
    const found = codes(
      validateNutritionRecord(rec({ amount: { status: "unknown", value: 5 } as never })),
    );
    expect(found).toContain("value_for_missing_status");
  });

  it("never rewrites a value while validating", () => {
    const record = rec({ amount: { status: "estimated", value: -3 } as never });
    validateNutritionRecord(record);
    expect(record.amount.value).toBe(-3);
  });
});

// ── Cross-record validation ─────────────────────────────────
describe("record-set validation", () => {
  it("warns on identical duplicates", () => {
    const issues = validateNutritionRecords([rec(), rec()]);
    expect(codes(issues)).toContain("duplicate_identical");
    expect(hasBlockingErrors(issues)).toBe(false);
  });

  it("errors on conflicting duplicates", () => {
    const issues = validateNutritionRecords([rec(), rec({ amount: { status: "estimated", value: 12 } })]);
    expect(codes(issues)).toContain("duplicate_conflict");
    expect(hasBlockingErrors(issues)).toBe(true);
  });

  it("warns when declared energy disagrees with Atwater factors", () => {
    // 10/10/10 g → 4×10 + 4×10 + 9×10 = 170 kcal, declared 500 kcal (66% off)
    const records = [
      rec({ nutrientId: "energy", unit: "kcal", amount: { status: "estimated", value: 500 } }),
      rec({ nutrientId: "protein", amount: { status: "estimated", value: 10 } }),
      rec({ nutrientId: "carbohydrate", amount: { status: "estimated", value: 10 } }),
      rec({ nutrientId: "fat", amount: { status: "estimated", value: 10 } }),
    ];
    const issues = validateNutritionRecords(records);
    expect(codes(issues)).toContain("energy_mismatch");
    expect(hasBlockingErrors(issues)).toBe(false); // warning only
  });

  it("does not warn when energy matches Atwater factors", () => {
    const records = [
      rec({ nutrientId: "energy", unit: "kcal", amount: { status: "estimated", value: 170 } }),
      rec({ nutrientId: "protein", amount: { status: "estimated", value: 10 } }),
      rec({ nutrientId: "carbohydrate", amount: { status: "estimated", value: 10 } }),
      rec({ nutrientId: "fat", amount: { status: "estimated", value: 10 } }),
    ];
    expect(codes(validateNutritionRecords(records))).not.toContain("energy_mismatch");
  });

  it("documents its tolerance and Atwater factors", () => {
    expect(ENERGY_CONSISTENCY_TOLERANCE).toBe(0.25);
    expect(ATWATER_KCAL_PER_G).toEqual({ protein: 4, carbohydrate: 4, fat: 9 });
  });
});

// ── Provenance ──────────────────────────────────────────────
describe("provenance", () => {
  it("describes the legacy catalog honestly, without invented citations", () => {
    expect(LEGACY_CATALOG_SOURCE.id).toBe("ruchi-legacy-catalog");
    expect(LEGACY_CATALOG_SOURCE.name).toMatch(/manually maintained/i);
    expect(LEGACY_CATALOG_SOURCE.reference).toBeUndefined();
    expect(LEGACY_CATALOG_SOURCE.license).toBeUndefined();
    expect(LEGACY_CATALOG_SOURCE.notes).toMatch(/not verified/i);
  });

  it("creates a valid source and rejects malformed ones", () => {
    expect(createNutritionSource(FIXTURE_SOURCE).ok).toBe(true);
    expect(createNutritionSource({ id: "Bad ID", name: "x" }).ok).toBe(false);
    expect(createNutritionSource({ id: "ok-source", name: "   " }).ok).toBe(false);
    expect(
      createNutritionSource({ id: "ok-source", name: "Ok", accessedAt: "not-a-date" }).ok,
    ).toBe(false);
  });

  it("allows a complete source with no license metadata", () => {
    expect(isSourceComplete({ id: "fixture", name: "Fixture" })).toBe(true);
    expect(isSourceComplete({ id: "", name: "Fixture" })).toBe(false);
  });

  it("never promotes a legacy value to verified", () => {
    const egg = findIngredient("egg")!;
    const records = recordsFromLegacyIngredient(egg, "nutrition-v1");
    for (const record of records) {
      expect(record.amount.status).toBe("estimated");
      expect(record.verification).toBe("unreviewed");
      expect(record.sourceId).toBe(LEGACY_CATALOG_SOURCE.id);
    }
  });

  it("adapts legacy values with explicit basis and preparation", () => {
    const egg = findIngredient("egg")!;
    const records = recordsFromLegacyIngredient(egg, "nutrition-v1");
    const protein = records.find((r) => r.nutrientId === "protein");
    expect(protein?.amount.value).toBe(13);
    expect(protein?.basis).toEqual({ kind: "per_100_g" });
    expect(protein?.preparation).toBe("raw");
    expect(protein?.unit).toBe("g");
  });

  it("omits nutrients the catalog does not store instead of recording zero", () => {
    const egg = findIngredient("egg")!;
    const records = recordsFromLegacyIngredient(egg, "nutrition-v1");
    expect(records.find((r) => r.nutrientId === "sodium")).toBeUndefined();
    expect(records.find((r) => r.nutrientId === "sugars")).toBeUndefined();
    expect(records.find((r) => r.nutrientId === "fiber")).toBeUndefined(); // egg has none
  });

  it("preserves a genuine catalog zero as a zero, not as unknown", () => {
    const chicken = findIngredient("chicken-breast")!;
    const carbs = recordsFromLegacyIngredient(chicken, "nutrition-v1").find(
      (r) => r.nutrientId === "carbohydrate",
    );
    expect(carbs?.amount.status).toBe("estimated");
    expect(carbs?.amount.value).toBe(0);
  });

  it("adapts the whole catalog without changing ids", () => {
    const records = recordsFromLegacyCatalog(INGREDIENTS, "nutrition-v1");
    const foodIds = new Set(records.map((r) => r.foodId));
    // Foods without composition data are deliberately absent, not zero-filled.
    expect(foodIds.size).toBe(
      INGREDIENTS.filter((i) => i.dataStatus !== "unavailable").length,
    );
    for (const id of foodIds) {
      expect(INGREDIENTS.some((i) => i.id === id)).toBe(true);
    }
  });

  it("validates the adapted legacy set without blocking errors", () => {
    const records = recordsFromLegacyCatalog(INGREDIENTS, "nutrition-v1");
    const issues = validateNutritionRecords(records);
    expect(nutritionErrors(issues)).toEqual([]);
  });

  it("summarizes value statuses and missing sources", () => {
    const summary = summarizeProvenance([
      rec({ amount: { status: "verified", value: 1 }, verification: "reviewed" }),
      rec(),
      rec({ amount: { status: "unknown", value: null }, sourceId: null }),
      rec({ amount: { status: "not_applicable", value: null }, sourceId: null }),
      rec({ sourceId: null }), // estimated with no source
    ]);
    expect(summary).toMatchObject({
      total: 5,
      verified: 1,
      estimated: 2,
      unknown: 1,
      notApplicable: 1,
      missingSource: 1,
    });
  });
});

// ── Regression: existing behaviour preserved ────────────────
describe("regression — existing nutrition and food data intact", () => {
  it("keeps ingredient ids unique and unchanged", () => {
    const ids = INGREDIENTS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(findIngredient("egg")?.nutritionPer100.protein).toBe(13);
    expect(findIngredient("onion")?.avgPieceG).toBe(120);
  });

  it("leaves the runtime nutrition engine unchanged", () => {
    // Hand-computed: 200 g egg for a 2-serving baseline = 100 g egg per
    // serving → 13 g protein and 155 kcal per serving.
    const recipe: Recipe = {
      id: "fixture-egg",
      name: "Fixture egg",
      description: "engine regression fixture",
      cuisine: "test",
      diet: "egg",
      category: "lunch",
      heroEmoji: "🥚",
      timeMin: 1,
      difficulty: "easy",
      servings: 2,
      ingredients: [{ ingredientId: "egg", qty: 200, unit: "g", scalable: true }],
      steps: [],
      nutritionPerServing: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      tags: [],
      equipment: [],
      beginnerTips: [],
      substitutions: [],
      deliveryCompare: { name: "none", cost: 0 },
    };
    const nutrition = computeNutrition(recipe, 2);
    expect(nutrition.protein).toBe(13);
    expect(nutrition.calories).toBe(155);
  });

  it("stays compatible with the Phase 1B.2 measurement resolver", () => {
    const result = resolveMeasurement({ quantity: 1, unit: "piece", ingredientId: "egg" });
    expect(result.outcome).toBe("resolved");
    expect(result.grams).toBe(50);
  });
});
