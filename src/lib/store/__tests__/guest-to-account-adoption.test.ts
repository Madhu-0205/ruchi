// ─────────────────────────────────────────────────────────────
// RUCHI — adoption regression tests (Phase P1)
// Every test starts from empty storage and a neutral in-memory store,
// hydrates before seeding, and asserts BOTH the serialized envelope
// (ownership metadata) and the visible state.
// ────────────────────────────────────────────────────────────

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountUser, IdentityResolution } from "@/lib/auth/identity";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  applyClerkSession,
  hydrateLocalPersistence,
  resetOwnerPersistenceForTests,
  useRuchi,
} from "../index";
import { memoryStorage, readStoredEnvelope, resetMemoryStorage } from "./persistence-harness";

// ── test data (canonical UUIDs accepted by isRuchiUserId) ────

const UUID_A = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const UUID_B = "b2c3d4e5-f6a7-8901-bcde-f12345678901";

const A: AccountUser = { id: UUID_A, email: "a@ruchi.test", displayName: "Asha" };
const B: AccountUser = { id: UUID_B, email: "b@ruchi.test", displayName: "Bhavya" };

const ownerKey = (user: AccountUser) => `user:${user.id}`;
const UNOWNED = "local:unowned";

const created = (user: AccountUser): IdentityResolution => ({
  status: "created",
  userId: user.id,
  source: "provisional",
});
const linked = (user: AccountUser): IdentityResolution => ({
  status: "linked",
  userId: user.id,
  source: "ruchi",
});
const unverified = (user: AccountUser): IdentityResolution => ({
  status: "unverified",
  userId: user.id,
  source: "provisional",
});

/** Every owner-scoped field at its empty value (no test-to-test bleed). */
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

/** Fresh device: empty storage, neutral store, hydrated device kitchen. */
async function bootDevice(): Promise<void> {
  resetMemoryStorage();
  resetOwnerPersistenceForTests();
  useRuchi.setState({ ...neutralState });
  await hydrateLocalPersistence();
}

beforeEach(() => {
  resetMemoryStorage();
  resetOwnerPersistenceForTests();
  useRuchi.setState({ ...neutralState });
});

describe("adoption regression — genuine kitchen adoption", () => {
  it("adopts genuine device data into a newly created verified account", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    await applyClerkSession(A, created(A));

    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    const env = envelope();
    expect(env.activeOwner).toBe(ownerKey(A));
    expect(env.partitions[ownerKey(A)]!.name).toBe("Device Kitchen");
    expect(env.partitions[ownerKey(A)]!.adoptedFrom).toBe(UNOWNED);
    // The origin is released after a verified copy, so the next signed-out
    // session cannot see the account's kitchen.
    expect(env.partitions[UNOWNED]!.name).toBe("");
  });
});

describe("adoption regression — unverified identities", () => {
  it("does not adopt device data; the device partition is untouched", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    await applyClerkSession(B, unverified(B));

    // B is a valid canonical id, so the identity gate did NOT reject them.
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(B));
    // B gets a dedicated, non-adoptable partition seeded from the device.
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    const env = envelope();
    expect(env.partitions[UNOWNED]!.name).toBe("Device Kitchen");
    expect(env.partitions[ownerKey(B)]!.name).toBe("Device Kitchen");
    expect(env.partitions[ownerKey(B)]!.adoptedFrom).toBeUndefined();
  });

  it("keeps unverified edits in their own partition", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    await applyClerkSession(B, unverified(B));
    useRuchi.setState({ name: "Provisional Kitchen" });

    const env = envelope();
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(B));
    expect(useRuchi.getState().name).toBe("Provisional Kitchen");
    expect(env.partitions[ownerKey(B)]!.name).toBe("Provisional Kitchen");
    expect(env.partitions[UNOWNED]!.name).toBe("Device Kitchen");
  });
});

describe("adoption regression — provisional edits are never adopted", () => {
  it("another verified account receives only the device kitchen", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    await applyClerkSession(B, unverified(B));
    useRuchi.setState({ name: "Provisional Kitchen" });

    // End B's session: the next account then evaluates the device kitchen,
    // never B's provisional partition.
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    await applyClerkSession(A, created(A));

    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    const env = envelope();
    expect(env.partitions[ownerKey(A)]!.name).toBe("Device Kitchen");
    expect(env.partitions[ownerKey(A)]!.adoptedFrom).toBe(UNOWNED);
    // Provisional edits remain isolated in B's own partition.
    expect(env.partitions[ownerKey(B)]!.name).toBe("Provisional Kitchen");
    expect(JSON.stringify(env.partitions[ownerKey(A)])).not.toContain("Provisional");
  });
});

describe("adoption regression — failed adoption does not destroy the source", () => {
  it("preserves the device partition when the destination is occupied", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    // A already has data under their own partition.
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen" });

    // Return to the device kitchen, then attempt created-A adoption.
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    await applyClerkSession(A, created(A));

    // Occupied destination: no copy, source intact, existing data intact.
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("Asha's Kitchen");
    expect(useRuchi.getState().adoptionNotice).not.toBeNull();

    const env = envelope();
    expect(env.partitions[UNOWNED]!.name).toBe("Device Kitchen");
    expect(env.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");
    expect(env.partitions[ownerKey(A)]!.adoptedFrom).toBeUndefined();
  });
});

describe("adoption regression — linked identities", () => {
  it("never auto-adopts device data", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    await applyClerkSession(A, linked(A));

    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("");
    expect(useRuchi.getState().adoptionNotice).not.toBeNull();

    const env = envelope();
    expect(env.partitions[UNOWNED]!.name).toBe("Device Kitchen");
    expect(env.partitions[ownerKey(A)]!.name).toBe("");
  });
});

describe("adoption regression — ambiguous ownership", () => {
  it("fails closed: ambiguous legacy data is isolated and never adopted", async () => {
    resetMemoryStorage();
    resetOwnerPersistenceForTests();
    useRuchi.setState({ ...neutralState });
    // A v1 owner label that cannot name a partition.
    memoryStorage.set(
      "ruchi.store.v1",
      JSON.stringify({
        state: { name: "Mystery Kitchen", localOwner: "not-a-ruchi-account!" },
        version: 0,
      }),
    );

    await hydrateLocalPersistence();

    // Nothing ambiguous is shown; the device kitchen is the active owner.
    expect(useRuchi.getState().activeOwner).toBe(UNOWNED);
    expect(useRuchi.getState().name).toBe("");

    let env = envelope();
    const legacyKey = "legacy:not-a-ruchi-account!";
    expect(env.partitions[legacyKey]!.name).toBe("Mystery Kitchen");

    // A verified account does not receive it either.
    await applyClerkSession(A, created(A));
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("");

    env = envelope();
    expect(env.partitions[legacyKey]!.name).toBe("Mystery Kitchen");
    expect(JSON.stringify(env.partitions[ownerKey(A)])).not.toContain("Mystery");
  });
});

describe("adoption regression — sign-out and restore", () => {
  it("freezes the account partition and restores it on re-sign-in", async () => {
    await bootDevice();
    useRuchi.setState({ name: "Device Kitchen" });

    await applyClerkSession(A, linked(A));
    useRuchi.setState({
      name: "Asha's Kitchen",
      prefs: { ...DEFAULT_PREFERENCES, diet: "eggetarian" },
    });

    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    expect(useRuchi.getState().name).toBe("Device Kitchen");
    expect(envelope().partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

    await applyClerkSession(A, linked(A));
    expect(useRuchi.getState().name).toBe("Asha's Kitchen");
    expect(useRuchi.getState().prefs.diet).toBe("eggetarian");
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
  });
});
