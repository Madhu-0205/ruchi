"use client";

import { Card } from "@/components/ui";
import { findIngredient, isAssumedPantry } from "@/lib/data/ingredients";
import { formatQuantity } from "@/lib/engine/units";
import type {
  Ingredient,
  Recipe,
  RecipeIngredient,
  SubstitutionRule,
} from "@/lib/types";
import { substitutionAllowed, type PreferenceSlice } from "@/lib/food/recommendation-policy";

export interface MissingIngredientItem {
  ri: RecipeIngredient;
  ing?: Ingredient;
  name: string;
  qty: string;
  sub?: SubstitutionRule;
  /** True when the recipe has a concrete swap that is unsafe for the user. */
  subBlocked?: boolean;
  swapOwned: boolean;
  swapName?: string;
}

/**
 * Build the required-but-unowned ingredient rows. Quantities are generated
 * from the same serving factor used by nutrition and cost, so the number the
 * user reads is the number used in the calculation.
 */
export function missingIngredientItems(
  recipe: Recipe,
  inventoryIds: readonly string[],
  servings: number,
  prefs?: PreferenceSlice,
): MissingIngredientItem[] {
  return recipe.ingredients
    .filter(
      (ri) =>
        !ri.optional &&
        !inventoryIds.includes(ri.ingredientId) &&
        !isAssumedPantry(ri.ingredientId),
    )
    .map((ri) => {
      const ing = findIngredient(ri.ingredientId);
      const rawSub = recipe.substitutions.find((s) => s.missingId === ri.ingredientId);
      const allowed = rawSub ? (prefs ? substitutionAllowed(rawSub.useId, prefs) : true) : true;
      const sub = allowed ? rawSub : undefined;
      const swapName = sub?.useId ? findIngredient(sub.useId)?.name : undefined;
      return {
        ri,
        ing,
        name: ing?.name ?? ri.ingredientId,
        qty: formatQuantity(ri, servings, ing, recipe.servings),
        sub,
        ...(rawSub && !allowed ? { subBlocked: true } : {}),
        swapOwned: sub?.useId ? inventoryIds.includes(sub.useId) : false,
        swapName,
      };
    });
}

export function MissingIngredientList({
  recipe,
  inventoryIds,
  servings,
  onAdd,
  prefs,
}: {
  recipe: Recipe;
  inventoryIds: readonly string[];
  servings: number;
  onAdd: (id: string) => void;
  /** When given, swaps that conflict with the user's diet/allergies are hidden. */
  prefs?: PreferenceSlice;
}) {
  const items = missingIngredientItems(recipe, inventoryIds, servings, prefs);
  if (items.length === 0) return null;

  return (
    <Card className="border-dashed p-4 sm:p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-flame-deep">
        {items.length === 1 ? "Not in your kitchen yet · 1 ingredient" : `Not in your kitchen yet · ${items.length} ingredients`}
      </p>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
        RUCHI only knows what you added to your kitchen. You may already have some of these — tap “I have it” to add one.
      </p>
      <ul className="mt-2.5 space-y-2">
        {items.map(({ ri, name, qty, sub, subBlocked, swapOwned, swapName }) => (
          <li key={ri.ingredientId} className="text-[13.5px] leading-relaxed">
            <span className="flex items-center justify-between gap-2">
              <span className="min-w-0 font-semibold text-ink">
                {name}
                <span className="ml-1.5 whitespace-nowrap font-medium text-muted">{qty}</span>
              </span>
              <button
                onClick={() => onAdd(ri.ingredientId)}
                className="shrink-0 rounded-full bg-ink/[0.055] px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-ink/10"
              >
                + I have it
              </button>
            </span>
            {swapOwned && swapName && sub ? (
              <span className="text-muted">
                You have{" "}
                <span className="font-semibold text-sage">{swapName.toLowerCase()}</span> —{" "}
                {sub.message}
              </span>
            ) : subBlocked ? (
              <span className="text-muted">
                No swap here is safe for your saved allergies.
              </span>
            ) : (
              sub?.message && <span className="text-muted">{sub.message}</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
