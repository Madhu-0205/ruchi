/**
 * RUCHI — Phase 1B.4 nutrition engine integration.
 *
 * Connects the existing nutrition engine's calculated output to the Phase 1B.3
 * composition records, provenance and dataset versions.
 *
 * Design:
 *  - The engine remains the single calculator. This module never re-sums a
 *    competing total; it calls `computeNutritionBreakdown` and reports those
 *    numbers as authoritative.
 *  - `resolveRecipeLines` gives the exact grams behind those numbers, so each
 *    line can be traced to composition records.
 *  - Provenance is derived from records only. A legacy `estimated` value can
 *    never become `verified` here.
 *  - A nutrient with no usable record is reported `unavailable`. Its engine
 *    number is still shown (the engine's behaviour is unchanged), but it is
 *    never attributed to a composition source and never treated as zero data.
 *  - `derivedPerServing` is the composition-derived cross-check. It is null
 *    when no usable record exists, so "missing" and "zero" stay distinct.
 */

import { INGREDIENTS } from "@/lib/data/ingredients";
import {
  computeNutritionBreakdown,
  resolveRecipeLines,
  type NutritionBreakdown,
  type NutritionOptions,
} from "@/lib/engine/nutrition";
import type { NutrientAvailability, Nutrition, Recipe } from "@/lib/types";
import { LEGACY_CATALOG_SOURCE, recordsFromLegacyCatalog } from "./nutrition-provenance";
import { validateNutritionRecord } from "./nutrition-validation";
import {
  basisKey,
  getNutrient,
  valuePer100Grams,
  type NutrientId,
  type NutrientUnit,
  type NutritionRecord,
  type NutritionSource,
} from "./nutrition-types";

/** Version id used for the existing, unreviewed catalog values. */
export const LEGACY_NUTRITION_VERSION = "nutrition-v1";

export interface CompositionDataset {
  /** Version ids this dataset knows about, in preference order. */
  versionIds: string[];
  records: readonly NutritionRecord[];
  sources: readonly NutritionSource[];
}

let cachedLegacyDataset: CompositionDataset | null = null;

/**
 * The default composition dataset: the existing catalog expressed as
 * provenance-aware records. Built lazily and cached; every value is honestly
 * `estimated` and `unreviewed`.
 */
export function legacyCompositionDataset(): CompositionDataset {
  if (!cachedLegacyDataset) {
    cachedLegacyDataset = {
      versionIds: [LEGACY_NUTRITION_VERSION],
      records: recordsFromLegacyCatalog(INGREDIENTS, LEGACY_NUTRITION_VERSION),
      sources: [LEGACY_CATALOG_SOURCE],
    };
  }
  return cachedLegacyDataset;
}

/** Engine fields mapped onto stable nutrient ids for tracing. */
const ENGINE_FIELDS = [
  { field: "calories", nutrientId: "energy" },
  { field: "protein", nutrientId: "protein" },
  { field: "carbs", nutrientId: "carbohydrate" },
  { field: "fat", nutrientId: "fat" },
  { field: "fiber", nutrientId: "fiber" },
] as const;

export type TraceStatus = "verified" | "estimated" | "mixed" | "unavailable";

export interface CompositionTraceLine {
  originalIngredientId: string;
  effectiveIngredientId: string;
  grams: number | null;
  optional: boolean;
  provenance: "available" | "partial" | "unavailable";
  reason?: string;
  /** `nutrientId@version` keys of the records matched for this line. */
  recordKeys: string[];
}

export interface NutrientProvenance {
  nutrientId: NutrientId;
  unit: NutrientUnit;
  /** Engine value per serving (unchanged engine output). */
  calculatedPerServing: number | null;
  /** Composition-derived per-serving value; null when nothing is traceable. */
  derivedPerServing: number | null;
  status: TraceStatus;
  /**
   * Record-grade availability for this nutrient: `known` only for verified
   * records, `estimated` for estimate-grade or partial coverage, `unavailable`
   * when nothing was traceable. Never a numeric fallback.
   */
  availability: NutrientAvailability;
  /** True when every contributing line had a usable record. */
  complete: boolean;
  sourceIds: string[];
  versionIds: string[];
  /** Ingredient ids on this recipe that had no usable record. */
  missingFromLines: string[];
  reasons: string[];
  /** null when nothing is traceable or the engine produced no number. */
  matchesEngine: boolean | null;
}

export interface TracedNutrition extends NutritionBreakdown {
  lines: CompositionTraceLine[];
  nutrients: NutrientProvenance[];
  versionIds: string[];
  sourceIds: string[];
  /** Validation problems found on candidate records (they were not trusted). */
  recordIssues: string[];
}

export interface TraceOptions extends NutritionOptions {
  /** Override the composition dataset (defaults to the legacy catalog). */
  dataset?: CompositionDataset;
  /** Explicit densities for per-100 ml records, keyed by ingredient id. */
  densityGramsPerMl?: Readonly<Record<string, number>>;
}

