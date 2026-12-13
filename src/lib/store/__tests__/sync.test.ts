// ─────────────────────────────────────────────────────────────
// RUCHI — store ⇄ Supabase integration tests (mocked data layer)
// ─────────────────────────────────────────────────────────────
// Covers the migration-safety rules: anonymous progress merges exactly
// once, meals dedupe by (recipe, day) in both directions, another user's
// device state is never pushed into a new account, sign-out preserves
// the user's leftovers locally, and sync failures degrade gracefully.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MealHistoryEntry } from "@/lib/types";
import { memoryStorage, readStoredEnvelope } from "./persistence-harness";

// Persist middleware needs localStorage; the node env has none.
vi.hoisted(() => {
  (globalThis as unknown as Record<string, unknown>).localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
});

const h = vi.hoisted(() => {
  const state = {
    signInResult: { status: "signed-in", user: { id: "u1", email: "a@b.c", displayName: "A" } },
    remoteMeals: [] as MealHistoryEntry[],
    // Meal keys physically present in the legacy completed_meals table on the
    // mocked server. Kept separate from remoteMeals (the union of both stores)
    // so tests can model a session-only row, a legacy-only row, or both.
    remoteLegacyKeys: [] as string[],
    insertedMeals: [] as unknown[],
    streakDays: [] as string[],
    failFetchMeals: false,
    failInsert: false,
    failRpc: false,
  };
  return { state };
});

vi.mock("@/lib/auth/supabase-auth", () => ({
  currentUser: async () => null,
  onAuthChange: () => null,
  signIn: async () => h.state.signInResult,
  signUp: async () => h.state.signInResult,
  signOut: async () => {},
}));

vi.mock("@/lib/auth/supabase-data", () => ({
  fetchProfile: async () => ({ ok: true, data: null }),
  upsertProfile: async () => ({ ok: true, data: null }),
  fetchCompletedMeals: async () =>
    h.state.failFetchMeals
      ? { ok: false as const, reason: "error" as const }
      : {
          ok: true as const,
          data: h.state.remoteMeals,
          legacyKeys: h.state.remoteLegacyKeys,
        },
  insertCompletedMeals: async (entries: unknown[]) => {
    if (h.state.failInsert) return { ok: false as const, reason: "error" as const };
    h.state.insertedMeals.push(...entries);
    return { ok: true as const, data: null };
  },
  recordStreakDay: async (cookedAtMs: number) => {
    h.state.streakDays.push(new Date(cookedAtMs).toISOString());
    return { ok: true as const, data: null };
  },
  recordCookingCompletion: async () =>
    h.state.failRpc
      ? { ok: false as const, reason: "error" as const }
      : { ok: true as const, data: "recorded" as const },
  fetchCookingStats: async () => ({ ok: true as const, data: null }),
  fetchRecentCookedMeals: async () => ({ ok: true as const, data: [] }),
  fetchNotificationPrefs: async () => ({ ok: true as const, data: null }),
  pushAttentionState: async () => ({ ok: true as const, data: null }),
  pushLastAction: async () => ({ ok: true as const, data: null }),
  upsertNotificationChannels: async () => ({ ok: true as const, data: null }),
}));

import {
  hydrateLocalPersistence,
  resetOwnerPersistenceForTests,
  useRuchi,
  computeStreak,
  dayKeyOf,
  mealKey,
} from "../index";

const meal = (over: Record<string, unknown> = {}) => ({
  id: `m-${Math.random().toString(36).slice(2, 8)}`,
  recipeId: "paneer-egg-bhurji",
  recipeName: "Paneer Egg Bhurji",
  cookedAt: new Date(2026, 8, 16, 21).getTime(),
  servings: 1,
  proteinG: 38,
  calories: 520,
  cost: 82,
  deliveryCompareCost: 303,
  ...over,
});

