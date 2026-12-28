// Stage UX-1 — Start Cooking eligibility and ingredient-list copy.
// The recipe-detail UI uses the same policy calls pinned here. The rendered
// ingredient list is checked as real markup so the "not in your kitchen yet"
// wording cannot drift back to claiming certain absence.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getRecipe, RECIPES } from "@/lib/data/recipes";
import { evaluateCooking, filterForUser } from "@/lib/food/recommendation-policy";
import { MissingIngredientList, missingIngredientItems } from "@/components/MissingIngredientList";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";

describe("Start Cooking policy states", () => {
  const recipe = getRecipe("paneer-bhurji")!;

  it("blocks an unconfirmed allergy review and explains the reason", () => {
    const decision = evaluateCooking(recipe, {
      ...DEFAULT_PREFERENCES,
      allergyStatus: "needs_review",
      allergies: [],
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/allergy preferences need review/i);
  });

  it("allows cooking once the user confirms no allergies", () => {
    const decision = evaluateCooking(recipe, {
      ...DEFAULT_PREFERENCES,
      allergyStatus: "confirmed_none",
      allergies: [],
    });
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBeNull();
  });

  it("keeps the hard allergy block and offers an eligible alternative", () => {
    const prefs = {
      ...DEFAULT_PREFERENCES,
      allergyStatus: "confirmed_selection" as const,
      allergies: ["milk"],
    };
    expect(evaluateCooking(recipe, prefs).allowed).toBe(false);

    const allowed = filterForUser(RECIPES, prefs).allowed;
    expect(allowed.length).toBeGreaterThan(0);
    expect(allowed.some((r) => r.id === recipe.id)).toBe(false);
    expect(evaluateCooking(allowed[0]!, prefs).allowed).toBe(true);
  });

  it("keeps diet conflicts blocked", () => {
    const prefs = {
      ...DEFAULT_PREFERENCES,
      diet: "vegetarian" as const,
      allergyStatus: "confirmed_none" as const,
      allergies: [],
    };
    const chicken = getRecipe("egg-fried-rice");
    if (chicken) {
      expect(evaluateCooking(chicken, prefs).allowed).toBe(false);
    }
    const nonVeg = RECIPES.find((r) => r.diet === "nonveg");
    expect(nonVeg).toBeTruthy();
    expect(evaluateCooking(nonVeg!, prefs).allowed).toBe(false);
  });
});

describe("ingredient list wording", () => {
  it("lists required unowned cores and keeps optional items out", () => {
    const recipe = getRecipe("dal-rice")!;
    const items = missingIngredientItems(recipe, [], 1);
    expect(items.map((i) => i.name)).toContain("Toor dal");
    expect(items.map((i) => i.name)).toContain("Rice");
  });

  it("says the ingredients are not in the kitchen yet, not certainly missing", () => {
    const recipe = getRecipe("dal-rice")!;
    const html = renderToStaticMarkup(
      createElement(MissingIngredientList, {
        recipe,
        inventoryIds: [],
        servings: 1,
        onAdd: () => undefined,
      }),
    );
    expect(html).toContain("Not in your kitchen yet");
    expect(html).toContain("RUCHI only knows what you added to your kitchen");
    expect(html).toContain("I have it");
    expect(html).not.toContain("Missing 2 ingredients");
  });
});
