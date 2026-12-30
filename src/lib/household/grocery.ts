// ─────────────────────────────────────────────────────────────
// RUCHI — grocery calculation engine
// ─────────────────────────────────────────────────────────────
// Deterministic, framework-free, testable. The UI never computes a
// grocery number itself; it renders what this module returns.
//
//   required   = daily consumption × people × days
//   missing    = max(0, required + reserve − usable stock)
//   purchase   = cheapest pack combination that covers `missing`
//   closing    = stock + purchase − required
//   remaining  = budget − confirmed spending − planned purchases
//
// Unknown prices stay unpriced (null). Unknown stock stays flagged,
// never silently treated as "you have it".
//
// Money: integer paise. Quantities: dimension-safe via household/units.

import type { Recipe, RecipeIngredient } from "@/lib/types";
import { scaledQuantity } from "@/lib/engine/units";
import { INGREDIENTS, isAssumedPantry } from "@/lib/data/ingredients";
import {
  budgetSummary,
  costOf,
  formatINR,
  fromBase,
  presentBase,
  roundQty,
  subtractQuantities,
  toBase,
  type BudgetSummary,
  type Dimension,
  type GroceryUnit,
  type IngredientConversions,
  type Quantity,
  type UnitPrice,
} from "./units";

// ── ingredient evidence ─────────────────────────────────────

const INGREDIENT_INDEX = new Map(INGREDIENTS.map((i) => [i.id, i]));

/** Evidence-backed conversions only. No universal "1 cup = 200 g". */
export function conversionsFor(ingredientId: string): IngredientConversions {
  const ing = INGREDIENT_INDEX.get(ingredientId);
  if (!ing) return {};
  const unit = ing.pieceMass?.unit ?? "piece";
  // A packet mass is not a piece mass, and a clove mass is also the piece
  // mass when the catalog carries no separate avgPieceG.
  const gramsPerPacket = unit === "packet" ? ing.pieceMass?.grams : undefined;
  const gramsPerPiece =
    unit === "packet" ? ing.avgPieceG : (ing.pieceMass?.grams ?? ing.avgPieceG);
  return {
    ...(ing.density ? { gramsPerMl: ing.density.gramsPerMl } : {}),
    ...(gramsPerPiece ? { gramsPerPiece } : {}),
    ...(gramsPerPacket ? { gramsPerPacket } : {}),
  };
}

export function groceryUnitFor(unit: RecipeIngredient["unit"]): GroceryUnit {
  switch (unit) {
    case "count":
    case "clove":
      return "piece";
    case "g":
      return "g";
    case "ml":
      return "ml";
    case "tbsp":
      return "tbsp";
    case "tsp":
      return "tsp";
    case "cup":
      return "cup";
    case "packet":
      return "packet";
    default:
      return "g";
  }
}

/** Aggregate recipe lines into one quantity per ingredient. */
export function recipeRequirement(
  recipe: Recipe,
  servings: number,
  batches = 1,
): { ingredientId: string; quantity: Quantity }[] {
  const out: { ingredientId: string; quantity: Quantity }[] = [];
  for (const line of recipe.ingredients) {
    if (line.optional) continue;
    // Assumed pantry (water, salt, oil, basic spices) is never a shopping
    // list item: it blocks no recipe, has no price and is never bought. Water
    // lines added for serving scaling must not create a pack purchase, change
    // estimated spending or reduce stock.
    if (isAssumedPantry(line.ingredientId)) continue;
    const qty = scaledQuantity(line, servings, recipe.servings) * Math.max(1, batches);
    out.push({
      ingredientId: line.ingredientId,
      quantity: { value: roundQty(qty), unit: groceryUnitFor(line.unit) },
    });
  }
  return out;
}

export interface PlannedMeal {
  recipeId: string;
  servings: number;
  batches?: number;
}

/**
 * Combine duplicate ingredients across a plan. The same ingredient is
 * merged in its base dimension when evidence allows; otherwise its
 * original unit is preserved so nothing is silently mis-converted.
 */
