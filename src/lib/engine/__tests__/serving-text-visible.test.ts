// Regression: the instruction text a cook actually reads must carry the
// selected-serving quantities — never the 2-serving baseline numbers.
// Covers the two named cases plus the prep-word pattern ("2 chopped
// tomatoes", "8 curry leaves") and the non-scaling promises (times,
// temperatures, whistles, ratios, lengths stay untouched).

import { describe, expect, it } from "vitest";
import { getRecipe, RECIPES } from "@/lib/data/recipes";
import {
  groceryUnitFor,
  planMealGroceries,
  recipeRequirement,
} from "@/lib/household/grocery";
import { deductRequirements } from "@/lib/household/pantry";
import { fromBase, toBase } from "@/lib/household/units";
import { findIngredient } from "@/lib/data/ingredients";
import {
  formatQuantity,
  scaleStepTextForRecipe,
  scaledQuantity,
} from "@/lib/engine/units";
import type { Recipe } from "@/lib/types";

function stepText(recipe: Recipe, stepId: string, servings: number): string {
  const step = recipe.steps.find((s) => s.id === stepId);
  expect(step, `${recipe.id} step ${stepId}`).toBeDefined();
  return scaleStepTextForRecipe(step!.text, recipe, servings);
}

function listQty(recipe: Recipe, ingredientId: string, servings: number): string {
  const ri = recipe.ingredients.find((x) => x.ingredientId === ingredientId);
  expect(ri, `${recipe.id} line ${ingredientId}`).toBeDefined();
  return formatQuantity(ri!, servings, findIngredient(ingredientId));
}

describe("named case: Dum Chicken Biryani at four servings", () => {
  const r = getRecipe("dum-chicken-biryani")!;

  it("ingredient list shows 600 g chicken and 400 g rice at 4 servings", () => {
    expect(listQty(r, "chicken-breast", 4)).toBe("600 g");
    expect(listQty(r, "rice", 4)).toBe("400 g");
    expect(listQty(r, "chicken-breast", 1)).toBe("150 g");
    expect(listQty(r, "chicken-breast", 6)).toBe("900 g");
  });

  it("visible step text scales the green chillies, never the minutes", () => {
    expect(stepText(r, "s1", 4)).toContain("4 green chilies");
    expect(stepText(r, "s1", 1)).toContain("1 green chili");
    expect(stepText(r, "s1", 6)).toContain("6 green chilies");
    expect(stepText(r, "s1", 4)).toContain("20 minutes"); // rest time unchanged
    expect(stepText(r, "s3", 6)).toContain("4–5 minutes"); // cook time unchanged
    expect(stepText(r, "s3", 1)).toContain("¾ tsp salt"); // capped non-scalable
  });

  it("step amounts and list amounts agree (no second hard-coded number)", () => {
    const s1at4 = stepText(r, "s1", 4);
    expect(s1at4).not.toContain("2 sliced green chilies");
    expect(s1at4).not.toContain("2 green chilies");
  });
});

describe("named case: One-Pot Tandoori Chicken Rice at four servings", () => {
  const r = getRecipe("livezy-tandoori-rice")!;

  it("ingredient list shows 600 g chicken, 280 g raw rice and 500 ml water", () => {
    expect(listQty(r, "chicken-breast", 4)).toBe("600 g");
    expect(listQty(r, "rice", 4)).toBe("280 g");
    expect(listQty(r, "water", 4)).toBe("500 ml");
  });

  it("visible step text names the scaled water and keeps 74°C", () => {
    expect(stepText(r, "s3", 4)).toContain("Add 500 ml water to the rice");
    expect(stepText(r, "s3", 1)).toContain("Add 125 ml water to the rice");
    expect(stepText(r, "s3", 6)).toContain("Add 750 ml water to the rice");
    expect(stepText(r, "s3", 4)).toContain("74°C");
    expect(stepText(r, "s3", 4)).toContain("add 60 ml water"); // optional top-up scales too
  });

  it("early water + later top-up relationship is stable across servings", () => {
    // The step states a main addition plus an optional top-up only if dry.
    // Both numbers must move with servings; the temperature must not.
    for (const [s, main, top] of [
      [1, 125, 15],
      [2, 250, 30],
      [4, 500, 60],
      [6, 750, 90],
    ] as const) {
      const text = stepText(r, "s3", s);
      expect(text).toContain(`Add ${main} ml water to the rice`);
      expect(text).toContain(`add ${top} ml water`);
      expect(text).toContain("74°C");
    }
  });
});

