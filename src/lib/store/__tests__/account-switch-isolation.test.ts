// ─────────────────────────────────────────────────────────────
// RUCHI — account-switch state isolation
// ─────────────────────────────────────────────────────────────
// A direct A → B sign-in must not expose (or upload) anything that belongs to
// A: display name, personal preferences, notification channels/type prefs,
// meals, kitchen, nudges or paused cooking. These tests drive the real
// `signIn` → `handleSignedIn` path with a mocked data layer, including the
// case where B's profile read FAILS — B must then get an empty profile, never
// A's values.
//
// The same boundary must stay asymmetric: a same-owner return and a guest →
// account migration keep the on-device values (and push them), because those
// values already belong to the signing-in owner.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "./persistence-harness";
import type { UserPreferences } from "@/lib/types";

vi.hoisted(() => {
  (globalThis as unknown as Record<string, unknown>).localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
});

type Profile = {
  displayName?: string | null;
  prefs?: UserPreferences;
  allergyState?: "legacy" | "ready" | "unrecognized";
};
type NotifPrefs = {
  channels?: Record<string, boolean>;
  typePrefs?: Record<string, boolean>;
};

const h = vi.hoisted(() => {
  const state = {
    nextUser: { id: "user-a", email: "asha@ruchi.test", displayName: "Asha" },
    profiles: {} as Record<string, Profile | null>,
    notifications: {} as Record<string, NotifPrefs | null>,
    failProfile: false,
    upserts: [] as Array<{ displayName: string | null; prefs: UserPreferences }>,
  };
  return { state };
});

vi.mock("@/lib/engine/analytics", () => ({ track: vi.fn() }));

vi.mock("@/lib/auth/supabase-auth", () => ({
  currentUser: async () => null,
  onAuthChange: () => null,
  signIn: async () => ({ status: "signed-in", user: h.state.nextUser }),
  signUp: async () => ({ status: "signed-in", user: h.state.nextUser }),
  signOut: async () => {},
  requestPasswordReset: async () => ({ status: "sent" }),
  completePasswordReset: async () => ({ status: "updated" }),
  consumeRecoveryRedirect: () => ({ recovery: false, email: null }),
}));

vi.mock("@/lib/auth/supabase-data", () => ({
  fetchProfile: async () => {
    if (h.state.failProfile) return { ok: false as const, reason: "error" as const };
    const profile = h.state.profiles[h.state.nextUser.id] ?? null;
    return {
      ok: true as const,
      data: profile ? { allergyState: "ready" as const, ...profile } : null,
    };
  },
  upsertProfile: async (patch: { displayName: string | null; prefs: UserPreferences }) => {
    h.state.upserts.push(patch);
    return { ok: true as const, data: null };
  },
  fetchCompletedMeals: async () => ({ ok: true as const, data: [] }),
  insertCompletedMeals: async () => ({ ok: true as const, data: null }),
  recordStreakDay: async () => ({ ok: true as const, data: null }),
  recordCookingCompletion: async () => ({ ok: true as const, data: "recorded" as const }),
  fetchCookingStats: async () => ({ ok: true as const, data: null }),
  fetchRecentCookedMeals: async () => ({ ok: true as const, data: [] }),
  fetchNotificationPrefs: async () => ({
    ok: true as const,
    data: h.state.notifications[h.state.nextUser.id] ?? null,
  }),
  pushAttentionState: async () => ({ ok: true as const, data: null }),
  upsertNotificationChannels: async () => ({ ok: true as const, data: null }),
  upsertNotificationTypePrefs: async () => ({ ok: true as const, data: null }),
  markNotificationEngaged: async () => ({ ok: true as const, data: null }),
  pushKitchenMirror: async () => ({ ok: true as const, data: null }),
  pushPausedSession: async () => ({ ok: true as const, data: null }),
  pushLastAction: async () => ({ ok: true as const, data: null }),
}));

import { hydrateLocalPersistence, resetOwnerPersistenceForTests, useRuchi } from "../index";

const A = { id: "user-a", email: "asha@ruchi.test", displayName: "Asha" };
const B = { id: "user-b", email: "bhavya@ruchi.test", displayName: "Bhavya" };

const A_PREFS: UserPreferences = {
  diet: "non-vegetarian",
  allergies: ["peanut"],
  allergyStatus: "confirmed_selection",
  fitnessGoal: "high-protein",
  skill: "confident",
  defaultServings: 4,
  budget: 200,
  cuisines: ["Indian", "Thai"],
  equipment: ["stove", "oven"],
};

const B_PREFS: UserPreferences = {
  diet: "vegetarian",
  allergies: [],
  // Server arrays carry no confirmation marker; adopting one requires review.
  allergyStatus: "needs_review",
  fitnessGoal: "weight-loss",
  skill: "beginner",
  defaultServings: 1,
  budget: 50,
  cuisines: ["Indian"],
  equipment: ["stove", "pan"],
};

const BASE_PREFS = useRuchi.getState().prefs;

const signInAs = async (user: typeof A) => {
  h.state.nextUser = user;
  const outcome = await useRuchi.getState().signIn(user.email, "hunter2hunter2");
  expect(outcome).toBe("signed-in");
};

