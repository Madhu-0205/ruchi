// ─────────────────────────────────────────────────────────────
// RUCHI — pantry inventory model
// ─────────────────────────────────────────────────────────────
// Pure, deterministic helpers over pantry items. The store layers
// persistence and idempotency on top; every rule that decides a
// quantity, an alert or a deduction lives here and is unit tested.

import type { KitchenItem } from "@/lib/types";
import { INGREDIENTS } from "@/lib/data/ingredients";
import type { Quantity } from "./units";
import { addQuantities, roundQty, subtractQuantities, type GroceryUnit } from "./units";
import { conversionsFor } from "./grocery";

export type PantryCategory =
  | "rice-grains"
  | "dal-pulses"
  | "vegetables"
  | "fruits"
  | "dairy"
  | "eggs"
  | "meat"
  | "oils"
  | "spices"
  | "flour"
  | "packaged"
  | "beverages"
  | "household";

export const PANTRY_CATEGORIES: { id: PantryCategory; label: string }[] = [
  { id: "rice-grains", label: "Rice & grains" },
  { id: "dal-pulses", label: "Dals & pulses" },
  { id: "vegetables", label: "Vegetables" },
  { id: "fruits", label: "Fruits" },
  { id: "dairy", label: "Dairy" },
  { id: "eggs", label: "Eggs" },
  { id: "meat", label: "Meat & fish" },
  { id: "oils", label: "Oils & ghee" },
  { id: "spices", label: "Spices" },
  { id: "flour", label: "Flour" },
  { id: "packaged", label: "Packaged food" },
  { id: "beverages", label: "Beverages" },
  { id: "household", label: "Household essentials" },
];

export type StorageLocation = "pantry" | "fridge" | "freezer";

export const STORAGE_LABELS: Record<StorageLocation, string> = {
  pantry: "Pantry shelf",
  fridge: "Fridge",
  freezer: "Freezer",
};

export interface PantryItem {
  id: string;
  ingredientId: string;
  name: string;
  /** null = present but quantity unknown (legacy quick-add) */
  quantity: number | null;
  unit: GroceryUnit;
  category: PantryCategory;
  purchaseDate?: number;
  expiryDate?: number;
  /** integer paise paid for the recorded quantity */
  pricePaise?: number;
  /** minimum stock level in the same unit */
  minStock?: number;
  storage: StorageLocation;
  notes?: string;
  updatedAt: number;
}

export interface InventoryTransaction {
  id: string;
  itemId: string;
  ingredientId: string;
  kind: "add" | "consume" | "purchase" | "adjust";
  /** signed, in the item's unit; null when the quantity is unknown */
  delta: number | null;
  at: number;
  /** Idempotency key for this domain event (cook id, purchase id). */
  key?: string;
  note?: string;
}

const INGREDIENT_CATEGORY_MAP: Record<string, PantryCategory> = {
  grain: "rice-grains",
  vegetable: "vegetables",
  dairy: "dairy",
  spice: "spices",
  fat: "oils",
  protein: "meat",
  condiment: "packaged",
  pantry: "packaged",
};

export function pantryCategoryFor(ingredientId: string): PantryCategory {
  const ing = INGREDIENTS.find((i) => i.id === ingredientId);
  if (!ing) return "household";
  if (ingredientId === "egg") return "eggs";
  if (ingredientId.includes("atta") || ingredientId.includes("flour")) return "flour";
  if (ingredientId.includes("tea") || ingredientId.includes("coffee")) return "beverages";
  return INGREDIENT_CATEGORY_MAP[ing.category] ?? "packaged";
}

export function pantryNameFor(ingredientId: string, fallback?: string): string {
  return INGREDIENTS.find((i) => i.id === ingredientId)?.name ?? fallback ?? ingredientId;
}

/**
 * Existing quick-add kitchen entries migrate as quantity-unknown records.
 * Nothing is invented: presence is preserved, quantity is explicitly null.
 */
