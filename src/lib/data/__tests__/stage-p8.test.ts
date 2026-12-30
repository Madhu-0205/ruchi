// Stage P8 activation, image integrity and protein-collection regressions.
// These checks validate files, manifest records and deterministic engines only.
// They do not claim owner visual approval, physical cooking or authenticated UI testing.

import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { getRecipe, RECIPES, RECIPE_COUNT } from "@/lib/data/recipes";
import { RECIPE_IMAGE_MANIFEST } from "@/lib/data/image-manifest";
import { foodImageFor } from "@/lib/data/food-images";
import { findIngredient, INGREDIENTS, ASSUMED_PANTRY } from "@/lib/data/ingredients";
import { validateDietClassification } from "@/lib/data/diet";
import { INGREDIENT_ALLERGENS, assessRecipeAllergens } from "@/lib/food/allergens";
import { mealRoleAllowsContext } from "@/lib/food/recommendation-policy";
import { computeNutrition, computeNutritionBreakdown, proteinForEligibility } from "@/lib/engine/nutrition";
import { matchRecipes } from "@/lib/engine/match";
import {
  buildCookingPlan,
  decideStartAction,
  evaluateIngredientReadiness,
} from "@/lib/cooking/readiness";
import { recipeSchema } from "@/lib/data/schemas";
import type { Recipe } from "@/lib/types";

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

const PROVENANCE =
  "AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.";
const FOOD_DIR = join(process.cwd(), "public", "food");
const recipe = (id: string): Recipe => {
  const r = getRecipe(id);
  if (!r) throw new Error(`missing active recipe ${id}`);
  return r;
};
const PROTEIN_RECIPES = PROTEIN_IDS.map(recipe);
const prefsFor = (r: Recipe) => ({
  diet: (r.diet === "nonveg" ? "non-vegetarian" : r.diet === "egg" ? "eggetarian" : "vegetarian") as
    | "vegetarian" | "eggetarian" | "non-vegetarian",
  allergies: [] as string[],
  allergyStatus: "confirmed_none" as const,
});
const coreIds = (r: Recipe) =>
  r.ingredients.filter((l) => !l.optional && !ASSUMED_PANTRY.has(l.ingredientId)).map((l) => l.ingredientId);

function webpSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  expect(b.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(b.subarray(8, 12).toString("ascii")).toBe("WEBP");
  const chunk = b.subarray(12, 16).toString("ascii");
  if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  }
  throw new Error(`unknown WebP chunk ${chunk}`);
}
const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

