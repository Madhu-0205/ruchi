// ─────────────────────────────────────────────────────────────
// RUCHI — household account lifecycle
// ─────────────────────────────────────────────────────────────
// Connects the local ledger to one signed-in owner:
//
//   sign-in  → establish ownership, ask what to do with a guest ledger,
//              then flush pending changes and pull the account's rows;
//   sign-out → load the device's own (guest) ledger, upload nothing;
//   online   → replay the durable queue and pull again.
//
// Ownership (shared devices): the FIRST account to sign in decides what
// happens to the device's guest ledger — import it or keep it here. That
// decision is written once. A later account gets its own partition and
// its own queue, so it can neither read the first account's records nor
// send the first account's pending writes. A declined import uploads
// nothing: the guest ledger stays on the device under its own key.
//
// Convergence: two devices that were offline at the same time both push
// their signed stock changes, so the server balance is the sum. Each
// device re-pulls after a reconnect, when the tab becomes visible again,
// and on a short interval while signed in, so both settle on the same
// numbers without the user doing anything.

"use client";

import {
  hydrateHousehold,
  householdStorageKey,
  useHousehold,
} from "@/lib/store/household";
import { queueForActiveOwner } from "./sync";
import {
  mergeHousehold,
  pullSnapshot,
  setActiveHouseholdOwner,
  supabaseHouseholdTransport,
  flushOutbox,
  type HouseholdTransport,
} from "./sync";
import {
  CLAIM_KEY,
  commitGuestImport,
  guestLedgerSummary,
  readClaim,
  writeClaim,
  type GuestImportDecision,
  type GuestLedgerSummary,
} from "./import";

export { CLAIM_KEY };
export type { GuestImportDecision, GuestLedgerSummary };

/** How often a signed-in device re-pulls while the app stays open. */
export const PULL_INTERVAL_MS = 20_000;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The account that owns this device's original (guest) household data. */
export function claimedHouseholdOwner(): string | null {
  return readClaim(storage())?.owner ?? null;
}

/**
 * Decide what happens to the device's guest ledger.
 *
 * "import" merges the guest rows into the named account and queues them for
 * upload. "keep" records the decision and leaves the guest rows untouched.
 * Both are safe to call once; an import that was interrupted is finished by
 * `activateHousehold` on the next launch.
 */
export function resolveGuestImport(ownerKey: string, decision: GuestImportDecision): void {
  const store = storage();
  const now = Date.now();
  if (decision === "keep") {
    writeClaim(store, { owner: ownerKey, decision: "keep", status: "done", at: now });
    return;
  }
  writeClaim(store, { owner: ownerKey, decision: "import", status: "pending", at: now });
  applyPendingImport(ownerKey);
}

/**
 * Copy the guest ledger into the active account partition and queue the
 * rows. Idempotent: a second run finds no guest partition (or merges it
 * again under the same purchase / expense keys) and re-queues the same
 * operations, which the server applies once.
 */
function applyPendingImport(ownerKey: string): void {
  const store = storage();
  const state = useHousehold.getState();
  const merged = commitGuestImport(store, householdStorageKey(ownerKey), {
    pantry: state.pantry,
    purchases: state.purchases,
    expenses: state.expenses,
    groceryLists: state.groceryLists,
    mealPlans: state.mealPlans,
    prices: state.prices,
    prefs: state.prefs,
  });
  if (merged) useHousehold.getState().applySnapshot(merged);
  queueAdoptedSnapshot();
  writeClaim(store, { owner: ownerKey, decision: "import", status: "done", at: Date.now() });
}

let activeSync: Promise<void> | null = null;
let syncTriggersAttached = false;
let pullTimer: ReturnType<typeof setInterval> | null = null;

export interface ActivationResult {
  /**
   * Set when this device holds guest records and no account has claimed
   * them yet. The caller MUST ask the user before anything is uploaded.
   */
  pendingImport: GuestLedgerSummary | null;
}

/**
 * Activate the ledger for one owner and, when the transport is available,
 * synchronise it. Safe to call repeatedly: calls for the same owner are
 * collapsed while one run is in flight.
 */
export async function activateHousehold(ownerKey: string | null): Promise<ActivationResult> {
  setActiveHouseholdOwner(ownerKey);

  if (!ownerKey) {
    await hydrateHousehold(null);
    return { pendingImport: null };
  }

  const claim = readClaim(storage());
  if (!claim) {
    // First account on this device. If it holds guest records, ask before
    // uploading anything — ownership is decided by the user, not silently.
    const summary = guestLedgerSummary(storage());
    if (summary) {
      await hydrateHousehold(ownerKey);
      return { pendingImport: summary };
    }
    writeClaim(storage(), {
      owner: ownerKey,
      decision: "keep",
      status: "done",
      at: Date.now(),
    });
  }

  await hydrateHousehold(ownerKey);

  const settled = readClaim(storage());
  if (settled && settled.owner === ownerKey && settled.decision === "import" && settled.status === "pending") {
    applyPendingImport(ownerKey);
  }

  attachSyncTriggers();
  await syncHousehold(ownerKey);
  return { pendingImport: null };
}

