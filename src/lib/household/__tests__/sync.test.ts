import { describe, expect, it } from "vitest";
import type {
  ExpenseRecord,
  MealPlanEntry,
  PurchaseRecord,
  SavedGroceryList,
} from "@/lib/store/household";
import type { PantryItem } from "../pantry";
import type { GroceryUnit } from "../units";
import { conversionsFor } from "../grocery";
import {
  acknowledgeOp,
  enqueueOp,
  flushOutbox,
  mergeHousehold,
  readOutbox,
  type HouseholdOp,
  type HouseholdTransport,
  type KeyValueStorage,
  type LocalHouseholdSnapshot,
  type RemoteSnapshot,
} from "../sync";

// ── an in-memory server with the same rules as migrations 0010 + 0011 ──
// Every account is isolated, a purchase key is unique per account, and the
// stock change is a SIGNED delta applied only when the row is new. A
// consumption is a negative delta keyed once per (cook, ingredient).

const FACTOR: Record<string, number> = {
  g: 1,
  kg: 1000,
  ml: 1,
  l: 1000,
  cup: 240,
  tbsp: 15,
  tsp: 5,
  piece: 1,
  dozen: 12,
  packet: 1,
};
const DIMENSION: Record<string, string> = {
  g: "mass",
  kg: "mass",
  ml: "volume",
  l: "volume",
  cup: "volume",
  tbsp: "volume",
  tsp: "volume",
  piece: "count",
  dozen: "count",
  packet: "packet",
};

/**
 * Mirrors public.ruchi_convert_ingredient_quantity (migrations 0011 + 0012):
 * same-dimension factors, or a cross-dimension conversion through grams when
 * the catalog carries density / piece / packet evidence. Null when it does not.
 */
function convert(q: number, from: string, to: string, ingredientId: string): number | null {
  if (from === to) return q;
  const a = DIMENSION[from];
  const b = DIMENSION[to];
  if (!a || !b) return null;
  if (a === b) return (q * FACTOR[from]!) / FACTOR[to]!;
  const conv = conversionsFor(ingredientId);
  let grams: number | null = null;
  if (a === "mass") grams = q * FACTOR[from]!;
  else if (a === "volume" && conv.gramsPerMl) grams = q * FACTOR[from]! * conv.gramsPerMl;
  else if (a === "count" && conv.gramsPerPiece) grams = q * FACTOR[from]! * conv.gramsPerPiece;
  else if (a === "packet" && conv.gramsPerPacket) grams = q * conv.gramsPerPacket;
  if (grams === null) return null;
  if (b === "mass") return grams / FACTOR[to]!;
  if (b === "volume" && conv.gramsPerMl) return grams / conv.gramsPerMl / FACTOR[to]!;
  if (b === "count" && conv.gramsPerPiece) return grams / conv.gramsPerPiece / FACTOR[to]!;
  if (b === "packet" && conv.gramsPerPacket) return grams / conv.gramsPerPacket / FACTOR[to]!;
  return null;
}

interface AccountState {
  pantry: Map<string, PantryItem & { deletedAt?: number }>;
  purchases: Map<string, PurchaseRecord>;
  expenses: Map<string, ExpenseRecord>;
  lists: Map<string, SavedGroceryList & { deleted?: boolean; deletedAt?: number }>;
  plans: Map<string, MealPlanEntry>;
  budget: { monthlyBudgetPaise: number; householdSize: number; updatedAt: number } | null;
  prices: RemoteSnapshot["prices"];
}

function emptyAccount(): AccountState {
  return {
    pantry: new Map(),
    purchases: new Map(),
    expenses: new Map(),
    lists: new Map(),
    plans: new Map(),
    budget: null,
    prices: {},
  };
}

class FakeServer {
  accounts = new Map<string, AccountState>();
  /** Applied (cook, ingredient) markers, per account. */
  consumed = new Map<string, Set<string>>();
  writes = 0;

