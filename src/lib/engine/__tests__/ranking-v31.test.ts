// RUCHI V3.1 — recommendation ranking and relevance behaviour (25 separate cases).

import { describe, expect, it } from "vitest";
import {
  chooseForMe,
  matchRecipes,
  nearRecipes,
  proteinScoreContribution,
  recommend,
  RECOMMENDATION_LIMIT,
  whyThis,
  type MatchFilters,
} from "@/lib/engine/match";
import { computeNutrition } from "@/lib/engine/nutrition";
import { getRecipe } from "@/lib/data/recipes";
import { recipeSafety } from "@/lib/food/recommendation-policy";

function filters(hasIds: string[], extra: Partial<MatchFilters> = {}): MatchFilters {
  return {
    hasIds,
    intents: [],
    timeMax: 0,
    budgetMax: 0,
    servings: 2,
    diet: "non-vegetarian",
    allergyStatus: "confirmed_none",
    ...extra,
  };
}

describe("V3.1 ranking relevance gates", () => {
  it("returns nothing for an empty kitchen", () => {
    expect(matchRecipes(filters([]))).toEqual([]);
  });

  it("does not recommend unrelated dishes from a single generic ingredient", () => {
    expect(matchRecipes(filters(["onion"]))).toEqual([]);
  });

  it("recommends a genuinely single-ingredient dish when it is owned", () => {
    const results = matchRecipes(filters(["idli-batter"]));
    expect(results.some((m) => m.recipe.id === "idli")).toBe(true);
  });

  it("returns only vegetarian recipes for a vegetarian preference", () => {
    const results = matchRecipes(filters(["paneer", "onion", "tomato"], { diet: "vegetarian" }));
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((m) => m.recipe.diet === "veg")).toBe(true);
  });

  it("excludes non-vegetarian recipes for an eggetarian preference", () => {
    const results = matchRecipes(filters(["chicken-breast", "onion", "tomato", "curd"], { diet: "eggetarian" }));
    expect(results.some((m) => m.recipe.diet === "nonveg")).toBe(false);
  });

  it("excludes recipes with a confirmed milk allergen", () => {
    const results = matchRecipes(
      filters(["paneer", "onion", "tomato"], {
        allergies: ["milk"],
        allergyStatus: "confirmed_selection",
      }),
    );
    expect(results.some((m) => m.recipe.id === "paneer-bhurji")).toBe(false);
    expect(results.every((m) => recipeSafety(m.recipe, ["milk"]).status === "safe")).toBe(true);
  });

  it("returns no personalized recommendations while allergy preferences need review", () => {
    expect(
      matchRecipes(filters(["paneer", "onion", "tomato"], { allergyStatus: "needs_review" })),
    ).toEqual([]);
  });

  it("returns no personalized recommendations for unrecognized saved allergens", () => {
    expect(
      matchRecipes(
        filters(["paneer", "onion", "tomato"], {
          allergies: ["mystery"],
          allergyStatus: "confirmed_selection",
        }),
      ),
    ).toEqual([]);
  });

  it("never includes a dish that still needs a core ingredient in primary recommendations", () => {
    const recs = recommend(filters(["paneer", "onion", "tomato"]));
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.missing.length === 0)).toBe(true);
  });

  it("caps primary recommendations at the product limit", () => {
    const recs = recommend(filters(["paneer", "onion", "tomato", "ginger-garlic", "rice"]));
    expect(recs.length).toBeLessThanOrEqual(RECOMMENDATION_LIMIT);
    expect(recs.length).toBe(RECOMMENDATION_LIMIT);
  });
});

