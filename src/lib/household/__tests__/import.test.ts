import { describe, expect, it } from "vitest";
import type { LocalHouseholdSnapshot } from "../sync";
import {
  CLAIM_KEY,
  GUEST_STORAGE_KEY,
  commitGuestImport,
  guestLedgerSummary,
  mergeGuestIntoAccount,
  readClaim,
  readPartition,
  writeClaim,
} from "../import";

function memoryStorage() {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key: string) => dump.get(key) ?? null,
    setItem: (key: string, value: string) => void dump.set(key, value),
    removeItem: (key: string) => void dump.delete(key),
  };
}

const PREFS = {
  householdSize: 2,
  monthlyBudgetPaise: 100_000,
  language: "en" as const,
  spice: "medium" as const,
  dislikes: [],
  mealsAtHomePerWeek: 14,
};

function snapshot(overrides: Partial<LocalHouseholdSnapshot> = {}): LocalHouseholdSnapshot {
  return {
    pantry: [],
    purchases: [],
    expenses: [],
    groceryLists: [],
    mealPlans: [],
    prices: {},
    prefs: PREFS,
    ...overrides,
  };
}

const GUEST_RICE = {
  id: "pantry-rice",
  ingredientId: "rice",
  name: "Rice",
  quantity: 1000,
  unit: "g" as const,
  category: "rice-grains" as const,
  storage: "pantry" as const,
  updatedAt: 1_000,
};

const GUEST_EXPENSE = {
  id: "exp-1",
  at: 1_000,
  amountPaise: 12_000,
  category: "groceries" as const,
  key: "purchase-guest-1",
};

function writePartition(storage: ReturnType<typeof memoryStorage>, key: string, value: LocalHouseholdSnapshot) {
  storage.setItem(key, JSON.stringify({ state: value, version: 1 }));
}

describe("guest ledger ownership on a shared device", () => {
  it("summarises what a guest ledger holds and offers nothing when empty", () => {
    const storage = memoryStorage();
    expect(guestLedgerSummary(storage)).toBeNull();

    writePartition(
      storage,
      GUEST_STORAGE_KEY,
      snapshot({
        pantry: [GUEST_RICE],
        expenses: [GUEST_EXPENSE],
        purchases: [{ id: "purchase-guest-1", at: 1_000, totalPaise: 12_000, itemCount: 1 }],
      }),
    );
    expect(guestLedgerSummary(storage)).toEqual({
      pantryCount: 1,
      purchaseCount: 1,
      expenseCount: 1,
      listCount: 0,
      planCount: 0,
      spentPaise: 12_000,
    });
  });

  it("merges a guest ledger into an account without duplicating money or stock", () => {
    const account = snapshot({
      pantry: [{ ...GUEST_RICE, quantity: 2000, updatedAt: 2_000 }],
      expenses: [{ ...GUEST_EXPENSE, id: "exp-account" }],
    });
    const guest = snapshot({
      pantry: [GUEST_RICE],
      expenses: [GUEST_EXPENSE],
      prices: { rice: { paise: 6, unit: "g", updatedAt: 1_000 } },
    });

    const merged = mergeGuestIntoAccount(account, guest);
    expect(merged.pantry).toHaveLength(1);
    // The account row is newer, so the import does not roll it back.
    expect(merged.pantry[0]!.quantity).toBe(2000);
    // The same expense key appears once.
    expect(merged.expenses).toHaveLength(1);
    expect(merged.prices.rice!.paise).toBe(6);
  });

  it("takes the guest row when it is strictly newer", () => {
    const account = snapshot({
      pantry: [{ ...GUEST_RICE, quantity: 100, updatedAt: 500 }],
    });
    const merged = mergeGuestIntoAccount(account, snapshot({ pantry: [GUEST_RICE] }));
    expect(merged.pantry[0]!.quantity).toBe(1000);
  });

  it("copies the guest rows into the account partition and clears the guest key", () => {
    const storage = memoryStorage();
    writePartition(storage, GUEST_STORAGE_KEY, snapshot({ pantry: [GUEST_RICE] }));
    const accountKey = "ruchi-household-v1:user:abc";

    const merged = commitGuestImport(storage, accountKey, snapshot());
    expect(merged?.pantry).toHaveLength(1);
    expect(storage.getItem(GUEST_STORAGE_KEY)).toBeNull();
    expect(readPartition(storage, accountKey)?.pantry).toHaveLength(1);
  });

  it("keeps every guest row when the import is re-run after a crash", () => {
    const storage = memoryStorage();
    writePartition(storage, GUEST_STORAGE_KEY, snapshot({ pantry: [GUEST_RICE] }));
    const accountKey = "ruchi-household-v1:user:abc";

    // First run copies but "crashes" before the guest key is cleared.
    const first = commitGuestImport(storage, accountKey, snapshot());
    writePartition(storage, GUEST_STORAGE_KEY, snapshot({ pantry: [GUEST_RICE] }));
    const second = commitGuestImport(storage, accountKey, first!);

    expect(second?.pantry).toHaveLength(1);
    expect(second?.pantry[0]!.quantity).toBe(1000);
  });

  it("records a declined import and keeps the guest rows on the device", () => {
    const storage = memoryStorage();
    writePartition(storage, GUEST_STORAGE_KEY, snapshot({ pantry: [GUEST_RICE] }));

    writeClaim(storage, { owner: "user:first", decision: "keep", status: "done", at: 5 });
    expect(readClaim(storage)).toMatchObject({ owner: "user:first", decision: "keep" });
    // Nothing was moved: a declined import contributes no rows to any account.
    expect(readPartition(storage, GUEST_STORAGE_KEY)?.pantry).toHaveLength(1);
    expect(readPartition(storage, "ruchi-household-v1:user:first")).toBeNull();
    expect(readPartition(storage, "ruchi-household-v1:user:second")).toBeNull();
  });

  it("treats the legacy bare-owner claim as an accepted import", () => {
    const storage = memoryStorage();
    storage.setItem(CLAIM_KEY, "user:legacy");
    expect(readClaim(storage)).toEqual({
      owner: "user:legacy",
      decision: "import",
      status: "done",
      at: 0,
    });
  });
});
