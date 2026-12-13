/**
 * RUCHI — Phase 1B.6.1 measurement evidence.
 *
 * Sourced, size-specific piece masses for foods Phase 1B.6 flagged as
 * count-required but unresolved.
 *
 * Rules encoded here:
 *  - Each value carries source, method, preparation state, size, confidence
 *    and the date it was recorded.
 *  - Nothing is a generic household average: a value is only accepted when an
 *    identifiable source states it for a defined form.
 *  - Measurement provenance never becomes nutrition provenance. This module
 *    has no nutrient fields and writes nothing into a nutrition record.
 *  - Evidence that fails the bar is listed in `REJECTED_EVIDENCE` with the
 *    reason, so the rejection is auditable rather than silent.
 *  - A food with only size-specific evidence still cannot answer a recipe's
 *    unspecified `count` line; `UNRESOLVED_MEASUREMENT_REQUESTS` records the
 *    physical measurement that would close the gap.
 */

import type {
  MeasurementConfidence,
  MeasurementSource,
  PieceMassEntry,
  PieceSize,
  PreparationState,
} from "./measurement-types";

/** How the grams value was obtained. */
export type EvidenceMethod =
  | "household_measure"
  | "published_cultivar_average"
  | "manufacturer_label"
  | "laboratory_measurement";

export interface MeasurementEvidence {
  ingredientId: string;
  unit: "piece";
  /** Explicit form; omitted only if the source defines one universal piece. */
  size?: PieceSize;
  preparation: PreparationState;
  /** Grams for one piece in the stated form. */
  grams: number;
  method: EvidenceMethod;
  source: MeasurementSource;
  /** ISO date the value was recorded into the catalog. */
  recordedAt: string;
  confidence: MeasurementConfidence;
  notes: string;
}

/** Evidence that was considered and deliberately not accepted. */
export interface RejectedEvidence {
  ingredientId: string;
  candidate: string;
  reason: string;
  /** ISO date of the review. */
  reviewedAt: string;
}

/** What physical measurement would resolve an unresolved count line. */
export interface UnresolvedMeasurementRequest {
  ingredientId: string;
  unit: "piece";
  countUsages: number;
  affectedRecipes: string[];
  reason: string;
  requiredMeasurement: string;
}

const RECORDED_AT = "2026-11-12";

/**
 * Accepted, size-specific evidence.
 *
 * Nothing here is `verified`: each value is a published average or household
 * measure that a human has not re-weighed against RUCHI's own produce.
 */
export const MEASUREMENT_EVIDENCE: readonly MeasurementEvidence[] = [
  {
    ingredientId: "brinjal",
    unit: "piece",
    size: "small",
    preparation: "unpeeled",
    grams: 21,
    method: "published_cultivar_average",
    source: {
      name: "Rama University — Production Technology of Warm Season Vegetable Crops, Lecture 3 (Brinjal)",
      reference: "Pusa Purple Cluster cultivar: “each fruit weigh about 21 g”",
      version: "lecture notes, accessed 2026-11-12",
    },
    recordedAt: RECORDED_AT,
    confidence: "estimated",
    notes:
      "Stated average for an Indian small-fruit cultivar (Pusa Purple Cluster). Not a weighed RUCHI sample; applies to small brinjal only.",
  },
  {
    ingredientId: "brinjal",
    unit: "piece",
    size: "large",
    preparation: "unpeeled",
    grams: 548,
    method: "household_measure",
    source: {
      name: "USDA FoodData Central — Eggplant, raw (SR Legacy, FDC 169228)",
      reference: "Household measure: “1 eggplant, unpeeled (approx 1.25 lbs)” = 548 g",
      version: "SR Legacy",
    },
    recordedAt: RECORDED_AT,
    confidence: "estimated",
    notes:
      "US household measure for a ~1.25 lb eggplant. Much larger than Indian small/medium brinjal, so it is offered only for a large piece and must not answer an unspecified count.",
  },
  {
    ingredientId: "drumstick",
    unit: "piece",
    size: "medium",
    preparation: "raw",
    grams: 120,
    method: "published_cultivar_average",
    source: {
      name: "Tamil Nadu Agricultural University — Advances in Production of Moringa (Agritech portal)",
      reference: "Moolanur moringa: pods 40–50 cm, “weigh about 120 grams each”",
      version: "2017 edition, accessed 2026-11-12",
    },
    recordedAt: RECORDED_AT,
    confidence: "estimated",
    notes:
      "Cultivar-specific average for a whole raw pod. Published pod weights across varieties span roughly 80–280 g, so this is one explicit medium form, not a universal conversion.",
  },
];

/**
 * Candidates reviewed and rejected. Recorded for auditability; never used by
 * the resolver.
 */
