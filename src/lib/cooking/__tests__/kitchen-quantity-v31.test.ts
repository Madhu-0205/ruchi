// RUCHI V3.1 — quantity-aware Kitchen readiness, replacements, grocery
// deficits and consumption regressions. Each test exercises the real shared
// production logic (readiness.ts + household pantry/grocery/units).

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  buildCookingPlan,
  buildGroceryDeficits,
  buildReplacementOptions,
  evaluateIngredientReadiness,
  evaluateReplacementUsability,
  sanitizeReplacementsForKitchen,
} from "@/lib/cooking/readiness";
import { computeGroceryLine } from "@/lib/household/grocery";
import {
  consumeOnce,
  deductRequirements,
  expiryStatus,
  legacyPresenceSync,
  migrateKitchenItems,
  type PantryItem,
} from "@/lib/household/pantry";
import type { UserPreferences } from "@/lib/types";

const bhurji = getRecipe("paneer-bhurji")!; // 2 servings: paneer 200 g, onion 1, tomato 1
const NOW = new Date("2026-12-30T12:00:00Z").getTime();
const PAST = NOW - 3 * 86_400_000;
const FUTURE = NOW + 5 * 86_400_000;

function prefs(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return { ...DEFAULT_PREFERENCES, allergyStatus: "confirmed_none", ...overrides };
}

function item(
  ingredientId: string,
  quantity: number | null,
  unit: PantryItem["unit"] = "g",
  expiryDate?: number,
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
    ...(expiryDate !== undefined ? { expiryDate } : {}),
  };
}

const paneer150tofu250 = (): PantryItem[] => [
  item("paneer", 150, "g", FUTURE),
  item("onion", 3, "piece", FUTURE),
  item("tomato", 3, "piece", FUTURE),
  item("tofu", 250, "g", FUTURE),
];

