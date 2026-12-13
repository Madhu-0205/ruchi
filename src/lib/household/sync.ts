// ─────────────────────────────────────────────────────────────
// RUCHI — household sync engine
// ─────────────────────────────────────────────────────────────
// Local-first. Every household edit lands in the store immediately and is
// then queued as one durable operation. An operation leaves the queue ONLY
// after the server acknowledges it, so a refresh, a crash or a lost network
// cannot turn a pending change into a silent loss.
//
// Exactly-once:
//   • every operation carries a stable id (purchase key, cook key,
//     ingredient id, list id) and a server-side idempotency key;
//   • the purchase function applies the purchase row, its expense and the
//     SIGNED stock increase in ONE database transaction, so a retry is a
//     no-op and two devices that were offline add both changes;
//   • a confirmed cooking deduction goes through its own function, keyed
//     once per (cook, ingredient), and only subtracts stock;
//   • an absolute pantry write ("set stock to what I measured") carries the
//     client timestamp and is rejected when the server holds a newer edit,
//     so it can never undo a newer purchase.
//
// Ownership:
//   • guest edits stay on the device and are never uploaded;
//   • the queue is keyed by owner, so one account's pending writes can
//     never be sent under another account's session.
//
// Pure helpers live here (queue, merge) so they are testable without a
// browser. The Supabase transport is the only I/O in the module.

import { getSupabase } from "@/lib/auth/supabase";
import type {
  ExpenseRecord,
  GroceryListEntry,
  HouseholdPrefs,
  MealPlanEntry,
  PriceRecord,
  PurchaseRecord,
  SavedGroceryList,
} from "@/lib/store/household";
import type { PantryItem } from "@/lib/household/pantry";
import type { GroceryUnit } from "@/lib/household/units";

// ── operation model ─────────────────────────────────────────

export interface PurchaseItemInput {
  ingredientId: string;
  name?: string;
  quantity: number;
  unit: GroceryUnit;
  pricePaise?: number;
}

export type ConsumptionItemInput = {
  ingredientId: string;
  quantity: number;
  unit: GroceryUnit;
};

export type HouseholdOpData =
  | {
      kind: "purchase";
      key: string;
      items: PurchaseItemInput[];
      totalPaise: number;
      note?: string;
      at: number;
    }
  | {
      /** Confirmed cooking deduction. Never an expense. */
      kind: "consumption";
      key: string;
      items: ConsumptionItemInput[];
      note?: string;
      at: number;
    }
  | { kind: "pantry-upsert"; item: PantryItem }
  | { kind: "pantry-delete"; ingredientId: string; at: number }
  | { kind: "meal-plans"; entries: MealPlanEntry[]; dates: string[] }
  | { kind: "grocery-list"; list: SavedGroceryList }
  | { kind: "grocery-list-delete"; listId: string; at: number }
  | { kind: "price"; ingredientId: string; paise: number; unit: GroceryUnit; at: number }
  | { kind: "expense"; expense: ExpenseRecord }
  | {
      kind: "budget";
      monthlyBudgetPaise: number;
      householdSize: number;
      at: number;
    };

export type HouseholdOp = HouseholdOpData & {
  /** Stable across retries. Two edits of the same record share this id. */
  opId: string;
  ownerKey: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
};

/** The queue identity of an edit: one pending op per record. */
export function opIdFor(data: HouseholdOpData): string {
  switch (data.kind) {
    case "purchase":
      return `purchase:${data.key}`;
    case "consumption":
      return `consume:${data.key}`;
    case "pantry-upsert":
      return `pantry:${data.item.ingredientId}`;
    case "pantry-delete":
      return `pantry:${data.ingredientId}`;
    case "meal-plans":
      return "meal-plans";
    case "grocery-list":
      return `list:${data.list.id}`;
    case "grocery-list-delete":
      return `list:${data.listId}`;
    case "price":
      return `price:${data.ingredientId}`;
    case "expense":
      return `expense:${data.expense.key ?? data.expense.id}`;
    case "budget":
      return "budget";
  }
}

export function makeOp(ownerKey: string, data: HouseholdOpData, now = Date.now()): HouseholdOp {
  return { ...data, opId: opIdFor(data), ownerKey, createdAt: now, attempts: 0 };
}

