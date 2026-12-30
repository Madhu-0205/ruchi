// RUCHI V3.1 — scan-to-recommendation behaviour (25 separate scenarios).
// Controlled detection inputs are fed to the real shared recommendation engine.
// A recipe containing both scanned core ingredients is expected to be returned.

import { describe, expect, it } from "vitest";
import { matchRecipes, type MatchFilters } from "@/lib/engine/match";
import { getRecipe } from "@/lib/data/recipes";
import { isAssumedPantry } from "@/lib/data/ingredients";
import { evaluateRecipe } from "@/lib/food/recommendation-policy";
import type { Recipe } from "@/lib/types";

function coreIds(recipe: Recipe): string[] {
  return [
    ...new Set(
      recipe.ingredients
        .filter((i) => !i.optional && !isAssumedPantry(i.ingredientId))
        .map((i) => i.ingredientId),
    ),
  ];
}

function scanFilters(scanned: string[]): MatchFilters {
  return {
    hasIds: scanned,
    intents: [],
    timeMax: 0,
    budgetMax: 0,
    servings: 2,
    diet: "non-vegetarian",
    allergyStatus: "confirmed_none",
    context: "scan",
    scannedIds: scanned,
  };
}

const scenarios: { name: string; scan: string[]; expected: string }[] = [
  { name: "egg + onion + tomato", scan: ["egg", "onion", "tomato"], expected: "masala-omelette" },
  { name: "paneer + onion + tomato", scan: ["paneer", "onion", "tomato"], expected: "paneer-bhurji" },
  { name: "toor dal + rice", scan: ["toor-dal", "rice"], expected: "dal-rice" },
  { name: "rice + tomato", scan: ["rice", "tomato"], expected: "tomato-rice" },
  { name: "rice + curd", scan: ["rice", "curd"], expected: "curd-rice" },
  { name: "rava + onion", scan: ["rava", "onion"], expected: "upma" },
  { name: "poha + onion", scan: ["poha", "onion"], expected: "poha" },
  { name: "rice + peas", scan: ["rice", "peas"], expected: "veg-pulao" },
  { name: "paneer + tomato", scan: ["paneer", "tomato"], expected: "paneer-curry" },
  { name: "spinach + paneer", scan: ["spinach", "paneer"], expected: "palak-paneer" },
  { name: "besan + onion", scan: ["besan", "onion"], expected: "besan-chilla" },
  { name: "moong dal + ginger-garlic", scan: ["moong-dal", "ginger-garlic"], expected: "moong-dal-chilla" },
  { name: "idli batter + potato", scan: ["idli-batter", "potato"], expected: "masala-dosa" },
  { name: "idli batter + onion", scan: ["idli-batter", "onion"], expected: "idli" },
  { name: "bread + egg", scan: ["bread", "egg"], expected: "french-toast" },
  { name: "rice + lemon", scan: ["rice", "lemon"], expected: "lemon-rice" },
  { name: "rajma + onion", scan: ["rajma", "onion"], expected: "rajma-masala" },
  { name: "chana + onion", scan: ["chana-dried", "onion"], expected: "chole-masala" },
  { name: "paneer + tomato (butter masala)", scan: ["paneer", "tomato"], expected: "paneer-butter-masala" },
  { name: "paneer + peas", scan: ["paneer", "peas"], expected: "matar-paneer" },
  { name: "atta + potato", scan: ["atta", "potato"], expected: "aloo-paratha" },
  { name: "puffed rice + onion", scan: ["puffed-rice", "onion"], expected: "bhel-puri" },
  { name: "milk + tea + sugar + ginger", scan: ["milk", "tea", "sugar", "ginger"], expected: "masala-chai" },
  { name: "curd + milk", scan: ["curd", "milk"], expected: "sweet-lassi" },
  { name: "banana + oats", scan: ["banana", "oats"], expected: "banana-oats-smoothie" },
];

describe("V3.1 scan-to-recommendation scenarios", () => {
  it.each(scenarios)("scan $name returns $expected with correct missing items", ({ scan, expected }) => {
    const results = matchRecipes(scanFilters(scan));
    const ids = results.map((m) => m.recipe.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(expected);

    const hit = results.find((m) => m.recipe.id === expected)!;
    const recipe = getRecipe(expected)!;
    const expectedMissing = coreIds(recipe).filter((id) => !scan.includes(id));
    expect(hit.missing).toEqual(expectedMissing);
    expect(hit.coreTotal).toBe(coreIds(recipe).length);
    expect(hit.coreMatched).toBe(coreIds(recipe).length - expectedMissing.length);
    expect(scan.some((id) => hit.missing.includes(id))).toBe(false);
    if (expectedMissing.length === 0) {
      expect(hit.category).toBe("CAN_COOK_NOW");
    } else {
      expect(hit.category).not.toBe("CAN_COOK_NOW");
    }

    // Every returned dish must be relevant to the scan and policy-allowed.
    for (const m of results) {
      expect(coreIds(m.recipe).some((id) => scan.includes(id))).toBe(true);
      expect(
        evaluateRecipe(m.recipe, {
          diet: "non-vegetarian",
          allergies: [],
          allergyStatus: "confirmed_none",
        }).allowed,
      ).toBe(true);
    }
  });
});
