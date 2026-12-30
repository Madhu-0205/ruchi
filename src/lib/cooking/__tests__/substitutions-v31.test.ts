// RUCHI V3.1 — substitution and replacement validation (25+ separate cases).

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  adaptInstructionForPlan,
  buildCookingPlan,
  buildReplacementOptions,
  evaluateIngredientReadiness,
  evaluateReplacementUsability,
  replacementBlockReason,
  sanitizeReplacementsForKitchen,
} from "@/lib/cooking/readiness";
import type { PantryItem } from "@/lib/household/pantry";
import type { UserPreferences } from "@/lib/types";

const bhurji = getRecipe("paneer-bhurji")!;
const khichdi = getRecipe("moong-dal-paneer-khichdi")!;
const dalRice = getRecipe("dal-rice")!;
const NOW = new Date("2026-12-30T12:00:00Z").getTime();
const FUTURE = NOW + 5 * 86_400_000;
const PAST = NOW - 86_400_000;

function prefs(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return { ...DEFAULT_PREFERENCES, allergyStatus: "confirmed_none", ...overrides };
}

function item(
  ingredientId: string,
  quantity: number | null,
  unit: PantryItem["unit"],
  expiryDate = FUTURE,
): PantryItem {
  return {
    id: `pantry-${ingredientId}-${Math.random().toString(36).slice(2, 6)}`,
    ingredientId,
    name: ingredientId,
    quantity,
    unit,
    category: "packaged",
    storage: "pantry",
    updatedAt: NOW,
    expiryDate,
  };
}

const bhurjiRule = bhurji.substitutions.find((s) => s.missingId === "paneer")!;
const khichdiRule = khichdi.substitutions.find((s) => s.missingId === "paneer")!;
const oilRule = dalRice.substitutions.find((s) => s.missingId === "ghee" && s.useId === "oil")!;