const flush = () => vi.advanceTimersByTimeAsync(5000);

beforeEach(async () => {
  memoryStorage.clear();
  resetOwnerPersistenceForTests();
  vi.useFakeTimers();
  h.state.nextUser = A;
  h.state.profiles = {};
  h.state.notifications = {};
  h.state.failProfile = false;
  h.state.upserts = [];

  if (useRuchi.getState().account) useRuchi.getState().signOut();
  vi.clearAllTimers();
  await hydrateLocalPersistence();
  useRuchi.setState({
    account: null,
    localOwner: null,
    activeOwner: null,
    persistenceReady: false,
    persistenceError: null,
    adoptionNotice: null,
    identityUnavailable: false,
    name: "",
    prefs: BASE_PREFS,
    history: [],
    inventory: [],
    nudges: [],
    lastNudges: {},
    notificationChannels: {},
    notificationTypePrefs: {},
    cloudStats: null,
    recentCooked: [],
    syncError: false,
    authError: null,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("A → B account switch", () => {
  it("replaces A's name, preferences and notification settings with B's", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();

    // A's device-level state, including a scheduled profile write.
    useRuchi.getState().setName("Asha Local");
    useRuchi.getState().setPrefs({ budget: 200, allergies: ["peanut"] });
    useRuchi.setState({
      notificationChannels: { email: true },
      notificationTypePrefs: { resume_cooking: false },
      nudges: [
        {
          id: "n1",
          kind: "habit",
          title: "Cook tonight?",
          body: "Something quick.",
          createdAt: 1,
          read: false,
        },
      ],
      lastNudges: { habit: 1 },
    });

    h.state.profiles[B.id] = { displayName: "Bhavya", prefs: B_PREFS };
    h.state.notifications[B.id] = {
      channels: { web_push: true },
      typePrefs: { cook_again: false },
    };
    h.state.upserts = [];

    await signInAs(B);
    await flush();

    const s = useRuchi.getState();
    expect(s.account?.id).toBe(B.id);
    expect(s.name).toBe("Bhavya");
    expect(s.prefs).toEqual(B_PREFS);
    expect(s.prefs.allergies).toEqual([]);
    expect(s.notificationChannels).toEqual({ web_push: true });
    expect(s.notificationTypePrefs).toEqual({ cook_again: false });
    expect(s.nudges).toEqual([]);
    expect(s.lastNudges).toEqual({});
    // A's pending write was retired, not re-attributed to B.
    expect(h.state.upserts).toEqual([]);
  });

  it("clears A's attention, paused cook and cooking-session token", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();

    // Establish A's session-scoped state through the real actions.
    useRuchi.getState().markAttentionShown("return_visit", "paneer-egg-bhurji");
    useRuchi.getState().pauseCookingSession("paneer-egg-bhurji", 2, 6);
    useRuchi.getState().beginCookingSession();
    const a = useRuchi.getState();
    expect(a.attention.lastShown?.type).toBe("return_visit");
    expect(a.pausedCooking?.stepIndex).toBe(2);
    expect(a.cookingSessionToken).toBeTruthy();

    h.state.profiles[B.id] = { displayName: "Bhavya", prefs: B_PREFS };
    await signInAs(B);
    await flush();

    const s = useRuchi.getState();
    expect(s.attention).toEqual({ lastShown: null, suppressionUntil: null });
    expect(s.pausedCooking).toBeNull();
    expect(s.cookingSessionToken).toBeNull();
  });

  it("gives B an empty profile — never A's values — when B's profile read fails", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();

    useRuchi.getState().setName("Asha Local");
    useRuchi.getState().setPrefs({ budget: 200 });
    useRuchi.setState({
      notificationChannels: { email: true },
      notificationTypePrefs: { resume_cooking: false },
    });
    h.state.upserts = [];

    h.state.failProfile = true;
    await signInAs(B);
    await flush();

    const s = useRuchi.getState();
    expect(s.account?.id).toBe(B.id);
    expect(s.name).toBe("");
    expect(s.prefs).toEqual(BASE_PREFS);
    expect(s.notificationChannels).toEqual({});
    expect(s.notificationTypePrefs).toEqual({});
    expect(h.state.upserts).toEqual([]);
  });
});

describe("allergy preference reconciliation", () => {
  it("adopts a new owner's server values but requires review", async () => {
    h.state.profiles[B.id] = {
      displayName: "Bhavya",
      prefs: { ...B_PREFS, allergies: ["peanut"], allergyStatus: "confirmed_selection" },
    };
    await signInAs(B);
    await flush();

    const s = useRuchi.getState();
    expect(s.prefs.allergies).toEqual(["peanut"]);
    expect(s.prefs.allergyStatus).toBe("needs_review");
    expect(s.serverAllergyStatus).toBeNull();
  });

  it("preserves both sides of a conflict and pauses until the user chooses", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();
    // An explicit local choice is allowed to replace the account's values.
    useRuchi.getState().setPrefs({
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    await flush();
    await useRuchi.getState().signOut();

    // The account changed elsewhere; re-entry must not overwrite this device.
    h.state.profiles[A.id] = {
      displayName: "Asha",
      prefs: { ...A_PREFS, allergies: ["peanut"], allergyStatus: "confirmed_selection" },
    };
    h.state.upserts = [];
    await signInAs(A);
    await flush();

    const s = useRuchi.getState();
    expect(s.prefs.allergies).toEqual(["milk"]);
    expect(s.prefs.allergyStatus).toBe("needs_review");
    expect(s.serverAllergies).toEqual(["peanut"]);
    expect(s.serverAllergyStatus).toBe("ready");
    // Nothing was pushed while the conflict is unresolved.
    expect(h.state.upserts).toEqual([]);

    // Keeping the device values is an explicit resolution and permits the push.
    useRuchi.getState().setPrefs({ allergyStatus: "confirmed_selection" });
    await flush();
    expect(useRuchi.getState().serverAllergyStatus).toBeNull();
    expect(h.state.upserts.at(-1)?.prefs.allergies).toEqual(["milk"]);
  });

  it("surfaces a legacy server field without confirming the device's values", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();
    await useRuchi.getState().signOut();

    h.state.profiles[A.id] = {
      displayName: "Asha",
      prefs: { ...A_PREFS, allergies: [] },
      allergyState: "legacy",
    };
    await signInAs(A);
    await flush();

    const s = useRuchi.getState();
    expect(s.prefs.allergies).toEqual(["peanut"]);
    expect(s.prefs.allergyStatus).toBe("needs_review");
    expect(s.serverAllergyStatus).toBe("legacy");
    expect(s.serverAllergies).toEqual([]);
  });

  it("surfaces server-only unknown identifiers without rewriting them", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();
    await useRuchi.getState().signOut();

    h.state.profiles[A.id] = {
      displayName: "Asha",
      prefs: { ...A_PREFS, allergies: ["dairy"] },
      allergyState: "unrecognized",
    };
    await signInAs(A);
    await flush();

    const s = useRuchi.getState();
    expect(s.serverAllergies).toEqual(["dairy"]);
    expect(s.serverAllergyStatus).toBe("unrecognized");
    expect(s.prefs.allergies).toEqual(["peanut"]);
    expect(s.prefs.allergyStatus).toBe("needs_review");
  });

  it("fails closed when the account profile cannot be read", async () => {
    h.state.failProfile = true;
    await signInAs(B);
    await flush();

    const s = useRuchi.getState();
    expect(s.syncError).toBe(true);
    expect(s.prefs.allergyStatus).toBe("needs_review");
    expect(s.serverAllergyStatus).toBeNull();
  });

  it("clears account-side allergy state on sign-out", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();
    useRuchi.setState({ serverAllergyStatus: "legacy", serverAllergies: [] });

    await useRuchi.getState().signOut();
    expect(useRuchi.getState().serverAllergyStatus).toBeNull();
    expect(useRuchi.getState().serverAllergies).toBeNull();
  });
});

