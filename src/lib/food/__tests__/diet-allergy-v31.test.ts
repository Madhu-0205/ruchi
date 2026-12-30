// RUCHI V3.1 — diet and allergy behaviour (20+ separate cases).

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  allergyExclusionNote,
  browseCatalog,
  dietAllows,
  evaluateCooking,
  evaluateRecipe,
  filterForUser,
  generalCatalogNotice,
  isRecipeAllergenSafe,
  recipeSafety,
  substitutionAllowed,
  type PreferenceSlice,
} from "@/lib/food/recommendation-policy";
import {
  allergenLabel,
  allergyPreferenceState,
  inspectAllergySelection,
  isAllergenId,
} from "@/lib/food/allergens";
import type { UserPreferences } from "@/lib/types";

const bhurji = getRecipe("paneer-bhurji")!; // veg + milk
const omelette = getRecipe("masala-omelette")!; // egg + onion + tomato
const chicken = getRecipe("quick-chicken-curry")!; // non-veg
const upma = getRecipe("upma")!; // rava (wheat)

function prefs(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return { ...DEFAULT_PREFERENCES, allergyStatus: "confirmed_none", ...overrides };
}

describe("V3.1 diet policy", () => {
  it("allows a vegetarian dish for a vegetarian preference", () => {
    expect(evaluateRecipe(bhurji, prefs({ diet: "vegetarian" })).allowed).toBe(true);
  });

  it("excludes an egg dish for a vegetarian preference with a diet reason", () => {
    const d = evaluateRecipe(omelette, prefs({ diet: "vegetarian" }));
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("diet");
    expect(d.reason).toBe("Not vegetarian.");
  });

  it("allows an egg dish for an eggetarian preference", () => {
    expect(evaluateRecipe(omelette, prefs({ diet: "eggetarian" })).allowed).toBe(true);
  });

  it("excludes a chicken dish for an eggetarian preference with a meat reason", () => {
    const d = evaluateRecipe(chicken, prefs({ diet: "eggetarian" }));
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("diet");
    expect(d.reason).toMatch(/meat/i);
  });

  it("allows a chicken dish for a non-vegetarian preference", () => {
    expect(evaluateRecipe(chicken, prefs({ diet: "non-vegetarian" })).allowed).toBe(true);
  });

  it("falls back to the strictest supported diet for an unknown preference value", () => {
    const unknownDiet = "vegan" as unknown as PreferenceSlice["diet"];
    expect(dietAllows(bhurji, unknownDiet)).toBe(true);
    expect(dietAllows(omelette, unknownDiet)).toBe(false);
    expect(dietAllows(chicken, unknownDiet)).toBe(false);
  });
});