describe("V3.1 replacement policy checks", () => {
  it("blocks a guidance-only recipe note with no specific replacement", () => {
    const rule = { missingId: "paneer", message: "Use any soft protein." };
    expect(replacementBlockReason(rule, prefs())).toMatch(/no specific replacement/i);
  });

  it("blocks a replacement id that is not in the ingredient catalog", () => {
    const rule = { missingId: "paneer", useId: "unicorn-cheese", message: "Use unicorn." };
    expect(replacementBlockReason(rule, prefs())).toMatch(/not in the ingredient catalog/i);
  });

  it("blocks replacements until allergy preferences are confirmed", () => {
    expect(replacementBlockReason(bhurjiRule, prefs({ allergyStatus: "needs_review" }))).toMatch(
      /Confirm your allergy preferences/i,
    );
  });

  it("blocks replacements when saved allergy entries are unrecognized", () => {
    const p = prefs({ allergies: ["mystery"], allergyStatus: "confirmed_selection" });
    expect(replacementBlockReason(bhurjiRule, p)).toMatch(/Review your saved allergy entries/i);
  });

  it("blocks a meat replacement for a vegetarian preference", () => {
    const rule = { missingId: "paneer", useId: "chicken-breast", message: "Use chicken." };
    expect(replacementBlockReason(rule, prefs({ diet: "vegetarian" }))).toMatch(/diet preference/i);
  });

  it("blocks a meat replacement for an eggetarian preference", () => {
    const rule = { missingId: "paneer", useId: "chicken-breast", message: "Use chicken." };
    expect(replacementBlockReason(rule, prefs({ diet: "eggetarian" }))).toMatch(/diet preference/i);
  });

  it("allows a meat replacement for a non-vegetarian preference", () => {
    const rule = { missingId: "paneer", useId: "chicken-breast", message: "Use chicken." };
    expect(replacementBlockReason(rule, prefs({ diet: "non-vegetarian" }))).toBeNull();
  });

  it("blocks tofu for a confirmed soy allergy", () => {
    const p = prefs({ allergies: ["soy"], allergyStatus: "confirmed_selection" });
    expect(replacementBlockReason(bhurjiRule, p)).toMatch(/soy/i);
  });

  it("fails closed when a replacement's allergen status is unknown", () => {
    const genericOil = { missingId: "ghee", useId: "oil", message: "Use oil." };
    const p = prefs({ allergies: ["peanut"], allergyStatus: "confirmed_selection" });
    expect(replacementBlockReason(genericOil, p)).toMatch(/can't confirm/i);
  });

  it("allows tofu for a confirmed user with no allergies and a compatible diet", () => {
    expect(replacementBlockReason(bhurjiRule, prefs())).toBeNull();
  });
});

describe("V3.1 replacement usability against kitchen stock", () => {
  it("legacy mode accepts a replacement present in legacy inventory", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: bhurjiRule,
      prefs: prefs(),
      servings: 2,
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.availability).toBe("in_kitchen");
  });

  it("legacy mode rejects a replacement absent from legacy inventory", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: bhurjiRule,
      prefs: prefs(),
      servings: 2,
      inventoryIds: [],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/not in your Kitchen/i);
  });

  it("legacy mode accepts a pantry staple replacement without stock", () => {
    const u = evaluateReplacementUsability({
      recipe: dalRice,
      rule: oilRule,
      prefs: prefs(),
      servings: 2,
      inventoryIds: [],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.availability).toBe("pantry_assumed");
  });

  it("quantity mode accepts an assumed pantry staple without a pantry line", () => {
    const u = evaluateReplacementUsability({
      recipe: dalRice,
      rule: oilRule,
      prefs: prefs(),
      servings: 2,
      pantry: [],
      inventoryIds: [],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.availability).toBe("pantry_assumed");
  });

  it("quantity mode rejects absent stock even when a legacy presence id exists", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: bhurjiRule,
      prefs: prefs(),
      servings: 2,
      pantry: [],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.availability).toBe("not_recorded");
  });

  it("rejects a zero-quantity replacement as out of stock", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: bhurjiRule,
      prefs: prefs(),
      servings: 2,
      pantry: [item("tofu", 0, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/out of stock/i);
  });

  it("rejects an expired-only replacement batch", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: bhurjiRule,
      prefs: prefs(),
      servings: 2,
      pantry: [item("tofu", 250, "g", PAST)],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/expired/i);
  });

  it("rejects an authored replacement amount when stock is short", () => {
    const u = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 50, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.shortBy).toEqual({ value: 25, unit: "g" });
    expect(u.reason).toMatch(/short by 25 g/i);
  });

  it("accepts an authored replacement amount when stock exactly matches", () => {
    const u = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 75, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.shortBy).toBeNull();
    expect(u.needsConfirmation).toBe(false);
  });

  it("accepts an authored replacement amount with extra stock left over", () => {
    const u = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 120, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(true);
  });

  it("converts kilogram stock for the authored gram replacement amount", () => {
    const good = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 0.08, "kg")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    const short = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 0.05, "kg")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(good.usable).toBe(true);
    expect(short.usable).toBe(false);
    expect(short.shortBy?.value).toBeCloseTo(25, 5);
  });

  it("requires confirmation for a usable replacement with unknown quantity", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: bhurjiRule,
      prefs: prefs(),
      servings: 2,
      pantry: [item("tofu", null, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.needsConfirmation).toBe(true);
  });

  it("ignores an expired batch when a fresh replacement batch is sufficient", () => {
    const u = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 100, "g", PAST), item("tofu", 80, "g", FUTURE)],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.needsConfirmation).toBe(false);
  });

  it("requires confirmation when a known-sufficient batch is mixed with an unknown batch", () => {
    const u = evaluateReplacementUsability({
      recipe: khichdi,
      rule: khichdiRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 80, "g"), item("tofu", null, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(true);
    expect(u.needsConfirmation).toBe(true);
  });
});