export function aggregateMealRequirements(
  meals: readonly PlannedMeal[],
  getRecipe: (id: string) => Recipe | undefined,
): { ingredientId: string; quantity: Quantity; sourceUnits: GroceryUnit[] }[] {
  const merged = new Map<
    string,
    { ingredientId: string; dimension: Dimension | null; amount: number; unit: GroceryUnit; sourceUnits: Set<GroceryUnit> }
  >();

  for (const meal of meals) {
    const recipe = getRecipe(meal.recipeId);
    if (!recipe) continue;
    for (const line of recipeRequirement(recipe, meal.servings, meal.batches ?? 1)) {
      const base = toBase(line.quantity);
      const key = base ? `${line.ingredientId}:${base.dimension}` : `${line.ingredientId}:${line.quantity.unit}`;
      const existing = merged.get(key);
      if (existing) {
        if (base && existing.dimension) existing.amount += base.amount;
        else existing.amount += line.quantity.value;
        existing.sourceUnits.add(line.quantity.unit);
      } else {
        merged.set(key, {
          ingredientId: line.ingredientId,
          dimension: base?.dimension ?? null,
          amount: base ? base.amount : line.quantity.value,
          unit: line.quantity.unit,
          sourceUnits: new Set([line.quantity.unit]),
        });
      }
    }
  }

  return [...merged.values()].map((m) => ({
    ingredientId: m.ingredientId,
    quantity: m.dimension
      ? presentBase({ dimension: m.dimension, amount: m.amount })
      : { value: roundQty(m.amount), unit: m.unit },
    sourceUnits: [...m.sourceUnits],
  }));
}

// ── packs ────────────────────────────────────────────────────

export interface PackSize {
  id: string;
  label?: string;
  size: Quantity;
  pricePaise: number;
}

export interface PackChoice {
  packId: string;
  label: string;
  count: number;
  pricePaise: number;
  size: Quantity;
}

export interface PackOptimisation {
  choice: PackChoice[];
  totalPaise: number;
  purchased: Quantity;
  excess: Quantity;
  dimension: Dimension;
}

/**
 * Cheapest combination of available packs that covers `required`.
 * Exact dynamic programme over base units (bounded), so a 5 kg + 2 × 1 kg
 * combination can beat two 5 kg packs when that is genuinely cheaper.
 */
export function optimisePacks(
  required: Quantity,
  packs: readonly PackSize[],
  conv: IngredientConversions = {},
): PackOptimisation | null {
  const reqBase = toBase(required);
  if (!reqBase || reqBase.amount <= 0) return null;
  if (packs.length === 0) return null;

  const normalised = packs
    .map((p) => {
      const base = toBase(p.size);
      if (!base || base.dimension !== reqBase.dimension) return null;
      if (base.amount <= 0 || !Number.isFinite(p.pricePaise) || p.pricePaise < 0) return null;
      return { pack: p, baseAmount: base.amount };
    })
    .filter((p): p is { pack: PackSize; baseAmount: number } => p !== null);
  if (normalised.length === 0) return null;

  const unit = Math.min(...normalised.map((p) => p.baseAmount));
  const scale = Math.max(1, Math.round(unit)); // work in whole base units
  const target = Math.ceil(reqBase.amount / scale);
  const sizes = normalised.map((p) => ({
    ...p,
    units: Math.max(1, Math.ceil(p.baseAmount / scale)),
  }));

  // Guard against pathological state spaces (e.g. 1 g packs for 200 kg).
  if (target > 200_000) {
    const best = sizes.reduce((a, b) =>
      a.pack.pricePaise / a.units <= b.pack.pricePaise / b.units ? a : b,
    );
    const count = Math.ceil(target / best.units);
    return buildChoice([{ ...best, count }], reqBase, conv);
  }

  const INF = Number.POSITIVE_INFINITY;
  const cost = new Array<number>(target + 1).fill(INF);
  const pick = new Array<number>(target + 1).fill(-1);
  const prev = new Array<number>(target + 1).fill(-1);
  cost[0] = 0;
  for (let amount = 0; amount <= target; amount++) {
    if (cost[amount] === INF) continue;
    sizes.forEach((s, index) => {
      const next = Math.min(target, amount + s.units);
      const candidate = cost[amount]! + s.pack.pricePaise;
      if (candidate < cost[next]!) {
        cost[next] = candidate;
        pick[next] = index;
        prev[next] = amount;
      }
    });
  }
  if (cost[target] === INF) return null;

  const counts = new Map<number, number>();
  let cursor = target;
  let guard = 0;
  while (cursor > 0 && guard++ < 100_000) {
    const index = pick[cursor]!;
    if (index < 0) return null;
    counts.set(index, (counts.get(index) ?? 0) + 1);
    cursor = prev[cursor]!;
  }

  return buildChoice(
    sizes
      .map((s, i) => ({ ...s, count: counts.get(i) ?? 0 }))
      .filter((s) => s.count > 0),
    reqBase,
    conv,
  );
}

