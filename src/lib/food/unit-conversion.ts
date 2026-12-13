/**
 * RUCHI — Phase 1B.2 pure unit conversion.
 *
 * Mathematical conversions only. No ingredient knowledge lives here, so
 * mass and volume factors are exact and independently testable.
 *
 * Volume is NOT converted to mass here. Volume→mass needs an explicit
 * ingredient density and is handled by `measurement-resolver.ts`.
 */

import type { MassUnit, VolumeUnit } from "./measurement-types";

/** 1 kilogram = 1000 grams. */
export const GRAMS_PER_KG = 1000;
/** 1 milligram = 0.001 grams. */
export const GRAMS_PER_MG = 0.001;
/** 1 litre = 1000 millilitres. */
export const ML_PER_L = 1000;
/**
 * Metric spoon standards: 1 teaspoon = 5 ml, 1 tablespoon = 15 ml.
 * These are vessel definitions, not food weights: a tablespoon of oil and a
 * tablespoon of chopped vegetables still need a density to become grams.
 */
export const ML_PER_TSP = 5;
export const ML_PER_TBSP = 15;
/** 1 millilitre = 1 millilitre (identity, kept explicit for completeness). */
export const ML_PER_ML = 1;

/** True for a quantity the conversion layer accepts. */
export function isValidQuantity(quantity: number): boolean {
  return typeof quantity === "number" && Number.isFinite(quantity) && quantity >= 0;
}

/** Convert a mass amount to grams. Caller must validate the quantity. */
export function massToGrams(quantity: number, unit: MassUnit): number {
  switch (unit) {
    case "kg":
      return quantity * GRAMS_PER_KG;
    case "mg":
      return quantity * GRAMS_PER_MG;
    case "g":
      return quantity;
  }
}

/**
 * Convert a volume amount to millilitres. Caller must validate the quantity.
 * Cup/katori/glass are excluded: their capacity must be supplied explicitly.
 */
export function volumeToMillilitres(
  quantity: number,
  unit: Exclude<VolumeUnit, "cup" | "katori" | "glass">,
): number {
  switch (unit) {
    case "l":
      return quantity * ML_PER_L;
    case "tsp":
      return quantity * ML_PER_TSP;
    case "tbsp":
      return quantity * ML_PER_TBSP;
    case "ml":
      return quantity * ML_PER_ML;
  }
}

/** Round converted grams to a stable 0.001 g so results are reproducible. */
export function roundGrams(grams: number): number {
  return Math.round(grams * 1000) / 1000;
}