describe("state that must be preserved", () => {
  it("same-owner return keeps the owner's local name and preferences", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();

    useRuchi.getState().setName("Asha Local");
    useRuchi.getState().setPrefs({ budget: 150 });
    await flush();
    useRuchi.getState().signOut();

    await signInAs(A);
    await flush();

    expect(useRuchi.getState().name).toBe("Asha Local");
    expect(useRuchi.getState().prefs.budget).toBe(150);
  });

  it("same-owner re-entry keeps attention, paused cook and session token", async () => {
    h.state.profiles[A.id] = { displayName: "Asha", prefs: A_PREFS };
    await signInAs(A);
    await flush();

    useRuchi.getState().markAttentionShown("return_visit", "paneer-egg-bhurji");
    useRuchi.getState().pauseCookingSession("paneer-egg-bhurji", 2, 6);
    useRuchi.getState().beginCookingSession();
    const token = useRuchi.getState().cookingSessionToken;

    // Session restore for the SAME owner: this device's leftovers are already
    // attributed to A, so the boundary must not wipe A's own session.
    useRuchi.setState({ account: null, localOwner: A.id });
    await signInAs(A);
    await flush();

    const s = useRuchi.getState();
    expect(s.account?.id).toBe(A.id);
    expect(s.attention.lastShown?.type).toBe("return_visit");
    expect(s.pausedCooking?.recipeId).toBe("paneer-egg-bhurji");
    expect(s.cookingSessionToken).toBe(token);
  });

  it("guest → account migration keeps and uploads the device's values", async () => {
    useRuchi.getState().setName("Guest Asha");
    useRuchi.getState().setPrefs({ budget: 150 });
    await flush();
    expect(h.state.upserts).toEqual([]); // signed out: never pushed

    h.state.profiles[A.id] = null; // brand-new account
    await signInAs(A);
    await flush();

    expect(useRuchi.getState().name).toBe("Guest Asha");
    expect(useRuchi.getState().prefs.budget).toBe(150);
    expect(h.state.upserts.at(-1)).toMatchObject({
      displayName: "Guest Asha",
      prefs: { budget: 150 },
    });
  });
});
