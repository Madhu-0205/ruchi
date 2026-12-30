// ─────────────────────────────────────────────────────────────
// RUCHI — recipe index
// ─────────────────────────────────────────────────────────────
// Combines the curated dataset and validates every recipe against the
// zod schema at import time. A malformed recipe fails fast in dev/build,
// never in front of a hungry user.

import { recipeSchema } from "@/lib/data/schemas";
import type { Recipe } from "@/lib/types";
import { RECIPES_A } from "./recipes-a";
import { RECIPES_B } from "./recipes-b";
import { RECIPES_C } from "./recipes-c";
import { RECIPES_D } from "./recipes-d";
import { RECIPES_E } from "./recipes-e";
import { RECIPES_F } from "./recipes-f";
import { RECIPES_G } from "./recipes-g";
import { RECIPES_H } from "./recipes-h";
import { RECIPES_I } from "./recipes-i";
import { RECIPES_J } from "./recipes-j";
import { RECIPES_K } from "./recipes-k";
import { RECIPES_L } from "./recipes-l";
import { RECIPES_M } from "./recipes-m";
import { RECIPES_PROTEIN_35_BASE } from "./recipes-protein-35";
import { computeCostPerServing, computeNutrition, proteinForEligibility } from "@/lib/engine/nutrition";

function validate(recipes: Recipe[]): Recipe[] {
  return recipes.map((r, i) => {
    const parsed = recipeSchema.safeParse(r);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((iss) => `${iss.path.join(".")}: ${iss.message}`)
        .join("; ");
      throw new Error(`[RUCHI] Invalid recipe #${i} (${r.id ?? "?"}): ${issues}`);
    }
    return parsed.data;
  });
}

/**
 * Stage D imported recipes: engine-derived nutrition/cost/tags are locked to
 * the deterministic calculation so they can never drift from the ingredients.
 * Existing 173 recipes are untouched and keep their declared snapshots.
 */
function finalizeImported(recipes: Recipe[]): Recipe[] {
  return recipes.map((r) => {
    const n = computeNutrition(r, r.servings);
    const cost = computeCostPerServing(r, r.servings);
    const tags = new Set(r.tags);
    tags.delete("quick");
    tags.delete("high-protein");
    tags.delete("budget");
    if (r.timeMin <= 20) tags.add("quick");
    // Eligibility uses unrounded protein so 19.6 g never becomes 20 g by rounding.
    const proteinEligibility = proteinForEligibility(r, r.servings);
    if (proteinEligibility.available && proteinEligibility.protein >= 20) tags.add("high-protein");
    if (Number.isFinite(cost) && cost <= 35) tags.add("budget");
    return {
      ...r,
      tags: [...tags],
      nutritionPerServing: {
        calories: n.calories,
        protein: n.protein,
        carbs: n.carbs,
        fat: n.fat,
        fiber: n.fiber,
        complete: n.complete,
        unresolved: n.unresolved,
        confidence: n.confidence,
      },
      deliveryCompare: {
        name: r.deliveryCompare.name,
        cost: Math.max(40, Math.round(cost * 2.2)),
      },
    };
  });
}

export const RECIPES: Recipe[] = [
  ...validate(RECIPES_A),
  ...validate(RECIPES_B),
  ...validate(RECIPES_C),
  ...validate(RECIPES_D),
  ...validate(RECIPES_E),
  ...validate(RECIPES_F),
  ...validate(RECIPES_G),
  ...validate(RECIPES_H),
  ...validate(RECIPES_I),
  ...validate(RECIPES_J),
  ...validate(RECIPES_K),
  ...finalizeImported(validate(RECIPES_L)),
  ...finalizeImported(validate(RECIPES_M)),
  ...finalizeImported(validate(RECIPES_PROTEIN_35_BASE)).filter((r) => r.id !== "spinach-egg-white-shakshuka"),
];

const byId = new Map(RECIPES.map((r) => [r.id, r]));

export function getRecipe(id: string): Recipe | undefined {
  return byId.get(id);
}

export const RECIPE_COUNT = RECIPES.length;
