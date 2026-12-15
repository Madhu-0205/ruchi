/**
 * RUCHI — Phase 1B.2 measurement resolver.
 *
 * The single authoritative path from a measurement request to edible grams.
 *
 * Determinism rules:
 *  - Mass units convert exactly (mg/g/kg).
 *  - ml/l convert to millilitres. tsp/tbsp use the metric spoon definitions.
 *  - cup/katori/glass need an explicit capacity, supplied by the caller or a
 *    catalog entry. There is no implicit cup size.
 *  - Volume→mass needs an ingredient-specific density with provenance.
 *  - piece/clove/packet need an ingredient-specific piece mass with provenance.
 *  - Missing evidence returns `unresolved`; nothing falls back to 1 gram.
 *
 * Integration boundary: the recipe engine still calls `resolveGrams` in
 * `src/lib/engine/units.ts`. Phase 1B.2 does not rewire it, so existing
 * nutrition output is untouched. Phase 1B.4 is where the engine adopts this
 * resolver (see the Phase 1B.2 implementation report).
 */

import { INGREDIENTS } from "@/lib/data/ingredients";
import type { Ingredient } from "@/lib/types";
import { findEdiblePortionRecord, resolveEdiblePortion, type EdiblePortionRecord } from "./edible-portion";
import type {
  DensityEntry,
  HouseholdCapacityEntry,
  Measurement,
  MeasurementCatalog,
  MeasurementConfidence,
  MeasurementResult,
  MeasurementSource,
  MeasurementUnit,
  PieceMassEntry,
  PieceSize,
  PreparationState,
} from "./measurement-types";
import { allEvidencePieceMasses } from "./measurement-evidence";
import {
  GRAMS_PER_KG,
  GRAMS_PER_MG,
  ML_PER_TBSP,
  ML_PER_TSP,
  isValidQuantity,
  massToGrams,
  roundGrams,
  volumeToMillilitres,
} from "./unit-conversion";

const MASS_UNITS: readonly MeasurementUnit[] = ["mg", "g", "kg"];
const DIRECT_VOLUME_UNITS: readonly MeasurementUnit[] = ["ml", "l", "tsp", "tbsp"];
const CAPACITY_VOLUME_UNITS: readonly MeasurementUnit[] = ["cup", "katori", "glass"];
const PIECE_UNITS: readonly MeasurementUnit[] = ["piece", "clove", "packet"];
const PREPARATION_STATES: readonly PreparationState[] = [
  "raw",
  "cooked",
  "peeled",
  "unpeeled",
  "drained",
  "chopped",
];
const PIECE_SIZES: readonly PieceSize[] = ["small", "medium", "large"];

/** Source used for exact SI mass conversions. */
const SI_MASS_SOURCE: MeasurementSource = {
  name: "SI mass conversion",
  reference: "1 kg = 1000 g; 1 g = 1000 mg",
  version: "1",
};

/** An empty catalog: every ingredient-dependent conversion is unresolved. */
export const EMPTY_MEASUREMENT_CATALOG: MeasurementCatalog = {
  densities: [],
  pieceMasses: [],
  householdCapacities: [],
  ediblePortions: [],
};

/**
 * Build a measurement catalog from the existing ingredient catalog.
 *
 * Verified `pieceMass` entries keep their provenance. Legacy `avgPieceG`
 * values are carried as `estimated` (unverified), never as verified.
 * Densities and edible portions are intentionally empty: the project has no
 * approved source for them yet (Phase 1B.3 covers source approval).
 */