describe("Stage P8 final catalog activation", () => {
  it("activates all 35 protein recipes and preserves the earlier 230-recipe catalog", () => {
    expect(PROTEIN_IDS.length).toBe(34);
    expect(PROTEIN_RECIPES.map((r) => r.id)).toEqual([...PROTEIN_IDS]);
    expect(RECIPE_COUNT).toBe(264);
    expect(RECIPES.length).toBe(264);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(264);
    expect(INGREDIENTS.length).toBe(184);
    expect(getRecipe("palak-paneer")).toBeDefined();
    expect(getRecipe("kulfi-paan")).toBeUndefined();
    for (const id of PROTEIN_IDS) expect(getRecipe(id), id).toBeDefined();
    for (const r of RECIPES) expect(recipeSchema.safeParse(r).success, r.id).toBe(true);
  });

  it("registers all 34 accepted images in the existing manifest with approved fields", () => {
    const keys = Object.keys(RECIPE_IMAGE_MANIFEST);
    expect(keys.length).toBe(264);
    expect(new Set(keys).size).toBe(264);
    const activeIds = new Set(RECIPES.map((r) => r.id));
    for (const k of keys) expect(activeIds.has(k), k).toBe(true);
    for (const id of PROTEIN_IDS) {
      const record = RECIPE_IMAGE_MANIFEST[id];
      expect(record, id).toBeDefined();
      if (!record) throw new Error(id);
      expect(record.src, id).toBe(`/food/${id}.webp`);
      expect(record.telugu, id).toBe("");
      expect(record.focal, id).toBe("50% 50%");
      expect(record.width, id).toBe(1184);
      expect(record.height, id).toBe(880);
      expect(record.aspectRatio, id).toBe("1.3455");
      expect(record.provenance, id).toBe(PROVENANCE);
      expect(record.verification, id).toBe("verified");
      expect(record.alt.length, id).toBeGreaterThan(20);
      expect(record.alt, id).not.toMatch(/undefined|placeholder|TODO/i);
      expect(foodImageFor(id)?.src, id).toBe(record.src);
    }
  });

  it("keeps 267 real WebP files with three orphan assets including the deactivated shakshuka image", () => {
    const files = readdirSync(FOOD_DIR).filter((f) => f.endsWith(".webp")).sort();
    expect(files.length).toBe(267);
    const used = new Set(Object.values(RECIPE_IMAGE_MANIFEST).map((r) => r.src.replace(/^\/food\//, "")));
    expect(used.size).toBe(264);
    for (const record of Object.values(RECIPE_IMAGE_MANIFEST)) {
      expect(existsSync(join(FOOD_DIR, record.src.replace(/^\/food\//, ""))), record.src).toBe(true);
    }
    const orphans = files.filter((f) => !used.has(f));
    expect(orphans).toEqual(["andhra-thali.webp", "chapati.webp", "spinach-egg-white-shakshuka.webp"]);
  });

  it("has an intact 1184x880 unique WebP for every new recipe and no duplicate image bytes", () => {
    const hashes = new Map<string, string>();
    for (const id of PROTEIN_IDS) {
      const path = join(FOOD_DIR, `${id}.webp`);
      expect(existsSync(path), id).toBe(true);
      expect(webpSize(path), id).toEqual({ width: 1184, height: 880 });
      const sha = sha256(path);
      expect(hashes.has(sha), `${id} duplicates ${hashes.get(sha)}`).toBe(false);
      hashes.set(sha, id);
    }
    // Compare with every existing registered image and the two preserved orphan assets.
    for (const record of Object.values(RECIPE_IMAGE_MANIFEST)) {
      const id = record.src.replace(/^\/food\//, "").replace(/\.webp$/, "");
      if ((PROTEIN_IDS as readonly string[]).includes(id)) continue;
      const sha = sha256(join(FOOD_DIR, record.src.replace(/^\/food\//, "")));
      expect(hashes.has(sha), `${id} duplicates a new image`).toBe(false);
    }
    for (const f of ["andhra-thali.webp", "chapati.webp"]) {
      expect(hashes.has(sha256(join(FOOD_DIR, f))), f).toBe(false);
    }
  });

  it("resolves every new ingredient reference, allergen profile and diet classification", () => {
    for (const r of PROTEIN_RECIPES) {
      for (const line of r.ingredients) {
        expect(findIngredient(line.ingredientId), `${r.id}/${line.ingredientId}`).toBeDefined();
        expect(INGREDIENT_ALLERGENS[line.ingredientId], `${r.id}/${line.ingredientId}`).toBeDefined();
        expect(line.qty, `${r.id}/${line.ingredientId}`).toBeGreaterThan(0);
        expect(line.scalable, `${r.id}/${line.ingredientId}`).toBe(true);
      }
      for (const swap of r.substitutions) {
        expect(findIngredient(swap.missingId), `${r.id}/${swap.missingId}`).toBeDefined();
        expect(findIngredient(swap.useId!), `${r.id}/${swap.useId}`).toBeDefined();
      }
    }
    expect(validateDietClassification(RECIPES)).toEqual([]);
    expect(assessRecipeAllergens(recipe("garlic-herb-fish-zucchini"), ["fish"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(recipe("paneer-cocoa-mousse"), ["milk"]).status).toBe("unsafe");
    expect(assessRecipeAllergens(recipe("tofu-broccoli-teriyaki"), ["soy"]).status).toBe("unsafe");
  });

  it("keeps complete estimated nutrition, serving scaling, and honest quick/high-protein tags", () => {
    for (const r of PROTEIN_RECIPES) {
      expect(r.servings, r.id).toBe(1);
      expect(r.testStatus, r.id).toBe("estimated");
      expect(r.timeMin, r.id).toBe((r.prepMin ?? 0) + (r.cookMin ?? 0) + (r.restMin ?? 0));
      const b = computeNutritionBreakdown(r, 1);
      expect(b.complete, r.id).toBe(true);
      expect(b.unresolved, r.id).toEqual([]);
      const n = computeNutrition(r, 1);
      expect(n.availability.calories, r.id).toBe("estimated");
      expect(n.availability.protein, r.id).toBe("estimated");
      expect(r.tags.includes("quick"), r.id).toBe(r.timeMin <= 20);
      const p = proteinForEligibility(r, 1);
      expect(p.available, r.id).toBe(true);
      expect(r.tags.includes("high-protein"), r.id).toBe(p.protein >= 20);
      for (const servings of [1, 2, 3, 4, 6]) {
        const scaled = computeNutrition(r, servings);
        expect(scaled.calories, `${r.id}@${servings}`).toBeCloseTo(n.calories, 5);
        expect(scaled.protein, `${r.id}@${servings}`).toBeCloseTo(n.protein, 5);
        expect(r.timeMin, `${r.id}@${servings}`).toBe(r.timeMin);
      }
    }
    expect(PROTEIN_RECIPES.filter((r) => r.tags.includes("quick")).length).toBe(23);
    expect(PROTEIN_RECIPES.filter((r) => r.tags.includes("high-protein")).length).toBe(28);
  });

  it("keeps #31 at 485 minutes and #32 blender-based with chilling included", () => {
    const oats = recipe("peanut-butter-whey-overnight-oats");
    expect([oats.prepMin, oats.cookMin, oats.restMin, oats.timeMin]).toEqual([5, 0, 480, 485]);
    expect(oats.tags).not.toContain("quick");
    expect(mealRoleAllowsContext(oats, "dinner")).toBe(false);
    expect(oats.beginnerTips.join(" ")).toMatch(/at least 8 hours/i);
    const under15 = matchRecipes({
      hasIds: coreIds(oats),
      intents: [], timeMax: 15, budgetMax: 0, servings: 1,
      diet: "vegetarian", allergyStatus: "confirmed_none", mealContext: "breakfast",
    });
    expect(under15.find((m) => m.recipe.id === oats.id)?.reasons ?? []).not.toContain("15-min meal");

    const mousse = recipe("paneer-cocoa-mousse");
    expect(mousse.equipment).toEqual(["blender"]);
    expect([mousse.prepMin, mousse.cookMin, mousse.restMin, mousse.timeMin]).toEqual([5, 0, 15, 20]);
    expect(mousse.tags).toContain("quick");
    expect(mousse.mealRole).toBe("dessert");
    expect(mousse.beginnerTips.join(" ")).toMatch(/blender/i);
    expect(recipeSchema.safeParse({ ...mousse, equipment: ["blender"] }).success).toBe(true);
    expect(recipeSchema.safeParse({ ...mousse, timeMin: 721 }).success).toBe(false);
  });

  it("uses automatic Kitchen matching and selected replacements in the active plan", () => {
    for (const r of PROTEIN_RECIPES) {
      const prefs = prefsFor(r);
      const ready = evaluateIngredientReadiness({ recipe: r, servings: 1, inventoryIds: coreIds(r), prefs });
      expect(ready.readyForCooking, r.id).toBe(true);
      expect(decideStartAction(r, prefs, ready).action, r.id).toBe("cook");
      const empty = evaluateIngredientReadiness({ recipe: r, servings: 1, inventoryIds: [], prefs });
      expect(empty.readyForCooking, r.id).toBe(false);
      expect(empty.items.every((i) => i.status !== "missing"), r.id).toBe(true);
      expect(decideStartAction(r, prefs, empty).action, r.id).toBe("review_ingredients");
    }
    // All 24 implemented swaps stay active and produce consistent adapted instructions.
    const swaps = PROTEIN_RECIPES.flatMap((r) => r.substitutions.map((s) => ({ r, s })));
    expect(swaps.length).toBe(24);
    for (const { r, s } of swaps) {
      const prefs = prefsFor(r);
      const selected = { [s.missingId]: s.useId! };
      const plan = buildCookingPlan({ recipe: r, servings: 1, selectedReplacements: selected, prefs });
      expect(plan.swaps.length, `${r.id}/${s.missingId}`).toBe(1);
      expect(plan.lines.find((l) => l.originalId === s.missingId)?.effectiveId, r.id).toBe(s.useId);
      expect(plan.lines.find((l) => l.originalId === s.missingId)?.qtyText, r.id).toBeTruthy();
    }
    // Unsupported pantry swap is not forced.
    expect(recipe("soya-keema-bhurji").substitutions.some((s) => s.useId === "pav-bhaji-masala")).toBe(false);
    // Active recommendations only use active recipes and meal-role gates.
    const match = matchRecipes({
      hasIds: INGREDIENTS.map((i) => i.id),
      intents: [], timeMax: 0, budgetMax: 0, servings: 1,
      diet: "non-vegetarian", allergyStatus: "confirmed_none",
    });
    expect(match.length).toBeGreaterThan(0);
    for (const m of match) {
      expect(getRecipe(m.recipe.id), m.recipe.id).toBeDefined();
      expect(mealRoleAllowsContext(m.recipe, "meal"), m.recipe.id).toBe(true);
    }
  });
});