export const REJECTED_EVIDENCE: readonly RejectedEvidence[] = [
  {
    ingredientId: "curry-leaves",
    candidate: "“1 sprig = 3 g” (Food Nutrify), “1 sprig (4 g)” (Ecobite), “1 sprig 5 g” (mealPlan.fit)",
    reason:
      "Three nutrition sites disagree by ~70 % on the same portion and none reports a primary measurement. In addition, RUCHI recipes write `count` for curry leaves without saying whether one count is a leaf or a sprig, so even an agreed sprig mass could not be applied safely.",
    reviewedAt: RECORDED_AT,
  },
  {
    ingredientId: "chaat-papdi",
    candidate: "“6 piece (medium) = 24 g” ⇒ 4 g per piece (eatbetter.app portion table)",
    reason:
      "A single non-primary source, and its per-piece value is identical for mini, small, medium, large and extra-large portions, which indicates a derived 4 g average rather than measured pieces.",
    reviewedAt: RECORDED_AT,
  },
  {
    ingredientId: "pani-puri-shells",
    candidate: "“Per 11 pieces 54 g” ⇒ 4.9 g per shell (CrispyJustBaked semolina puffs label)",
    reason:
      "A real manufacturer label, but it describes one brand's shell. Panipuri shells vary by brand and size, and RUCHI's food is generic, so adopting it would be a brand-specific assumption.",
    reviewedAt: RECORDED_AT,
  },
];

/** Physical measurement that would close each remaining gap. */
export const UNRESOLVED_MEASUREMENT_REQUESTS: readonly UnresolvedMeasurementRequest[] = [
  {
    ingredientId: "brinjal",
    unit: "piece",
    countUsages: 2,
    affectedRecipes: ["baingan-bharta", "avial"],
    reason:
      "Size-specific evidence exists (small 21 g, large 548 g), but the recipes say “1 brinjal” without a size. Choosing a size silently would change the dish.",
    requiredMeasurement:
      "Name the size each recipe means, or weigh ≥10 market brinjals of that size on a 1 g scale (calyx removed) and record mean and range.",
  },
  {
    ingredientId: "drumstick",
    unit: "piece",
    countUsages: 1,
    affectedRecipes: ["avial"],
    reason:
      "A medium pod (120 g) is documented, but published pod weights span 80–280 g by variety and the recipe states only “1 drumstick”.",
    requiredMeasurement:
      "Weigh ≥10 tender pods of the length used for sambar (typically 30–40 cm) and record mean, range and the length band.",
  },
  {
    ingredientId: "curry-leaves",
    unit: "piece",
    countUsages: 33,
    affectedRecipes: [
      "masala-dosa",
      "lemon-rice",
      "sambar-rice",
      "aloo-curry",
      "and 29 more",
    ],
    reason:
      "No reliable per-unit mass: published sprig values conflict (3–5 g) and the recipes' `count` unit does not define a leaf versus a sprig.",
    requiredMeasurement:
      "Decide whether one count is a leaf or a sprig, then weigh 20 counted units on a 0.1 g scale and record mean and range.",
  },
  {
    ingredientId: "chaat-papdi",
    unit: "piece",
    countUsages: 2,
    affectedRecipes: ["sev-puri", "dahi-puri"],
    reason: "Only a derived 4 g average from a single app; no weighed piece or label count/weight.",
    requiredMeasurement:
      "Weigh 10 pieces from a named brand packet on a 1 g scale and record the brand, piece count and mean.",
  },
  {
    ingredientId: "pani-puri-shells",
    unit: "piece",
    countUsages: 1,
    affectedRecipes: ["pani-puri"],
    reason:
      "One brand labels 11 pieces = 54 g, which is not representative of generic shells sold by other brands and sizes.",
    requiredMeasurement:
      "Weigh 10 shells from each of ≥2 named brands on a 0.1 g scale; keep brand-specific values instead of one universal number.",
  },
];

/** Deterministic lookup: accepted evidence for one food. */
export function evidenceFor(ingredientId: string): readonly MeasurementEvidence[] {
  return MEASUREMENT_EVIDENCE.filter((entry) => entry.ingredientId === ingredientId);
}

/** Deterministic lookup: the open request for one food, if any. */
export function unresolvedEvidenceRequest(
  ingredientId: string,
): UnresolvedMeasurementRequest | undefined {
  return UNRESOLVED_MEASUREMENT_REQUESTS.find((request) => request.ingredientId === ingredientId);
}

/** Convert an accepted evidence record into a resolver catalog entry. */
export function evidenceToPieceMass(entry: MeasurementEvidence): PieceMassEntry {
  return {
    ingredientId: entry.ingredientId,
    grams: entry.grams,
    unit: entry.unit,
    ...(entry.size ? { size: entry.size } : {}),
    preparation: entry.preparation,
    source: entry.source,
    confidence: entry.confidence,
  };
}

/** All accepted evidence as catalog entries, in declared (deterministic) order. */
export function allEvidencePieceMasses(): PieceMassEntry[] {
  return MEASUREMENT_EVIDENCE.map(evidenceToPieceMass);
}
