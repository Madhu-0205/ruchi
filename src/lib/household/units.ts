// ─────────────────────────────────────────────────────────────
// RUCHI — household measurement units + money
// ─────────────────────────────────────────────────────────────
// The grocery calculator must never guess. Everything here is
// deterministic integer/float arithmetic with explicit dimensions:
//
//   mass    → grams      (kg, g)
//   volume  → millilitres (l, ml, cup, tbsp, tsp)
//   count   → pieces     (piece, dozen)
//   packet  → packets
//
// Crossing dimensions (g ↔ ml, g ↔ piece) requires ingredient-specific
// evidence (density / piece mass). Without it, the conversion returns
// null and the caller must surface the line as unresolved rather than
// invent a number.
//
// Money is handled in integer paise. No floating-point rupees ever
// accumulate a bill.

export type Dimension = "mass" | "volume" | "count" | "packet";

export type GroceryUnit =
  | "kg"
  | "g"
  | "l"
  | "ml"
  | "piece"
  | "dozen"
  | "packet"
  | "cup"
  | "tbsp"
  | "tsp";

interface UnitInfo {
  dimension: Dimension;
  /** Multiplier into the dimension's base unit. */
  toBase: number;
  label: string;
  plural: string;
}

export const UNIT_INFO: Record<GroceryUnit, UnitInfo> = {
  kg: { dimension: "mass", toBase: 1000, label: "kg", plural: "kg" },
  g: { dimension: "mass", toBase: 1, label: "g", plural: "g" },
  l: { dimension: "volume", toBase: 1000, label: "L", plural: "L" },
  ml: { dimension: "volume", toBase: 1, label: "ml", plural: "ml" },
  piece: { dimension: "count", toBase: 1, label: "piece", plural: "pieces" },
  dozen: { dimension: "count", toBase: 12, label: "dozen", plural: "dozen" },
  packet: { dimension: "packet", toBase: 1, label: "packet", plural: "packets" },
  cup: { dimension: "volume", toBase: 240, label: "cup", plural: "cups" },
  tbsp: { dimension: "volume", toBase: 15, label: "tbsp", plural: "tbsp" },
  tsp: { dimension: "volume", toBase: 5, label: "tsp", plural: "tsp" },
};

export const GROCERY_UNITS: GroceryUnit[] = [
  "kg",
  "g",
  "l",
  "ml",
  "piece",
  "dozen",
  "packet",
  "cup",
  "tbsp",
  "tsp",
];

export interface Quantity {
  value: number;
  unit: GroceryUnit;
}

export interface BaseAmount {
  dimension: Dimension;
  /** grams / ml / pieces / packets */
  amount: number;
}

export interface IngredientConversions {
  /** grams per millilitre (evidence-backed only) */
  gramsPerMl?: number;
  /** edible grams per piece (evidence-backed only) */
  gramsPerPiece?: number;
  /** grams per packet (evidence-backed only) */
  gramsPerPacket?: number;
}

export interface UnitPrice {
  /** integer paise */
  paise: number;
  unit: GroceryUnit;
}

export function isGroceryUnit(value: string): value is GroceryUnit {
  return Object.prototype.hasOwnProperty.call(UNIT_INFO, value);
}

/** Convert a quantity to its dimension base. Null for non-finite input. */
export function toBase(q: Quantity): BaseAmount | null {
  if (!Number.isFinite(q.value)) return null;
  const info = UNIT_INFO[q.unit];
  if (!info) return null;
  return { dimension: info.dimension, amount: q.value * info.toBase };
}

/**
 * Convert a base amount into a target unit, or null when the conversion
 * genuinely needs ingredient evidence.
 */
export function fromBase(
  base: BaseAmount,
  target: GroceryUnit,
  conv: IngredientConversions = {},
): number | null {
  const info = UNIT_INFO[target];
  if (!info) return null;
  if (info.dimension === base.dimension) return base.amount / info.toBase;

  // mass ↔ volume needs density
  if (
    (base.dimension === "mass" && info.dimension === "volume") ||
    (base.dimension === "volume" && info.dimension === "mass")
  ) {
    const density = conv.gramsPerMl;
    if (!density || !Number.isFinite(density) || density <= 0) return null;
    const grams = base.dimension === "mass" ? base.amount : base.amount * density;
    const millilitres = base.dimension === "volume" ? base.amount : base.amount / density;
    return info.dimension === "mass" ? grams / info.toBase : millilitres / info.toBase;
  }

  // mass ↔ count needs piece mass
  if (
    (base.dimension === "mass" && info.dimension === "count") ||
    (base.dimension === "count" && info.dimension === "mass")
  ) {
    const pieceMass = conv.gramsPerPiece;
    if (!pieceMass || !Number.isFinite(pieceMass) || pieceMass <= 0) return null;
    const grams = base.dimension === "mass" ? base.amount : base.amount * pieceMass;
    const pieces = base.dimension === "count" ? base.amount : base.amount / pieceMass;
    return info.dimension === "mass" ? grams / info.toBase : pieces / info.toBase;
  }

  // mass ↔ packet needs a packet mass (no universal packet size).
  if (
    (base.dimension === "mass" && info.dimension === "packet") ||
    (base.dimension === "packet" && info.dimension === "mass")
  ) {
    const packetMass = conv.gramsPerPacket;
    if (!packetMass || !Number.isFinite(packetMass) || packetMass <= 0) return null;
    const grams = base.dimension === "mass" ? base.amount : base.amount * packetMass;
    const packets = base.dimension === "packet" ? base.amount : base.amount / packetMass;
    return info.dimension === "mass" ? grams / info.toBase : packets / info.toBase;
  }

  return null;
}

