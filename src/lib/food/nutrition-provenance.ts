/**
 * RUCHI — Phase 1B.3 provenance and legacy compatibility.
 *
 * The existing ingredient catalog stores rounded per-100 g/ml values with no
 * cited publication. They are honest estimates, not verified facts, and this
 * module says so explicitly instead of inventing an IFCT/USDA attribution.
 *
 * Nothing here changes the catalog or the nutrition engine: the adapter reads
 * existing data and produces provenance-aware records alongside it.
 */

import type { Ingredient } from "@/lib/types";
import { getNutrient, type NutrientId, type NutritionRecord, type NutritionSource } from "./nutrition-types";

/**
 * The only source we can honestly cite for existing catalog values: RUCHI's
 * own manually maintained file. No published table or license is referenced
 * by the repository, so no external attribution is claimed.
 */
export const LEGACY_CATALOG_SOURCE: NutritionSource = Object.freeze({
  id: "ruchi-legacy-catalog",
  name: "RUCHI manually maintained ingredient catalog",
  dataset: "src/lib/data/ingredients.ts",
  notes:
    "Rounded, manually maintained per-100 g/ml values. The repository does not cite a published composition table, so these values are estimates, not verified facts.",
});

export type SourceResult =
  | { ok: true; source: NutritionSource }
  | { ok: false; reason: string };

/** Create a source record, rejecting obviously invalid metadata. */
export function createNutritionSource(input: NutritionSource): SourceResult {
  if (typeof input.id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(input.id)) {
    return { ok: false, reason: "Source id must be lowercase and stable." };
  }
  if (typeof input.name !== "string" || input.name.trim() === "") {
    return { ok: false, reason: "Source name is required." };
  }
  if (input.accessedAt !== undefined && Number.isNaN(Date.parse(input.accessedAt))) {
    return { ok: false, reason: "accessedAt must be an ISO date string." };
  }
  return { ok: true, source: { ...input } };
}

/**
 * Whether a source is usable for numeric values. A missing license or
 * reference is allowed (we simply do not claim it); a missing id or name is
 * not.
 */
export function isSourceComplete(source: NutritionSource): boolean {
  return (
    typeof source.id === "string" &&
    source.id.trim() !== "" &&
    typeof source.name === "string" &&
    source.name.trim() !== ""
  );
}

const LEGACY_NOTE =
  "Legacy catalog value. Provenance is not documented in the repository, so this is an estimate.";

function legacyAmount(value: number): {
  status: "estimated";
  value: number;
} {
  return { status: "estimated", value };
}

function legacyRecord(
  foodId: string,
  nutrientId: NutrientId,
  value: number,
  version: string,
): NutritionRecord {
  const definition = getNutrient(nutrientId);
  if (!definition) throw new Error(`Unknown nutrient ${nutrientId}`);
  return {
    foodId,
    nutrientId,
    amount: legacyAmount(value),
    unit: definition.unit,
    basis: { kind: "per_100_g" },
    preparation: "raw",
    sourceId: LEGACY_CATALOG_SOURCE.id,
    verification: "unreviewed",
    version,
    notes: LEGACY_NOTE,
  };
}

/**
 * Convert one ingredient's legacy per-100 g values into provenance-aware
 * records. Only nutrients the catalog actually stores become records; absent
 * nutrients (sugars, saturated fat, sodium, micronutrients) stay absent rather
 * than being recorded as zero.
 */
export function recordsFromLegacyIngredient(
  ingredient: Ingredient,
  version: string,
): NutritionRecord[] {
  // A food with no established composition contributes NO records. Its
  // placeholder zeros must never become "estimated 0 kcal" provenance.
  if (ingredient.dataStatus === "unavailable") return [];
  const n = ingredient.nutritionPer100;
  const records: NutritionRecord[] = [
    legacyRecord(ingredient.id, "energy", n.kcal, version),
    legacyRecord(ingredient.id, "protein", n.protein, version),
    legacyRecord(ingredient.id, "carbohydrate", n.carbs, version),
    legacyRecord(ingredient.id, "fat", n.fat, version),
  ];
  if (typeof n.fiber === "number" && Number.isFinite(n.fiber)) {
    records.push(legacyRecord(ingredient.id, "fiber", n.fiber, version));
  }
  return records;
}

/** Convert the whole existing catalog, preserving ingredient ids. */
export function recordsFromLegacyCatalog(
  ingredients: readonly Ingredient[],
  version: string,
): NutritionRecord[] {
  return ingredients.flatMap((ingredient) =>
    recordsFromLegacyIngredient(ingredient, version),
  );
}

export interface ProvenanceSummary {
  total: number;
  verified: number;
  estimated: number;
  unknown: number;
  notApplicable: number;
  /** Numeric-status records with no documented source (a validation error). */
  missingSource: number;
}

/** Count value statuses and catch records that cannot be traced. */
export function summarizeProvenance(
  records: readonly NutritionRecord[],
): ProvenanceSummary {
  const summary: ProvenanceSummary = {
    total: records.length,
    verified: 0,
    estimated: 0,
    unknown: 0,
    notApplicable: 0,
    missingSource: 0,
  };

  for (const record of records) {
    switch (record.amount.status) {
      case "verified":
        summary.verified += 1;
        break;
      case "estimated":
        summary.estimated += 1;
        break;
      case "unknown":
        summary.unknown += 1;
        break;
      case "not_applicable":
        summary.notApplicable += 1;
        break;
    }
    const numeric = record.amount.status === "verified" || record.amount.status === "estimated";
    if (numeric && (record.sourceId === null || record.sourceId.trim() === "")) {
      summary.missingSource += 1;
    }
  }

  return summary;
}
