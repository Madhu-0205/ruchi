import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StepInstruction } from "@/components/cooking/StepInstruction";
import { getRecipe } from "@/lib/data/recipes";

function renderStep(recipeId: string, stepIndex: number, servings = 2): string {
  const recipe = getRecipe(recipeId);
  if (!recipe) throw new Error(`${recipeId} missing`);
  const step = recipe.steps[stepIndex];
  if (!step) throw new Error(`${recipeId} step ${stepIndex} missing`);
  return renderToStaticMarkup(
    createElement(StepInstruction, { step, servings, recipe }),
  );
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const RECIPES = ["cheese-maggi", "masala-egg-sandwich"] as const;

describe("rendered cooking step instructions", () => {
  for (const recipeId of RECIPES) {
    it(`${recipeId}: every step renders its own title and non-empty body`, () => {
      const recipe = getRecipe(recipeId);
      if (!recipe) throw new Error(`${recipeId} missing`);

      const rendered = recipe.steps.map((_, index) => {
        const text = visibleText(renderStep(recipeId, index));
        const step = recipe.steps[index]!;
        expect(text, `step ${index + 1} title`).toContain(step.title);
        expect(text.replace(step.title, "").trim().length, `step ${index + 1} body`)
          .toBeGreaterThan(0);
        return text;
      });

      expect(new Set(rendered).size).toBe(recipe.steps.length);
    });
  }

  it("renders the second and final Cheese Maggi instructions, not step one", () => {
    const recipe = getRecipe("cheese-maggi");
    if (!recipe) throw new Error("cheese-maggi missing");

    const second = visibleText(renderStep("cheese-maggi", 1));
    const final = visibleText(renderStep("cheese-maggi", 2));

    expect(second).toContain("Cheese, off heat");
    expect(second).toContain("Tear 2 cheese slices");
    expect(second).not.toContain("Cook the noodles");
    expect(final).toContain("Serve hot");
    expect(final).toContain("Eat immediately");
    expect(final).not.toContain("Cook the noodles");
  });

  it("scales the rendered instruction body with servings", () => {
    const text = visibleText(renderStep("masala-egg-sandwich", 0, 3));
    expect(text).toContain("Masala egg mix");
    // 3 eggs for two servings is 4½ for three, but a cook cracks whole eggs:
    // the rendered instruction rounds up (see scaledQuantity in units.ts).
    expect(text).toContain("5 eggs");
  });
});