/** A human-friendly canonical unit for a base amount. */
export function displayUnit(base: BaseAmount): GroceryUnit {
  if (base.dimension === "mass") return base.amount >= 1000 ? "kg" : "g";
  if (base.dimension === "volume") return base.amount >= 1000 ? "l" : "ml";
  if (base.dimension === "count") return "piece";
  return "packet";
}

/** Round-trip a base amount into a readable quantity. */
export function presentBase(base: BaseAmount): Quantity {
  const unit = displayUnit(base);
  const value = fromBase(base, unit) ?? base.amount;
  return { value: roundQty(value), unit };
}

export function roundQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

/** Add two quantities; null when they cannot be reconciled. */
export function addQuantities(
  a: Quantity,
  b: Quantity,
  conv: IngredientConversions = {},
): Quantity | null {
  const ab = toBase(a);
  const bb = toBase(b);
  if (!ab || !bb) return null;
  if (ab.dimension === bb.dimension) {
    return presentBase({ dimension: ab.dimension, amount: ab.amount + bb.amount });
  }
  // Try expressing b in a's dimension using evidence.
  const converted = fromBase(bb, a.unit, conv);
  if (converted === null) return null;
  return { value: roundQty(a.value + converted), unit: a.unit };
}

/** max(0, a - b) in a's dimension. Null when a conversion is required but missing. */
export function subtractQuantities(
  a: Quantity,
  b: Quantity,
  conv: IngredientConversions = {},
): Quantity | null {
  const ab = toBase(a);
  if (!ab) return null;
  const bInA = fromBase(toBase(b) ?? { dimension: ab.dimension, amount: NaN }, a.unit, conv);
  if (bInA === null || !Number.isFinite(bInA)) return null;
  return { value: roundQty(Math.max(0, a.value - bInA)), unit: a.unit };
}

// ── Money ────────────────────────────────────────────────────

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/** ₹1,234 or ₹1,234.50 — never a fake decimal for whole rupees. */
export function formatINR(paise: number): string {
  const value = paiseToRupees(Math.round(paise));
  const hasPaise = Math.round(paise) % 100 !== 0;
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Format a plain rupee figure from rupees (for estimate labels). */
export function formatRupees(rupees: number): string {
  return formatINR(rupeesToPaise(rupees));
}

export interface BudgetSummary {
  budgetPaise: number;
  confirmedPaise: number;
  plannedPaise: number;
  remainingPaise: number;
  overspendPaise: number;
  usedFraction: number;
}

/**
 * remaining = budget − confirmed spending − remaining purchases.
 * Overspending is reported as a positive number, never a negative remainder.
 */
export function budgetSummary(input: {
  budgetPaise: number;
  confirmedPaise?: number;
  plannedPaise?: number;
}): BudgetSummary {
  const budget = Math.max(0, Math.round(input.budgetPaise));
  const confirmed = Math.max(0, Math.round(input.confirmedPaise ?? 0));
  const planned = Math.max(0, Math.round(input.plannedPaise ?? 0));
  const remaining = budget - confirmed - planned;
  return {
    budgetPaise: budget,
    confirmedPaise: confirmed,
    plannedPaise: planned,
    remainingPaise: remaining,
    overspendPaise: Math.max(0, -remaining),
    usedFraction: budget > 0 ? Math.min(1, (confirmed + planned) / budget) : 0,
  };
}

/**
 * Cost of a quantity at a unit price. Returns null (unpriced) when the
 * quantity and price use incompatible dimensions without evidence.
 */
export function costOf(
  q: Quantity,
  price: UnitPrice,
  conv: IngredientConversions = {},
): number | null {
  const base = toBase(q);
  if (!base) return null;
  if (!Number.isFinite(price.paise) || price.paise < 0) return null;
  const inPriceUnit = fromBase(base, price.unit, conv);
  if (inPriceUnit === null || !Number.isFinite(inPriceUnit)) return null;
  return Math.round(inPriceUnit * price.paise);
}

/** Price per base unit, for comparing pack options. */
export function pricePerBase(price: UnitPrice, _conv: IngredientConversions = {}): number | null {
  const one: Quantity = { value: 1, unit: price.unit };
  const base = toBase(one);
  if (!base) return null;
  // One price-unit = base.amount base units.
  return price.paise / base.amount;
}

export function describeQuantity(q: Quantity): string {
  const info = UNIT_INFO[q.unit];
  const value = roundQty(q.value);
  if (info.dimension === "count") {
    return `${value} ${value === 1 ? info.label : info.plural}`;
  }
  return `${value} ${info.label}`;
}
