// ─────────────────────────────────────────────────────────────
// RUCHI — post-deletion local cleanup (store, Phase P1)
// ─────────────────────────────────────────────────────────────
// Account deletion is the only irreversible action in RUCHI, and P1 changed
// what "local cleanup" may touch: exactly ONE partition — the deleted
// account's. The device's own kitchen and any other account's frozen kitchen
// must survive.
//
// Pinned here:
//
//  1. `resetAfterAccountDeletion` wipes everything that belonged to the
//     deleted account — profile, kitchen, history, nudges, notification
//     prefs — in memory AND from that partition on disk.
//  2. It is not a sign-out: no `anon:<id>` label, no frozen partition left
//     behind for the deleted account.
//  3. It must NEVER call `persist.clearStorage()` (that would delete the whole
//     envelope, i.e. every other owner's data).
//  4. A later state change must not re-persist the deleted data.
//  5. Sign-out is the contrast case: it FREEZES the partition untouched and
//     moves the UI to the device's own kitchen.
// ─────────────────────────────────────────────────────────────

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CookingStatsRow } from "@/lib/auth/supabase-data";
import { memoryStorage, readStoredEnvelope } from "./persistence-harness";

vi.mock("@/lib/engine/analytics", () => ({ track: vi.fn() }));

// No transport in these tests: the store must never reach out during a
// local-state wipe, and nothing here should hit a network.
vi.mock("@/lib/auth/supabase-auth", () => ({
  currentUser: async () => null,
  onAuthChange: () => null,
  signIn: async () => ({ status: "failed", reason: "unconfigured" }),
  signUp: async () => ({ status: "failed", reason: "unconfigured" }),
  signOut: async () => {},
  currentSessionAccessToken: async () => null,
}));

vi.mock("@/lib/auth/supabase-data", () => ({
  fetchProfile: async () => ({ ok: false, reason: "unconfigured" }),
  fetchCompletedMeals: async () => ({ ok: false, reason: "unconfigured" }),
  fetchCookingStats: async () => ({ ok: false, reason: "unconfigured" }),
  fetchRecentCookedMeals: async () => ({ ok: false, reason: "unconfigured" }),
  fetchNotificationPrefs: async () => ({ ok: false, reason: "unconfigured" }),
  upsertProfile: async () => ({ ok: false, reason: "unconfigured" }),
  insertCompletedMeals: async () => ({ ok: false, reason: "unconfigured" }),
  recordStreakDay: async () => ({ ok: false, reason: "unconfigured" }),
  recordCookingCompletion: async () => ({ ok: false, reason: "unconfigured" }),
  pushKitchenMirror: async () => ({ ok: false, reason: "unconfigured" }),
  pushPausedSession: async () => ({ ok: false, reason: "unconfigured" }),
  pushLastAction: async () => ({ ok: false, reason: "unconfigured" }),
  pushAttentionState: async () => ({ ok: false, reason: "unconfigured" }),
  upsertNotificationChannels: async () => ({ ok: false, reason: "unconfigured" }),
  upsertNotificationTypePrefs: async () => ({ ok: false, reason: "unconfigured" }),
  markNotificationEngaged: async () => ({ ok: false, reason: "unconfigured" }),
  insertBetaFeedback: async () => ({ ok: false, reason: "unconfigured" }),
}));

import {
  applyClerkSession,
  disposeAuthListener,
  hydrateLocalPersistence,
  resetOwnerPersistenceForTests,
  useRuchi,
} from "@/lib/store";
import { ensureMigrated } from "@/lib/store/persistence/migration";
import type { MealHistoryEntry } from "@/lib/types";

const ENVELOPE_KEY = "ruchi.store.v2";
const LEGACY_KEY = "ruchi.store.v1";

const ACCOUNT = { id: "user-42", email: "asha@example.com", displayName: "Asha" };
const OWNER_KEY = `user:${ACCOUNT.id}`;

const MEAL: MealHistoryEntry = {
  id: "meal-1",
  recipeId: "egg-maggi",
  recipeName: "Egg Maggi",
  cookedAt: Date.now() - 3_600_000,
  servings: 1,
  proteinG: 14,
  calories: 420,
  cost: 40,
  deliveryCompareCost: 120,
};

const STATS = { totalMeals: 7 } as unknown as CookingStatsRow;

/** The signed-in, data-rich state right before the account is deleted. */
function seedDeletedAccount(): void {
  useRuchi.setState({
    name: "Asha",
    inventory: [{ id: "item-1", ingredientId: "tomato", addedAt: 1 }],
    history: [MEAL],
    nudges: [
      {
        id: "n1",
        kind: "evening-dinner",
        title: "Cook tonight",
        body: "Keep the streak alive",
        createdAt: 2,
        read: false,
      },
    ],
    lastNudges: { "evening-dinner": 2 },
    lastCookedAt: 3,
    cloudSyncAt: 4,
    cloudStats: STATS,
    recentCooked: [MEAL],
    attention: { lastShown: { type: "meal_time", recipeId: "egg-maggi", at: 5 }, suppressionUntil: 6 },
    pausedCooking: { recipeId: "egg-maggi", stepIndex: 1, stepCount: 4, pausedAt: 7 },
    cookingSessionToken: "session-1",
    notificationChannels: { web_push: true },
    notificationTypePrefs: { resume_cooking: true },
    syncError: true,
    authError: "error",
    recoveryMode: true,
    pendingConfirmationEmail: "asha@example.com",
  });
}

