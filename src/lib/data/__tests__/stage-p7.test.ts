// Stage P7 staged protein collection verification.
// These tests validate prepared data and the existing shared engines only.
// They do not claim physical cooking, authenticated or image verification.

import { describe, expect, it } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { INGREDIENTS, ASSUMED_PANTRY, findIngredient } from "@/lib/data/ingredients";
import { getRecipe, RECIPES, RECIPE_COUNT } from "@/lib/data/recipes";
import { RECIPES_PROTEIN_35_BASE } from "@/lib/data/recipes-protein-35";
import { RECIPE_IMAGE_MANIFEST } from "@/lib/data/image-manifest";
import { recipeSchema } from "@/lib/data/schemas";
import { validateDietClassification } from "@/lib/data/diet";
import { assessRecipeAllergens, INGREDIENT_ALLERGENS } from "@/lib/food/allergens";
import { dietAllows, evaluateRecipe, mealRoleAllowsContext } from "@/lib/food/recommendation-policy";
import { resolveCanonicalTerm } from "@/lib/food/canonical-food";
import { computeCostPerServing, computeNutrition, computeNutritionBreakdown, proteinForEligibility } from "@/lib/engine/nutrition";
import { matchRecipes } from "@/lib/engine/match";
import {
  adaptInstructionForPlan,
  buildCookingPlan,
  decideStartAction,
  evaluateIngredientReadiness,
} from "@/lib/cooking/readiness";

const PROTEIN_IDS = [
  "soya-keema-bhurji", "besan-egg-white-omelette-wrap", "tofu-broccoli-teriyaki",
  "rajma-quinoa-khichdi", "tandoori-chicken-tikka-bowl", "curd-paneer-protein-rice",
  "lemon-coriander-egg-drop-soup", "soya-oats-upma", "peri-peri-chicken-sweet-potato",
  "kala-chana-pulao", "paneer-capsicum-kadhai",
  "zero-oil-chicken-keema-matar", "moong-dal-paneer-khichdi", "garlic-herb-fish-zucchini",
  "tofu-sweet-corn-pepper-fry", "mushroom-chicken-rice", "besan-paneer-chilla-pizza",
  "spicy-egg-soya-fried-rice", "andhra-pepper-prawn-fry", "masoor-dal-spinach-curry",
  "chicken-hung-curd-shawarma-bowl", "oats-egg-white-dosa", "soya-broccoli-garlic-stir-fry",
  "egg-bhurji-whole-wheat-toast", "paneer-tikka-masala", "chicken-cabbage-stir-fry",
  "foxtail-millet-dal-pongal", "tofu-bhurji-peas-tomatoes", "chicken-lentil-dal-stew",
  "peanut-butter-whey-overnight-oats", "paneer-cocoa-mousse", "roasted-chana-peanut-chaat",
  "honey-chilli-chicken-capsicum", "banana-whey-mug-cake",
] as const;

const NEW_INGREDIENT_IDS = [
  "soya-granules", "soya-boiled", "broccoli", "quinoa", "rajma-cooked", "sweet-potato",
  "peri-peri-seasoning", "paneer-low-fat", "zucchini", "tilapia", "lettuce", "pita-bread",
  "foxtail-millet", "skimmed-milk", "masoor-dal", "kala-chana-cooked", "biryani-masala",
  "roasted-chana", "tomato-sauce", "mozzarella", "whole-wheat-chapati", "oat-flour",
] as const;

const staged = (id: string) => {
  const r = getRecipe(id);
  if (!r) throw new Error(`missing activated recipe ${id}`);
  return r;
};
const PROTEIN_RECIPES = PROTEIN_IDS.map((id) => staged(id));
const prefsFor = (r: (typeof PROTEIN_RECIPES)[number]) => ({
  diet: (r.diet === "nonveg" ? "non-vegetarian" : r.diet === "egg" ? "eggetarian" : "vegetarian") as
    | "vegetarian" | "eggetarian" | "non-vegetarian",
  allergies: [] as string[],
  allergyStatus: "confirmed_none" as const,
});
const coreIds = (r: (typeof PROTEIN_RECIPES)[number]) =>
  r.ingredients.filter((l) => !l.optional && !ASSUMED_PANTRY.has(l.ingredientId)).map((l) => l.ingredientId);
