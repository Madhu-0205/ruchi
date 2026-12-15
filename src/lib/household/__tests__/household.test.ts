import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import {
  addQuantities,
  budgetSummary,
  costOf,
  formatINR,
  rupeesToPaise,
  subtractQuantities,
  toBase,
} from "@/lib/household/units";
import {
  aggregateMealRequirements,
  computeGroceryLine,
  computeQuickBill,
  conversionsFor,
  optimisePacks,
  planHouseholdGroceries,
  planMealGroceries,
  totalsFor,
} from "@/lib/household/grocery";
import {
  addPurchase,
  deductRequirements,
  expiryStatus,
  isLowStock,
  migrateKitchenItems,
  type PantryItem,
} from "@/lib/household/pantry";

describe("grocery units and money", () => {
  it("adds 600 g + 0.7 kg and subtracts stock without floating drift", () => {
    const total = addQuantities({ value: 600, unit: "g" }, { value: 0.7, unit: "kg" });
    expect(total).toEqual({ value: 1.3, unit: "kg" });
    const missing = subtractQuantities(total!, { value: 500, unit: "g" });
    expect(missing).toEqual({ value: 0.8, unit: "kg" });
  });

  it("refuses volume→mass and count→mass without ingredient evidence", () => {
    expect(costOf({ value: 2, unit: "tbsp" }, { paise: 4000, unit: "kg" })).toBeNull();
    expect(costOf({ value: 2, unit: "piece" }, { paise: 4000, unit: "kg" })).toBeNull();
    // With evidence, the same conversion is deterministic.
    expect(
      costOf({ value: 2, unit: "tbsp" }, { paise: 4000, unit: "kg" }, { gramsPerMl: 0.9 }),
    ).toBe(108);
  });

  it("keeps money in integer paise", () => {
    expect(rupeesToPaise(40)).toBe(4000);
    expect(formatINR(3200)).toBe("₹32");
    expect(toBase({ value: 1, unit: "dozen" })).toEqual({ dimension: "count", amount: 12 });
  });

  it("converts across dimensions with catalog evidence: density, piece mass, packet mass", () => {
    expect(conversionsFor("egg")).toMatchObject({ gramsPerPiece: 50 });
    expect(conversionsFor("oil")).toMatchObject({ gramsPerMl: 0.91 });
    expect(conversionsFor("noodles")).toMatchObject({ gramsPerPacket: 70 });
    expect(conversionsFor("rice")).toEqual({});
    // 2 tbsp oil = 30 ml × 0.91 g/ml = 27.3 g
    expect(
      addQuantities({ value: 100, unit: "g" }, { value: 2, unit: "tbsp" }, conversionsFor("oil")),
    ).toEqual({ value: 127.3, unit: "g" });
    // 1 dozen eggs = 12 × 50 g = 600 g
    expect(
      addQuantities({ value: 500, unit: "g" }, { value: 1, unit: "dozen" }, conversionsFor("egg")),
    ).toEqual({ value: 1100, unit: "g" });
    // 1 packet of noodles = 70 g
    expect(
      addQuantities({ value: 100, unit: "g" }, { value: 1, unit: "packet" }, conversionsFor("noodles")),
    ).toEqual({ value: 170, unit: "g" });
  });

  it("adds a purchase in a different unit to an existing pantry item", () => {
    const base: PantryItem = {
      id: "pantry-egg",
      ingredientId: "egg",
      name: "Eggs",
      quantity: 500,
      unit: "g",
      category: "eggs",
      storage: "pantry",
      updatedAt: 1,
    };
    const afterEggs = addPurchase([base], {
      ingredientId: "egg",
      quantity: 1,
      unit: "dozen",
      now: 2,
    });
    expect(afterEggs[0]!.unit).toBe("g");
    expect(afterEggs[0]!.quantity).toBe(1100);

    const oil: PantryItem = {
      ...base,
      id: "pantry-oil",
      ingredientId: "oil",
      name: "Oil",
      quantity: 100,
      category: "oils",
    };
    const afterOil = addPurchase([oil], {
      ingredientId: "oil",
      quantity: 2,
      unit: "tbsp",
      now: 2,
    });
    expect(afterOil[0]!.unit).toBe("g");
    expect(afterOil[0]!.quantity).toBeCloseTo(127.3, 5);
  });
});

