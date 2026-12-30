// RUCHI V3.1 — grocery calculation behaviour (15+ separate cases).

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  aggregateMealRequirements,
  computeGroceryLine,
  conversionsFor,
  groceryUnitFor,
  optimisePacks,
  recipeRequirement,
  totalsFor,
} from "@/lib/household/grocery";
import { buildGroceryDeficits, evaluateIngredientReadiness } from "@/lib/cooking/readiness";
import type { PantryItem } from "@/lib/household/pantry";
import type { UserPreferences } from "@/lib/types";

const bhurji = getRecipe("paneer-bhurji")!;
const dalRice = getRecipe("dal-rice")!;
const NOW = new Date("2026-12-30T12:00:00Z").getTime();
const FUTURE = NOW + 5 * 86_400_000;

function prefs(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return { ...DEFAULT_PREFERENCES, allergyStatus: "confirmed_none", ...overrides };
}

function item(ingredientId: string, quantity: number, unit: PantryItem["unit"]): PantryItem {
  return {
    id: `pantry-${ingredientId}`,
    ingredientId,
    name: ingredientId,
    quantity,
    unit,
    category: "packaged",
    storage: "pantry",
    updatedAt: NOW,
    expiryDate: FUTURE,
  };
}

describe("V3.1 grocery lines", () => {
  it("marks a line covered when stock meets the requirement", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 200, unit: "g" },
      available: { value: 250, unit: "g" },
    })!;
    expect(line.status).toBe("covered");
    expect(line.missing).toEqual({ value: 0, unit: "g" });
  });

  it("calculates a mass shortfall of 200 g", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 500, unit: "g" },
      available: { value: 300, unit: "g" },
    })!;
    expect(line.status).toBe("buy");
    expect(line.missing).toEqual({ value: 200, unit: "g" });
  });

  it("calculates a volume shortfall across litres and millilitres", () => {
    const line = computeGroceryLine({
      id: "milk",
      name: "Milk",
      required: { value: 1, unit: "l" },
      available: { value: 750, unit: "ml" },
    })!;
    expect(line.missing).toEqual({ value: 250, unit: "ml" });
  });

  it("calculates a count shortfall in pieces", () => {
    const line = computeGroceryLine({
      id: "egg",
      name: "Egg",
      required: { value: 4, unit: "piece" },
      available: { value: 2, unit: "piece" },
    })!;
    expect(line.missing).toEqual({ value: 2, unit: "piece" });
  });

  it("flags an untracked ingredient as unknown stock instead of silently covered", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 200, unit: "g" },
    })!;
    expect(line.status).toBe("unknown-stock");
    expect(line.stockUnknown).toBe(true);
    expect(line.missing).toEqual({ value: 200, unit: "g" });
    expect(line.note).toMatch(/Stock quantity not recorded/i);
  });

  it("flags a null quantity as unknown stock too", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 200, unit: "g" },
      available: null,
    })!;
    expect(line.status).toBe("unknown-stock");
    expect(line.stockUnknown).toBe(true);
  });

  it("adds reserve stock to the required amount", () => {
    const line = computeGroceryLine({
      id: "rice",
      name: "Rice",
      required: { value: 200, unit: "g" },
      available: { value: 150, unit: "g" },
      reserve: { value: 100, unit: "g" },
    })!;
    expect(line.reserve).toEqual({ value: 100, unit: "g" });
    expect(line.missing).toEqual({ value: 150, unit: "g" });
  });

  it("prices a missing amount with a compatible unit price", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 500, unit: "g" },
      available: { value: 0, unit: "g" },
      price: { paise: 6000, unit: "kg" },
    })!;
    expect(line.purchasePaise).toBe(3000);
    expect(line.missing).toEqual({ value: 500, unit: "g" });
  });

  it("leaves a line unpriced when the unit price cannot be converted safely", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 200, unit: "g" },
      available: { value: 0, unit: "g" },
      price: { paise: 5000, unit: "piece" },
    })!;
    expect(line.purchasePaise).toBeNull();
    expect(line.note).toMatch(/No price recorded/i);
  });

  it("uses a pack to cover the missing amount and reports closing stock", () => {
    const line = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 200, unit: "g" },
      available: { value: 0, unit: "g" },
      pack: { id: "p200", size: { value: 500, unit: "g" }, pricePaise: 5000 },
    })!;
    expect(line.purchase).toEqual({ value: 500, unit: "g" });
    expect(line.purchasePaise).toBe(5000);
    expect(line.closingStock).toEqual({ value: 300, unit: "g" });
    expect(line.packs).toHaveLength(1);
  });

  it("returns no line for an invalid required quantity", () => {
    expect(
      computeGroceryLine({
        id: "paneer",
        name: "Paneer",
        required: { value: Number.NaN, unit: "g" },
      }),
    ).toBeNull();
  });
});

