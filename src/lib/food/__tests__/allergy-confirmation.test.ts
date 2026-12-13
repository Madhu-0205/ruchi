import { describe, expect, it } from "vitest";

import { RECIPES } from "@/lib/data/recipes";
import {
  discoverBrowsingCategories,
  discoverCategories,
} from "@/lib/data/taxonomy";
import { recommend } from "@/lib/engine/match";
import { filterRecipes, searchRecipes } from "@/lib/engine/search";
import {
  allergyPreferenceState,
  inspectAllergySelection,
} from "@/lib/food/allergens";
import {
  browseCatalog,
  dietAllows,
  evaluateCooking,
  evaluateRecipe,
  filterForUser,
  generalCatalogNotice,
  isRecipeAllergenSafe,
  unsafeRecipeReason,
} from "@/lib/food/recommendation-policy";
import { normalizeSnapshot } from "@/lib/store/persistence/envelope";
import type { AllergyPreferenceStatus, UserPreferences } from "@/lib/types";

const prefs = (
  allergies: string[],
  allergyStatus: AllergyPreferenceStatus = "needs_review",
  diet: UserPreferences["diet"] = "eggetarian",
): UserPreferences => ({
  diet,
  allergies,
  allergyStatus,
  fitnessGoal: "none",
  skill: "beginner",
  defaultServings: 1,
  budget: 100,
  cuisines: ["Indian"],
  equipment: ["stove", "pan", "pot"],
});

describe("explicit confirmation states", () => {
  it("never treats a missing marker as confirmed (M0.2 F-01)", () => {
    // An absent marker is a review requirement, never proof of confirmation.
    expect(allergyPreferenceState({ allergies: [] })).toBe("needs_review");
    expect(allergyPreferenceState({ allergies: ["milk"] })).toBe("needs_review");
    expect(allergyPreferenceState({ allergies: [], allergyStatus: undefined })).toBe(
      "needs_review",
    );
    expect(allergyPreferenceState({ allergies: [], allergyStatus: null })).toBe("needs_review");
    expect(allergyPreferenceState({ allergies: [], allergyStatus: "confirmed" })).toBe(
      "needs_review",
    );
    expect(allergyPreferenceState({ allergies: [], allergyStatus: "needs_review" })).toBe(
      "needs_review",
    );
    expect(
      allergyPreferenceState({ allergies: [], allergyStatus: "confirmed_none" }),
    ).toBe("confirmed_none");
  });

  it("fails closed for a missing or malformed allergy array", () => {
    // Not an array at all: nothing can be validated, so nothing is confirmed.
    expect(allergyPreferenceState({ allergies: undefined })).toBe("unrecognized");
    expect(allergyPreferenceState({ allergies: "milk" })).toBe("unrecognized");
    expect(allergyPreferenceState({ allergies: [null, 42] as unknown[] })).toBe("unrecognized");
    // ...even when a marker claims confirmation.
    expect(
      allergyPreferenceState({ allergies: undefined, allergyStatus: "confirmed_none" }),
    ).toBe("unrecognized");
  });

  it("accepts confirmed_selection only with at least one known id", () => {
    expect(
      allergyPreferenceState({
        allergies: ["milk"],
        allergyStatus: "confirmed_selection",
      }),
    ).toBe("confirmed_selection");
    expect(
      allergyPreferenceState({
        allergies: [],
        allergyStatus: "confirmed_selection",
      }),
    ).toBe("needs_review");
  });

  it("keeps unknown ids and forces unrecognized regardless of the marker", () => {
    const state = {
      allergies: ["milk", "dairy"],
      allergyStatus: "confirmed_selection" as const,
    };
    expect(allergyPreferenceState(state)).toBe("unrecognized");
    expect(inspectAllergySelection(state.allergies).unknown).toEqual(["dairy"]);
    expect(inspectAllergySelection(state.allergies).known).toEqual(["milk"]);
  });

  it("does not confirm the remainder automatically after removing an unknown id", () => {
    const remaining = ["milk"];
    expect(
      allergyPreferenceState({
        allergies: remaining,
        allergyStatus: "needs_review",
      }),
    ).toBe("needs_review");
  });

  it("requires review after clearing the final recognized allergy", () => {
    expect(
      allergyPreferenceState({
        allergies: [],
        allergyStatus: "needs_review",
      }),
    ).toBe("needs_review");
  });
});