describe("V3.1 replacement sanitizing, options and cooking plan", () => {
  it("drops a selected replacement that has no stock", () => {
    const valid = sanitizeReplacementsForKitchen(bhurji, { paneer: "tofu" }, prefs(), {
      pantry: [item("paneer", 150, "g")],
      inventoryIds: ["tofu"],
      servings: 2,
      now: NOW,
    });
    expect(valid).toEqual({});
  });

  it("keeps a selected replacement that is stocked and allowed", () => {
    const valid = sanitizeReplacementsForKitchen(bhurji, { paneer: "tofu" }, prefs(), {
      pantry: [item("paneer", 150, "g"), item("tofu", 250, "g")],
      inventoryIds: ["tofu"],
      servings: 2,
      now: NOW,
    });
    expect(valid).toEqual({ paneer: "tofu" });
  });

  it("drops a selected replacement for an ingredient not in the recipe", () => {
    const valid = sanitizeReplacementsForKitchen(bhurji, { rice: "tofu" }, prefs(), {
      pantry: [item("tofu", 250, "g")],
      inventoryIds: ["tofu"],
      servings: 2,
      now: NOW,
    });
    expect(valid).toEqual({});
  });

  it("offers tofu for paneer with honest in-kitchen availability", () => {
    const { options } = buildReplacementOptions(
      bhurji,
      "paneer",
      ["paneer", "tofu"],
      prefs(),
      2,
      { pantry: [item("paneer", 150, "g"), item("tofu", 250, "g")], now: NOW },
    );
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      useId: "tofu",
      usable: true,
      availability: "in_kitchen",
      availabilityLabel: "In your Kitchen",
    });
  });

  it("does not offer a tofu replacement when tofu is not stocked", () => {
    const { options } = buildReplacementOptions(
      bhurji,
      "paneer",
      ["tofu"],
      prefs(),
      2,
      { pantry: [item("paneer", 150, "g")], now: NOW },
    );
    expect(options[0]?.usable).toBe(false);
    expect(options[0]?.reason).toMatch(/not in your Kitchen/i);
  });

  it("reports a blocked replacement separately from the offered options", () => {
    const { options, blocked } = buildReplacementOptions(
      bhurji,
      "paneer",
      ["tofu"],
      prefs({ allergies: ["soy"], allergyStatus: "confirmed_selection" }),
      2,
      { pantry: [item("tofu", 250, "g")], now: NOW },
    );
    expect(options).toHaveLength(0);
    expect(blocked).toEqual([
      expect.objectContaining({ useId: "tofu", reason: expect.stringMatching(/soy/i) }),
    ]);
  });

  it("uses the authored replacement amount in the cooking plan", () => {
    const plan = buildCookingPlan({
      recipe: khichdi,
      servings: khichdi.servings,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
      pantry: [item("tofu", 250, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    const line = plan.lines.find((l) => l.originalId === "paneer")!;
    expect(line.effectiveId).toBe("tofu");
    expect(line.replaced).toBe(true);
    expect(line.qtyText).toContain("75");
    expect(plan.nutritionEstimated).toBe(false);
    expect(plan.nutritionOptions.substitutionQuantities).toEqual({
      paneer: { qty: 75, unit: "g" },
    });
  });

  it("never invents an amount for an unquantified swap", () => {
    const plan = buildCookingPlan({
      recipe: bhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
      pantry: [item("tofu", 250, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    const line = plan.lines.find((l) => l.originalId === "paneer")!;
    expect(line.qtyText).toBe("Follow the recipe note");
    expect(plan.nutritionEstimated).toBe(true);
    expect(plan.nutritionOptions.substitutionQuantities).toEqual({});
  });

  it("rewrites the instruction ingredient name for an active swap", () => {
    const plan = buildCookingPlan({
      recipe: bhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
      pantry: [item("tofu", 250, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(adaptInstructionForPlan("Add paneer last and keep the flame low.", plan)).toBe(
      "Add Tofu last and keep the flame low.",
    );
  });

  it("leaves instructions unchanged when there is no active replacement", () => {
    const plan = buildCookingPlan({
      recipe: bhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: {},
      prefs: prefs(),
      pantry: [],
      inventoryIds: [],
      now: NOW,
    });
    expect(plan.hasReplacements).toBe(false);
    expect(adaptInstructionForPlan("Add paneer last.", plan)).toBe("Add paneer last.");
  });

  it("drops an unavailable swap from the cooking plan", () => {
    const plan = buildCookingPlan({
      recipe: bhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
      pantry: [item("paneer", 150, "g")],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(plan.hasReplacements).toBe(false);
    expect(plan.lines.find((l) => l.originalId === "paneer")?.effectiveId).toBe("paneer");
  });

  it("excludes optional ingredients that are not selected for this cook", () => {
    const plan = buildCookingPlan({
      recipe: bhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: {},
      prefs: prefs(),
      pantry: [],
      inventoryIds: [],
      now: NOW,
    });
    expect(plan.lines.some((l) => l.optional)).toBe(false);
  });

  it("cannot turn a recipe ready with a swap the pantry does not have", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["tofu"],
      pantry: [item("paneer", 150, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      selectedReplacements: { paneer: "tofu" },
      now: NOW,
    });
    expect(readiness.readyForCooking).toBe(false);
    expect(readiness.replacedCount).toBe(0);
  });
});
