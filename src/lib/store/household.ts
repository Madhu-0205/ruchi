"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — household store
// ─────────────────────────────────────────────────────────────
// Pantry quantities, purchases, grocery lists, meal plans, budget and
// expenses. Deliberately separate from the identity/kitchen store:
//
//  • `useRuchi` owns identity, preferences, cooking history and sync.
//  • `useHousehold` owns the household ledger (durable, local-first).
//
// Everything that must not double-apply is keyed:
//   purchases   → `purchase:<id>`
//   consumption → `cook:<session>:<recipe>`
// and the applied keys are persisted alongside the data. A reload, a
// retry or a double-tap therefore cannot deduct stock twice.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { KitchenItem } from "@/lib/types";
import type { GroceryUnit, Quantity } from "@/lib/household/units";
import { roundQty } from "@/lib/household/units";
import {
  addPurchase,
  consumeOnce,
  migrateKitchenItems,
  type InventoryTransaction,
  type PantryCategory,
  type PantryItem,
  type StorageLocation,
} from "@/lib/household/pantry";
import type { BillDiscount } from "@/lib/household/grocery";
import {
  queueForActiveOwner,
  setActiveHouseholdOwner,
  type MergedHousehold,
} from "@/lib/household/sync";

export const HOUSEHOLD_STORAGE_BASE = "ruchi-household-v1";

/** Guest data keeps the original key, so existing device data is preserved. */
export function householdStorageKey(ownerKey: string | null): string {
  return ownerKey ? `${HOUSEHOLD_STORAGE_BASE}:${ownerKey}` : HOUSEHOLD_STORAGE_BASE;
}

export type MealSlot = "breakfast" | "lunch" | "snacks" | "dinner";
export const MEAL_SLOTS: MealSlot[] = ["breakfast", "lunch", "snacks", "dinner"];

export type PlanEntryKind = "recipe" | "leftover" | "outside";

export interface MealPlanEntry {
  id: string;
  /** local calendar date, YYYY-MM-DD */
  date: string;
  slot: MealSlot;
  kind: PlanEntryKind;
  recipeId?: string;
  label: string;
  servings: number;
  guests: number;
  /** locked meals survive "regenerate day" */
  locked?: boolean;
  createdAt: number;
}

export interface GroceryListEntry {
  id: string;
  ingredientId?: string;
  name: string;
  quantity: number;
  unit: GroceryUnit;
  unitPricePaise?: number;
  packSize?: number;
  packPricePaise?: number;
  discount?: BillDiscount;
  checked?: boolean;
  category?: string;
}

export interface SavedGroceryList {
  id: string;
  name: string;
  mode: "quick" | "household" | "plan";
  createdAt: number;
  updatedAt: number;
  items: GroceryListEntry[];
  /** last computed total, null when anything is unpriced */
  totalPaise: number | null;
  people?: number;
  days?: number;
}

export interface PurchaseRecord {
  id: string;
  listId?: string;
  at: number;
  totalPaise: number;
  itemCount: number;
  note?: string;
}

export type ExpenseCategory = "groceries" | "eating-out" | "other";

export interface ExpenseRecord {
  id: string;
  at: number;
  amountPaise: number;
  category: ExpenseCategory;
  note?: string;
  key?: string;
}

export interface HouseholdPrefs {
  householdSize: number;
  monthlyBudgetPaise: number;
  language: "en" | "te" | "mixed";
  spice: "mild" | "medium" | "hot";
  dislikes: string[];
  mealsAtHomePerWeek: number;
}

export const DEFAULT_HOUSEHOLD_PREFS: HouseholdPrefs = {
  householdSize: 2,
  monthlyBudgetPaise: 800000,
  language: "en",
  spice: "medium",
  dislikes: [],
  mealsAtHomePerWeek: 14,
};

export interface PriceRecord {
  paise: number;
  unit: GroceryUnit;
  updatedAt: number;
}