const computeTimeBase = (r: (typeof PROTEIN_RECIPES)[number]) => r.prepMin! + r.cookMin! + (r.restMin ?? 0);
const allText = (r: (typeof PROTEIN_RECIPES)[number]) =>
  `${r.name} ${r.description} ${r.steps.map((s) => `${s.title} ${s.text} ${s.lookFor} ${s.safety ?? ""}`).join(" ")} ${r.beginnerTips.join(" ")}`;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("Stage P8 activation and catalog preservation", () => {
  it("activates all 35 protein recipes with real image coverage and preserves the earlier catalog", () => {
    expect(PROTEIN_RECIPES.length).toBe(34);
    expect(PROTEIN_RECIPES.map((r) => r.id)).toEqual([...PROTEIN_IDS]);
    expect(RECIPE_COUNT).toBe(264);
    expect(RECIPES.length).toBe(264);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(264);
    for (const id of PROTEIN_IDS) expect(getRecipe(id), id).toBeDefined();
    const manifestKeys = Object.keys(RECIPE_IMAGE_MANIFEST);
    expect(manifestKeys.length).toBe(264);
    for (const id of PROTEIN_IDS) expect(RECIPE_IMAGE_MANIFEST[id as keyof typeof RECIPE_IMAGE_MANIFEST], id).toBeDefined();
    const foodDir = join(process.cwd(), "public", "food");
    expect(readdirSync(foodDir).filter((f) => f.endsWith(".webp")).length).toBe(267);
    for (const id of PROTEIN_IDS) expect(existsSync(join(foodDir, `${id}.webp`)), id).toBe(true);
  });

  it("validates every active protein recipe through the same import schema", () => {
    expect(PROTEIN_RECIPES.length).toBe(34);
    for (const r of PROTEIN_RECIPES) {
      const parsed = recipeSchema.safeParse(r);
      expect(parsed.success, r.id).toBe(true);
      expect(r.testStatus, r.id).toBe("estimated");
      expect(r.servings, r.id).toBe(1);
      expect(r.yield, r.id).toMatchObject({ amount: 1, unit: "servings" });
      expect(r.ingredients.every((l) => l.scalable), r.id).toBe(true);
      expect((r.prepMin ?? 0) + (r.cookMin ?? 0) + (r.restMin ?? 0), r.id).toBe(r.timeMin);
    }
  });

  it("adds 22 unique ingredients after preserving the existing 162", () => {
    expect(INGREDIENTS.length).toBe(184);
    expect(INGREDIENTS.slice(0, 162).length).toBe(162);
    expect(INGREDIENTS.slice(162).map((i) => i.id)).toEqual([...NEW_INGREDIENT_IDS]);
    expect(new Set(INGREDIENTS.map((i) => i.id)).size).toBe(184);
    expect(INGREDIENTS.some((i) => i.id === "basa" || i.id === "kingfish")).toBe(false);
    for (const id of NEW_INGREDIENT_IDS) expect(INGREDIENT_ALLERGENS[id], id).toBeDefined();
    expect(validateDietClassification(RECIPES)).toEqual([]);
    expect(ASSUMED_PANTRY.has("soya-granules")).toBe(false);
    expect(ASSUMED_PANTRY.has("soya-boiled")).toBe(false);
    expect(ASSUMED_PANTRY.has("paneer-low-fat")).toBe(false);
  });

  it("registers aliases and resolves mozzarella to the new identity", () => {
    const fennel = resolveCanonicalTerm("fennel powder");
    expect(fennel.outcome).toBe("resolved");
    if (fennel.outcome === "resolved") expect(fennel.food.ingredientId).toBe("fennel-seeds");
    const korralu = resolveCanonicalTerm("korralu");
    expect(korralu.outcome).toBe("resolved");
    if (korralu.outcome === "resolved") expect(korralu.food.ingredientId).toBe("foxtail-millet");
    const mozz = resolveCanonicalTerm("mozzarella");
    expect(mozz.outcome).toBe("resolved");
    if (mozz.outcome === "resolved") expect(mozz.food.ingredientId).toBe("mozzarella");
    const cheese = resolveCanonicalTerm("processed cheese");
    expect(cheese.outcome).toBe("resolved");
    if (cheese.outcome === "resolved") expect(cheese.food.ingredientId).toBe("cheese");
    expect(findIngredient("cheese")?.aliases).not.toContain("mozzarella");
  });

  it("uses every added ingredient in prepared recipes and keeps all references valid", () => {
    const used = new Set(PROTEIN_RECIPES.flatMap((r) => r.ingredients.map((l) => l.ingredientId)));
    for (const id of NEW_INGREDIENT_IDS) expect(used.has(id), `unused ${id}`).toBe(true);
    for (const r of PROTEIN_RECIPES) {
      for (const l of r.ingredients) expect(findIngredient(l.ingredientId), `${r.id}/${l.ingredientId}`).toBeDefined();
      for (const sub of r.substitutions) {
        expect(findIngredient(sub.missingId), `${r.id}/${sub.missingId}`).toBeDefined();
        expect(findIngredient(sub.useId!), `${r.id}/${sub.useId}`).toBeDefined();
      }
    }
  });
});