/** Boot the device kitchen, then sign account A in — a real partition. */
async function signInAccount(): Promise<void> {
  await hydrateLocalPersistence();
  await applyClerkSession(ACCOUNT);
}

beforeEach(async () => {
  memoryStorage.clear();
  resetOwnerPersistenceForTests();
  disposeAuthListener();
  useRuchi.setState({
    account: null,
    localOwner: null,
    name: "",
    inventory: [],
    history: [],
    lastCookedAt: undefined,
    nudges: [],
    lastNudges: {},
    pausedCooking: null,
    cookingSessionToken: null,
    attention: { lastShown: null, suppressionUntil: null },
    notificationChannels: {},
    notificationTypePrefs: {},
    cloudStats: null,
    recentCooked: [],
    syncError: false,
    authError: null,
    recoveryMode: false,
    pendingConfirmationEmail: null,
  });
  await signInAccount();
  seedDeletedAccount();
});

describe("resetAfterAccountDeletion", () => {
  it("wipes the whole device copy of the deleted account", async () => {
    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
    const s = useRuchi.getState();

    // Identity + cloud mirror
    expect(s.account).toBeNull();
    expect(s.cloudSyncAt).toBeUndefined();
    expect(s.cloudStats).toBeNull();
    expect(s.recentCooked).toEqual([]);
    expect(s.syncError).toBe(false);
    expect(s.authError).toBeNull();

    // Local-only data that belonged to that account
    expect(s.name).toBe("");
    expect(s.inventory).toEqual([]);
    expect(s.history).toEqual([]);
    expect(s.nudges).toEqual([]);
    expect(s.lastNudges).toEqual({});
    expect(s.lastCookedAt).toBeUndefined();

    // Transient lifecycle state
    expect(s.attention).toEqual({ lastShown: null, suppressionUntil: null });
    expect(s.pausedCooking).toBeNull();
    expect(s.cookingSessionToken).toBeNull();
    expect(s.notificationChannels).toEqual({});
    expect(s.notificationTypePrefs).toEqual({});
    expect(s.recoveryMode).toBe(false);
    expect(s.pendingConfirmationEmail).toBeNull();
  });

  it("does NOT re-own deleted data as `anon:<id>` the way signOut used to", async () => {
    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
    expect(useRuchi.getState().localOwner).toBeNull();
    expect(useRuchi.getState().activeOwner).toBe("local:unowned");
  });

  it("removed the deleted account's partition and nothing else", async () => {
    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const envelope = readStoredEnvelope()!;
    expect(envelope.partitions[OWNER_KEY]).toBeUndefined();
    // The envelope itself survives (other owners may live in it) and the app
    // is back on the device's own kitchen.
    expect(envelope.version).toBe(2);
    expect(envelope.activeOwner).toBe("local:unowned");
  });

  it("cannot be undone by a later state change (the wipe sticks)", async () => {
    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    // Any subsequent set() re-persists the current state — this is exactly
    // what used to bring the deleted data back.
    useRuchi.getState().markNudgesRead();
    useRuchi.getState().setPrefs({ budget: 150 });

    const raw = memoryStorage.get(ENVELOPE_KEY);
    expect(raw).toBeTruthy();
    const text = raw as string;
    expect(text).not.toContain("asha@example.com");
    expect(text).not.toContain("Asha");
    expect(text).not.toContain("user-42");
    expect(text).not.toContain("egg-maggi");

    const s = useRuchi.getState();
    expect(s.localOwner).toBeNull();
    expect(s.history).toEqual([]);
    expect(s.inventory).toEqual([]);
    expect(s.name).toBe("");
    // The one change made after the wipe is still honoured.
    expect(s.prefs.budget).toBe(150);
  });

  it("keeps the legacy v1 bytes as a recovery copy", async () => {
    memoryStorage.set(LEGACY_KEY, JSON.stringify({ state: { localOwner: null }, version: 0 }));
    const beforeLegacy = memoryStorage.get(LEGACY_KEY);
    expect(beforeLegacy).toBeTruthy();
    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
    // Device-owned v1 is kept — it is not this account's data to delete.
    expect(memoryStorage.get(LEGACY_KEY)).toBe(beforeLegacy);
    // The deleted account's device partition is gone, so the envelope lands on
    // the device kitchen, not a frozen copy of the deleted account.
    const envelope = readStoredEnvelope()!;
    expect(envelope.partitions[OWNER_KEY]).toBeUndefined();
    expect(envelope.activeOwner).toBe("local:unowned");
  });
});

