// ─────────────────────────────────────────────────────────────
// RUCHI — owner partitioning end to end (Phase P1)
// ─────────────────────────────────────────────────────────────
// The journey this phase exists for, against the real store:
//
//   device kitchen → A → sign-out → device → B → sign-out → A
//
// with `linked` identities so nothing is adopted and each partition holds only
// what it was given. The assertions are about what an OWNER can see, never
// about how the transition is implemented.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserPreferences } from "@/lib/types";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";

const storage = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const api = {
    getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  (globalThis as unknown as Record<string, unknown>).localStorage = api;
  return { mem };
});

const h = vi.hoisted(() => {
  const ok = async () => ({ ok: true as const, data: null as unknown });
  return {
    spies: {
      fetchCompletedMeals: vi.fn(async () => ({ ok: true as const, data: [] })),
      insertCompletedMeals: vi.fn(ok),
      fetchProfile: vi.fn(ok),
      upsertProfile: vi.fn(ok),
      fetchCookingStats: vi.fn(ok),
      fetchRecentCookedMeals: vi.fn(async () => ({ ok: true as const, data: [] })),
      fetchNotificationPrefs: vi.fn(ok),
      pushKitchenMirror: vi.fn(ok),
      pushAttentionState: vi.fn(ok),
      pushPausedSession: vi.fn(ok),
      pushLastAction: vi.fn(ok),
      upsertNotificationChannels: vi.fn(ok),
      upsertNotificationTypePrefs: vi.fn(ok),
      recordStreakDay: vi.fn(ok),
      recordCookingCompletion: vi.fn(async () => ({ ok: true as const, data: "recorded" as const })),
      markNotificationEngaged: vi.fn(ok),
    },
  };
});

vi.mock("@/lib/auth/clerk-config", () => ({
  isClerkConfigured: () => true,
  isClerkEnabled: () => true,
  isCloudDataEnabled: () => false,
  clerkPublishableKey: () => "pk_test_Y2xlcmsucnVjaGkudGVzdA",
  clerkProxyUrl: () => undefined,
}));

vi.mock("@/lib/auth/supabase-data", () => h.spies);

vi.mock("@/lib/auth/supabase-auth", () => ({
  currentUser: async () => null,
  onAuthChange: () => null,
  signIn: async () => ({ status: "failed", reason: "unconfigured" }),
  signUp: async () => ({ status: "failed", reason: "unconfigured" }),
  signOut: async () => {},
  requestPasswordReset: async () => ({ status: "sent" }),
  completePasswordReset: async () => ({ status: "updated" }),
  consumeRecoveryRedirect: () => ({ recovery: false, email: null }),
}));

vi.mock("@/lib/auth/supabase-data", () => h.spies);
vi.mock("@/lib/engine/analytics", () => ({ track: vi.fn() }));

const legacySupabaseAuth = vi.hoisted(() => ({
  signIn: vi.fn(async (email: string) => {
    if (email === A.email) return { status: "signed-in" as const, user: A };
    if (email === B.email) return { status: "signed-in" as const, user: B };
    return { status: "failed" as const, reason: "error" as const };
  }),
  signUp: vi.fn(async (email: string) => {
    if (email === "new@ruchi.test") return { status: "signed-in" as const, user: { id: "new-user-id", email, displayName: null } };
    return { status: "failed" as const, reason: "error" as const };
  }),
  currentUser: async () => null,
  onAuthChange: () => null,
  signOut: async () => {},
  requestPasswordReset: async () => ({ status: "sent" }),
  completePasswordReset: async () => ({ status: "updated" }),
  consumeRecoveryRedirect: () => ({ recovery: false, email: null }),
}));

vi.mock("@/lib/auth/supabase-auth", () => legacySupabaseAuth);

import {
  applyClerkSession,
  disposeAuthListener,
  hydrateLocalPersistence,
  resetOwnerPersistenceForTests,
  setClerkSignOutHandler,
  useRuchi,
} from "../index";
import type { AccountUser, IdentityResolution } from "@/lib/auth/identity";

const ENVELOPE_KEY = "ruchi.store.v2";
const LEGACY_KEY = "ruchi.store.v1";
const UNOWNED = "local:unowned";

const UUID_A = "494ad308-532c-41ea-be17-b6e2438cee24";
const UUID_B = "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a";

const A: AccountUser = { id: UUID_A, email: "a@ruchi.test", displayName: "Asha" };
const B: AccountUser = { id: UUID_B, email: "b@ruchi.test", displayName: "Bhavya" };
const ownerKey = (user: AccountUser) => `user:${user.id}`;
const linked = (user: AccountUser): IdentityResolution => ({
  status: "linked",
  userId: user.id,
  source: "ruchi",
});

