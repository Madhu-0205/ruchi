/**
 * RUCHI — Phase 1B.2 measurement types.
 *
 * A strongly-typed, deterministic vocabulary for mass, volume, count and
 * Indian household measures. This module is deliberately independent of the
 * legacy `Unit` union used by recipes: Phase 1B.2 builds and tests the
 * measurement foundation, and Phase 1B.4 decides how the recipe engine
 * consumes it (see the integration boundary in the Phase 1B.2 report).
 *
 * Core rule: a measurement is either resolved from explicit evidence or it
 * stays unresolved. There is no hidden default density and no 1 gram
 * fallback.
 */

/** Units the measurement layer understands. */
export type MeasurementUnit =
  | "mg"
  | "g"
  | "kg"
  | "ml"
  | "l"
  | "tsp"
  | "tbsp"
  | "cup"
  | "piece"
  | "clove"
  | "packet"
  | "katori"
  | "glass";

/** Mass units. */
export type MassUnit = "mg" | "g" | "kg";
/** Volume units (all resolve to millilitres, then need a density for grams). */
export type VolumeUnit = "ml" | "l" | "tsp" | "tbsp" | "cup" | "katori" | "glass";
/** Household/count units that resolve through an explicit piece mass. */
export type PieceUnit = "piece" | "clove" | "packet";

/** How much trust a value carries. Never present an estimate as verified. */
export type MeasurementConfidence = "verified" | "estimated" | "unknown";

/**
 * Why a line has no evidence. Shared vocabulary between the measurement
 * resolver, the nutrition engine and the UI, so a partial-data explanation
 * can name the ACTUAL missing input instead of guessing. Never more specific
 * than what the resolver actually checked.
 */
export type MissingEvidenceKind =
  /** Volume (tsp/tbsp/ml/cup…) with no sourced density for the ingredient. */
  | "density"
  /** cup/katori/glass with no explicit capacity. */
  | "capacity"
  /** piece/clove/packet with no sourced piece mass. */
  | "piece_mass"
  /** Evidence exists but no conversion can be defended (unknown confidence, edible portion). */
  | "conversion"
  /** The ingredient exists but carries no nutrition composition. */
  | "composition"
  /** The ingredient id is not in the catalog at all. */
  | "unknown_ingredient";

/** Explicit measurement outcomes. Nothing converts silently. */
export type MeasurementOutcome =
  | "resolved"
  | "estimated"
  | "unresolved"
  | "invalid_input";

/** Preparation states. State never implies a weight conversion by itself. */
export type PreparationState =
  | "raw"
  | "cooked"
  | "peeled"
  | "unpeeled"
  | "drained"
  | "chopped";

/** Optional size descriptor for countable produce. */
export type PieceSize = "small" | "medium" | "large";

/** Where a conversion value comes from. */
export interface MeasurementSource {
  /** Human-readable source name. */
  name: string;
  /** Optional reference (document, table, standard). Never fabricated. */
  reference?: string;
  /** Optional dataset/conversion version. */
  version?: string;
}

/** A measurement request. */
export interface Measurement {
  /** Numeric amount in `unit`. Must be finite and non-negative. */
  quantity: number;
  unit: MeasurementUnit;
  /** Required for volume→mass, piece→mass and edible-portion application. */
  ingredientId?: string;
  /** Preparation state, when the value is preparation-specific. */
  preparation?: PreparationState;
  /** Size descriptor for countable produce. */
  size?: PieceSize;
  /**
   * Explicit household capacity in millilitres for cup/katori/glass.
   * Required (here or in the catalog) because household capacities vary.
   */
  capacityMl?: number;
  /** Apply the ingredient's edible-portion record to the resolved weight. */
  applyEdiblePortion?: boolean;
}

/** Result of a measurement resolution. */
export interface MeasurementResult {
  outcome: MeasurementOutcome;
  /** Edible grams when resolved or estimated. Undefined when unresolved. */
  grams?: number;
  /** Source of the winning conversion. */
  source?: string;
  confidence?: MeasurementConfidence;
  /** Why the measurement is unresolved or invalid. */
  reason?: string;
  /** Structured cause, for callers that must explain the gap to a user. */
  reasonKind?: MissingEvidenceKind;
}

/** Ingredient-specific density (grams per millilitre). */
export interface DensityEntry {
  ingredientId: string;
  gramsPerMl: number;
  preparation?: PreparationState;
  source: MeasurementSource;
  confidence: MeasurementConfidence;
}

/** Ingredient-specific piece mass with provenance. */
export interface PieceMassEntry {
  ingredientId: string;
  grams: number;
  /** "piece" (default), "clove" or "packet". */
  unit?: PieceUnit;
  size?: PieceSize;
  preparation?: PreparationState;
  source: MeasurementSource;
  confidence: MeasurementConfidence;
}

/**
 * Explicit capacity for a household measure. Cup, katori and glass are never
 * given an implicit default because household capacities differ by region.
 */
export interface HouseholdCapacityEntry {
  unit: "cup" | "katori" | "glass";
  millilitres: number;
  /** Optional regional/vessel label, e.g. "Indian measuring cup". */
  label?: string;
  source: MeasurementSource;
  confidence: MeasurementConfidence;
}

/** Everything the resolver is allowed to use. Fully injectable and testable. */
export interface MeasurementCatalog {
  densities: DensityEntry[];
  pieceMasses: PieceMassEntry[];
  householdCapacities: HouseholdCapacityEntry[];
  ediblePortions: import("./edible-portion").EdiblePortionRecord[];
}
