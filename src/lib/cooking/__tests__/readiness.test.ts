// Cooking-first readiness, replacements and active plan regressions.
// Pure model built on the existing catalog, policy, allergen and nutrition
// engines — pinned here so the journey cannot drift back to manual matching.

import { describe, expect, it } from "vitest";
import { getRecipe, RECIPES } from "@/lib/data/recipes";
import { isAssumedPantry } from "@/lib/data/ingredients";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  adaptInstructionForPlan,
  buildCookingPlan,
  buildReplacementOptions,
  evaluateIngredientReadiness,
  decideStartAction,
  replacementBlockReason,
  replacementQtyText,
  sanitizeReplacements,
} from "@/lib/cooking/readiness";
import { computeNutrition } from "@/lib/engine/nutrition";
import type { Recipe, UserPreferences } from "@/lib/types";

function prefs(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return { ...DEFAULT_PREFERENCES, allergyStatus: "confirmed_none", ...overrides };
}

const paneerBhurji = getRecipe("paneer-bhurji")!;
const dalRice = getRecipe("dal-rice")!;
const alooParatha = getRecipe("aloo-paratha")!;
const ragdaChaat = getRecipe("ragda-chaat")!;

describe("automatic Kitchen matching", () => {
  it("separates available, not-recorded, pantry and optional ingredients on an empty Kitchen", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: [],
      prefs: prefs(),
    });

    expect(readiness.totalRequired).toBe(3); // paneer, onion, tomato
    expect(readiness.availableCount).toBe(0);
    expect(readiness.unknownCount).toBe(3);
    expect(readiness.missingCount).toBe(0);
    expect(readiness.pantryCount).toBe(6);
    expect(readiness.optionalCount).toBe(2);
    expect(readiness.readyForCooking).toBe(false);
    expect(readiness.headline).toBe("You're almost ready to cook.");
    expect(readiness.summaryLine).toContain("0 of 3 ingredients available.");
    expect(readiness.summaryLine).toContain("Let's check what you have.");
    // Empty Kitchen is NOT physically missing.
    expect(readiness.toCheckItems.every((item) => item.status === "unknown")).toBe(true);
    expect(readiness.items.find((i) => i.ingredientId === "salt")?.status).toBe("pantry");
    expect(readiness.items.find((i) => i.ingredientId === "capsicum")?.status).toBe("optional");
  });

  it("counts only confirmed required ingredients as available and ignores optional/pantry", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"],
      prefs: prefs(),
    });
    expect(readiness.readyForCooking).toBe(true);
    expect(readiness.readyCount).toBe(3);
    expect(readiness.headline).toBe("You're ready to cook.");
    expect(readiness.summaryLine).toBe("3 of 3 ingredients available.");
    expect(readiness.availableItems.every((i) => i.status === "available")).toBe(true);
    // Optional and pantry never block even though they are not in the Kitchen.
    expect(readiness.unknownCount).toBe(0);
  });

  it("recomputes when inventory changes", () => {
    const before = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: [],
      prefs: prefs(),
    });
    const after = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: ["onion"],
      prefs: prefs(),
    });
    expect(after.readyCount).toBe(before.readyCount + 1);
    expect(after.unknownCount).toBe(before.unknownCount - 1);
  });

  it("keeps an explicitly marked missing ingredient distinct and blocking", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      prefs: prefs(),
      markedMissingIds: ["paneer"],
    });
    expect(readiness.items.find((i) => i.ingredientId === "paneer")?.status).toBe("missing");
    expect(readiness.missingCount).toBe(1);
    expect(readiness.unknownCount).toBe(0);
    expect(readiness.readyForCooking).toBe(false);
  });

  it("treats an approved replacement as meeting the ingredient need", () => {
    // V3.1: a selected replacement must actually be stocked to satisfy the need.
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato", "tofu"],
      prefs: prefs(),
      selectedReplacements: { paneer: "tofu" },
    });
    const paneer = readiness.items.find((i) => i.ingredientId === "paneer");
    expect(paneer?.status).toBe("replaced");
    expect(paneer?.replacement?.name).toBe("Tofu");
    expect(readiness.replacedCount).toBe(1);
    expect(readiness.readyForCooking).toBe(true);
    expect(readiness.readyCount).toBe(3);
  });

  it("updates displayed quantities and readiness when servings change", () => {
    const at2 = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      prefs: prefs(),
    });
    const at4 = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 4,
      inventoryIds: ["onion", "tomato"],
      prefs: prefs(),
    });
    const paneer2 = at2.items.find((i) => i.ingredientId === "paneer")?.qtyText;
    const paneer4 = at4.items.find((i) => i.ingredientId === "paneer")?.qtyText;
    expect(paneer2).toBe("200 g");
    expect(paneer4).toBe("400 g");
    expect(at4.availableCount).toBe(at2.availableCount);
  });
});

