import { describe, expect, it } from "vitest";

import { INGREDIENTS } from "@/lib/data/ingredients";
import { RECIPES } from "@/lib/data/recipes";
import { discoverCategories } from "@/lib/data/taxonomy";
import {
  ALLERGENS,
  INGREDIENT_ALLERGENS,
  allergenProfile,
  assessRecipeAllergens,
  isAllergenId,
} from "@/lib/food/allergens";
import {
  allergyExclusionCount,
  allergyExclusionNote,
  browseCatalog,
  dietAllows,
  evaluateRecipe,
  filterForUser,
  isRecipeAllergenSafe,
  recipeSafety,
  unsafeRecipeReason,
} from "@/lib/food/recommendation-policy";
import { chooseForMe, nearRecipes, recommend } from "@/lib/engine/match";
import { filterRecipes, searchRecipes } from "@/lib/engine/search";
import { computeNutrition } from "@/lib/engine/nutrition";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import type { DietPreference, Intent, Recipe, RecipeIngredient } from "@/lib/types";

const GUEST = DEFAULT_PREFERENCES;

const recipeWith = (ingredientId: string): Recipe => {
  const found = RECIPES.find((r) => r.ingredients.some((i) => i.ingredientId === ingredientId));
  if (!found) throw new Error(`No recipe uses ${ingredientId}`);
  return found;
};

const contains = (recipe: Recipe, ingredientId: string): boolean =>
  recipe.ingredients.some((i) => i.ingredientId === ingredientId);

const syntheticRecipe = (ingredientIds: string[]): Pick<Recipe, "ingredients"> => ({
  ingredients: ingredientIds.map(
    (ingredientId): RecipeIngredient => ({ ingredientId, qty: 1, unit: "g", scalable: true }),
  ),
});

describe("allergen registry", () => {
  it("classifies every catalog ingredient explicitly", () => {
    // A food with no composition data (dosakaya) is deliberately left
    // unclassified: it fails closed for allergy users instead of claiming
    // "no allergens" without evidence.
    const missing = INGREDIENTS.filter(
      (i) => i.dataStatus !== "unavailable" && !allergenProfile(i.id),
    ).map((i) => i.id);
    expect(missing).toEqual([]);
    for (const ingredient of INGREDIENTS) {
      if (ingredient.dataStatus === "unavailable") continue; // deliberately unclassified
      const profile = INGREDIENT_ALLERGENS[ingredient.id]!;
      expect(Array.isArray(profile.allergens)).toBe(true);
      for (const allergen of profile.allergens) {
        expect(isAllergenId(allergen)).toBe(true);
      }
    }
  });

  it("classifies every recipe line, so no recipe is accidentally unknown", () => {
    const unknown = new Set<string>();
    for (const recipe of RECIPES) {
      for (const line of recipe.ingredients) {
        if (!allergenProfile(line.ingredientId)) unknown.add(line.ingredientId);
      }
    }
    expect([...unknown]).toEqual([]);
  });

  it("maps the obvious allergens correctly", () => {
    expect(allergenProfile("paneer")?.allergens).toEqual(["milk"]);
    expect(allergenProfile("egg")?.allergens).toEqual(["egg"]);
    expect(allergenProfile("atta")?.allergens).toEqual(["wheat"]);
    expect(allergenProfile("rava")?.allergens).toContain("wheat");
    expect(allergenProfile("peanut")?.allergens).toEqual(["peanut"]);
    expect(allergenProfile("cashew")?.allergens).toEqual(["tree_nut"]);
    expect([...(allergenProfile("soy-sauce")?.allergens ?? [])].sort()).toEqual(["soy", "wheat"]);
    expect(allergenProfile("mustard-oil")?.allergens).toEqual(["mustard"]);
    expect(allergenProfile("fish")?.allergens).toEqual(["fish"]);
    expect(allergenProfile("prawn")?.allergens).toEqual(["shellfish"]);
  });

  it("uses canonical ids only — display names never match", () => {
    expect(allergenProfile("paneer")).toBeDefined();
    expect(allergenProfile("Paneer")).toBeUndefined();
    expect(isAllergenId("milk")).toBe(true);
    expect(isAllergenId("dairy")).toBe(false);
  });
});

