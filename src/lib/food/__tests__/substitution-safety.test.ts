// Regression tests for ingredient/recipe journey safety:
// - swap suggestions obey diet and allergy policy
// - Home editorial shelves and the rotating thali follow the same policy

import { describe, expect, it } from "vitest";
import { substitutionAllowed, browseCatalog } from "@/lib/food/recommendation-policy";
import { missingIngredientItems } from "@/components/MissingIngredientList";
import { getRecipe, RECIPES } from "@/lib/data/recipes";
import { THALI_DISHES } from "@/lib/data/thali";
import type { PreferenceSlice } from "@/lib/food/recommendation-policy";

const confirmed = (over: Partial<PreferenceSlice> = {}): PreferenceSlice => ({
  diet: "non-vegetarian",
  allergies: [],
  allergyStatus: "confirmed_none",
  ...over,
});

describe("substitutionAllowed", () => {
  it("blocks a swap that contains a confirmed allergen", () => {
    // chicken-chettinad: poppy seeds → cashew (tree_nut)
    expect(substitutionAllowed("cashew", confirmed({ allergies: ["tree_nut"], allergyStatus: "confirmed_selection" }))).toBe(false);
    // chilli-paneer: paneer → tofu (soy)
    expect(substitutionAllowed("tofu", confirmed({ allergies: ["soy"], allergyStatus: "confirmed_selection" }))).toBe(false);
    // malai-kofta: cream → milk (milk)
    expect(substitutionAllowed("milk", confirmed({ allergies: ["milk"], allergyStatus: "confirmed_selection" }))).toBe(false);
  });

  it("allows a swap when no selected allergen conflicts", () => {
    expect(substitutionAllowed("cashew", confirmed())).toBe(true);
    expect(substitutionAllowed("tofu", confirmed({ allergies: ["milk"], allergyStatus: "confirmed_selection" }))).toBe(true);
  });

  it("blocks meat swaps for vegetarian users", () => {
    expect(substitutionAllowed("fish", confirmed({ diet: "vegetarian" }))).toBe(false);
    expect(substitutionAllowed("fish", confirmed({ diet: "non-vegetarian" }))).toBe(true);
  });

  it("fails closed on unrecognized allergy identifiers", () => {
    expect(substitutionAllowed("tofu", confirmed({ allergies: ["not-a-real-allergen"], allergyStatus: "confirmed_selection" }))).toBe(false);
  });

  it("allows a rule with no concrete swap (\"skip it\")", () => {
    expect(substitutionAllowed(undefined, confirmed({ allergies: ["milk"], allergyStatus: "confirmed_selection" }))).toBe(true);
  });
});

describe("missing ingredient swap display", () => {
  it("hides an unsafe swap and states that no safe swap exists", () => {
    const recipe = getRecipe("chicken-chettinad")!;
    const prefs = confirmed({ allergies: ["tree_nut"], allergyStatus: "confirmed_selection" });
    const row = missingIngredientItems(recipe, [], 2, prefs).find((i) => i.ri.ingredientId === "poppy-seeds")!;
    expect(row.sub).toBeUndefined();
    expect(row.subBlocked).toBe(true);

    // Without preferences (general recipe information) the rule stays visible.
    const general = missingIngredientItems(recipe, [], 2).find((i) => i.ri.ingredientId === "poppy-seeds")!;
    expect(general.sub?.useId).toBe("cashew");
    expect(general.subBlocked).toBeUndefined();
  });
});

describe("recommendation surfaces obey diet and allergy policy", () => {
  const onePan = RECIPES.filter(
    (r) => r.collectionId === "livezy-one-pan" || r.id.startsWith("livezy-"),
  );

  it("vegetarian users receive no non-vegetarian One-Pan or thali dishes", () => {
    const prefs = confirmed({ diet: "vegetarian" });
    const shelf = browseCatalog(onePan, prefs);
    const thali = browseCatalog(THALI_DISHES.map((d) => d.recipe), prefs);
    expect(shelf.length).toBeGreaterThan(0);
    expect(thali.length).toBeGreaterThan(0);
    for (const r of [...shelf, ...thali]) expect(r.diet).toBe("veg");
  });

  it("confirmed milk allergy removes milk dishes from both surfaces", () => {
    const prefs = confirmed({ allergies: ["milk"], allergyStatus: "confirmed_selection" });
    for (const pool of [onePan, THALI_DISHES.map((d) => d.recipe)]) {
      for (const r of browseCatalog(pool, prefs)) {
        expect(r.ingredients.some((ri) => ri.ingredientId === "paneer" || ri.ingredientId === "milk" || ri.ingredientId === "curd" || ri.ingredientId === "ghee" || ri.ingredientId === "butter" || ri.ingredientId === "cream")).toBe(false);
      }
    }
  });
});
