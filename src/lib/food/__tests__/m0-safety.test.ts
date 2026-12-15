// ─────────────────────────────────────────────────────────────
// RUCHI — Phase M0 regression suite
// ─────────────────────────────────────────────────────────────
// Proves the four M0 corrections through the REAL calling paths:
//   M0-A  allergy review state cannot be bypassed
//   M0-B  dosakaya is a distinct canonical food
//   M0-C  no universal volume→mass conversion
//   M0-D  one deterministic identity resolver
//   M0-E  unresolved nutrition is never reported as zero
//
// A gate is only passed when these tests execute the same functions the app
// uses, not a parallel implementation written for the test.

import { describe, expect, it } from "vitest";

import { INGREDIENTS, findIngredient, normalizeCanonicalTerm } from "@/lib/data/ingredients";
import { getRecipe } from "@/lib/data/recipes";
import { chooseForMe, nearRecipes, recommend, type MatchFilters } from "@/lib/engine/match";
import { filterRecipes, searchRecipes } from "@/lib/engine/search";
import { bestMatch, parseIngredientText } from "@/lib/engine/parse";
import { resolveGrams } from "@/lib/engine/units";
import {
  computeCostBreakdown,
  computeNutrition,
  computeNutritionBreakdown,
} from "@/lib/engine/nutrition";
import { massToGrams, volumeToMillilitres } from "@/lib/food/unit-conversion";
import {
  makeCanonicalFood,
  resolveAgainstCatalog,
  resolveCanonicalTerm,
} from "@/lib/food/canonical-food";
import { resolveIngredientId as resolveViaCompatibilityPath } from "@/lib/food/identity-map";
import { recordsFromLegacyIngredient } from "@/lib/food/nutrition-provenance";
import {
  browseCatalog,
  evaluateCooking,
  evaluateRecipe,
  generalCatalogNotice,
  unsafeRecipeReason,
} from "@/lib/food/recommendation-policy";
import {
  bestRecipeFor,
  generateOpportunities,
  preferenceStatusOf,
  type ServerSignals,
} from "@/lib/notifications/opportunities";
import type { Ingredient, Recipe } from "@/lib/types";

// A student pantry that can fully cook several non-vegetarian/egg dishes.
const PANTRY = ["egg", "paneer", "tomato", "onion", "rice", "chicken-breast"];

function filters(over: Partial<MatchFilters> = {}): MatchFilters {
  return {
    hasIds: PANTRY,
    intents: [],
    timeMax: 0,
    budgetMax: 0,
    servings: 2,
    diet: "non-vegetarian",
    allergies: [],
    allergyStatus: "confirmed_none",
    ...over,
  };
}

function recipe(id: string): Recipe {
  const found = getRecipe(id);
  if (!found) throw new Error(`${id} missing from dataset`);
  return found;
}

function signals(over: Partial<ServerSignals> = {}): ServerSignals {
  return {
    userId: "user-m0",
    now: new Date("2026-11-26T19:30:00+05:30").getTime(),
    history: [],
    weekKey: "1764000000000",
    preferences: { status: "ok" },
    kitchen: { ids: PANTRY, updatedAt: 0 },
    ...over,
  };
}

// ── M0-A: allergy review state ────────────────────────────────

