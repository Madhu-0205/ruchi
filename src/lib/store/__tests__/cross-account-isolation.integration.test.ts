// ─────────────────────────────────────────────────────────────
// RUCHI — cross-account isolation integration test (Phase P1)
// A → sign out → B → sign out → A against real serialized storage.
// Uses `linked` identities so nothing is adopted and each assertion is
// about partition ownership, not the adoption path (covered elsewhere).
// Both ids are canonical UUIDs, so a pass cannot come from the identity
// gate rejecting the test identity.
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
import { readStoredEnvelope, resetMemoryStorage } from "./persistence-harness";

const UUID_A = "494ad308-532c-41ea-be17-b6e2438cee24";
const UUID_B = "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a";

const A: AccountUser = { id: UUID_A, email: "a@ruchi.test", displayName: "Asha" };
const B: AccountUser = { id: UUID_B, email: "b@ruchi.test", displayName: "Bhavya" };

const ownerKey = (user: AccountUser) => `user:${user.id}`;
const UNOWNED = "local:unowned";

const linked = (user: AccountUser): IdentityResolution => ({
  status: "linked",
  userId: user.id,
  source: "ruchi",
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

async function signOutToDevice(): Promise<void> {
  useRuchi.getState().signOut();
  await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
  await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
}

beforeEach(() => {
  resetMemoryStorage();
  resetOwnerPersistenceForTests();
  useRuchi.setState({ ...neutralState });
});

describe("cross-account persistence isolation", () => {
  it("A → sign out → B → sign out → A keeps each partition private", async () => {
    // Device kitchen.
    await hydrateLocalPersistence();
    useRuchi.setState({ name: "Device Kitchen" });

    // ── A signs in and writes ──
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen", prefs: { ...DEFAULT_PREFERENCES, budget: 200 } });

    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("Asha's Kitchen");
    expect(envelope().partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

    // ── A signs out: device kitchen, A frozen ──
    await signOutToDevice();
    expect(useRuchi.getState().name).toBe("Device Kitchen");
    expect(envelope().partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

    // ── B signs in: sees only their own empty kitchen ──
    await applyClerkSession(B, linked(B));

    expect(useRuchi.getState().activeOwner).toBe(ownerKey(B));
    expect(useRuchi.getState().name).toBe("");
    expect(useRuchi.getState().prefs.budget).toBe(DEFAULT_PREFERENCES.budget);
    expect(envelope().partitions[ownerKey(B)]!.name).toBe("");

    useRuchi.setState({
      name: "Bhavya's Kitchen",
      prefs: { ...DEFAULT_PREFERENCES, diet: "vegetarian" },
    });

    const both = envelope();
    expect(both.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");
    expect(both.partitions[ownerKey(B)]!.name).toBe("Bhavya's Kitchen");
    expect(JSON.stringify(both.partitions[ownerKey(A)])).not.toContain("Bhavya");
    expect(JSON.stringify(both.partitions[ownerKey(B)])).not.toContain("Asha");
    // The device kitchen was never overwritten by either account.
    expect(both.partitions[UNOWNED]!.name).toBe("Device Kitchen");

    // ── B signs out ──
    await signOutToDevice();
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    // ── A returns: exact restore, B invisible ──
    await applyClerkSession(A, linked(A));

    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
    expect(useRuchi.getState().name).toBe("Asha's Kitchen");
    expect(useRuchi.getState().prefs.budget).toBe(200);

    const final = envelope();
    expect(final.activeOwner).toBe(ownerKey(A));
    expect(final.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");
    expect(final.partitions[ownerKey(B)]!.name).toBe("Bhavya's Kitchen");
    expect(JSON.stringify(final.partitions[ownerKey(A)])).not.toContain("Bhavya");
  });
});