beforeEach(async () => {
  h.state.signInResult = { status: "signed-in", user: { id: "u1", email: "a@b.c", displayName: "A" } };
  h.state.remoteMeals = [];
  h.state.remoteLegacyKeys = [];
  h.state.insertedMeals = [];
  h.state.streakDays = [];
  h.state.failFetchMeals = false;
  h.state.failInsert = false;
  h.state.failRpc = false;
  memoryStorage.clear();
  resetOwnerPersistenceForTests();
  useRuchi.setState({
    name: "",
    inventory: [],
    history: [],
    nudges: [],
    lastNudges: {},
    lastCookedAt: undefined,
    account: null,
    cloudSyncAt: undefined,
    syncError: false,
    authError: null,
    localOwner: null,
    activeOwner: null,
    persistenceReady: false,
    persistenceError: null,
    adoptionNotice: null,
    identityUnavailable: false,
  });
  // Pre-P1 tests seed the device's local state directly; P1 requires that
  // state to be a real persisted partition before a sign-in may adopt it.
  await hydrateLocalPersistence();
});

describe("anonymous → account migration", () => {
  it("pushes anonymous meals to the cloud exactly once and records streak days", async () => {
    useRuchi.setState({ history: [meal()], lastCookedAt: Date.now() });
    const r = await useRuchi.getState().signIn("a@b.c", "pw");
    expect(r).toBe("signed-in");
    expect(h.state.insertedMeals).toHaveLength(1);
    expect(h.state.streakDays).toHaveLength(1);
    expect(useRuchi.getState().localOwner).toBe("u1");
    expect(useRuchi.getState().syncError).toBe(false);
  });

  it("does not duplicate when the cloud already has the same meal+day", async () => {
    const local = meal();
    // Same recipe + same local day on the "server" (different id/time), and
    // present in the legacy table — the store an old build reads.
    const srv = meal({ id: "srv-1", cookedAt: new Date(2026, 8, 16, 12).getTime() });
    h.state.remoteMeals = [srv];
    h.state.remoteLegacyKeys = [mealKey(srv)];
    useRuchi.setState({ history: [local], lastCookedAt: local.cookedAt });
    await useRuchi.getState().signIn("a@b.c", "pw");
    expect(h.state.insertedMeals).toHaveLength(0); // deduped by (recipe, day)
    expect(useRuchi.getState().history).toHaveLength(1);
  });

  it("pulls cloud-only meals onto this device", async () => {
    h.state.remoteMeals = [meal({ id: "srv-9", recipeId: "egg-fried-rice", recipeName: "Egg Fried Rice" })];
    await useRuchi.getState().signIn("a@b.c", "pw");
    const history = useRuchi.getState().history;
    expect(history).toHaveLength(1);
    expect(history[0]!.recipeId).toBe("egg-fried-rice");
  });
});

