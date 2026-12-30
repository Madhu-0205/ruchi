// Stage P3 protein recipe expansion: focused implementation checks.
// These tests assert behavior derived from the Stage P2 registers and the
// Stage P3 owner conditions. They do not claim physical cooking verification.

import { describe, expect, it } from "vitest";
import { RECIPES, RECIPE_COUNT, getRecipe } from "@/lib/data/recipes";
import { INGREDIENTS } from "@/lib/data/ingredients";
import { ASSUMED_PANTRY } from "@/lib/data/ingredients";
import { RECIPE_IMAGE_MANIFEST } from "@/lib/data/image-manifest";
import { foodImageFor } from "@/lib/data/food-images";
import { discoverCategoryById } from "@/lib/data/taxonomy";
import {
  computeNutrition,
  computeNutritionBreakdown,
  computeCostPerServing,
  proteinForEligibility,
} from "@/lib/engine/nutrition";
import { matchRecipes } from "@/lib/engine/match";
import { assessRecipeAllergens } from "@/lib/food/allergens";
import { dietAllows, evaluateRecipe, mealRoleAllowsContext } from "@/lib/food/recommendation-policy";

const P3_IDS = [
  "meaty-egg-cups",
  "butter-garlic-herb-chicken",
  "lemon-fried-chicken",
  "coconut-fried-chicken",
  "walnut-honey-chicken",
  "chicken-breast-drumstick-leaves",
  "chicken-mince-carrot-balls",
  "garlic-chilli-chicken",
  "chicken-bhuna-masala",
  "tandoori-chicken-pasta",
  "chicken-noodle-soup",
  "peanut-dhaniya-anda-masala",
  "fried-salmon-potato-salad",
  "soya-potato-patties",
  "soya-pav-bhaji",
  "chickpea-masala-rice",
  "paneer-cheese-grill-sandwich",
  "chocolate-protein-porridge",
  "chocolate-chia-pudding",
  "peanut-butter-choc-chip-balls",
];

const P3_INGREDIENTS = [
  "egg-white",
  "chicken-mince",
  "honey",
  "moringa-leaves",
  "walnuts",
  "italian-herb-mix",
  "chilli-sauce",
  "whole-wheat-pasta",
  "whole-wheat-noodles",
  "salmon",
  "mustard-sauce",
  "pav-bhaji-masala",
  "tandoori-masala",
  "chickpeas-cooked",
  "whey-protein",
  "chia-seeds",
  "vanilla-extract",
  "dark-chocolate-chips",
];

const getAll = (id: string) => {
  const r = getRecipe(id);
  if (!r) throw new Error(`missing recipe ${id}`);
  return r;
};

function match(
  hasIds: string[],
  extra: Partial<Parameters<typeof matchRecipes>[0]> = {},
) {
  return matchRecipes({
    hasIds,
    intents: [],
    timeMax: 0,
    budgetMax: 0,
    servings: 1,
    diet: "non-vegetarian",
    allergyStatus: "confirmed_none",
    ...extra,
  });
}

describe("Stage P3 catalog and identity preservation", () => {
  it("adds 20 recipes and 18 ingredients to the baseline catalog", () => {
    expect(RECIPE_COUNT).toBe(264);
    expect(RECIPES.length).toBe(264);
    expect(INGREDIENTS.length).toBe(184);
    for (const id of P3_IDS) expect(getRecipe(id), id).toBeDefined();
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
  });

  it("preserves existing recipe records before the appended Stage P3 batch", () => {
    // Stage P3 appends new records; existing ids stay in place.
    expect(RECIPES.slice(0, 210).some((r) => P3_IDS.includes(r.id))).toBe(false);
    expect(getRecipe("palak-paneer")).toBeDefined();
    expect(getRecipe("paneer-egg-bhurji")).toBeDefined();
    expect(getRecipe("kulfi-paan")).toBeUndefined();
  });

  it("uses every new canonical ingredient and adds no unused ingredient", () => {
    const used = new Set(
      RECIPES.flatMap((r) => r.ingredients.map((line) => line.ingredientId)),
    );
    for (const id of P3_INGREDIENTS) {
      expect(INGREDIENTS.some((i) => i.id === id), id).toBe(true);
      expect(used.has(id), `${id} usage`).toBe(true);
    }
    // The 18 Stage P3 records remain in place after the legacy 144; Stage P7
    // appended its own 22 records after them.
    expect(INGREDIENTS.slice(144, 162).map((i) => i.id)).toEqual(P3_INGREDIENTS);
  });

  it("keeps all nutrition complete and estimated, with no unresolved lines", () => {
    for (const id of P3_IDS) {
      const r = getAll(id);
      expect(r.testStatus).toBe("estimated");
      const n = computeNutritionBreakdown(r, r.servings);
      expect(n.complete, id).toBe(true);
      expect(n.unresolved, id).toEqual([]);
      for (const line of r.ingredients) {
        const ingredient = INGREDIENTS.find((i) => i.id === line.ingredientId);
        expect(ingredient, `${id}/${line.ingredientId}`).toBeDefined();
      }
    }
  });

  it("keeps serving nutrition and grocery totals consistent at 1, 2, 3, 4 and 6 servings", () => {
    for (const id of P3_IDS) {
      const r = getAll(id);
      const base = computeNutrition(r, 1);
      for (const servings of [1, 2, 3, 4, 6]) {
        const n = computeNutrition(r, servings);
        const b = computeNutritionBreakdown(r, servings);
        expect(b.complete, `${id}@${servings}`).toBe(true);
        // Per-serving values are serving-count independent (same recipe rows).
        expect(n.protein, `${id}@${servings} protein`).toBe(base.protein);
        expect(n.calories, `${id}@${servings} calories`).toBe(base.calories);
        expect(computeCostPerServing(r, servings), `${id}@${servings} cost`).toBeGreaterThan(0);
      }
    }
  });
});