/**
 * Rounding tolerance when cross-checking a derived value against the engine.
 * The engine rounds calories/protein/carbs/fat to whole numbers and fiber to
 * one decimal.
 */
const ENGINE_ROUNDING_TOLERANCE = 0.6;

/** Map a record-grade trace status onto per-nutrient availability. */
function traceAvailability(status: TraceStatus): NutrientAvailability {
  if (status === "verified") return "known";
  if (status === "unavailable") return "unavailable";
  return "estimated";
}

function engineValuePerServing(nutrition: Nutrition, field: (typeof ENGINE_FIELDS)[number]["field"]): number | null {
  const value = nutrition[field];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function basisPreference(record: NutritionRecord): number {
  if (record.basis?.kind === "per_100_g") return 0;
  if (record.basis?.kind === "per_serving") return 1;
  if (record.basis?.kind === "per_100_ml") return 2;
  return 3;
}

/**
 * Resolve a recipe's calculated nutrition together with per-nutrient
 * provenance. Totals are the engine's own output, untouched.
 */
export function traceRecipeNutrition(
  recipe: Recipe,
  servings: number,
  options: TraceOptions = {},
): TracedNutrition {
  const safeServings = Math.max(1, Number.isFinite(servings) ? servings : 2);
  const breakdown = computeNutritionBreakdown(recipe, safeServings, options);
  const lineResults = resolveRecipeLines(recipe, safeServings, options);
  const dataset = options.dataset ?? legacyCompositionDataset();

  // Index usable records by food + nutrient. Invalid records are excluded and
  // reported, never trusted.
  const index = new Map<string, NutritionRecord[]>();
  const recordIssues = new Set<string>();
  for (const record of dataset.records) {
    const issues = validateNutritionRecord(record);
    const errors = issues.filter((i) => i.severity === "error");
    if (errors.length > 0) {
      recordIssues.add(
        `${record.foodId}/${record.nutrientId}: ${errors.map((e) => e.code).join(",")}`,
      );
      continue;
    }
    const key = `${record.foodId}|${record.nutrientId}`;
    const list = index.get(key) ?? [];
    list.push(record);
    index.set(key, list);
  }

  const lines: CompositionTraceLine[] = [];
  const recordKeys: string[] = [];

  // Accumulators per nutrient.
  const accumulators = new Map<
    NutrientId,
    {
      statuses: Set<"verified" | "estimated">;
      sources: Set<string>;
      versions: Set<string>;
      missing: Set<string>;
      reasons: string[];
      derivedTotal: number;
      usableLines: number;
      contributingLines: number;
    }
  >();

  for (const field of ENGINE_FIELDS) {
    accumulators.set(field.nutrientId, {
      statuses: new Set(),
      sources: new Set(),
      versions: new Set(),
      missing: new Set(),
      reasons: [],
      derivedTotal: 0,
      usableLines: 0,
      contributingLines: 0,
    });
  }

  for (const line of lineResults) {
    const lineRecordKeys: string[] = [];

    if (!line.ingredient || line.grams === null) {
      lines.push({
        originalIngredientId: line.originalIngredientId,
        effectiveIngredientId: line.effectiveIngredientId,
        grams: line.grams,
        optional: line.optional,
        provenance: "unavailable",
        reason: line.reason ?? "No edible grams could be resolved for this line.",
        recordKeys: [],
      });
      for (const field of ENGINE_FIELDS) {
        const acc = accumulators.get(field.nutrientId)!;
        acc.missing.add(line.originalIngredientId);
      }
      continue;
    }

    // Only nutrients this ingredient actually contributes need traceability.
    // A nutrient the catalog reports as absent (e.g. fibre in egg) is not a
    // missing record, so it must not make every line look partial.
    const applicableFields = ENGINE_FIELDS.filter((field) => {
      const values = line.ingredient!.nutritionPer100;
      const raw =
        field.field === "calories" ? values.kcal : values[field.field as "protein" | "carbs" | "fat" | "fiber"];
      return typeof raw === "number" && raw > 0;
    });

    let usableForLine = 0;

    for (const field of ENGINE_FIELDS) {
      const acc = accumulators.get(field.nutrientId)!;
      if (line.grams <= 0) continue; // a zero-gram line contributes nothing
      acc.contributingLines += 1;

      const candidates = (index.get(`${line.effectiveIngredientId}|${field.nutrientId}`) ?? [])
        .slice()
        .sort((a, b) => {
          const basisDiff = basisPreference(a) - basisPreference(b);
          if (basisDiff !== 0) return basisDiff;
          const aVersion = dataset.versionIds.indexOf(a.version);
          const bVersion = dataset.versionIds.indexOf(b.version);
          const aRank = aVersion === -1 ? Number.MAX_SAFE_INTEGER : aVersion;
          const bRank = bVersion === -1 ? Number.MAX_SAFE_INTEGER : bVersion;
          if (aRank !== bRank) return aRank - bRank;
          return basisKey(a.basis).localeCompare(basisKey(b.basis));
        });

      const record = candidates[0];
      if (!record) {
        acc.missing.add(line.effectiveIngredientId);
        continue;
      }

      if (record.amount.status === "unknown" || record.amount.status === "not_applicable") {
        acc.missing.add(line.effectiveIngredientId);
        acc.reasons.push(
          `${line.effectiveIngredientId}/${field.nutrientId} is ${record.amount.status}; no value is available.`,
        );
        continue;
      }

      const perHundred = valuePer100Grams(record.amount.value, record.basis, {
        densityGramsPerMl: options.densityGramsPerMl?.[line.effectiveIngredientId],
      });

      if (perHundred.outcome !== "resolved") {
        acc.missing.add(line.effectiveIngredientId);
        acc.reasons.push(`${line.effectiveIngredientId}/${field.nutrientId}: ${perHundred.reason}`);
        continue;
      }

      acc.statuses.add(record.amount.status);
      if (record.sourceId) acc.sources.add(record.sourceId);
      acc.versions.add(record.version);
      acc.derivedTotal += (perHundred.value * line.grams) / 100;
      acc.usableLines += 1;
      usableForLine += 1;

      const key = `${field.nutrientId}@${record.version}`;
      lineRecordKeys.push(key);
      recordKeys.push(key);
    }

    lines.push({
      originalIngredientId: line.originalIngredientId,
      effectiveIngredientId: line.effectiveIngredientId,
      grams: line.grams,
      optional: line.optional,
      provenance:
        usableForLine === 0
          ? "unavailable"
          : usableForLine < applicableFields.length
            ? "partial"
            : "available",
      reason: usableForLine === 0 ? "No usable composition records for this line." : undefined,
      recordKeys: lineRecordKeys,
    });
  }

  const nutrients: NutrientProvenance[] = ENGINE_FIELDS.map((field) => {
    const acc = accumulators.get(field.nutrientId)!;
    const definition = getNutrient(field.nutrientId)!;
    const calculatedPerServing = engineValuePerServing(breakdown.perServing, field.field);

    const hasEstimated = acc.statuses.has("estimated");
    const hasVerified = acc.statuses.has("verified");
    const complete = acc.usableLines > 0 && acc.missing.size === 0;

    let status: TraceStatus;
    if (acc.usableLines === 0) status = "unavailable";
    else if (hasEstimated && hasVerified) status = "mixed";
    else if (hasVerified) status = complete ? "verified" : "mixed";
    else status = complete ? "estimated" : "mixed";

    const derivedPerServing =
      acc.usableLines > 0 ? acc.derivedTotal / safeServings : null;

    const matchesEngine =
      derivedPerServing !== null && calculatedPerServing !== null
        ? Math.abs(derivedPerServing - calculatedPerServing) <= ENGINE_ROUNDING_TOLERANCE
        : null;

    return {
      nutrientId: field.nutrientId,
      unit: definition.unit,
      calculatedPerServing,
      derivedPerServing,
      status,
      availability: traceAvailability(status),
      complete,
      sourceIds: [...acc.sources].sort(),
      versionIds: [...acc.versions].sort(),
      missingFromLines: [...acc.missing].sort(),
      reasons: [...new Set(acc.reasons)],
      matchesEngine,
    };
  });

  return {
    ...breakdown,
    lines,
    nutrients,
    versionIds: [...new Set(nutrients.flatMap((n) => n.versionIds))].sort(),
    sourceIds: [...new Set(nutrients.flatMap((n) => n.sourceIds))].sort(),
    recordIssues: [...recordIssues].sort(),
  };
}

/**
 * Overall provenance label for a traced result.
 *
 * Only nutrients that actually matter for this recipe are considered: those
 * the engine reports above zero, or those with a composition-derived value.
 * A nutrient the engine reports as 0 with no record (e.g. fibre in an egg
 * recipe) must not block a genuine `verified` result, and a nutrient with no
 * traceable value never counts as verified.
 */
export function traceConfidence(trace: TracedNutrition): TraceStatus {
  const relevant = trace.nutrients.filter(
    (n) => (n.calculatedPerServing ?? 0) > 0 || n.derivedPerServing !== null,
  );
  if (relevant.length === 0) return "unavailable";
  const statuses = relevant.map((n) => n.status);
  if (statuses.every((s) => s === "unavailable")) return "unavailable";
  if (statuses.every((s) => s === "verified")) return "verified";
  if (statuses.every((s) => s === "estimated")) return "estimated";
  // Any mixture (verified + estimated, or anything partially traceable) is
  // deliberately reported as mixed rather than rounded up to a stronger label.
  return "mixed";
}