interface HouseholdState {
  pantry: PantryItem[];
  /** Last price the household actually recorded, per ingredient. */
  prices: Record<string, PriceRecord>;
  transactions: InventoryTransaction[];
  appliedKeys: string[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  groceryLists: SavedGroceryList[];
  mealPlans: MealPlanEntry[];
  savedRecipes: string[];
  prefs: HouseholdPrefs;
  /** true once the legacy kitchen presence has been folded in */
  kitchenMigrated: boolean;
  hydrated: boolean;

  hydrate: () => void;
  /** Replace the ledger with a merged server snapshot (owner switch). */
  applySnapshot: (snapshot: MergedHousehold) => void;
  migrateKitchen: (items: readonly KitchenItem[]) => void;

  addPantryItem: (input: {
    ingredientId: string;
    name?: string;
    quantity?: number | null;
    unit?: GroceryUnit;
    category?: PantryCategory;
    storage?: StorageLocation;
    expiryDate?: number;
    pricePaise?: number;
    minStock?: number;
    notes?: string;
  }) => void;
  updatePantryItem: (id: string, patch: Partial<PantryItem>) => void;
  removePantryItem: (id: string) => void;
  setPantryQuantity: (id: string, quantity: number | null) => void;
  undoLastTransaction: () => void;

  recordPurchase: (input: {
    key: string;
    items: {
      ingredientId: string;
      name?: string;
      quantity: number;
      unit: GroceryUnit;
      pricePaise?: number;
      expiryDate?: number;
      storage?: StorageLocation;
    }[];
    totalPaise: number;
    listId?: string;
    note?: string;
  }) => boolean;

  recordConsumption: (input: {
    key: string;
    requirements: { ingredientId: string; quantity: Quantity }[];
    note?: string;
  }) => boolean;

  recordExpense: (input: {
    amountPaise: number;
    category: ExpenseCategory;
    note?: string;
    key?: string;
    at?: number;
  }) => void;

  toggleSavedRecipe: (recipeId: string) => void;
  isSaved: (recipeId: string) => boolean;

  saveGroceryList: (input: {
    id?: string;
    name: string;
    mode: SavedGroceryList["mode"];
    items: GroceryListEntry[];
    totalPaise: number | null;
    people?: number;
    days?: number;
  }) => string;
  deleteGroceryList: (id: string) => void;
  duplicateGroceryList: (id: string) => string | null;

  addMealPlanEntry: (entry: Omit<MealPlanEntry, "id" | "createdAt"> & { id?: string }) => string;
  updateMealPlanEntry: (id: string, patch: Partial<MealPlanEntry>) => void;
  removeMealPlanEntry: (id: string) => void;
  clearMealPlanRange: (dates: readonly string[], keepLocked?: boolean) => void;
  addMealPlanEntries: (entries: Omit<MealPlanEntry, "id" | "createdAt">[]) => void;

  setBudget: (monthlyBudgetPaise: number) => void;
  setPrefs: (patch: Partial<HouseholdPrefs>) => void;
  setPrice: (ingredientId: string, paise: number, unit: GroceryUnit) => void;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const useHousehold = create<HouseholdState>()(
  persist(
    (set, get) => ({
      pantry: [],
      prices: {},
      transactions: [],
      appliedKeys: [],
      purchases: [],
      expenses: [],
      groceryLists: [],
      mealPlans: [],
      savedRecipes: [],
      prefs: DEFAULT_HOUSEHOLD_PREFS,
      kitchenMigrated: false,
      hydrated: false,

      hydrate: () => set({ hydrated: true }),

      applySnapshot: (snapshot) =>
        set({
          pantry: snapshot.pantry,
          purchases: snapshot.purchases,
          expenses: snapshot.expenses,
          groceryLists: snapshot.groceryLists,
          mealPlans: snapshot.mealPlans,
          prices: snapshot.prices,
          prefs: snapshot.prefs,
        }),

      migrateKitchen: (items) => {
        const state = get();
        const existing = new Set(state.pantry.map((p) => p.ingredientId));
        const missing = items.filter((i) => !existing.has(i.ingredientId));
        const migrated = migrateKitchenItems(missing);
        set({
          pantry: [...state.pantry, ...migrated],
          kitchenMigrated: true,
        });
      },

      addPantryItem: (input) => {
        const now = Date.now();
        const existing = get().pantry.find((p) => p.ingredientId === input.ingredientId);
        if (existing) {
          set((s) => ({
            pantry: s.pantry.map((p) =>
              p.id === existing.id
                ? {
                    ...p,
                    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
                    ...(input.unit ? { unit: input.unit } : {}),
                    ...(input.expiryDate !== undefined ? { expiryDate: input.expiryDate } : {}),
                    ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
                    ...(input.minStock !== undefined ? { minStock: input.minStock } : {}),
                    ...(input.notes !== undefined ? { notes: input.notes } : {}),
                    updatedAt: now,
                  }
                : p,
            ),
          }));
          const updated = get().pantry.find((p) => p.ingredientId === input.ingredientId);
          if (updated) queueForActiveOwner({ kind: "pantry-upsert", item: updated });
          return;
        }
        const item: PantryItem = {
          id: uid("pantry"),
          ingredientId: input.ingredientId,
          name: input.name ?? input.ingredientId,
          quantity: input.quantity ?? null,
          unit: input.unit ?? "g",
          category: input.category ?? "packaged",
          storage: input.storage ?? "pantry",
          updatedAt: now,
          ...(input.expiryDate ? { expiryDate: input.expiryDate } : {}),
          ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
          ...(input.minStock !== undefined ? { minStock: input.minStock } : {}),
          ...(input.notes ? { notes: input.notes } : {}),
        };
        const transaction: InventoryTransaction = {
          id: uid("t"),
          itemId: item.id,
          ingredientId: item.ingredientId,
          kind: "add",
          delta: item.quantity,
          at: now,
        };
        set((s) => ({
          pantry: [...s.pantry, item],
          transactions: [transaction, ...s.transactions].slice(0, 300),
        }));
        queueForActiveOwner({ kind: "pantry-upsert", item });
      },

      updatePantryItem: (id, patch) => {
        set((s) => ({
          pantry: s.pantry.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)),
        }));
        const updated = get().pantry.find((p) => p.id === id);
        if (updated) queueForActiveOwner({ kind: "pantry-upsert", item: updated });
      },

      removePantryItem: (id) => {
        const item = get().pantry.find((p) => p.id === id);
        set((s) => ({ pantry: s.pantry.filter((p) => p.id !== id) }));
        if (item) {
          queueForActiveOwner({
            kind: "pantry-delete",
            ingredientId: item.ingredientId,
            at: Date.now(),
          });
        }
      },

      setPantryQuantity: (id, quantity) => {
        const now = Date.now();
        const item = get().pantry.find((p) => p.id === id);
        if (!item) return;
        const previous = item.quantity;
        set((s) => ({
          pantry: s.pantry.map((p) => (p.id === id ? { ...p, quantity, updatedAt: now } : p)),
          transactions: [
            {
              id: uid("t"),
              itemId: id,
              ingredientId: item.ingredientId,
              kind: "adjust" as const,
              delta: quantity === null || previous === null ? null : roundQty(quantity - previous),
              at: now,
              note: "Manual adjustment",
            },
            ...s.transactions,
          ].slice(0, 300),
        }));
        const updated = get().pantry.find((p) => p.id === id);
        if (updated) queueForActiveOwner({ kind: "pantry-upsert", item: updated });
      },

      undoLastTransaction: () => {
        const [last, ...rest] = get().transactions;
        if (!last || last.kind === "consume") return;
        const delta = last.delta;
        if (delta === null) {
          set({ transactions: rest });
          return;
        }
        set((s) => ({
          pantry: s.pantry.map((p) =>
            p.id === last.itemId && p.quantity !== null
              ? { ...p, quantity: roundQty(Math.max(0, p.quantity - delta)), updatedAt: Date.now() }
              : p,
          ),
          transactions: rest,
        }));
      },

      recordPurchase: ({ key, items, totalPaise, listId, note }) => {
        const state = get();
        if (state.appliedKeys.includes(key)) return false;
        let pantry = [...state.pantry];
        const transactions: InventoryTransaction[] = [];
        const prices = { ...state.prices };
        const now = Date.now();
        for (const item of items) {
          pantry = addPurchase(pantry, { ...item, now });
          if (typeof item.pricePaise === "number" && item.quantity > 0) {
            prices[item.ingredientId] = {
              paise: Math.round(item.pricePaise / item.quantity),
              unit: item.unit,
              updatedAt: now,
            };
          }
          const stored = pantry.find((p) => p.ingredientId === item.ingredientId);
          transactions.push({
            id: uid("t"),
            itemId: stored?.id ?? item.ingredientId,
            ingredientId: item.ingredientId,
            kind: "purchase",
            delta: item.quantity,
            at: now,
            key,
            note,
          });
        }
        set((s) => ({
          pantry,
          prices,
          appliedKeys: [...s.appliedKeys, key].slice(-500),
          transactions: [...transactions, ...s.transactions].slice(0, 300),
          purchases: [
            {
              id: key,
              at: now,
              totalPaise,
              itemCount: items.length,
              ...(listId ? { listId } : {}),
              ...(note ? { note } : {}),
            },
            ...s.purchases,
          ].slice(0, 200),
          expenses: [
            {
              id: uid("exp"),
              at: now,
              amountPaise: totalPaise,
              category: "groceries" as const,
              note: note ?? "Grocery purchase",
              key,
            },
            ...s.expenses,
          ].slice(0, 500),
        }));
        // One stable op: purchase row + expense + stock increase. The server
        // applies all three in one transaction, so a retry cannot double-count.
        queueForActiveOwner({
          kind: "purchase",
          key,
          items: items.map((item) => ({
            ingredientId: item.ingredientId,
            ...(item.name ? { name: item.name } : {}),
            quantity: item.quantity,
            unit: item.unit,
            ...(item.pricePaise !== undefined ? { pricePaise: item.pricePaise } : {}),
          })),
          totalPaise,
          ...(note ? { note } : {}),
          at: now,
        });
        return true;
      },

      recordConsumption: ({ key, requirements, note }) => {
        const state = get();
        const result = consumeOnce(
          { items: state.pantry, appliedKeys: state.appliedKeys },
          requirements,
          key,
        );
        if (!result.applied) return false;
        const now = Date.now();
        set((s) => ({
          pantry: result.items,
          appliedKeys: result.appliedKeys,
          transactions: [
            ...result.deductions.map((d) => ({
              id: uid("t"),
              itemId: d.itemId,
              ingredientId: d.ingredientId,
              kind: "consume" as const,
              delta: d.deducted ? -d.deducted.value : null,
              at: now,
              key,
              note,
            })),
            ...s.transactions,
          ].slice(0, 300),
        }));
        // Only a deduction that actually removed stock is a signed server
        // change. An unknown quantity or an unconvertible unit is never
        // invented as a number: nothing is queued for it.
        const deducted = result.deductions
          .filter((d) => d.deducted !== null && d.deducted.value > 0)
          .map((d) => ({
            ingredientId: d.ingredientId,
            quantity: d.deducted!.value,
            unit: d.deducted!.unit,
          }));
        if (deducted.length > 0) {
          queueForActiveOwner({
            kind: "consumption",
            key,
            items: deducted,
            ...(note ? { note } : {}),
            at: now,
          });
        }
        return true;
      },

      recordExpense: ({ amountPaise, category, note, key, at }) => {
        if (!Number.isFinite(amountPaise) || amountPaise <= 0) return;
        if (key && get().expenses.some((e) => e.key === key)) return;
        const expense: ExpenseRecord = {
          id: uid("exp"),
          at: at ?? Date.now(),
          amountPaise: Math.round(amountPaise),
          category,
          ...(note ? { note } : {}),
          ...(key ? { key } : {}),
        };
        set((s) => ({ expenses: [expense, ...s.expenses].slice(0, 500) }));
        queueForActiveOwner({ kind: "expense", expense });
      },

      toggleSavedRecipe: (recipeId) =>
        set((s) => ({
          savedRecipes: s.savedRecipes.includes(recipeId)
            ? s.savedRecipes.filter((id) => id !== recipeId)
            : [...s.savedRecipes, recipeId],
        })),

      isSaved: (recipeId) => get().savedRecipes.includes(recipeId),

      saveGroceryList: ({ id, name, mode, items, totalPaise, people, days }) => {
        const now = Date.now();
        const list: SavedGroceryList = {
          id: id ?? uid("list"),
          name,
          mode,
          items,
          totalPaise,
          createdAt: now,
          updatedAt: now,
          ...(people !== undefined ? { people } : {}),
          ...(days !== undefined ? { days } : {}),
        };
        set((s) => ({
          groceryLists: [list, ...s.groceryLists.filter((l) => l.id !== list.id)].slice(0, 50),
        }));
        queueForActiveOwner({ kind: "grocery-list", list });
        return list.id;
      },

      deleteGroceryList: (id) => {
        set((s) => ({ groceryLists: s.groceryLists.filter((l) => l.id !== id) }));
        queueForActiveOwner({ kind: "grocery-list-delete", listId: id, at: Date.now() });
      },

      duplicateGroceryList: (id) => {
        const source = get().groceryLists.find((l) => l.id === id);
        if (!source) return null;
        const now = Date.now();
        const copy: SavedGroceryList = {
          ...source,
          id: uid("list"),
          name: `${source.name} (copy)`,
          createdAt: now,
          updatedAt: now,
          items: source.items.map((i) => ({ ...i, id: uid("item") })),
        };
        set((s) => ({ groceryLists: [copy, ...s.groceryLists].slice(0, 50) }));
        queueForActiveOwner({ kind: "grocery-list", list: copy });
        return copy.id;
      },

      // (meal-plan queueing lives in the actions below, because the server
      // receives the plan as one snapshot rather than a per-row delta)

      addMealPlanEntry: (entry) => {
        const now = Date.now();
        const id = entry.id ?? uid("plan");
        // The server keeps one meal per (date, slot). A new entry for an
        // occupied slot replaces the old one locally and on the server.
        set((s) => ({
          mealPlans: [
            ...s.mealPlans.filter(
              (p) => p.id !== id && !(p.date === entry.date && p.slot === entry.slot),
            ),
            {
              ...entry,
              id,
              createdAt: now,
            },
          ],
        }));
        queuePlanSnapshot(get(), [entry.date]);
        return id;
      },

      addMealPlanEntries: (entries) => {
        set((s) => ({
          mealPlans: [
            ...s.mealPlans,
            ...entries.map((entry) => ({
              ...entry,
              id: uid("plan"),
              createdAt: Date.now(),
            })),
          ],
        }));
        queuePlanSnapshot(get(), [...new Set(entries.map((e) => e.date))]);
      },

      updateMealPlanEntry: (id, patch) => {
        const before = get().mealPlans.find((p) => p.id === id);
        set((s) => ({
          mealPlans: s.mealPlans.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        }));
        queuePlanSnapshot(get(), before ? [before.date] : []);
      },

      removeMealPlanEntry: (id) => {
        const before = get().mealPlans.find((p) => p.id === id);
        set((s) => ({ mealPlans: s.mealPlans.filter((p) => p.id !== id) }));
        queuePlanSnapshot(get(), before ? [before.date] : []);
      },

      clearMealPlanRange: (dates, keepLocked = true) => {
        set((s) => {
          const set_ = new Set(dates);
          return {
            mealPlans: s.mealPlans.filter(
              (p) => !set_.has(p.date) || (keepLocked && p.locked),
            ),
          };
        });
        // Dates with no surviving entry still need the snapshot: the server
        // deletes the covered rows by date, not only by the entries it sees.
        queuePlanSnapshot(get(), [...dates]);
      },

      setBudget: (monthlyBudgetPaise) => {
        set((s) => ({ prefs: { ...s.prefs, monthlyBudgetPaise: Math.max(0, monthlyBudgetPaise) } }));
        const prefs = get().prefs;
        queueForActiveOwner({
          kind: "budget",
          monthlyBudgetPaise: prefs.monthlyBudgetPaise,
          householdSize: prefs.householdSize,
          at: Date.now(),
        });
      },

      setPrefs: (patch) => {
        set((s) => ({ prefs: { ...s.prefs, ...patch } }));
        const prefs = get().prefs;
        queueForActiveOwner({
          kind: "budget",
          monthlyBudgetPaise: prefs.monthlyBudgetPaise,
          householdSize: prefs.householdSize,
          at: Date.now(),
        });
      },

      setPrice: (ingredientId, paise, unit) => {
        const at = Date.now();
        set((s) => ({
          prices: {
            ...s.prices,
            [ingredientId]: { paise: Math.max(0, Math.round(paise)), unit, updatedAt: at },
          },
        }));
        queueForActiveOwner({ kind: "price", ingredientId, paise, unit, at });
      },
    }),
    {
      name: "ruchi-household-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      onRehydrateStorage: () => (state) => {
        // Mark the ledger ready only after the persisted snapshot lands, so
        // legacy-kitchen migration never runs against a pre-hydration empty
        // pantry and then gets overwritten.
        state?.hydrate();
      },
      partialize: (state) => ({
        pantry: state.pantry,
        prices: state.prices,
        transactions: state.transactions,
        appliedKeys: state.appliedKeys,
        purchases: state.purchases,
        expenses: state.expenses,
        groceryLists: state.groceryLists,
        mealPlans: state.mealPlans,
        savedRecipes: state.savedRecipes,
        prefs: state.prefs,
        kitchenMigrated: state.kitchenMigrated,
      }),
    },
  ),
);