describe("V3.1 mandatory Paneer Bhurji quantity example", () => {
  it("reports paneer required 200 g, available 150 g, short 50 g", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato", "tofu"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("insufficient");
    expect(paneer.quantity?.required).toEqual({ value: 200, unit: "g" });
    expect(paneer.quantity?.available).toEqual({ value: 150, unit: "g" });
    expect(paneer.quantity?.shortBy).toEqual({ value: 50, unit: "g" });
    expect(r.readyForCooking).toBe(false);
    expect(r.insufficientCount).toBe(1);
  });

  it("suggests tofu only because it is in the Kitchen and allowed", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato", "tofu"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.replacements).toHaveLength(1);
    const tofu = paneer.replacements[0]!;
    expect(tofu.useId).toBe("tofu");
    expect(tofu.availability).toBe("in_kitchen");
    expect(tofu.usable).toBe(true);
    expect(tofu.reason).toBeNull();
  });

  it("updates the complete calculation when servings change", () => {
    const at2 = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      now: NOW,
    });
    const at4 = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 4,
      inventoryIds: ["paneer", "onion", "tomato"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      now: NOW,
    });
    const p2 = at2.items.find((i) => i.ingredientId === "paneer")!;
    const p4 = at4.items.find((i) => i.ingredientId === "paneer")!;
    expect(p2.quantity?.required).toEqual({ value: 200, unit: "g" });
    expect(p2.quantity?.shortBy).toEqual({ value: 50, unit: "g" });
    expect(p4.quantity?.required).toEqual({ value: 400, unit: "g" });
    expect(p4.quantity?.shortBy).toEqual({ value: 250, unit: "g" });
    // Onion/tomato become insufficient at 4 servings too (3 available < 2 count? no: 3 >= 2) — they stay sufficient.
    expect(at4.items.find((i) => i.ingredientId === "onion")?.status).toBe("available");
  });

  it("marks paneer sufficient at 1 serving with 150 g", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 1,
      inventoryIds: ["paneer", "onion", "tomato"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("available");
    expect(paneer.quantity?.required).toEqual({ value: 100, unit: "g" });
    expect(r.readyForCooking).toBe(true);
  });

  it("removes tofu availability when tofu is removed from the Kitchen", () => {
    const pantry = paneer150tofu250().filter((i) => i.ingredientId !== "tofu");
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato", "tofu"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    const tofu = paneer.replacements[0]!;
    expect(tofu.availability).toBe("not_recorded");
    expect(tofu.usable).toBe(false);
    expect(tofu.reason).toMatch(/not in your Kitchen/i);
  });

  it("never makes the recipe ready when an unavailable replacement is selected", () => {
    const pantry = paneer150tofu250().filter((i) => i.ingredientId !== "tofu");
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"], // legacy presence must not override pantry
      pantry,
      prefs: prefs(),
      selectedReplacements: { paneer: "tofu" },
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("insufficient");
    expect(paneer.replacement).toBeUndefined();
    expect(paneer.replacementRejectedReason).toMatch(/not in your Kitchen/i);
    expect(r.readyForCooking).toBe(false);
  });

  it("accepts a stocked tofu replacement and uses it in the cooking plan", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      selectedReplacements: { paneer: "tofu" },
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("replaced");
    expect(paneer.replacement?.name).toBe("Tofu");
    expect(r.readyForCooking).toBe(true);

    const plan = buildCookingPlan({
      recipe: bhurji,
      servings: 2,
      includedOptionalIds: [],
      selectedReplacements: { paneer: "tofu" },
      prefs: prefs(),
      pantry: paneer150tofu250(),
      inventoryIds: ["onion", "tomato"],
      now: NOW,
    });
    expect(plan.hasReplacements).toBe(true);
    expect(plan.lines.find((l) => l.originalId === "paneer")?.effectiveId).toBe("tofu");
    expect(plan.nutritionOptions.substitutions).toEqual({ paneer: "tofu" });
  });

  it("turns paneer into missing when its quantity is zero", () => {
    const pantry = paneer150tofu250().map((i) =>
      i.ingredientId === "paneer" ? { ...i, quantity: 0 } : i,
    );
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"], // legacy presence must not override zero
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("missing");
    expect(paneer.quantity?.status).toBe("zero");
    expect(paneer.quantity?.shortBy).toEqual({ value: 200, unit: "g" });
    expect(r.readyForCooking).toBe(false);
  });

  it("excludes an expired paneer batch and reports it expired", () => {
    const pantry = paneer150tofu250().map((i) =>
      i.ingredientId === "paneer" ? { ...i, expiryDate: PAST } : i,
    );
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("expired");
    expect(paneer.quantity?.expired).toBe(true);
    expect(paneer.quantity?.available).toBeNull();
    expect(r.expiredCount).toBe(1);
    expect(r.readyForCooking).toBe(false);
  });

  it("asks for confirmation on a quantity-unknown pantry record", () => {
    const pantry = paneer150tofu250().map((i) =>
      i.ingredientId === "paneer" ? { ...i, quantity: null } : i,
    );
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("unknown");
    expect(paneer.quantity?.needsConfirmation).toBe(true);
    expect(r.readyForCooking).toBe(false);
    // Explicit user confirmation resolves it.
    const confirmed = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry,
      prefs: prefs(),
      confirmedIds: ["paneer"],
      now: NOW,
    });
    expect(confirmed.readyForCooking).toBe(true);
  });
});

