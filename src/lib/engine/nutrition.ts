// ─────────────────────────────────────────────────────────────
// RUCHI — nutrition + cost estimation
// ─────────────────────────────────────────────────────────────
// Computed from the per-100g reference tables. Always presented as
// estimates in the UI, never medical or financial fact.
//
// Two rules matter more than the arithmetic:
//   1. Every line resolves to grams or is explicitly unresolved. Countable
//      foods never silently become "1 piece = 1 gram".
//   2. The same scaled quantities drive display, nutrition and cost.
//
// Optional ingredients are included by default for backwards compatibility
// with the curated snapshots. A caller that offers optional choices passes
// `includedOptionalIds`; unselected optional lines are then excluded from
// both nutrition and cost.

import { findIngredient } from "@/lib/data/ingredients";
import type {
  Ingredient,
  NutrientAvailability,
  Nutrition,
  NutritionAvailability,
  NutritionConfidence,
  NutritionWithAvailability,
  Recipe,
  RecipeIngredient,
  Unit,
} from "@/lib/types";
import { resolveGrams } from "./units";
import type { MissingEvidenceKind } from "@/lib/food/measurement-types";

export interface NutritionOptions {
  /** Optional ingredient ids the user has selected. Undefined = include all. */
  includedOptionalIds?: readonly string[];
  /** Explicit user-entered edible grams, keyed by ingredient id. */
  gramOverrides?: Readonly<Record<string, number>>;
  /** Missing ingredient id → ingredient id actually used. */
  substitutions?: Readonly<Record<string, string>>;
  /**
   * Authored replacement amounts for a substituted line (missing id → qty and
   * unit). Only pass values that come from a validated substitution rule.
   * Without an entry, the original line quantity is kept for compatibility.
   */
  substitutionQuantities?: Readonly<Record<string, { qty: number; unit: Unit }>>;
}

interface SelectedLine {
  ri: RecipeIngredient;
  effectiveId: string;
  ing?: Ingredient;
}

interface Totals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface NutritionBreakdown {
  perServing: NutritionWithAvailability;
  total: NutritionWithAvailability;
  complete: boolean;
  unresolved: string[];
}

export interface CostBreakdown {
  perServing: number;
  total: number;
  complete: boolean;
  unresolved: string[];
}

const EMPTY: Totals = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

function selectedLines(recipe: Recipe, options?: NutritionOptions): SelectedLine[] {
  const optional = options?.includedOptionalIds
    ? new Set(options.includedOptionalIds)
    : null;
  const substitutions = options?.substitutions ?? {};
  const substitutionQuantities = options?.substitutionQuantities ?? {};
  const lines: SelectedLine[] = [];

  for (const ri of recipe.ingredients) {
    if (ri.optional && optional && !optional.has(ri.ingredientId)) continue;
    const effectiveId = substitutions[ri.ingredientId] ?? ri.ingredientId;
    // A validated replacement may carry its own authored amount. Keep the
    // original ingredient id so overrides and reports still identify the line.
    const amount =
      effectiveId !== ri.ingredientId ? substitutionQuantities[ri.ingredientId] : undefined;
    const lineRi = amount ? { ...ri, qty: amount.qty, unit: amount.unit } : ri;
    lines.push({ ri: lineRi, effectiveId, ing: findIngredient(effectiveId) });
  }

  return lines;
}

function confidenceFor(complete: boolean): NutritionConfidence {
  return complete ? "calculated" : "estimated";
}

/**
 * What the resolved lines actually contributed. Coverage, not the numeric
 * total, is what tells a real zero apart from a missing value.
 */
interface NutrientCoverage {
  /** Lines that resolved to edible grams and contributed a number. */
  resolvedLines: number;
  /** Resolved lines whose catalog entry carries a fibre value. */
  fiberLines: number;
}

/**
 * Per-nutrient availability derived from coverage. Macros share one state
 * because every resolved line contributes all four; fibre is tracked on its
 * own because the catalog may simply not carry it for an ingredient.
 */
function availabilityFor(coverage: NutrientCoverage): NutritionAvailability {
  const base: NutrientAvailability =
    coverage.resolvedLines > 0 ? "estimated" : "unavailable";
  return {
    calories: base,
    protein: base,
    carbs: base,
    fat: base,
    fiber: coverage.fiberLines > 0 ? "estimated" : "unavailable",
  };
}

/**
 * True when a nutrient's number is real data (a genuine `0` included).
 * Everything that reads a nutrition number should ask this first; an
 * unavailable nutrient must never be treated as zero. Unknown availability
 * (legacy snapshots without the field) is treated as available so existing
 * behaviour is preserved.
 */