export function createMeasurementCatalog(
  ingredients: readonly Ingredient[],
): MeasurementCatalog {
  const pieceMasses: PieceMassEntry[] = [];
  for (const ingredient of ingredients) {
    if (ingredient.pieceMass) {
      const unit = ingredient.pieceMass.unit ?? "piece";
      pieceMasses.push({
        ingredientId: ingredient.id,
        grams: ingredient.pieceMass.grams,
        unit,
        source: { name: ingredient.pieceMass.source },
        confidence: ingredient.pieceMass.confidence,
      });
      // A clove or packet entry does not answer a plain piece request; the
      // legacy piece mass still does.
      if (unit !== "piece" && ingredient.avgPieceG && ingredient.avgPieceG > 0) {
        pieceMasses.push({
          ingredientId: ingredient.id,
          grams: ingredient.avgPieceG,
          unit: "piece",
          source: { name: "RUCHI catalog avgPieceG (legacy, unverified)" },
          confidence: "estimated",
        });
      }
    } else if (ingredient.avgPieceG && ingredient.avgPieceG > 0) {
      pieceMasses.push({
        ingredientId: ingredient.id,
        grams: ingredient.avgPieceG,
        unit: "piece",
        source: { name: "RUCHI catalog avgPieceG (legacy, unverified)" },
        confidence: "estimated",
      });
    }
  }
  // Phase 1B.6.1: append sourced, size-specific evidence. Size-specific
  // entries never answer an unspecified count request (see pickPieceMass), so
  // this cannot silently change a conversion the catalog never supported.
  const knownIds = new Set(ingredients.map((ingredient) => ingredient.id));
  for (const entry of allEvidencePieceMasses()) {
    if (!knownIds.has(entry.ingredientId)) continue;
    const duplicate = pieceMasses.some(
      (existing) =>
        existing.ingredientId === entry.ingredientId &&
        (existing.unit ?? "piece") === (entry.unit ?? "piece") &&
        existing.size === entry.size &&
        existing.preparation === entry.preparation,
    );
    if (!duplicate) pieceMasses.push(entry);
  }

  // Only catalogued densities are usable. The catalog currently has exactly
  // one (water, from its SI definition); everything else stays unresolved
  // until a sourced density is added — a teaspoon is not 5 g.
  const densities: DensityEntry[] = [];
  for (const ingredient of ingredients) {
    if (!ingredient.density) continue;
    densities.push({
      ingredientId: ingredient.id,
      gramsPerMl: ingredient.density.gramsPerMl,
      source: { name: ingredient.density.source },
      confidence: ingredient.density.confidence,
    });
  }

  return {
    densities,
    pieceMasses,
    householdCapacities: [],
    ediblePortions: [],
  };
}

/** Default catalog built from the live ingredient catalog. */
export const DEFAULT_MEASUREMENT_CATALOG: MeasurementCatalog =
  createMeasurementCatalog(INGREDIENTS);

function confidenceOutcome(confidence: MeasurementConfidence): MeasurementResult["outcome"] {
  if (confidence === "verified") return "resolved";
  if (confidence === "estimated") return "estimated";
  return "unresolved";
}

function pickDensity(
  catalog: MeasurementCatalog,
  ingredientId: string,
  preparation?: PreparationState,
): DensityEntry | undefined {
  const forIngredient = catalog.densities.filter((d) => d.ingredientId === ingredientId);
  if (forIngredient.length === 0) return undefined;
  if (preparation !== undefined) {
    const exact = forIngredient.find((d) => d.preparation === preparation);
    if (exact) return exact;
    // Do not borrow raw density for a cooked request (or vice versa).
    return forIngredient.find((d) => d.preparation === undefined);
  }
  return forIngredient.find((d) => d.preparation === undefined) ?? forIngredient[0];
}

function pickPieceMass(
  catalog: MeasurementCatalog,
  ingredientId: string,
  unit: MeasurementUnit,
  size?: PieceSize,
  preparation?: PreparationState,
): PieceMassEntry | undefined {
  const wantedUnit = unit === "clove" || unit === "packet" ? unit : "piece";
  const forIngredient = catalog.pieceMasses.filter(
    (p) => p.ingredientId === ingredientId && (p.unit ?? "piece") === wantedUnit,
  );
  if (forIngredient.length === 0) return undefined;

  // Deterministic pipelining: prefer exact size, then unspecified size.
  // An explicit size uses size-specific evidence when it exists; otherwise it
  // falls back to the unspecified catalog value. An unspecified request never
  // borrows a size-specific value.
  const sized = size !== undefined ? forIngredient.filter((p) => p.size === size) : [];
  const pool = sized.length > 0 ? sized : forIngredient.filter((p) => p.size === undefined);
  if (pool.length === 0) return undefined;

  if (preparation !== undefined) {
    return pool.find((p) => p.preparation === preparation) ?? pool.find((p) => p.preparation === undefined);
  }
  return pool.find((p) => p.preparation === undefined) ?? pool[0];
}

