// RUCHI V3.1 — inventory consumption and pantry integrity (15+ separate cases).

import { describe, expect, it } from "vitest";
import {
  addPurchase,
  consumeOnce,
  deductRequirements,
  expiryStatus,
  isLowStock,
  isOutOfStock,
  legacyPresenceSync,
  migrateKitchenItems,
  usableQuantity,
  type PantryItem,
} from "@/lib/household/pantry";

const NOW = new Date("2026-12-30T12:00:00Z").getTime();
const FUTURE = NOW + 5 * 86_400_000;
const PAST = NOW - 86_400_000;

function item(
  ingredientId: string,
  quantity: number | null,
  unit: PantryItem["unit"] = "g",
  extra: Partial<PantryItem> = {},
): PantryItem {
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
    ...extra,
  };
}

describe("V3.1 consumption idempotency", () => {
  it("deducts a requirement on the first completion and records the applied key", () => {
    const result = consumeOnce(
      { items: [item("paneer", 400)], appliedKeys: [] },
      [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" } }],
      "cook:s1:bhurji",
      NOW,
    );
    expect(result.applied).toBe(true);
    expect(result.items[0]?.quantity).toBe(200);
    expect(result.appliedKeys).toEqual(["cook:s1:bhurji"]);
  });

  it("does not deduct twice for the same cook key", () => {
    const first = consumeOnce(
      { items: [item("paneer", 400)], appliedKeys: [] },
      [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" } }],
      "cook:s1:bhurji",
      NOW,
    );
    const second = consumeOnce(
      { items: first.items, appliedKeys: first.appliedKeys },
      [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" } }],
      "cook:s1:bhurji",
      NOW,
    );
    expect(second.applied).toBe(false);
    expect(second.items[0]?.quantity).toBe(200);
    expect(second.deductions).toEqual([]);
  });

  it("treats an empty key as a no-op so no anonymous deduction can happen", () => {
    const result = consumeOnce(
      { items: [item("paneer", 400)], appliedKeys: [] },
      [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" } }],
      "",
      NOW,
    );
    expect(result.applied).toBe(false);
    expect(result.items[0]?.quantity).toBe(400);
  });

  it("deducts again for a different cook key", () => {
    const first = consumeOnce(
      { items: [item("paneer", 400)], appliedKeys: [] },
      [{ ingredientId: "paneer", quantity: { value: 100, unit: "g" } }],
      "cook:s1",
      NOW,
    );
    const second = consumeOnce(
      { items: first.items, appliedKeys: first.appliedKeys },
      [{ ingredientId: "paneer", quantity: { value: 100, unit: "g" } }],
      "cook:s2",
      NOW,
    );
    expect(second.applied).toBe(true);
    expect(second.items[0]?.quantity).toBe(200);
    expect(second.appliedKeys).toEqual(["cook:s1", "cook:s2"]);
  });

  it("never deducts stock below zero", () => {
    const result = deductRequirements(
      [item("paneer", 100)],
      [{ ingredientId: "paneer", quantity: { value: 300, unit: "g" } }],
      NOW,
    );
    expect(result.items[0]?.quantity).toBe(0);
    expect(result.deductions[0]?.partial).toBe(true);
  });

  it("leaves an unknown quantity unknown and reports it instead of inventing zero", () => {
    const result = deductRequirements(
      [item("paneer", null)],
      [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" } }],
      NOW,
    );
    expect(result.items[0]?.quantity).toBeNull();
    expect(result.deductions[0]).toMatchObject({
      quantityUnknown: true,
      deducted: null,
    });
  });

  it("does not guess when the pantry unit cannot convert to the requirement unit", () => {
    const result = deductRequirements(
      [item("paneer", 2, "piece")],
      [{ ingredientId: "paneer", quantity: { value: 200, unit: "g" } }],
      NOW,
    );
    expect(result.items[0]?.quantity).toBe(2);
    expect(result.deductions[0]).toMatchObject({
      deducted: null,
      partial: true,
      quantityUnknown: false,
    });
  });

  it("deducts multiple ingredients in one completion", () => {
    const result = deductRequirements(
      [item("paneer", 400), item("onion", 3, "piece")],
      [
        { ingredientId: "paneer", quantity: { value: 200, unit: "g" } },
        { ingredientId: "onion", quantity: { value: 1, unit: "piece" } },
      ],
      NOW,
    );
    expect(result.items.find((i) => i.ingredientId === "paneer")?.quantity).toBe(200);
    expect(result.items.find((i) => i.ingredientId === "onion")?.quantity).toBe(2);
  });

  it("skips requirements for ingredients that are not stocked", () => {
    const result = deductRequirements(
      [item("paneer", 400)],
      [{ ingredientId: "tofu", quantity: { value: 200, unit: "g" } }],
      NOW,
    );
    expect(result.items[0]?.quantity).toBe(400);
    expect(result.deductions).toEqual([]);
  });

  it("deducts kilogram requirements from gram stock through unit conversion", () => {
    const result = deductRequirements(
      [item("paneer", 800, "g")],
      [{ ingredientId: "paneer", quantity: { value: 0.5, unit: "kg" } }],
      NOW,
    );
    expect(result.items[0]?.quantity).toBe(300);
    expect(result.deductions[0]?.deducted).toEqual({ value: 500, unit: "g" });
  });
});

describe("V3.1 purchases, expiry and presence sync", () => {
  it("adds a purchase as a new pantry item with price and expiry", () => {
    const items = addPurchase([], {
      ingredientId: "paneer",
      quantity: 250,
      unit: "g",
      pricePaise: 9000,
      expiryDate: FUTURE,
      now: NOW,
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      ingredientId: "paneer",
      quantity: 250,
      unit: "g",
      pricePaise: 9000,
      expiryDate: FUTURE,
    });
  });

  it("adds a purchase to existing stock and accumulates price", () => {
    const items = addPurchase([item("paneer", 200, "g", { pricePaise: 5000 })], {
      ingredientId: "paneer",
      quantity: 100,
      unit: "g",
      pricePaise: 3000,
      now: NOW,
    });
    expect(items[0]?.quantity).toBe(300);
    expect(items[0]?.pricePaise).toBe(8000);
  });

  it("adds a kilogram purchase to gram stock through unit conversion", () => {
    const items = addPurchase([item("paneer", 200, "g")], {
      ingredientId: "paneer",
      quantity: 1,
      unit: "kg",
      now: NOW,
    });
    expect(items[0]?.quantity).toBe(1.2);
    expect(items[0]?.unit).toBe("kg");
  });

  it("turns a quantity-unknown purchase into a known quantity", () => {
    const items = addPurchase([item("paneer", null)], {
      ingredientId: "paneer",
      quantity: 250,
      unit: "g",
      now: NOW,
    });
    expect(items[0]?.quantity).toBe(250);
    expect(items[0]?.unit).toBe("g");
  });

  it("reports expiry status for all date boundaries", () => {
    expect(expiryStatus(undefined, NOW)).toBe("none");
    expect(expiryStatus(PAST, NOW)).toBe("expired");
    expect(expiryStatus(NOW, NOW)).toBe("today");
    expect(expiryStatus(NOW + 2 * 86_400_000, NOW)).toBe("soon");
    expect(expiryStatus(NOW + 10 * 86_400_000, NOW)).toBe("ok");
  });

  it("adds present ingredients and removes only all-zero ingredients during legacy sync", () => {
    const sync = legacyPresenceSync(
      [item("paneer", 0), item("onion", 2, "piece"), item("tofu", null)],
      ["paneer", "tofu"],
    );
    expect(sync).toEqual({ add: ["onion"], remove: ["paneer"] });
  });

  it("reports low stock and out of stock without guessing for unknown quantities", () => {
    expect(isOutOfStock(item("paneer", 0))).toBe(true);
    expect(isOutOfStock(item("paneer", null))).toBe(false);
    expect(isLowStock(item("paneer", 50, "g", { minStock: 100 }))).toBe(true);
    expect(isLowStock(item("paneer", 150, "g", { minStock: 100 }))).toBe(false);
    expect(isLowStock(item("paneer", null, "g", { minStock: 100 }))).toBe(false);
  });

  it("returns usable quantity without inventing a value for an unknown record", () => {
    expect(usableQuantity(item("paneer", null))).toBeNull();
    expect(usableQuantity(item("paneer", -5))).toEqual({ value: 0, unit: "g" });
  });

  it("migrates legacy kitchen items as quantity-unknown", () => {
    const migrated = migrateKitchenItems(
      [{ id: "k1", ingredientId: "paneer", addedAt: NOW }],
      NOW,
    );
    expect(migrated).toHaveLength(1);
    expect(migrated[0]).toMatchObject({
      ingredientId: "paneer",
      quantity: null,
      storage: "pantry",
    });
  });
});