describe("Stage P7 recipe authenticity and owner clarifications", () => {
  it("applies approved renames and keeps only supported High-Protein titles", () => {
    expect(staged("kala-chana-pulao").name).toBe("Kala Chana Pulao");
    expect(staged("oats-egg-white-dosa").name).toBe("Oats & Egg White Dosa");
    expect(staged("foxtail-millet-dal-pongal").name).toBe("Foxtail Millet & Dal Pongal");
    for (const id of ["soya-keema-bhurji", "curd-paneer-protein-rice", "moong-dal-paneer-khichdi", "besan-paneer-chilla-pizza", "paneer-cocoa-mousse", "banana-whey-mug-cake"]) {
      expect(staged(id).name, id).toMatch(/High-Protein/);
    }
    for (const id of ["kala-chana-pulao", "oats-egg-white-dosa", "soya-broccoli-garlic-stir-fry", "foxtail-millet-dal-pongal"]) {
      expect(staged(id).name, id).not.toMatch(/High-Protein/);
    }
  });

  it("implements #8 as 30 g dry soya granules, soaked and squeezed", () => {
    const r = staged("soya-oats-upma");
    expect(r.ingredients.find((l) => l.ingredientId === "soya-granules")?.qty).toBe(30);
    expect(r.ingredients.some((l) => l.ingredientId === "soya-boiled")).toBe(false);
    expect(allText(r)).toMatch(/30 g dry soya granules/i);
    expect(allText(r)).toMatch(/soaked and squeezed/i);
    expect(allText(r)).toMatch(/selected default|implementation default/i);
    expect(r.tags).toContain("high-protein");
    expect(r.tags).not.toContain("quick");
    expect(proteinForEligibility(r, r.servings).protein).toBeGreaterThanOrEqual(20);
  });

  it("uses dry rice, cooked weights and prepared soya correctly", () => {
    for (const id of ["kala-chana-pulao", "mushroom-chicken-rice"]) {
      const r = staged(id);
      expect(r.ingredients.find((l) => l.ingredientId === "rice")?.qty, id).toBe(50);
      expect(r.ingredients.some((l) => l.ingredientId === "cooked-rice"), id).toBe(false);
      expect(allText(r), id).toMatch(/soak in water for 20 minutes/i);
    }
    expect(staged("kala-chana-pulao").ingredients.find((l) => l.ingredientId === "kala-chana-cooked")?.qty).toBe(120);
    expect(staged("spicy-egg-soya-fried-rice").ingredients.find((l) => l.ingredientId === "soya-boiled")?.qty).toBe(30);
    expect(staged("soya-broccoli-garlic-stir-fry").ingredients.find((l) => l.ingredientId === "soya-boiled")?.qty).toBe(40);
    for (const id of ["spicy-egg-soya-fried-rice", "soya-broccoli-garlic-stir-fry"]) {
      expect(staged(id).ingredients.some((l) => l.ingredientId === "soya-granules"), id).toBe(false);
      expect(allText(staged(id)), id).toMatch(/boiled, squeezed soya/i);
    }
  });

  it("uses tilapia by default and keeps fish/prawn diet gates correct", () => {
    const fish = staged("garlic-herb-fish-zucchini");
    expect(fish.ingredients.find((l) => l.ingredientId === "tilapia")?.qty).toBe(160);
    expect(fish.ingredients.some((l) => ["fish", "salmon"].includes(l.ingredientId))).toBe(false);
    expect(fish.diet).toBe("nonveg");
    expect(staged("andhra-pepper-prawn-fry").diet).toBe("nonveg");
    expect(dietAllows(fish, "vegetarian")).toBe(false);
    expect(fish.substitutions).toEqual([]);
    expect(allText(fish)).toMatch(/basa and kingfish are not added/i);
  });

  it("keeps #18 egg-free and documents estimated amounts and composites", () => {
    const r = staged("besan-paneer-chilla-pizza");
    expect(r.ingredients.some((l) => l.ingredientId === "egg" || l.ingredientId === "egg-white")).toBe(false);
    expect(r.diet).toBe("veg");
    expect(allText(r)).toMatch(/estimated clarifications/i);
    expect(r.ingredients.find((l) => l.ingredientId === "onion")?.qty).toBe(20);
    expect(r.ingredients.find((l) => l.ingredientId === "capsicum")?.qty).toBe(20);
    expect(r.ingredients.find((l) => l.ingredientId === "sweet-corn")?.qty).toBe(20);
    expect(r.ingredients.find((l) => l.ingredientId === "tomato-sauce")?.qty).toBe(30);
    expect(r.ingredients.find((l) => l.ingredientId === "mozzarella")?.qty).toBe(15);
  });

  it("handles overnight oats, blender mousse and mug cake with honest times and equipment", () => {
    const oats = staged("peanut-butter-whey-overnight-oats");
    expect(oats.timeMin).toBe(485);
    expect(oats.restMin).toBe(480);
    expect(oats.prepMin).toBe(5);
    expect(oats.cookMin).toBe(0);
    expect(oats.tags).not.toContain("quick");
    expect(allText(oats)).toMatch(/at least 8 hours/i);
    expect(allText(oats)).toMatch(/480 minutes/i);
    expect(oats.equipment).toEqual(["none"]);

    const mousse = staged("paneer-cocoa-mousse");
    expect(mousse.equipment).toEqual(["blender"]);
    expect(mousse.timeMin).toBe(20);
    expect(mousse.restMin).toBe(15);
    expect(mousse.tags).toContain("quick");
    expect(mousse.mealRole).toBe("dessert");
    expect(mousse.ingredients.find((l) => l.ingredientId === "milk")?.qty).toBe(38);

    const cake = staged("banana-whey-mug-cake");
    expect(cake.equipment).toEqual(["microwave"]);
    expect(cake.timeMin).toBe(5);
    expect(allText(cake)).toMatch(/microwave-safe mug/i);
    expect(allText(cake)).toMatch(/rest 1 minute/i);
    expect(allText(cake)).toMatch(/mitts/i);
  });
});

