// ─────────────────────────────────────────────────────────────
// RUCHI — storage adapter: atomic writes, stale detection, failures
// ─────────────────────────────────────────────────────────────
// `persist` only ever sees one owner's slice. The adapter is what makes that
// safe, and each guarantee gets a test here:
//
//   • nothing is written before an owner is armed (no defaults over real data)
//   • a write re-reads the LATEST envelope (another owner/tab is preserved)
//   • a write during a transition is dropped, not misdirected
//   • a stale stored revision aborts instead of guessing
//   • quota / write failures are counted, never thrown at the caller
//   • "remove" deletes one partition, never the whole document
//   • unreadable bytes are backed up, not overwritten

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENVELOPE_KEY,
  SCHEMA_VERSION,
  UNREADABLE_KEY_PREFIX,
  emptyEnvelope,
  upsertSnapshot,
  validateEnvelope,
  type OwnerSnapshot,
  type StoreEnvelope,
} from "../envelope";
import {
  armPersistence,
  currentActiveOwner,
  disarmPersistence,
  ownerPartitionStorage,
  persistenceDiagnostics,
  resetPersistenceForTests,
  resumePersistenceWrites,
  suspendPersistenceWrites,
} from "../storage";

const UUID_A = "494ad308-532c-41ea-be17-b6e2438cee24";
const UUID_B = "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a";
const OWNER_A = `user:${UUID_A}`;
const OWNER_B = `user:${UUID_B}`;
const UNOWNED = "local:unowned";

class BrowserStorage {
  map = new Map<string, string>();
  failWrites = false;
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new Error("QuotaExceededError");
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

let browser: BrowserStorage;

function snapshot(over: Partial<OwnerSnapshot> = {}): OwnerSnapshot {
  return {
    name: "Asha",
    inventory: [],
    prefs: {
      diet: "eggetarian",
      allergies: [],
      allergyStatus: "needs_review",
      fitnessGoal: "none",
      skill: "beginner",
      defaultServings: 1,
      budget: 100,
      cuisines: ["Indian"],
      equipment: ["stove", "pan", "pot"],
    },
    history: [],
    attention: { lastShown: null, suppressionUntil: null },
    pausedCooking: null,
    notificationChannels: {},
    notificationTypePrefs: {},
    nudges: [],
    lastNudges: {},
    updatedAt: 1,
    ...over,
  };
}

function seedEnvelope(build: (envelope: StoreEnvelope) => StoreEnvelope): StoreEnvelope {
  const now = 1_000;
  const envelope = build(emptyEnvelope(now));
  browser.map.set(ENVELOPE_KEY, JSON.stringify(envelope));
  return envelope;
}

function storedEnvelope(): StoreEnvelope {
  return JSON.parse(browser.map.get(ENVELOPE_KEY) as string) as StoreEnvelope;
}

function persistPayload(state: Record<string, unknown>): string {
  return JSON.stringify({ state, version: SCHEMA_VERSION });
}

/** The 11 fields `partialize` sends. */
function sliceFrom(snap: OwnerSnapshot): Record<string, unknown> {
  const { updatedAt: _updatedAt, adoptedFrom: _adoptedFrom, ...fields } = snap;
  return fields;
}

beforeEach(() => {
  browser = new BrowserStorage();
  (globalThis as unknown as Record<string, unknown>).localStorage = browser;
  resetPersistenceForTests();
  vi.useRealTimers();
});

describe("arming", () => {
  it("refuses to write before an owner is known", () => {
    seedEnvelope((e) => upsertSnapshot(e, UNOWNED, snapshot({ name: "Device" }), 1));

    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "Default" }))));

    // The seeded partition is untouched: no defaults overwrote it.
    expect(storedEnvelope().partitions[UNOWNED]!.name).toBe("Device");
  });

  it("reports the armed owner", () => {
    armPersistence(OWNER_A);
    expect(currentActiveOwner()).toBe(OWNER_A);
    expect(persistenceDiagnostics().armed).toBe(true);
    disarmPersistence();
    expect(persistenceDiagnostics().armed).toBe(false);
  });
});