  state(ownerKey: string): AccountState {
    let state = this.accounts.get(ownerKey);
    if (!state) {
      state = emptyAccount();
      this.accounts.set(ownerKey, state);
    }
    return state;
  }

  transport(ownerKey: string): HouseholdTransport {
    return {
      push: async (op) => this.push(ownerKey, op),
      pull: async () => this.pull(ownerKey),
    };
  }

  private async push(ownerKey: string, op: HouseholdOp): Promise<void> {
    // RLS: an op may only be applied by its own owner.
    if (op.ownerKey !== ownerKey) throw new Error("row-level security");
    const state = this.state(ownerKey);
    this.writes += 1;

    switch (op.kind) {
      case "purchase": {
        if (state.purchases.has(op.key)) return; // idempotent
        state.purchases.set(op.key, {
          id: op.key,
          at: op.at,
          totalPaise: op.totalPaise,
          itemCount: op.items.length,
          ...(op.note ? { note: op.note } : {}),
        });
        if (![...state.expenses.values()].some((e) => e.key === op.key)) {
          state.expenses.set(op.key, {
            id: `exp-${op.key}`,
            at: op.at,
            amountPaise: op.totalPaise,
            category: "groceries",
            key: op.key,
          });
        }
        for (const item of op.items) {
          const current = state.pantry.get(item.ingredientId);
          let quantity: number | null = item.quantity;
          let unit = item.unit as GroceryUnit;
          if (current) {
            unit = current.unit;
            if (current.quantity === null) {
              quantity =
                convert(item.quantity, item.unit, current.unit, item.ingredientId) ?? item.quantity;
            } else {
              const converted = convert(item.quantity, item.unit, current.unit, item.ingredientId);
              quantity = converted === null ? current.quantity : current.quantity + converted;
            }
          }
          state.pantry.set(item.ingredientId, {
            id: `pantry-${item.ingredientId}`,
            ingredientId: item.ingredientId,
            name: item.name ?? item.ingredientId,
            quantity,
            unit,
            category: current?.category ?? "packaged",
            storage: current?.storage ?? "pantry",
            updatedAt: Math.max(op.at, current?.updatedAt ?? 0),
          });
        }
        return;
      }
      case "consumption": {
        const deductKey = `${ownerKey}|${op.key}`;
        const seen = this.consumed.get(deductKey) ?? new Set<string>();
        for (const item of op.items) {
          const marker = item.ingredientId;
          if (seen.has(marker)) continue;
          seen.add(marker);
          const current = state.pantry.get(item.ingredientId);
          if (!current || current.quantity === null) continue;
          const want = convert(item.quantity, item.unit, current.unit, item.ingredientId);
          if (want === null) continue;
          state.pantry.set(item.ingredientId, {
            ...current,
            quantity: Math.max(0, current.quantity - want),
            updatedAt: Math.max(op.at, current.updatedAt),
          });
        }
        this.consumed.set(deductKey, seen);
        return;
      }
      case "pantry-upsert": {
        const current = state.pantry.get(op.item.ingredientId);
        if (current && current.updatedAt > op.item.updatedAt) return;
        state.pantry.set(op.item.ingredientId, { ...op.item });
        return;
      }
      case "pantry-delete": {
        const current = state.pantry.get(op.ingredientId);
        if (!current || current.updatedAt > op.at) return;
        state.pantry.set(op.ingredientId, {
          ...current,
          deletedAt: op.at,
          updatedAt: op.at,
        });
        return;
      }
      case "meal-plans": {
        for (const date of op.dates) {
          for (const [key, entry] of state.plans) if (entry.date === date) state.plans.delete(key);
        }
        for (const entry of op.entries) state.plans.set(`${entry.date}|${entry.slot}`, entry);
        return;
      }
      case "grocery-list": {
        const current = state.lists.get(op.list.id);
        if (current && current.updatedAt > op.list.updatedAt) return;
        state.lists.set(op.list.id, { ...op.list });
        return;
      }
      case "grocery-list-delete": {
        const current = state.lists.get(op.listId);
        if (current && current.updatedAt > op.at) return;
        state.lists.set(op.listId, {
          ...(current ?? {
            id: op.listId,
            name: "Deleted list",
            mode: "quick" as const,
            createdAt: op.at,
            items: [],
            totalPaise: null,
            updatedAt: op.at,
          }),
          deleted: true,
          updatedAt: op.at,
        });
        return;
      }
      case "budget": {
        state.budget = {
          monthlyBudgetPaise: op.monthlyBudgetPaise,
          householdSize: op.householdSize,
          updatedAt: op.at,
        };
        return;
      }
      case "price": {
        state.prices[op.ingredientId] = {
          paise: op.paise,
          unit: op.unit,
          updatedAt: op.at,
        };
        return;
      }
      case "expense": {
        const key = op.expense.key ?? op.expense.id;
        if (![...state.expenses.values()].some((e) => (e.key ?? e.id) === key)) {
          state.expenses.set(key, op.expense);
        }
        return;
      }
    }
  }