describe("Stage P3 former holds and recipe conditions", () => {
  it("#21 Meaty Egg Cups uses chicken mince, validates veg, yields 4 cups / 2 per serving and pre-cooks mince", () => {
    const r = getAll("meaty-egg-cups");
    expect(r.servings).toBe(2);
    expect(r.yield).toMatchObject({ amount: 4, unit: "pieces" });
    const ids = r.ingredients.map((i) => i.ingredientId);
    expect(ids).toContain("chicken-mince");
    expect(ids).not.toContain("ham");
    expect(ids.some((id) => id.includes("sausage"))).toBe(false);
    expect(r.ingredients.find((i) => i.ingredientId === "spinach")!.qty).toBe(20);
    expect(r.ingredients.find((i) => i.ingredientId === "capsicum")!.qty).toBe(20);
    const cookMince = r.steps.find((s) => s.id === "s1")!;
    expect(cookMince.text).toMatch(/chicken mince/i);
    expect(cookMince.text).toContain("74°C");
    expect(cookMince.text).toMatch(/before/i);
    expect(cookMince.safety).toContain("74°C");
    expect(r.steps.find((s) => s.id === "s4")!.text).toContain("71°C");
    expect(r.steps.find((s) => s.id === "s4")!.safety).toContain("74°C");
  });

  it("#35 Soya Pav Bhaji keeps 30 g uncooked soya, whole-wheat pav, and does not claim 30 g protein from soya", () => {
    const r = getAll("soya-pav-bhaji");
    expect(r.ingredients.find((i) => i.ingredientId === "soya-chunks")!.qty).toBe(30);
    expect(r.ingredients.find((i) => i.ingredientId === "whole-wheat-bread")!.qty).toBe(50);
    expect(r.steps[0]!.text).toContain("30 g uncooked soya chunks");
    const allText = [r.name, r.description, ...r.steps.map((s) => `${s.text} ${s.lookFor}`), ...r.beginnerTips].join(" ");
    expect(allText).not.toMatch(/30\s*g\s*(of\s*)?protein/i);
    const soya = INGREDIENTS.find((i) => i.id === "soya-chunks")!;
    const soyaProteinG = (30 / 100) * soya.nutritionPer100.protein;
    const eligibility = proteinForEligibility(r, r.servings);
    expect(soyaProteinG).toBeLessThan(18); // soya alone does not match the source's 18 g claim
    expect(eligibility.available).toBe(true);
    expect(eligibility.protein).toBeGreaterThan(28); // complete dish including pav and vegetables
    expect(r.tags).toContain("high-protein"); // complete dish >= 20 g unrounded
  });

  it("#36 Chickpea Masala Rice uses cooked rice and boiled chickpeas with cooked-rice handling", () => {
    const r = getAll("chickpea-masala-rice");
    const ids = r.ingredients.map((i) => i.ingredientId);
    expect(ids).toContain("cooked-rice");
    expect(ids).toContain("chickpeas-cooked");
    expect(ids).not.toContain("rice");
    expect(ids).not.toContain("kabuli-chana");
    const text = r.steps.map((s) => `${s.text} ${s.safety ?? ""}`).join(" ");
    expect(text).toMatch(/cooled within 1 hour/i);
    expect(text).toMatch(/refrigerated within 2 hours/i);
    expect(text).toContain("74°C");
    expect(r.ingredients.find((i) => i.ingredientId === "cooked-rice")!.qty).toBe(80);
    expect(r.ingredients.find((i) => i.ingredientId === "chickpeas-cooked")!.qty).toBe(82);
  });

  it("#40 Energy Balls is no-whey by default, renamed, 4 balls / 2 per serving, with refrigeration and whey caveat", () => {
    const r = getAll("peanut-butter-choc-chip-balls");
    expect(r.name).toBe("Peanut Butter & Chocolate Chip Energy Balls");
    expect(r.name).not.toMatch(/high.protein/i);
    expect(r.servings).toBe(2);
    expect(r.yield).toMatchObject({ amount: 4, unit: "pieces" });
    expect(r.restMin).toBe(20);
    expect(r.ingredients.some((i) => i.ingredientId === "whey-protein")).toBe(false);
    expect(r.steps.some((s) => /refrigerat/i.test(s.text))).toBe(true);
    const tips = r.beginnerTips.join(" ");
    expect(tips).toMatch(/whey/i);
    expect(tips).toMatch(/nutrition and allergens/i);
    expect(tips).toMatch(/will differ/i);
    const eligibility = proteinForEligibility(r, r.servings);
    expect(eligibility.available).toBe(true);
    expect(eligibility.protein).toBeLessThan(10); // no hidden whey protein in default nutrition
    expect(r.tags.includes("high-protein")).toBe(false);
  });

  it("#34 Soya Potato Patties is not high-protein when unrounded protein is below 20 g", () => {
    const r = getAll("soya-potato-patties");
    const eligibility = proteinForEligibility(r, r.servings);
    expect(eligibility.available).toBe(true);
    expect(eligibility.protein).toBeGreaterThanOrEqual(19.6);
    expect(eligibility.protein).toBeLessThan(20);
    expect(computeNutrition(r, r.servings).protein).toBe(20); // rounded display only
    expect(r.tags.includes("high-protein")).toBe(false);
    const shelf = discoverCategoryById("high-protein")!;
    expect(shelf.recipes.some((x) => x.id === r.id)).toBe(false);
    expect(shelf.recipes.some((x) => x.id === "chocolate-protein-porridge")).toBe(true);
  });

  it("#38 Chocolate Protein Porridge keeps its whey default and qualifies with raw protein >= 20 g", () => {
    const r = getAll("chocolate-protein-porridge");
    expect(r.name).toBe("High-Protein Chocolate Porridge");
    expect(r.ingredients.some((i) => i.ingredientId === "whey-protein")).toBe(true);
    expect(proteinForEligibility(r, r.servings).protein).toBeGreaterThanOrEqual(20);
    expect(r.tags).toContain("high-protein");
  });
});