describe("Stage P7 nutrition, servings and eligibility", () => {
  it("computes complete nutrition for every staged recipe with no unresolved lines", () => {
    for (const r of PROTEIN_RECIPES) {
      const b = computeNutritionBreakdown(r, 1);
      expect(b.complete, r.id).toBe(true);
      expect(b.unresolved, r.id).toEqual([]);
      const n = computeNutrition(r, 1);
      expect(n.availability.calories, r.id).toBe("estimated");
      expect(n.availability.protein, r.id).toBe("estimated");
      expect(n.availability.fat, r.id).toBe("estimated");
      expect(n.protein, r.id).toBeGreaterThan(0);
      expect(r.deliveryCompare.cost, r.id).toBeGreaterThan(0);
      expect(computeCostPerServing(r, 1), r.id).toBeGreaterThan(0);
    }
  });

  it("matches the approved recalculation for key recipes", () => {
    const p = (id: string) => proteinForEligibility(staged(id), 1).protein;
    expect(p("soya-keema-bhurji")).toBeGreaterThan(26);
    expect(p("soya-oats-upma")).toBeGreaterThan(23);
    expect(p("spicy-egg-soya-fried-rice")).toBeGreaterThan(24);
    expect(p("soya-broccoli-garlic-stir-fry")).toBeLessThan(13.5);
    expect(p("kala-chana-pulao")).toBeLessThan(17);
    expect(p("paneer-cocoa-mousse")).toBeGreaterThan(23);
    expect(p("peanut-butter-whey-overnight-oats")).toBeGreaterThan(38);
    expect(p("banana-whey-mug-cake")).toBeGreaterThan(27);
  });

  it("derives quick and high-protein tags from the existing thresholds", () => {
    expect(PROTEIN_RECIPES.filter((r) => r.tags.includes("quick")).length).toBe(23);
    expect(PROTEIN_RECIPES.filter((r) => r.tags.includes("high-protein")).length).toBe(28);
    for (const r of PROTEIN_RECIPES) {
      expect(r.tags.includes("quick"), `${r.id} quick`).toBe(r.timeMin <= 20);
      const eligibility = proteinForEligibility(r, r.servings);
      expect(eligibility.available, r.id).toBe(true);
      expect(r.tags.includes("high-protein"), `${r.id} protein ${eligibility.protein}`).toBe(eligibility.protein >= 20);
      if (r.tags.includes("high-protein")) {
        expect(eligibility.protein, `${r.id} unrounded`).toBeGreaterThanOrEqual(20);
      } else {
        expect(eligibility.protein, `${r.id} unrounded`).toBeLessThan(20);
      }
    }
    for (const id of ["kala-chana-pulao", "lemon-coriander-egg-drop-soup", "oats-egg-white-dosa", "soya-broccoli-garlic-stir-fry", "foxtail-millet-dal-pongal", "roasted-chana-peanut-chaat"]) {
      expect(staged(id).tags, id).not.toContain("high-protein");
    }
    expect(staged("soya-broccoli-garlic-stir-fry").tags).toContain("quick");
    expect(staged("lemon-coriander-egg-drop-soup").tags).toContain("quick");
  });

  it("scales linearly at 1, 2, 3, 4 and 6 servings without changing per-serving values or times", () => {
    for (const r of PROTEIN_RECIPES) {
      const base = computeNutrition(r, 1);
      const baseCost = computeCostPerServing(r, 1);
      for (const servings of [1, 2, 3, 4, 6]) {
        const b = computeNutritionBreakdown(r, servings);
        expect(b.complete, `${r.id}@${servings}`).toBe(true);
        const n = computeNutrition(r, servings);
        expect(n.calories, `${r.id}@${servings} kcal`).toBeCloseTo(base.calories, 5);
        expect(n.protein, `${r.id}@${servings} protein`).toBeCloseTo(base.protein, 5);
        expect(computeCostPerServing(r, servings), `${r.id}@${servings} cost`).toBeGreaterThan(0);
        expect(Math.abs(computeCostPerServing(r, servings) - baseCost), `${r.id}@${servings} cost linear`).toBeLessThanOrEqual(1);
        expect(r.timeMin, `${r.id}@${servings} time`).toBe(computeTimeBase(r));
      }
    }
  });

  it("accepts 720-minute bounds and blender, and rejects values above 720 or unknown equipment", () => {
    const sample = PROTEIN_RECIPES[0]!;
    expect(recipeSchema.safeParse({ ...sample, timeMin: 485, restMin: 480 }).success).toBe(true);
    expect(recipeSchema.safeParse({ ...sample, timeMin: 721 }).success).toBe(false);
    expect(recipeSchema.safeParse({ ...sample, restMin: 721 }).success).toBe(false);
    expect(recipeSchema.safeParse({ ...sample, equipment: ["blender"] }).success).toBe(true);
    expect(recipeSchema.safeParse({ ...sample, equipment: ["air_fryer"] }).success).toBe(false);
  });
});