describe("general catalog browsing while review is pending", () => {
  it("lets a marker-less legacy guest browse without enabling personalized picks", () => {
    const legacy = normalizeSnapshot(
      { name: "Legacy", prefs: { diet: "eggetarian", allergies: [] } },
      1_000,
    ).snapshot.prefs;
    expect(legacy.allergyStatus).toBe("needs_review");
    expect(browseCatalog(RECIPES, legacy).length).toBeGreaterThan(0);
    expect(filterForUser(RECIPES, legacy).allowed).toEqual([]);
  });

  it("browses only diet-compatible recipes without calling them safe", () => {
    const pending = prefs([]);
    const browsed = browseCatalog(RECIPES, pending);
    expect(browsed.length).toBeGreaterThan(0);
    expect(browsed.every((r) => dietAllows(r, pending.diet))).toBe(true);
    expect(generalCatalogNotice(pending)).toMatch(/can't mark any dish as personally safe/i);
    // These are the catalog calls the Home/Discover general-browse path uses.
    const searchPrefs = { ...pending, allergies: [], allergyStatus: "confirmed_none" as const };
    expect(searchRecipes("", searchPrefs).length).toBeGreaterThan(0);
    expect(discoverBrowsingCategories(pending).length).toBeGreaterThan(0);
    // Personalized policy remains closed.
    expect(filterForUser(RECIPES, pending).allowed).toEqual([]);
  });

  it("applies each supported diet during general browsing", () => {
    const veg = prefs([], "needs_review", "vegetarian");
    const egg = prefs([], "needs_review", "eggetarian");
    const nonveg = prefs([], "needs_review", "non-vegetarian");
    expect(browseCatalog(RECIPES, veg).every((r) => r.diet === "veg")).toBe(true);
    expect(browseCatalog(RECIPES, egg).some((r) => r.diet === "nonveg")).toBe(false);
    expect(browseCatalog(RECIPES, egg).some((r) => r.diet === "egg")).toBe(true);
    expect(browseCatalog(RECIPES, nonveg).length).toBe(RECIPES.length);
    expect(
      discoverBrowsingCategories(veg).every((c) =>
        c.recipes.every((r) => r.diet === "veg"),
      ),
    ).toBe(true);
    expect(
      discoverBrowsingCategories(egg).every((c) =>
        c.recipes.every((r) => r.diet !== "nonveg"),
      ),
    ).toBe(true);
    expect(
      searchRecipes("", {
        ...veg,
        allergies: [],
        allergyStatus: "confirmed_none",
      }).every((r) => r.diet === "veg"),
    ).toBe(true);
    expect(
      searchRecipes("", {
        ...egg,
        allergies: [],
        allergyStatus: "confirmed_none",
      }).some((r) => r.diet === "nonveg"),
    ).toBe(false);
  });

  it("keeps the conservative fallback for an unsupported diet", () => {
    const unknown = prefs([], "needs_review", "vegan" as UserPreferences["diet"]);
    expect(browseCatalog(RECIPES, unknown).every((r) => r.diet === "veg")).toBe(true);
  });

  it("does not open general browsing for unrecognized preferences", () => {
    const unknown = prefs(["dairy"]);
    expect(browseCatalog(RECIPES, unknown)).toEqual([]);
    expect(discoverBrowsingCategories(unknown)).toEqual([]);
    expect(generalCatalogNotice(unknown)).toBeNull();
  });

  it("keeps confirmed states on the personalized policy", () => {
    const none = prefs([], "confirmed_none");
    const selection = prefs(["milk"], "confirmed_selection");
    expect(browseCatalog(RECIPES, none)).toEqual(filterForUser(RECIPES, none).allowed);
    expect(browseCatalog(RECIPES, selection)).toEqual(
      filterForUser(RECIPES, selection).allowed,
    );
  });
});

describe("cooking eligibility while review is pending", () => {
  const recipe = RECIPES[0]!;

  it("blocks cooking for needs_review even though the recipe is inspectable", () => {
    const decision = evaluateCooking(recipe, prefs([]));
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/cooking stays blocked/i);
    expect(decision.hiddenFromPersonalized).toBe(false);
  });

  it("blocks cooking for unrecognized identifiers", () => {
    const decision = evaluateCooking(recipe, prefs(["dairy"]));
    expect(decision.allowed).toBe(false);
    expect(decision.hiddenFromPersonalized).toBe(true);
  });

  it("allows confirmed-none cooking only when the normal diet gate passes", () => {
    const safe = RECIPES.find((r) => r.diet === "veg")!;
    expect(evaluateCooking(safe, prefs([], "confirmed_none")).allowed).toBe(true);
    const chicken = RECIPES.find((r) => r.diet === "nonveg")!;
    expect(evaluateCooking(chicken, prefs([], "confirmed_none")).allowed).toBe(false);
  });

  it("keeps confirmed-selection allergen cooking blocked", () => {
    const paneer = RECIPES.find((r) =>
      r.ingredients.some((i) => i.ingredientId === "paneer"),
    )!;
    expect(evaluateCooking(paneer, prefs(["milk"], "confirmed_selection")).allowed).toBe(
      false,
    );
  });
});