describe("reads", () => {
  it("returns only the active owner's partition", () => {
    seedEnvelope((e) => {
      const withA = upsertSnapshot(e, OWNER_A, snapshot({ name: "Asha" }), 1);
      return upsertSnapshot(withA, OWNER_B, snapshot({ name: "Bhavya" }), 2);
    });

    armPersistence(OWNER_A);
    const raw = ownerPartitionStorage.getItem(ENVELOPE_KEY) as string;
    const parsed = JSON.parse(raw) as { state: OwnerSnapshot; version: number };

    expect(parsed.state.name).toBe("Asha");
    expect(parsed.version).toBe(SCHEMA_VERSION);
    expect(raw).not.toContain("Bhavya");
  });

  it("returns null (and records it) for an unreadable envelope", () => {
    browser.map.set(ENVELOPE_KEY, "{broken");
    armPersistence(UNOWNED);
    expect(ownerPartitionStorage.getItem(ENVELOPE_KEY)).toBeNull();
    expect(persistenceDiagnostics().corruptEnvelope).toBe(true);
  });
});

describe("writes", () => {
  it("re-reads the latest envelope so another owner is preserved", () => {
    seedEnvelope((e) => upsertSnapshot(e, OWNER_A, snapshot({ name: "Asha" }), 1));
    armPersistence(OWNER_A);
    ownerPartitionStorage.getItem(ENVELOPE_KEY); // learns revision 1

    // Another tab writes owner B after our read.
    const latest = storedEnvelope();
    browser.map.set(
      ENVELOPE_KEY,
      JSON.stringify(upsertSnapshot(latest, OWNER_B, snapshot({ name: "Bhavya" }), 5)),
    );

    ownerPartitionStorage.setItem(
      ENVELOPE_KEY,
      persistPayload(sliceFrom(snapshot({ name: "Asha Renamed" }))),
    );

    const after = storedEnvelope();
    expect(after.partitions[OWNER_A]!.name).toBe("Asha Renamed");
    expect(after.partitions[OWNER_B]!.name).toBe("Bhavya");
  });

  it("keeps a single-snapshot write: revision advances by exactly one", () => {
    seedEnvelope((e) => upsertSnapshot(e, OWNER_A, snapshot(), 1));
    armPersistence(OWNER_A);
    const before = storedEnvelope().revision;

    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "New" }))));

    expect(storedEnvelope().revision).toBe(before + 1);
  });

  it("preserves the partition's provenance marker across ordinary writes", () => {
    seedEnvelope((e) =>
      upsertSnapshot(e, OWNER_A, { ...snapshot({ name: "Adopted" }), adoptedFrom: UNOWNED }, 1),
    );
    armPersistence(OWNER_A);
    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "Edited" }))));

    expect(storedEnvelope().partitions[OWNER_A]!.adoptedFrom).toBe(UNOWNED);
  });

  it("drops writes while a transition is suspended", () => {
    seedEnvelope((e) => upsertSnapshot(e, OWNER_A, snapshot({ name: "Before" }), 1));
    armPersistence(OWNER_A);
    const frozen = JSON.stringify(storedEnvelope());

    suspendPersistenceWrites();
    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "During" }))));
    expect(JSON.stringify(storedEnvelope())).toBe(frozen);

    resumePersistenceWrites();
    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "After" }))));
    expect(storedEnvelope().partitions[OWNER_A]!.name).toBe("After");
  });

  it("aborts a stale write instead of overwriting a newer document", () => {
    seedEnvelope((e) => upsertSnapshot(e, OWNER_A, snapshot({ name: "Asha" }), 1));
    armPersistence(OWNER_A);
    ownerPartitionStorage.getItem(ENVELOPE_KEY); // lastSeen = 1

    // The stored envelope goes backwards (device restore / other tab).
    const restored = upsertSnapshot(emptyEnvelope(500), OWNER_A, snapshot({ name: "Older" }), 500);
    browser.map.set(ENVELOPE_KEY, JSON.stringify({ ...restored, revision: 0 }));
    const frozen = JSON.stringify(storedEnvelope());

    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "Mine" }))));

    expect(JSON.stringify(storedEnvelope())).toBe(frozen);
    expect(persistenceDiagnostics().staleWrites).toBe(1);
    expect(persistenceDiagnostics().lastError).toBe("stale-revision");
  });
});