// A signed-in cook writes cooking_completions (the RPC) AND, for one release,
// ALSO mirrors the same meal into the legacy completed_meals table — the only
// table a pre-0007 build reads. Migration 0007's view counts that pair once, so
// the compatibility mirror restores old-client visibility without doubling the
// statistics. When the old-client window closes, eligibility returns to the
// union read (`!remoteKeys.has`) and only the RPC record remains.
describe("one-release compatibility mirror (migration 0007)", () => {
  it("mirrors an RPC-recorded meal into the legacy table, once", async () => {
    const cooked = meal();
    // The RPC already logged this meal: it is in the union, not in legacy.
    h.state.remoteMeals = [{ ...cooked, id: "session-1" }];
    useRuchi.setState({ history: [cooked], localOwner: "u1" });

    await useRuchi.getState().signIn("a@b.c", "pw");

    // Mirror written for the old-client read path...
    expect(h.state.insertedMeals).toHaveLength(1);
    // ...but the device still holds exactly one meal, not two.
    expect(useRuchi.getState().history).toHaveLength(1);

    // The mirror is now physically in the legacy table; a second sync sees it
    // there and writes nothing more (idempotent by read — the legacy table has
    // no unique index to lean on).
    h.state.remoteLegacyKeys = [mealKey(cooked)];
    useRuchi.getState().syncNow();
    await new Promise((r) => setTimeout(r, 0));
    expect(h.state.insertedMeals).toHaveLength(1);
  });

  it("makes a new build's cook visible to a legacy-only reader", async () => {
    // Models the old client's read path: SELECT * FROM completed_meals, which
    // is the ONLY store a pre-0007 build reads. `insertedMeals` is exactly what
    // `insertCompletedMeals` sent to that table.
    const cooked = meal();
    h.state.remoteMeals = [{ ...cooked, id: "session-1" }];
    useRuchi.setState({ history: [cooked], localOwner: "u1" });
    await useRuchi.getState().signIn("a@b.c", "pw");

    const legacyReadRows = h.state.insertedMeals as MealHistoryEntry[];
    expect(legacyReadRows.map((e) => mealKey(e))).toEqual([mealKey(cooked)]);
  });

  it("does not mirror a meal the legacy table already holds", async () => {
    const older = meal({ recipeId: "poha" });
    h.state.remoteMeals = [older];
    h.state.remoteLegacyKeys = [mealKey(older)];
    useRuchi.setState({ history: [older], localOwner: "u1" });

    await useRuchi.getState().signIn("a@b.c", "pw");

    expect(h.state.insertedMeals).toHaveLength(0);
  });

  it("recovers an offline meal on reconnect, exactly once", async () => {
    // Offline at cook time: both the RPC and the sync fail, so the meal is
    // local only. Nothing is lost, and the reconnect upload is a single row.
    const local = meal();
    h.state.failFetchMeals = true;
    useRuchi.setState({ history: [local], localOwner: "u1" });
    await useRuchi.getState().signIn("a@b.c", "pw");
    expect(useRuchi.getState().syncError).toBe(true);
    expect(h.state.insertedMeals).toHaveLength(0);
    expect(useRuchi.getState().history).toHaveLength(1);

    h.state.failFetchMeals = false;
    useRuchi.getState().syncNow();
    await new Promise((r) => setTimeout(r, 0));
    expect(h.state.insertedMeals).toHaveLength(1);

    // A second sync with the row now present in both stores writes nothing.
    h.state.remoteMeals = [meal({ id: "srv-echo" })];
    h.state.remoteLegacyKeys = [mealKey(local)];
    useRuchi.getState().syncNow();
    await new Promise((r) => setTimeout(r, 0));
    expect(h.state.insertedMeals).toHaveLength(1);
  });

  it("collapses duplicate rows the server may hold into one local meal", async () => {
    // Two syncs racing can both insert the same dish-day into the legacy
    // table (no unique index there). The read dedupes them, so the device
    // never gains a duplicate history row.
    const dupA = meal({ id: "dup-a", cookedAt: new Date(2026, 8, 16, 13).getTime() });
    const dupB = meal({ id: "dup-b", cookedAt: new Date(2026, 8, 16, 20).getTime() });
    h.state.remoteMeals = [dupA, dupB];
    h.state.remoteLegacyKeys = [mealKey(dupA), mealKey(dupB)];
    await useRuchi.getState().signIn("a@b.c", "pw");
    expect(useRuchi.getState().history).toHaveLength(1);
    expect(h.state.insertedMeals).toHaveLength(0);
  });

  it("does not add a second history row for the mirrored copy", async () => {
    // Recall-after-sync: the server now returns the dish-day from BOTH stores.
    const cooked = meal();
    h.state.remoteMeals = [{ ...cooked, id: "session-1" }, { ...cooked, id: "legacy-1" }];
    h.state.remoteLegacyKeys = [mealKey(cooked)];
    useRuchi.setState({ history: [], localOwner: "u1" });

    await useRuchi.getState().signIn("a@b.c", "pw");

    expect(useRuchi.getState().history).toHaveLength(1);
    expect(h.state.insertedMeals).toHaveLength(0);
  });

  it("writes no extra legacy row for a second genuine session", async () => {
    // Same recipe, same local day, two different session rows. The SERVER view
    // keeps both (proven in supabase/tests/verify-0007.sh); the client's own
    // mealKey is per dish-day, so it keeps one history entry and — with both
    // rows already in the session log — mirrors nothing.
    const first = meal({ id: "s-1", cookedAt: new Date(2026, 8, 16, 12).getTime() });
    const second = meal({ id: "s-2", cookedAt: new Date(2026, 8, 16, 20).getTime() });
    h.state.remoteMeals = [first, second];
    h.state.remoteLegacyKeys = [mealKey(first)];
    useRuchi.setState({ history: [], localOwner: "u1" });

    await useRuchi.getState().signIn("a@b.c", "pw");

    // The union read keys on (recipe, day) exactly like mealKey, so this pair
    // collapses to one entry locally — the server's session log keeps both.
    // Asserted explicitly so the limitation is visible in the suite, not hidden.
    expect(useRuchi.getState().history).toHaveLength(1);
    expect(h.state.insertedMeals).toHaveLength(0);
  });

  it("still preserves a meal whose session RPC failed, via the legacy mirror", async () => {
    h.state.failRpc = true;
    await useRuchi.getState().signIn("a@b.c", "pw");

    useRuchi.getState().logCookedMeal({
      recipeId: "egg-fried-rice",
      recipeName: "Egg Fried Rice",
      servings: 1,
      proteinG: 29,
      calories: 480,
      cost: 61,
      deliveryCompareCost: 200,
    });
    await new Promise((r) => setTimeout(r, 0));

    expect(h.state.insertedMeals).toHaveLength(1);
    expect(useRuchi.getState().syncError).toBe(true);
  });
});