function buildChoice(
  selected: { pack: PackSize; baseAmount: number; units: number; count: number }[],
  reqBase: { dimension: Dimension; amount: number },
  _conv: IngredientConversions,
): PackOptimisation {
  const totalPaise = selected.reduce((sum, s) => sum + s.pack.pricePaise * s.count, 0);
  const purchasedBase = selected.reduce((sum, s) => sum + s.baseAmount * s.count, 0);
  return {
    choice: selected.map((s) => ({
      packId: s.pack.id,
      label: s.pack.label ?? `${s.pack.size.value} ${s.pack.size.unit}`,
      count: s.count,
      pricePaise: s.pack.pricePaise,
      size: s.pack.size,
    })),
    totalPaise,
    purchased: presentBase({ dimension: reqBase.dimension, amount: purchasedBase }),
    excess: presentBase({
      dimension: reqBase.dimension,
      amount: Math.max(0, purchasedBase - reqBase.amount),
    }),
    dimension: reqBase.dimension,
  };
}

// ── one grocery line ────────────────────────────────────────

export interface GroceryLineInput {
  id: string;
  name: string;
  required: Quantity;
  /** undefined = not tracked; null = tracked but quantity unknown */
  available?: Quantity | null;
  reserve?: Quantity;
  pack?: PackSize | null;
  packOptions?: readonly PackSize[];
  price?: UnitPrice | null;
  conversions?: IngredientConversions;
  category?: string;
}

export type GroceryLineStatus = "covered" | "buy" | "unknown-stock";

export interface GroceryLine {
  id: string;
  name: string;
  category?: string;
  required: Quantity;
  available: Quantity;
  stockUnknown: boolean;
  reserve: Quantity | null;
  missing: Quantity;
  purchase: Quantity | null;
  packs: PackChoice[];
  /** null = unpriced: never fabricate a market price */
  purchasePaise: number | null;
  closingStock: Quantity;
  status: GroceryLineStatus;
  note?: string;
}

/** Convert any quantity into `dimension`'s base, using evidence when needed. */
function inDimensionBase(
  q: Quantity,
  dimension: Dimension,
  conv: IngredientConversions,
): number | null {
  const base = toBase(q);
  if (!base) return null;
  if (base.dimension === dimension) return base.amount;
  // Convert through the canonical unit of the target dimension.
  const target = dimension === "mass" ? "g" : dimension === "volume" ? "ml" : dimension === "count" ? "piece" : "packet";
  const value = fromBase(base, target, conv);
  if (value === null) return null;
  return value * (toBase({ value: 1, unit: target })?.amount ?? 1);
}

