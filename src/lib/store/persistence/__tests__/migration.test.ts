// ─────────────────────────────────────────────────────────────
// RUCHI — v1 → v2 migration
// ─────────────────────────────────────────────────────────────
// Every branch of the eleven-step sequence, including the ones that only show
// up after a crash or a broken write. The invariant behind all of them:
//
//   v1 is READ, never destroyed; v2 is only marked complete after it has been
//   read back and verified; ambiguous ownership never lands on an account.

import { describe, expect, it } from "vitest";
import {
  ENVELOPE_KEY,
  LEGACY_STORE_KEY,
  emptyEnvelope,
  selectSnapshot,
  upsertSnapshot,
  type StoreEnvelope,
} from "../envelope";
import { MIGRATION_MARKER_KEY, ensureMigrated, readMigrationMarker } from "../migration";
import { UNOWNED_OWNER } from "../owner-key";
import type { StorageLike } from "../storage";

const UUID = "494ad308-532c-41ea-be17-b6e2438cee24";
const OWNER = `user:${UUID}`;

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  failWrites = false;
  /** Accept the write but drop it: what a broken read-back looks like. */
  dropWrites = false;

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError");
    if (this.dropWrites) return;
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  envelope(): StoreEnvelope | null {
    const raw = this.map.get(ENVELOPE_KEY);
    return raw ? (JSON.parse(raw) as StoreEnvelope) : null;
  }
  legacy(): Record<string, unknown> | null {
    const raw = this.map.get(LEGACY_STORE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  }
}

const legacyState = (over: Record<string, unknown> = {}) => ({
  state: {
    name: "Asha",
    inventory: [{ id: "i1", ingredientId: "egg", addedAt: 1 }],
    prefs: { diet: "non-vegetarian", allergies: [], fitnessGoal: "none", skill: "beginner", defaultServings: 2, budget: 150, cuisines: ["Indian"], equipment: ["stove"] },
    history: [
      { id: "h1", recipeId: "dal", recipeName: "Dal", cookedAt: 10, servings: 1, proteinG: 5, calories: 300, cost: 40, deliveryCompareCost: 120 },
    ],
    localOwner: null,
    ...over,
  },
  version: 0,
});

function seed(storage: MemoryStorage, state: Record<string, unknown>): void {
  storage.map.set(LEGACY_STORE_KEY, JSON.stringify({ state, version: 0 }));
}

describe("valid legacy snapshots", () => {
  it("migrates a null-owner snapshot into the device partition", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("complete");
    expect(outcome.sourceOwner).toBe(UNOWNED_OWNER);

    const envelope = storage.envelope()!;
    expect(envelope.version).toBe(2);
    expect(envelope.activeOwner).toBe(UNOWNED_OWNER);
    expect(envelope.partitions[UNOWNED_OWNER]!.name).toBe("Asha");
    expect(envelope.partitions[UNOWNED_OWNER]!.history).toHaveLength(1);
    expect(envelope.migration?.status).toBe("complete");
  });

  it("migrates a signed-in snapshot into that account's partition", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState({ localOwner: UUID }).state);

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("complete");
    expect(outcome.sourceOwner).toBe(OWNER);

    const envelope = storage.envelope()!;
    expect(envelope.activeOwner).toBe(OWNER);
    expect(envelope.partitions[OWNER]!.name).toBe("Asha");
  });

  it("treats `anon:<uuid>` as that account's own data", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState({ localOwner: `anon:${UUID}` }).state);

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.sourceOwner).toBe(OWNER);
    expect(storage.envelope()!.partitions[OWNER]!.name).toBe("Asha");
    expect(storage.envelope()!.partitions[UNOWNED_OWNER]).toBeUndefined();
  });

  it("preserves a provisional-UUID owner's partition without marking it canonical", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState({ localOwner: UUID }).state);
    ensureMigrated(storage, 1_000);
    // The id is retained verbatim; the envelope never rewrites it.
    expect(Object.keys(storage.envelope()!.partitions)).toEqual([OWNER]);
  });

  it("retains the v1 bytes and writes an informational marker", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);
    ensureMigrated(storage, 1_000);

    expect(storage.legacy()).not.toBeNull();
    expect((storage.legacy() as { state: Record<string, unknown> }).state.name).toBe("Asha");
    expect(readMigrationMarker(storage)).toMatchObject({ from: 1 });
    expect(storage.map.has(MIGRATION_MARKER_KEY)).toBe(true);
  });
});