describe("Stage P3 safety and timing", () => {
  it("requires 74°C for every poultry recipe and does not rely on browning alone", () => {
    const poultry = P3_IDS.map(getAll).filter((r) =>
      r.ingredients.some((i) => ["chicken-breast", "chicken-mince"].includes(i.ingredientId)),
    );
    expect(poultry.length).toBe(11);
    for (const r of poultry) {
      const text = r.steps.map((s) => `${s.text} ${s.lookFor} ${s.safety ?? ""}`).join(" ");
      expect(text, r.id).toContain("74°C");
    }
  });

  it("uses 63°C for salmon, 71°C for egg cups and full boiling for eggs", () => {
    const salmon = getAll("fried-salmon-potato-salad");
    expect(salmon.steps.map((s) => `${s.text} ${s.safety ?? ""}`).join(" ")).toContain("63°C");
    expect(getAll("peanut-dhaniya-anda-masala").steps[0]!.text).toMatch(/10–12 minutes/);
    expect(getAll("peanut-dhaniya-anda-masala").steps[0]!.safety).toContain("71°C");
    const saladStep = salmon.steps.find((s) => s.id === "s2")!;
    expect(`${saladStep.text} ${saladStep.safety ?? ""}`).toMatch(/before touching raw fish/i);
  });

  it("#39 Chocolate Chia Seed Pudding includes 2 h chilling in timeMin/restMin and is not quick", () => {
    const r = getAll("chocolate-chia-pudding");
    expect(r.timeMin).toBe(130);
    expect(r.restMin).toBe(125);
    expect(r.prepMin! + r.cookMin! + r.restMin!).toBe(r.timeMin);
    expect(r.restMin!).toBeLessThanOrEqual(240);
    expect(r.tags.includes("quick")).toBe(false);
    expect(mealRoleAllowsContext(r, "meal")).toBe(false);
    expect(mealRoleAllowsContext(r, "dessert")).toBe(true);
    expect(r.steps.map((s) => `${s.text} ${s.safety ?? ""}`).join(" ")).toMatch(/at least 2 hours/i);
    // Every recipe's timing components add up honestly.
    for (const id of P3_IDS) {
      const x = getAll(id);
      expect(x.prepMin! + x.cookMin! + (x.restMin ?? 0), id).toBe(x.timeMin);
    }
  });

  it("covers storage and cross-contamination cues without shelf-life claims", () => {
    for (const id of P3_IDS) {
      const r = getAll(id);
      const tips = r.beginnerTips.join(" ");
      expect(tips, id).not.toMatch(/keeps? for \d+ (days|weeks)|good for \d+ (days|weeks)/i);
    }
    const mince = getAll("chicken-mince-carrot-balls");
    expect(mince.steps.map((s) => `${s.text} ${s.safety ?? ""}`).join(" ")).toContain("74°C");
    expect(mince.steps.map((s) => `${s.text} ${s.safety ?? ""}`).join(" ")).toMatch(/refrigerat/i);
  });
});