describe("V3.1 allergy preference state and policy", () => {
  it("blocks personalized recipes while allergy preferences need review", () => {
    const d = evaluateRecipe(bhurji, prefs({ allergyStatus: "needs_review" }));
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("preferences_review_required");
  });

  it("treats a missing allergyStatus marker as needs_review", () => {
    const d = evaluateRecipe(bhurji, { diet: "eggetarian", allergies: [] });
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("preferences_review_required");
  });

  it("blocks when a saved allergen id is unrecognized", () => {
    const d = evaluateRecipe(bhurji, {
      diet: "eggetarian",
      allergies: ["mystery"],
      allergyStatus: "confirmed_selection",
    });
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("unrecognized_preferences");
  });

  it("excludes a paneer dish for a confirmed milk allergy", () => {
    const d = evaluateRecipe(bhurji, {
      diet: "eggetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("allergen");
    expect(d.reason).toMatch(/milk/i);
  });

  it("excludes an egg dish for a confirmed egg allergy", () => {
    const d = evaluateRecipe(omelette, {
      diet: "eggetarian",
      allergies: ["egg"],
      allergyStatus: "confirmed_selection",
    });
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("allergen");
  });

  it("excludes a rava dish for a confirmed wheat allergy", () => {
    const d = evaluateRecipe(upma, {
      diet: "eggetarian",
      allergies: ["wheat"],
      allergyStatus: "confirmed_selection",
    });
    expect(d.allowed).toBe(false);
    expect(d.kind).toBe("allergen");
    expect(d.reason).toMatch(/wheat/i);
  });

  it("fails closed for generic oil when peanut allergy is selected", () => {
    const safety = recipeSafety(
      { ingredients: [{ ingredientId: "oil", qty: 1, unit: "count", scalable: false }] },
      ["peanut"],
    );
    expect(safety.status).toBe("unknown");
    expect(isRecipeAllergenSafe(
      { ingredients: [{ ingredientId: "oil", qty: 1, unit: "count", scalable: false }] },
      ["peanut"],
      "confirmed_selection",
    )).toBe(false);
  });

  it("reports a recipe with no selected allergens as safe", () => {
    expect(recipeSafety(bhurji, ["egg"]).status).toBe("safe");
  });

  it("reports conflicts with the ingredient that carries the allergen", () => {
    const safety = recipeSafety(bhurji, ["milk"]);
    expect(safety.status).toBe("unsafe");
    expect(safety.conflicts).toContainEqual({ allergen: "milk", ingredientId: "paneer" });
  });

  it("treats unrecognized allergy selections as unsafe in isRecipeAllergenSafe", () => {
    expect(isRecipeAllergenSafe(bhurji, ["mystery"], "confirmed_selection")).toBe(false);
  });

  it("accepts all supported allergen ids and rejects unknown ones", () => {
    expect(isAllergenId("milk")).toBe(true);
    expect(isAllergenId("soy")).toBe(true);
    expect(isAllergenId("peanut")).toBe(true);
    expect(isAllergenId("nut")).toBe(false);
    expect(isAllergenId("MILK")).toBe(false);
  });

  it("inspects a mixed allergy array without discarding unknown values", () => {
    const inspection = inspectAllergySelection(["milk", "nut", 7]);
    expect(inspection.status).toBe("unrecognized");
    expect(inspection.known).toEqual(["milk"]);
    expect(inspection.unknown).toEqual(["nut", "7"]);
  });

  it("requires explicit confirmation for an empty allergy list", () => {
    expect(allergyPreferenceState({ allergies: [] })).toBe("needs_review");
    expect(allergyPreferenceState({ allergies: [], allergyStatus: "confirmed_none" })).toBe(
      "confirmed_none",
    );
    expect(
      allergyPreferenceState({ allergies: [], allergyStatus: "confirmed_selection" }),
    ).toBe("needs_review");
  });

  it("does not accept confirmed_none when allergens are still stored", () => {
    expect(allergyPreferenceState({ allergies: ["milk"], allergyStatus: "confirmed_none" })).toBe(
      "needs_review",
    );
    expect(
      allergyPreferenceState({ allergies: ["milk"], allergyStatus: "confirmed_selection" }),
    ).toBe("confirmed_selection");
  });

  it("provides a human label for each allergen id", () => {
    expect(allergenLabel("milk")).toBe("Milk & dairy");
    expect(allergenLabel("shellfish")).toBe("Shellfish / prawn");
  });
});

describe("V3.1 cooking gate and catalog browsing", () => {
  it("blocks cooking while preferences need review without hiding from personalized lists", () => {
    const d = evaluateCooking(bhurji, prefs({ allergyStatus: "needs_review" }));
    expect(d.allowed).toBe(false);
    expect(d.hiddenFromPersonalized).toBe(false);
    expect(d.reason).toMatch(/need review/i);
  });

  it("blocks cooking for unrecognized saved allergens and marks it hidden from personalized lists", () => {
    const d = evaluateCooking(bhurji, {
      diet: "eggetarian",
      allergies: ["mystery"],
      allergyStatus: "confirmed_selection",
    });
    expect(d.allowed).toBe(false);
    expect(d.hiddenFromPersonalized).toBe(true);
    expect(d.reason).toMatch(/need review/i);
  });

  it("blocks cooking for a confirmed allergen conflict", () => {
    const d = evaluateCooking(bhurji, {
      diet: "eggetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(d.allowed).toBe(false);
    expect(d.hiddenFromPersonalized).toBe(true);
    expect(d.reason).toMatch(/milk/i);
  });

  it("allows cooking when preferences are confirmed and compatible", () => {
    const d = evaluateCooking(bhurji, prefs());
    expect(d.allowed).toBe(true);
    expect(d.reason).toBeNull();
    expect(d.hiddenFromPersonalized).toBe(false);
  });

  it("separates allowed and excluded recipes with filterForUser", () => {
    const result = filterForUser([bhurji, omelette, chicken], {
      diet: "vegetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(result.allowed).toHaveLength(0);
    expect(result.excluded.some((d) => d.kind === "allergen")).toBe(true);
    expect(result.excluded.some((d) => d.kind === "diet")).toBe(true);
  });

  it("explains how many dishes were hidden for allergy reasons", () => {
    const result = filterForUser([bhurji, omelette], {
      diet: "eggetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    const note = allergyExclusionNote(result.excluded);
    expect(note).toMatch(/Hidden for you/i);
    expect(note).toMatch(/2 dishes containing your allergens/i);
  });

  it("lets a needs-review user browse the diet-compatible catalog without a personal safety claim", () => {
    const p: PreferenceSlice = {
      diet: "eggetarian",
      allergies: [],
      allergyStatus: "needs_review",
    };
    const catalog = browseCatalog([bhurji, omelette, chicken], p);
    expect(catalog).toHaveLength(2);
    expect(catalog.some((r) => r.id === "quick-chicken-curry")).toBe(false);
    expect(generalCatalogNotice(p)).toMatch(/can't mark any dish as personally safe/i);
  });

  it("blocks a meat swap for a vegetarian and a soy swap for a soy allergy", () => {
    const vegetarian = prefs({ diet: "vegetarian" });
    const soy = prefs({ allergies: ["soy"], allergyStatus: "confirmed_selection" });
    expect(substitutionAllowed("chicken-breast", vegetarian)).toBe(false);
    expect(substitutionAllowed("tofu", soy)).toBe(false);
    expect(substitutionAllowed("tofu", prefs())).toBe(true);
    expect(substitutionAllowed(undefined, prefs())).toBe(true);
  });

  it("fails closed for a swap when saved allergy entries are unrecognized", () => {
    const p = prefs({ allergies: ["mystery"], allergyStatus: "confirmed_selection" });
    expect(substitutionAllowed("tofu", p)).toBe(false);
  });
});