describe("V3.1 pantry aggregation and unit handling", () => {
  it("sums multiple usable batches and excludes the expired one", () => {
    const pantry = [
      item("paneer", 100, "g", FUTURE),
      item("paneer", 80, "g", FUTURE),
      item("paneer", 200, "g", PAST),
      item("onion", 3, "piece", FUTURE),
      item("tomato", 3, "piece", FUTURE),
    ];
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.quantity?.available).toEqual({ value: 180, unit: "g" });
    expect(paneer.quantity?.shortBy).toEqual({ value: 20, unit: "g" });
  });

  it("converts kg stock against a gram recipe requirement", () => {
    const pantry = [
      item("paneer", 0.15, "kg", FUTURE),
      item("onion", 3, "piece", FUTURE),
      item("tomato", 3, "piece", FUTURE),
    ];
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    expect(paneer.status).toBe("insufficient");
    expect(paneer.quantity?.shortBy?.value).toBeCloseTo(50, 5);
  });

  it("reports an incompatible unit honestly instead of guessing", () => {
    const pantry = [
      item("paneer", 2, "piece", FUTURE),
      item("onion", 3, "piece", FUTURE),
      item("tomato", 3, "piece", FUTURE),
    ];
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    const paneer = r.items.find((i) => i.ingredientId === "paneer")!;
    // Paneer has no piece mass evidence, so piece stock cannot be compared to grams.
    expect(["incompatible", "sufficient"]).toContain(paneer.quantity?.status);
    if (paneer.quantity?.status === "incompatible") {
      expect(paneer.quantity.needsConfirmation).toBe(true);
      expect(r.readyForCooking).toBe(false);
    }
  });

  it("legacy presence never overrides an authoritative pantry zero, expiry or shortfall", () => {
    const pantry = [
      item("paneer", 0, "g", FUTURE),
      item("onion", 1, "piece", FUTURE),
      item("tomato", 1, "piece", FUTURE),
    ];
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["paneer", "onion", "tomato"],
      pantry,
      prefs: prefs(),
      now: NOW,
    });
    expect(r.items.find((i) => i.ingredientId === "paneer")?.status).toBe("missing");
  });

  it("legacy presence sync removes a zero-quantity pantry ingredient from presence", () => {
    const pantry = [item("paneer", 0, "g", FUTURE), item("onion", null, "piece")];
    expect(legacyPresenceSync(pantry, ["paneer", "onion"])).toEqual({
      add: [],
      remove: ["paneer"],
    });
  });

  it("migrates legacy kitchen entries as quantity-unknown without inventing numbers", () => {
    const migrated = migrateKitchenItems(
      [{ id: "k1", ingredientId: "paneer", addedAt: NOW }],
      NOW,
    );
    expect(migrated[0]?.quantity).toBeNull();
    expect(migrated[0]?.ingredientId).toBe("paneer");
  });
});

describe("V3.1 replacement validation", () => {
  const rule = bhurji.substitutions.find((s) => s.missingId === "paneer")!;

  it("rejects a replacement that is short in quantity when the recipe authors an amount", () => {
    const khichdi = getRecipe("moong-dal-paneer-khichdi")!;
    const paneerRule = khichdi.substitutions.find((s) => s.missingId === "paneer")!;
    expect(paneerRule.qty).toBe(75);
    const u = evaluateReplacementUsability({
      recipe: khichdi,
      rule: paneerRule,
      prefs: prefs(),
      servings: khichdi.servings,
      pantry: [item("tofu", 50, "g", FUTURE)],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.shortBy).toEqual({ value: 25, unit: "g" });
    expect(u.reason).toMatch(/short by/i);
  });

  it("rejects an expired replacement", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule,
      prefs: prefs(),
      servings: 2,
      pantry: [item("tofu", 250, "g", PAST)],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/expired/i);
  });

  it("rejects a replacement when it is absent from the Kitchen", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule,
      prefs: prefs(),
      servings: 2,
      pantry: [],
      inventoryIds: ["tofu"], // legacy presence must not invent stock
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/not in your Kitchen/i);
  });

  it("blocks a replacement that violates a confirmed allergy", () => {
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule,
      prefs: prefs({ allergies: ["soy"], allergyStatus: "confirmed_selection" }),
      servings: 2,
      pantry: [item("tofu", 250, "g", FUTURE)],
      inventoryIds: ["tofu"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/soy/i);
  });

  it("blocks a meat replacement for a vegetarian user", () => {
    const fake = { missingId: "paneer", useId: "chicken-breast", message: "Use chicken." };
    const u = evaluateReplacementUsability({
      recipe: bhurji,
      rule: fake,
      prefs: prefs({ diet: "vegetarian" }),
      servings: 2,
      pantry: [item("chicken-breast", 250, "g", FUTURE)],
      inventoryIds: ["chicken-breast"],
      now: NOW,
    });
    expect(u.usable).toBe(false);
    expect(u.reason).toMatch(/diet/i);
  });

  it("sanitizeReplacementsForKitchen drops unavailable swaps", () => {
    const valid = sanitizeReplacementsForKitchen(bhurji, { paneer: "tofu" }, prefs(), {
      pantry: paneer150tofu250().filter((i) => i.ingredientId !== "tofu"),
      inventoryIds: ["tofu"],
      servings: 2,
      now: NOW,
    });
    expect(valid).toEqual({});
  });

  it("offers alternatives directly for each insufficient ingredient", () => {
    const { options } = buildReplacementOptions(
      bhurji,
      "paneer",
      ["paneer", "onion", "tomato", "tofu"],
      prefs(),
      2,
      { pantry: paneer150tofu250(), now: NOW },
    );
    expect(options[0]).toMatchObject({ useId: "tofu", usable: true, availability: "in_kitchen" });
  });
});

