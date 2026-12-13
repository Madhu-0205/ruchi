import { describe, expect, it } from "vitest";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import { formatNumber, scaleStepTextForRecipe } from "@/lib/engine/units";

/**
 * Regression cover for the catalogue audit: wording that would make a cook
 * buy or use the wrong amount, and step quantities that disagree with the
 * ingredient list at a changed serving count.
 */
describe("catalogue quantity wording", () => {
  it("never leaves an unmeasured 'to taste' or 'a splash' in a step", () => {
    for (const recipe of RECIPES) {
      for (const step of recipe.steps) {
        expect(step.text.toLowerCase(), `${recipe.id} ${step.id}`).not.toContain("to taste");
        expect(step.text.toLowerCase(), `${recipe.id} ${step.id}`).not.toContain("a splash");
      }
    }
  });

  it("tells the cook the cooked yield when the list sells dried chana", () => {
    for (const id of ["chana-rice", "chana-masala-quick"]) {
      const recipe = getRecipe(id)!;
      const dried = recipe.ingredients.find((i) => i.ingredientId === "chana-dried")!;
      expect(dried, id).toBeDefined();
      const text = recipe.steps.map((s) => s.text).join(" ").toLowerCase();
      expect(text, id).toContain("overnight");
      // The dried weight and its cooked yield must both be stated.
      expect(text, id).toContain(`${dried.qty} g dried chana`);
      expect(text, id).toMatch(/about \d+ g cooked/);
    }
  });

  it("states the raw weight when egg rice asks for cooked rice", () => {
    const recipe = getRecipe("egg-rice")!;
    const rice = recipe.ingredients.find((i) => i.ingredientId === "rice")!;
    const text = recipe.steps.map((s) => s.text).join(" ");
    expect(text).toContain(`${rice.qty} g raw rice`);
    expect(text).toContain("cooked and cooled");
  });
});

describe("step text uses the same serving rule as the ingredient list", () => {
  const recipe = {
    ingredients: [
      { ingredientId: "rice", qty: 200, unit: "g" as const, scalable: true },
      { ingredientId: "oil", qty: 1.5, unit: "tbsp" as const, scalable: false },
      { ingredientId: "salt", qty: 0.75, unit: "tsp" as const, scalable: false },
      { ingredientId: "egg", qty: 4, unit: "count" as const, scalable: true },
    ],
  };

  it("doubles scalable lines and caps oil at 1.5x at four servings", () => {
    const out = scaleStepTextForRecipe(
      "Add 1.5 tbsp oil, 200 g rice, ¾ tsp salt and 4 eggs.",
      recipe,
      4,
    );
    expect(out).toContain("2¼ tbsp oil"); // 1.5 × 1.5, not 3
    expect(out).toContain("400 g rice"); // 200 × 2
    expect(out).toContain("1¼ tsp salt"); // ¾ × 1.5
    expect(out).toContain("8 eggs"); // 4 × 2
  });

  it("halves the baseline at one serving", () => {
    const out = scaleStepTextForRecipe("Add 1.5 tbsp oil and 200 g rice.", recipe, 1);
    expect(out).toContain("¾ tbsp oil");
    expect(out).toContain("100 g rice");
  });

  it("never prints a real quantity as zero", () => {
    expect(formatNumber(0.05)).toBe("0.05");
    expect(formatNumber(0.1)).toBe("0.1");
    expect(formatNumber(0)).toBe("0");
  });
});
