/**
 * RUCHI — Phase 1B.3 nutrition types.
 *
 * The single authoritative nutrition data model for provenance and
 * versioning. Nothing here changes the runtime nutrition engine; this is an
 * additive data layer that can describe what the engine computes today and
 * what a reviewed, sourced dataset will look like later.
 *
 * Key rules encoded in the types themselves:
 *  - Every value carries an explicit measurement basis.
 *  - A missing value is never a number. `unknown` and `not_applicable`
 *    carry `value: null`, so they cannot collapse into zero.
 *  - A true zero is `{ status: "verified" | "estimated", value: 0 }`.
 *  - Sodium is elemental sodium (mg); salt is a different quantity.
 *  - Energy is stored in kcal. kJ is a documented conversion, not a second
 *    stored unit.
 */

import type { PreparationState } from "./measurement-types";

// ── Nutrient identity ────────────────────────────────────────

export type NutrientCategory = "energy" | "macronutrient" | "micronutrient";

/** Canonical units. One unit per nutrient; no mixed units in one dataset. */
export type NutrientUnit = "kcal" | "g" | "mg" | "µg";

export interface NutrientDefinition {
  /** Stable nutrient id. Never reuse an id for a different nutrient. */
  id: string;
  displayName: string;
  /** Canonical unit for this nutrient. */
  unit: NutrientUnit;
  category: NutrientCategory;
  /** Optional clarification (unit conventions, conversions). */
  notes?: string;
}

/**
 * The nutrient identity registry.
 *
 * Core nutrients are populated where the existing catalog has data. The
 * micronutrient identities exist so ids stay stable, but no values are
 * fabricated for them.
 */
export const NUTRIENTS = [
  {
    id: "energy",
    displayName: "Energy",
    unit: "kcal",
    category: "energy",
    notes: "Kilocalories. 1 kcal = 4.184 kJ; kJ is never stored as a second value.",
  },
  { id: "protein", displayName: "Protein", unit: "g", category: "macronutrient" },
  {
    id: "carbohydrate",
    displayName: "Total carbohydrates",
    unit: "g",
    category: "macronutrient",
  },
  { id: "fat", displayName: "Total fat", unit: "g", category: "macronutrient" },
  {
    id: "fiber",
    displayName: "Dietary fibre",
    unit: "g",
    category: "macronutrient",
  },
  { id: "sugars", displayName: "Total sugars", unit: "g", category: "macronutrient" },
  {
    id: "saturated_fat",
    displayName: "Saturated fat",
    unit: "g",
    category: "macronutrient",
  },
  {
    id: "sodium",
    displayName: "Sodium",
    unit: "mg",
    category: "micronutrient",
    notes: "Elemental sodium. Salt (g) ≈ sodium (g) × 2.5 — salt is never stored as sodium.",
  },
  { id: "calcium", displayName: "Calcium", unit: "mg", category: "micronutrient" },
  { id: "iron", displayName: "Iron", unit: "mg", category: "micronutrient" },
  { id: "potassium", displayName: "Potassium", unit: "mg", category: "micronutrient" },
  { id: "vitamin_a", displayName: "Vitamin A", unit: "µg", category: "micronutrient" },
  { id: "vitamin_c", displayName: "Vitamin C", unit: "mg", category: "micronutrient" },
  { id: "vitamin_d", displayName: "Vitamin D", unit: "µg", category: "micronutrient" },
  { id: "vitamin_b12", displayName: "Vitamin B12", unit: "µg", category: "micronutrient" },
] as const satisfies readonly NutrientDefinition[];

export type NutrientId = (typeof NUTRIENTS)[number]["id"];

/** Documented unit conversions. */
export const KJ_PER_KCAL = 4.184;
/** Salt (sodium chloride) grams per gram of elemental sodium. */
export const SALT_GRAMS_PER_SODIUM_GRAM = 2.5;
/** Atwater energy factors, used only for a documented consistency warning. */
export const ATWATER_KCAL_PER_G = { protein: 4, carbohydrate: 4, fat: 9 } as const;

const NUTRIENT_BY_ID: Readonly<Record<string, NutrientDefinition>> = Object.freeze(
  Object.fromEntries(NUTRIENTS.map((n) => [n.id, n as NutrientDefinition])),
);

/** Look up a nutrient definition. Returns undefined for unsupported ids. */
export function getNutrient(id: string): NutrientDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(NUTRIENT_BY_ID, id)
    ? NUTRIENT_BY_ID[id]
    : undefined;
}

/** Stable nutrient-id guard for untrusted input. */
export function isNutrientId(id: string): id is NutrientId {
  return getNutrient(id) !== undefined;
}