// ── durable queue ───────────────────────────────────────────

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const OUTBOX_PREFIX = "ruchi-household-outbox-v1:";

export function outboxKey(ownerKey: string): string {
  return `${OUTBOX_PREFIX}${ownerKey}`;
}

function browserStorage(): KeyValueStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readOutbox(
  ownerKey: string,
  storage: KeyValueStorage | null = browserStorage(),
): HouseholdOp[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(outboxKey(ownerKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (op): op is HouseholdOp =>
        !!op &&
        typeof op === "object" &&
        typeof (op as HouseholdOp).opId === "string" &&
        (op as HouseholdOp).ownerKey === ownerKey,
    );
  } catch {
    return [];
  }
}

function writeOutbox(
  ownerKey: string,
  ops: HouseholdOp[],
  storage: KeyValueStorage | null = browserStorage(),
): void {
  if (!storage) return;
  try {
    if (ops.length === 0) storage.removeItem(outboxKey(ownerKey));
    else storage.setItem(outboxKey(ownerKey), JSON.stringify(ops));
  } catch {
    // Storage full / private mode: the in-memory store still holds the data,
    // and the next successful write retries persistence.
  }
}

/** Add or replace the pending op for this record. Returns the next queue. */
export function enqueueOp(
  ownerKey: string,
  data: HouseholdOpData,
  storage: KeyValueStorage | null = browserStorage(),
  now = Date.now(),
): HouseholdOp[] {
  const op = makeOp(ownerKey, data, now);
  const ops = readOutbox(ownerKey, storage);
  return persistQueue(ownerKey, [...ops.filter((o) => o.opId !== op.opId), op], storage);
}

/** Drop one acknowledged op. The only removal path. */
export function acknowledgeOp(
  ownerKey: string,
  opId: string,
  storage: KeyValueStorage | null = browserStorage(),
): HouseholdOp[] {
  const ops = readOutbox(ownerKey, storage).filter((op) => op.opId !== opId);
  return persistQueue(ownerKey, ops, storage);
}

function persistQueue(
  ownerKey: string,
  ops: HouseholdOp[],
  storage: KeyValueStorage | null,
): HouseholdOp[] {
  writeOutbox(ownerKey, ops, storage);
  return ops;
}

export function recordFailure(
  ownerKey: string,
  opId: string,
  message: string,
  storage: KeyValueStorage | null = browserStorage(),
): HouseholdOp[] {
  return persistQueue(
    ownerKey,
    readOutbox(ownerKey, storage).map((op) =>
      op.opId === opId
        ? { ...op, attempts: op.attempts + 1, lastError: message.slice(0, 300) }
        : op,
    ),
    storage,
  );
}

// ── remote snapshot + merge ─────────────────────────────────

export interface RemoteGroceryList extends SavedGroceryList {
  deleted?: boolean;
}