describe("deletion residue — nothing of the account is recoverable", () => {
  it("removes the account-owned v1 copy, so a later rebuild cannot resurrect it", async () => {
    memoryStorage.set(
      LEGACY_KEY,
      JSON.stringify({ state: { localOwner: ACCOUNT.id, name: "Asha" }, version: 0 }),
    );

    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    // The migration source was the account's own data, so it is gone…
    expect(memoryStorage.has(LEGACY_KEY)).toBe(false);

    // …and the exact failure mode that used to bring the account back (v2
    // unreadable → rebuild from v1) now rebuilds an empty device instead.
    memoryStorage.set(ENVELOPE_KEY, "{not json");
    ensureMigrated();
    const rebuilt = readStoredEnvelope();
    expect(rebuilt).not.toBeNull();
    expect(rebuilt!.partitions[OWNER_KEY]).toBeUndefined();
    expect(Object.keys(rebuilt!.partitions)).toEqual([]);
  });

  it("scrubs the account out of unreadable-envelope backups and keeps other owners", async () => {
    const raw = JSON.stringify({
      version: 2,
      revision: 9,
      activeOwner: OWNER_KEY,
      partitions: {
        [OWNER_KEY]: { name: "Asha" },
        "user:user-99": { name: "Bhavya" },
      },
    });
    const backupKey = `ruchi.store.v2.unreadable.${Date.now()}`;
    memoryStorage.set(backupKey, JSON.stringify({ reason: "invalid", at: 1, raw }));

    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const wrapper = JSON.parse(memoryStorage.get(backupKey) as string) as { raw: string };
    const scrubbed = JSON.parse(wrapper.raw) as {
      version: number;
      revision: number;
      activeOwner: string;
      partitions: Record<string, unknown>;
    };
    expect(scrubbed.partitions[OWNER_KEY]).toBeUndefined();
    expect(scrubbed.partitions["user:user-99"]).toEqual({ name: "Bhavya" });
    expect(scrubbed.activeOwner).toBe("local:unowned");
    expect(scrubbed.version).toBe(2);
    expect(scrubbed.revision).toBe(9);
    // The deleted account is gone; the unrelated owner is preserved.
    expect(Object.keys(scrubbed.partitions)).toContain("user:user-99");
    expect(Object.keys(scrubbed.partitions)).not.toContain(OWNER_KEY);
    // The deleted account is never still the active owner.
    expect(scrubbed.activeOwner).not.toBe(OWNER_KEY);
  });
});

describe("deletion never touches an unrelated partition", () => {
  it("keeps a second account's frozen kitchen intact", async () => {
    // Account B existed on this device before A ever signed in.
    const B = { id: "user-99", email: "b@ruchi.test", displayName: "Bhavya" };
    await applyClerkSession(B);
    useRuchi.setState({ name: "Bhavya", history: [{ ...MEAL, id: "b-meal", recipeName: "Poha" }] });

    // Back to A (a real switch), then delete A.
    await applyClerkSession(ACCOUNT);
    expect(useRuchi.getState().name).toBe("Asha");

    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const envelope = readStoredEnvelope()!;
    expect(envelope.partitions[OWNER_KEY]).toBeUndefined();
    expect(envelope.partitions["user:user-99"]).toBeDefined();
    expect(envelope.partitions["user:user-99"]!.name).toBe("Bhavya");
    expect((envelope.partitions["user:user-99"]!.history as unknown[]).length).toBe(1);
  });

  it("keeps the device's own kitchen intact", async () => {
    await applyClerkSession(null); // sign out: freeze A, show the device kitchen
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
    useRuchi.setState({ name: "Device Kitchen", inventory: [{ id: "i1", ingredientId: "egg", addedAt: 1 }] });

    await applyClerkSession(ACCOUNT);
    useRuchi.getState().resetAfterAccountDeletion();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const envelope = readStoredEnvelope()!;
    expect(envelope.partitions["local:unowned"]!.name).toBe("Device Kitchen");
    expect((envelope.partitions["local:unowned"]!.inventory as unknown[]).length).toBe(1);
  });
});

describe("signOut (contrast case: the account's kitchen is frozen, not deleted)", () => {
  it("freezes A's partition and moves the UI to the device's own kitchen", async () => {
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const s = useRuchi.getState();
    expect(s.account).toBeNull();
    // No relabelling: the signed-out session is NOT the account's leftovers.
    expect(s.localOwner).toBeNull();
    expect(s.activeOwner).toBe("local:unowned");
    expect(s.history).toHaveLength(0);
    expect(s.inventory).toHaveLength(0);
    expect(s.name).toBe("");

    // …while A's kitchen is untouched on disk, ready for A's return.
    const frozen = readStoredEnvelope()!.partitions[OWNER_KEY]!;
    expect(frozen.name).toBe("Asha");
    expect((frozen.history as unknown[]).length).toBe(1);
    expect((frozen.inventory as unknown[]).length).toBe(1);
  });

  it("restores exactly A's data when A signs back in", async () => {
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    await applyClerkSession(ACCOUNT);
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const s = useRuchi.getState();
    expect(s.account?.id).toBe(ACCOUNT.id);
    expect(s.name).toBe("Asha");
    expect(s.inventory).toHaveLength(1);
    expect(s.history).toHaveLength(1);
    expect(s.history[0]!.recipeId).toBe("egg-maggi");
  });
});
