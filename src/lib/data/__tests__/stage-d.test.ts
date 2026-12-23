import { describe, expect, it } from "vitest";
import { INGREDIENTS, findIngredient } from "@/lib/data/ingredients";
import { getRecipe, RECIPE_COUNT } from "@/lib/data/recipes";
import { scaledQuantity } from "@/lib/engine/units";
import { computeNutrition } from "@/lib/engine/nutrition";
import { matchRecipes } from "@/lib/engine/match";
import { INGREDIENT_ALLERGENS } from "@/lib/food/allergens";
import { resolveCanonicalTerm } from "@/lib/food/canonical-food";
import { isPrimaryMealRole, mealRoleAllowsContext } from "@/lib/food/recommendation-policy";

const NEW_IDS = [
  "ragda-chaat",
  "whole-green-moong-dhokla",
  "paneer-sprouts-sandwich",
  "paneer-bhurji-rice-raita",
  "quick-homemade-kimchi",
  "no-maida-no-yeast-bread",
  "choco-nut-energy-balls",
  "instant-amla-candy",
  "vrat-sabudana-khichdi",
  "high-fiber-oats-chilla",
  "malai-chole",
  "amritsari-paneer-bhurji",
  "aloo-tikka-masala",
  "instant-sambhar-premix",
  "maharashtrian-masala-khichdi",
  "layered-matar-kachori",
  "shahi-tukda-rolls",
  "crispy-corn-chaat",
  "masala-peanuts",
  "paneer-stuffed-moong-dal-chilla",
  "poha-cutlets",
  "besan-toast",
  "ragi-vegetable-dosa",
  "sprouted-kala-chana-chaat",
  "bharli-vangi",
  "sprouted-matki-usal",
  "soya-chunk-pulao",
  "dahi-tadka",
  "maharashtrian-thecha",
  "raw-mango-mint-chutney",
  "flaxseed-garlic-chutney",
  "poha-chivda",
  "corn-cheese-tikki",
  "masala-makhana",
  "banana-oat-pancakes",
  "dates-dry-fruit-barfi",
  "badam-milk",
];

const HELD_KULFI_IDS = [
  "kulfi-saffron-pistachio",
  "kulfi-rose",
  "kulfi-mango",
  "kulfi-paan",
  "kulfi-chocolate",
];