describe("recommendation enforcement while review is pending", () => {
  const recipe = RECIPES[0]!;

  it("blocks evaluateRecipe for needs_review", () => {
    const decision = evaluateRecipe(recipe, prefs([]));
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("preferences_review_required");
    expect(decision.reason).toMatch(/review/i);
  });

  it("blocks evaluateRecipe for unrecognized ids", () => {
    const decision = evaluateRecipe(recipe, prefs(["dairy"]));
    expect(decision.allowed).toBe(false);
    expect(decision.kind).toBe("unrecognized_preferences");
  });

  it("fails closed in filters, search, match and direct access", () => {
    const pending = prefs([]);
    expect(filterForUser(RECIPES, pending).allowed).toEqual([]);
    expect(searchRecipes("", pending)).toEqual([]);
    expect(filterRecipes({ allergies: pending.allergies, allergyStatus: pending.allergyStatus })).toEqual(
      [],
    );
    expect(
      recommend({
        hasIds: [],
        intents: [],
        timeMax: 0,
        budgetMax: 0,
        servings: 1,
        diet: "eggetarian",
        allergies: pending.allergies,
        allergyStatus: pending.allergyStatus ?? "needs_review",
      }),
    ).toEqual([]);
    expect(isRecipeAllergenSafe(recipe, [], "needs_review")).toBe(false);
    expect(unsafeRecipeReason(recipe, pending)).toMatch(/review/i);
  });

  it("keeps Discover empty instead of showing unverified recipes", () => {
    expect(discoverCategories(prefs([]))).toEqual([]);
  });

  it("resumes only after an explicit confirmed state", () => {
    const none = prefs([], "confirmed_none");
    expect(evaluateRecipe(recipe, none).kind).not.toBe("preferences_review_required");
    expect(filterForUser(RECIPES, none).allowed.length).toBeGreaterThan(0);
    expect(searchRecipes("", none).length).toBeGreaterThan(0);

    const paneerRecipe = RECIPES.find((r) =>
      r.ingredients.some((i) => i.ingredientId === "paneer"),
    )!;
    expect(isRecipeAllergenSafe(paneerRecipe, ["milk"], "confirmed_selection")).toBe(false);
    expect(isRecipeAllergenSafe(paneerRecipe, [], "confirmed_none")).toBe(true);
  });
});