describe("required grocery scenarios", () => {
  it("4 people × 75 g rice × 30 days, 2 kg stock, 5 kg/₹300 packs", () => {
    const plan = planHouseholdGroceries({
      people: 4,
      days: 30,
      budgetPaise: 500000,
      lines: [
        {
          id: "rice",
          name: "Rice",
          perPersonPerDay: { value: 75, unit: "g" },
          available: { value: 2, unit: "kg" },
          pack: { id: "rice-5kg", size: { value: 5, unit: "kg" }, pricePaise: 30000 },
        },
      ],
    });
    const line = plan.lines[0]!;
    expect(line.required).toEqual({ value: 9, unit: "kg" });
    expect(line.available).toEqual({ value: 2, unit: "kg" });
    expect(line.missing).toEqual({ value: 7, unit: "kg" });
    expect(line.packs).toHaveLength(1);
    expect(line.packs[0]!.count).toBe(2);
    expect(line.purchasePaise).toBe(60000);
    expect(line.closingStock).toEqual({ value: 3, unit: "kg" });
  });

  it("600 g onions + 0.7 kg onions − 500 g stock = 800 g missing at ₹40/kg", () => {
    const required = addQuantities({ value: 600, unit: "g" }, { value: 0.7, unit: "kg" })!;
    const line = computeGroceryLine({
      id: "onion",
      name: "Onions",
      required,
      available: { value: 500, unit: "g" },
      price: { paise: 4000, unit: "kg" },
    })!;
    expect(line.missing).toEqual({ value: 800, unit: "g" });
    expect(line.purchasePaise).toBe(3200);
  });

  it("reports overspending as a positive amount", () => {
    const summary = budgetSummary({
      budgetPaise: 200000,
      confirmedPaise: 65000,
      plannedPaise: 150000,
    });
    expect(summary.remainingPaise).toBe(-15000);
    expect(summary.overspendPaise).toBe(15000);
    expect(summary.usedFraction).toBe(1);
  });
});

describe("pack optimisation", () => {
  it("picks the cheapest combination of pack sizes", () => {
    const result = optimisePacks({ value: 7, unit: "kg" }, [
      { id: "1kg", size: { value: 1, unit: "kg" }, pricePaise: 7000 },
      { id: "5kg", size: { value: 5, unit: "kg" }, pricePaise: 30000 },
    ])!;
    expect(result.totalPaise).toBe(44000);
    expect(result.choice.map((c) => `${c.count}×${c.packId}`).sort()).toEqual(["1×5kg", "2×1kg"]);
    expect(result.excess.value).toBe(0);
  });

  it("never returns a combination that undershoots", () => {
    const result = optimisePacks({ value: 7.5, unit: "kg" }, [
      { id: "5kg", size: { value: 5, unit: "kg" }, pricePaise: 30000 },
    ])!;
    expect(result.choice[0]!.count).toBe(2);
    expect(result.purchased).toEqual({ value: 10, unit: "kg" });
  });
});

describe("quick grocery bill", () => {
  it("computes packs, line discounts, total and remaining budget", () => {
    const bill = computeQuickBill(
      [
        {
          id: "rice",
          name: "Rice",
          quantity: 7,
          unit: "kg",
          packSize: 5,
          packPricePaise: 30000,
          discount: { kind: "percent", value: 10 },
        },
        {
          id: "oil",
          name: "Oil",
          quantity: 1,
          unit: "l",
          unitPricePaise: 18000,
        },
      ],
      100000,
    );
    const rice = bill.lines[0]!;
    expect(rice.packs).toBe(2);
    expect(rice.grossPaise).toBe(60000);
    expect(rice.discountPaise).toBe(6000);
    expect(rice.netPaise).toBe(54000);
    expect(bill.subtotalPaise).toBe(78000);
    expect(bill.discountPaise).toBe(6000);
    expect(bill.totalPaise).toBe(72000);
    expect(bill.budget.remainingPaise).toBe(28000);
    expect(bill.budget.overspendPaise).toBe(0);
  });

  it("keeps unknown prices unpriced instead of inventing them", () => {
    const bill = computeQuickBill(
      [
        { id: "a", name: "Tomatoes", quantity: 1, unit: "kg" },
        { id: "b", name: "Salt", quantity: 1, unit: "packet", unitPricePaise: 2500 },
      ],
      50000,
    );
    expect(bill.unpricedCount).toBe(1);
    expect(bill.totalPaise).toBeNull();
    expect(bill.budget.plannedPaise).toBe(2500);
  });
});

describe("stock handling", () => {
  it("flags unknown stock rather than assuming the pantry is empty", () => {
    const line = computeGroceryLine({
      id: "dal",
      name: "Toor dal",
      required: { value: 2, unit: "kg" },
      available: null,
    })!;
    expect(line.stockUnknown).toBe(true);
    expect(line.status).toBe("unknown-stock");
    expect(line.purchasePaise).toBeNull();
  });

  it("does not charge for a fully covered line", () => {
    const line = computeGroceryLine({
      id: "salt",
      name: "Salt",
      required: { value: 200, unit: "g" },
      available: { value: 1, unit: "kg" },
      price: { paise: 2500, unit: "packet" },
    })!;
    expect(line.status).toBe("covered");
    expect(line.purchasePaise).toBeNull();
    expect(line.missing).toEqual({ value: 0, unit: "g" });
  });
});

