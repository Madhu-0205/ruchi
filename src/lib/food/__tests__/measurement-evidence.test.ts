import { describe, expect, it } from "vitest";

import { INGREDIENTS } from "@/lib/data/ingredients";
import {
  MEASUREMENT_EVIDENCE,
  REJECTED_EVIDENCE,
  UNRESOLVED_MEASUREMENT_REQUESTS,
  evidenceFor,
  evidenceToPieceMass,
  unresolvedEvidenceRequest,
} from "@/lib/food/measurement-evidence";
import {
  DEFAULT_MEASUREMENT_CATALOG,
  createMeasurementCatalog,
  resolveMeasurement,
} from "@/lib/food/measurement-resolver";
import { buildCatalogMigration, runMigrationDryRun } from "@/lib/food/catalog-migration";

const TARGETS = ["brinjal", "chaat-papdi", "curry-leaves", "drumstick", "pani-puri-shells"];

const METHOD_VALUES = [
  "household_measure",
  "published_cultivar_average",
  "manufacturer_label",
  "laboratory_measurement",
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

describe("evidence metadata", () => {
  it("carries source, method, preparation, size, quantity, confidence and date", () => {
    expect(MEASUREMENT_EVIDENCE.length).toBeGreaterThan(0);
    for (const entry of MEASUREMENT_EVIDENCE) {
      expect(entry.ingredientId.length).toBeGreaterThan(0);
      expect(entry.unit).toBe("piece");
      expect(entry.source.name.trim().length).toBeGreaterThan(0);
      expect(entry.source.reference?.trim().length ?? 0).toBeGreaterThan(0);
      expect(METHOD_VALUES).toContain(entry.method);
      expect(entry.preparation.length).toBeGreaterThan(0);
      expect(entry.size).toBeDefined();
      expect(Number.isFinite(entry.grams)).toBe(true);
      expect(entry.grams).toBeGreaterThan(0);
      expect(entry.confidence === "verified" || entry.confidence === "estimated").toBe(true);
      expect(entry.recordedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.notes.trim().length).toBeGreaterThan(0);
    }
  });

  it("uses only catalog ingredients", () => {
    const ids = new Set(INGREDIENTS.map((ingredient) => ingredient.id));
    for (const entry of MEASUREMENT_EVIDENCE) {
      expect(ids.has(entry.ingredientId)).toBe(true);
    }
  });

  it("never carries nutrient fields", () => {
    const nutrientKeys = ["kcal", "energy", "protein", "carbs", "fat", "fiber", "nutrientId"];
    for (const entry of MEASUREMENT_EVIDENCE) {
      for (const key of nutrientKeys) {
        expect(Object.keys(entry)).not.toContain(key);
      }
    }
  });

  it("keeps weight provenance out of nutrition provenance", () => {
    const plan = buildCatalogMigration();
    for (const entry of plan.entries) {
      if (entry.measurement.evidence.length === 0) continue;
      for (const record of entry.measurement.evidence) {
        expect(record.source).not.toBe(entry.nutrition.sourceId);
        expect(entry.nutrition.sourceId).toBe("ruchi-legacy-catalog");
        expect(entry.nutrition.versionId).toBe("nutrition-v1");
        expect(entry.nutrition.verification).toBe("unreviewed");
      }
    }
  });
});

describe("independent measurement resolution", () => {
  it("resolves brinjal per documented size instead of one universal mass", () => {
    const small = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: "brinjal", size: "small" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    const large = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: "brinjal", size: "large" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    expect(small.outcome).toBe("estimated");
    expect(small.grams).toBe(21);
    expect(large.outcome).toBe("estimated");
    expect(large.grams).toBe(548);
    expect(small.grams).not.toBe(large.grams);
  });

  it("still refuses an unspecified brinjal count", () => {
    const result = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: "brinjal" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    expect(result.outcome).toBe("unresolved");
    expect(result.grams).toBeUndefined();
  });

  it("resolves the documented medium drumstick and refuses an unspecified one", () => {
    const medium = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: "drumstick", size: "medium" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    expect(medium.outcome).toBe("estimated");
    expect(medium.grams).toBe(120);

    const unspecified = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: "drumstick" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    expect(unspecified.outcome).toBe("unresolved");
  });

  it("scales evidence linearly without losing confidence", () => {
    const six = resolveMeasurement(
      { quantity: 6, unit: "piece", ingredientId: "brinjal", size: "small" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    expect(six.grams).toBe(126);
    expect(six.outcome).toBe("estimated");
  });

  it("leaves the three rejected foods unresolved", () => {
    for (const ingredientId of ["curry-leaves", "chaat-papdi", "pani-puri-shells"]) {
      const result = resolveMeasurement(
        { quantity: 1, unit: "piece", ingredientId },
        DEFAULT_MEASUREMENT_CATALOG,
      );
      expect(result.outcome).toBe("unresolved");
      expect(result.grams).toBeUndefined();
    }
  });

  it("does not disturb existing catalog conversions", () => {
    const egg = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: "egg" },
      DEFAULT_MEASUREMENT_CATALOG,
    );
    expect(egg.outcome).toBe("resolved");
    expect(egg.grams).toBe(50);
  });

  it("only adds evidence for foods present in the catalog argument", () => {
    const onionOnly = createMeasurementCatalog(
      INGREDIENTS.filter((ingredient) => ingredient.id === "onion"),
    );
    expect(onionOnly.pieceMasses.every((entry) => entry.ingredientId === "onion")).toBe(true);
  });

  it("converts evidence deterministically", () => {
    for (const entry of MEASUREMENT_EVIDENCE) {
      const first = evidenceToPieceMass(entry);
      const second = evidenceToPieceMass(entry);
      expect(second).toEqual(first);
      expect(first.grams).toBe(entry.grams);
      expect(first.size).toBe(entry.size);
      expect(first.preparation).toBe(entry.preparation);
      expect(first.confidence).toBe(entry.confidence);
    }
  });
});

describe("rejected evidence", () => {
  it("records why each candidate failed and never accepts it", () => {
    for (const ingredientId of ["curry-leaves", "chaat-papdi", "pani-puri-shells"]) {
      const rejected = REJECTED_EVIDENCE.filter((entry) => entry.ingredientId === ingredientId);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]?.reason.length ?? 0).toBeGreaterThan(40);
      expect(rejected[0]?.reviewedAt ?? "").toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(evidenceFor(ingredientId)).toHaveLength(0);
    }
  });

  it("does not reject anything that was accepted", () => {
    const rejectedIds = new Set(REJECTED_EVIDENCE.map((entry) => entry.ingredientId));
    for (const entry of MEASUREMENT_EVIDENCE) {
      expect(rejectedIds.has(entry.ingredientId)).toBe(false);
    }
  });
});

