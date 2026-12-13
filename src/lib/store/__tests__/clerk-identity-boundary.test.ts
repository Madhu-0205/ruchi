// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk identity boundary at the store
// ─────────────────────────────────────────────────────────────
// Phase 3.1 moves the *authority* for authentication to Clerk while the store
// keeps the RUCHI UUID as its identity. These tests pin the four behaviours
// that decide whether a user's local cooking history survives the change:
//
//   1. with Clerk configured, the Supabase auth listener never attaches;
//   2. the session still settles (bounded) even if Clerk never reports;
//   3. the resolved UUID — not the Clerk subject — becomes `AccountUser.id`;
//   4. a genuine owner change neutralises local data, the same owner does not.
//
// The cloud data layer is mocked and asserted to be untouched: with Clerk
// owning identity there is no Supabase session to authorize it.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage, readStoredEnvelope } from "./persistence-harness";

vi.hoisted(() => {
  (globalThis as unknown as Record<string, unknown>).localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
});

const h = vi.hoisted(() => {
  const ok = async () => ({ ok: true as const, data: null as unknown });
  const spies = {
    currentUser: vi.fn(async () => null),
    onAuthChange: vi.fn(() => null),
    supabaseSignIn: vi.fn(async () => ({ status: "failed" as const, reason: "unconfigured" as const })),
    supabaseSignUp: vi.fn(async () => ({ status: "failed" as const, reason: "unconfigured" as const })),
    supabaseSignOut: vi.fn(async () => {}),
    requestPasswordReset: vi.fn(async () => ({ status: "failed" as const, reason: "unconfigured" as const })),
    completePasswordReset: vi.fn(async () => ({ status: "failed" as const, reason: "unconfigured" as const })),
    consumeRecoveryRedirect: vi.fn(() => ({ recovery: false, email: null })),
    fetchCompletedMeals: vi.fn(async () => ({ ok: true as const, data: [] })),
    insertCompletedMeals: vi.fn(ok),
    fetchProfile: vi.fn(ok),
    upsertProfile: vi.fn(ok),
    fetchCookingStats: vi.fn(ok),
    fetchRecentCookedMeals: vi.fn(async () => ({ ok: true as const, data: [] })),
    fetchNotificationPrefs: vi.fn(ok),
    pushAttentionState: vi.fn(ok),
    upsertNotificationChannels: vi.fn(ok),
    upsertNotificationTypePrefs: vi.fn(ok),
    pushKitchenMirror: vi.fn(ok),
    pushPausedSession: vi.fn(ok),
    pushLastAction: vi.fn(ok),
    recordStreakDay: vi.fn(ok),
    recordCookingCompletion: vi.fn(async () => ({ ok: true as const, data: "recorded" as const })),
    markNotificationEngaged: vi.fn(ok),
    track: vi.fn(),
  };
  return { spies };
});

vi.mock("@/lib/auth/clerk-config", () => ({
  isClerkConfigured: () => true,
  isClerkEnabled: () => true,
  isCloudDataEnabled: () => false,
  clerkPublishableKey: () => "pk_test_Y2xlcmsucnVjaGkudGVzdA",
  clerkProxyUrl: () => undefined,
}));

vi.mock("@/lib/auth/supabase-auth", () => ({
  currentUser: h.spies.currentUser,
  onAuthChange: h.spies.onAuthChange,
  signIn: h.spies.supabaseSignIn,
  signUp: h.spies.supabaseSignUp,
  signOut: h.spies.supabaseSignOut,
  requestPasswordReset: h.spies.requestPasswordReset,
  completePasswordReset: h.spies.completePasswordReset,
  consumeRecoveryRedirect: h.spies.consumeRecoveryRedirect,
}));

vi.mock("@/lib/auth/supabase-data", () => ({
  fetchCompletedMeals: h.spies.fetchCompletedMeals,
  insertCompletedMeals: h.spies.insertCompletedMeals,
  fetchProfile: h.spies.fetchProfile,
  upsertProfile: h.spies.upsertProfile,
  fetchCookingStats: h.spies.fetchCookingStats,
  fetchRecentCookedMeals: h.spies.fetchRecentCookedMeals,
  fetchNotificationPrefs: h.spies.fetchNotificationPrefs,
  pushAttentionState: h.spies.pushAttentionState,
  upsertNotificationChannels: h.spies.upsertNotificationChannels,
  upsertNotificationTypePrefs: h.spies.upsertNotificationTypePrefs,
  pushKitchenMirror: h.spies.pushKitchenMirror,
  pushPausedSession: h.spies.pushPausedSession,
  pushLastAction: h.spies.pushLastAction,
  recordStreakDay: h.spies.recordStreakDay,
  recordCookingCompletion: h.spies.recordCookingCompletion,
  markNotificationEngaged: h.spies.markNotificationEngaged,
}));

vi.mock("@/lib/engine/analytics", () => ({ track: h.spies.track }));

import {
  applyClerkSession,
  disposeAuthListener,
  hydrateLocalPersistence,
  initAuthListener,
  resetOwnerPersistenceForTests,
  setClerkSignOutHandler,
  useRuchi,
} from "../index";

const A = { id: "3f1c2a44-9b7e-4c1d-8a2f-6d5b0e7c1a90", email: "asha@ruchi.test", displayName: "Asha" };
const B = { id: "a2d4e6f8-1b3c-4d5e-9f00-7a8b9c0d1e2f", email: "bhavya@ruchi.test", displayName: "Bhavya" };