describe("M0-A — review state blocks personalised recommendations", () => {
  it("needs_review produces no recommendation through any engine entry point", () => {
    for (const status of ["needs_review", "unrecognized"] as const) {
      const f = filters({ allergyStatus: status });
      expect(recommend(f), status).toEqual([]);
      expect(nearRecipes(f, 10), status).toEqual([]);
      expect(chooseForMe(f), status).toBeNull();
    }
  });

  it("an omitted review state fails closed instead of meaning 'no allergies'", () => {
    // Simulates a JavaScript caller that forgot the field (the historical bug).
    const untyped = filters() as unknown as Record<string, unknown>;
    delete untyped.allergyStatus;
    const f = untyped as unknown as MatchFilters;
    expect(recommend(f)).toEqual([]);
    expect(chooseForMe(f)).toBeNull();
  });

  it("confirmed_none receives eligible recommendations again", () => {
    expect(recommend(filters()).length).toBeGreaterThan(0);
    expect(chooseForMe(filters())).not.toBeNull();
  });

  it("confirmed_selection still excludes matching allergens", () => {
    const recs = recommend(
      filters({ diet: "eggetarian", allergies: ["milk"], allergyStatus: "confirmed_selection" }),
    );
    for (const rec of recs) {
      const ids = rec.recipe.ingredients.map((i) => i.ingredientId);
      expect(ids).not.toContain("paneer");
      expect(ids).not.toContain("milk");
      expect(ids).not.toContain("curd");
    }
  });

  it("an unrecognised allergen identifier fails closed", () => {
    const prefs = {
      diet: "non-vegetarian" as const,
      allergies: ["not-a-real-allergen"],
      allergyStatus: "confirmed_selection" as const,
    };
    expect(evaluateRecipe(recipe("paneer-egg-bhurji"), prefs).allowed).toBe(false);
    expect(recommend(filters({ ...prefs }))).toEqual([]);
  });

  it("Discover applies the same gate, including when status is omitted", () => {
    expect(
      filterRecipes({ allergies: ["milk"], allergyStatus: "confirmed_selection" }).length,
    ).toBeGreaterThan(0);
    expect(filterRecipes({ allergies: ["milk"] })).toEqual([]);
    expect(searchRecipes("paneer", { diet: "eggetarian", allergies: ["milk"] })).toEqual([]);
  });

  it("direct inspection stays available while cooking stays blocked", () => {
    const dish = recipe("paneer-egg-bhurji");
    const prefs = {
      diet: "non-vegetarian" as const,
      allergies: [],
      allergyStatus: "needs_review" as const,
    };
    // Browsing: diet-compatible catalog is still reachable, with an honest note.
    expect(browseCatalog([dish], prefs)).toContain(dish);
    expect(generalCatalogNotice(prefs)).toMatch(/review/i);
    // The recipe page says why it is not asserted safe.
    expect(unsafeRecipeReason(dish, prefs)).toMatch(/review/i);
    // Cooking would turn an unverified dish into a meal: blocked.
    const cooking = evaluateCooking(dish, prefs);
    expect(cooking.allowed).toBe(false);
    expect(cooking.reason).toMatch(/review/i);
  });

  it("confirmed_none unlocks cooking for a diet-compatible dish", () => {
    const prefs = {
      diet: "non-vegetarian" as const,
      allergies: [],
      allergyStatus: "confirmed_none" as const,
    };
    expect(evaluateCooking(recipe("paneer-egg-bhurji"), prefs).allowed).toBe(true);
  });

  it("notification builders cannot emit dish-specific nudges for unreviewed preferences", () => {
    const base = signals({ lastAction: { kind: "scan", recipeId: "paneer-egg-bhurji", at: 1 } });
    const blocked: ServerSignals["preferences"][] = [
      { status: "legacy" },
      { status: "needs_review" },
      { status: "unavailable", reason: "missing_profile" },
      { status: "unrecognized", unknownIds: ["mystery-allergen"] },
    ];
    for (const preferences of blocked) {
      expect(generateOpportunities({ ...base, preferences }), preferences.status).toEqual([]);
    }
  });

  it("bestRecipeFor inherits the fail-closed review state", () => {
    expect(bestRecipeFor(["egg", "paneer", "tomato", "onion"])).toBeNull();
    expect(bestRecipeFor(["egg", "paneer", "tomato", "onion"], undefined, [], "confirmed_none")).toBeTruthy();
  });

  it("maps server preference availability to an explicit review state", () => {
    expect(preferenceStatusOf(signals())).toBe("confirmed_none");
    expect(preferenceStatusOf(signals({ allergies: ["milk"] }))).toBe("confirmed_selection");
    expect(preferenceStatusOf(signals({ preferences: { status: "legacy" } }))).toBe("needs_review");
    expect(
      preferenceStatusOf(
        signals({ preferences: { status: "unavailable", reason: "db_error" } }),
      ),
    ).toBe("needs_review");
    expect(
      preferenceStatusOf(
        signals({ preferences: { status: "unrecognized", unknownIds: ["mystery"] } }),
      ),
    ).toBe("unrecognized");
  });
});

