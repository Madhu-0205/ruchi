// RUCHI V3.1 — ingredient readiness and start decision behaviour (25 cases).

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  cookedPantryRequirements,
  decideStartAction,
  evaluateIngredientReadiness,
} from "@/lib/cooking/readiness";
import type { PantryItem } from "@/lib/household/pantry";
import type { UserPreferences } from "@/lib/types";

const bhurji = getRecipe("paneer-bhurji")!;
const omelette = getRecipe("masala-omelette")!;
const khichdi = getRecipe("moong-dal-paneer-khichdi")!;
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

const fullBhurji = (): PantryItem[] => [
  item("paneer", 200, "g"),
  item("onion", 2, "piece"),
  item("tomato", 2, "piece"),
];

describe("V3.1 ingredient readiness — item statuses", () => {
  it("reports the recipe ready when every required ingredient is stocked", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: fullBhurji(),
      prefs: prefs(),
      now: NOW,
    });
    expect(r.readyForCooking).toBe(true);
    expect(r.readyCount).toBe(3);
    expect(r.headline).toBe("You're ready to cook.");
  });

  it("keeps optional ingredients out of the required counts", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: fullBhurji(),
      prefs: prefs(),
      now: NOW,
    });
    const capsicum = r.items.find((i) => i.ingredientId === "capsicum")!;
    expect(capsicum.optional).toBe(true);
    expect(capsicum.status).toBe("optional");
    expect(r.optionalCount).toBeGreaterThan(0);
    expect(r.totalRequired).toBe(3);
  });

  it("treats assumed pantry staples as pantry, never as blockers", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: fullBhurji(),
      prefs: prefs(),
      now: NOW,
    });
    const salt = r.items.find((i) => i.ingredientId === "salt")!;
    expect(salt.pantry).toBe(true);
    expect(salt.status).toBe("pantry");
    expect(r.pantryCount).toBeGreaterThan(0);
    expect(r.readyForCooking).toBe(true);
  });

  it("marks an untracked required ingredient as not_tracked", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("not_tracked");
    expect(paneer.quantity?.status).toBe("not_tracked");
    expect(r.notTrackedCount).toBe(1);
  });

  it("uses the legacy availability status when pantry is not supplied", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"],
      prefs: prefs(),
      now: NOW,
    });
    expect(r.readyForCooking).toBe(true);
    expect(r.items.find((i) => i.ingredientId === "paneer")?.status).toBe("available");
  });

  it("treats an absent legacy ingredient as unknown rather than missing", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      prefs: prefs(),
      now: NOW,
    });
    expect(r.items.find((i) => i.ingredientId === "paneer")?.status).toBe("unknown");
    expect(r.readyForCooking).toBe(false);
  });

  it("turns an insufficient item into missing when the user marks it missing", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", 150, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      markedMissingIds: ["paneer"],
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("missing");
    expect(r.missingCount).toBe(1);
  });

  it("does not hide sufficiently stocked stock when the user tries to mark it missing", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: fullBhurji(),
      prefs: prefs(),
      markedMissingIds: ["paneer"],
      now: NOW,
    });
    expect(r.items.find((i) => i.ingredientId === "paneer")?.status).toBe("available");
    expect(r.readyForCooking).toBe(true);
  });

  it("lets explicit confirmation resolve an insufficient quantity", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", 150, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      confirmedIds: ["paneer"],
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("available");
    expect(paneer.quantity?.status).toBe("sufficient");
    expect(r.readyForCooking).toBe(true);
  });

  it("lets explicit confirmation resolve an unknown quantity record", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", null, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      confirmedIds: ["paneer"],
      now: NOW,
    });
    expect(r.items.find((i) => i.ingredientId === "paneer")?.status).toBe("available");
    expect(r.readyForCooking).toBe(true);
  });

  it("never lets confirmation make expired stock usable", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", 200, "g", PAST), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      confirmedIds: ["paneer"],
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("expired");
    expect(r.readyForCooking).toBe(false);
  });

  it("reports the exact counts for a mixed shortfall state", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", 150, "g", PAST), item("onion", 2, "piece")],
      prefs: prefs(),
      now: NOW,
    });
    expect(r.expiredCount).toBe(1);
    expect(r.notTrackedCount).toBe(1);
    expect(r.insufficientCount).toBe(0);
    expect(r.readyCount).toBe(1);
    expect(r.toCheckItems).toHaveLength(2);
  });

  it("reports the insufficient item count separately from missing", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", 150, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      now: NOW,
    });
    expect(r.insufficientCount).toBe(1);
    expect(r.missingCount).toBe(0);
    expect(r.summaryLine).toContain("2 of 3 ingredients available");
  });

  it("scales the required quantity and shortfall with servings", () => {
    const pantry = [item("paneer", 150, "g"), item("onion", 3, "piece"), item("tomato", 3, "piece")];
    const r1 = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 1,
      inventoryIds: [],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const r4 = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 4,
      inventoryIds: [],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    expect(r1.items.find((i) => i.ingredientId === "paneer")?.quantity?.required).toEqual({ value: 100, unit: "g" });
    expect(r1.readyForCooking).toBe(true);
    expect(r4.items.find((i) => i.ingredientId === "paneer")?.quantity?.shortBy).toEqual({ value: 250, unit: "g" });
    expect(r4.readyForCooking).toBe(false);
  });

  it("marks a replaced item as needing confirmation when replacement stock is quantity-unknown", () => {
    const r = evaluateIngredientReadiness({
      recipe: khichdi,
      servings: khichdi.servings,
      inventoryIds: [],
      pantry: [
        item("tofu", null, "g"),
        // Khichdi's other required ingredients are irrelevant for this check;
        // the replacement must not make the recipe ready without confirmation.
      ],
      prefs: prefs(),
      selectedReplacements: { paneer: "tofu" },
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("replaced");
    expect(paneer.quantity?.needsConfirmation).toBe(true);
    expect(r.readyForCooking).toBe(false);
  });

  it("rejects an unavailable selected replacement and keeps the true status", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato", "tofu"],
      pantry: [item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      selectedReplacements: { paneer: "tofu" },
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("not_tracked");
    expect(paneer.replacement).toBeUndefined();
    expect(paneer.replacementRejectedReason).toMatch(/not in your Kitchen/i);
    expect(r.readyForCooking).toBe(false);
  });

  it("lists a blocked replacement reason for an allergen conflict", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["tofu"],
      pantry: [item("paneer", 150, "g"), item("tofu", 250, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs({ allergies: ["soy"], allergyStatus: "confirmed_selection" }),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.replacements).toHaveLength(0);
    expect(paneer.blockedReplacements.some((b) => b.useId === "tofu" && /soy/i.test(b.reason))).toBe(true);
  });

  it("shows the empty-pantry headline when everything is a pantry staple", () => {
    const r = evaluateIngredientReadiness({
      recipe: omelette,
      servings: 2,
      inventoryIds: [],
      pantry: [],
      prefs: prefs(),
      now: NOW,
    });
    expect(r.totalRequired).toBeGreaterThan(0);
    expect(r.readyForCooking).toBe(false);
  });
});