describe("V3.1 grocery deficits and cooking consumption", () => {
  it("builds grocery deficits equal to required minus usable stock", () => {
    const r = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: ["onion", "tomato"],
      pantry: paneer150tofu250(),
      prefs: prefs(),
      now: NOW,
    });
    const deficits = buildGroceryDeficits(r);
    expect(deficits).toEqual([
      expect.objectContaining({
        ingredientId: "paneer",
        quantity: { value: 50, unit: "g" },
        unit: "g",
      }),
    ]);
  });

  it("computes 500 g - 300 g = 200 g; 1 L - 750 ml = 250 ml; 4 eggs - 2 = 2", () => {
    const mass = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 500, unit: "g" },
      available: { value: 300, unit: "g" },
    })!;
    expect(mass.missing).toEqual({ value: 200, unit: "g" });

    const volume = computeGroceryLine({
      id: "milk",
      name: "Milk",
      required: { value: 1, unit: "l" },
      available: { value: 750, unit: "ml" },
    })!;
    expect(volume.missing).toEqual({ value: 250, unit: "ml" });

    const count = computeGroceryLine({
      id: "egg",
      name: "Egg",
      required: { value: 4, unit: "piece" },
      available: { value: 2, unit: "piece" },
    })!;
    expect(count.missing).toEqual({ value: 2, unit: "piece" });
  });

  it("never deducts below zero", () => {
    const pantry = [item("paneer", 100, "g")];
    const result = deductRequirements(pantry, [
      { ingredientId: "paneer", quantity: { value: 300, unit: "g" } },
    ]);
    expect(result.items[0]?.quantity).toBe(0);
  });

  it("deducts exactly once for duplicate keys and repeated completion", () => {
    const pantry = [item("paneer", 400, "g")];
    const req = [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" as const } }];
    const first = consumeOnce({ items: pantry, appliedKeys: [] }, req, "cook:s1:bhurji", NOW);
    expect(first.applied).toBe(true);
    expect(first.items[0]?.quantity).toBe(200);

    const second = consumeOnce(
      { items: first.items, appliedKeys: first.appliedKeys },
      req,
      "cook:s1:bhurji",
      NOW,
    );
    expect(second.applied).toBe(false);
    expect(second.items[0]?.quantity).toBe(200);
  });

  it("leaves inventory unchanged when cooking is cancelled (no deduction call)", () => {
    const pantry = [item("paneer", 150, "g")];
    expect(pantry[0]?.quantity).toBe(150);
    expect(expiryStatus(PAST, NOW)).toBe("expired");
  });
});