  private async pull(ownerKey: string): Promise<RemoteSnapshot> {
    const state = this.state(ownerKey);
    return {
      pantry: [...state.pantry.values()].map((p) => ({ ...p })),
      purchases: [...state.purchases.values()],
      expenses: [...state.expenses.values()],
      groceryLists: [...state.lists.values()].map((l) => ({ ...l })),
      mealPlans: [...state.plans.values()],
      prices: { ...state.prices },
      budget: state.budget ? { ...state.budget } : null,
    };
  }
}

function memoryStorage(): KeyValueStorage & { dump: Map<string, string> } {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key) => dump.get(key) ?? null,
    setItem: (key, value) => void dump.set(key, value),
    removeItem: (key) => void dump.delete(key),
  };
}

const OWNER_A = "user:aaaa1111-1111-1111-1111-111111111111";
const OWNER_B = "user:bbbb2222-2222-2222-2222-222222222222";

const emptyLocal = {
  pantry: [],
  purchases: [],
  expenses: [],
  groceryLists: [],
  mealPlans: [],
  prices: {},
  prefs: {
    householdSize: 2,
    monthlyBudgetPaise: 0,
    language: "en" as const,
    spice: "medium" as const,
    dislikes: [],
    mealsAtHomePerWeek: 14,
  },
};