describe("V3.1 grocery packs and totals", () => {
  it("chooses the cheapest pack combination (1 kg + 500 g beats 2 kg)", () => {
    const result = optimisePacks({ value: 1.5, unit: "kg" }, [
      { id: "1kg", size: { value: 1, unit: "kg" }, pricePaise: 10000 },
      { id: "500g", size: { value: 500, unit: "g" }, pricePaise: 6000 },
    ])!;
    expect(result.totalPaise).toBe(16000);
    expect(result.choice.map((c) => `${c.packId}x${c.count}`).sort()).toEqual(["1kgx1", "500gx1"]);
  });

  it("returns null when no pack matches the required dimension", () => {
    expect(
      optimisePacks({ value: 1, unit: "l" }, [
        { id: "g500", size: { value: 500, unit: "g" }, pricePaise: 1000 },
      ]),
    ).toBeNull();
  });

  it("returns null when there is no positive required amount", () => {
    expect(
      optimisePacks({ value: 0, unit: "g" }, [
        { id: "g500", size: { value: 500, unit: "g" }, pricePaise: 1000 },
      ]),
    ).toBeNull();
  });

  it("sums priced lines and counts statuses", () => {
    const buyPriced = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 500, unit: "g" },
      available: { value: 0, unit: "g" },
      price: { paise: 6000, unit: "kg" },
    })!;
    const covered = computeGroceryLine({
      id: "rice",
      name: "Rice",
      required: { value: 100, unit: "g" },
      available: { value: 200, unit: "g" },
    })!;
    const unknown = computeGroceryLine({
      id: "dal",
      name: "Dal",
      required: { value: 100, unit: "g" },
    })!;
    const totals = totalsFor([buyPriced, covered, unknown]);
    // The unknown line has missing > 0 and no price, so the total is unknown.
    expect(totals.totalPaise).toBeNull();
    expect(totals.pricedSubtotalPaise).toBe(3000);
    expect(totals.unpricedCount).toBe(1);
    expect(totals.buyCount).toBe(1);
    expect(totals.coveredCount).toBe(1);
    expect(totals.unknownStockCount).toBe(1);
  });

  it("returns an exact total when every needed line is priced", () => {
    const priced = computeGroceryLine({
      id: "paneer",
      name: "Paneer",
      required: { value: 500, unit: "g" },
      available: { value: 0, unit: "g" },
      price: { paise: 6000, unit: "kg" },
    })!;
    const totals = totalsFor([priced]);
    expect(totals.totalPaise).toBe(3000);
    expect(totals.unpricedCount).toBe(0);
  });
});

describe("V3.1 recipe requirements and deficits", () => {
  it("scales recipe requirements for servings and batches", () => {
    const req = recipeRequirement(bhurji, 4, 2);
    const paneer = req.find((r) => r.ingredientId === "paneer")!;
    expect(paneer.quantity).toEqual({ value: 800, unit: "g" });
  });

  it("skips optional and assumed-pantry ingredients in grocery requirements", () => {
    const req = recipeRequirement(dalRice, 2, 1);
    expect(req.some((r) => r.ingredientId === "salt")).toBe(false);
    expect(req.some((r) => r.ingredientId === "ghee")).toBe(true);
  });

  it("merges the same ingredient across planned meals", () => {
    const merged = aggregateMealRequirements(
      [
        { recipeId: "paneer-bhurji", servings: 2 },
        { recipeId: "paneer-bhurji", servings: 2 },
      ],
      (id) => getRecipe(id),
    );
    const paneer = merged.find((m) => m.ingredientId === "paneer")!;
    expect(paneer.quantity).toEqual({ value: 400, unit: "g" });
    expect(paneer.sourceUnits).toEqual(["g"]);
  });

  it("skips unknown recipe ids in a plan", () => {
    const merged = aggregateMealRequirements(
      [{ recipeId: "not-a-recipe", servings: 2 }],
      (id) => getRecipe(id),
    );
    expect(merged).toEqual([]);
  });

  it("builds grocery deficits equal to the measured shortfall only", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("paneer", 150, "g"), item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      now: NOW,
    });
    const deficits = buildGroceryDeficits(readiness);
    expect(deficits).toEqual([
      expect.objectContaining({
        ingredientId: "paneer",
        quantity: { value: 50, unit: "g" },
      }),
    ]);
  });

  it("builds a full grocery deficit for an untracked required ingredient", () => {
    const readiness = evaluateIngredientReadiness({
      recipe: bhurji,
      servings: 2,
      inventoryIds: [],
      pantry: [item("onion", 2, "piece"), item("tomato", 2, "piece")],
      prefs: prefs(),
      now: NOW,
    });
    const deficits = buildGroceryDeficits(readiness);
    expect(deficits.find((d) => d.ingredientId === "paneer")?.quantity).toEqual({
      value: 200,
      unit: "g",
    });
  });

  it("maps every recipe unit to a grocery unit", () => {
    expect(groceryUnitFor("count")).toBe("piece");
    expect(groceryUnitFor("clove")).toBe("piece");
    expect(groceryUnitFor("g")).toBe("g");
    expect(groceryUnitFor("ml")).toBe("ml");
    expect(groceryUnitFor("tbsp")).toBe("tbsp");
    expect(groceryUnitFor("tsp")).toBe("tsp");
    expect(groceryUnitFor("cup")).toBe("cup");
    expect(groceryUnitFor("packet")).toBe("packet");
  });

  it("returns no conversion evidence for an unknown ingredient", () => {
    expect(conversionsFor("not-an-ingredient")).toEqual({});
  });
});