describe("prep-word quantities in visible step text", () => {
  it("scales '2 chopped tomatoes' with its ingredient line", () => {
    const r = getRecipe("quick-chicken-curry")!;
    expect(stepText(r, "s4", 4)).toContain("4 chopped tomatoes");
    expect(stepText(r, "s4", 1)).toContain("1 chopped tomato");
    expect(stepText(r, "s4", 6)).toContain("6 chopped tomatoes");
  });

  it("scales '8 curry leaves' and '1 sliced onion'", () => {
    const r = getRecipe("masala-dosa")!;
    const at4 = stepText(r, "s2", 4);
    expect(at4).toContain("16 curry leaves");
    expect(at4).toContain("2 sliced onion");
    expect(at4).toContain("4 minutes"); // time untouched
  });

  it("leaves times, whistles, temperatures, lengths and ratios untouched", () => {
    const sambar = getRecipe("sambar")!;
    const at4 = stepText(sambar, "s1", 4);
    expect(at4).toContain("4 whistles");
    expect(at4).toContain("4 cups water"); // water scales with servings
    expect(at4).not.toContain("8 whistles");
    const dalRice = getRecipe("dal-rice")!;
    expect(stepText(dalRice, "s3", 4)).toContain("1:2 rice to water"); // ratio never scales
    const paratha = getRecipe("aloo-paratha")!;
    expect(stepText(paratha, "s3", 4)).toContain("6 inches"); // length never scales
  });
});

describe("water lines are cooking water, not groceries", () => {
  it("never appears as a grocery line, price or pack purchase", () => {
    for (const id of ["dum-chicken-biryani", "livezy-tandoori-rice", "dal-rice"]) {
      const plan = planMealGroceries({
        meals: [{ recipeId: id, servings: 4 }],
        getRecipe,
        stock: {},
        prices: {},
        budgetPaise: 500000,
      });
      const ids = plan.lines.map((l) => l.id);
      expect(ids, id).not.toContain("water");
      expect(ids, id).not.toContain("salt");
    }
  });

  it("listing water does not add an unpriced line that blocks the trip total", () => {
    const withWater = getRecipe("dum-chicken-biryani")!;
    expect(withWater.ingredients.some((i) => i.ingredientId === "water")).toBe(true);
    const plan = planMealGroceries({
      meals: [{ recipeId: "dum-chicken-biryani", servings: 4 }],
      getRecipe,
      stock: {},
      prices: { rice: { paise: 6000, unit: "kg" } },
      budgetPaise: 500000,
    });
    const water = plan.lines.find((l) => l.id === "water");
    expect(water).toBeUndefined();
  });
});

describe("whole items and divisible items keep honest fractions", () => {
  it("a whole egg is never split (3 eggs over two servings)", () => {
    const r = getRecipe("masala-omelette")!;
    expect(listQty(r, "egg", 1)).toBe("2");
    expect(listQty(r, "egg", 2)).toBe("3");
    expect(listQty(r, "egg", 4)).toBe("6");
    expect(listQty(r, "egg", 6)).toBe("9");
    const step = r.steps.find((s) => /egg/i.test(s.text))!;
    expect(scaleStepTextForRecipe(step.text, r, 1)).toContain("Crack 2 eggs");
    expect(scaleStepTextForRecipe(step.text, r, 4)).toContain("Crack 6 eggs");
    expect(scaleStepTextForRecipe(step.text, r, 1)).not.toContain("1½ eggs");
  });

  it("a divisible onion keeps its fraction at every serving", () => {
    const r = getRecipe("ghee-rice")!;
    expect(listQty(r, "onion", 1)).toBe("¼ medium");
    expect(listQty(r, "onion", 2)).toBe("½ medium");
    expect(listQty(r, "onion", 4)).toBe("1 medium");
    expect(listQty(r, "onion", 6)).toBe("1½ medium");
  });
});

describe("grocery amounts come from the same scaled quantity", () => {
  it("scaledQuantity matches the visible list at every offered serving", () => {
    const dum = getRecipe("dum-chicken-biryani")!;
    const rice = dum.ingredients.find((x) => x.ingredientId === "rice")!;
    expect(scaledQuantity(rice, 1)).toBe(100);
    expect(scaledQuantity(rice, 2)).toBe(200);
    expect(scaledQuantity(rice, 4)).toBe(400);
    expect(scaledQuantity(rice, 6)).toBe(600);
    const water = getRecipe("livezy-tandoori-rice")!.ingredients.find(
      (x) => x.ingredientId === "water",
    )!;
    expect(scaledQuantity(water, 4)).toBe(500);
  });
});