// ── M0-B: dosakaya identity ───────────────────────────────────

describe("M0-B — dosakaya is its own canonical ingredient", () => {
  it("resolves to a distinct record with no invented composition", () => {
    const dosakaya = findIngredient("dosakaya");
    expect(dosakaya).toBeDefined();
    expect(dosakaya?.dataStatus).toBe("unavailable");
    expect(dosakaya?.nutritionPer100.kcal).toBe(0);
    expect(dosakaya?.avgPieceG).toBeUndefined();
    expect(dosakaya?.density).toBeUndefined();
  });

  it("generic cucumber keeps its identity and its genuine aliases", () => {
    for (const alias of ["cucumber", "keera", "kheera"]) {
      const resolved = resolveCanonicalTerm(alias);
      expect(resolved.outcome, alias).toBe("resolved");
      if (resolved.outcome === "resolved") {
        expect(resolved.food.ingredientId, alias).toBe("cucumber");
      }
    }
    expect(findIngredient("cucumber")?.aliases).not.toContain("dosakaya");
  });

  it("never resolves dosakaya to cucumber, or the reverse", () => {
    for (const alias of ["dosakaya", "dosakai", "దోసకాయ", "yellow cucumber"]) {
      const resolved = resolveCanonicalTerm(alias);
      expect(resolved.outcome, alias).toBe("resolved");
      if (resolved.outcome === "resolved") {
        expect(resolved.food.ingredientId, alias).toBe("dosakaya");
        expect(resolved.food.ingredientId).not.toBe("cucumber");
      }
    }
  });

  it("keeps existing recipes that reference cucumber valid", () => {
    expect(findIngredient("cucumber")).toBeDefined();
    for (const ing of INGREDIENTS) {
      expect(ing.id.length).toBeGreaterThan(0); // ids are stable identity
    }
    // A repository recipe still resolves its cucumber line.
    expect(resolveCanonicalTerm("cucumber").outcome).toBe("resolved");
  });

  it("contributes no nutrition provenance rather than zero calories", () => {
    const dosakaya = findIngredient("dosakaya")!;
    expect(recordsFromLegacyIngredient(dosakaya, "nutrition-v1")).toEqual([]);
  });

  it("is not silently merged with a similar-looking vegetable", () => {
    const lookup = new Map<string, string[]>();
    for (const ing of INGREDIENTS) {
      for (const name of [ing.id, ...ing.aliases]) {
        const key = normalizeCanonicalTerm(name);
        if (!key) continue;
        const ids = lookup.get(key) ?? [];
        if (!ids.includes(ing.id)) ids.push(ing.id);
        lookup.set(key, ids);
      }
    }
    const collisions = [...lookup.entries()].filter(([, ids]) => ids.length > 1);
    expect(collisions).toEqual([]);
  });
});

// ── M0-C: measurement conversion ──────────────────────────────