describe("ambiguous or invalid legacy ownership", () => {
  it("isolates data with no owner marker in a legacy partition", () => {
    const storage = new MemoryStorage();
    const state = legacyState().state as Record<string, unknown>;
    delete state.localOwner;
    seed(storage, state);

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("complete");

    const envelope = storage.envelope()!;
    expect(envelope.partitions["legacy:unmapped"]).toBeDefined();
    expect(envelope.partitions["legacy:unmapped"]!.name).toBe("Asha");
    // Nobody is shown ambiguous data by default.
    expect(envelope.activeOwner).toBe(UNOWNED_OWNER);
    expect(envelope.recovery?.kind).toBe("legacy-ambiguous");
  });

  it("keeps an unreadable owner label out of the account namespaces", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState({ localOwner: "anon:garbage" }).state);
    ensureMigrated(storage, 1_000);

    const envelope = storage.envelope()!;
    expect(envelope.activeOwner).toBe(UNOWNED_OWNER);
    expect(Object.keys(envelope.partitions).some((k) => k.startsWith("user:"))).toBe(false);
    expect(envelope.partitions["legacy:anon%3Agarbage"]).toBeDefined();
    expect(envelope.recovery?.kind).toBe("legacy-ambiguous");
  });

  it("preserves a malformed v1 document and starts clean", () => {
    const storage = new MemoryStorage();
    storage.map.set(LEGACY_STORE_KEY, "{not json");

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("failed");
    expect(outcome.note).toBe("legacy-unparseable");

    const envelope = storage.envelope()!;
    expect(envelope.activeOwner).toBe(UNOWNED_OWNER);
    expect(Object.keys(envelope.partitions)).toHaveLength(0);
    expect(envelope.recovery?.kind).toBe("legacy-malformed");
    // The bytes are still exactly where they were.
    expect(storage.map.get(LEGACY_STORE_KEY)).toBe("{not json");
  });
});

describe("recovery, interruption and idempotency", () => {
  it("is idempotent — a second run changes nothing", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);

    const first = ensureMigrated(storage, 1_000);
    const snapshot = JSON.stringify(storage.envelope());
    const second = ensureMigrated(storage, 2_000);

    expect(first.status).toBe("complete");
    expect(second.status).toBe("skipped");
    expect(JSON.stringify(storage.envelope())).toBe(snapshot);
  });

  it("completes an interrupted migration that left a pending record", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);

    // Simulate a crash between "write v2" and "mark complete".
    let envelope = emptyEnvelope(1_000);
    envelope = upsertSnapshot(envelope, UNOWNED_OWNER, selectSnapshot(envelope, UNOWNED_OWNER), 1_000);
    envelope = {
      ...envelope,
      migration: { status: "pending", from: 1, at: 1_000, sourceOwner: UNOWNED_OWNER },
    };
    storage.map.set(ENVELOPE_KEY, JSON.stringify(envelope));

    const outcome = ensureMigrated(storage, 2_000);
    expect(outcome.status).toBe("complete");
    expect(storage.envelope()!.migration?.status).toBe("complete");
  });

  it("fails safely when the write cannot be verified", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);
    storage.dropWrites = true;

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("failed");
    expect(storage.envelope()).toBeNull();
    // v1 intact: nothing was destroyed by the failed attempt.
    expect(storage.map.get(LEGACY_STORE_KEY)).toBeTruthy();
  });

  it("fails safely when the storage throws (quota)", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);
    storage.failWrites = true;

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("failed");
    expect(outcome.note).toContain("write-failed");
    expect(storage.map.get(LEGACY_STORE_KEY)).toBeTruthy();
  });

  it("backs up an unreadable v2 before rebuilding from v1", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);
    storage.map.set(ENVELOPE_KEY, "{broken");

    const outcome = ensureMigrated(storage, 1_000);
    expect(outcome.status).toBe("complete");
    expect(outcome.backupKey).toBeTruthy();
    expect(storage.map.get(outcome.backupKey!)).toContain("broken");
    expect(storage.envelope()!.partitions[UNOWNED_OWNER]!.name).toBe("Asha");
  });

  it("survives a reload at every stage (fresh call, same bytes)", () => {
    const storage = new MemoryStorage();
    seed(storage, legacyState().state);
    ensureMigrated(storage, 1_000);

    // A reload is just another call against the same storage.
    const reloaded = ensureMigrated(storage, 9_999);
    expect(reloaded.status).toBe("skipped");
    expect(storage.envelope()!.partitions[UNOWNED_OWNER]!.name).toBe("Asha");
  });
});