function seedHistory(): void {
  useRuchi.setState({ history: [] });
  useRuchi.getState().logCookedMeal({
    recipeId: "dal-tadka",
    recipeName: "Dal Tadka",
    servings: 2,
    proteinG: 14,
    calories: 320,
    cost: 40,
    deliveryCompareCost: 160,
  });
}

beforeEach(async () => {
  vi.clearAllMocks();
  disposeAuthListener();
  setClerkSignOutHandler(null);
  memoryStorage.clear();
  resetOwnerPersistenceForTests();
  useRuchi.setState({
    account: null,
    localOwner: null,
    activeOwner: null,
    persistenceReady: false,
    persistenceError: null,
    adoptionNotice: null,
    identityUnavailable: false,
    history: [],
    inventory: [],
    name: "",
    syncError: false,
    authReady: false,
    authInitFailed: false,
  });
  // Boot the device kitchen so local edits are real persisted edits before
  // the session question is answered.
  await hydrateLocalPersistence();
});

afterEach(() => {
  vi.useRealTimers();
  disposeAuthListener();
  setClerkSignOutHandler(null);
});

describe("Clerk lifecycle replaces the Supabase listener", () => {
  it("does not attach the Supabase auth listener when Clerk is configured", () => {
    initAuthListener();
    expect(h.spies.onAuthChange).not.toHaveBeenCalled();
    expect(h.spies.currentUser).not.toHaveBeenCalled();
  });

  it("still settles the session question when Clerk never reports (bounded)", async () => {
    vi.useFakeTimers();
    initAuthListener();
    expect(useRuchi.getState().authReady).toBe(false);
    await vi.advanceTimersByTimeAsync(8000);
    expect(useRuchi.getState().authReady).toBe(true);
    expect(useRuchi.getState().authInitFailed).toBe(true);
  });
});

describe("the canonical UUID is what reaches the store", () => {
  it("applies the resolved id, not a subject", async () => {
    await applyClerkSession(A);
    expect(useRuchi.getState().account?.id).toBe(A.id);
    expect(useRuchi.getState().localOwner).toBe(A.id);
    expect(useRuchi.getState().account?.id).not.toContain("user_");
  });

  it("preserves local history for the same account", async () => {
    seedHistory();
    const before = useRuchi.getState().history.length;
    expect(before).toBeGreaterThan(0);

    await applyClerkSession(A);
    expect(useRuchi.getState().history).toHaveLength(before);
  });

  it("preserves local history when returning from the guest era", async () => {
    seedHistory();
    useRuchi.setState({ localOwner: `anon:${A.id}` });

    await applyClerkSession(A);
    expect(useRuchi.getState().history.length).toBeGreaterThan(0);
    expect(useRuchi.getState().localOwner).toBe(A.id);
  });

  it("neutralises a different owner's local state", async () => {
    seedHistory();
    await applyClerkSession(A);
    expect(useRuchi.getState().history.length).toBeGreaterThan(0);

    await applyClerkSession(B);
    expect(useRuchi.getState().account?.id).toBe(B.id);
    expect(useRuchi.getState().history).toEqual([]);
    expect(useRuchi.getState().localOwner).toBe(B.id);
  });

  it("never calls the cloud data layer while Clerk owns identity", async () => {
    await applyClerkSession(A);
    useRuchi.getState().syncNow();
    await Promise.resolve();

    expect(h.spies.fetchCompletedMeals).not.toHaveBeenCalled();
    expect(h.spies.insertCompletedMeals).not.toHaveBeenCalled();
    expect(h.spies.upsertProfile).not.toHaveBeenCalled();
    expect(useRuchi.getState().syncError).toBe(false);
  });
});

describe("sign-out ends the real session and freezes the account's history", () => {
  it("calls Clerk's sign-out and leaves the account's partition untouched", async () => {
    const clerkSignOut = vi.fn(async () => {});
    setClerkSignOutHandler(clerkSignOut);

    seedHistory();
    await applyClerkSession(A);
    const cooked = useRuchi.getState().history.length;
    expect(cooked).toBeGreaterThan(0);
    const frozen = JSON.stringify(readStoredEnvelope()!.partitions[`user:${A.id}`]);

    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    expect(clerkSignOut).toHaveBeenCalledTimes(1);
    expect(h.spies.supabaseSignOut).not.toHaveBeenCalled();
    expect(useRuchi.getState().account).toBeNull();
    // Freeze, not relabel: no `anon:` ownership, and the signed-out session is
    // the device's own (now empty) kitchen.
    expect(useRuchi.getState().localOwner).toBeNull();
    expect(useRuchi.getState().activeOwner).toBe("local:unowned");
    expect(useRuchi.getState().history).toHaveLength(0);
    // Signing out never deletes what was cooked — it stays in A's partition.
    expect(JSON.stringify(readStoredEnvelope()!.partitions[`user:${A.id}`])).toBe(frozen);
  });

  it("falls back to the Supabase sign-out when no Clerk handler is registered", () => {
    setClerkSignOutHandler(null);
    useRuchi.getState().signOut();
    expect(h.spies.supabaseSignOut).toHaveBeenCalledTimes(1);
  });
});