export function computeGroceryLine(input: GroceryLineInput): GroceryLine | null {
  const reqBase = toBase(input.required);
  if (!reqBase) return null;
  const conv = input.conversions ?? {};
  const dimension = reqBase.dimension;

  const reserveBase = input.reserve ? inDimensionBase(input.reserve, dimension, conv) ?? 0 : 0;
  const stockKnown = input.available !== undefined && input.available !== null;
  const availableBase = stockKnown
    ? inDimensionBase(input.available!, dimension, conv) ?? 0
    : 0;

  const needBase = reqBase.amount + Math.max(0, reserveBase);
  const missingBase = Math.max(0, needBase - availableBase);
  const missing = presentBase({ dimension, amount: missingBase });
  const required = presentBase(reqBase);

  const stockUnknown = !stockKnown;
  const status: GroceryLineStatus = stockUnknown
    ? "unknown-stock"
    : missingBase <= 0
      ? "covered"
      : "buy";

  const packList = input.packOptions ?? (input.pack ? [input.pack] : []);
  const optimum =
    missingBase > 0 && packList.length > 0 ? optimisePacks(missing, packList, conv) : null;

  const purchase = optimalOrMissing(optimum, missing);
  let purchasePaise: number | null = null;
  if (optimum) {
    purchasePaise = optimum.totalPaise;
  } else if (missingBase > 0 && input.price) {
    purchasePaise = costOf(missing, input.price, conv);
  }

  const purchaseBase = purchase ? inDimensionBase(purchase, dimension, conv) ?? 0 : 0;
  const closingBase = Math.max(0, availableBase + purchaseBase - needBase);

  const notes: string[] = [];
  if (stockUnknown) notes.push("Stock quantity not recorded — treated as zero, confirm before buying.");
  if (purchasePaise === null && missingBase > 0) notes.push("No price recorded — left unpriced.");
  return {
    id: input.id,
    name: input.name,
    ...(input.category ? { category: input.category } : {}),
    required,
    available: presentBase({ dimension, amount: availableBase }),
    stockUnknown,
    reserve: reserveBase > 0 ? presentBase({ dimension, amount: reserveBase }) : null,
    missing,
    purchase,
    packs: optimum?.choice ?? [],
    purchasePaise,
    closingStock: presentBase({ dimension, amount: closingBase }),
    status,
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
  };
}

function optimalOrMissing(
  optimum: PackOptimisation | null,
  missing: Quantity,
): Quantity | null {
  if (optimum) return optimum.purchased;
  if (missing.value <= 0) return { value: 0, unit: missing.unit };
  return missing;
}

export interface GroceryTotals {
  lines: GroceryLine[];
  /** null when any needed line is unpriced */
  totalPaise: number | null;
  pricedSubtotalPaise: number;
  unpricedCount: number;
  buyCount: number;
  coveredCount: number;
  unknownStockCount: number;
}

export function totalsFor(lines: GroceryLine[]): GroceryTotals {
  let pricedSubtotal = 0;
  let unpriced = 0;
  let buy = 0;
  let covered = 0;
  let unknown = 0;
  for (const line of lines) {
    if (line.status === "buy") buy++;
    if (line.status === "covered") covered++;
    if (line.status === "unknown-stock") unknown++;
    if (line.missing.value > 0) {
      if (line.purchasePaise === null) unpriced++;
      else pricedSubtotal += line.purchasePaise;
    }
  }
  return {
    lines,
    totalPaise: unpriced > 0 ? null : pricedSubtotal,
    pricedSubtotalPaise: pricedSubtotal,
    unpricedCount: unpriced,
    buyCount: buy,
    coveredCount: covered,
    unknownStockCount: unknown,
  };
}

// ── household monthly plan ──────────────────────────────────

export interface HouseholdLineInput extends Omit<GroceryLineInput, "required"> {
  /** consumption for one person for one day */
  perPersonPerDay?: Quantity;
  /** fixed household consumption per day (e.g. 1 L milk for tea) */
  perDay?: Quantity;
}

export interface HouseholdPlanInput {
  people: number;
  days: number;
  lines: readonly HouseholdLineInput[];
  budgetPaise: number;
  confirmedPaise?: number;
  conversionsFor?: (ingredientId: string) => IngredientConversions;
}