export function isNutrientAvailable(
  availability: NutritionAvailability | undefined,
  nutrient: keyof NutritionAvailability,
): boolean {
  // Missing metadata is NOT availability: a legacy object may hold a fallback
  // zero. Only an explicit `known`/`estimated` state counts as a value.
  const state = availability?.[nutrient];
  return state === "known" || state === "estimated";
}

/**
 * Value for ranking/copy paths that need a plain number. An unavailable
 * nutrient contributes 0 (no credit) rather than a real value, so it can never
 * outrank a genuinely known figure — callers must still surface the unknown
 * state to the user rather than showing this 0 as a measurement.
 */
export function nutrientForRanking(
  nutrition: Nutrition,
  nutrient: keyof NutritionAvailability,
): number {
  if (!isNutrientAvailable(nutrition.availability, nutrient)) return 0;
  const value = nutrition[nutrient];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

// ── Legacy compatibility boundary ───────────────────────────
// Everything above produces explicit availability. Legacy objects (persisted
// history rows, declared catalog metadata, imported rows) predate that field,
// so a numeric fallback `0` in them cannot be read as a measurement. They all
// pass through `normalizeNutrition()` before any display or ranking use.

export type NutrientKey = keyof NutritionAvailability;

/** Where a nutrition object came from, which bounds what may be claimed. */
export type LegacyNutritionOrigin = "declared" | "history" | "remote" | "unknown";

export interface LegacyNutritionEvidence {
  origin: LegacyNutritionOrigin;
  /**
   * Nutrients whose recorded `0` is KNOWN to be a real value. Every other `0`
   * is treated as unavailable, because the number alone cannot distinguish a
   * genuine zero from a coercing fallback (`Number(row.protein_g ?? 0)`).
   */
  genuineZero?: readonly NutrientKey[];
}

/** The shape legacy nutrition objects actually have (fields optional). */
export interface LegacyNutritionInput {
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
  complete?: boolean;
  unresolved?: string[];
  confidence?: NutritionConfidence;
  availability?: NutritionAvailability;
}

const NUTRIENT_KEYS: readonly NutrientKey[] = [
  "calories",
  "protein",
  "carbs",
  "fat",
  "fiber",
];

function finiteOrZero(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function legacyValue(input: LegacyNutritionInput, key: NutrientKey): number | undefined {
  return key === "fiber" ? input.fiber : input[key];
}

/**
 * The single legacy normalization boundary.
 *
 * Rules, applied per nutrient independently:
 *  - explicit availability already present → preserved as-is
 *  - missing / non-finite field                       → unavailable
 *  - positive numeric value                           → estimated
 *  - `0` listed in `evidence.genuineZero`             → estimated (real zero)
 *  - any other `0` (unknown or coerced fallback)      → unavailable
 *
 * Numbers are never rewritten, so historical values survive untouched; only
 * their availability metadata is decided. `fiber` is omitted when unavailable.
 */
export function normalizeNutrition(
  input: LegacyNutritionInput,
  evidence: LegacyNutritionEvidence = { origin: "unknown" },
): NutritionWithAvailability {
  if (input.availability) {
    return {
      calories: finiteOrZero(input.calories),
      protein: finiteOrZero(input.protein),
      carbs: finiteOrZero(input.carbs),
      fat: finiteOrZero(input.fat),
      ...(input.availability.fiber === "unavailable"
        ? {}
        : { fiber: finiteOrZero(input.fiber) }),
      complete: input.complete,
      unresolved: input.unresolved,
      confidence: input.confidence,
      availability: input.availability,
    };
  }

  const genuine = new Set<NutrientKey>(evidence.genuineZero ?? []);
  const availability: NutritionAvailability = {
    calories: "unavailable",
    protein: "unavailable",
    carbs: "unavailable",
    fat: "unavailable",
    fiber: "unavailable",
  };

  for (const key of NUTRIENT_KEYS) {
    const value = legacyValue(input, key);
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      availability[key] = "unavailable";
    } else if (value > 0) {
      availability[key] = "estimated";
    } else {
      availability[key] = genuine.has(key) ? "estimated" : "unavailable";
    }
  }

  return {
    calories: finiteOrZero(input.calories),
    protein: finiteOrZero(input.protein),
    carbs: finiteOrZero(input.carbs),
    fat: finiteOrZero(input.fat),
    ...(availability.fiber === "unavailable" ? {} : { fiber: finiteOrZero(input.fiber) }),
    complete: input.complete,
    unresolved: input.unresolved,
    // Legacy data never claims more than an estimate.
    confidence: "estimated",
    availability,
  };
}

/** Display value for a nutrient: `—` when unavailable, never a stand-in 0. */
export function formatNutrient(
  value: number | undefined,
  state: NutrientAvailability | undefined,
): string {
  if (state !== "known" && state !== "estimated") return "—";
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return String(value);
}

function nutritionFromTotals(
  totals: Totals,
  servings: number,
  unresolved: string[],
  coverage: NutrientCoverage,
): NutritionWithAvailability {
  const complete = unresolved.length === 0;
  return {
    calories: Math.round(totals.kcal / servings),
    protein: Math.round(totals.protein / servings),
    carbs: Math.round(totals.carbs / servings),
    fat: Math.round(totals.fat / servings),
    // A missing fibre datum is not a zero: omit the field entirely.
    ...(coverage.fiberLines > 0
      ? { fiber: Math.round((totals.fiber / servings) * 10) / 10 }
      : {}),
    complete,
    unresolved,
    confidence: confidenceFor(complete),
    availability: availabilityFor(coverage),
  };
}

function totalNutritionFromTotals(
  totals: Totals,
  unresolved: string[],
  coverage: NutrientCoverage,
): NutritionWithAvailability {
  const complete = unresolved.length === 0;
  return {
    calories: Math.round(totals.kcal),
    protein: Math.round(totals.protein),
    carbs: Math.round(totals.carbs),
    fat: Math.round(totals.fat),
    ...(coverage.fiberLines > 0 ? { fiber: Math.round(totals.fiber * 10) / 10 } : {}),
    complete,
    unresolved,
    confidence: confidenceFor(complete),
    availability: availabilityFor(coverage),
  };
}

function safeServings(servings: number): number {
  return Math.max(1, Number.isFinite(servings) ? servings : 2);
}

/**
 * Structured view of the exact per-line grams the nutrition and cost
 * calculations use. This is introspection, not a second calculator: it calls
 * the same `selectedLines`/`resolveGrams` path, so the grams reported here are
 * the grams behind every displayed and calculated value.
 */
export interface ResolvedRecipeLine {
  /** Ingredient id written in the recipe. */
  originalIngredientId: string;
  /** Ingredient id actually used (after substitution). */
  effectiveIngredientId: string;
  /** Catalog entry used, when the ingredient exists. */
  ingredient?: Ingredient;
  /** Edible grams at the requested servings, or null when unresolved. */
  grams: number | null;
  /** Why grams could not be resolved. */
  reason?: string;
  /** Structured cause of the gap — the resolver's own classification. */
  reasonKind?: MissingEvidenceKind;
  /** Conversion source from the gram resolution. */
  gramSource?: string;
  optional: boolean;
}

/** Resolve every selected recipe line to edible grams without summing totals. */
export function resolveRecipeLines(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): ResolvedRecipeLine[] {
  const safe = safeServings(servings);
  const lines: ResolvedRecipeLine[] = [];

  for (const line of selectedLines(recipe, options)) {
    const override =
      options?.gramOverrides?.[line.ri.ingredientId] ??
      options?.gramOverrides?.[line.effectiveId];

    if (!line.ing) {
      lines.push({
        originalIngredientId: line.ri.ingredientId,
        effectiveIngredientId: line.effectiveId,
        grams: null,
        reason: `Unknown ingredient ${line.effectiveId}.`,
        reasonKind: "unknown_ingredient",
        optional: Boolean(line.ri.optional),
      });
      continue;
    }

    if (line.ing.dataStatus === "unavailable") {
      lines.push({
        originalIngredientId: line.ri.ingredientId,
        effectiveIngredientId: line.effectiveId,
        ingredient: line.ing,
        grams: null,
        reason: `No composition data for ${line.ing.name} (${line.ing.id}).`,
        reasonKind: "composition",
        optional: Boolean(line.ri.optional),
      });
      continue;
    }

    const resolution = resolveGrams(line.ri, safe, line.ing, override, recipe.servings);
    lines.push({
      originalIngredientId: line.ri.ingredientId,
      effectiveIngredientId: line.effectiveId,
      ingredient: line.ing,
      grams: resolution.grams,
      reason: resolution.reason,
      ...(resolution.reasonKind ? { reasonKind: resolution.reasonKind } : {}),
      gramSource: resolution.source,
      optional: Boolean(line.ri.optional),
    });
  }

  return lines;
}

/**
 * Full calculation for one recipe at one serving count. `total` is the whole
 * batch; `perServing` divides the same totals. Unresolved lines contribute
 * nothing and are returned so callers can label the result partial.
 */
export function computeNutritionBreakdown(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): NutritionBreakdown {
  const safe = safeServings(servings);
  const totals: Totals = { ...EMPTY };
  const unresolved: string[] = [];
  let resolvedLines = 0;
  let fiberLines = 0;

  for (const line of selectedLines(recipe, options)) {
    if (!line.ing) {
      unresolved.push(line.effectiveId);
      continue;
    }
    // No composition data means no nutrition — never a placeholder zero.
    if (line.ing.dataStatus === "unavailable") {
      unresolved.push(line.ri.ingredientId);
      continue;
    }
    const override =
      options?.gramOverrides?.[line.ri.ingredientId] ??
      options?.gramOverrides?.[line.effectiveId];
    const resolution = resolveGrams(line.ri, safe, line.ing, override, recipe.servings);
    if (resolution.grams === null) {
      unresolved.push(line.ri.ingredientId);
      continue;
    }

    const factor = resolution.grams / 100;
    const n = line.ing.nutritionPer100;
    resolvedLines += 1;
    totals.kcal += n.kcal * factor;
    totals.protein += n.protein * factor;
    totals.carbs += n.carbs * factor;
    totals.fat += n.fat * factor;
    // Only count — and only add — fibre when the catalog carries it. Folding
    // a missing datum in as 0 would make "unknown" indistinguishable from a
    // real zero everywhere downstream.
    if (typeof n.fiber === "number" && Number.isFinite(n.fiber)) {
      fiberLines += 1;
      totals.fiber += n.fiber * factor;
    }
  }

  const coverage: NutrientCoverage = { resolvedLines, fiberLines };

  return {
    perServing: nutritionFromTotals(totals, safe, unresolved, coverage),
    total: totalNutritionFromTotals(totals, unresolved, coverage),
    complete: unresolved.length === 0,
    unresolved,
  };
}

/** Recompute a recipe's per-serving nutrition for a given serving count. */
export function computeNutrition(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): NutritionWithAvailability {
  return computeNutritionBreakdown(recipe, servings, options).perServing;
}

/**
 * Unrounded per-serving protein for eligibility decisions (internal tags,
 * discovery shelves, search credit). Display values stay rounded through
 * `computeNutrition`; eligibility must not turn 19.6 g into 20 g by rounding.
 *
 * `available` is true only when every selected line resolves to protein data,
 * so a partial or missing calculation can never qualify as verified evidence.
 */
export function proteinForEligibility(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): { protein: number; available: boolean } {
  const safe = safeServings(servings);
  let totalProtein = 0;
  let resolvedLines = 0;
  let unresolved = false;
  for (const line of selectedLines(recipe, options)) {
    if (!line.ing || line.ing.dataStatus === "unavailable") {
      unresolved = true;
      continue;
    }
    const override =
      options?.gramOverrides?.[line.ri.ingredientId] ??
      options?.gramOverrides?.[line.effectiveId];
    const resolution = resolveGrams(line.ri, safe, line.ing, override, recipe.servings);
    if (resolution.grams === null) {
      unresolved = true;
      continue;
    }
    totalProtein += (resolution.grams / 100) * line.ing.nutritionPer100.protein;
    resolvedLines += 1;
  }
  return {
    protein: resolvedLines > 0 ? totalProtein / safe : 0,
    available: resolvedLines > 0 && !unresolved,
  };
}

export function computeCostBreakdown(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): CostBreakdown {
  const safe = safeServings(servings);
  const unresolved: string[] = [];
  let total = 0;

  for (const line of selectedLines(recipe, options)) {
    if (!line.ing) {
      unresolved.push(line.effectiveId);
      continue;
    }
    if (line.ing.dataStatus === "unavailable") {
      unresolved.push(line.ri.ingredientId);
      continue;
    }
    const override =
      options?.gramOverrides?.[line.ri.ingredientId] ??
      options?.gramOverrides?.[line.effectiveId];
    const resolution = resolveGrams(line.ri, safe, line.ing, override, recipe.servings);
    if (resolution.grams === null) {
      unresolved.push(line.ri.ingredientId);
      continue;
    }
    total += (resolution.grams / 100) * line.ing.costPer100;
  }

  const roundedTotal = Math.round(total);
  return {
    total: roundedTotal,
    perServing: Math.round(roundedTotal / safe),
    complete: unresolved.length === 0,
    unresolved,
  };
}

/** Total ingredient cost in ₹ for the whole cook (scaled by servings). */
export function computeCost(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): number {
  return computeCostBreakdown(recipe, servings, options).total;
}

/** Per-serving cost. */
export function computeCostPerServing(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): number {
  return computeCostBreakdown(recipe, servings, options).perServing;
}

export interface CookedMealTotals {
  servings: number;
  proteinG: number;
  calories: number;
  cost: number;
  deliveryCompareCost: number;
}

/**
 * The exact payload CookingMode records. One function owns the portion,
 * optional selection, total nutrition and whole-batch cost so the logged
 * values cannot drift from the values shown during cooking.
 */
export function computeCookedMealTotals(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): CookedMealTotals {
  const safe = safeServings(servings);
  const nutrition = computeNutritionBreakdown(recipe, safe, options);
  const cost = computeCostBreakdown(recipe, safe, options);
  return {
    servings: safe,
    proteinG: nutrition.total.protein,
    calories: nutrition.total.calories,
    cost: cost.total,
    deliveryCompareCost: recipe.deliveryCompare.cost,
  };
}