describe("intelligent replacement rules", () => {
  it("uses only the recipe's own rules and reports no suitable replacement when none exists", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: ragdaChaat,
      servings: 2,
      inventoryIds: [],
      prefs: prefs(),
    });
    const peas = readiness.toCheckItems.find((i) => i.ingredientId === "dried-white-peas");
    expect(peas?.replacements).toEqual([]);
    expect(peas?.blockedReplacements).toEqual([]);
    const dalOptions = buildReplacementOptions(
      dalRice,
      "ghee",
      [],
      prefs(),
      2,
    );
    expect(dalOptions.options.map((o) => o.useId)).toEqual(["oil"]);
    expect(dalOptions.options[0]!.message).toMatch(/oil/i);
  });

  it("orders alternatives: already in Kitchen, then pantry staple, then not recorded", () => {
    const withSwaps: Recipe = {
      ...paneerBhurji,
      substitutions: [
        { missingId: "paneer", useId: "soya-chunks", message: "Not recorded alternative." },
        { missingId: "paneer", useId: "oil", message: "Pantry alternative." },
        { missingId: "paneer", useId: "tofu", message: "Kitchen alternative." },
      ],
    };
    expect(isAssumedPantry("oil")).toBe(true);
    const { options } = buildReplacementOptions(
      withSwaps,
      "paneer",
      ["tofu"],
      prefs(),
      2,
    );
    expect(options.map((o) => o.useId)).toEqual(["tofu", "oil", "soya-chunks"]);
    expect(options.map((o) => o.availability)).toEqual([
      "in_kitchen",
      "pantry_assumed",
      "not_recorded",
    ]);
  });

  it("never offers a replacement that conflicts with allergies", () => {
    const milkPrefs = prefs({ allergies: ["milk"], allergyStatus: "confirmed_selection" });
    const reason = replacementBlockReason(
      { missingId: "tofu", useId: "paneer", message: "Use paneer." },
      milkPrefs,
    );
    expect(reason).toMatch(/milk/i);
    const withRule: Recipe = {
      ...paneerBhurji,
      substitutions: [{ missingId: "paneer", useId: "paneer", message: "Same thing." }],
    };
    const readiness = evaluateIngredientReadiness({
      recipe: withRule,
      servings: 2,
      inventoryIds: [],
      prefs: milkPrefs,
    });
    const paneer = readiness.items.find((i) => i.ingredientId === "paneer");
    expect(paneer?.replacements).toEqual([]);
    expect(paneer?.blockedReplacements[0]?.reason).toMatch(/milk/i);
    expect(sanitizeReplacements(withRule, { paneer: "paneer" }, milkPrefs)).toEqual({});
  });

  it("never offers a replacement that conflicts with diet preferences", () => {
    const vegPrefs = prefs({ diet: "vegetarian" });
    const reason = replacementBlockReason(
      { missingId: "paneer", useId: "chicken-breast", message: "Use chicken." },
      vegPrefs,
    );
    expect(reason).toMatch(/diet/i);
    expect(
      replacementBlockReason(
        { missingId: "paneer", useId: "chicken-breast", message: "Use chicken." },
        prefs({ diet: "eggetarian" }),
      ),
    ).toMatch(/diet/i);
  });

  it("requires allergy confirmation before a replacement can be used", () => {
    const reason = replacementBlockReason(
      { missingId: "paneer", useId: "tofu", message: "Use tofu." },
      prefs({ allergyStatus: "needs_review" }),
    );
    expect(reason).toMatch(/confirm your allergy/i);
    expect(
      sanitizeReplacements(paneerBhurji, { paneer: "tofu" }, prefs({ allergyStatus: "needs_review" })),
    ).toEqual({});
  });

  it("drops an invalid selected replacement during readiness recomputation", () => {
    const milkPrefs = prefs({ allergies: ["milk"], allergyStatus: "confirmed_selection" });
    const withRule: Recipe = {
      ...dalRice,
      substitutions: [{ missingId: "ghee", useId: "ghee", message: "Same thing." }],
    };
    const readiness = evaluateIngredientReadiness({
      recipe: withRule,
      servings: 2,
      inventoryIds: ["toor-dal", "water", "rice", "tomato"],
      prefs: milkPrefs,
      selectedReplacements: { ghee: "ghee" },
    });
    const ghee = readiness.items.find((i) => i.ingredientId === "ghee");
    expect(ghee?.status).toBe("unknown");
    expect(ghee?.replacement).toBeUndefined();
  });

  it("scales the authored replacement amount with servings without inventing ratios", () => {
    const gheeRule = alooParatha.substitutions.find((s) => s.missingId === "ghee")!;
    expect(replacementQtyText(alooParatha, gheeRule, 2)).toBe("3 tbsp");
    expect(replacementQtyText(alooParatha, gheeRule, 4)).toBe("6 tbsp");
    // dal-rice's ghee rule has no authored amount: never invent one.
    const noQtyRule = dalRice.substitutions.find((s) => s.missingId === "ghee")!;
    expect(replacementQtyText(dalRice, noQtyRule, 2)).toBeNull();
  });
});