export function migrateKitchenItems(items: readonly KitchenItem[], now = Date.now()): PantryItem[] {
  return items.map((item) => ({
    id: `pantry-${item.ingredientId}`,
    ingredientId: item.ingredientId,
    name: pantryNameFor(item.ingredientId),
    quantity: null,
    unit: "g",
    category: pantryCategoryFor(item.ingredientId),
    expiryDate: item.expiresAt,
    storage: "pantry",
    updatedAt: item.addedAt || now,
    notes: "Added before quantities were tracked — confirm when you next shop.",
  }));
}

export type ExpiryStatus = "none" | "ok" | "soon" | "today" | "expired";

export function expiryStatus(expiryDate: number | undefined, now = Date.now()): ExpiryStatus {
  if (!expiryDate) return "none";
  const days = Math.ceil((expiryDate - now) / 86_400_000);
  if (days < 0) return "expired";
  if (days === 0) return "today";
  if (days <= 3) return "soon";
  return "ok";
}

export function expiryCopy(status: ExpiryStatus, expiryDate?: number, now = Date.now()): string | null {
  if (status === "none" || !expiryDate) return null;
  const days = Math.ceil((expiryDate - now) / 86_400_000);
  if (status === "expired") return `Expired ${Math.abs(days)}d ago`;
  if (status === "today") return "Expires today";
  if (status === "soon") return `${days}d left`;
  return `Expires in ${days}d`;
}

export function isLowStock(item: PantryItem): boolean {
  if (item.quantity === null || item.minStock === undefined) return false;
  return item.quantity <= item.minStock;
}

export function isOutOfStock(item: PantryItem): boolean {
  return item.quantity !== null && item.quantity <= 0;
}

/**
 * Reconcile the legacy presence list (KitchenItem ids) with pantry lines.
 * A pantry ingredient counts as present unless every one of its lines is
 * out of stock (quantity 0). Ingredient ids with no pantry line keep the
 * legacy presence they already had.
 */
export function legacyPresenceSync(
  pantry: readonly PantryItem[],
  legacyIds: readonly string[],
): { add: string[]; remove: string[] } {
  const legacy = new Set(legacyIds);
  const presentById = new Map<string, boolean>();
  for (const item of pantry) {
    presentById.set(
      item.ingredientId,
      (presentById.get(item.ingredientId) ?? false) || !isOutOfStock(item),
    );
  }
  const add: string[] = [];
  const remove: string[] = [];
  for (const [id, present] of presentById) {
    if (present && !legacy.has(id)) add.push(id);
    if (!present && legacy.has(id)) remove.push(id);
  }
  return { add, remove };
}

/** Edible quantity in the item's own unit; null when unknown. */
export function usableQuantity(item: PantryItem): Quantity | null {
  if (item.quantity === null) return null;
  return { value: Math.max(0, item.quantity), unit: item.unit };
}

export function pantryValuePaise(items: readonly PantryItem[]): number {
  return items.reduce((sum, i) => sum + (i.pricePaise ?? 0), 0);
}

export interface PantryDeduction {
  itemId: string;
  ingredientId: string;
  requested: Quantity;
  deducted: Quantity | null;
  partial: boolean;
  quantityUnknown: boolean;
}

/**
 * Deduct a recipe's requirements exactly once (the caller supplies a key
 * that has already been checked for idempotency). Unknown quantities are
 * left unknown; they are never turned into a fabricated zero.
 */
export function deductRequirements(
  items: readonly PantryItem[],
  requirements: readonly { ingredientId: string; quantity: Quantity }[],
  now = Date.now(),
): { items: PantryItem[]; deductions: PantryDeduction[] } {
  const next = items.map((i) => ({ ...i }));
  const deductions: PantryDeduction[] = [];

  for (const req of requirements) {
    const item = next.find((i) => i.ingredientId === req.ingredientId);
    if (!item) continue;
    const conv = conversionsFor(req.ingredientId);
    if (item.quantity === null) {
      deductions.push({
        itemId: item.id,
        ingredientId: item.ingredientId,
        requested: req.quantity,
        deducted: null,
        partial: false,
        quantityUnknown: true,
      });
      item.updatedAt = now;
      continue;
    }
    const remaining = subtractQuantities({ value: item.quantity, unit: item.unit }, req.quantity, conv);
    if (!remaining) {
      // Incompatible units without evidence: do not guess a conversion.
      deductions.push({
        itemId: item.id,
        ingredientId: item.ingredientId,
        requested: req.quantity,
        deducted: null,
        partial: true,
        quantityUnknown: false,
      });
      continue;
    }
    const deductedValue = roundQty(Math.max(0, item.quantity - remaining.value));
    item.quantity = roundQty(remaining.value);
    item.updatedAt = now;
    deductions.push({
      itemId: item.id,
      ingredientId: item.ingredientId,
      requested: req.quantity,
      deducted: { value: deductedValue, unit: item.unit },
      partial: remaining.value <= 0 && req.quantity.value > 0,
      quantityUnknown: false,
    });
  }

  return { items: next, deductions };
}