describe("Stage D recipe expansion", () => {
  it("reaches the approved 210-recipe catalog and keeps Kulfi held", () => {
    expect(RECIPE_COUNT).toBe(210);
    for (const id of NEW_IDS) expect(getRecipe(id), id).toBeDefined();
    for (const id of HELD_KULFI_IDS) expect(getRecipe(id), id).toBeUndefined();
    expect(getRecipe("palak-paneer")).toBeDefined();
    expect(getRecipe("masala-chaas")).toBeDefined();
  });

  it("classifies every new ingredient for allergens and every active recipe role", () => {
    expect(INGREDIENTS.length).toBe(144);
    for (const ing of INGREDIENTS) {
      // dosakaya is the documented fail-closed legacy gap; every Stage D
      // addition must carry an explicit profile.
      if (ing.id === "dosakaya") continue;
      expect(INGREDIENT_ALLERGENS[ing.id], `${ing.id} allergen profile`).toBeDefined();
    }
    expect(INGREDIENT_ALLERGENS.hing!.allergens).toContain("wheat");
    expect(INGREDIENT_ALLERGENS["goda-masala"]!.allergens).toEqual(
      expect.arrayContaining(["sesame", "wheat"]),
    );
    for (const id of NEW_IDS) {
      expect(getRecipe(id)?.mealRole, id).toBeDefined();
    }
  });

  it("moves fruit-salt aliases off baking-soda without changing recipe references", () => {
    const eno = resolveCanonicalTerm("eno");
    expect(eno.outcome).toBe("resolved");
    if (eno.outcome === "resolved") expect(eno.food.ingredientId).toBe("fruit-salt");
    const fruitSalt = resolveCanonicalTerm("fruit salt");
    expect(fruitSalt.outcome).toBe("resolved");
    if (fruitSalt.outcome === "resolved") expect(fruitSalt.food.ingredientId).toBe("fruit-salt");
    const soda = resolveCanonicalTerm("baking soda");
    expect(soda.outcome).toBe("resolved");
    if (soda.outcome === "resolved") expect(soda.food.ingredientId).toBe("baking-soda");
    const existingDhokla = getRecipe("dhokla");
    expect(existingDhokla?.ingredients.some((l) => l.ingredientId === "baking-soda")).toBe(true);
    expect(findIngredient("makhana")?.aliases.join(" ")).not.toContain("lotus seeds");
  });

  it("scales new recipes from their own serving baseline, not a fixed 2", () => {
    const r = getRecipe("whole-green-moong-dhokla")!;
    expect(r.servings).toBe(4);
    const line = r.ingredients[0]!;
    expect(scaledQuantity(line, r.servings, r.servings)).toBeCloseTo(line.qty);
    expect(scaledQuantity(line, r.servings * 2, r.servings)).toBeCloseTo(line.qty * 2);
    const base = computeNutrition(r, r.servings).calories;
    const doubled = computeNutrition(r, r.servings * 2).calories;
    expect(doubled).toBeCloseTo(base, 0);
    for (const target of [1, 2, 3, 4, 6]) {
      expect(computeNutrition(r, target).calories).toBeGreaterThan(0);
    }
  });

  it("keeps condiments, premixes and sides out of primary recommendations", () => {
    expect(isPrimaryMealRole(getRecipe("maharashtrian-thecha")!)).toBe(false);
    expect(isPrimaryMealRole(getRecipe("instant-sambhar-premix")!)).toBe(false);
    expect(isPrimaryMealRole(getRecipe("dahi-tadka")!)).toBe(false);
    expect(isPrimaryMealRole(getRecipe("quick-homemade-kimchi")!)).toBe(false);
    const matches = matchRecipes({
      hasIds: INGREDIENTS.map((i) => i.id),
      intents: [],
      timeMax: 0,
      budgetMax: 0,
      servings: 2,
      diet: "vegetarian",
      allergyStatus: "confirmed_none",
    });
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) {
      expect(isPrimaryMealRole(m.recipe), m.recipe.id).toBe(true);
    }
  });

  it("uses every added ingredient and preserves required recipe records", () => {
    const ADDED_IDS = [
      "dried-white-peas", "whole-green-moong", "moong-sprouts", "sprouted-black-chickpeas",
      "sprouted-moth-beans", "chana-dal", "roasted-chana-dal", "cooked-rice", "ragi-flour",
      "sesame-seeds", "flaxseeds", "pumpkin-seeds", "sunflower-seeds", "almonds", "pistachios",
      "dates", "raisins", "dry-coconut", "makhana", "cocoa-powder", "peanut-butter", "amla",
      "raw-mango", "napa-cabbage", "hung-curd", "whole-wheat-bread", "fruit-salt", "baking-powder",
      "jaggery", "rock-salt", "black-salt", "hing", "ajwain", "bay-leaf", "cardamom", "cloves",
      "coriander-seeds", "fenugreek-seeds", "dry-red-chilli", "gochugaru", "fennel-seeds", "amchur",
      "goda-masala", "dry-ginger-powder", "ginger-chilli-paste", "oregano", "chilli-flakes",
      "tamarind-powder", "saffron",
    ];
    const newRecipes = NEW_IDS.map((id) => getRecipe(id)!);
    const used = new Set(newRecipes.flatMap((r) => r.ingredients.map((line) => line.ingredientId)));
    for (const id of ADDED_IDS) expect(used.has(id), `unused added ingredient ${id}`).toBe(true);
    const has = (recipeId: string, ingredientId: string) =>
      getRecipe(recipeId)!.ingredients.some((line) => line.ingredientId === ingredientId);
    const required: [string, string][] = [
      ["whole-green-moong-dhokla", "hing"],
      ["whole-green-moong-dhokla", "fruit-salt"],
      ["quick-homemade-kimchi", "rock-salt"],
      ["quick-homemade-kimchi", "gochugaru"],
      ["choco-nut-energy-balls", "cashew"],
      ["dahi-tadka", "hing"],
      ["flaxseed-garlic-chutney", "sesame-seeds"],
      ["flaxseed-garlic-chutney", "flaxseeds"],
      ["flaxseed-garlic-chutney", "garlic"],
      ["flaxseed-garlic-chutney", "cumin"],
      ["flaxseed-garlic-chutney", "chili-powder"],
      ["flaxseed-garlic-chutney", "salt"],
      ["bharli-vangi", "tamarind"],
      ["masala-makhana", "ghee"],
      ["whole-green-moong-dhokla", "coriander-leaves"],
      ["high-fiber-oats-chilla", "tomato"],
      ["high-fiber-oats-chilla", "green-chili"],
      ["aloo-tikka-masala", "cream"],
      ["paneer-stuffed-moong-dal-chilla", "tomato"],
      ["poha-cutlets", "peanut"],
      ["masala-peanuts", "curry-leaves"],
      ["maharashtrian-thecha", "cumin"],
      ["maharashtrian-thecha", "lemon"],
      ["besan-toast", "green-chili"],
      ["crispy-corn-chaat", "capsicum"],
      ["corn-cheese-tikki", "besan"],
      ["instant-amla-candy", "dry-ginger-powder"],
      ["instant-amla-candy", "black-salt"],
      ["high-fiber-oats-chilla", "ajwain"],
      ["shahi-tukda-rolls", "almonds"],
      ["instant-sambhar-premix", "hing"],
      ["instant-sambhar-premix", "tamarind-powder"],
      ["layered-matar-kachori", "fennel-seeds"],
      ["layered-matar-kachori", "amchur"],
      ["layered-matar-kachori", "ginger-chilli-paste"],
      ["besan-toast", "ajwain"],
      ["sprouted-kala-chana-chaat", "black-salt"],
      ["bharli-vangi", "sesame-seeds"],
      ["sprouted-matki-usal", "hing"],
      ["soya-chunk-pulao", "bay-leaf"],
      ["soya-chunk-pulao", "cloves"],
      ["maharashtrian-thecha", "hing"],
      ["maharashtrian-thecha", "dry-red-chilli"],
      ["raw-mango-mint-chutney", "black-salt"],
      ["poha-cutlets", "ginger-chilli-paste"],
      ["poha-cutlets", "amchur"],
      ["poha-chivda", "roasted-chana-dal"],
      ["poha-chivda", "raisins"],
      ["poha-chivda", "dry-coconut"],
      ["poha-chivda", "amchur"],
      ["corn-cheese-tikki", "sesame-seeds"],
      ["corn-cheese-tikki", "flaxseeds"],
      ["corn-cheese-tikki", "oregano"],
      ["corn-cheese-tikki", "chilli-flakes"],
      ["masala-makhana", "black-salt"],
      ["dates-dry-fruit-barfi", "pumpkin-seeds"],
      ["dates-dry-fruit-barfi", "sunflower-seeds"],
      ["badam-milk", "jaggery"],
    ];
    for (const [recipeId, ingredientId] of required) {
      expect(has(recipeId, ingredientId), `${recipeId} must include ${ingredientId}`).toBe(true);
    }
    // Explicit default variants: no source-optional substitution was silent.
    // #7 source allows walnuts or cashews; cashew is the documented variant.
    expect(has("choco-nut-energy-balls", "cashew")).toBe(true);
    expect(has("choco-nut-energy-balls", "pistachios")).toBe(false);
    expect(has("aloo-tikka-masala", "curd")).toBe(false);
    expect(has("corn-cheese-tikki", "corn-flour")).toBe(false);
    expect(has("badam-milk", "sugar")).toBe(false);
    // D.3 owner-approved source corrections.
    expect(has("bharli-vangi", "tamarind-powder")).toBe(false);
    expect(getRecipe("bharli-vangi")?.steps.some((s) => /tamarind pulp/i.test(s.text))).toBe(true);
    expect(has("flaxseed-garlic-chutney", "tamarind-powder")).toBe(false);
    expect(has("flaxseed-garlic-chutney", "dry-red-chilli")).toBe(false);
    expect(has("flaxseed-garlic-chutney", "oil")).toBe(false);
    expect(has("flaxseed-garlic-chutney", "water")).toBe(false);
    const flaxSteps = getRecipe("flaxseed-garlic-chutney")?.steps.map((s) => s.text).join(" ") ?? "";
    expect(flaxSteps).toMatch(/coarse/);
    expect(flaxSteps).not.toMatch(/tamarind/i);
    expect(getRecipe("flaxseed-garlic-chutney")?.description).toMatch(/dry/i);
    // Steps describe the same canonical variant as the ingredient list.
    expect(getRecipe("badam-milk")?.steps.some((s) => /sugar/i.test(s.text))).toBe(false);
    expect(getRecipe("badam-milk")?.steps.some((s) => /jaggery/i.test(s.text))).toBe(true);
    expect(has("banana-oat-pancakes", "cinnamon")).toBe(true);
    expect(has("banana-oat-pancakes", "cardamom")).toBe(false);
    expect(getRecipe("banana-oat-pancakes")?.steps.some((s) => /cardamom/i.test(s.text))).toBe(false);
    expect(getRecipe("choco-nut-energy-balls")?.steps.some((s) => /cashew/i.test(s.text))).toBe(true);
    expect(getRecipe("choco-nut-energy-balls")?.steps.some((s) => /pistachio/i.test(s.text))).toBe(false);
  });

  it("applies role eligibility per requested meal context", () => {
    const id = (recipeId: string) => getRecipe(recipeId)!;
    // Standalone meal context excludes small roles, snacks, desserts and drinks.
    for (const small of [
      "maharashtrian-thecha",
      "instant-sambhar-premix",
      "dahi-tadka",
      "quick-homemade-kimchi",
      "instant-amla-candy",
      "shahi-tukda-rolls",
      "badam-milk",
    ]) {
      expect(mealRoleAllowsContext(id(small), "meal"), small).toBe(false);
    }
    expect(mealRoleAllowsContext(id("maharashtrian-thecha"), "condiment")).toBe(true);
    expect(mealRoleAllowsContext(id("instant-sambhar-premix"), "premix")).toBe(true);
    expect(mealRoleAllowsContext(id("dahi-tadka"), "side")).toBe(true);
    expect(mealRoleAllowsContext(id("quick-homemade-kimchi"), "side")).toBe(true);
    expect(mealRoleAllowsContext(id("instant-amla-candy"), "snack")).toBe(true);
    expect(mealRoleAllowsContext(id("shahi-tukda-rolls"), "dessert")).toBe(true);
    expect(mealRoleAllowsContext(id("badam-milk"), "beverage")).toBe(true);
    expect(mealRoleAllowsContext(id("paneer-bhurji-rice-raita"), "lunch")).toBe(true);
    expect(mealRoleAllowsContext(id("paneer-bhurji-rice-raita"), "dinner")).toBe(true);
    expect(mealRoleAllowsContext(id("whole-green-moong-dhokla"), "breakfast")).toBe(true);
    expect(mealRoleAllowsContext(id("whole-green-moong-dhokla"), "dinner")).toBe(false);

    const base = {
      hasIds: INGREDIENTS.map((i) => i.id),
      intents: [] as [],
      timeMax: 0,
      budgetMax: 0,
      servings: 2,
      diet: "vegetarian" as const,
      allergyStatus: "confirmed_none" as const,
    };
    const mealIds = new Set(matchRecipes(base).map((m) => m.recipe.id));
    expect(mealIds.has("instant-amla-candy")).toBe(false);
    expect(mealIds.has("badam-milk")).toBe(false);
    expect(mealIds.has("maharashtrian-thecha")).toBe(false);
    const snackIds = new Set(matchRecipes({ ...base, mealContext: "snack" }).map((m) => m.recipe.id));
    expect(snackIds.has("instant-amla-candy")).toBe(true);
    expect(snackIds.has("badam-milk")).toBe(false);
    const drinkIds = new Set(matchRecipes({ ...base, mealContext: "beverage" }).map((m) => m.recipe.id));
    expect(drinkIds.has("badam-milk")).toBe(true);
    expect(drinkIds.has("instant-amla-candy")).toBe(false);
  });

  it("keeps every new recipe nutrition calculation complete and honest", () => {
    for (const id of NEW_IDS) {
      const r = getRecipe(id)!;
      const n = computeNutrition(r, r.servings);
      expect(n.availability.calories, `${id} calories availability`).not.toBe("unavailable");
      expect(n.complete, `${id} complete`).not.toBe(false);
      expect(n.unresolved ?? [], `${id} unresolved`).toEqual([]);
      if (r.tags.includes("high-protein")) expect(n.protein).toBeGreaterThanOrEqual(20);
    }
  });
});