describe("recipe assessment", () => {
  it("reports a conflict with the offending allergen and ingredient", () => {
    const recipe = recipeWith("paneer");
    const result = assessRecipeAllergens(recipe, ["milk"]);
    expect(result.status).toBe("unsafe");
    expect(result.conflicts.some((c) => c.allergen === "milk")).toBe(true);
    expect(result.conflicts.every((c) => c.ingredientId.length > 0)).toBe(true);
  });

  it("is safe when no allergies are selected, without flagging unknowns", () => {
    const result = assessRecipeAllergens(syntheticRecipe(["mystery-powder"]), []);
    expect(result.status).toBe("safe");
  });

  it("fails closed on an unclassified ingredient", () => {
    const result = assessRecipeAllergens(syntheticRecipe(["mystery-powder"]), ["milk"]);
    expect(result.status).toBe("unknown");
    expect(result.unknownIngredientIds).toEqual(["mystery-powder"]);
  });

  it("counts optional add-ins as real ingredients", () => {
    const optionalMilk = RECIPES.find(
      (r) => r.ingredients.some((i) => i.optional && i.ingredientId === "paneer"),
    );
    if (!optionalMilk) return;
    expect(assessRecipeAllergens(optionalMilk, ["milk"]).status).toBe("unsafe");
  });

  it("detects multiple allergens independently", () => {
    const recipe = recipeWith("egg");
    const result = assessRecipeAllergens(recipe, ["egg", "milk"]);
    expect(result.status).toBe("unsafe");
    const allergens = new Set(result.conflicts.map((c) => c.allergen));
    for (const id of allergens) expect(["egg", "milk"]).toContain(id);
  });

  it("does not let an unrecognised stored id become a safe policy decision", () => {
    const recipe = recipeWith("paneer");
    // Ingredient-level assessment only understands canonical ids.
    expect(assessRecipeAllergens(recipe, ["dairy"]).status).toBe("safe");
    // The policy and every surface must fail closed instead.
    expect(isRecipeAllergenSafe(recipe, ["dairy"])).toBe(false);
    const decision = evaluateRecipe(recipe, {
      diet: "non-vegetarian",
      allergies: ["dairy"],
    });
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("unrecognized_preferences");
  });
});