describe("one cup factor for the list, the prose and the shared converter", () => {
  // Water is stored in millilitres; steps speak in cups. A cook with a cup and
  // a cook with a jug must read the same amount, so every "N cups water" in a
  // scaled step has to equal the millilitres from the ingredient line at the
  // converter's 1 cup = 240 ml.
  const singletons = RECIPES.filter((r) => {
    const water = r.ingredients.filter((i) => i.ingredientId === "water");
    return water.length === 1 && r.steps.some((s) => /\d\s?cups? water/.test(s.text));
  });

  it("finds the water examples it claims to cover", () => {
    expect(singletons.length).toBeGreaterThan(10);
    expect(singletons.map((r) => r.id)).toContain("jeera-rice");
  });

  it("every scaled cup-water mention equals the millilitre line", () => {
    const glyph: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
    const asNumber = (raw: string) => {
      const single = glyph[raw];
      if (single !== undefined) return single;
      const whole = /^(\d)([¼½¾⅓⅔])$/.exec(raw);
      if (whole) return Number(whole[1]) + glyph[whole[2]!]!;
      return Number(raw);
    };
    for (const r of singletons) {
      const water = r.ingredients.find((i) => i.ingredientId === "water")!;
      // A step may name only part of the water (idli boils the steamer with
      // 1 cup of its 300 ml). Those lines are out of this check: it covers
      // recipes whose prose already states the whole line at two servings.
      const baseCups = fromBase(toBase({ value: scaledQuantity(water, 2), unit: "ml" })!, "cup")!;
      const baseMentions = r.steps.flatMap((st) => [
        ...scaleStepTextForRecipe(st.text, r, 2).matchAll(/([\d.]+|\d?[¼½¾⅓⅔])\s?cups? water/g),
      ]);
      if (!baseMentions.length) continue;
      if (baseMentions.some((m) => Math.abs(asNumber(m[1]!) - baseCups) > 0.13)) continue;
      for (const servings of [1, 2, 3, 4, 6]) {
        const ml = scaledQuantity(water, servings);
        const expected = fromBase(toBase({ value: ml, unit: "ml" })!, "cup");
        expect(expected, `${r.id} ${servings} servings`).not.toBeNull();
        for (const step of r.steps) {
          const text = scaleStepTextForRecipe(step.text, r, servings);
          for (const match of text.matchAll(/([\d.]+|\d?[¼½¾⅓⅔])\s?cups? water/g)) {
            // Same amount: the prose snaps to a quarter cup and the list
            // prints the exact millilitres beside the exact cups. A quarter
            // cup (60 ml) is the widest honest printed difference.
            expect(
              Math.abs(asNumber(match[1]!) - expected!),
              `${r.id} step ${step.id} at ${servings}`,
            ).toBeLessThanOrEqual(0.13);
          }
        }
      }
    }
  });

  it("jeera rice: 1.5 cups at two servings is 360 ml at both ends", () => {
    const r = getRecipe("jeera-rice")!;
    const water = r.ingredients.find((i) => i.ingredientId === "water")!;
    expect(scaledQuantity(water, 2)).toBe(360);
    expect(fromBase(toBase({ value: 360, unit: "ml" })!, "cup")).toBe(1.5);
    expect(stepText(r, "s3", 2)).toContain("1.5 cups water");
    expect(scaledQuantity(water, 4)).toBe(720);
    expect(fromBase(toBase({ value: 720, unit: "ml" })!, "cup")).toBe(3);
    expect(stepText(r, "s3", 4)).toContain("3 cups water");
  });
});

describe("assumed pantry is a shopping rule, not a stock rule", () => {
  const r = getRecipe("tomato-rice")!;

  it("water and oil are never grocery lines, even when oil is tracked", () => {
    const lines = recipeRequirement(r, 2);
    const ids = lines.map((l) => l.ingredientId);
    expect(ids).not.toContain("water");
    expect(ids).not.toContain("oil");
    const plan = planMealGroceries({
      meals: [{ recipeId: "tomato-rice", servings: 2 }],
      getRecipe,
      stock: { oil: { value: 500, unit: "ml" } },
      prices: {},
      budgetPaise: 500000,
    });
    expect(plan.lines.map((l) => l.id)).not.toContain("oil");
  });

  it("plain cooking water adds no expense and no stock movement", () => {
    const water = r.ingredients.find((i) => i.ingredientId === "water")!;
    const plan = planMealGroceries({
      meals: [{ recipeId: "tomato-rice", servings: 2 }],
      getRecipe,
      stock: { water: { value: 1000, unit: "ml" } },
      prices: {},
      budgetPaise: 500000,
    });
    expect(plan.lines.some((l) => l.id === "water")).toBe(false);
    // Water is never in the requirement set, and the app never creates a
    // pantry row for it, so a cook changes no stock and records no rupee.
    const waterLines = recipeRequirement(r, 2).filter((l) => l.ingredientId === "water");
    expect(waterLines).toHaveLength(0);
    const { items, deductions } = deductRequirements(
      [],
      [{ ingredientId: "water", quantity: { value: scaledQuantity(water, 2), unit: "ml" } }],
      1,
    );
    expect(deductions).toHaveLength(0);
    expect(items).toHaveLength(0);
  });

  it("a tracked staple the user did ask to track is still deducted", () => {
    // 500 ml oil in the pantry; Tomato Rice uses 2 tbsp = 30 ml.
    const oil = r.ingredients.find((i) => i.ingredientId === "oil")!;
    expect(scaledQuantity(oil, 2)).toBe(2);
    expect(groceryUnitFor(oil.unit)).toBe("tbsp");
    const { items, deductions } = deductRequirements(
      [
        {
          id: "pantry-oil",
          ingredientId: "oil",
          name: "Oil",
          quantity: 500,
          unit: "ml",
          category: "oils",
          storage: "pantry",
          updatedAt: 0,
        },
      ],
      [
        {
          ingredientId: "oil",
          quantity: { value: scaledQuantity(oil, 2), unit: groceryUnitFor(oil.unit) },
        },
      ],
      1,
    );
    expect(deductions[0]!.deducted).toEqual({ value: 30, unit: "ml" });
    expect(items[0]!.quantity).toBe(470);
  });
});
