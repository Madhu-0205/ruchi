/**
 * RUCHI — Phase 1B.3 nutrition validation.
 *
 * Validation reports problems; it never rewrites values. A warning is a
 * signal to review, not a silent correction.
 *
 * Deliberate limits:
 *  - No arbitrary nutrient thresholds. The only numeric comparison is the
 *    documented Atwater energy check (4/4/9 kcal per gram of protein, total
 *    carbohydrate and fat) with an explicit tolerance.
 *  - Sodium/salt and kcal/kJ confusion is prevented by unit checks and by the
 *    nutrient registry, not by guessing.
 */

import type {
  NutrientDefinition,
  NutritionRecord,
  NutritionValueStatus,
} from "./nutrition-types";
import { ATWATER_KCAL_PER_G, basisKey, getNutrient } from "./nutrition-types";
import type { PreparationState } from "./measurement-types";

export type NutritionIssueSeverity = "error" | "warning";

export interface NutritionValidationIssue {
  /** Stable machine code, e.g. "invalid_value". */
  code: string;
  severity: NutritionIssueSeverity;
  message: string;
  recordIndex?: number;
  foodId?: string;
  nutrientId?: string;
}

/** Atwater tolerance: declared energy may differ from macro-derived energy by 25%. */
export const ENERGY_CONSISTENCY_TOLERANCE = 0.25;

const PREPARATION_STATES: readonly PreparationState[] = [
  "raw",
  "cooked",
  "peeled",
  "unpeeled",
  "drained",
  "chopped",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Validate the nutrient identity registry (duplicates, bad units). */
export function validateNutrientDefinitions(
  definitions: readonly NutrientDefinition[],
): NutritionValidationIssue[] {
  const issues: NutritionValidationIssue[] = [];
  const seen = new Set<string>();

  for (const definition of definitions) {
    if (!definition.id || definition.id.trim() === "") {
      issues.push({
        code: "invalid_nutrient_id",
        severity: "error",
        message: "Nutrient id must be a non-empty string.",
        nutrientId: definition.id,
      });
      continue;
    }
    if (definition.id !== definition.id.trim().toLowerCase()) {
      issues.push({
        code: "non_canonical_nutrient_id",
        severity: "error",
        message: `Nutrient id "${definition.id}" must be lowercase with no surrounding whitespace.`,
        nutrientId: definition.id,
      });
    }
    if (seen.has(definition.id)) {
      issues.push({
        code: "duplicate_nutrient_id",
        severity: "error",
        message: `Duplicate nutrient id "${definition.id}".`,
        nutrientId: definition.id,
      });
    }
    seen.add(definition.id);

    if (!["kcal", "g", "mg", "µg"].includes(definition.unit)) {
      issues.push({
        code: "invalid_nutrient_unit",
        severity: "error",
        message: `Nutrient "${definition.id}" has unsupported unit "${definition.unit}".`,
        nutrientId: definition.id,
      });
    }
    if (!definition.displayName || definition.displayName.trim() === "") {
      issues.push({
        code: "missing_nutrient_name",
        severity: "error",
        message: `Nutrient "${definition.id}" needs a display name.`,
        nutrientId: definition.id,
      });
    }
  }

  return issues;
}

/** Whether any issue blocks a value from being treated as trustworthy. */
export function hasBlockingErrors(issues: readonly NutritionValidationIssue[]): boolean {
  return issues.some((i) => i.severity === "error");
}

/** Validate one record. Never mutates it. */
export function validateNutritionRecord(
  record: NutritionRecord,
  recordIndex?: number,
): NutritionValidationIssue[] {
  const issues: NutritionValidationIssue[] = [];
  const base = {
    recordIndex,
    foodId: isPlainObject(record) ? record.foodId : undefined,
    nutrientId: isPlainObject(record) ? (record.nutrientId as string) : undefined,
  };
  const push = (
    code: string,
    severity: NutritionIssueSeverity,
    message: string,
  ) => issues.push({ code, severity, message, ...base });

  if (!isPlainObject(record)) {
    push("invalid_record", "error", "Nutrition record must be an object.");
    return issues;
  }

  if (typeof record.foodId !== "string" || record.foodId.trim() === "") {
    push("missing_food_id", "error", "Nutrition record needs a food/ingredient id.");
  }

  const nutrient = typeof record.nutrientId === "string" ? getNutrient(record.nutrientId) : undefined;
  if (!nutrient) {
    push(
      "unsupported_nutrient",
      "error",
      `Unsupported nutrient id "${String(record.nutrientId)}".`,
    );
  } else if (record.unit !== nutrient.unit) {
    push(
      "unit_mismatch",
      "error",
      `Nutrient "${nutrient.id}" must use "${nutrient.unit}", got "${String(record.unit)}".`,
    );
  }

  if (!record.basis || typeof record.basis !== "object") {
    push("missing_basis", "error", "Nutrition value needs an explicit measurement basis.");
  } else if (record.basis.kind === "per_serving") {
    const grams = record.basis.servingGrams;
    if (typeof grams !== "number" || !Number.isFinite(grams) || grams <= 0) {
      push(
        "invalid_basis",
        "error",
        "Per-serving basis needs a finite, positive serving mass in grams.",
      );
    }
  } else if (record.basis.kind !== "per_100_g" && record.basis.kind !== "per_100_ml") {
    push("invalid_basis", "error", `Unsupported basis "${String((record.basis as { kind?: string }).kind)}".`);
  }

  const amount = record.amount;
  if (!isPlainObject(amount)) {
    push("missing_value", "error", "Nutrition value is missing.");
  } else {
    const status = amount.status as NutritionValueStatus;
    if (status === "verified" || status === "estimated") {
      const value = amount.value;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        push("invalid_value", "error", "Numeric nutrition values must be finite numbers.");
      } else if (value < 0) {
        push("negative_value", "error", "Nutrition values must not be negative.");
      }
    } else if (status === "unknown" || status === "not_applicable") {
      if (amount.value !== null) {
        push(
          "value_for_missing_status",
          "error",
          `Status "${status}" must carry null, not a number.`,
        );
      }
    } else {
      push("invalid_status", "error", `Unsupported value status "${String(status)}".`);
    }
  }

  // Missing values legitimately have no source. Numeric or estimated values
  // must be traceable.
  const status = isPlainObject(amount) ? (amount.status as string) : undefined;
  if (status === "verified" || status === "estimated") {
    if (typeof record.sourceId !== "string" || record.sourceId.trim() === "") {
      push("missing_source", "error", `A ${status} value needs a documented source id.`);
    }
  }
  if (record.sourceId !== null && typeof record.sourceId !== "string") {
    push("invalid_source_id", "error", "sourceId must be a string or null.");
  }

  // A source name alone never makes a value verified; review state must agree.
  if (status === "verified" && record.verification !== "reviewed") {
    push(
      "unreviewed_verified_value",
      "error",
      'A verified value must have verification "reviewed".',
    );
  }

  if (typeof record.version !== "string" || record.version.trim() === "") {
    push("missing_version", "error", "Nutrition value needs a dataset version.");
  }

  if (!PREPARATION_STATES.includes(record.preparation)) {
    push(
      "invalid_preparation",
      "error",
      `Unsupported preparation state "${String(record.preparation)}".`,
    );
  }

  return issues;
}