export interface HouseholdPlan {
  lines: GroceryLine[];
  totals: GroceryTotals;
  budget: BudgetSummary;
  people: number;
  days: number;
}

export function planHouseholdGroceries(input: HouseholdPlanInput): HouseholdPlan {
  const people = Math.max(0, input.people);
  const days = Math.max(0, input.days);
  const lines: GroceryLine[] = [];

  for (const line of input.lines) {
    const conv = line.conversions ?? input.conversionsFor?.(line.id) ?? conversionsFor(line.id);
    const perPerson = line.perPersonPerDay;
    const perDay = line.perDay;

    let required: Quantity | null = null;
    if (perPerson) {
      const scaled = { value: roundQty(perPerson.value * people * days), unit: perPerson.unit };
      required = scaled;
      if (perDay) {
        const fixed = { value: roundQty(perDay.value * days), unit: perDay.unit };
        required = addOrNull(required, fixed, conv);
      }
    } else if (perDay) {
      required = { value: roundQty(perDay.value * days), unit: perDay.unit };
    }

    if (!required) continue;
    const computed = computeGroceryLine({ ...line, required, conversions: conv });
    if (computed) lines.push(computed);
  }

  const totals = totalsFor(lines);
  return {
    lines,
    totals,
    budget: budgetSummary({
      budgetPaise: input.budgetPaise,
      confirmedPaise: input.confirmedPaise ?? 0,
      plannedPaise: totals.pricedSubtotalPaise,
    }),
    people,
    days,
  };
}

function addOrNull(a: Quantity, b: Quantity, conv: IngredientConversions): Quantity | null {
  const baseA = toBase(a);
  const baseB = toBase(b);
  if (!baseA || !baseB) return a;
  if (baseA.dimension !== baseB.dimension) {
    const bInA = fromBase(baseB, a.unit, conv);
    if (bInA === null) return a; // keep the dominant line rather than mis-add
    return { value: roundQty(a.value + bInA), unit: a.unit };
  }
  return presentBase({ dimension: baseA.dimension, amount: baseA.amount + baseB.amount });
}

// ── meal plan → grocery ─────────────────────────────────────

export interface MealGroceryInput {
  meals: readonly PlannedMeal[];
  getRecipe: (id: string) => Recipe | undefined;
  /** ingredientId → recorded stock; null = quantity unknown */
  stock?: Record<string, Quantity | null | undefined>;
  reserve?: Record<string, Quantity>;
  prices?: Record<string, UnitPrice>;
  packs?: Record<string, PackSize>;
  budgetPaise: number;
  confirmedPaise?: number;
}

export function planMealGroceries(input: MealGroceryInput): {
  lines: GroceryLine[];
  totals: GroceryTotals;
  budget: BudgetSummary;
} {
  const requirements = aggregateMealRequirements(input.meals, input.getRecipe);
  const lines: GroceryLine[] = [];

  for (const req of requirements) {
    const ingredient = INGREDIENT_INDEX.get(req.ingredientId);
    const conv = conversionsFor(req.ingredientId);
    const computed = computeGroceryLine({
      id: req.ingredientId,
      name: ingredient?.name ?? req.ingredientId,
      required: req.quantity,
      available: input.stock?.[req.ingredientId],
      reserve: input.reserve?.[req.ingredientId],
      price: input.prices?.[req.ingredientId],
      pack: input.packs?.[req.ingredientId],
      conversions: conv,
      category: ingredient?.category,
    });
    if (computed) lines.push(computed);
  }

  const totals = totalsFor(lines);
  return {
    lines,
    totals,
    budget: budgetSummary({
      budgetPaise: input.budgetPaise,
      confirmedPaise: input.confirmedPaise ?? 0,
      plannedPaise: totals.pricedSubtotalPaise,
    }),
  };
}

// ── quick bill ──────────────────────────────────────────────

export interface BillDiscount {
  kind: "percent" | "flat";
  /** percent: 10 = 10%. flat: integer paise. */
  value: number;
}

