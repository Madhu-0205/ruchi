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

export interface MissingIngredientItem {
  ri: RecipeIngredient;
  ing?: Ingredient;
  name: string;
  qty: string;
  sub?: SubstitutionRule;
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
      const sub = recipe.substitutions.find((s) => s.missingId === ri.ingredientId);
      const swapName = sub?.useId ? findIngredient(sub.useId)?.name : undefined;
      return {
        ri,
        ing,
        name: ing?.name ?? ri.ingredientId,
        qty: formatQuantity(ri, servings, ing),
        sub,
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
}: {
  recipe: Recipe;
  inventoryIds: readonly string[];
  servings: number;
  onAdd: (id: string) => void;
}) {
  const items = missingIngredientItems(recipe, inventoryIds, servings);
  if (items.length === 0) return null;

  return (
    <Card className="border-dashed p-4 sm:p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-flame-deep">
        {items.length === 1 ? "Missing 1 ingredient" : `Missing ${items.length} ingredients`}
      </p>
      <ul className="mt-2.5 space-y-2">
        {items.map(({ ri, name, qty, sub, swapOwned, swapName }) => (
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
            ) : (
              sub?.message && <span className="text-muted">{sub.message}</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