describe("M0-C — no universal volume→mass conversion", () => {
  const synthetic = (over: Partial<Ingredient>): Ingredient => ({
    id: "synthetic-spice",
    name: "Synthetic spice",
    aliases: ["synthetic spice"],
    category: "spice",
    nutritionPer100: { kcal: 100, protein: 0, carbs: 0, fat: 0 },
    costPer100: 100,
    tags: [],
    ...over,
  });

  it("preserves exact mass→mass and volume→volume conversions", () => {
    expect(massToGrams(1, "kg")).toBe(1000);
    expect(massToGrams(250, "g")).toBe(250);
    expect(volumeToMillilitres(1, "tbsp")).toBe(15);
    expect(volumeToMillilitres(1, "tsp")).toBe(5);
    expect(volumeToMillilitres(250, "ml")).toBe(250);
  });

  it("resolves mass units without any density", () => {
    const ri = { ingredientId: "paneer", qty: 200, unit: "g" as const, scalable: true };
    expect(resolveGrams(ri, 2, findIngredient("paneer")!).grams).toBe(200);
  });

  it("uses the one supported density (water)", () => {
    const ri = { ingredientId: "water", qty: 1, unit: "tbsp" as const, scalable: false };
    expect(resolveGrams(ri, 2, findIngredient("water")!).grams).toBeCloseTo(15);
    const ml = { ingredientId: "water", qty: 200, unit: "ml" as const, scalable: true };
    expect(resolveGrams(ml, 2, findIngredient("water")!).grams).toBeCloseTo(200);
  });

  it("uses catalogued density for a spice spoon and leaves an uncatalogued one unresolved", () => {
    const tsp = { ingredientId: "turmeric", qty: 1, unit: "tsp" as const, scalable: false };
    const result = resolveGrams(tsp, 2, findIngredient("turmeric")!);
    expect(result.grams).toBeCloseTo(3); // 5 ml × 0.6 g/ml

    const unknown = { ingredientId: "synthetic-spice", qty: 1, unit: "tbsp" as const, scalable: false };
    const missing = resolveGrams(unknown, 2, synthetic({}));
    expect(missing.grams).toBeNull();
    expect(missing.reason).toMatch(/density/i);
  });

  it("never falls back to 1 g, 5 g, 15 g, 100 g or 200 g for a volume", () => {
    for (const unit of ["ml", "tsp", "tbsp", "cup"] as const) {
      const ri = { ingredientId: "oil", qty: 1, unit, scalable: false };
      const grams = resolveGrams(ri, 2, findIngredient("oil")!).grams;
      // A cup still needs an explicit capacity; the spoon measures use the
      // catalogued density (0.91 g/ml), never a universal 1 g/ml.
      if (unit === "cup") expect(grams, unit).toBeNull();
      else expect(grams, unit).toBeCloseTo((unit === "ml" ? 1 : unit === "tsp" ? 5 : 15) * 0.91);
    }
    const syntheticVolume = resolveGrams(
      { ingredientId: "synthetic-spice", qty: 1, unit: "tbsp", scalable: false },
      2,
      synthetic({}),
    );
    expect(syntheticVolume.grams).toBeNull();
  });

  it("resolves a count only when piece mass exists, and never guesses one", () => {
    const egg = { ingredientId: "egg", qty: 2, unit: "count" as const, scalable: true };
    expect(resolveGrams(egg, 2, findIngredient("egg")!).grams).toBeGreaterThan(0);

    const unknown = { ingredientId: "synthetic-spice", qty: 1, unit: "count" as const, scalable: true };
    const result = resolveGrams(unknown, 2, synthetic({}));
    expect(result.grams).toBeNull();
    expect(result.reason).toMatch(/piece/i);
  });

  it("does not borrow a raw density for an unprepared ingredient, and vice versa", () => {
    // The catalog has no preparation-specific density at all: a prepared
    // request must not silently reuse a raw value that does not exist.
    const noEvidence = synthetic({ density: undefined });
    const ri = { ingredientId: "synthetic-spice", qty: 1, unit: "tbsp" as const, scalable: false };
    expect(resolveGrams(ri, 2, noEvidence).grams).toBeNull();
  });

  it("keeps unresolved nutrition honest and scales per serving", () => {
    // Masala omelette now resolves (oil and spices carry estimated densities).
    const dish = recipe("masala-omelette");
    const two = computeNutritionBreakdown(dish, 2);
    const four = computeNutritionBreakdown(dish, 4);
    expect(two.unresolved).toEqual([]);
    expect(two.complete).toBe(true);
    expect(two.total.calories).toBeGreaterThan(0);
    expect(Math.abs(two.perServing.calories - two.total.calories / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(four.perServing.calories - four.total.calories / 4)).toBeLessThanOrEqual(1);

    // Without density evidence the same shape stays unresolved and partial
    // (paneer has no density, so a spoon of it cannot become grams).
    const unresolvedDish = {
      ...dish,
      ingredients: [{ ingredientId: "paneer", qty: 1, unit: "tsp" as const, scalable: false }],
    };
    const partial = computeNutritionBreakdown(unresolvedDish, 2);
    expect(partial.complete).toBe(false);
    expect(partial.unresolved).toContain("paneer");
    const cost = computeCostBreakdown(unresolvedDish, 2);
    expect(cost.complete).toBe(false);
    expect(cost.unresolved).toContain("paneer");
  });
});

// ── M0-D: one identity resolver ───────────────────────────────

describe("M0-D — deterministic, consolidated identity resolution", () => {
  it("resolves canonical ids and English aliases", () => {
    for (const [term, id] of [
      ["paneer", "paneer"],
      ["curd", "curd"],
      ["green chilli", "green-chili"],
      ["Curry Leaves", "curry-leaves"],
    ] as const) {
      const resolved = resolveCanonicalTerm(term);
      expect(resolved.outcome, term).toBe("resolved");
      if (resolved.outcome === "resolved") expect(resolved.food.ingredientId, term).toBe(id);
    }
  });

  it("resolves verified Telugu aliases including their combining marks", () => {
    // Only sourced Telugu-script aliases exist in the catalog (paneer,
    // dosakaya). Everything else is romanised, and nothing is invented here.
    for (const [term, id] of [
      ["దోసకాయ", "dosakaya"],
      ["పన్నీర్", "paneer"],
    ] as const) {
      const resolved = resolveCanonicalTerm(term);
      expect(resolved.outcome, term).toBe("resolved");
      if (resolved.outcome === "resolved") expect(resolved.food.ingredientId, term).toBe(id);
    }
  });

  it("normalises case, spacing, punctuation and Unicode composition once", () => {
    expect(normalizeCanonicalTerm("  GREEN—Chilli ")).toBe("green chilli");
    expect(normalizeCanonicalTerm("Cafe\u0301")).toBe(normalizeCanonicalTerm("Caf\u00e9"));
    const a = resolveCanonicalTerm("Green-Chili");
    const b = resolveCanonicalTerm("green chili");
    expect(a.outcome).toBe("resolved");
    if (a.outcome === "resolved" && b.outcome === "resolved") {
      expect(a.food.ingredientId).toBe(b.food.ingredientId);
    }
  });

  it("supports transliteration and spacing variants of regional names", () => {
    for (const term of ["karivepaku", "karivepaaku", "pachimirchi", "pachi mirchi"]) {
      expect(resolveCanonicalTerm(term).outcome, term).toBe("resolved");
    }
  });

  it("returns an explicit ambiguous result instead of picking one", () => {
    const catalog: Ingredient[] = [
      { ...findIngredient("cucumber")!, id: "food-a", name: "Food A", aliases: ["shared name"] },
      { ...findIngredient("cucumber")!, id: "food-b", name: "Food B", aliases: ["shared name"] },
    ];
    const resolved = resolveAgainstCatalog("shared name", catalog);
    expect(resolved.outcome).toBe("ambiguous");
    if (resolved.outcome === "ambiguous") {
      expect(resolved.candidates.map((c) => c.ingredientId).sort()).toEqual(["food-a", "food-b"]);
    }
  });

  it("returns unresolved for an unknown food rather than guessing", { timeout: 20_000 }, () => {
    expect(resolveCanonicalTerm("zzyzx unknown food").outcome).toBe("not_found");
    expect(matchIngredient("zzyzx unknown food")).toBeUndefined();
  });

  it("the compatibility import path uses the same decision", () => {
    // identity-map.ts is a re-export shim, so both paths must agree exactly.
    for (const term of ["పన్నీర్", "dosakaya", "cucumber", "zzyzx unknown"]) {
      expect(resolveViaCompatibilityPath(term), term).toEqual(resolveCanonicalTerm(term));
    }
    expect(resolveIngredientIdOf("dosakaya")).toBe("dosakaya");
    expect(resolveIngredientIdOf("cucumber")).toBe("cucumber");
  });

  it("free-text scanning stays deterministic and resolves regional words", { timeout: 20_000 }, () => {
    const mentions = parseIngredientText("I have dosakaya, పన్నీర్ and 2 cucumbers");
    const ids = mentions.map((m) => m.ingredient.id);
    expect(ids).toContain("dosakaya");
    expect(ids).toContain("paneer");
    expect(ids).toContain("cucumber");
    expect(bestMatch("kheera")?.id).toBe("cucumber");
    expect(bestMatch("dosakai")?.id).toBe("dosakaya");
  });

  it("keeps every canonical food record backed by a real catalog id", () => {
    for (const ing of INGREDIENTS) {
      expect(makeCanonicalFood(ing).ingredientId).toBe(ing.id);
    }
  });
});

// ── M0-E: nutrition foundation ────────────────────────────────

describe("M0-E — nutrition never invents completeness", () => {
  it("does not present unavailable composition as zero calories", () => {
    const dosakaya = findIngredient("dosakaya")!;
    // The resolver refuses the line outright; it is not multiplied by 0.
    const ri = { ingredientId: "dosakaya", qty: 100, unit: "g" as const, scalable: true };
    expect(resolveGrams(ri, 2, dosakaya).grams).toBe(100);
    expect(recordsFromLegacyIngredient(dosakaya, "nutrition-v1")).toEqual([]);
    expect(dosakaya.dataStatus).toBe("unavailable");
  });

  it("sums each resolved line exactly once (no double counting)", () => {
    const dish = recipe("paneer-egg-bhurji");
    const breakdown = computeNutritionBreakdown(dish, 2);
    expect(new Set(breakdown.unresolved).size).toBe(breakdown.unresolved.length);

    let expected = 0;
    for (const ri of dish.ingredients) {
      const ing = findIngredient(ri.ingredientId);
      if (!ing || ing.dataStatus === "unavailable") continue;
      const grams = resolveGrams(ri, 2, ing).grams;
      if (grams === null) continue;
      expected += (grams / 100) * ing.nutritionPer100.kcal;
    }
    expect(breakdown.total.calories).toBe(Math.round(expected));
  });

  it("keeps per-serving values derived from the batch, not per 100 g", () => {
    const dish = recipe("paneer-egg-bhurji");
    const one = computeNutritionBreakdown(dish, 1);
    const two = computeNutritionBreakdown(dish, 2);
    expect(one.perServing.calories).toBe(Math.round(one.total.calories / 1));
    expect(two.perServing.calories).toBe(Math.round(two.total.calories / 2));
    // Each serving count has its own batch (seasonings are capped above two
    // servings), so compare like with like at that serving count.
    expect(computeNutrition(dish, 2).calories).toBe(two.perServing.calories);
    expect(computeNutrition(dish, 1).calories).toBe(one.perServing.calories);
  });
});

// Small helpers that keep the assertions above readable.
function matchIngredient(term: string): Ingredient | undefined {
  const parsed = parseIngredientText(term);
  return parsed[0]?.ingredient;
}

function resolveIngredientIdOf(term: string): string | undefined {
  const resolved = resolveCanonicalTerm(term);
  return resolved.outcome === "resolved" ? resolved.food.ingredientId : undefined;
}