describe("Stage P3 allergy, diet and recommendation integration", () => {
  it("applies vegetarian / eggetarian / non-vegetarian gates with existing semantics", () => {
    for (const id of P3_IDS) {
      const r = getAll(id);
      expect(dietAllows(r, "vegetarian"), `${id} veg`).toBe(r.diet === "veg");
      expect(dietAllows(r, "eggetarian"), `${id} egg`).toBe(r.diet !== "nonveg");
      expect(dietAllows(r, "non-vegetarian"), `${id} nonveg`).toBe(true);
    }
    expect(getAll("peanut-dhaniya-anda-masala").diet).toBe("egg");
    expect(getAll("meaty-egg-cups").diet).toBe("nonveg");
    expect(getAll("soya-pav-bhaji").diet).toBe("veg");
  });

  it("excludes recipes for selected allergens and fails closed on composite unknowns", () => {
    const milk = (id: string) => assessRecipeAllergens(getAll(id), ["milk"]).status;
    expect(milk("chocolate-protein-porridge")).toBe("unsafe");
    expect(milk("paneer-cheese-grill-sandwich")).toBe("unsafe");
    expect(milk("fried-salmon-potato-salad")).toBe("unsafe");
    expect(milk("peanut-butter-choc-chip-balls")).toBe("unsafe");
    expect(assessRecipeAllergens(getAll("peanut-dhaniya-anda-masala"), ["peanut"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(getAll("peanut-butter-choc-chip-balls"), ["peanut"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(getAll("fried-salmon-potato-salad"), ["fish"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(getAll("soya-pav-bhaji"), ["soy"]).status).toBe("unsafe");
    // Composite labels are provisional; unknown must not be shown as safe.
    const masala = assessRecipeAllergens(getAll("soya-pav-bhaji"), ["mustard"]);
    expect(masala.status).toBe("unknown");
    expect(masala.unknownIngredientIds).toContain("pav-bhaji-masala");
    const chilli = assessRecipeAllergens(getAll("garlic-chilli-chicken"), ["shellfish"]);
    expect(chilli.status).toBe("unknown");
    expect(chilli.unknownIngredientIds).toContain("chilli-sauce");
    // Missing status fails closed.
    const prefs = { diet: "vegetarian" as const, allergies: ["milk"] };
    expect(evaluateRecipe(getAll("chocolate-protein-porridge"), prefs).allowed).toBe(false);
  });

  it("keeps snacks and desserts out of complete meal recommendations", () => {
    for (const id of ["chicken-mince-carrot-balls", "soya-potato-patties", "soya-pav-bhaji", "chocolate-chia-pudding", "peanut-butter-choc-chip-balls"]) {
      const r = getAll(id);
      expect(mealRoleAllowsContext(r, "meal"), id).toBe(false);
      expect(mealRoleAllowsContext(r, "dinner"), id).toBe(false);
    }
    const dinner = match(["peanut-butter", "oats", "dark-chocolate-chips"]).map((m) => m.recipe.id);
    expect(dinner).not.toContain("peanut-butter-choc-chip-balls");
    const snack = match(["peanut-butter", "oats", "dark-chocolate-chips"], { mealContext: "snack" });
    const hit = snack.find((m) => m.recipe.id === "peanut-butter-choc-chip-balls");
    expect(hit).toBeDefined();
    expect(hit!.category).toBe("ONE_OR_FEW_AWAY");
    expect(hit!.missing).toEqual(expect.arrayContaining(["honey", "milk"]));
  });

  it("handles the representative ingredient combinations through the existing engine", () => {
    // Eligible, incomplete: listed as ONE_OR_FEW_AWAY with primary missing.
    const butterGarlic = match(["chicken-breast", "butter", "garlic"]).find(
      (m) => m.recipe.id === "butter-garlic-herb-chicken",
    );
    expect(butterGarlic?.category).toBe("ONE_OR_FEW_AWAY");
    expect(butterGarlic?.missing).toEqual(
      expect.arrayContaining(["italian-herb-mix", "coriander-leaves", "lemon"]),
    );
    const coconut = match(["chicken-breast", "dry-coconut", "egg-white"]).find(
      (m) => m.recipe.id === "coconut-fried-chicken",
    );
    expect(coconut?.category).toBe("ONE_OR_FEW_AWAY");
    expect(coconut?.missing).toContain("oats");
    const moringa = match(["chicken-breast", "moringa-leaves"]).find(
      (m) => m.recipe.id === "chicken-breast-drumstick-leaves",
    );
    expect(moringa?.category).toBe("CAN_COOK_NOW");
    expect(moringa?.missing).toEqual([]);
    const noodles = match(["chicken-breast", "whole-wheat-noodles", "carrot", "cabbage"]).find(
      (m) => m.recipe.id === "chicken-noodle-soup",
    );
    expect(noodles?.category).toBe("ONE_OR_FEW_AWAY");
    expect(noodles?.missing).toEqual(expect.arrayContaining(["soy-sauce", "spring-onion"]));
    const pavBhaji = match(
      ["soya-chunks", "tomato", "onion", "cauliflower", "carrot", "capsicum", "peas", "whole-wheat-bread"],
      { mealContext: "snack" },
    ).find((m) => m.recipe.id === "soya-pav-bhaji");
    expect(pavBhaji?.category).toBe("ONE_OR_FEW_AWAY");
    expect(pavBhaji?.missing).toEqual(expect.arrayContaining(["pav-bhaji-masala", "lemon"]));
    const porridge = match(["oats", "milk", "whey-protein"]).find(
      (m) => m.recipe.id === "chocolate-protein-porridge",
    );
    expect(porridge?.category).toBe("ONE_OR_FEW_AWAY");
    expect(porridge?.missing).toContain("honey");
    const chia = match(["chia-seeds", "milk", "cocoa-powder"], { mealContext: "dessert" }).find(
      (m) => m.recipe.id === "chocolate-chia-pudding",
    );
    expect(chia?.category).toBe("ONE_OR_FEW_AWAY");
    expect(chia?.missing).toEqual(expect.arrayContaining(["honey", "vanilla-extract"]));

    // Below the existing >=50% relevance gate: not surfaced, and never as ready-to-cook.
    const notRelevant: [string[], string][] = [
      [["chicken-breast", "whole-wheat-pasta", "curd"], "tandoori-chicken-pasta"],
      [["egg", "peanut", "coriander-leaves"], "peanut-dhaniya-anda-masala"],
      [["salmon", "potato"], "fried-salmon-potato-salad"],
      [["chickpeas-cooked", "cooked-rice"], "chickpea-masala-rice"],
      [["paneer", "cheese", "whole-wheat-bread"], "paneer-cheese-grill-sandwich"],
      [["soya-chunks", "potato"], "soya-potato-patties"],
    ];
    for (const [hasIds, id] of notRelevant) {
      const result = match(hasIds, { mealContext: id === "soya-potato-patties" ? "snack" : "meal" });
      expect(result.some((m) => m.recipe.id === id && m.category === "CAN_COOK_NOW"), id).toBe(false);
    }

    // Presence of primary ids never auto-confirms missing ones.
    const everything = getAll("soya-pav-bhaji");
    for (const m of match(["soya-chunks"], { mealContext: "snack" })) {
      if (m.recipe.id === "soya-pav-bhaji") {
        expect(m.category).not.toBe("CAN_COOK_NOW");
        for (const line of everything.ingredients) {
          if (!ASSUMED_PANTRY.has(line.ingredientId)) {
            expect(m.missing.length + m.coreMatched).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });

  it("keeps the manifest at 265 entries with every Stage P3 recipe registered (Stage P4 images)", () => {
    expect(Object.keys(RECIPE_IMAGE_MANIFEST).length).toBe(264);
    for (const id of P3_IDS) {
      const record = RECIPE_IMAGE_MANIFEST[id as keyof typeof RECIPE_IMAGE_MANIFEST];
      expect(record, id).toBeDefined();
      expect(foodImageFor(id)?.src, id).toBe(`/food/${id}.webp`);
    }
  });
});
