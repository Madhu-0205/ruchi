// Regression tests: an out-of-stock pantry line (quantity 0) must not stay
// present in the legacy inventory that drives recommendations.

import { describe, expect, it } from "vitest";
import { legacyPresenceSync, type PantryItem } from "@/lib/household/pantry";

const item = (ingredientId: string, quantity: number | null): PantryItem => ({
  id: `pantry-${ingredientId}`,
  ingredientId,
  name: ingredientId,
  quantity,
  unit: "g",
  category: "vegetables",
  storage: "pantry",
  updatedAt: 1,
});

describe("legacyPresenceSync", () => {
  it("adds unknown-quantity and in-stock pantry lines", () => {
    expect(legacyPresenceSync([item("onion", null), item("tomato", 2)], [])).toEqual({
      add: ["onion", "tomato"],
      remove: [],
    });
  });

  it("removes a legacy item when its pantry line is out of stock", () => {
    expect(legacyPresenceSync([item("rice", 0)], ["rice", "onion"])).toEqual({
      add: [],
      remove: ["rice"],
    });
  });

  it("keeps presence when another line for the same ingredient is in stock", () => {
    expect(legacyPresenceSync([item("rice", 0), item("rice", 1)], ["rice"])).toEqual({
      add: [],
      remove: [],
    });
  });

  it("does nothing for a legacy item with no pantry line", () => {
    expect(legacyPresenceSync([], ["onion"])).toEqual({ add: [], remove: [] });
  });
});
