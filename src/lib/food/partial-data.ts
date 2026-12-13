/**
 * RUCHI — M0.2 partial-data vocabulary.
 *
 * When a recipe line cannot be measured, the product must say WHY. The
 * measurement resolver already classifies every failure (`MissingEvidenceKind`);
 * this module turns that classification into one short, accurate sentence and
 * into the qualified numbers the featured hero may show.
 *
 * Rules:
 *  - the reason comes from the resolver, never from a guess about the unit;
 *  - an unavailable value is never rendered as zero;
 *  - a partial total is always labelled partial, and a qualified number
 *    ("~27g", "from ₹26") is preferred to hiding a useful estimate.
 *
 * Pure: no React, no store, no storage. Every surface shares these builders so
 * the wording cannot drift between the hero, the cards and the recipe page.
 */

import { findIngredient } from "@/lib/data/ingredients";
import {
  computeCostBreakdown,
  computeNutritionBreakdown,
  isNutrientAvailable,
  resolveRecipeLines,
  type NutritionOptions,
} from "@/lib/engine/nutrition";
import type { Recipe } from "@/lib/types";
import type { MissingEvidenceKind } from "./measurement-types";

export type { MissingEvidenceKind };

/** How each missing input is described to a user. Never more specific than
 * the resolver's own classification. */
const REASON_PHRASE: Record<MissingEvidenceKind, string> = {
  density: "no density on record",
  capacity: "no household capacity on record",
  piece_mass: "no piece weight on record",
  conversion: "no supported conversion",
  composition: "no nutrition composition on record",
  unknown_ingredient: "not in the ingredient catalog",
};

export interface PartialEvidenceItem {
  ingredientId: string;
  name: string;
  kind: MissingEvidenceKind;
}

export interface PartialEvidenceSummary {
  items: PartialEvidenceItem[];
  count: number;
  /** Distinct causes, in first-appearance order. */
  kinds: MissingEvidenceKind[];
}

/**
 * Every selected line that resolved to no edible grams, with its real cause.
 * Returns null when the recipe is complete at this serving count.
 */
export function recipePartialEvidence(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): PartialEvidenceSummary | null {
  const items: PartialEvidenceItem[] = [];
  for (const line of resolveRecipeLines(recipe, servings, options)) {
    if (line.grams !== null) continue;
    const ingredient =
      line.ingredient ?? findIngredient(line.effectiveIngredientId) ?? undefined;
    items.push({
      ingredientId: line.originalIngredientId,
      name: ingredient?.name ?? line.originalIngredientId,
      kind: line.reasonKind ?? "conversion",
    });
  }
  if (items.length === 0) return null;
  const kinds: MissingEvidenceKind[] = [];
  for (const item of items) if (!kinds.includes(item.kind)) kinds.push(item.kind);
  return { items, count: items.length, kinds };
}

function nameList(names: string[], maxNames: number): string {
  if (names.length <= maxNames) return names.join(", ");
  return `${names.slice(0, maxNames).join(", ")} +${names.length - maxNames} more`;
}

/**
 * The one partial-estimate sentence. Lists the excluded ingredients grouped by
 * the actual missing input, so "no density on record" never becomes "needs a
 * piece weight".
 */
export function partialEstimateNotice(
  summary: PartialEvidenceSummary | null | undefined,
  options?: { maxNames?: number },
): string | null {
  if (!summary || summary.items.length === 0) return null;
  const maxNames = options?.maxNames ?? 3;
  const groups = summary.kinds.map((kind) => ({
    kind,
    names: summary.items.filter((item) => item.kind === kind).map((item) => item.name),
  }));
  const parts = groups.map((g) => `${nameList(g.names, maxNames)} (${REASON_PHRASE[g.kind]})`);
  return `Partial estimate — excluded: ${parts.join("; ")}.`;
}

/** Hero-scale qualifier: one short line, only when something is partial. */
export function featuredEstimateNote(
  nutritionComplete: boolean,
  costComplete: boolean,
): string | null {
  if (nutritionComplete && costComplete) return null;
  if (!nutritionComplete && !costComplete) {
    return "Partial estimate — nutrition and cost leave out ingredients we can't measure yet.";
  }
  if (!nutritionComplete) {
    return "Partial estimate — nutrition leaves out ingredients we can't measure yet.";
  }
  return "Partial estimate — cost leaves out ingredients we can't measure yet.";
}

/**
 * The one protein-display rule, shared by cards, details and summaries.
 *
 *   no substantiated value → the words "Protein unavailable"
 *   a partial value        → a qualified number that is labelled partial
 *   a complete value       → the plain number
 *
 * A missing value is never rendered as "0g".
 */
export function proteinDisplay(
  available: boolean,
  protein: number,
  gap: PartialEvidenceSummary | null | undefined,
): { available: boolean; value: string; label: string; note: string | null } {
  if (!available) {
    return {
      available: false,
      value: "Unavailable",
      label: "Protein unavailable",
      note: "No ingredient in this recipe has a measured protein value.",
    };
  }
  if (gap && gap.items.length > 0) {
    return {
      available: true,
      value: `~${protein}g`,
      label: "Protein (partial)",
      note: "Covers only the measured ingredients.",
    };
  }
  return { available: true, value: `${protein}g`, label: "Protein", note: null };
}

export interface FeaturedMealClaims {
  protein: number;
  proteinAvailable: boolean;
  costPerServing: number;
  /** True when every ingredient contributed to the nutrition totals. */
  nutritionComplete: boolean;
  /** True when every ingredient contributed to the cost total. */
  costComplete: boolean;
  /** Ready-to-render protein claim: "27g protein", "~27g protein" or "— protein". */
  proteinLabel: string;
  /** Ready-to-render cost claim: "~₹26" when complete, "from ₹26" when partial. */
  costLabel: string;
  /** One-line qualifier, null when both figures are complete. */
  note: string | null;
}

/**
 * The featured hero's numbers, with their completeness. One calculation so the
 * hero cannot show a figure the cards and the recipe page would qualify.
 */
export function featuredMealClaims(
  recipe: Recipe,
  servings: number,
  options?: NutritionOptions,
): FeaturedMealClaims {
  const nutrition = computeNutritionBreakdown(recipe, servings, options);
  const cost = computeCostBreakdown(recipe, servings, options);
  const nutritionComplete = nutrition.complete;
  const costComplete = cost.complete;
  const proteinAvailable = isNutrientAvailable(nutrition.perServing.availability, "protein");
  const protein = nutrition.perServing.protein;
  return {
    protein,
    proteinAvailable,
    costPerServing: cost.perServing,
    nutritionComplete,
    costComplete,
    proteinLabel: !proteinAvailable
      ? "— protein"
      : nutritionComplete
        ? `${protein}g protein`
        : `~${protein}g protein`,
    costLabel: costComplete ? `~₹${cost.perServing}` : `from ₹${cost.perServing}`,
    note: featuredEstimateNote(nutritionComplete, costComplete),
  };
}