/**
 * Upload the device's existing records after a confirmed import. Pantry
 * quantities are sent as absolute values (not replayed purchases), so
 * importing cannot add stock twice. Purchase and expense history is sent
 * with its original idempotency keys.
 */
function queueAdoptedSnapshot(): void {
  const state = useHousehold.getState();
  for (const item of state.pantry) {
    queueForActiveOwner({ kind: "pantry-upsert", item });
  }
  for (const list of state.groceryLists) {
    queueForActiveOwner({ kind: "grocery-list", list });
  }
  if (state.mealPlans.length > 0) {
    queueForActiveOwner({
      kind: "meal-plans",
      entries: state.mealPlans,
      dates: [...new Set(state.mealPlans.map((p) => p.date))],
    });
  }
  queueForActiveOwner({
    kind: "budget",
    monthlyBudgetPaise: state.prefs.monthlyBudgetPaise,
    householdSize: state.prefs.householdSize,
    at: Date.now(),
  });
  for (const [ingredientId, price] of Object.entries(state.prices)) {
    queueForActiveOwner({
      kind: "price",
      ingredientId,
      paise: price.paise,
      unit: price.unit,
      at: price.updatedAt,
    });
  }
  const purchaseKeys = new Set(state.purchases.map((p) => p.id));
  for (const purchase of state.purchases) {
    queueForActiveOwner({
      kind: "purchase",
      key: purchase.id,
      items: [],
      totalPaise: purchase.totalPaise,
      ...(purchase.note ? { note: purchase.note } : {}),
      at: purchase.at,
    });
  }
  for (const expense of state.expenses) {
    if (expense.key && purchaseKeys.has(expense.key)) continue;
    queueForActiveOwner({ kind: "expense", expense });
  }
}

/** Flush pending changes, then pull and merge the account's rows. */
export async function syncHousehold(
  ownerKey: string | null = currentOwnerKey(),
  transport: HouseholdTransport | null = supabaseHouseholdTransport(),
): Promise<void> {
  if (!ownerKey || !transport) return;
  if (activeSync) return activeSync;

  activeSync = (async () => {
    await flushOutbox(ownerKey, transport);
    const remote = await pullSnapshot(transport);
    const local = useHousehold.getState();
    const merged = mergeHousehold(
      {
        pantry: local.pantry,
        purchases: local.purchases,
        expenses: local.expenses,
        groceryLists: local.groceryLists,
        mealPlans: local.mealPlans,
        prices: local.prices,
        prefs: local.prefs,
      },
      remote,
    );
    useHousehold.getState().applySnapshot(merged);
  })()
    .catch(() => {
      // Offline or unconfigured: the queue stays durable and the local ledger
      // remains usable. The next trigger retries.
    })
    .finally(() => {
      activeSync = null;
    });

  return activeSync;
}

/** Queue every local edit that has never reached the server. */
export async function flushHouseholdQueue(
  ownerKey: string | null,
  transport: HouseholdTransport | null = supabaseHouseholdTransport(),
): Promise<void> {
  if (!ownerKey || !transport) return;
  await flushOutbox(ownerKey, transport);
}

/**
 * Re-pull when the device may have missed another device's changes: after
 * the browser comes back online, when the tab regains focus or becomes
 * visible, and on a short interval while the app stays open. Without one
 * of these, device A could sit on the balance it pushed before device B
 * pushed its own purchase.
 */
function attachSyncTriggers(): void {
  if (syncTriggersAttached || typeof window === "undefined") return;
  syncTriggersAttached = true;

  const run = () => {
    const ownerKey = currentOwnerKey();
    if (ownerKey) void syncHousehold(ownerKey);
  };

  window.addEventListener("online", run);
  window.addEventListener("focus", run);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") run();
  });
  pullTimer = setInterval(run, PULL_INTERVAL_MS);
}

/** Stop the background pull (tests and teardown). */
export function stopHouseholdSyncTriggers(): void {
  if (pullTimer) clearInterval(pullTimer);
  pullTimer = null;
  syncTriggersAttached = false;
}

// The active storage key identifies the owner this session is using. The
// store does not duplicate the account id.
function currentOwnerKey(): string | null {
  const name = useHousehold.persist.getOptions().name ?? "";
  const prefix = "ruchi-household-v1:";
  return name.startsWith(prefix) ? name.slice(prefix.length) : null;
}

/** The owner key for a signed-in account. */
export function householdOwnerKey(accountId: string): string {
  return `user:${accountId}`;
}