/**
 * Validate a record set: per-record rules plus cross-record consistency.
 * Duplicate keys are (food, nutrient, basis, preparation, version).
 */
export function validateNutritionRecords(
  records: readonly NutritionRecord[],
): NutritionValidationIssue[] {
  const issues: NutritionValidationIssue[] = [];
  const seen = new Map<string, { index: number; record: NutritionRecord }>();

  records.forEach((record, index) => {
    issues.push(...validateNutritionRecord(record, index));

    if (!isPlainObject(record) || typeof record.foodId !== "string" || typeof record.nutrientId !== "string") {
      return;
    }
    const key = [
      record.foodId,
      record.nutrientId,
      record.basis ? basisKey(record.basis) : "none",
      String(record.preparation),
      record.version,
    ].join("|");

    const previous = seen.get(key);
    if (!previous) {
      seen.set(key, { index, record });
      return;
    }

    const sameAmount =
      previous.record.amount?.status === record.amount?.status &&
      previous.record.amount?.value === record.amount?.value &&
      previous.record.sourceId === record.sourceId;

    if (sameAmount) {
      issues.push({
        code: "duplicate_identical",
        severity: "warning",
        message: `Duplicate nutrition record for ${record.foodId}/${record.nutrientId}; identical to record ${previous.index}.`,
        recordIndex: index,
        foodId: record.foodId,
        nutrientId: record.nutrientId,
      });
    } else {
      issues.push({
        code: "duplicate_conflict",
        severity: "error",
        message: `Conflicting nutrition records for ${record.foodId}/${record.nutrientId} (records ${previous.index} and ${index}).`,
        recordIndex: index,
        foodId: record.foodId,
        nutrientId: record.nutrientId,
      });
    }
  });

  issues.push(...validateEnergyConsistency(records));
  return issues;
}

/**
 * Documented sanity check: declared energy should roughly match
 * 4/4/9 kcal from protein, carbohydrate and fat for the same food, basis,
 * preparation and version. A mismatch is a warning only.
 */
export function validateEnergyConsistency(
  records: readonly NutritionRecord[],
): NutritionValidationIssue[] {
  const issues: NutritionValidationIssue[] = [];
  const groups = new Map<string, NutritionRecord[]>();

  for (const record of records) {
    if (!isPlainObject(record) || !record.basis) continue;
    const key = [record.foodId, basisKey(record.basis), String(record.preparation), record.version].join("|");
    const list = groups.get(key) ?? [];
    list.push(record);
    groups.set(key, list);
  }

  for (const [key, group] of groups) {
    const find = (id: string, statuses: string[]) =>
      group.find(
        (r) =>
          r.nutrientId === id &&
          statuses.includes(r.amount?.status ?? "") &&
          typeof r.amount?.value === "number",
      );

    const energy = find("energy", ["verified", "estimated"]);
    const protein = find("protein", ["verified", "estimated"]);
    const carbs = find("carbohydrate", ["verified", "estimated"]);
    const fat = find("fat", ["verified", "estimated"]);
    if (!energy || !protein || !carbs || !fat) continue;

    const declared = energy.amount.value as number;
    if (declared <= 0) continue;
    const derived =
      (protein.amount.value as number) * ATWATER_KCAL_PER_G.protein +
      (carbs.amount.value as number) * ATWATER_KCAL_PER_G.carbohydrate +
      (fat.amount.value as number) * ATWATER_KCAL_PER_G.fat;
    const difference = Math.abs(declared - derived);
    if (difference / declared > ENERGY_CONSISTENCY_TOLERANCE) {
      issues.push({
        code: "energy_mismatch",
        severity: "warning",
        message: `Declared energy ${declared} kcal differs from the Atwater estimate ${Math.round(derived)} kcal by more than ${Math.round(ENERGY_CONSISTENCY_TOLERANCE * 100)}% (${key}).`,
        foodId: energy.foodId,
        nutrientId: "energy",
      });
    }
  }

  return issues;
}

/** Convenience: errors only, for callers that gate on blocking problems. */
export function nutritionErrors(
  issues: readonly NutritionValidationIssue[],
): NutritionValidationIssue[] {
  return issues.filter((i) => i.severity === "error");
}