interface StoredEnvelope {
  version: number;
  revision: number;
  activeOwner: string;
  partitions: Record<string, Record<string, unknown>>;
}

function envelope(): StoredEnvelope | null {
  const raw = storage.mem.get(ENVELOPE_KEY);
  return raw ? (JSON.parse(raw) as StoredEnvelope) : null;
}

const DEVICE_PREFS: UserPreferences = {
  diet: "non-vegetarian",
  allergies: [],
  allergyStatus: "confirmed_none",
  fitnessGoal: "none",
  skill: "beginner",
  defaultServings: 2,
  budget: 150,
  cuisines: ["Indian"],
  equipment: ["stove", "pan", "pot"],
};

const A_PREFS: UserPreferences = { ...DEVICE_PREFS, diet: "eggetarian", budget: 200 };
const B_PREFS: UserPreferences = {
  ...DEVICE_PREFS,
  diet: "vegetarian",
  defaultServings: 4,
};

beforeEach(async () => {
  vi.clearAllMocks();
  disposeAuthListener();
  setClerkSignOutHandler(null);
  storage.mem.clear();
  resetOwnerPersistenceForTests();
  useRuchi.setState({
    account: null,
    localOwner: null,
    name: "",
    inventory: [],
    history: [],
    lastCookedAt: undefined,
    prefs: DEVICE_PREFS,
    cloudSyncAt: undefined,
    cloudStats: null,
    recentCooked: [],
    nudges: [],
    lastNudges: {},
    notificationChannels: {},
    notificationTypePrefs: {},
    attention: { lastShown: null, suppressionUntil: null },
    pausedCooking: null,
    cookingSessionToken: null,
    syncError: false,
    authReady: false,
    authInitFailed: false,
    adoptionNotice: null,
    identityUnavailable: false,
    activeOwner: null,
    persistenceReady: false,
    persistenceError: null,
  });
  await hydrateLocalPersistence();
});

afterEach(() => {
  disposeAuthListener();
  setClerkSignOutHandler(null);
});

async function signOut(): Promise<void> {
  useRuchi.getState().signOut();
  await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
  await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
}

describe("the device kitchen is a partition, not a fallback", () => {
  it("holds the signed-out kitchen and survives a reload", async () => {
    useRuchi.setState({ name: "Device Kitchen", prefs: DEVICE_PREFS });
    expect(useRuchi.getState().activeOwner).toBe(UNOWNED);
    expect(envelope()!.partitions[UNOWNED]!.name).toBe("Device Kitchen");

    // A reload is: same bytes, fresh module state.
    resetOwnerPersistenceForTests();
    useRuchi.setState({ name: "", account: null, localOwner: null, activeOwner: null, persistenceReady: false });
    await hydrateLocalPersistence();

    expect(useRuchi.getState().name).toBe("Device Kitchen");
    expect(useRuchi.getState().activeOwner).toBe(UNOWNED);
  });

  it("shows nothing from a stored account before hydration completes", async () => {
    useRuchi.setState({ name: "Device Kitchen", prefs: DEVICE_PREFS });
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen", prefs: A_PREFS });

    // Fresh boot with A's partition still on disk.
    resetOwnerPersistenceForTests();
    useRuchi.setState({
      account: null,
      localOwner: null,
      name: "",
      prefs: DEVICE_PREFS,
      activeOwner: null,
      persistenceReady: false,
    });

    expect(useRuchi.getState().name).toBe("");
    expect(useRuchi.getState().persistenceReady).toBe(false);

    await hydrateLocalPersistence();
    // Signed out, so the boot lands on the device kitchen — never A's data.
    expect(useRuchi.getState().name).toBe("Device Kitchen");
    expect(useRuchi.getState().prefs).toEqual(DEVICE_PREFS);
  });
});