describe("replacement-aware nutrition and active cooking plan", () => {
  it("recalculates nutrition when a selected replacement changes the ingredient", () => {
    const original = computeNutrition(paneerBhurji, 2);
    const plan = buildCookingPlan({
      recipe: paneerBhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
    });
    expect(plan.hasReplacements).toBe(true);
    expect(plan.nutritionOptions.substitutions).toEqual({ paneer: "tofu" });
    const recalculated = computeNutrition(paneerBhurji, 2, plan.nutritionOptions);
    expect(recalculated.calories).not.toBe(original.calories);
    expect(recalculated.protein).not.toBe(original.protein);
    // No authored amount on this rule → the engine value is an estimate.
    expect(plan.nutritionEstimated).toBe(true);
  });

  it("uses an authored replacement amount in nutrition when the rule provides one", () => {
    const ruleRecipe: Recipe = {
      ...paneerBhurji,
      substitutions: [
        { missingId: "paneer", useId: "tofu", message: "Use half the tofu.", qty: 100, unit: "g" },
      ],
    };
    const plan = buildCookingPlan({
      recipe: ruleRecipe,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
    });
    expect(plan.nutritionEstimated).toBe(false);
    expect(plan.nutritionOptions.substitutionQuantities).toEqual({
      paneer: { qty: 100, unit: "g" },
    });
    const withoutQty = computeNutrition(ruleRecipe, 2, {
      includedOptionalIds: [],
      substitutions: { paneer: "tofu" },
    });
    const withQty = computeNutrition(ruleRecipe, 2, plan.nutritionOptions);
    expect(withQty.protein).toBeLessThan(withoutQty.protein);
  });

  it("reflects the selected replacement in quantities, swaps and instructions", () => {
    const plan = buildCookingPlan({
      recipe: alooParatha,
      servings: 4,
      includedOptionalIds: [],
      selectedReplacements: { ghee: "oil" },
      prefs: prefs(),
    });
    const gheeLine = plan.lines.find((l) => l.originalId === "ghee");
    expect(gheeLine).toMatchObject({
      effectiveId: "oil",
      name: "Oil",
      originalName: "Ghee",
      qtyText: "6 tbsp",
      replaced: true,
    });
    expect(plan.swaps).toEqual([
      expect.objectContaining({
        missingId: "ghee",
        useId: "oil",
        qtyText: "6 tbsp",
      }),
    ]);
    expect(plan.nutritionOptions.substitutions).toEqual({ ghee: "oil" });
    expect(plan.nutritionOptions.substitutionQuantities).toEqual({
      ghee: { qty: 3, unit: "tbsp" },
    });
    expect(plan.nutritionEstimated).toBe(false);
    const step = alooParatha.steps.find((s) => /ghee/i.test(s.text))!;
    const adapted = adaptInstructionForPlan(step.text, plan);
    expect(adapted).not.toMatch(/ghee/i);
    expect(adapted).toMatch(/oil/i);
    // The original recipe stays canonical.
    expect(step.text).toMatch(/ghee/i);
    expect(alooParatha.ingredients.some((i) => i.ingredientId === "ghee")).toBe(true);

    const paneerPlan = buildCookingPlan({
      recipe: paneerBhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
    });
    const lookFor = paneerBhurji.steps[0]!.lookFor;
    expect(lookFor).toMatch(/paneer/i);
    expect(adaptInstructionForPlan(lookFor, paneerPlan)).not.toMatch(/paneer/i);
    expect(adaptInstructionForPlan(lookFor, paneerPlan)).toMatch(/tofu/i);
  });
});

describe("Start Cooking decision", () => {
  const allRequired = ["paneer", "onion", "tomato"];

  it("asks for inline allergy confirmation first for a new user", () => {
    const p = prefs({ allergyStatus: "needs_review" });
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: allRequired,
      prefs: p,
    });
    expect(decideStartAction(paneerBhurji, p, readiness).action).toBe("review_allergy");
  });

  it("starts cooking directly when the recipe is ready and preferences confirmed", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: allRequired,
      prefs: prefs(),
    });
    const decision = decideStartAction(paneerBhurji, prefs(), readiness);
    expect(decision.action).toBe("cook");
    expect(decision.reason).toBeNull();
  });

  it("opens the ingredient check when required ingredients are unconfirmed", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: [],
      prefs: prefs(),
    });
    expect(decideStartAction(paneerBhurji, prefs(), readiness).action).toBe(
      "review_ingredients",
    );
  });

  it("keeps confirmed allergy conflicts blocked with a clear reason", () => {
    const p = prefs({ allergies: ["milk"], allergyStatus: "confirmed_selection" });
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: allRequired,
      prefs: p,
    });
    const decision = decideStartAction(paneerBhurji, p, readiness);
    expect(decision.action).toBe("blocked_conflict");
    expect(decision.reason).toMatch(/milk/i);
  });

  it("does not treat optional or pantry items as mandatory", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: paneerBhurji,
      servings: 2,
      inventoryIds: allRequired,
      prefs: prefs(),
    });
    expect(readiness.readyForCooking).toBe(true);
    expect(decideStartAction(paneerBhurji, prefs(), readiness).action).toBe("cook");
    expect(RECIPES.length).toBe(264);
  });
});