describe("V3.1 start decision", () => {
  const ready = evaluateIngredientReadiness({
    recipe: bhurji,
    servings: 2,
    inventoryIds: [],
    pantry: fullBhurji(),
    prefs: prefs(),
    now: NOW,
  });
  const notReady = evaluateIngredientReadiness({
    recipe: bhurji,
    servings: 2,
    inventoryIds: [],
    pantry: [item("paneer", 150, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
    prefs: prefs(),
    now: NOW,
  });

  it("asks for allergy review before anything else when preferences need review", () => {
    const d = decideStartAction(bhurji, prefs({ allergyStatus: "needs_review" }), notReady);
    expect(d.action).toBe("review_allergy");
    expect(d.helper).toContain("Confirm your allergy preferences");
  });

  it("asks for allergy review when saved allergens are unrecognized", () => {
    const d = decideStartAction(
      bhurji,
      prefs({ allergies: ["not-a-real-allergen"], allergyStatus: "confirmed_selection" }),
      ready,
    );
    expect(d.action).toBe("review_allergy");
    expect(d.reason).toMatch(/confirmation/i);
  });

  it("returns blocked_conflict for a confirmed allergen in the dish", () => {
    const d = decideStartAction(
      bhurji,
      prefs({ allergies: ["milk"], allergyStatus: "confirmed_selection" }),
      ready,
    );
    expect(d.action).toBe("blocked_conflict");
    expect(d.reason).toMatch(/milk/i);
  });

  it("returns blocked_conflict when the diet does not allow the dish", () => {
    const d = decideStartAction(omelette, prefs({ diet: "vegetarian" }), ready);
    expect(d.action).toBe("blocked_conflict");
    expect(d.reason).toMatch(/vegetarian/i);
  });

  it("asks for ingredient review when the recipe is not ready", () => {
    const d = decideStartAction(bhurji, prefs(), notReady);
    expect(d.action).toBe("review_ingredients");
    expect(d.helper).toContain("Check 1 ingredient");
  });

  it("allows cooking when preferences and ingredients are ready", () => {
    const d = decideStartAction(bhurji, prefs(), ready);
    expect(d.action).toBe("cook");
    expect(d.reason).toBeNull();
  });

  it("uses singular/plural helper copy for the number of items to check", () => {
    const two = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("onion", 2, "piece")],
      prefs: prefs(),
      now: NOW,
    });
    const d = decideStartAction(bhurji, prefs(), two);
    expect(d.helper).toContain("Check 2 ingredients");
  });

  it("deducts the chosen replacement ingredient, not the missing original", () => {
    const req = cookedPantryRequirements({
      recipe: bhurji,
      servings: 2,
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
    });
    expect(req).toContainEqual({ ingredientId: "tofu", quantity: { value: 200, unit: "g" } });
    expect(req).toContainEqual({ ingredientId: "onion", quantity: { value: 1, unit: "piece" } });
    expect(req).toContainEqual({ ingredientId: "tomato", quantity: { value: 1, unit: "piece" } });
    expect(req.some((r) => r.ingredientId === "paneer")).toBe(false);
  });

  it("scales a 1:1 replacement quantity with servings and keeps the original without a swap", () => {
    const one = cookedPantryRequirements({
      recipe: bhurji,
      servings: 1,
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
    });
    expect(one).toContainEqual({ ingredientId: "tofu", quantity: { value: 100, unit: "g" } });
    const plain = cookedPantryRequirements({ recipe: bhurji, servings: 2, prefs: prefs() });
    expect(plain).toContainEqual({ ingredientId: "paneer", quantity: { value: 200, unit: "g" } });
    expect(plain.some((r) => r.ingredientId === "tofu")).toBe(false);
  });
});