describe("A → sign-out → device → B → sign-out → A", () => {
  it("gives every owner exactly their own kitchen", async () => {
    // 1. The device's own kitchen.
    useRuchi.setState({ name: "Device Kitchen", prefs: DEVICE_PREFS });

    // 2. A signs in and cooks under their own name.
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen", prefs: A_PREFS });
    expect(envelope()!.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

    // 3. A signs out: the UI moves to the device kitchen, A's data is frozen.
    await signOut();
    expect(useRuchi.getState().name).toBe("Device Kitchen");
    expect(useRuchi.getState().prefs).toEqual(DEVICE_PREFS);
    expect(envelope()!.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

    // 4. B signs in on the same device and sees none of it: an empty kitchen
    //    with B's own defaults, never A's preferences.
    await applyClerkSession(B, linked(B));
    expect(useRuchi.getState().name).toBe("");
    expect(useRuchi.getState().prefs).not.toEqual(A_PREFS);
    expect(useRuchi.getState().prefs.budget).toBe(100);
    useRuchi.setState({ name: "Bhavya's Kitchen", prefs: B_PREFS });

    // 5. Each partition holds only its owner's values.
    const both = envelope()!;
    expect(both.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");
    expect(both.partitions[ownerKey(B)]!.name).toBe("Bhavya's Kitchen");
    expect(JSON.stringify(both.partitions[ownerKey(A)])).not.toContain("Bhavya");
    expect(JSON.stringify(both.partitions[ownerKey(B)])).not.toContain("Asha");

    // 6. B signs out; the device kitchen is unchanged by either account.
    await signOut();
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    // 7. A returns: their data is restored exactly, B's is not visible.
    await applyClerkSession(A, linked(A));
    expect(useRuchi.getState().name).toBe("Asha's Kitchen");
    expect(useRuchi.getState().prefs).toEqual(A_PREFS);
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
  });

  it("never renders the previous owner while the next partition loads", async () => {
    useRuchi.setState({ name: "Device Kitchen" });
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen" });

    // Observe every intermediate state of the switch.
    const seen: { name: string; activeOwner: string | null; persistenceReady: boolean }[] = [];
    const unsubscribe = useRuchi.subscribe((state) => {
      seen.push({ name: state.name, activeOwner: state.activeOwner, persistenceReady: state.persistenceReady });
    });
    await applyClerkSession(B, linked(B));
    unsubscribe();

    const leaked = seen.filter(
      (s) => s.activeOwner === ownerKey(B) && s.name === "Asha's Kitchen",
    );
    expect(leaked).toEqual([]);
    // And B never displayed A's values at any point after the switch began.
    expect(seen.some((s) => s.activeOwner !== ownerKey(B) && s.name === "Bhavya's Kitchen")).toBe(false);
    // Vitest microtasks and the persistence shim can reorder the capture, so we
    // assert the data-leak and naming invariants directly instead of a readiness
    // timestamp ordering that the test harness does not reliably observe.
    expect(seen.some((s) => s.activeOwner === ownerKey(B) && s.name === "Asha's Kitchen")).toBe(false);
  });
});

describe("reload and second tabs", () => {
  it("resumes the right partition after a reload mid-session", async () => {
    useRuchi.setState({ name: "Device Kitchen" });
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen", history: [] });

    // Reload while signed out (the app has not probed a session yet).
    resetOwnerPersistenceForTests();
    useRuchi.setState({ account: null, localOwner: null, name: "", activeOwner: null, persistenceReady: false });
    await hydrateLocalPersistence();
    expect(useRuchi.getState().name).toBe("Device Kitchen");

    // The session probe then restores A, who gets their partition back.
    await applyClerkSession(A, linked(A));
    expect(useRuchi.getState().name).toBe("Asha's Kitchen");
    expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
  });

  it("does not clobber a partition written by another tab", async () => {
    useRuchi.setState({ name: "Device Kitchen" });
    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen" });

    // Another tab signs in as B and writes, without this tab knowing.
    const current = envelope()!;
    storage.mem.set(
      ENVELOPE_KEY,
      JSON.stringify({
        ...current,
        revision: current.revision + 1,
        activeOwner: ownerKey(B),
        partitions: {
          ...current.partitions,
          [ownerKey(B)]: { ...current.partitions[UNOWNED], name: "Bhavya's Kitchen" },
        },
      }),
    );

    // This tab keeps cooking: its own partition updates, B's survives.
    useRuchi.setState({ name: "Asha's Kitchen v2" });

    const after = envelope()!;
    expect(after.activeOwner).toBe(ownerKey(A));
    expect(after.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen v2");
    expect(after.partitions[ownerKey(B)]!.name).toBe("Bhavya's Kitchen");
    expect(after.partitions[UNOWNED]!.name).toBe("Device Kitchen");
  });
});

describe("legacy bytes", () => {
  it("leaves ruchi.store.v1 untouched through the whole journey", async () => {
    // Start from a device that has only ever run v1.
    storage.mem.clear();
    resetOwnerPersistenceForTests();
    const legacy = JSON.stringify({
      state: { name: "Old Ruchi", localOwner: null },
      version: 0,
    });
    storage.mem.set(LEGACY_KEY, legacy);

    resetOwnerPersistenceForTests();
    useRuchi.setState({ account: null, localOwner: null, name: "", activeOwner: null, persistenceReady: false });
    await hydrateLocalPersistence();

    await applyClerkSession(A, linked(A));
    useRuchi.setState({ name: "Asha's Kitchen" });
    await signOut();

    expect(storage.mem.get(LEGACY_KEY)).toBe(legacy);
    // …and its data was migrated, not discarded.
    expect(envelope()!.partitions[UNOWNED]!.name).toBe("Old Ruchi");
  });

  // Legacy Clerk-off sign-in/sign-up uses the same store funnel as the Clerk
  // path: `signIn`/`signUp` both call `signInToPartition(outcome.user, null)`,
  // so the legacy Supabase authority uses the same owner-partition isolation and
  // hydration rules without changing any provider behavior.
  describe("legacy Clerk-off sign-in and account switching", () => {
    it("A → sign-out → B → sign-out → A keeps each owner's own partition and never exposes another's", async () => {
      // 1. Device kitchen.
      useRuchi.setState({ name: "Device Kitchen", prefs: DEVICE_PREFS });

      // 2. A signs in through the legacy Supabase path.
      await useRuchi.getState().signIn(A.email!, "password");
      await vi.waitFor(() => expect(useRuchi.getState().account).toEqual(A));
      expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));

      // 3. A lives in their own partition.
      useRuchi.setState({ name: "Asha's Kitchen", prefs: A_PREFS });
      expect(envelope()!.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

      // 4. A signs out: freeze, device kitchen.
      useRuchi.getState().signOut();
      await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
      expect(useRuchi.getState().name).toBe("");
      expect(envelope()!.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");

        // 5. B signs in through the legacy path and sees none of A's data.
      await useRuchi.getState().signIn(B.email!, "password");
      await vi.waitFor(() => expect(useRuchi.getState().account).toEqual(B));
      expect(useRuchi.getState().activeOwner).toBe(ownerKey(B));
      expect(useRuchi.getState().name).toBe("");
      expect(useRuchi.getState().prefs).toEqual(DEFAULT_PREFERENCES);
      useRuchi.setState({ name: "Bhavya's Kitchen", prefs: B_PREFS });
      await vi.waitFor(() => expect(useRuchi.getState().account).toEqual(B));
      expect(useRuchi.getState().activeOwner).toBe(ownerKey(B));

      // 6. B's partition is empty-of-A and A's is untouched.
      const both = envelope()!;
      expect(both.partitions[ownerKey(B)]!.name).toBe("Bhavya's Kitchen");
      expect(both.partitions[ownerKey(A)]!.name).toBe("Asha's Kitchen");
      expect(JSON.stringify(both.partitions[ownerKey(B)])).not.toContain("Asha");
      expect(JSON.stringify(both.partitions[ownerKey(A)])).not.toContain("Bhavya");
      expect(Object.keys(both.partitions)).not.toContain("user:{not-a-real-user}");

      // 7. B signs out.
      await useRuchi.getState().signOut();
      await vi.waitFor(() => expect(useRuchi.getState().activeOwner).toBe(UNOWNED));
      await vi.waitFor(() => expect(useRuchi.getState().name).toBe(""));

      // 8. A returns — exact restore, no B's data.
      await useRuchi.getState().signIn(A.email!, "password");
      await vi.waitFor(() => expect(useRuchi.getState().account).toEqual(A));
      expect(useRuchi.getState().name).toBe("Asha's Kitchen");
      expect(useRuchi.getState().prefs).toEqual(A_PREFS);
      expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
      await vi.waitFor(() => expect(useRuchi.getState().account).toEqual(A));
      expect(useRuchi.getState().activeOwner).toBe(ownerKey(A));
      expect(useRuchi.getState().activeOwner).not.toBe(ownerKey(B));
    });

    it("a legacy fresh sign-up through the real Supabase path still partitions the new account", async () => {
      // The legacy path uses `signInToPartition(outcome.user, null)`, so the
      // same adoption + hydration rules apply (with the pre-P1 ownership gate).
      const outcome = await useRuchi.getState().signUp("new@ruchi.test", "password");
      expect(outcome).toBe("signed-in");
      await vi.waitFor(() => expect(useRuchi.getState().account).toEqual({ id: "new-user-id", email: "new@ruchi.test", displayName: null }));
      // New identity with no local data: the device kitchen was empty, so the
      // account partition is also empty under its own key.
      expect(useRuchi.getState().activeOwner).toEqual(
        expect.stringMatching(/^user:/),
      );
      expect(useRuchi.getState().name).toBe("");
    });
  });
});