/** Queue the current plan as one snapshot for the server. */
function queuePlanSnapshot(
  state: HouseholdState,
  dates: string[],
): void {
  queueForActiveOwner({
    kind: "meal-plans",
    entries: state.mealPlans,
    dates: [...new Set(dates)],
  });
}

/**
 * Load the ledger for one owner.
 *
 * `null` is the device's own (guest) ledger and keeps the original storage
 * key, so every record written before owner scoping existed is preserved.
 * A signed-in owner gets a separate partition, so one account's pantry can
 * never appear under another account on a shared device.
 */
export async function hydrateHousehold(ownerKey: string | null = null): Promise<void> {
  const key = householdStorageKey(ownerKey);
  setActiveHouseholdOwner(ownerKey);
  const current = useHousehold.persist.getOptions().name;
  if (current !== key) {
    // Clearing the in-memory state persists it, and persist writes to the
    // CURRENT storage name. Switching the name first is what keeps one
    // owner's partition intact: the reset lands in the new partition (which
    // is then restored from its own saved copy, when it has one) instead of
    // overwriting the partition being left behind. Writing the reset to the
    // old name destroyed the guest ledger on the first sign-in, before the
    // user had chosen whether to import it.
    const saved = readRawPartition(key);
    useHousehold.persist.setOptions({ name: key });
    useHousehold.setState(useHousehold.getInitialState());
    if (saved !== null) restoreRawPartition(key, saved);
  }
  await useHousehold.persist.rehydrate();
  useHousehold.setState({ hydrated: true });
}

function readRawPartition(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function restoreRawPartition(key: string, saved: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, saved);
  } catch {
    // Storage full: the merge below still holds the in-memory rows, and the
    // next successful write retries persistence.
  }
}

export function currentHouseholdStorageName(): string {
  return useHousehold.persist.getOptions().name ?? HOUSEHOLD_STORAGE_BASE;
}