describe("user isolation", () => {
  it("never pushes another user's local data into a new account", async () => {
    useRuchi.setState({
      history: [meal()],
      localOwner: "someone-else",
    });
    await useRuchi.getState().signIn("a@b.c", "pw");
    expect(h.state.insertedMeals).toHaveLength(0); // foreign data NOT pushed
    expect(useRuchi.getState().history).toHaveLength(0); // replaced by cloud
    expect(useRuchi.getState().localOwner).toBe("u1");
  });

  it("sign-out freezes the account's meals instead of relabelling them", async () => {
    useRuchi.setState({ history: [meal()] });
    await useRuchi.getState().signIn("a@b.c", "pw");
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));

    const s = useRuchi.getState();
    expect(s.account).toBeNull();
    // Freeze policy: the signed-out session is the device's own kitchen, and
    // the account's meal is in the account's partition — not relabelled.
    expect(s.localOwner).toBeNull();
    expect(s.activeOwner).toBe("local:unowned");
    expect(s.history).toHaveLength(0);
    const frozen = readStoredEnvelope()!.partitions["user:u1"]!;
    expect((frozen.history as unknown[]).length).toBe(1);
  });

  it("signing back in restores the account's meals instead of duplicating them", async () => {
    useRuchi.setState({ history: [meal()] });
    await useRuchi.getState().signIn("a@b.c", "pw"); // pushed 1
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
    await useRuchi.getState().signIn("a@b.c", "pw");
    // The meal was restored from the account partition and re-pushed once
    // (the mock server echoes nothing), with no local duplicate.
    expect(h.state.insertedMeals).toHaveLength(2);
    expect(useRuchi.getState().history).toHaveLength(1);
  });
});

describe("sync failure handling", () => {
  it("sets syncError when the cloud read fails and keeps local data", async () => {
    h.state.failFetchMeals = true;
    useRuchi.setState({ history: [meal()] });
    await useRuchi.getState().signIn("a@b.c", "pw");
    expect(useRuchi.getState().syncError).toBe(true);
    expect(useRuchi.getState().history).toHaveLength(1);
  });

  it("sets syncError when a push fails", async () => {
    h.state.failInsert = true;
    useRuchi.setState({ history: [meal()] });
    await useRuchi.getState().signIn("a@b.c", "pw");
    expect(useRuchi.getState().syncError).toBe(true);
  });
});

describe("sign-in failures", () => {
  it("records authError without touching identity or data", async () => {
    h.state.signInResult = { status: "failed", reason: "invalid-credentials" } as unknown as typeof h.state.signInResult;
    const r = await useRuchi.getState().signIn("a@b.c", "wrong");
    expect(r).toBe("failed");
    const s = useRuchi.getState();
    expect(s.account).toBeNull();
    expect(s.authError).toBe("invalid-credentials");
  });
});

describe("streak invariants (regression guard)", () => {
  it("streak counts days, not meals; duplicate completions never inflate", () => {
    const now = new Date(2026, 8, 16, 22).getTime();
    const hist = [
      meal({ cookedAt: new Date(2026, 8, 16, 9).getTime() }),
      meal({ cookedAt: new Date(2026, 8, 16, 21).getTime() }),
      meal({ cookedAt: new Date(2026, 8, 15, 20).getTime() }),
    ];
    expect(computeStreak(hist, now)).toBe(2);
    expect(dayKeyOf(new Date(2026, 8, 16, 21).getTime())).toBe("2026-09-16");
  });
});