function pickCapacity(
  catalog: MeasurementCatalog,
  unit: MeasurementUnit,
  capacityMl?: number,
): { millilitres: number; source: MeasurementSource; confidence: MeasurementConfidence } | undefined {
  if (capacityMl !== undefined) {
    if (!Number.isFinite(capacityMl) || capacityMl <= 0) return undefined;
    return {
      millilitres: capacityMl,
      source: { name: "Caller-supplied household capacity" },
      confidence: "verified",
    };
  }
  const entry: HouseholdCapacityEntry | undefined = catalog.householdCapacities.find(
    (c) => c.unit === unit,
  );
  if (!entry) return undefined;
  if (!Number.isFinite(entry.millilitres) || entry.millilitres <= 0) return undefined;
  return { millilitres: entry.millilitres, source: entry.source, confidence: entry.confidence };
}

/**
 * Resolve a measurement to edible grams.
 *
 * @param measurement The request (quantity, unit, optional ingredient context).
 * @param catalog Evidence catalog. Defaults to the live catalog-derived set.
 */
export function resolveMeasurement(
  measurement: Measurement,
  catalog: MeasurementCatalog = DEFAULT_MEASUREMENT_CATALOG,
): MeasurementResult {
  const { quantity, unit } = measurement;

  if (!isValidQuantity(quantity)) {
    return {
      outcome: "invalid_input",
      reason: "Quantity must be a finite, non-negative number.",
    };
  }

  if (measurement.preparation !== undefined && !PREPARATION_STATES.includes(measurement.preparation)) {
    return { outcome: "invalid_input", reason: `Unknown preparation state: ${String(measurement.preparation)}` };
  }

  if (measurement.size !== undefined && !PIECE_SIZES.includes(measurement.size)) {
    return { outcome: "invalid_input", reason: `Unknown piece size: ${String(measurement.size)}` };
  }

  let grams: number;
  let source: string;
  let confidence: MeasurementConfidence;

  if (MASS_UNITS.includes(unit)) {
    grams = roundGrams(massToGrams(quantity, unit as "mg" | "g" | "kg"));
    source = SI_MASS_SOURCE.name;
    confidence = "verified";
  } else if (DIRECT_VOLUME_UNITS.includes(unit)) {
    const millilitres = volumeToMillilitres(
      quantity,
      unit as "ml" | "l" | "tsp" | "tbsp",
    );
    const density = measurement.ingredientId
      ? pickDensity(catalog, measurement.ingredientId, measurement.preparation)
      : undefined;
    if (!density) {
      return {
        outcome: "unresolved",
        reasonKind: "density",
        reason: measurement.ingredientId
          ? `No density evidence for ${measurement.ingredientId}${measurement.preparation ? ` (${measurement.preparation})` : ""}; millilitres are not grams.`
          : "Volume needs an ingredient with density evidence to become grams.",
      };
    }
    grams = roundGrams(millilitres * density.gramsPerMl);
    source = `${density.source.name} (${density.gramsPerMl} g/ml)`;
    confidence = density.confidence;
  } else if (CAPACITY_VOLUME_UNITS.includes(unit)) {
    if (!measurement.ingredientId) {
      return {
        outcome: "unresolved",
        reasonKind: "density",
        reason: "A household measure needs an ingredient with density evidence.",
      };
    }
    const capacity = pickCapacity(catalog, unit, measurement.capacityMl);
    if (!capacity) {
      return {
        outcome: "unresolved",
        reasonKind: "capacity",
        reason: `No explicit capacity for ${unit}; household capacities vary. Supply capacityMl or a catalog entry.`,
      };
    }
    const density = pickDensity(catalog, measurement.ingredientId, measurement.preparation);
    if (!density) {
      return {
        outcome: "unresolved",
        reasonKind: "density",
        reason: `No density evidence for ${measurement.ingredientId}${measurement.preparation ? ` (${measurement.preparation})` : ""}; a ${unit} is not a weight.`,
      };
    }
    grams = roundGrams(quantity * capacity.millilitres * density.gramsPerMl);
    source = `${capacity.source.name} (${capacity.millilitres} ml) × ${density.source.name} (${density.gramsPerMl} g/ml)`;
    confidence =
      capacity.confidence === "verified" && density.confidence === "verified"
        ? "verified"
        : capacity.confidence === "unknown" || density.confidence === "unknown"
          ? "unknown"
          : "estimated";
  } else if (PIECE_UNITS.includes(unit)) {
    if (!measurement.ingredientId) {
      return {
        outcome: "unresolved",
        reasonKind: "piece_mass",
        reason: "A piece measure needs an ingredient with a piece mass.",
      };
    }
    const entry = pickPieceMass(
      catalog,
      measurement.ingredientId,
      unit,
      measurement.size,
      measurement.preparation,
    );
    if (!entry) {
      return {
        outcome: "unresolved",
        reasonKind: "piece_mass",
        reason: `No piece-mass evidence for ${measurement.ingredientId}${measurement.size ? ` (${measurement.size})` : ""}.`,
      };
    }
    grams = roundGrams(quantity * entry.grams);
    source = `${entry.source.name} (${entry.grams} g/${entry.unit ?? "piece"})`;
    confidence = entry.confidence;
  } else {
    return { outcome: "invalid_input", reason: `Unsupported unit: ${String(unit)}` };
  }

  const baseOutcome = confidenceOutcome(confidence);
  if (baseOutcome === "unresolved") {
    return {
      outcome: "unresolved",
      reasonKind: "conversion",
      reason: "Conversion evidence has unknown confidence.",
      source,
    };
  }

  let outcome = baseOutcome;

  if (measurement.applyEdiblePortion) {
    if (!measurement.ingredientId) {
      return {
        outcome: "unresolved",
        reasonKind: "conversion",
        reason: "Edible portion needs an ingredient.",
      };
    }
    const record: EdiblePortionRecord | undefined = findEdiblePortionRecord(
      catalog.ediblePortions,
      measurement.ingredientId,
      measurement.preparation,
    );
    const edible = resolveEdiblePortion(record, grams);
    if (edible.outcome === "unresolved" || edible.outcome === "invalid_input") {
      return { outcome: edible.outcome, reason: edible.reason, source, confidence };
    }
    if (edible.edibleWeightG === undefined) {
      return {
        outcome: "unresolved",
        reasonKind: "conversion",
        reason: "Edible portion produced no weight.",
        source,
        confidence,
      };
    }
    grams = edible.edibleWeightG;
    source = `${source}; edible portion ${edible.source ?? ""}`.trim();
    if (edible.outcome === "estimated") {
      outcome = "estimated";
      confidence = "estimated";
    }
  }

  return { outcome, grams, source, confidence };
}

/** Convenience helper: resolved grams or null, for cautious callers. */
export function resolveMeasurementGrams(
  measurement: Measurement,
  catalog: MeasurementCatalog = DEFAULT_MEASUREMENT_CATALOG,
): number | null {
  const result = resolveMeasurement(measurement, catalog);
  return result.outcome === "resolved" || result.outcome === "estimated"
    ? (result.grams ?? null)
    : null;
}

/** Re-exported constants so downstream code does not duplicate unit factors. */
export const MEASUREMENT_UNIT_FACTORS = {
  gramsPerKg: GRAMS_PER_KG,
  gramsPerMg: GRAMS_PER_MG,
  millilitresPerTsp: ML_PER_TSP,
  millilitresPerTbsp: ML_PER_TBSP,
} as const;
