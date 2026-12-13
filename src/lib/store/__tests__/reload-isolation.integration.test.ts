// ─────────────────────────────────────────────────────────────
// RUCHI — reload isolation integration test (Phase P1)
// Seeds device data, runs an unverified session, edits it, then DISCARDS
// both the in-memory store and the in-memory persistence state, rebuilds
// storage from the exact serialized bytes, and verifies ownership + data.
// ────────────────────────────────────────────────────────────

import { beforeEach, describe, expect, it } from "vitest";
import type { AccountUser, IdentityResolution } from "@/lib/auth/identity";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  applyClerkSession,
  hydrateLocalPersistence,
  resetOwnerPersistenceForTests,
  useRuchi,
} from "../index";
import { memoryStorage, readStoredEnvelope, resetMemoryStorage } from "./persistence-harness";

// Canonical UUIDs: both pass isRuchiUserId, so neither session is rejected
// by the identity gate (a rejected identity would make the test vacuous).
const UUID_A = "494ad308-532c-41ea-be17-b6e2438cee24";
const UUID_B = "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a";

const A: AccountUser = { id: UUID_A, email: "a@ruchi.test", displayName: "Asha" };
const B: AccountUser = { id: UUID_B, email: "b@ruchi.test", displayName: "Bhavya" };

const ownerKey = (user: AccountUser) => `user:${user.id}`;
const UNOWNED = "local:unowned";
const ENVELOPE_KEY = "ruchi.store.v2";

const unverified = (user: AccountUser): IdentityResolution => ({
  status: "unverified",
  userId: user.id,
  source: "provisional",
});
const created = (user: AccountUser): IdentityResolution => ({
  status: "created",
  userId: user.id,
  source: "provisional",
});

const neutralState = {
  account: null,
  localOwner: null,
  name: "",
  inventory: [],
  history: [],
  lastCookedAt: undefined,
  prefs: DEFAULT_PREFERENCES,
  nudges: [],
  lastNudges: {},
  notificationChannels: {},
  notificationTypePrefs: {},
  attention: { lastShown: null, suppressionUntil: null },
  pausedCooking: null,
  adoptionNotice: null,
  identityUnavailable: false,
  persistenceError: null,
  cloudSyncAt: undefined,
  cloudStats: null,
  recentCooked: [],
  cookingSessionToken: null,
  syncError: false,
  activeOwner: null,
  persistenceReady: false,
};

function envelope() {
  const stored = readStoredEnvelope();
  if (!stored) throw new Error("expected a serialized ruchi.store.v2 envelope");
  return stored;
}

beforeEach(() => {
  resetMemoryStorage();
  resetOwnerPersistenceForTests();
  useRuchi.setState({ ...neutralState });
});

describe("reload isolation", () => {
  it("reconstructs from serialized storage and keeps provisional edits isolated", async () => {
    // ── 1. Seed genuine device data ──
    await hydrateLocalPersistence();
    useRuchi.setState({ name: "Device Kitchen" });

    expect(useRuchi.getState().activeOwner).toBe(UNOWNED);
    expect(envelope().partitions[UNOWNED]!.name).toBe("Device Kitchen");

    // ── 2. Unverified session + provisional edits ──
    await applyClerkSession(B, unverified(B));
    useRuchi.setState({ name: "Provisional Kitchen" });

    // B is accepted (canonical UUID), not rejected by the identity gate.
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(B));
    expect(useRuchi.getState().name).toBe("Provisional Kitchen");

    // ── 3. Inspect the actual serialized envelope before reload ──
    const before = envelope();
    expect(before.activeOwner).toBe(ownerKey(B));
    expect(before.partitions[UNOWNED]!.name).toBe("Device Kitchen");
    expect(before.partitions[ownerKey(B)]!.name).toBe("Provisional Kitchen");
    const serialized = memoryStorage.get(ENVELOPE_KEY);
    expect(serialized).toBeTruthy();

    // ── 4. Discard the first store/persistence state ──
    resetOwnerPersistenceForTests();
    useRuchi.setState({ ...neutralState });
    // Rebuild storage from the exact serialized bytes: this is the "disk"
    // that a fresh page load would find.
    resetMemoryStorage();
    memoryStorage.set(ENVELOPE_KEY, serialized!);

    // ── 5. Reconstruct a signed-out boot from those bytes ──
    await hydrateLocalPersistence();

    expect(useRuchi.getState().activeOwner).toBe(UNOWNED);
    expect(useRuchi.getState().name).toBe("Device Kitchen");
    expect(useRuchi.getState().persistenceReady).toBe(true);

    const afterReload = envelope();
    expect(afterReload.revision).toBe(before.revision);
    expect(afterReload.partitions[UNOWNED]!.name).toBe("Device Kitchen");
    expect(afterReload.partitions[ownerKey(B)]!.name).toBe("Provisional Kitchen");

    // ── 6. A different verified account signs in ──
    await applyClerkSession(A, created(A));

    // Ownership metadata and visible state are asserted separately.
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    const final = envelope();
    expect(final.activeOwner).toBe(ownerKey(A));
    expect(final.partitions[ownerKey(A)]!.name).toBe("Device Kitchen");
    expect(final.partitions[ownerKey(A)]!.adoptedFrom).toBe(UNOWNED);
    // The device kitchen was released after the verified copy.
    expect(final.partitions[UNOWNED]!.name).toBe("");
    // Provisional data was NOT adopted.
    expect(final.partitions[ownerKey(B)]!.name).toBe("Provisional Kitchen");
    expect(JSON.stringify(final.partitions[ownerKey(A)])).not.toContain("Provisional");
  });
});