describe("Stage P7 food safety and allergens", () => {
  it("includes required poultry, egg, fish and prawn doneness controls", () => {
    for (const r of PROTEIN_RECIPES.filter((x) => x.ingredients.some((l) => ["chicken-breast", "chicken-mince"].includes(l.ingredientId)))) {
      expect(allText(r), r.id).toContain("74°C");
    }
    expect(PROTEIN_RECIPES.filter((x) => x.ingredients.some((l) => ["chicken-breast", "chicken-mince"].includes(l.ingredientId))).length).toBe(8);
    for (const r of PROTEIN_RECIPES.filter((x) => x.diet === "egg")) {
      expect(allText(r), r.id).toContain("71°C");
    }
    expect(allText(staged("garlic-herb-fish-zucchini"))).toContain("63°C");
    expect(allText(staged("andhra-pepper-prawn-fry"))).toContain("63°C");
  });

  it("includes pressure-cooker, kidney bean, cooked-rice, overnight and microwave safety controls", () => {
    for (const id of ["rajma-quinoa-khichdi", "moong-dal-paneer-khichdi", "foxtail-millet-dal-pongal", "chicken-lentil-dal-stew"]) {
      const text = allText(staged(id));
      expect(text, id).toMatch(/natural pressure release/i);
      expect(text, id).toMatch(/never force the valve/i);
    }
    expect(allText(staged("rajma-quinoa-khichdi"))).toMatch(/raw kidney beans must be boiled/i);
    for (const id of ["curd-paneer-protein-rice", "kala-chana-pulao", "mushroom-chicken-rice", "spicy-egg-soya-fried-rice"]) {
      const text = allText(staged(id));
      expect(text, id).toMatch(/cool.*within 1 hour|safely cooled cooked rice/i);
      expect(text, id).toMatch(/refrigerate.*within 2 hours/i);
    }
    const shakshuka = RECIPES_PROTEIN_35_BASE.find((r) => r.id === "spinach-egg-white-shakshuka");
    expect(shakshuka).toBeDefined();
    expect(allText(shakshuka as (typeof PROTEIN_RECIPES)[number])).toMatch(/whites and yolks are fully set/i);
    expect(allText(staged("egg-bhurji-whole-wheat-toast"))).toMatch(/fully set to 71°C/i);
    expect(allText(staged("peanut-butter-whey-overnight-oats"))).toMatch(/4°C or below/i);
    expect(allText(staged("banana-whey-mug-cake"))).toMatch(/10-second steps/i);
  });

  it("preserves fail-closed composite allergens and declared allergen identities", () => {
    expect(IN_INGREDIENT("soya-granules")).toEqual(expect.arrayContaining(["soy"]));
    expect(IN_INGREDIENT("soya-boiled")).toEqual(expect.arrayContaining(["soy"]));
    expect(IN_INGREDIENT("paneer-low-fat")).toEqual(expect.arrayContaining(["milk"]));
    expect(IN_INGREDIENT("mozzarella")).toEqual(expect.arrayContaining(["milk"]));
    expect(IN_INGREDIENT("skimmed-milk")).toEqual(expect.arrayContaining(["milk"]));
    expect(IN_INGREDIENT("tilapia")).toEqual(expect.arrayContaining(["fish"]));
    expect(IN_INGREDIENT("pita-bread")).toEqual(expect.arrayContaining(["wheat"]));
    expect(IN_INGREDIENT("whole-wheat-chapati")).toEqual(expect.arrayContaining(["wheat"]));
    expect(assessRecipeAllergens(staged("tofu-broccoli-teriyaki"), ["soy"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(staged("garlic-herb-fish-zucchini"), ["fish"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(staged("paneer-cocoa-mousse"), ["milk"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(staged("tofu-sweet-corn-pepper-fry"), ["soy"]).status).toBe("unsafe");
    for (const [id, allergen] of [
      ["peri-peri-chicken-sweet-potato", "wheat"],
      ["kala-chana-pulao", "mustard"],
      ["besan-paneer-chilla-pizza", "wheat"],
      ["chicken-hung-curd-shawarma-bowl", "sesame"],
    ] as const) {
      const result = assessRecipeAllergens(staged(id), [allergen]);
      expect(result.status, `${id}/${allergen}`).toBe("unknown");
    }
    expect(assessRecipeAllergens(staged("chicken-hung-curd-shawarma-bowl"), ["milk"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(staged("besan-paneer-chilla-pizza"), ["milk"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(staged("besan-paneer-chilla-pizza"), ["egg"]).status).not.toBe("unsafe");
  });

  it("applies diet, allergy-review and hard-conflict gates without weakening", () => {
    for (const r of PROTEIN_RECIPES) {
      const prefs = prefsFor(r);
      expect(evaluateRecipe(r, prefs).allowed, r.id).toBe(true);
      expect(evaluateRecipe(r, { diet: prefs.diet, allergies: [] }).allowed, `${r.id} needs review`).toBe(false);
      expect(dietAllows(r, "vegetarian"), r.id).toBe(r.diet === "veg");
      expect(dietAllows(r, "eggetarian"), r.id).toBe(r.diet !== "nonveg");
      expect(dietAllows(r, "non-vegetarian"), r.id).toBe(true);
    }
    expect(evaluateRecipe(staged("garlic-herb-fish-zucchini"), { diet: "vegetarian", allergies: [], allergyStatus: "confirmed_none" }).allowed).toBe(false);
    expect(evaluateRecipe(staged("tofu-broccoli-teriyaki"), { diet: "vegetarian", allergies: ["soy"], allergyStatus: "confirmed_selection" }).allowed).toBe(false);
  });
});

function IN_INGREDIENT(id: string): readonly string[] {
  return INGREDIENT_ALLERGENS[id]?.allergens ?? [];
}

describe("Stage P7 substitutions, Kitchen matching and recommendations", () => {
  it("implements only 24 model-supported swaps and keeps unsupported swaps out", () => {
    const all = PROTEIN_RECIPES.flatMap((r) => r.substitutions.map((s) => ({ recipe: r, rule: s })));
    expect(all.length).toBe(24);
    expect(new Set(all.map(({ recipe, rule }) => `${recipe.id}:${rule.missingId}`)).size).toBe(24);
    expect(staged("garlic-herb-fish-zucchini").substitutions).toEqual([]);
    expect(staged("spicy-egg-soya-fried-rice").substitutions).toEqual([]);
    expect(staged("soya-broccoli-garlic-stir-fry").substitutions).toEqual([]);
    expect(staged("soya-oats-upma").substitutions).toEqual([]);
    expect(staged("soya-keema-bhurji").substitutions.map((s) => s.missingId)).toEqual(["soya-granules"]);
    for (const { recipe, rule } of all) {
      expect(recipe.ingredients.some((l) => l.ingredientId === rule.missingId), `${recipe.id}/${rule.missingId}`).toBe(true);
      expect(rule.useId, `${recipe.id}/${rule.missingId}`).toBeDefined();
      expect(findIngredient(rule.useId!), `${recipe.id}/${rule.useId}`).toBeDefined();
      expect(ASSUMED_PANTRY.has(rule.missingId), `${recipe.id}/${rule.missingId} pantry`).toBe(false);
      expect(rule.qty, `${recipe.id}/${rule.missingId} qty`).toBeGreaterThan(0);
      expect(rule.unit, `${recipe.id}/${rule.missingId} unit`).toBeDefined();
      expect(rule.message.length, `${recipe.id}/${rule.missingId} note`).toBeGreaterThan(30);
    }
  });

  it("supports every implemented swap in the existing cooking plan, readiness and instruction adapter", () => {
    for (const r of PROTEIN_RECIPES) {
      for (const rule of r.substitutions) {
        const prefs = prefsFor(r);
        const missingId = rule.missingId;
        const useId = rule.useId!;
        const inventory = coreIds(r).filter((id) => id !== missingId).concat(useId);
        const selected = { [missingId]: useId };
        const readiness = evaluateIngredientReadiness({ recipe: r, servings: 1, inventoryIds: inventory, prefs, selectedReplacements: selected });
        expect(readiness.readyForCooking, `${r.id}/${missingId} ready`).toBe(true);
        expect(readiness.replacedItems.some((i) => i.ingredientId === missingId), `${r.id}/${missingId} replaced`).toBe(true);
        expect(decideStartAction(r, prefs, readiness).action, `${r.id}/${missingId} start`).toBe("cook");

        const plan = buildCookingPlan({ recipe: r, servings: 1, selectedReplacements: selected, prefs });
        expect(plan.swaps.length, `${r.id}/${missingId} plan swap`).toBe(1);
        expect(plan.swaps[0]!.qtyText, `${r.id}/${missingId} qty`).toBeTruthy();
        expect(plan.lines.find((l) => l.originalId === missingId)?.effectiveId, `${r.id}/${missingId} line`).toBe(useId);

        const n = computeNutrition(r, 1, plan.nutritionOptions);
        expect(n.complete, `${r.id}/${missingId} nutrition`).toBe(true);
        expect(Number.isFinite(n.protein), `${r.id}/${missingId} protein`).toBe(true);

        const originalName = findIngredient(missingId)?.name ?? missingId;
        const replacementName = findIngredient(useId)?.name ?? useId;
        const adapted = r.steps.map((s) => adaptInstructionForPlan(s.text, plan));
        expect(adapted.some((t) => new RegExp(escapeRegExp(replacementName), "i").test(t)), `${r.id}/${missingId} replacement name`).toBe(true);
        expect(adapted.some((t) => new RegExp(escapeRegExp(originalName), "i").test(t)), `${r.id}/${missingId} original name remains`).toBe(false);
      }
    }
    // Example: low-fat paneer swap changes nutrition and keeps the dish complete.
    const r = staged("curd-paneer-protein-rice");
    const base = computeNutrition(r, 1);
    const plan = buildCookingPlan({ recipe: r, servings: 1, selectedReplacements: { "paneer-low-fat": "paneer" }, prefs: prefsFor(r) });
    const swapped = computeNutrition(r, 1, plan.nutritionOptions);
    expect(swapped.complete).toBe(true);
    expect(swapped.calories).toBeGreaterThan(base.calories);
  });

  it("uses automatic Kitchen matching and never treats dry soya as boiled soya", () => {
    for (const r of PROTEIN_RECIPES) {
      const prefs = prefsFor(r);
      const ready = evaluateIngredientReadiness({ recipe: r, servings: 1, inventoryIds: coreIds(r), prefs });
      expect(ready.readyForCooking, `${r.id} all core`).toBe(true);
      expect(decideStartAction(r, prefs, ready).action, `${r.id} start`).toBe("cook");
      const unknown = evaluateIngredientReadiness({ recipe: r, servings: 1, inventoryIds: [], prefs });
      expect(unknown.readyForCooking, `${r.id} empty`).toBe(false);
      expect(decideStartAction(r, prefs, unknown).action, `${r.id} review`).toBe("review_ingredients");
      const core = coreIds(r);
      const missing = evaluateIngredientReadiness({ recipe: r, servings: 1, inventoryIds: core.slice(1), markedMissingIds: core.slice(0, 1), prefs });
      expect(missing.readyForCooking, `${r.id} marked missing`).toBe(false);
      expect(missing.missingCount, `${r.id} missing count`).toBe(1);
    }
    const r19 = staged("spicy-egg-soya-fried-rice");
    const wrongState = evaluateIngredientReadiness({
      recipe: r19, servings: 1, inventoryIds: coreIds(r19).filter((id) => id !== "soya-boiled").concat("soya-granules"), prefs: prefsFor(r19),
    });
    expect(wrongState.items.find((i) => i.ingredientId === "soya-boiled")?.status).toBe("unknown");
    expect(wrongState.readyForCooking).toBe(false);
    const r8 = staged("soya-oats-upma");
    expect(evaluateIngredientReadiness({ recipe: r8, servings: 1, inventoryIds: ["soya-chunks"], prefs: prefsFor(r8) }).items.find((i) => i.ingredientId === "soya-granules")?.status).toBe("unknown");
    // Existing replacement options prioritize what is in Kitchen and require explicit selection.
    const r6 = staged("curd-paneer-protein-rice");
    const optionReadiness = evaluateIngredientReadiness({ recipe: r6, servings: 1, inventoryIds: coreIds(r6).filter((id) => id !== "paneer-low-fat").concat("paneer"), prefs: prefsFor(r6) });
    expect(optionReadiness.readyForCooking).toBe(false);
    const item = optionReadiness.items.find((i) => i.ingredientId === "paneer-low-fat")!;
    expect(item.status).toBe("unknown");
    expect(item.replacements[0]).toMatchObject({ useId: "paneer", availability: "in_kitchen" });
  });

  it("keeps allergy review/conflict start decisions and staged recommendation policy correct", () => {
    const r1 = staged("soya-keema-bhurji");
    const prefs = prefsFor(r1);
    const ready = evaluateIngredientReadiness({ recipe: r1, servings: 1, inventoryIds: coreIds(r1), prefs });
    expect(decideStartAction(r1, { diet: "vegetarian", allergies: [] }, ready).action).toBe("review_allergy");
    expect(decideStartAction(r1, { diet: "vegetarian", allergies: ["soy"], allergyStatus: "confirmed_selection" }, ready).action).toBe("blocked_conflict");
    // Meal roles: desserts and snacks are not complete dinners.
    for (const id of ["paneer-cocoa-mousse", "banana-whey-mug-cake", "roasted-chana-peanut-chaat"]) {
      const r = staged(id);
      expect(mealRoleAllowsContext(r, "meal"), id).toBe(false);
      expect(mealRoleAllowsContext(r, "dinner"), id).toBe(false);
    }
    expect(mealRoleAllowsContext(staged("paneer-cocoa-mousse"), "dessert")).toBe(true);
    expect(mealRoleAllowsContext(staged("roasted-chana-peanut-chaat"), "snack")).toBe(true);
    // Staged matching uses the existing engine. Overnight oats are not marked quick or 15-minute.
    const matchBase = {
      hasIds: PROTEIN_RECIPES.flatMap((r) => r.ingredients.map((l) => l.ingredientId)),
      intents: [] as [], timeMax: 0, budgetMax: 0, servings: 1,
      diet: "non-vegetarian" as const, allergyStatus: "confirmed_none" as const,
    };
    const matches = matchRecipes(matchBase);
    expect(matches.some((m) => m.recipe.id === "soya-keema-bhurji")).toBe(true);
    expect(matches.some((m) => m.recipe.id === "paneer-cocoa-mousse")).toBe(false);
    expect(matches.some((m) => m.recipe.id === "roasted-chana-peanut-chaat")).toBe(false);
    const breakfast = matchRecipes({ ...matchBase, mealContext: "breakfast", timeMax: 30 });
    const oats = breakfast.find((m) => m.recipe.id === "peanut-butter-whey-overnight-oats");
    if (oats) {
      expect(oats.recipe.timeMin).toBe(485);
      expect(oats.reasons).not.toContain("15-min meal");
      expect(oats.recipe.tags).not.toContain("quick");
    }
    const dessert = matchRecipes({ ...matchBase, mealContext: "dessert" });
    expect(dessert.some((m) => m.recipe.id === "paneer-cocoa-mousse")).toBe(true);
    // Recommendations return only active catalog recipes.
    const active = matchRecipes(matchBase);
    expect(active.length).toBeGreaterThan(0);
    expect(active.every((m) => RECIPES.some((r) => r.id === m.recipe.id))).toBe(true);
  });
});