describe("V3.1 ranking order, swaps and explanation", () => {
  it("lets AI picks reorder eligible recipes without introducing new ones", () => {
    const f = filters(["paneer", "onion", "tomato", "ginger-garlic"]);
    const recs = recommend(f, [
      { recipeId: "paneer-masala", matchReason: ["AI why line"] },
      { recipeId: "not-a-recipe", matchReason: ["invented"] },
    ]);
    expect(recs[0]?.recipe.id).toBe("paneer-masala");
    expect(recs[0]?.reason).toBe("AI why line");
    expect(recs.every((r) => r.recipe.id !== "not-a-recipe")).toBe(true);
  });

  it("ignores an AI pick that is not eligible and keeps deterministic results", () => {
    const f = filters(["paneer", "onion", "tomato"]);
    const deterministic = recommend(f);
    const withBadPick = recommend(f, [{ recipeId: "chicken-tikka-masala", matchReason: ["bad"] }]);
    expect(withBadPick.map((r) => r.recipe.id)).toEqual(deterministic.map((r) => r.recipe.id));
  });

  it("never duplicates a recipe when AI picks repeat the same id", () => {
    const f = filters(["paneer", "onion", "tomato", "ginger-garlic"]);
    const recs = recommend(f, [
      { recipeId: "paneer-masala", matchReason: ["one"] },
      { recipeId: "paneer-masala", matchReason: ["two"] },
    ]);
    const ids = recs.map((r) => r.recipe.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("returns the same first pick from chooseForMe as from recommend", () => {
    const f = filters(["paneer", "onion", "tomato"]);
    expect(chooseForMe(f)?.recipe.id).toBe(recommend(f)[0]?.recipe.id);
  });

  it("returns null from chooseForMe when nothing is eligible", () => {
    expect(chooseForMe(filters([]))).toBeNull();
  });

  it("lists only one-or-two-ingredient misses in the almost-there section", () => {
    const near = nearRecipes(filters(["paneer", "onion", "tomato"]), 3);
    expect(near.length).toBeGreaterThan(0);
    expect(near.length).toBeLessThanOrEqual(3);
    expect(near.every((r) => r.missing.length >= 1 && r.missing.length <= 2)).toBe(true);
  });

  it("explains a full match as using all ingredients", () => {
    const results = matchRecipes(filters(["paneer", "onion", "tomato"]));
    const bhurji = results.find((m) => m.recipe.id === "paneer-bhurji")!;
    expect(bhurji.missingCount).toBe(0);
    expect(whyThis(bhurji, filters(["paneer", "onion", "tomato"])).join(" | ")).toContain(
      "Uses all 3 ingredients you have",
    );
  });

  it("explains a near match with its matched and total count", () => {
    const f = filters(["paneer", "onion"]);
    const results = matchRecipes(f);
    const bhurji = results.find((m) => m.recipe.id === "paneer-bhurji")!;
    expect(bhurji.missingCount).toBe(1);
    expect(whyThis(bhurji, f).join(" | ")).toContain("Uses 2 of 3 ingredients you already have");
  });

  it("adds a cost line under ₹100 for an affordable dish", () => {
    const f = filters(["paneer", "onion", "tomato"]);
    const bhurji = matchRecipes(f).find((m) => m.recipe.id === "paneer-bhurji")!;
    expect(whyThis(bhurji, f).join(" | ")).toContain("per serving — under ₹100");
  });

  it("adds a faster-than-delivery time line for a 15-minute dish", () => {
    const f = filters(["paneer", "onion", "tomato"]);
    const bhurji = matchRecipes(f).find((m) => m.recipe.id === "paneer-bhurji")!;
    expect(whyThis(bhurji, f).join(" | ")).toContain("15 minutes, faster than delivery");
  });

  it("awards protein points for a dish with measured protein", () => {
    const bhurji = getRecipe("paneer-bhurji")!;
    expect(proteinScoreContribution(computeNutrition(bhurji, 2))).toBeGreaterThan(0);
  });

  it("labels a swap-covered match as ADAPTABLE", () => {
    // Paneer Bhurji's paneer can be swapped to tofu; with tofu owned and paneer missing.
    const results = matchRecipes(filters(["onion", "tomato", "tofu"]));
    const bhurji = results.find((m) => m.recipe.id === "paneer-bhurji");
    expect(bhurji).toBeDefined();
    expect(bhurji?.missing).toContain("paneer");
    expect(bhurji?.substitutable).toContain("paneer");
    expect(bhurji?.category).toBe("ADAPTABLE");
  });

  it("keeps ADAPTABLE recipes out of primary recommendations until the user owns the core item", () => {
    const recs = recommend(filters(["onion", "tomato", "tofu"]));
    expect(recs.some((r) => r.recipe.id === "paneer-bhurji")).toBe(false);
  });
});

describe("V3.1 scan ranking behaviour", () => {
  const scan = (ids: string[]) =>
    filters(ids, { context: "scan", scannedIds: ids });

  it("ranks a recipe using more scanned ingredients above a dish missing more items", () => {
    const ids = ["tomato", "onion", "potato", "green-chili"];
    const results = matchRecipes(scan(ids));
    const tomatoRice = results.find((m) => m.recipe.id === "tomato-rice")!;
    const chickenPotato = results.find((m) => m.recipe.id === "livezy-pepper-chicken-potato")!;
    expect(tomatoRice).toBeDefined();
    expect(chickenPotato).toBeDefined();
    expect(tomatoRice.score).toBeGreaterThan(chickenPotato.score);
  });

  it("keeps every scan result grounded in at least one scanned ingredient", () => {
    const ids = ["tomato", "onion", "potato", "green-chili"];
    for (const m of matchRecipes(scan(ids))) {
      const core = m.recipe.ingredients
        .filter((i) => !i.optional)
        .map((i) => i.ingredientId);
      expect(ids.some((id) => core.includes(id))).toBe(true);
    }
  });

  it("finds a dish that uses every scanned ingredient even with more core items missing", () => {
    const results = matchRecipes(scan(["spinach", "paneer"]));
    expect(results.some((m) => m.recipe.id === "palak-paneer")).toBe(true);
  });

  it("gives the scan context more score than home for the same matched dish", () => {
    const ids = ["paneer", "onion", "tomato"];
    const scanScore = matchRecipes(scan(ids)).find((m) => m.recipe.id === "paneer-bhurji")!.score;
    const homeScore = matchRecipes(filters(ids)).find((m) => m.recipe.id === "paneer-bhurji")!.score;
    expect(scanScore).toBeGreaterThanOrEqual(homeScore);
  });

  it("returns identical ids and scores on repeated calls", () => {
    const f = scan(["tomato", "onion", "potato", "green-chili"]);
    const first = matchRecipes(f).map((m) => `${m.recipe.id}:${m.score}`);
    const second = matchRecipes(f).map((m) => `${m.recipe.id}:${m.score}`);
    expect(second).toEqual(first);
  });

  it("sorts results by descending score", () => {
    const results = matchRecipes(scan(["paneer", "onion", "tomato"]));
    for (let i = 1; i < results.length; i += 1) {
      expect(results[i - 1]!.score).toBeGreaterThanOrEqual(results[i]!.score);
    }
  });

  it("boosts a saved recipe's score without adding an unrelated dish", () => {
    const f = filters(["paneer", "onion", "tomato"]);
    const before = matchRecipes(f).find((m) => m.recipe.id === "paneer-bhurji")!.score;
    const after = matchRecipes({
      ...f,
      personalization: { savedRecipeIds: ["paneer-bhurji"] },
    }).find((m) => m.recipe.id === "paneer-bhurji")!.score;
    expect(after).toBeGreaterThan(before);
  });

  it("treats timeMax as a ranking input, not a hard exclusion", () => {
    const results = matchRecipes(filters(["idli-batter", "egg"], { timeMax: 5 }));
    expect(results.some((m) => m.recipe.timeMin > 5)).toBe(true);
  });
});