export interface QuickBillLineInput {
  id: string;
  name: string;
  quantity: number;
  unit: GroceryUnit;
  unitPricePaise?: number | null;
  packSize?: number | null;
  packPricePaise?: number | null;
  discount?: BillDiscount | null;
}

export interface QuickBillLine {
  id: string;
  name: string;
  quantity: number;
  unit: GroceryUnit;
  packs: number | null;
  grossPaise: number | null;
  discountPaise: number;
  netPaise: number | null;
  unpriced: boolean;
}

export interface QuickBill {
  lines: QuickBillLine[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number | null;
  unpricedCount: number;
  budget: BudgetSummary;
}

export function computeQuickBill(
  items: readonly QuickBillLineInput[],
  budgetPaise: number,
  confirmedPaise = 0,
): QuickBill {
  const lines: QuickBillLine[] = items.map((item) => {
    const quantity = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
    let gross: number | null = null;
    let packs: number | null = null;

    if (
      item.packSize &&
      item.packSize > 0 &&
      typeof item.packPricePaise === "number" &&
      item.packPricePaise >= 0
    ) {
      packs = quantity > 0 ? Math.ceil(quantity / item.packSize) : 0;
      gross = packs * item.packPricePaise;
    } else if (typeof item.unitPricePaise === "number" && item.unitPricePaise >= 0) {
      gross = Math.round(quantity * item.unitPricePaise);
    }

    let discount = 0;
    if (gross !== null && item.discount) {
      if (item.discount.kind === "percent") {
        discount = Math.round((gross * Math.min(100, Math.max(0, item.discount.value))) / 100);
      } else {
        discount = Math.min(gross, Math.max(0, Math.round(item.discount.value)));
      }
    }
    const net = gross === null ? null : gross - discount;
    return {
      id: item.id,
      name: item.name,
      quantity,
      unit: item.unit,
      packs,
      grossPaise: gross,
      discountPaise: discount,
      netPaise: net,
      unpriced: gross === null,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + (l.grossPaise ?? 0), 0);
  const discount = lines.reduce((sum, l) => sum + l.discountPaise, 0);
  const unpriced = lines.filter((l) => l.unpriced).length;
  const total = unpriced > 0 ? null : subtotal - discount;

  return {
    lines,
    subtotalPaise: subtotal,
    discountPaise: discount,
    totalPaise: total,
    unpricedCount: unpriced,
    budget: budgetSummary({
      budgetPaise,
      confirmedPaise,
      plannedPaise: total ?? subtotal - discount,
    }),
  };
}

// ── display helpers ─────────────────────────────────────────

/**
 * The amount a confirmation may record. Only lines actually being bought
 * (quantity > 0) count. Any such line without a price makes the total
 * unknown — the caller must block instead of recording a ₹0 or partial
 * expense. Returns null when nothing is being bought.
 */
export function confirmedTotalPaise(
  lines: readonly { quantity: number; totalPaise: number | null }[],
): number | null {
  let total = 0;
  let any = false;
  for (const line of lines) {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) continue;
    any = true;
    if (line.totalPaise === null) return null;
    total += line.totalPaise;
  }
  return any ? total : null;
}

export function describeLine(line: GroceryLine): string {
  if (line.status === "covered") return "In stock";
  if (line.status === "unknown-stock") return "Check quantity";
  return `${line.missing.value} ${line.missing.unit} to buy`;
}

export function lineCostLabel(line: GroceryLine): string {
  return line.purchasePaise === null ? "Unpriced" : formatINR(line.purchasePaise);
}

export function combineSameIngredient(a: Quantity, b: Quantity, conv: IngredientConversions = {}): Quantity | null {
  return addOrNull(a, b, conv);
}

export function stockAfterUse(
  stock: Quantity | null | undefined,
  used: Quantity,
  conv: IngredientConversions = {},
): Quantity | null {
  if (stock === undefined) return null;
  if (stock === null) return null;
  return subtractQuantities(stock, used, conv);
}