describe("unresolved requests", () => {
  it("covers every target food with a concrete physical measurement", () => {
    expect(UNRESOLVED_MEASUREMENT_REQUESTS.map((request) => request.ingredientId).sort()).toEqual(
      [...TARGETS].sort(),
    );
    for (const request of UNRESOLVED_MEASUREMENT_REQUESTS) {
      expect(request.requiredMeasurement.length).toBeGreaterThan(30);
      expect(request.reason.length).toBeGreaterThan(30);
      expect(request.countUsages).toBeGreaterThan(0);
      expect(request.affectedRecipes.length).toBeGreaterThan(0);
      expect(unresolvedEvidenceRequest(request.ingredientId)).toBe(request);
    }
  });

  it("binds requests to real recipes", () => {
    const plan = buildCatalogMigration();
    const recipeIds = new Set(plan.recipes.map((recipe) => recipe.recipeId));
    for (const request of UNRESOLVED_MEASUREMENT_REQUESTS) {
      const names = request.affectedRecipes.filter((id) => recipeIds.has(id));
      expect(names.length).toBeGreaterThan(0);
    }
  });
});

describe("migration plan integration", () => {
  it("carries accepted evidence and the evidence gap", () => {
    const plan = buildCatalogMigration();
    const brinjal = plan.entries.find((entry) => entry.ingredientId === "brinjal");
    const drumstick = plan.entries.find((entry) => entry.ingredientId === "drumstick");
    expect(brinjal?.measurement.evidence).toHaveLength(2);
    expect(brinjal?.measurement.evidence.map((value) => value.size).sort()).toEqual([
      "large",
      "small",
    ]);
    expect(brinjal?.measurement.evidenceGap).toContain("weigh");
    expect(drumstick?.measurement.evidence).toHaveLength(1);
    expect(drumstick?.measurement.evidence[0]?.grams).toBe(120);
    expect(brinjal?.action).toBe("review");
    expect(drumstick?.action).toBe("review");
  });

  it("keeps the count unresolved and reports the evidence", () => {
    const plan = buildCatalogMigration();
    for (const ingredientId of TARGETS) {
      const entry = plan.entries.find((item) => item.ingredientId === ingredientId);
      expect(entry?.measurement.status).toBe("unresolved");
      expect(entry?.measurement.countResolvable).toBe(false);
      expect(entry?.action).toBe("review");
    }
    expect(plan.summary.measurementEvidenceEntries).toBe(MEASUREMENT_EVIDENCE.length);
    expect(plan.summary.measurementsWithSizedEvidence).toBe(2);
    expect(plan.summary.unresolvedMeasurementsRequired).toBe(5);
  });

  it("keeps the fingerprint deterministic after the evidence update", () => {
    const first = buildCatalogMigration();
    const second = buildCatalogMigration();
    expect(first.fingerprint).toBe(second.fingerprint);
    expect(first.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stays green in the dry run", () => {
    const report = runMigrationDryRun(buildCatalogMigration());
    expect(report.ok).toBe(true);
    expect(report.appliedWrites).toBe(0);
    expect(report.checks.every((check) => check.ok)).toBe(true);
  });
});

describe("recipe integrity after the evidence update", () => {
  it("leaves serving scaling unchanged for every recipe", () => {
    const plan = buildCatalogMigration();
    expect(plan.recipes.every((recipe) => recipe.servingScalingConsistent)).toBe(true);
    expect(plan.summary.recipes).toBe(173);
  });

  it("keeps the five count foods unresolved and every unresolved line explicit", () => {
    const plan = buildCatalogMigration();
    const unresolved = new Set(
      plan.entries
        .filter((entry) => entry.measurement.requiredByRecipes && entry.measurement.status === "unresolved")
        .map((entry) => entry.ingredientId),
    );
    // Count foods still have no piece evidence; M0-C also stops pretending
    // that a spoon of an arbitrary ingredient is 5 g / 15 g, so every recipe
    // with a volume line is now honestly partial until densities are sourced.
    expect([...unresolved].sort()).toEqual([...TARGETS].sort());
    expect(plan.summary.recipesWithUnresolvedLines).toBe(172);
    expect(plan.summary.recipesNutritionComplete).toBe(1);
  });

  it("never turns an unknown value into zero or changes availability", () => {
    const plan = buildCatalogMigration();
    for (const entry of plan.entries) {
      for (const state of Object.values(entry.nutrition.availability)) {
        expect(["estimated", "unavailable"]).toContain(state);
      }
    }
    // dosakaya carries no composition data, so it is unavailable — not zero.
    expect(plan.summary.unavailableNutrition).toBe(1);
    const brinjal = plan.entries.find((entry) => entry.ingredientId === "brinjal");
    expect(brinjal?.nutrition.recordCount).toBe(5);
    expect(brinjal?.nutrition.availability.fiber).toBe("estimated");
  });
});

describe("source text stability", () => {
  it("names an identifiable source for every accepted value", () => {
    for (const entry of MEASUREMENT_EVIDENCE) {
      expect(entry.source.name.length).toBeGreaterThan(10);
      expect(entry.source.name.toLowerCase()).not.toMatch(/\b(assumed|approximate|generic|typical|guess)\b/);
      expect(entry.source.name.toLowerCase()).not.toMatch(
        new RegExp(`^${escapeRegExp(entry.ingredientId)}$`),
      );
    }
  });
});