describe("meal plan aggregation", () => {
  it("merges duplicate ingredients and subtracts stock once", () => {
    const recipe = getRecipe("tomato-pappu")!;
    const requirements = aggregateMealRequirements(
      [
        { recipeId: "tomato-pappu", servings: 2 },
        { recipeId: "tomato-pappu", servings: 2 },
      ],
      getRecipe,
    );
    const toor = requirements.find((r) => r.ingredientId === "toor-dal");
    expect(toor).toBeDefined();
    const single = recipe.ingredients.find((i) => i.ingredientId === "toor-dal")!;
    expect(toor!.quantity.value).toBeCloseTo(single.qty * 2, 5);

    const stock = { "toor-dal": { value: 100, unit: "g" as const } };
    const plan = planMealGroceries({
      meals: [
        { recipeId: "tomato-pappu", servings: 2 },
        { recipeId: "tomato-pappu", servings: 2 },
      ],
      getRecipe,
      stock,
      budgetPaise: 50000,
    });
    const line = plan.lines.find((l) => l.id === "toor-dal")!;
    const expected = subtractQuantities(toor!.quantity, { value: 100, unit: "g" })!;
    expect(line.missing.value).toBeCloseTo(expected.value, 2);
    expect(line.missing.unit).toBe(expected.unit);
  });

  it("exposes an honest total when every needed line is priced", () => {
    const totals = totalsFor([
      {
        id: "x",
        name: "X",
        required: { value: 1, unit: "kg" },
        available: { value: 0, unit: "kg" },
        stockUnknown: false,
        reserve: null,
        missing: { value: 1, unit: "kg" },
        purchase: { value: 1, unit: "kg" },
        packs: [],
        purchasePaise: 4000,
        closingStock: { value: 0, unit: "kg" },
        status: "buy",
      },
    ]);
    expect(totals.totalPaise).toBe(4000);
    expect(totals.buyCount).toBe(1);
  });
});

describe("pantry inventory", () => {
  const base: PantryItem = {
    id: "pantry-rice",
    ingredientId: "rice",
    name: "Rice",
    quantity: 500,
    unit: "g",
    category: "rice-grains",
    storage: "pantry",
    updatedAt: 0,
  };

  it("migrates legacy kitchen presence as quantity-unknown", () => {
    const [item] = migrateKitchenItems([
      { id: "k1", ingredientId: "onion", addedAt: 10 },
    ]);
    expect(item!.quantity).toBeNull();
    expect(item!.notes).toMatch(/quantities/i);
    expect(item!.category).toBe("vegetables");
  });

  it("deducts once, keeps unknown quantities unknown, and flags partial stock", () => {
    const first = deductRequirements([base], [
      { ingredientId: "rice", quantity: { value: 300, unit: "g" } },
    ]);
    expect(first.items[0]!.quantity).toBe(200);
    expect(first.deductions[0]!.deducted).toEqual({ value: 300, unit: "g" });

    const second = deductRequirements(first.items, [
      { ingredientId: "rice", quantity: { value: 500, unit: "g" } },
    ]);
    expect(second.items[0]!.quantity).toBe(0);
    expect(second.deductions[0]!.partial).toBe(true);

    const unknown = deductRequirements(
      [{ ...base, quantity: null }],
      [{ ingredientId: "rice", quantity: { value: 100, unit: "g" } }],
    );
    expect(unknown.items[0]!.quantity).toBeNull();
    expect(unknown.deductions[0]!.quantityUnknown).toBe(true);
  });

  it("adds a purchase, creates missing items, and tracks low stock", () => {
    const items = addPurchase([], {
      ingredientId: "toor-dal",
      quantity: 1,
      unit: "kg",
      pricePaise: 18000,
      now: 1,
    });
    expect(items).toHaveLength(1);
    expect(items[0]!.quantity).toBe(1);
    const low = isLowStock({ ...items[0]!, minStock: 1.5 });
    expect(low).toBe(true);
  });

  it("classifies expiry honestly", () => {
    const now = Date.UTC(2026, 0, 10);
    expect(expiryStatus(now - 86_400_000, now)).toBe("expired");
    expect(expiryStatus(now, now)).toBe("today");
    expect(expiryStatus(now + 2 * 86_400_000, now)).toBe("soon");
    expect(expiryStatus(now + 10 * 86_400_000, now)).toBe("ok");
    expect(expiryStatus(undefined, now)).toBe("none");
  });
});