/** Splits a kcal value into kJ using the documented factor. */
export function kcalToKj(kcal: number): number {
  return kcal * KJ_PER_KCAL;
}

/** Converts elemental sodium in mg to salt in grams. */
export function sodiumMgToSaltG(sodiumMg: number): number {
  return (sodiumMg / 1000) * SALT_GRAMS_PER_SODIUM_GRAM;
}

// ── Measurement basis ────────────────────────────────────────

/**
 * The basis every value is expressed against. A basis is mandatory: there is
 * no implicit "per 100 g".
 */
export type NutritionBasis =
  | { kind: "per_100_g" }
  | { kind: "per_100_ml" }
  | { kind: "per_serving"; servingGrams: number };

/** Stable string key for grouping/comparing values with the same basis. */
export function basisKey(basis: NutritionBasis): string {
  if (basis.kind === "per_serving") return `per_serving:${basis.servingGrams}`;
  return basis.kind;
}

/** True when two values can be compared without any conversion. */
export function canCompareBasis(a: NutritionBasis, b: NutritionBasis): boolean {
  return basisKey(a) === basisKey(b);
}

export type BasisConversion =
  | { outcome: "resolved"; value: number }
  | { outcome: "unresolved"; reason: string }
  | { outcome: "invalid_input"; reason: string };

/**
 * Express a value per 100 g of edible food.
 *
 * - `per_100_g` needs nothing.
 * - `per_100_ml` needs an ingredient density (grams per ml) — the Phase 1B.2
 *   rule that millilitres are not grams applies here too.
 * - `per_serving` needs the serving mass in grams.
 */
export function valuePer100Grams(
  value: number,
  basis: NutritionBasis,
  options?: { densityGramsPerMl?: number },
): BasisConversion {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return { outcome: "invalid_input", reason: "Value must be a finite number." };
  }
  if (value < 0) {
    return { outcome: "invalid_input", reason: "Value must not be negative." };
  }
  if (basis.kind === "per_100_g") return { outcome: "resolved", value };
  if (basis.kind === "per_100_ml") {
    const density = options?.densityGramsPerMl;
    if (density === undefined || !Number.isFinite(density) || density <= 0) {
      return {
        outcome: "unresolved",
        reason: "Per-100 ml values need an ingredient density to become per 100 g.",
      };
    }
    return { outcome: "resolved", value: value / density };
  }
  if (!Number.isFinite(basis.servingGrams) || basis.servingGrams <= 0) {
    return { outcome: "invalid_input", reason: "Per-serving basis needs a positive serving mass." };
  }
  return { outcome: "resolved", value: (value * 100) / basis.servingGrams };
}

// ── Nutrition value + missingness ────────────────────────────

/**
 * Explicit missingness. `verified`/`estimated` carry a number (zero allowed);
 * `unknown`/`not_applicable` carry `null` so they cannot be read as zero.
 */
export type NutritionAmount =
  | { status: "verified"; value: number }
  | { status: "estimated"; value: number }
  | { status: "unknown"; value: null }
  | { status: "not_applicable"; value: null };

export type NutritionValueStatus = NutritionAmount["status"];

/** Review state of the value, independent of its confidence. */
export type NutritionVerification = "unreviewed" | "reviewed" | "rejected";

/** One traceable nutrition value for one food, nutrient, basis and preparation. */
export interface NutritionRecord {
  /** Existing ingredient id (canonical Phase 1B.1 identity). */
  foodId: string;
  nutrientId: NutrientId;
  amount: NutritionAmount;
  /** Must equal the nutrient's canonical unit. */
  unit: NutrientUnit;
  basis: NutritionBasis;
  preparation: PreparationState;
  /** Source id, or null when no source is documented. */
  sourceId: string | null;
  verification: NutritionVerification;
  /** Dataset version this record belongs to (see nutrition-version.ts). */
  version: string;
  notes?: string;
}

/** A reusable, traceable provenance source. Never fabricate its metadata. */
export interface NutritionSource {
  id: string;
  name: string;
  publisher?: string;
  dataset?: string;
  datasetVersion?: string;
  /** URL or bibliographic reference, only when actually known. */
  reference?: string;
  /** ISO date the source was accessed, only when actually known. */
  accessedAt?: string;
  attribution?: string;
  license?: string;
  notes?: string;
}

/** Build a nutrition amount, rejecting invalid numbers. */
export function makeAmount(
  status: "verified" | "estimated",
  value: number,
): NutritionAmount {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("Nutrition amount must be a finite, non-negative number.");
  }
  return { status, value };
}

export const UNKNOWN_AMOUNT: NutritionAmount = { status: "unknown", value: null };
export const NOT_APPLICABLE_AMOUNT: NutritionAmount = {
  status: "not_applicable",
  value: null,
};