describe("household sync — two profiles, one account", () => {
  it("records one purchase once: 2 kg rice, ₹120, ₹880 left from ₹1,000", async () => {
    const server = new FakeServer();
    const storageA = memoryStorage();

    // A: set a ₹1,000 budget and buy 2 kg rice for ₹120.
    enqueueOp(
      OWNER_A,
      { kind: "budget", monthlyBudgetPaise: 100_000, householdSize: 2, at: 1 },
      storageA,
    );
    enqueueOp(
      OWNER_A,
      {
        kind: "purchase",
        key: "purchase-rice-1",
        items: [{ ingredientId: "rice", name: "Rice", quantity: 2000, unit: "g" }],
        totalPaise: 12_000,
        at: 2,
      },
      storageA,
    );
    const first = await flushOutbox(OWNER_A, server.transport(OWNER_A), storageA);
    expect(first).toEqual({ acknowledged: 2, failed: 0, pending: 0 });

    // B: a fresh profile on the same account pulls the same rows.
    const remoteForB = await server.transport(OWNER_A).pull();
    const mergedB = mergeHousehold(emptyLocal, remoteForB);
    const rice = mergedB.pantry.find((p) => p.ingredientId === "rice");
    expect(rice?.quantity).toBe(2000);
    expect(mergedB.expenses).toHaveLength(1);
    expect(mergedB.expenses[0]!.amountPaise).toBe(12_000);
    expect(mergedB.prefs.monthlyBudgetPaise).toBe(100_000);
    expect(mergedB.prefs.monthlyBudgetPaise - mergedB.expenses[0]!.amountPaise).toBe(88_000);

    // A retry (same op re-queued) must not add stock or spend again.
    enqueueOp(
      OWNER_A,
      {
        kind: "purchase",
        key: "purchase-rice-1",
        items: [{ ingredientId: "rice", name: "Rice", quantity: 2000, unit: "g" }],
        totalPaise: 12_000,
        at: 2,
      },
      storageA,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storageA);
    const afterRetry = mergeHousehold(emptyLocal, await server.transport(OWNER_A).pull());
    expect(afterRetry.pantry.find((p) => p.ingredientId === "rice")?.quantity).toBe(2000);
    expect(afterRetry.expenses).toHaveLength(1);
    expect(afterRetry.expenses[0]!.amountPaise).toBe(12_000);
  });

  it("keeps a pending change through a reload and removes it only after ack", async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    enqueueOp(OWNER_A, { kind: "budget", monthlyBudgetPaise: 50_000, householdSize: 2, at: 1 }, storage);

    // Reload: the queue is read from storage, not memory.
    expect(readOutbox(OWNER_A, storage)).toHaveLength(1);

    const offline: HouseholdTransport = {
      push: async () => {
        throw new Error("offline");
      },
      pull: async () => {
        throw new Error("offline");
      },
    };
    const failed = await flushOutbox(OWNER_A, offline, storage);
    expect(failed).toMatchObject({ acknowledged: 0, failed: 1, pending: 1, lastError: "offline" });
    expect(readOutbox(OWNER_A, storage)[0]!.attempts).toBe(1);

    const ok = await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);
    expect(ok).toMatchObject({ acknowledged: 1, pending: 0 });
    expect(readOutbox(OWNER_A, storage)).toHaveLength(0);
  });

  it("propagates a deleted grocery list and does not resurrect it from a stale copy", async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const list: SavedGroceryList = {
      id: "list-1",
      name: "Sunday",
      mode: "quick",
      createdAt: 10,
      updatedAt: 10,
      items: [],
      totalPaise: 100,
    };
    enqueueOp(OWNER_A, { kind: "grocery-list", list }, storage);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);

    enqueueOp(OWNER_A, { kind: "grocery-list-delete", listId: "list-1", at: 20 }, storage);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);

    const merged = mergeHousehold(
      { ...emptyLocal, groceryLists: [list] },
      await server.transport(OWNER_A).pull(),
    );
    expect(merged.groceryLists).toHaveLength(0);

    // A stale re-save (older updatedAt) is rejected by the server.
    enqueueOp(OWNER_A, { kind: "grocery-list", list: { ...list, updatedAt: 5 } }, storage);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);
    expect((await server.transport(OWNER_A).pull()).groceryLists[0]!.deleted).toBe(true);
  });

  it("sends a meal-plan edit made offline after reconnect and keeps deletions", async () => {
    const server = new FakeServer();
    const storage = memoryStorage();
    const entry: MealPlanEntry = {
      id: "plan-1",
      date: "2026-12-10",
      slot: "dinner",
      kind: "recipe",
      recipeId: "tomato-pappu",
      label: "Tomato Pappu",
      servings: 2,
      guests: 0,
      createdAt: 1,
    };
    enqueueOp(OWNER_A, { kind: "meal-plans", entries: [entry], dates: [entry.date] }, storage);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);

    const onB = mergeHousehold(emptyLocal, await server.transport(OWNER_A).pull());
    expect(onB.mealPlans[0]!.label).toBe("Tomato Pappu");

    // Deleting the only meal still sends the covered date, so the server
    // removes it instead of keeping the old row.
    enqueueOp(OWNER_A, { kind: "meal-plans", entries: [], dates: [entry.date] }, storage);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);
    expect((await server.transport(OWNER_A).pull()).mealPlans).toHaveLength(0);
  });

  it("isolates two accounts on one device: no shared rows, no shared queue", async () => {
    const server = new FakeServer();
    const storage = memoryStorage();

    enqueueOp(
      OWNER_A,
      {
        kind: "purchase",
        key: "purchase-a",
        items: [{ ingredientId: "rice", quantity: 1000, unit: "g" }],
        totalPaise: 6000,
        at: 1,
      },
      storage,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);

    // B has an empty queue and sees an empty account.
    expect(readOutbox(OWNER_B, storage)).toHaveLength(0);
    const bSnapshot = mergeHousehold(emptyLocal, await server.transport(OWNER_B).pull());
    expect(bSnapshot.pantry).toHaveLength(0);
    expect(bSnapshot.expenses).toHaveLength(0);

    // A pending op owned by A cannot be pushed under B's session.
    const pendingA = enqueueOp(
      OWNER_A,
      { kind: "budget", monthlyBudgetPaise: 99_000, householdSize: 2, at: 2 },
      storage,
    );
    await expect(
      server.transport(OWNER_B).push(pendingA.find((op) => op.kind === "budget")!),
    ).rejects.toThrow();
    expect((await server.transport(OWNER_A).pull()).budget).toBeNull();
  });

  it("never removes an op the server did not acknowledge", async () => {
    const storage = memoryStorage();
    enqueueOp(OWNER_A, { kind: "budget", monthlyBudgetPaise: 1, householdSize: 2, at: 1 }, storage);
    const op = readOutbox(OWNER_A, storage)[0]!;
    acknowledgeOp(OWNER_A, "different-op", storage);
    expect(readOutbox(OWNER_A, storage)).toHaveLength(1);
    acknowledgeOp(OWNER_A, op.opId, storage);
    expect(readOutbox(OWNER_A, storage)).toHaveLength(0);
  });
});

