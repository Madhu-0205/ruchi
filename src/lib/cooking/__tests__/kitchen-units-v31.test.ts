// RUCHI V3.1 — Kitchen quantity and unit behaviour (30 separate cases).
// Each case exercises the real household units + readiness comparison logic.

import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import {
  addQuantities,
  displayUnit,
  fromBase,
  presentBase,
  roundQty,
  subtractQuantities,
  toBase,
  type Quantity,
} from "@/lib/household/units";
import {
  aggregateUsablePantry,
  compareRequiredToPantry,
  requiredQuantity,
} from "@/lib/cooking/readiness";
import type { PantryItem } from "@/lib/household/pantry";

const NOW = new Date("2026-12-30T12:00:00Z").getTime();
const FUTURE = NOW + 5 * 86_400_000;
const PAST = NOW - 86_400_000;

function item(
  ingredientId: string,
  quantity: number | null,
  unit: PantryItem["unit"],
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

describe("V3.1 kitchen units — base conversion", () => {
  it("converts grams to mass base unchanged", () => {
    expect(toBase({ value: 250, unit: "g" })).toEqual({ dimension: "mass", amount: 250 });
  });

  it("converts kilograms to grams base", () => {
    expect(toBase({ value: 1.5, unit: "kg" })).toEqual({ dimension: "mass", amount: 1500 });
  });

  it("converts litres to millilitres base", () => {
    expect(toBase({ value: 0.75, unit: "l" })).toEqual({ dimension: "volume", amount: 750 });
  });

  it("converts cups to millilitres with the 240 ml definition", () => {
    expect(toBase({ value: 2, unit: "cup" })).toEqual({ dimension: "volume", amount: 480 });
  });

  it("converts tablespoons and teaspoons to millilitres", () => {
    expect(toBase({ value: 2, unit: "tbsp" })).toEqual({ dimension: "volume", amount: 30 });
    expect(toBase({ value: 3, unit: "tsp" })).toEqual({ dimension: "volume", amount: 15 });
  });

  it("converts dozens to pieces", () => {
    expect(toBase({ value: 2, unit: "dozen" })).toEqual({ dimension: "count", amount: 24 });
  });

  it("rejects non-finite quantities instead of inventing a base amount", () => {
    expect(toBase({ value: Number.NaN, unit: "g" })).toBeNull();
    expect(toBase({ value: Number.POSITIVE_INFINITY, unit: "kg" })).toBeNull();
  });

  it("converts a same-dimension base back to kilograms", () => {
    expect(fromBase({ dimension: "mass", amount: 1500 }, "kg")).toBeCloseTo(1.5, 5);
  });

  it("converts volume to mass only when density evidence exists", () => {
    expect(fromBase({ dimension: "volume", amount: 240 }, "g", { gramsPerMl: 1 })).toBeCloseTo(240, 5);
    expect(fromBase({ dimension: "volume", amount: 240 }, "g")).toBeNull();
  });

  it("converts count and mass only when piece mass evidence exists", () => {
    expect(fromBase({ dimension: "mass", amount: 100 }, "piece", { gramsPerPiece: 50 })).toBeCloseTo(2, 5);
    expect(fromBase({ dimension: "count", amount: 2 }, "g", { gramsPerPiece: 50 })).toBeCloseTo(100, 5);
    expect(fromBase({ dimension: "mass", amount: 100 }, "piece")).toBeNull();
  });

  it("converts packet mass only when packet evidence exists", () => {
    expect(fromBase({ dimension: "mass", amount: 1000 }, "packet", { gramsPerPacket: 500 })).toBeCloseTo(2, 5);
    expect(fromBase({ dimension: "packet", amount: 2 }, "g", { gramsPerPacket: 500 })).toBeCloseTo(1000, 5);
    expect(fromBase({ dimension: "mass", amount: 1000 }, "packet")).toBeNull();
  });

  it("rejects invalid density evidence instead of dividing by zero", () => {
    expect(fromBase({ dimension: "volume", amount: 100 }, "g", { gramsPerMl: 0 })).toBeNull();
    expect(fromBase({ dimension: "volume", amount: 100 }, "g", { gramsPerMl: -1 })).toBeNull();
  });

  it("chooses readable base display units", () => {
    expect(displayUnit({ dimension: "mass", amount: 2500 })).toBe("kg");
    expect(displayUnit({ dimension: "mass", amount: 700 })).toBe("g");
    expect(displayUnit({ dimension: "volume", amount: 1000 })).toBe("l");
    expect(displayUnit({ dimension: "volume", amount: 900 })).toBe("ml");
    expect(displayUnit({ dimension: "count", amount: 3 })).toBe("piece");
    expect(displayUnit({ dimension: "packet", amount: 2 })).toBe("packet");
  });

  it("presents base amounts in readable quantities", () => {
    expect(presentBase({ dimension: "mass", amount: 2500 })).toEqual({ value: 2.5, unit: "kg" });
    expect(presentBase({ dimension: "volume", amount: 750 })).toEqual({ value: 750, unit: "ml" });
    expect(presentBase({ dimension: "count", amount: 3 })).toEqual({ value: 3, unit: "piece" });
  });
});

describe("V3.1 kitchen units — add and subtract", () => {
  it("adds same-dimension quantities", () => {
    expect(addQuantities({ value: 200, unit: "g" }, { value: 150, unit: "g" })).toEqual({
      value: 350,
      unit: "g",
    });
  });

  it("adds mixed compatible units through the base dimension", () => {
    expect(addQuantities({ value: 200, unit: "g" }, { value: 0.5, unit: "kg" })).toEqual({
      value: 700,
      unit: "g",
    });
  });

  it("adds mass and volume only through valid density evidence", () => {
    expect(
      addQuantities({ value: 240, unit: "g" }, { value: 240, unit: "ml" }, { gramsPerMl: 1 }),
    ).toEqual({ value: 480, unit: "g" });
    expect(addQuantities({ value: 240, unit: "g" }, { value: 240, unit: "ml" })).toBeNull();
  });

  it("returns null when adding incompatible dimensions", () => {
    expect(addQuantities({ value: 100, unit: "g" }, { value: 2, unit: "piece" })).toBeNull();
    expect(addQuantities({ value: 1, unit: "packet" }, { value: 2, unit: "piece" })).toBeNull();
  });

  it("subtracts same-dimension quantities and clamps at zero", () => {
    expect(subtractQuantities({ value: 500, unit: "g" }, { value: 300, unit: "g" })).toEqual({
      value: 200,
      unit: "g",
    });
    expect(subtractQuantities({ value: 100, unit: "g" }, { value: 300, unit: "g" })).toEqual({
      value: 0,
      unit: "g",
    });
  });

  it("subtracts mixed compatible units through base conversion", () => {
    expect(subtractQuantities({ value: 1, unit: "kg" }, { value: 250, unit: "g" })).toEqual({
      value: 0.75,
      unit: "kg",
    });
    expect(subtractQuantities({ value: 1, unit: "l" }, { value: 250, unit: "ml" })).toEqual({
      value: 0.75,
      unit: "l",
    });
  });

  it("returns null instead of guessing an incompatible subtraction", () => {
    expect(subtractQuantities({ value: 200, unit: "g" }, { value: 1, unit: "piece" })).toBeNull();
    expect(subtractQuantities({ value: 500, unit: "g" }, { value: 1, unit: "l" })).toBeNull();
  });

  it("rounds quantities to three decimals and maps non-finite values to zero", () => {
    expect(roundQty(1.23456)).toBe(1.235);
    expect(roundQty(Number.NaN)).toBe(0);
    expect(roundQty(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("V3.1 kitchen units — pantry comparison", () => {
  const required: Quantity = { value: 200, unit: "g" };

  it("scales a required recipe line by servings", () => {
    const bhurji = getRecipe("paneer-bhurji")!;
    const paneerLine = bhurji.ingredients.find((i) => i.ingredientId === "paneer")!;
    expect(requiredQuantity(paneerLine, 2, bhurji.servings)).toEqual({ value: 200, unit: "g" });
    expect(requiredQuantity(paneerLine, 4, bhurji.servings)).toEqual({ value: 400, unit: "g" });
  });

  it("sums multiple fresh batches of the same ingredient", () => {
    const agg = aggregateUsablePantry(
      [item("paneer", 100, "g", FUTURE), item("paneer", 80, "g", FUTURE)],
      "paneer",
      NOW,
    );
    expect(agg.total).toEqual({ value: 180, unit: "g" });
    expect(agg.expiredCount).toBe(0);
  });

  it("excludes expired batches from the usable total", () => {
    const agg = aggregateUsablePantry(
      [item("paneer", 100, "g", FUTURE), item("paneer", 300, "g", PAST)],
      "paneer",
      NOW,
    );
    expect(agg.total).toEqual({ value: 100, unit: "g" });
    expect(agg.expiredCount).toBe(1);
  });

  it("reports sufficient when stock exactly meets the requirement", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 200, "g", FUTURE)],
      now: NOW,
    });
    expect(q.status).toBe("sufficient");
    expect(q.shortBy).toBeNull();
  });

  it("reports a shortfall when stock is one gram short", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 199, "g", FUTURE)],
      now: NOW,
    });
    expect(q.status).toBe("insufficient");
    expect(q.shortBy).toEqual({ value: 1, unit: "g" });
  });

  it("converts kilogram stock against gram requirements", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 0.15, "kg", FUTURE)],
      now: NOW,
    });
    expect(q.status).toBe("insufficient");
    expect(q.available).toEqual({ value: 0.15, unit: "kg" });
    expect(q.shortBy).toEqual({ value: 50, unit: "g" });
  });

  it("reports zero stock even when another expired batch exists", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 0, "g", FUTURE), item("paneer", 200, "g", PAST)],
      now: NOW,
    });
    expect(q.status).toBe("zero");
    expect(q.available).toEqual({ value: 0, unit: "g" });
    expect(q.shortBy).toEqual(required);
  });

  it("reports expired only when every batch is expired", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 200, "g", PAST)],
      now: NOW,
    });
    expect(q.status).toBe("expired");
    expect(q.expired).toBe(true);
    expect(q.available).toBeNull();
  });

  it("asks for confirmation when usable stock has no recorded quantity", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", null, "g", FUTURE)],
      now: NOW,
    });
    expect(q.status).toBe("unknown");
    expect(q.needsConfirmation).toBe(true);
  });

  it("does not treat an ingredient with no pantry line as tracked", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [],
      now: NOW,
    });
    expect(q.status).toBe("not_tracked");
    expect(q.needsConfirmation).toBe(false);
  });

  it("flags incompatible stock units for confirmation rather than guessing", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 2, "piece", FUTURE)],
      now: NOW,
    });
    expect(q.status).toBe("incompatible");
    expect(q.needsConfirmation).toBe(true);
    expect(q.shortBy).toBeNull();
  });

  it("adds a note when a second batch has an unknown quantity but the known stock is sufficient", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 250, "g", FUTURE), item("paneer", null, "g", FUTURE)],
      now: NOW,
    });
    expect(q.status).toBe("sufficient");
    expect(q.note).toMatch(/no recorded quantity/i);
  });

  it("keeps soon-to-expire stock usable before its expiry date", () => {
    const q = compareRequiredToPantry({
      ingredientId: "paneer",
      required,
      pantry: [item("paneer", 250, "g", NOW + 86_400_000)],
      now: NOW,
    });
    expect(q.status).toBe("sufficient");
    expect(q.expired).toBe(false);
  });
});