/**
 * Apply a recipe's consumption exactly once. The caller supplies a stable
 * key (cook session id + recipe); a repeated call with the same key is a
 * no-op, so a reload or a double-tap can never deduct twice.
 */
export function consumeOnce(
  state: { items: readonly PantryItem[]; appliedKeys: readonly string[] },
  requirements: readonly { ingredientId: string; quantity: Quantity }[],
  key: string,
  now = Date.now(),
): {
  applied: boolean;
  items: PantryItem[];
  appliedKeys: string[];
  deductions: PantryDeduction[];
} {
  if (!key || state.appliedKeys.includes(key)) {
    return {
      applied: false,
      items: [...state.items],
      appliedKeys: [...state.appliedKeys],
      deductions: [],
    };
  }
  const result = deductRequirements(state.items, requirements, now);
  return {
    applied: true,
    items: result.items,
    appliedKeys: [...state.appliedKeys, key].slice(-500),
    deductions: result.deductions,
  };
}

/** Add a purchase quantity to the matching pantry item, creating it if needed. */
export function addPurchase(
  items: readonly PantryItem[],
  input: {
    ingredientId: string;
    name?: string;
    quantity: number;
    unit: GroceryUnit;
    pricePaise?: number;
    expiryDate?: number;
    storage?: StorageLocation;
    now?: number;
  },
): PantryItem[] {
  const now = input.now ?? Date.now();
  const existing = items.find((i) => i.ingredientId === input.ingredientId);
  if (!existing) {
    return [
      ...items,
      {
        id: `pantry-${input.ingredientId}`,
        ingredientId: input.ingredientId,
        name: input.name ?? pantryNameFor(input.ingredientId),
        quantity: input.quantity,
        unit: input.unit,
        category: pantryCategoryFor(input.ingredientId),
        purchaseDate: now,
        ...(input.expiryDate ? { expiryDate: input.expiryDate } : {}),
        ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
        storage: input.storage ?? "pantry",
        updatedAt: now,
      },
    ];
  }
  const conv = conversionsFor(input.ingredientId);
  const combined =
    existing.quantity === null
      ? { value: input.quantity, unit: input.unit }
      : addQuantities(
          { value: existing.quantity, unit: existing.unit },
          { value: input.quantity, unit: input.unit },
          conv,
        );
  return items.map((i) =>
    i.id === existing.id
      ? {
          ...i,
          quantity: combined ? combined.value : i.quantity,
          unit: combined ? combined.unit : i.unit,
          pricePaise:
            input.pricePaise !== undefined
              ? (i.pricePaise ?? 0) + input.pricePaise
              : i.pricePaise,
          purchaseDate: now,
          updatedAt: now,
          ...(input.expiryDate ? { expiryDate: input.expiryDate } : {}),
        }
      : i,
  );
}

// ── meal-plan nutrition / stock helpers ─────────────────────

export function stockRecord(items: readonly PantryItem[]): Record<string, Quantity | null> {
  const record: Record<string, Quantity | null> = {};
  for (const item of items) {
    record[item.ingredientId] = item.quantity === null ? null : { value: item.quantity, unit: item.unit };
  }
  return record;
}

/** Count ingredients that are present but whose quantity is unrecorded. */
export function unknownQuantityCount(items: readonly PantryItem[]): number {
  return items.filter((i) => i.quantity === null).length;
}
