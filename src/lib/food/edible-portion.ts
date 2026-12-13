/**
 * RUCHI — Phase 1B.2 edible portion model.
 *
 * Edible portion is modelled independently from identity and from unit
 * conversion: a purchased banana is heavier than the banana you eat.
 *
 * Rules:
 *  - No hardcoded assumed percentage. Edible fraction must come from a
 *    traceable record with provenance.
 *  - If no record exists, the result is `unresolved`, never a guess.
 *  - Invalid fractions (< 0, 0, > 1) are rejected as `invalid_input`.
 *  - Edible weight can never exceed the purchased weight.
 */

import type {
  MeasurementConfidence,
  MeasurementOutcome,
  MeasurementSource,
  PreparationState,
} from "./measurement-types";
import { roundGrams } from "./unit-conversion";

/** A traceable edible-portion record for one ingredient. */
export interface EdiblePortionRecord {
  ingredientId: string;
  preparation?: PreparationState;
  /**
   * Percentage of purchased weight that is edible, expressed as a fraction
   * in (0, 1]. Optional when an absolute edible weight is known instead.
   */
  edibleFraction?: number;
  /** Absolute edible weight for a typical purchased item, when known. */
  edibleWeightG?: number;
  /** Typical purchased (as-bought) weight this record refers to. */
  purchasedWeightG?: number;
  source: MeasurementSource;
  confidence: MeasurementConfidence;
}

/** Edible-portion resolution result. */
export interface EdiblePortionResult {
  outcome: MeasurementOutcome;
  purchasedWeightG?: number;
  edibleWeightG?: number;
  /** Purchased weight minus edible weight, when both are known. */
  wasteG?: number;
  edibleFraction?: number;
  source?: string;
  confidence?: MeasurementConfidence;
  reason?: string;
}

/** True when a fraction is a valid edible portion in (0, 1]. */
export function isValidEdibleFraction(fraction: number): boolean {
  return typeof fraction === "number" && Number.isFinite(fraction) && fraction > 0 && fraction <= 1;
}

/** Pick the edible-portion record matching an ingredient and preparation. */
export function findEdiblePortionRecord(
  records: readonly EdiblePortionRecord[],
  ingredientId: string,
  preparation?: PreparationState,
): EdiblePortionRecord | undefined {
  const forIngredient = records.filter((r) => r.ingredientId === ingredientId);
  if (forIngredient.length === 0) return undefined;
  if (preparation !== undefined) {
    const exact = forIngredient.find((r) => r.preparation === preparation);
    if (exact) return exact;
    // A preparation-specific request must not silently borrow another
    // preparation's record (raw data is not cooked data). Only an
    // unspecified record may be used as a general fallback.
    return forIngredient.find((r) => r.preparation === undefined);
  }
  return forIngredient.find((r) => r.preparation === undefined) ?? forIngredient[0];
}

/**
 * Resolve purchased weight to edible weight.
 *
 * @param record Edible-portion evidence, or undefined when none exists.
 * @param purchasedWeightG Optional purchased weight override for this request.
 */
export function resolveEdiblePortion(
  record: EdiblePortionRecord | undefined,
  purchasedWeightG?: number,
): EdiblePortionResult {
  if (!record) {
    return { outcome: "unresolved", reason: "No edible-portion evidence for this ingredient." };
  }

  const purchased =
    purchasedWeightG !== undefined ? purchasedWeightG : record.purchasedWeightG;

  if (purchased !== undefined) {
    if (typeof purchased !== "number" || !Number.isFinite(purchased) || purchased < 0) {
      return { outcome: "invalid_input", reason: "Purchased weight must be a finite, non-negative number." };
    }
  }

  const outcome: MeasurementOutcome =
    record.confidence === "verified" ? "resolved" : record.confidence === "estimated" ? "estimated" : "unresolved";

  if (record.edibleFraction !== undefined) {
    if (!isValidEdibleFraction(record.edibleFraction)) {
      return {
        outcome: "invalid_input",
        reason: "Edible fraction must be greater than 0 and at most 1.",
      };
    }
    if (purchased === undefined) {
      return {
        outcome: "unresolved",
        reason: "An edible fraction needs a purchased weight to apply to.",
      };
    }
    const edible = roundGrams(purchased * record.edibleFraction);
    return {
      outcome: outcome === "unresolved" ? "unresolved" : outcome,
      purchasedWeightG: purchased,
      edibleWeightG: edible,
      wasteG: roundGrams(purchased - edible),
      edibleFraction: record.edibleFraction,
      source: record.source.name,
      confidence: record.confidence,
      reason: outcome === "unresolved" ? "Edible-portion confidence is unknown." : undefined,
    };
  }

  if (record.edibleWeightG !== undefined) {
    if (!Number.isFinite(record.edibleWeightG) || record.edibleWeightG < 0) {
      return { outcome: "invalid_input", reason: "Edible weight must be a finite, non-negative number." };
    }
    if (purchased !== undefined && record.edibleWeightG > purchased) {
      return {
        outcome: "invalid_input",
        reason: "Edible weight cannot exceed purchased weight.",
      };
    }
    return {
      outcome: outcome === "unresolved" ? "unresolved" : outcome,
      purchasedWeightG: purchased,
      edibleWeightG: roundGrams(record.edibleWeightG),
      wasteG: purchased !== undefined ? roundGrams(purchased - record.edibleWeightG) : undefined,
      source: record.source.name,
      confidence: record.confidence,
      reason: outcome === "unresolved" ? "Edible-portion confidence is unknown." : undefined,
    };
  }

  return { outcome: "unresolved", reason: "Edible-portion record has no usable value." };
}