describe("failures", () => {
  it("counts a quota failure and never throws", () => {
    seedEnvelope((e) => upsertSnapshot(e, OWNER_A, snapshot({ name: "Asha" }), 1));
    armPersistence(OWNER_A);
    browser.failWrites = true;

    expect(() =>
      ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "X" })))),
    ).not.toThrow();

    expect(persistenceDiagnostics().writeFailures).toBe(1);
    browser.failWrites = false;
    // The last known-good snapshot survived.
    expect(storedEnvelope().partitions[OWNER_A]!.name).toBe("Asha");
  });

  it("backs up unreadable bytes instead of replacing them", () => {
    browser.map.set(ENVELOPE_KEY, "{broken");
    armPersistence(UNOWNED);

    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "X" }))));

    expect(browser.map.get(ENVELOPE_KEY)).toBe("{broken");
    const backupKey = [...browser.map.keys()].find((k) => k.startsWith(UNREADABLE_KEY_PREFIX));
    expect(backupKey).toBeDefined();
    expect(browser.map.get(backupKey!)).toContain("broken");
  });

  it("reports a missing envelope rather than inventing one", () => {
    armPersistence(OWNER_A);
    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot())));
    expect(persistenceDiagnostics().lastError).toBe("missing-envelope");
  });
});

describe("removeItem", () => {
  it("deletes only the loaded owner's partition", () => {
    seedEnvelope((e) => {
      const withA = upsertSnapshot(e, OWNER_A, snapshot({ name: "Asha" }), 1);
      return upsertSnapshot(withA, OWNER_B, snapshot({ name: "Bhavya" }), 2);
    });
    armPersistence(OWNER_A);

    ownerPartitionStorage.removeItem(ENVELOPE_KEY);

    const after = storedEnvelope();
    expect(after.partitions[OWNER_A]).toBeUndefined();
    expect(after.partitions[OWNER_B]!.name).toBe("Bhavya");
    // The document itself is still valid.
    expect(validateEnvelope(after, 1_000).ok).toBe(true);
  });
});

describe("failure observability", () => {
  it("counts unreadable-envelope backups when a corrupt envelope stays in place", () => {
    browser.map.set(ENVELOPE_KEY, "{broken");
    armPersistence(UNOWNED);

    ownerPartitionStorage.getItem(ENVELOPE_KEY);
    // Stub reads the broken envelope; a subsequent write must back it up.
    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot())));

    expect(browser.map.get(ENVELOPE_KEY)).toBe("{broken");
    const backupKey = [...browser.map.keys()].find((k) => k.startsWith(UNREADABLE_KEY_PREFIX));
    expect(backupKey).toBeDefined();
    expect(persistenceDiagnostics().unreadableBackupsCreated).toBeGreaterThanOrEqual(1);
  });

  it("never replaces an unreadable envelope with a partial envelope", () => {
    browser.map.set(ENVELOPE_KEY, "{broken");
    armPersistence(UNOWNED);

    ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "X" }))));

    expect(browser.map.get(ENVELOPE_KEY)).toBe("{broken");
    // The adapter must not parse the broken value as JSON and replace it with a
    // partial envelope. It must leave the raw malformed string intact.
    expect(typeof browser.map.get(ENVELOPE_KEY)).toBe("string");
    expect(browser.map.get(ENVELOPE_KEY)).not.toContain('"state"');
    expect(persistenceDiagnostics().corruptEnvelope).toBe(true);
  });

  it("reports quota failures as sanitised counts, not user content", () => {
    seedEnvelope((e) => upsertSnapshot(e, OWNER_A, snapshot({ name: "Asha" }), 1));
    armPersistence(OWNER_A);
    browser.failWrites = true;

    expect(() =>
      ownerPartitionStorage.setItem(ENVELOPE_KEY, persistPayload(sliceFrom(snapshot({ name: "X" })))),
    ).not.toThrow();

    expect(persistenceDiagnostics().writeFailures).toBe(1);
    expect(typeof persistenceDiagnostics().lastError).toBe("string");
    browser.failWrites = false;
  });
});
