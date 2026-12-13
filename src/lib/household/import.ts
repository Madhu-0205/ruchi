// ─────────────────────────────────────────────────────────────
// RUCHI — guest ledger ownership on a shared device
// ─────────────────────────────────────────────────────────────
// A device can hold a guest ledger (pantry, purchases, expenses, lists,
// plans) created before anyone signed in. When the first account signs
// in, RUCHI does NOT upload that ledger silently. It asks:
//
//   • import  → merge the guest rows into this account, then upload them;
//   • keep    → leave the guest ledger on the device, upload nothing.
//
// The decision is recorded once (`ruchi-household-claim-v1`), so:
//   • a second account on the same device never adopts the first
//     account's rows;
//   • a guest ledger declined by the first account is never offered to a
//     second account, and is never uploaded by either;
//   • an accepted import can be re-run safely: the copy is a merge keyed
//     by ingredient / purchase key / expense key, and the uploads are the
//     same idempotent operations, so a crash between the steps is
//     recoverable on the next launch.
//
// Pure functions over an injected storage, so the rules are testable
// without a browser.

import type { MergedHousehold } from "./sync";
import type { LocalHouseholdSnapshot } from "./sync";

export const CLAIM_KEY = "ruchi-household-claim-v1";
export const GUEST_STORAGE_KEY = "ruchi-household-v1";

export type GuestImportDecision = "import" | "keep";

export interface HouseholdClaim {
  /** The account that owns this device's original ledger. */
  owner: string;
  decision: GuestImportDecision;
  /** "pending" only while an accepted import has not finished queueing. */
  status: "pending" | "done";
  at: number;
}

export interface GuestLedgerSummary {
  pantryCount: number;
  purchaseCount: number;
  expenseCount: number;
  listCount: number;
  planCount: number;
  /** Total paise already spent in the guest ledger. */
  spentPaise: number;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Read a persisted household partition. Null when absent or unreadable. */
export function readPartition(
  storage: StorageLike | null,
  key: string,
): LocalHouseholdSnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: Partial<LocalHouseholdSnapshot> };
    const state = parsed.state;
    if (!state) return null;
    return {
      pantry: Array.isArray(state.pantry) ? state.pantry : [],
      purchases: Array.isArray(state.purchases) ? state.purchases : [],
      expenses: Array.isArray(state.expenses) ? state.expenses : [],
      groceryLists: Array.isArray(state.groceryLists) ? state.groceryLists : [],
      mealPlans: Array.isArray(state.mealPlans) ? state.mealPlans : [],
      prices: state.prices && typeof state.prices === "object" ? state.prices : {},
      prefs: state.prefs as LocalHouseholdSnapshot["prefs"],
    };
  } catch {
    return null;
  }
}

/**
 * The stored ownership decision. A legacy value (the bare owner key, from
 * the first synchronous-adoption build) is treated as "import" so those
 * devices keep the data they already adopted.
 */
export function readClaim(storage: StorageLike | null = browserStorage()): HouseholdClaim | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CLAIM_KEY);
    if (!raw) return null;
    if (!raw.startsWith("{")) {
      return { owner: raw, decision: "import", status: "done", at: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<HouseholdClaim>;
    if (!parsed || typeof parsed.owner !== "string" || !parsed.owner) return null;
    return {
      owner: parsed.owner,
      decision: parsed.decision === "keep" ? "keep" : "import",
      status: parsed.status === "pending" ? "pending" : "done",
      at: typeof parsed.at === "number" ? parsed.at : 0,
    };
  } catch {
    return null;
  }
}

export function writeClaim(storage: StorageLike | null, claim: HouseholdClaim): void {
  if (!storage) return;
  try {
    storage.setItem(CLAIM_KEY, JSON.stringify(claim));
  } catch {
    // private mode: the decision still holds for this session
  }
}

/** Count what a guest ledger holds, or null when there is nothing to offer. */
export function guestLedgerSummary(
  storage: StorageLike | null = browserStorage(),
): GuestLedgerSummary | null {
  const guest = readPartition(storage, GUEST_STORAGE_KEY);
  if (!guest) return null;
  const summary: GuestLedgerSummary = {
    pantryCount: guest.pantry.length,
    purchaseCount: guest.purchases.length,
    expenseCount: guest.expenses.length,
    listCount: guest.groceryLists.length,
    planCount: guest.mealPlans.length,
    spentPaise: guest.expenses.reduce((sum, row) => sum + (row.amountPaise ?? 0), 0),
  };
  const total =
    summary.pantryCount +
    summary.purchaseCount +
    summary.expenseCount +
    summary.listCount +
    summary.planCount;
  return total > 0 ? summary : null;
}

/**
 * Merge the guest ledger into the account's ledger.
 *
 * The account always wins a tie: an imported row replaces an account row
 * only when its own timestamp is strictly newer. A purchase or an expense
 * is identified by its idempotency key, so importing twice cannot double
 * count money or stock.
 */
export function mergeGuestIntoAccount(
  account: LocalHouseholdSnapshot,
  guest: LocalHouseholdSnapshot,
): MergedHousehold {
  const pantry = new Map(account.pantry.map((item) => [item.ingredientId, item]));
  for (const item of guest.pantry) {
    const current = pantry.get(item.ingredientId);
    if (!current || item.updatedAt > current.updatedAt) pantry.set(item.ingredientId, item);
  }

  const purchases = new Map(account.purchases.map((row) => [row.id, row]));
  for (const row of guest.purchases) if (!purchases.has(row.id)) purchases.set(row.id, row);

  const expenses = new Map(account.expenses.map((row) => [row.key ?? row.id, row]));
  for (const row of guest.expenses) {
    const key = row.key ?? row.id;
    if (!expenses.has(key)) expenses.set(key, row);
  }

  const lists = new Map(account.groceryLists.map((list) => [list.id, list]));
  for (const list of guest.groceryLists) {
    const current = lists.get(list.id);
    if (!current || list.updatedAt > current.updatedAt) lists.set(list.id, list);
  }

  const plans = new Map(
    account.mealPlans.map((entry) => [`${entry.date}|${entry.slot}`, entry]),
  );
  for (const entry of guest.mealPlans) {
    const key = `${entry.date}|${entry.slot}`;
    if (!plans.has(key)) plans.set(key, entry);
  }

  const prices = { ...account.prices };
  for (const [id, price] of Object.entries(guest.prices)) {
    const current = prices[id];
    if (!current || price.updatedAt > current.updatedAt) prices[id] = price;
  }

  return {
    pantry: [...pantry.values()],
    purchases: [...purchases.values()].sort((a, b) => b.at - a.at).slice(0, 500),
    expenses: [...expenses.values()].sort((a, b) => b.at - a.at).slice(0, 500),
    groceryLists: [...lists.values()],
    mealPlans: [...plans.values()],
    prices,
    // Account preferences are never replaced by guest ones.
    prefs: account.prefs,
  };
}

/** Copy the guest partition into an account partition and drop the guest key. */
export function commitGuestImport(
  storage: StorageLike | null,
  accountKey: string,
  account: LocalHouseholdSnapshot,
): MergedHousehold | null {
  const guest = readPartition(storage, GUEST_STORAGE_KEY);
  if (!guest) return null;
  const merged = mergeGuestIntoAccount(account, guest);
  storage?.removeItem(GUEST_STORAGE_KEY);
  try {
    storage?.setItem(accountKey, JSON.stringify({ state: merged, version: 1 }));
  } catch {
    // The in-memory store still holds the merged rows; the queue retries.
  }
  return merged;
}