// ── the two-device acceptance case ──────────────────────────
// Both devices start at 1 kg of rice. Both go offline. A buys 2 kg for
// ₹120, B buys 3 kg for ₹180. They reconnect in some order and must agree
// on 6 kg, two purchases and ₹300 spent.

describe("household sync — concurrent offline stock", () => {
  const RICE_1KG: PantryItem = {
    id: "pantry-rice",
    ingredientId: "rice",
    name: "Rice",
    quantity: 1000,
    unit: "g",
    category: "rice-grains",
    storage: "pantry",
    updatedAt: 1_000,
  };

  const PURCHASE_A = {
    kind: "purchase" as const,
    key: "purchase-a",
    items: [{ ingredientId: "rice", name: "Rice", quantity: 2000, unit: "g" as GroceryUnit }],
    totalPaise: 12_000,
    at: 2_000,
  };
  const PURCHASE_B = {
    kind: "purchase" as const,
    key: "purchase-b",
    items: [{ ingredientId: "rice", name: "Rice", quantity: 3000, unit: "g" as GroceryUnit }],
    totalPaise: 18_000,
    at: 3_000,
  };

  /** Seed the account with 1 kg of rice through device A. */
  async function seed(server: FakeServer): Promise<void> {
    const storage = memoryStorage();
    enqueueOp(OWNER_A, { kind: "pantry-upsert", item: RICE_1KG }, storage);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), storage);
  }

  /** What one device sees after a pull. */
  async function view(server: FakeServer, local: LocalHouseholdSnapshot) {
    return mergeHousehold(local, await server.transport(OWNER_A).pull());
  }

  function rice(state: { pantry: PantryItem[] }): number | null | undefined {
    return state.pantry.find((p) => p.ingredientId === "rice")?.quantity;
  }

  it("adds both offline purchases: 1 + 2 + 3 kg, ₹300, reconnect A then B", async () => {
    const server = new FakeServer();
    await seed(server);
    const deviceA = memoryStorage();
    const deviceB = memoryStorage();
    let onA = await view(server, emptyLocal);
    let onB = await view(server, emptyLocal);
    expect(rice(onA)).toBe(1000);
    expect(rice(onB)).toBe(1000);

    // Both offline. Each device writes only to its own queue.
    enqueueOp(OWNER_A, PURCHASE_A, deviceA);
    enqueueOp(OWNER_A, PURCHASE_B, deviceB);

    // A reconnects first.
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);
    onA = await view(server, onA);
    expect(rice(onA)).toBe(3000);

    // B reconnects second. The server balance is the sum, not B's 4 kg.
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);
    onB = await view(server, onB);
    expect(rice(onB)).toBe(6000);

    // A's next pull (poll / focus) settles it too.
    onA = await view(server, onA);
    expect(rice(onA)).toBe(6000);
    expect(onA.purchases).toHaveLength(2);
    expect(onB.purchases).toHaveLength(2);
    expect(onA.expenses.reduce((s, e) => s + e.amountPaise, 0)).toBe(30_000);
    expect(onB.expenses.reduce((s, e) => s + e.amountPaise, 0)).toBe(30_000);
  });

  it("gives the same result in reverse reconnect order", async () => {
    const server = new FakeServer();
    await seed(server);
    const deviceA = memoryStorage();
    const deviceB = memoryStorage();
    let onA = await view(server, emptyLocal);
    let onB = await view(server, emptyLocal);

    enqueueOp(OWNER_A, PURCHASE_A, deviceA);
    enqueueOp(OWNER_A, PURCHASE_B, deviceB);

    // B reconnects first this time.
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);
    onB = await view(server, onB);
    expect(rice(onB)).toBe(4000);

    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);
    onA = await view(server, onA);
    expect(rice(onA)).toBe(6000);
    onB = await view(server, onB);
    expect(rice(onB)).toBe(6000);
    expect(onA.expenses.reduce((s, e) => s + e.amountPaise, 0)).toBe(30_000);
    expect(onB.expenses.reduce((s, e) => s + e.amountPaise, 0)).toBe(30_000);
  });

  it("keeps 6 kg and ₹300 when both purchases are replayed", async () => {
    const server = new FakeServer();
    await seed(server);
    const deviceA = memoryStorage();
    const deviceB = memoryStorage();
    enqueueOp(OWNER_A, PURCHASE_A, deviceA);
    enqueueOp(OWNER_A, PURCHASE_B, deviceB);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);

    // A retry re-queues the same stable operation ids.
    enqueueOp(OWNER_A, PURCHASE_A, deviceA);
    enqueueOp(OWNER_A, PURCHASE_B, deviceB);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);

    const settled = await view(server, emptyLocal);
    expect(rice(settled)).toBe(6000);
    expect(settled.purchases).toHaveLength(2);
    expect(settled.expenses.reduce((s, e) => s + e.amountPaise, 0)).toBe(30_000);
  });

  it("applies one offline purchase and one confirmed cooking deduction", async () => {
    const server = new FakeServer();
    await seed(server);
    const deviceA = memoryStorage();
    const deviceB = memoryStorage();
    let onB = await view(server, emptyLocal);

    enqueueOp(OWNER_A, PURCHASE_A, deviceA);
    enqueueOp(
      OWNER_A,
      {
        kind: "consumption",
        key: "cook-1",
        items: [{ ingredientId: "rice", quantity: 500, unit: "g" }],
        note: "Pappu",
        at: 4_000,
      },
      deviceB,
    );

    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);
    onB = await view(server, onB);

    // 1 kg + 2 kg − 0.5 kg
    expect(rice(onB)).toBe(2500);
    expect(onB.expenses.reduce((s, e) => s + e.amountPaise, 0)).toBe(12_000);

    // A replay of the cook changes nothing.
    enqueueOp(
      OWNER_A,
      {
        kind: "consumption",
        key: "cook-1",
        items: [{ ingredientId: "rice", quantity: 500, unit: "g" }],
        at: 4_000,
      },
      deviceB,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);
    expect(rice(await view(server, onB))).toBe(2500);
  });

  it("resolves rice added independently on both devices to one pantry record", async () => {
    const server = new FakeServer();
    const deviceA = memoryStorage();
    const deviceB = memoryStorage();

    // Empty pantry on both devices; each adds rice under its own local id.
    enqueueOp(
      OWNER_A,
      {
        kind: "pantry-upsert",
        item: { ...RICE_1KG, id: "pantry-local-a", quantity: 500, updatedAt: 2_000 },
      },
      deviceA,
    );
    enqueueOp(
      OWNER_A,
      {
        kind: "pantry-upsert",
        item: { ...RICE_1KG, id: "pantry-local-b", quantity: 750, updatedAt: 3_000 },
      },
      deviceB,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceB);

    const merged = await view(server, emptyLocal);
    expect(merged.pantry.filter((p) => p.ingredientId === "rice")).toHaveLength(1);
    // Two independent "set stock" writes: the newer timestamp wins.
    expect(rice(merged)).toBe(750);
  });

  it("adds a purchase in a different unit using catalog evidence: eggs in dozen, oil in tbsp", async () => {
    const server = new FakeServer();
    const device = memoryStorage();
    enqueueOp(
      OWNER_A,
      {
        kind: "pantry-upsert",
        item: { id: "pantry-egg", ingredientId: "egg", name: "Eggs", quantity: 500, unit: "g", category: "eggs", storage: "pantry", updatedAt: 1_000 },
      },
      device,
    );
    enqueueOp(
      OWNER_A,
      {
        kind: "pantry-upsert",
        item: { id: "pantry-oil", ingredientId: "oil", name: "Oil", quantity: 100, unit: "g", category: "oils", storage: "pantry", updatedAt: 1_000 },
      },
      device,
    );
    enqueueOp(
      OWNER_A,
      {
        kind: "purchase",
        key: "purchase-cross-unit",
        items: [
          { ingredientId: "egg", name: "Eggs", quantity: 1, unit: "dozen" as GroceryUnit },
          { ingredientId: "oil", name: "Oil", quantity: 2, unit: "tbsp" as GroceryUnit },
        ],
        totalPaise: 8_000,
        at: 2_000,
      },
      device,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), device);

    const merged = await view(server, emptyLocal);
    const egg = merged.pantry.find((p) => p.ingredientId === "egg");
    const oil = merged.pantry.find((p) => p.ingredientId === "oil");
    expect(egg?.unit).toBe("g");
    expect(egg?.quantity).toBe(1100); // 500 g + 1 dozen × 50 g
    expect(oil?.unit).toBe("g");
    expect(oil?.quantity).toBeCloseTo(127.3, 5); // 100 g + 2 tbsp × 15 ml × 0.91 g/ml
    expect(merged.purchases).toHaveLength(1);
  });

  it("keeps the stored balance for an ingredient with no conversion evidence", async () => {
    const server = new FakeServer();
    await seed(server);
    const device = memoryStorage();
    enqueueOp(
      OWNER_A,
      {
        kind: "purchase",
        key: "purchase-rice-pieces",
        items: [{ ingredientId: "rice", name: "Rice", quantity: 2, unit: "piece" as GroceryUnit }],
        totalPaise: 3_000,
        at: 2_000,
      },
      device,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), device);
    const merged = await view(server, emptyLocal);
    expect(rice(merged)).toBe(1000);
    expect(merged.purchases).toHaveLength(1);
  });

  it("rejects a delayed pantry edit when a newer purchase exists", async () => {
    const server = new FakeServer();
    await seed(server);
    const deviceA = memoryStorage();
    enqueueOp(OWNER_A, PURCHASE_A, deviceA);
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);

    // A stale measured set, created before the purchase, arrives late.
    enqueueOp(
      OWNER_A,
      {
        kind: "pantry-upsert",
        item: { ...RICE_1KG, quantity: 1000, updatedAt: 1_500 },
      },
      deviceA,
    );
    await flushOutbox(OWNER_A, server.transport(OWNER_A), deviceA);

    const merged = await view(server, emptyLocal);
    expect(rice(merged)).toBe(3000);
  });
});
