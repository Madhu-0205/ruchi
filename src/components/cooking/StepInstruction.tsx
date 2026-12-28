import { scaleStepTextForRecipe } from "@/lib/engine/units";
import { adaptInstructionForPlan, type ActiveCookingPlan } from "@/lib/cooking/readiness";
import type { Recipe, RecipeStep } from "@/lib/types";

/**
 * The visible instruction for the current cooking step. This component has no
 * animation or transition state: the title and body always come from the same
 * step object and serving count. When approved replacements are active, the
 * original ingredient names are replaced with the selected replacement names.
 */
export function StepInstruction({
  step,
  servings,
  recipe,
  plan,
}: {
  step: RecipeStep;
  servings: number;
  recipe: Recipe;
  plan?: ActiveCookingPlan;
}) {
  const scaled = scaleStepTextForRecipe(step.text, recipe, servings);
  const text = plan ? adaptInstructionForPlan(scaled, plan) : scaled;
  return (
    <>
      <h1 className="font-display text-display-lg font-semibold">
        {plan ? adaptInstructionForPlan(step.title, plan) : step.title}
      </h1>
      <p className="mt-4 text-[17px] leading-relaxed text-cream/90 sm:text-[19px] sm:leading-relaxed">
        {text}
      </p>
    </>
  );
}