describe("diet gates", () => {
  it("vegetarian excludes egg and meat", () => {
    for (const recipe of RECIPES) {
      if (recipe.diet !== "veg") expect(dietAllows(recipe, "vegetarian")).toBe(false);
      else expect(dietAllows(recipe, "vegetarian")).toBe(true);
    }
  });

  it("eggetarian includes egg but excludes meat", () => {
    const egg = recipeWith("egg");
    const chicken = recipeWith("chicken-breast");
    expect(dietAllows(egg, "eggetarian")).toBe(true);
    expect(dietAllows(chicken, "eggetarian")).toBe(false);
  });

  it("non-vegetarian allows everything", () => {
    for (const recipe of RECIPES) expect(dietAllows(recipe, "non-vegetarian")).toBe(true);
  });

  it("fails closed for an unsupported diet value (vegan is not supported)", () => {
    const chicken = recipeWith("chicken-breast");
    expect(dietAllows(chicken, "vegan" as DietPreference)).toBe(false);
    expect(RECIPES.some((r) => (r.diet as string) === "vegan")).toBe(false);
  });

  it("excludes the right thing through evaluateRecipe", () => {
    const chicken = recipeWith("chicken-breast");
    const decision = evaluateRecipe(chicken, {
      diet: "eggetarian",
      allergies: [],
      allergyStatus: "confirmed_none",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("diet");
    expect(decision.reason).toBeTruthy();
  });
});

describe("single and multiple allergies", () => {
  it("excludes every milk-containing recipe for a milk allergy", () => {
    const recipe = recipeWith("paneer");
    const decision = evaluateRecipe(recipe, {
      diet: "non-vegetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("allergen");
    expect(decision.reason).toMatch(/milk/i);
  });

  it("excludes a peanut recipe for a peanut allergy only", () => {
    const peanut = RECIPES.find((r) => r.id === "peanut-chaat")!;
    expect(isRecipeAllergenSafe(peanut, ["peanut"])).toBe(false);
    expect(isRecipeAllergenSafe(peanut, ["milk"])).toBe(true);
  });

  it("applies both allergens at once", () => {
    const pool = RECIPES.filter(
      (r) => contains(r, "paneer") || contains(r, "peanut"),
    );
    const { allowed } = filterForUser(pool, {
      diet: "non-vegetarian",
      allergies: ["milk", "peanut"],
      allergyStatus: "confirmed_selection",
    });
    expect(allowed).toEqual([]);
  });

  it("keeps unrelated recipes allowed", () => {
    const plain = RECIPES.find((r) => isRecipeAllergenSafe(r, ["milk"]));
    expect(plain).toBeDefined();
    expect(isRecipeAllergenSafe(plain!, ["milk"])).toBe(true);
  });
});

describe("unknown allergen information fails closed", () => {
  it("refuses a recipe containing an unclassified ingredient", () => {
    const decision = evaluateRecipe(syntheticRecipe(["mystery-powder"]) as unknown as Recipe, {
      diet: "non-vegetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("unknown_allergen");
  });

  it("allows the same recipe when no allergy is selected", () => {
    const decision = evaluateRecipe(syntheticRecipe(["mystery-powder"]) as unknown as Recipe, {
      diet: "non-vegetarian",
      allergies: [],
      allergyStatus: "confirmed_none",
    });
    expect(decision.allowed).toBe(true);
  });

  it("exposes the unknown ingredient in the safety summary", () => {
    expect(recipeSafety(syntheticRecipe(["a", "b"]), ["egg"]).unknownIngredientIds).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("entry points", () => {
  const assertNoMilk = (recipes: Recipe[]) => {
    for (const recipe of recipes) {
      expect(contains(recipe, "paneer")).toBe(false);
      expect(contains(recipe, "milk")).toBe(false);
      expect(contains(recipe, "curd")).toBe(false);
    }
  };

  it("recommend() never returns an allergen or diet violation", () => {
    const recs = recommend({
      hasIds: ["egg", "tomato", "onion", "rice", "potato", "green-chili", "chicken-breast"],
      intents: [],
      timeMax: 0,
      budgetMax: 0,
      servings: 2,
      diet: "eggetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(recs.length).toBeGreaterThan(0);
    for (const rec of recs) {
      expect(contains(rec.recipe, "chicken-breast")).toBe(false);
      expect(contains(rec.recipe, "paneer")).toBe(false);
      expect(contains(rec.recipe, "milk")).toBe(false);
      expect(contains(rec.recipe, "curd")).toBe(false);
    }
  });

  it("recommend() returns nothing rather than an unsafe dish", () => {
    const recs = recommend({
      hasIds: ["paneer", "tomato", "onion"],
      intents: [],
      timeMax: 0,
      budgetMax: 0,
      servings: 2,
      diet: "eggetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(recs).toEqual([]);
  });

  it("nearRecipes() and chooseForMe() use the same gate", () => {
    const filters = {
      hasIds: ["rice", "tomato"],
      intents: [] as Intent[],
      timeMax: 0,
      budgetMax: 0,
      servings: 2,
      diet: "vegetarian" as const,
      allergies: ["peanut"],
      allergyStatus: "confirmed_selection" as const,
    };
    for (const near of nearRecipes({ ...filters, intents: [] }, 10)) {
      expect(near.recipe.diet).toBe("veg");
      expect(contains(near.recipe, "peanut")).toBe(false);
    }
    const chosen = chooseForMe({ ...filters, hasIds: ["paneer", "tomato", "onion"] });
    if (chosen) {
      expect(chosen.recipe.diet).toBe("veg");
      expect(contains(chosen.recipe, "peanut")).toBe(false);
    }
  });

  it("filterRecipes() (Discover) applies the allergy gate", () => {
    const results = filterRecipes({
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(results.length).toBeGreaterThan(0);
    assertNoMilk(results);
  });

  it("search() applies diet and allergies, and can return empty", () => {
    const results = searchRecipes("paneer", { diet: "eggetarian", allergies: ["milk"] });
    expect(results).toEqual([]);
    expect(searchRecipes("chicken", { diet: "vegetarian", allergies: [] })).toEqual([]);
  });

  it("Discover categories are filtered per preference", () => {
    const vegCats = discoverCategories({
      diet: "vegetarian",
      allergies: [],
      allergyStatus: "confirmed_none",
    });
    expect(vegCats.length).toBeGreaterThan(0);
    for (const cat of vegCats) {
      for (const recipe of cat.recipes) expect(recipe.diet).toBe("veg");
    }

    const milkFree = discoverCategories({
      diet: "eggetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    for (const cat of milkFree) assertNoMilk(cat.recipes);
  });

  it("Home editorial rows (the former diet bug) contain no meat for the guest default", () => {
    // The guest default is `needs_review`, so Home's editorial rows come from
    // the general-browsing path (diet-filtered, allergy not asserted).
    const editorial = browseCatalog(
      RECIPES.filter((r) => r.category !== "drink"),
      GUEST,
    ).sort(
      (a, b) => computeNutrition(b, 1).protein - computeNutrition(a, 1).protein,
    );
    expect(editorial.length).toBeGreaterThan(0);
    for (const recipe of editorial) expect(recipe.diet).not.toBe("nonveg");
  });

  it("empty results produce an explanation, not silence", () => {
    const pool = [RECIPES.find((r) => r.diet === "veg" && contains(r, "paneer"))!];
    const { allowed, excluded } = filterForUser(pool, {
      diet: "vegetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(allowed).toEqual([]);
    expect(allergyExclusionCount(excluded)).toBe(1);
    expect(allergyExclusionNote(excluded)).toMatch(/hidden for you/i);
  });

  it("diet exclusions alone do not claim an allergy reason", () => {
    const chicken = recipeWith("chicken-breast");
    const { excluded } = filterForUser([chicken], {
      diet: "vegetarian",
      allergies: [],
      allergyStatus: "confirmed_none",
    });
    expect(allergyExclusionCount(excluded)).toBe(0);
    expect(allergyExclusionNote(excluded)).toBeNull();
  });

  it("explains a directly-opened unsafe recipe", () => {
    const paneer = recipeWith("paneer");
    expect(
      unsafeRecipeReason(paneer, {
        diet: "non-vegetarian",
        allergies: ["milk"],
        allergyStatus: "confirmed_selection",
      }),
    ).toMatch(/milk/i);
    expect(
      unsafeRecipeReason(paneer, {
        diet: "non-vegetarian",
        allergies: [],
        allergyStatus: "confirmed_none",
      }),
    ).toBeNull();
  });
});

describe("safety of the policy itself", () => {
  it("never mutates preferences or recipes", () => {
    const prefs = { diet: "eggetarian" as const, allergies: ["milk"] };
    const sample = [...RECIPES.slice(0, 20)];
    const snapshot = prefs.allergies.slice();
    filterForUser(sample, prefs);
    expect(prefs.allergies).toEqual(snapshot);
    expect(sample).toHaveLength(20);
  });

  it("does not touch nutrition", () => {
    const recipe = recipeWith("paneer");
    const before = computeNutrition(recipe, 2);
    filterForUser([recipe], { diet: "vegetarian", allergies: ["milk"] });
    expect(computeNutrition(recipe, 2)).toEqual(before);
  });

  it("keeps guest defaults authoritative and explicit", () => {
    expect(GUEST.diet).toBe("eggetarian");
    expect(GUEST.allergies).toEqual([]);
    expect(GUEST.allergyStatus).toBe("needs_review");
    expect(ALLERGENS).toHaveLength(10);
  });
});

describe("generic oil is unknown (B0.1)", () => {
  it("fails closed for peanut, sesame and mustard allergies", () => {
    const recipe = syntheticRecipe(["oil"]) as unknown as Recipe;
    for (const allergen of ["peanut", "sesame", "mustard"]) {
      expect(assessRecipeAllergens(recipe, [allergen]).status).toBe("unknown");
      expect(isRecipeAllergenSafe(recipe, [allergen])).toBe(false);
    }
  });

  it("does not exclude an oil-only dish for unrelated allergies", () => {
    const recipe = syntheticRecipe(["oil"]) as unknown as Recipe;
    expect(assessRecipeAllergens(recipe, ["milk"]).status).toBe("safe");
    expect(isRecipeAllergenSafe(recipe, ["milk"])).toBe(true);
  });

  it("is safe when no allergy is selected", () => {
    const recipe = syntheticRecipe(["oil"]) as unknown as Recipe;
    expect(assessRecipeAllergens(recipe, []).status).toBe("safe");
  });

  it("is marked unknown in the registry, not allergen-free", () => {
    const profile = allergenProfile("oil");
    expect(profile).toBeDefined();
    expect(profile!.allergens).toEqual([]);
    expect(profile!.unknown).toBeUndefined();
    expect(profile!.unknownFor).toEqual(["peanut", "sesame", "mustard"]);
  });

  it("does not trigger an allergen conflict it cannot name", () => {
    const recipe = syntheticRecipe(["oil"]) as unknown as Recipe;
    expect(assessRecipeAllergens(recipe, ["peanut"]).conflicts).toEqual([]);
    expect(assessRecipeAllergens(recipe, ["peanut"]).unknownIngredientIds).toEqual([
      "oil",
    ]);
  });
});
