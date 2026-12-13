import { scaleStepTextForRecipe } from "@/lib/engine/units";
import type { Recipe, RecipeStep } from "@/lib/types";

/**
 * The visible instruction for the current cooking step. This component has no
 * animation or transition state: the title and body always come from the same
 * step object and serving count.
 */
export function StepInstruction({
  step,
  servings,
  recipe,
}: {
  step: RecipeStep;
  servings: number;
  recipe: Recipe;
}) {
  return (
    <>
      <h1 className="font-display text-display-lg font-semibold">{step.title}</h1>
      <p className="mt-4 text-[17px] leading-relaxed text-cream/90 sm:text-[19px] sm:leading-relaxed">
        {scaleStepTextForRecipe(step.text, recipe, servings)}
      </p>
    </>
  );
}
