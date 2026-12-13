import { describe, expect, it } from "vitest";

import { RECIPES } from "@/lib/data/recipes";
import { discoverCategories } from "@/lib/data/taxonomy";
import { chooseForMe, nearRecipes, recommend } from "@/lib/engine/match";
import { filterRecipes, searchRecipes } from "@/lib/engine/search";
import {
  inspectAllergySelection,
  SUPPORTED_ALLERGEN_IDS,
} from "@/lib/food/allergens";
import {
  allergyExclusionNote,
  evaluateRecipe,
  filterForUser,
  isRecipeAllergenSafe,
  unsafeRecipeReason,
} from "@/lib/food/recommendation-policy";
import type { Intent } from "@/lib/types";

const PREFS = { diet: "eggetarian" as const, allergies: ["dairy"] };

const filters = (allergies: string[]) => ({
  hasIds: ["paneer", "tomato", "onion", "rice"],
  intents: [] as Intent[],
  timeMax: 0,
  budgetMax: 0,
  servings: 2,
  diet: "eggetarian" as const,
  allergies,
  allergyStatus: "confirmed_selection" as const,
});

describe("supported allergen identifiers", () => {
  it("defines the authoritative set", () => {
    expect([...SUPPORTED_ALLERGEN_IDS].sort()).toEqual(
      ["egg", "fish", "milk", "mustard", "peanut", "sesame", "shellfish", "soy", "tree_nut", "wheat"],
    );
  });

  it("accepts canonical ids and the explicit empty list", () => {
    expect(inspectAllergySelection([])).toEqual({
      status: "confirmed",
      known: [],
      unknown: [],
    });
    expect(inspectAllergySelection(["milk", "peanut"])).toEqual({
      status: "confirmed",
      known: ["milk", "peanut"],
      unknown: [],
    });
  });

  it("marks misspellings, old ids, case differences and unknown values unrecognized", () => {
    const bad = [
      "dairy",
      "gluten",
      "groundnut",
      "nuts",
      "peanuts",
      "tree-nuts",
      "Milk",
      "MILK",
      "soy_sauce",
      "shellfish ",
      "",
      "unknown-allergen",
    ];
    for (const value of bad) {
      const result = inspectAllergySelection([value]);
      expect(result.status).toBe("unrecognized");
      expect(result.unknown).toEqual([value]);
    }
  });

  it("preserves mixed known and unknown values instead of discarding", () => {
    const result = inspectAllergySelection(["milk", "dairy", "peanut", "Milk"]);
    expect(result.status).toBe("unrecognized");
    expect(result.known).toEqual(["milk", "peanut"]);
    expect(result.unknown).toEqual(["dairy", "Milk"]);
  });

  it("treats malformed arrays as unrecognized", () => {
    expect(inspectAllergySelection(undefined).status).toBe("unrecognized");
    expect(inspectAllergySelection("milk").status).toBe("unrecognized");
    expect(inspectAllergySelection([1, null]).unknown).toEqual(["1", "null"]);
    expect(inspectAllergySelection([["milk"]]).status).toBe("unrecognized");
  });

  it("does not auto-convert any alias", () => {
    // No alias table exists; even a plausible synonym must be reviewed.
    for (const alias of ["dairy", "gluten", "groundnut", "nuts"]) {
      expect(inspectAllergySelection([alias]).known).toEqual([]);
      expect(inspectAllergySelection([alias]).status).toBe("unrecognized");
    }
  });
});

describe("policy fails closed on unrecognized preferences", () => {
  const recipe = RECIPES.find((r) => r.id === "paneer-butter-masala")!;

  it("refuses every recipe with an explicit review reason", () => {
    const decision = evaluateRecipe(recipe, PREFS);
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("unrecognized_preferences");
    expect(decision.reason).toMatch(/review/i);
  });

  it("makes the safety helper return false", () => {
    expect(isRecipeAllergenSafe(recipe, ["dairy"])).toBe(false);
  });

  it("excludes the whole pool and explains why", () => {
    const { allowed, excluded } = filterForUser(RECIPES, PREFS);
    expect(allowed).toEqual([]);
    expect(excluded.every((d) => d.kind === "unrecognized_preferences")).toBe(true);
    expect(allergyExclusionNote(excluded)).toMatch(/review/i);
  });

  it("explains the direct-open banner", () => {
    expect(unsafeRecipeReason(recipe, PREFS)).toMatch(/review/i);
  });
});

describe("no recommendation entry point leaks with unrecognized preferences", () => {
  it("engine recommend/near/choose return nothing", () => {
    expect(recommend(filters(["dairy"]))).toEqual([]);
    expect(nearRecipes(filters(["dairy"]), 10)).toEqual([]);
    expect(chooseForMe(filters(["dairy"]))).toBeNull();
  });

  it("Discover structured filter returns nothing", () => {
    expect(filterRecipes({ allergies: ["dairy"] })).toEqual([]);
  });

  it("search returns nothing, including an empty query", () => {
    expect(searchRecipes("paneer", PREFS)).toEqual([]);
    expect(searchRecipes("", PREFS)).toEqual([]);
  });

  it("Discover categories are empty", () => {
    expect(discoverCategories(PREFS)).toEqual([]);
  });

  it("Home/Discover policy pool is empty", () => {
    expect(filterForUser(RECIPES.filter((r) => r.category !== "drink"), PREFS).allowed).toEqual([]);
  });

  it("still works normally once the unknown id is removed", () => {
    const fixed = {
      diet: "eggetarian" as const,
      allergies: [],
      allergyStatus: "confirmed_none" as const,
    };
    expect(filterForUser(RECIPES, fixed).allowed.length).toBeGreaterThan(0);
    expect(searchRecipes("paneer", fixed).length).toBeGreaterThan(0);
    expect(discoverCategories(fixed).length).toBeGreaterThan(0);
  });
});