export interface RemoteSnapshot {
  pantry: (PantryItem & { deletedAt?: number })[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  groceryLists: RemoteGroceryList[];
  mealPlans: MealPlanEntry[];
  prices: Record<string, PriceRecord>;
  budget: { monthlyBudgetPaise: number; householdSize: number; updatedAt: number } | null;
}

export interface LocalHouseholdSnapshot {
  pantry: PantryItem[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  groceryLists: SavedGroceryList[];
  mealPlans: MealPlanEntry[];
  prices: Record<string, PriceRecord>;
  prefs: HouseholdPrefs;
}

export interface MergedHousehold {
  pantry: PantryItem[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  groceryLists: SavedGroceryList[];
  mealPlans: MealPlanEntry[];
  prices: Record<string, PriceRecord>;
  prefs: HouseholdPrefs;
}

/**
 * Merge a server snapshot into the local ledger. Explicit rules:
 *   • pantry: newer `updatedAt` wins; a remote soft delete wins when it is
 *     newer, and a newer local edit revives the line;
 *   • purchases / expenses: union by id, newest first (server ids are the
 *     purchase key, so a retry cannot duplicate);
 *   • lists: newer `updatedAt` wins; a newer tombstone removes the list;
 *   • meal plans: the server snapshot is authoritative for the dates it
 *     covers; local entries outside those dates are kept;
 *   • budget / prices: newer timestamp wins.
 */
export function mergeHousehold(
  local: LocalHouseholdSnapshot,
  remote: RemoteSnapshot,
): MergedHousehold {
  const pantry = new Map<string, PantryItem>();
  for (const item of local.pantry) pantry.set(item.ingredientId, item);
  for (const item of remote.pantry) {
    const current = pantry.get(item.ingredientId);
    if (!current) {
      if (!item.deletedAt) pantry.set(item.ingredientId, stripDeleted(item));
      continue;
    }
    if ((item.updatedAt ?? 0) < current.updatedAt) continue;
    if (item.deletedAt) pantry.delete(item.ingredientId);
    else pantry.set(item.ingredientId, stripDeleted(item));
  }

  const purchases = mergeById(local.purchases, remote.purchases);
  const expenses = mergeExpenses(local.expenses, remote.expenses);

  const lists = new Map<string, SavedGroceryList>();
  for (const list of local.groceryLists) lists.set(list.id, list);
  for (const list of remote.groceryLists) {
    const current = lists.get(list.id);
    if (current && list.updatedAt < current.updatedAt) continue;
    if (list.deleted) lists.delete(list.id);
    else {
      const { deleted: _deleted, ...clean } = list;
      lists.set(list.id, clean);
    }
  }

  const covered = new Set(remote.mealPlans.map((p) => p.date));
  const plans = local.mealPlans.filter((p) => !covered.has(p.date));
  plans.push(...remote.mealPlans);

  const prices: Record<string, PriceRecord> = { ...local.prices };
  for (const [id, price] of Object.entries(remote.prices)) {
    const current = prices[id];
    if (!current || price.updatedAt >= current.updatedAt) prices[id] = price;
  }

  return {
    pantry: [...pantry.values()],
    purchases,
    expenses,
    groceryLists: [...lists.values()],
    mealPlans: dedupePlans(plans),
    prices,
    // The server budget is authoritative once the pending local op has been
    // flushed (the caller flushes before pulling). An absent server row keeps
    // the local values.
    prefs: remote.budget
      ? {
          ...local.prefs,
          monthlyBudgetPaise: remote.budget.monthlyBudgetPaise,
          householdSize: remote.budget.householdSize,
        }
      : local.prefs,
  };
}

function stripDeleted(item: PantryItem & { deletedAt?: number }): PantryItem {
  const { deletedAt: _deletedAt, ...clean } = item;
  return clean;
}

function mergeById<T extends { id: string; at: number }>(local: T[], remote: T[]): T[] {
  const byId = new Map<string, T>();
  for (const row of [...local, ...remote]) {
    if (!byId.has(row.id)) byId.set(row.id, row);
  }
  return [...byId.values()].sort((a, b) => b.at - a.at).slice(0, 500);
}

function mergeExpenses(local: ExpenseRecord[], remote: ExpenseRecord[]): ExpenseRecord[] {
  const seen = new Set<string>();
  const rows: ExpenseRecord[] = [];
  for (const row of [...local, ...remote].sort((a, b) => b.at - a.at)) {
    const identity = row.key ?? row.id;
    if (seen.has(identity)) continue;
    seen.add(identity);
    rows.push(row);
  }
  return rows.slice(0, 500);
}

function dedupePlans(entries: MealPlanEntry[]): MealPlanEntry[] {
  const bySlot = new Map<string, MealPlanEntry>();
  for (const entry of entries) bySlot.set(`${entry.date}|${entry.slot}`, entry);
  return [...bySlot.values()];
}

// ── transport ───────────────────────────────────────────────

export interface HouseholdTransport {
  push(op: HouseholdOp): Promise<void>;
  pull(): Promise<RemoteSnapshot>;
}

type SupabaseLike = NonNullable<ReturnType<typeof getSupabase>>;

/**
 * Supabase transport. Every mutation goes through a database function that
 * applies it atomically, so a duplicate call is safe. The transport does not
 * decide ownership: RLS compares `user_id` to `auth.uid()`.
 */
export function createSupabaseTransport(client: SupabaseLike): HouseholdTransport {
  return {
    async push(op) {
      switch (op.kind) {
        case "purchase": {
          const { error } = await client.rpc("apply_household_purchase", {
            p_idempotency_key: op.key,
            p_total_paise: Math.round(op.totalPaise),
            p_items: op.items.map((item) => ({
              ingredientId: item.ingredientId,
              name: item.name ?? item.ingredientId,
              quantity: item.quantity,
              unit: item.unit,
            })),
            p_note: op.note ?? null,
            p_at: new Date(op.at).toISOString(),
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "consumption": {
          const { error } = await client.rpc("apply_household_consumption", {
            p_idempotency_key: op.key,
            p_items: op.items.map((item) => ({
              ingredientId: item.ingredientId,
              quantity: item.quantity,
              unit: item.unit,
            })),
            p_note: op.note ?? null,
            p_at: new Date(op.at).toISOString(),
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "pantry-upsert": {
          const { error } = await client.rpc("apply_pantry_item", {
            p_ingredient_id: op.item.ingredientId,
            p_name: op.item.name,
            p_quantity: op.item.quantity,
            p_unit: op.item.unit,
            p_category: op.item.category,
            p_storage: op.item.storage,
            p_price_paise: op.item.pricePaise ?? null,
            p_min_stock: op.item.minStock ?? null,
            p_expiry_date: op.item.expiryDate
              ? new Date(op.item.expiryDate).toISOString().slice(0, 10)
              : null,
            p_updated_at: new Date(op.item.updatedAt).toISOString(),
            p_deleted_at: null,
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "pantry-delete": {
          const { error } = await client.rpc("apply_pantry_item", {
            p_ingredient_id: op.ingredientId,
            p_name: op.ingredientId,
            p_quantity: null,
            p_unit: "g",
            p_category: "packaged",
            p_storage: "pantry",
            p_price_paise: null,
            p_min_stock: null,
            p_expiry_date: null,
            p_updated_at: new Date(op.at).toISOString(),
            p_deleted_at: new Date(op.at).toISOString(),
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "meal-plans": {
          const { error } = await client.rpc("replace_household_meal_plans", {
            p_dates: op.dates.length > 0 ? op.dates : op.entries.map((entry) => entry.date),
            p_entries: op.entries.map((entry) => ({
              id: entry.id,
              date: entry.date,
              slot: entry.slot,
              kind: entry.kind,
              recipeId: entry.recipeId ?? null,
              label: entry.label,
              servings: entry.servings,
              guests: entry.guests,
              locked: entry.locked ?? false,
              createdAt: entry.createdAt,
            })),
          });
          // An empty snapshot is intentional only when the caller means to
          // clear the covered dates; the store sends the covered dates when
          // it clears a range, so an empty array with no dates is a no-op.
          if (error) throw new Error(error.message);
          return;
        }
        case "grocery-list": {
          const { error } = await client.rpc("apply_household_grocery_list", {
            p_client_id: op.list.id,
            p_name: op.list.name,
            p_mode: op.list.mode,
            p_total_paise: op.list.totalPaise,
            p_people: op.list.people ?? null,
            p_days: op.list.days ?? null,
            p_items: op.list.items,
            p_updated_at: new Date(op.list.updatedAt).toISOString(),
            p_deleted: false,
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "grocery-list-delete": {
          const { error } = await client.rpc("apply_household_grocery_list", {
            p_client_id: op.listId,
            p_name: "Deleted list",
            p_mode: "quick",
            p_total_paise: null,
            p_people: null,
            p_days: null,
            p_items: [],
            p_updated_at: new Date(op.at).toISOString(),
            p_deleted: true,
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "price": {
          const user = (await client.auth.getUser()).data.user;
          if (!user) throw new Error("not authenticated");
          const { error } = await client.from("ingredient_prices").upsert(
            {
              user_id: user.id,
              ingredient_id: op.ingredientId,
              paise: Math.max(0, Math.round(op.paise)),
              unit: op.unit,
              updated_at: new Date(op.at).toISOString(),
            },
            { onConflict: "user_id,ingredient_id" },
          );
          if (error) throw new Error(error.message);
          return;
        }
        case "expense": {
          const { error } = await client.rpc("apply_household_expense", {
            p_amount_paise: Math.round(op.expense.amountPaise),
            p_category: op.expense.category,
            p_note: op.expense.note ?? null,
            p_idempotency_key: op.expense.key ?? op.expense.id,
            p_at: new Date(op.expense.at).toISOString(),
          });
          if (error) throw new Error(error.message);
          return;
        }
        case "budget": {
          const user = (await client.auth.getUser()).data.user;
          if (!user) throw new Error("not authenticated");
          const { error } = await client.from("household_budgets").upsert(
            {
              user_id: user.id,
              monthly_budget_paise: Math.round(op.monthlyBudgetPaise),
              household_size: Math.max(1, Math.round(op.householdSize)),
              updated_at: new Date(op.at).toISOString(),
            },
            { onConflict: "user_id" },
          );
          if (error) throw new Error(error.message);
          return;
        }
      }
    },

    async pull() {
      const user = (await client.auth.getUser()).data.user;
      if (!user) throw new Error("not authenticated");
      const [pantry, purchases, expenses, lists, plans, budget, prices] = await Promise.all([
        client.from("pantry_items").select("*"),
        client.from("grocery_purchases").select("*").order("at", { ascending: false }).limit(200),
        client.from("expense_records").select("*").order("at", { ascending: false }).limit(500),
        client.from("grocery_lists").select("*"),
        client.from("meal_plan_entries").select("*"),
        client.from("household_budgets").select("*").eq("user_id", user.id).maybeSingle(),
        client.from("ingredient_prices").select("*"),
      ]);
      for (const result of [pantry, purchases, expenses, lists, plans, budget, prices]) {
        if (result.error) throw new Error(result.error.message);
      }

      return {
        pantry: ((pantry.data ?? []) as Record<string, unknown>[]).map(mapPantryRow),
        purchases: ((purchases.data ?? []) as Record<string, unknown>[]).map(mapPurchaseRow),
        expenses: ((expenses.data ?? []) as Record<string, unknown>[]).map(mapExpenseRow),
        groceryLists: ((lists.data ?? []) as Record<string, unknown>[]).map(mapListRow),
        mealPlans: ((plans.data ?? []) as Record<string, unknown>[]).map(mapPlanRow),
        prices: Object.fromEntries(
          ((prices.data ?? []) as Record<string, unknown>[]).map((row) => [
            String(row.ingredient_id),
            {
              paise: Number(row.paise ?? 0),
              unit: String(row.unit ?? "g") as GroceryUnit,
              updatedAt: new Date(row.updated_at as string).getTime(),
            },
          ]),
        ),
        budget: budget.data
          ? {
              monthlyBudgetPaise: Number((budget.data as Record<string, unknown>).monthly_budget_paise ?? 0),
              householdSize: Number((budget.data as Record<string, unknown>).household_size ?? 2),
              updatedAt: new Date((budget.data as Record<string, unknown>).updated_at as string).getTime(),
            }
          : null,
      };
    },
  };
}

function mapPantryRow(row: Record<string, unknown>): PantryItem & { deletedAt?: number } {
  return {
    id: `pantry-${String(row.ingredient_id)}`,
    ingredientId: String(row.ingredient_id),
    name: String(row.name ?? row.ingredient_id),
    quantity: row.quantity === null || row.quantity === undefined ? null : Number(row.quantity),
    unit: String(row.unit ?? "g") as GroceryUnit,
    category: String(row.category ?? "packaged") as PantryItem["category"],
    storage: String(row.storage ?? "pantry") as PantryItem["storage"],
    ...(row.price_paise !== null && row.price_paise !== undefined
      ? { pricePaise: Number(row.price_paise) }
      : {}),
    ...(row.min_stock !== null && row.min_stock !== undefined
      ? { minStock: Number(row.min_stock) }
      : {}),
    ...(row.expiry_date ? { expiryDate: new Date(row.expiry_date as string).getTime() } : {}),
    updatedAt: new Date(row.updated_at as string).getTime(),
    ...(row.deleted_at ? { deletedAt: new Date(row.deleted_at as string).getTime() } : {}),
  };
}

function mapPurchaseRow(row: Record<string, unknown>): PurchaseRecord {
  return {
    id: String(row.idempotency_key ?? row.id),
    at: new Date(row.at as string).getTime(),
    totalPaise: Number(row.total_paise ?? 0),
    itemCount: Number(row.item_count ?? 0),
    ...(row.note ? { note: String(row.note) } : {}),
  };
}

function mapExpenseRow(row: Record<string, unknown>): ExpenseRecord {
  return {
    id: String(row.id),
    at: new Date(row.at as string).getTime(),
    amountPaise: Number(row.amount_paise ?? 0),
    category: String(row.category ?? "groceries") as ExpenseRecord["category"],
    ...(row.note ? { note: String(row.note) } : {}),
    ...(row.idempotency_key ? { key: String(row.idempotency_key) } : {}),
  };
}

function mapListRow(row: Record<string, unknown>): RemoteGroceryList {
  return {
    id: String(row.client_id ?? row.id),
    name: String(row.name ?? "Shopping list"),
    mode: String(row.mode ?? "quick") as SavedGroceryList["mode"],
    createdAt: new Date(row.created_at as string).getTime(),
    updatedAt: new Date(row.updated_at as string).getTime(),
    items: Array.isArray(row.items) ? (row.items as GroceryListEntry[]) : [],
    totalPaise: row.total_paise === null || row.total_paise === undefined
      ? null
      : Number(row.total_paise),
    ...(row.people !== null && row.people !== undefined ? { people: Number(row.people) } : {}),
    ...(row.days !== null && row.days !== undefined ? { days: Number(row.days) } : {}),
    ...(row.deleted ? { deleted: true } : {}),
  };
}

function mapPlanRow(row: Record<string, unknown>): MealPlanEntry {
  return {
    id: String(row.client_id ?? row.id),
    date: String(row.plan_date).slice(0, 10),
    slot: String(row.slot) as MealPlanEntry["slot"],
    kind: String(row.kind ?? "recipe") as MealPlanEntry["kind"],
    ...(row.recipe_id ? { recipeId: String(row.recipe_id) } : {}),
    label: String(row.label ?? "Meal"),
    servings: Number(row.servings ?? 1),
    guests: Number(row.guests ?? 0),
    ...(row.locked ? { locked: true } : {}),
    createdAt: row.updated_at ? new Date(row.updated_at as string).getTime() : Date.now(),
  };
}

// ── flush + pull orchestration (storage-injected, testable) ──

export interface FlushResult {
  acknowledged: number;
  failed: number;
  pending: number;
  lastError?: string;
}

/**
 * Send pending ops in order. An op is removed only after `push` resolves;
 * a failure stops the run and stays queued for the next attempt.
 */
export async function flushOutbox(
  ownerKey: string,
  transport: HouseholdTransport,
  storage: KeyValueStorage | null = browserStorage(),
): Promise<FlushResult> {
  let ops = readOutbox(ownerKey, storage);
  let acknowledged = 0;
  let lastError: string | undefined;
  for (const op of ops) {
    try {
      await transport.push(op);
      ops = acknowledgeOp(ownerKey, op.opId, storage);
      acknowledged += 1;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "sync failed";
      recordFailure(ownerKey, op.opId, lastError, storage);
      break;
    }
  }
  return {
    acknowledged,
    failed: lastError ? 1 : 0,
    pending: readOutbox(ownerKey, storage).length,
    ...(lastError ? { lastError } : {}),
  };
}

/** Pull the account's rows. Throws when the transport is unavailable. */
export async function pullSnapshot(transport: HouseholdTransport): Promise<RemoteSnapshot> {
  return transport.pull();
}

// ── active owner + convenience queueing ─────────────────────
// The store calls `queueForActiveOwner` after every local mutation. A guest
// has no active owner, so nothing is queued and nothing is uploaded.

let activeOwnerKey: string | null = null;

export function setActiveHouseholdOwner(ownerKey: string | null): void {
  activeOwnerKey = ownerKey;
}

export function activeHouseholdOwner(): string | null {
  return activeOwnerKey;
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Send pending ops shortly after an edit. The write that matters is already
 * durable in the outbox; this only shortens the window before the server sees
 * it. A failure keeps the op queued for the next online event.
 */
function scheduleFlush(ownerKey: string): void {
  if (typeof window === "undefined") return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const transport = supabaseHouseholdTransport();
    if (transport) void flushOutbox(ownerKey, transport);
  }, 700);
}

export function queueForActiveOwner(data: HouseholdOpData): void {
  if (!activeOwnerKey) return;
  enqueueOp(activeOwnerKey, data);
  scheduleFlush(activeOwnerKey);
}

/** True when the module can reach a signed-in Supabase session. */
export function supabaseHouseholdTransport(): HouseholdTransport | null {
  const client = getSupabase();
  if (!client) return null;
  return createSupabaseTransport(client);
}
