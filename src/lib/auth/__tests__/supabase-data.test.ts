// ─────────────────────────────────────────────────────────────
// RUCHI — Supabase durable-data tests (mocked supabase-js client)
// ─────────────────────────────────────────────────────────────
// Verifies the mapping layer: MealHistoryEntry ⇄ completed_meals rows,
// profile ⇄ UserPreferences, streak RPC usage. Ownership is enforced by
// RLS in the real database — these tests confirm the client never sends
// another user's id and never writes streak numbers itself.

import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    user: { id: "user-1" } as { id: string } | null,
    rows: {
      profiles: [] as Record<string, unknown>[],
      completed_meals: [] as Record<string, unknown>[],
      cooking_streaks: [] as Record<string, unknown>[],
      cooking_completions: [] as Record<string, unknown>[],
      cooking_stats: [] as Record<string, unknown>[],
      beta_feedback: [] as Record<string, unknown>[],
      notification_prefs: [] as Record<string, unknown>[],
    },
    rpcCalls: [] as { fn: string; args: unknown }[],
    failNextRpc: false,
  };
  const client = {
    from: (table: string) => ({
      select: (_: string) => ({
        eq: (_col: string, _v: string) => ({
          maybeSingle: async () => ({
            data: h.state.rows[table as keyof typeof h.state.rows][0] ?? null,
            error: null,
          }),
          order: (_o: string, _dir: unknown) => ({
            limit: async (_n: number) => ({
              data: h.state.rows[table as keyof typeof h.state.rows],
              error: null,
            }),
          }),
          single: async () => ({
            data: h.state.rows[table as keyof typeof h.state.rows][0] ?? null,
            error: null,
          }),
        }),
        order: (_o: string, _dir: unknown) => ({
          limit: async (_n: number) => ({
            data: h.state.rows[table as keyof typeof h.state.rows],
            error: null,
          }),
        }),
      }),
      upsert: async (row: Record<string, unknown>) => {
        const rows = h.state.rows[table as keyof typeof h.state.rows];
        const i = rows.findIndex((r) => r.id === row.id);
        if (i >= 0) rows[i] = { ...rows[i], ...row };
        else rows.push(row);
        return { error: null };
      },
      insert: async (rows: Record<string, unknown>[]) => {
        h.state.rows[table as keyof typeof h.state.rows].push(...rows);
        return { error: null };
      },
      update: (patch: Record<string, unknown>) => ({
        eq: async (_col: string, _v: string) => {
          const rows = h.state.rows[table as keyof typeof h.state.rows] as Record<string, unknown>[];
          let n = 0;
          for (const r of rows) {
            if (r.user_id === _v || r.id === _v) {
              Object.assign(r, patch);
              n++;
            }
          }
          return { data: null, error: null, rowCount: n };
        },
      }),
    }),
    rpc: async (fn: string, args: unknown) => {
      h.state.rpcCalls.push({ fn, args });
      if (h.state.failNextRpc) {
        h.state.failNextRpc = false;
        return { error: { message: "rpc failed" } };
      }
      return { error: null };
    },
    auth: {
      getUser: async () => ({ data: { user: h.state.user }, error: null }),
    },
  };
  return { state, client };
});

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => h.client),
}));

import { resetSupabaseForTests } from "../supabase";
import {
  fetchCompletedMeals,
  fetchCookingStats,
  fetchProfile,
  fetchRecentCookedMeals,
  fetchStreak,
  insertBetaFeedback,
  insertCompletedMeals,
  recordCookingCompletion,
  recordStreakDay,
  upsertProfile,
  fetchNotificationPrefs,
  pushAttentionState,
  upsertNotificationChannels,
} from "../supabase-data";

const mealEntry = (over: Partial<Parameters<typeof insertCompletedMeals>[0][number]> = {}) => ({
  id: "local-1",
  recipeId: "paneer-egg-bhurji",
  recipeName: "Paneer Egg Bhurji",
  cookedAt: new Date(2026, 8, 16, 21).getTime(),
  servings: 2,
  proteinG: 38,
  calories: 520,
  cost: 82,
  deliveryCompareCost: 303,
  ...over,
});

beforeAll(() => {
  vi.stubGlobal("window", {} as unknown as Window & typeof globalThis);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

beforeEach(() => {
  resetSupabaseForTests();
  h.state.user = { id: "user-1" };
  h.state.rows.profiles = [];
  h.state.rows.completed_meals = [];
  h.state.rows.cooking_streaks = [];
  h.state.rows.cooking_completions = [];
  h.state.rows.cooking_stats = [];
  h.state.rows.notification_prefs = [];
  h.state.rpcCalls = [];
  h.state.failNextRpc = false;
});

describe("completed meals mapping", () => {
  it("inserts store entries as RLS-scoped rows with app-computed values", async () => {
    const r = await insertCompletedMeals([mealEntry()]);
    expect(r.ok).toBe(true);
    const row = h.state.rows.completed_meals[0]!;
    expect(row.user_id).toBe("user-1"); // own id only — RLS would reject others
    expect(row.recipe_id).toBe("paneer-egg-bhurji");
    expect(row.local_date).toBe("2026-09-16");
    expect(row.protein_g).toBe(38);
    expect(row.savings_inr).toBe(221); // 303 - 82, app-computed
  });

  it("fetchCompletedMeals maps rows back to store shape", async () => {
    h.state.rows.completed_meals = [
      {
        id: "srv-1",
        recipe_id: "egg-fried-rice",
        recipe_name: "Egg Fried Rice",
        completed_at: new Date(2026, 8, 15, 20).toISOString(),
        local_date: "2026-09-15",
        servings: 1,
        protein_g: 29,
        calories: 480,
        cost_inr: 61,
        savings_inr: 139,
      },
    ];
    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toHaveLength(1);
      expect(r.data[0]!.recipeId).toBe("egg-fried-rice");
      expect(r.data[0]!.deliveryCompareCost).toBe(200); // 61 + 139
      // The only row came from the legacy table, so it is mirror-eligible=no.
      expect(r.legacyKeys).toEqual(["egg-fried-rice|2026-09-15"]);
    }
  });

  const sessionRow = (over: Record<string, unknown> = {}) => ({
    id: "session-1",
    recipe_id: "masala-omelette",
    recipe_name: "Masala Omelette",
    completed_at: new Date(2026, 8, 17, 9).toISOString(),
    local_date: "2026-09-17",
    servings: 1,
    protein_g: 21,
    calories: 320,
    cost_inr: 40,
    savings_inr: 60,
    ...over,
  });

  it("reads the session log and the legacy table as one history", async () => {
    h.state.rows.completed_meals = [
      {
        id: "legacy-1",
        recipe_id: "egg-fried-rice",
        recipe_name: "Egg Fried Rice",
        completed_at: new Date(2026, 8, 15, 20).toISOString(),
        local_date: "2026-09-15",
        servings: 1,
        protein_g: 29,
        calories: 480,
        cost_inr: 61,
        savings_inr: 139,
      },
    ];
    h.state.rows.cooking_completions = [sessionRow()];

    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.map((e) => e.recipeId)).toEqual(["masala-omelette", "egg-fried-rice"]);
    // legacyKeys reports the LEGACY table only: the session row must not appear
    // there, or the compatibility mirror would never be written for it.
    expect(r.legacyKeys).toEqual(["egg-fried-rice|2026-09-15"]);
  });

  it("collapses a meal present in both stores into one entry", async () => {
    // The same dish, same local day, written by the RPC and mirrored into the
    // legacy table — the double write migration 0007 exists for.
    h.state.rows.cooking_completions = [sessionRow({ id: "session-1" })];
    h.state.rows.completed_meals = [sessionRow({ id: "legacy-copy", cost_inr: 41 })];

    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toHaveLength(1);
    // The session record wins: its values, not the legacy copy's.
    expect(r.data[0]!.id).toBe("session-1");
    expect(r.data[0]!.cost).toBe(40);
    // The mirrored half is still reported as legacy-present.
    expect(r.legacyKeys).toEqual(["masala-omelette|2026-09-17"]);
  });

  it("keeps the same dish on different days as two meals", async () => {
    h.state.rows.cooking_completions = [
      sessionRow({ id: "s-a", local_date: "2026-09-17" }),
      sessionRow({ id: "s-b", completed_at: new Date(2026, 8, 16, 9).toISOString(), local_date: "2026-09-16" }),
    ];
    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toHaveLength(2);
    // Session-only rows are not in the legacy table.
    expect(r.legacyKeys).toEqual([]);
  });
});

describe("profile", () => {
  it("upserts prefs into the schema's columns + extras", async () => {
    const r = await upsertProfile({
      displayName: "Madhu",
      prefs: {
        diet: "eggetarian",
        allergies: ["peanut"],
        allergyStatus: "confirmed_selection",
        fitnessGoal: "high-protein",
        skill: "comfortable",
        defaultServings: 2,
        budget: 100,
        cuisines: ["Indian"],
        equipment: ["stove", "kadai"],
      },
    });
    expect(r.ok).toBe(true);
    const row = h.state.rows.profiles[0]!;
    expect(row.id).toBe("user-1");
    expect(row.display_name).toBe("Madhu");
    expect(row.diet_preference).toBe("eggetarian");
    expect(row.cooking_skill).toBe("comfortable");
    expect(row.budget_preference).toBe(100);
    expect((row.extras as { allergies: string[] }).allergies).toEqual(["peanut"]);
    // The device's explicit confirmation is uploaded with the array.
    expect((row.extras as { allergyStatus?: string }).allergyStatus).toBe(
      "confirmed_selection",
    );
  });

  it("fetchProfile maps back to UserPreferences", async () => {
    h.state.rows.profiles = [
      {
        id: "user-1",
        display_name: "Madhu",
        diet_preference: "vegetarian",
        cooking_skill: "confident",
        fitness_goal: "weight-loss",
        default_servings: 2,
        budget_preference: 150,
        extras: { allergies: ["peanut"], cuisines: ["Indian"], equipment: ["oven"] },
        updated_at: new Date(2026, 8, 16).toISOString(),
      },
    ];
    const r = await fetchProfile();
    expect(r.ok).toBe(true);
    if (r.ok && r.data) {
      expect(r.data.displayName).toBe("Madhu");
      expect(r.data.prefs?.diet).toBe("vegetarian");
      expect(r.data.prefs?.equipment).toEqual(["oven"]);
      expect(r.data.allergyState).toBe("ready");
    }
  });

  it("reports a missing server allergy field as legacy", async () => {
    h.state.rows.profiles = [
      {
        id: "user-1",
        display_name: "Madhu",
        diet_preference: "vegetarian",
        extras: { cuisines: ["Indian"] },
        updated_at: new Date(2026, 8, 16).toISOString(),
      },
    ];
    const r = await fetchProfile();
    expect(r.ok).toBe(true);
    if (r.ok && r.data) {
      expect(r.data.prefs?.allergies).toEqual([]);
      expect(r.data.allergyState).toBe("legacy");
    }
  });

  it("reports non-canonical server identifiers as unrecognized without rewriting them", async () => {
    h.state.rows.profiles = [
      {
        id: "user-1",
        display_name: "Madhu",
        diet_preference: "vegetarian",
        extras: { allergies: ["dairy"] },
        updated_at: new Date(2026, 8, 16).toISOString(),
      },
    ];
    const r = await fetchProfile();
    expect(r.ok).toBe(true);
    if (r.ok && r.data) {
      expect(r.data.prefs?.allergies).toEqual(["dairy"]);
      expect(r.data.allergyState).toBe("unrecognized");
    }
  });

  it("fetchProfile returns null row when the user has none", async () => {
    const r = await fetchProfile();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toBeNull();
  });
});

describe("streak RPC", () => {
  it("sends ONLY a local calendar date — never a streak number", async () => {
    await recordStreakDay(new Date(2026, 8, 16, 21).getTime());
    expect(h.state.rpcCalls).toHaveLength(1);
    expect(h.state.rpcCalls[0]!.fn).toBe("record_completed_meal_day");
    expect(h.state.rpcCalls[0]!.args).toEqual({ p_local_date: "2026-09-16" });
  });

  it("propagates RPC failure as a sync error", async () => {
    h.state.failNextRpc = true;
    const r = await recordStreakDay(Date.now());
    expect(r.ok).toBe(false);
  });

  it("fetchStreak reads the server-computed row", async () => {
    h.state.rows.cooking_streaks = [
      { user_id: "user-1", current_streak: 3, longest_streak: 7, last_completed_local_date: "2026-09-16" },
    ];
    const r = await fetchStreak();
    expect(r.ok).toBe(true);
    if (r.ok && r.data) {
      expect(r.data.current).toBe(3);
      expect(r.data.longest).toBe(7);
      expect(r.data.lastCompletedLocalDate).toBe("2026-09-16");
    }  });
});

describe("real cooking stats — completion records", () => {
  it("sends session token + engine values, NEVER a saving, streak, or foreign user id", async () => {
    const r = await recordCookingCompletion({
      sessionToken: "tok-1",
      recipeId: "paneer-egg-bhurji",
      recipeName: "Paneer Egg Bhurji",
      cookedAtMs: new Date(2026, 8, 16, 21).getTime(),
      servings: 2,
      proteinG: 38,
      calories: 520,
      costInr: 82,
      deliveryCompareInr: 303,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toBe("recorded");
    const call = h.state.rpcCalls.find((c) => c.fn === "record_cooking_completion");
    expect(call).toBeDefined();
    expect(call!.args).toEqual({
      p_session_token: "tok-1",
      p_recipe_id: "paneer-egg-bhurji",
      p_recipe_name: "Paneer Egg Bhurji",
      p_completed_at: new Date(2026, 8, 16, 21).toISOString(),
      p_local_date: "2026-09-16",
      p_servings: 2,
      p_protein_g: 38,
      p_calories: 520,
      p_cost_inr: 82,
      p_delivery_compare_inr: 303,
    });
    // No savings/streak/user-id arguments ever leave the client.
    expect(Object.keys(call!.args as object)).not.toContain("p_savings_inr");
    expect(Object.keys(call!.args as object)).not.toContain("p_user_id");
    expect(Object.keys(call!.args as object)).not.toContain("p_current_streak");
  });

  it("maps a 'duplicate' RPC reply to the duplicate outcome", async () => {
    const orig = h.client.rpc;
    h.client.rpc = (async () => ({ data: "duplicate", error: null })) as unknown as typeof h.client.rpc;
    const r = await recordCookingCompletion({
      sessionToken: "tok-2",
      recipeId: "egg-rice",
      recipeName: "Egg Rice",
      cookedAtMs: Date.now(),
      servings: 1,
      proteinG: 17,
      calories: 549,
      costInr: 17,
      deliveryCompareInr: 190,
    });
    h.client.rpc = orig;
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toBe("duplicate");
  });

  it("fails honestly when unauthenticated", async () => {
    h.state.user = null;
    const r = await recordCookingCompletion({
      sessionToken: "tok-3",
      recipeId: "egg-rice",
      recipeName: "Egg Rice",
      cookedAtMs: Date.now(),
      servings: 1,
      proteinG: 17,
      calories: 549,
      costInr: 17,
      deliveryCompareInr: 190,
    });
    expect(r.ok).toBe(false);
  });

  it("fetchCookingStats maps the server-derived view row", async () => {
    h.state.rows.cooking_stats = [
      {
        meals_cooked: 5,
        total_saved: 862,
        last_completed_at: new Date(2026, 8, 16, 21).toISOString(),
        current_streak: 2,
        longest_streak: 3,
      },
    ];
    const r = await fetchCookingStats();
    expect(r.ok).toBe(true);
    if (r.ok && r.data) {
      expect(r.data.mealsCooked).toBe(5);
      expect(r.data.totalSaved).toBe(862);
      expect(r.data.currentStreak).toBe(2);
      expect(r.data.longestStreak).toBe(3);
    }
  });

  it("fetchCookingStats returns null data when the user has no records", async () => {
    const r = await fetchCookingStats();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toBeNull();
  });

  it("fetchRecentCookedMeals maps completion rows to store shape", async () => {
    h.state.rows.cooking_completions = [
      {
        id: "c-1",
        recipe_id: "egg-fried-rice",
        recipe_name: "Egg Fried Rice",
        completed_at: new Date(2026, 8, 15, 20).toISOString(),
        servings: 1,
        protein_g: 29,
        calories: 480,
        cost_inr: 61,
        savings_inr: 139,
      },
    ];
    const r = await fetchRecentCookedMeals();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toHaveLength(1);
      expect(r.data[0]!.recipeId).toBe("egg-fried-rice");
      expect(r.data[0]!.deliveryCompareCost).toBe(200); // 61 + 139
    }
  });
});

// ── Cost completeness (migration 0008) ──────────────────────
// One contract on both write paths: `true` only when every recipe line
// contributed to the cost, `false` when the cost is a floor, and NO value at
// all when the client cannot say — which must reach the row as NULL (unknown)
// rather than being coerced into either boolean.

describe("cost completeness — writer A (record_cooking_completion)", () => {
  const base = {
    sessionToken: "tok-c1",
    recipeId: "paneer-egg-bhurji",
    recipeName: "Paneer Egg Bhurji",
    cookedAtMs: new Date(2026, 8, 16, 21).getTime(),
    servings: 2,
    proteinG: 38,
    calories: 520,
    costInr: 82,
    deliveryCompareInr: 303,
  };

  const argsOf = () =>
    h.state.rpcCalls.find((c) => c.fn === "record_cooking_completion")!.args as Record<
      string,
      unknown
    >;

  it("sends an explicit TRUE when the cost covered every line", async () => {
    await recordCookingCompletion({ ...base, costComplete: true });
    expect(argsOf().p_cost_complete).toBe(true);
  });

  it("sends an explicit FALSE when the cost is a floor", async () => {
    await recordCookingCompletion({ ...base, costComplete: false });
    expect(argsOf().p_cost_complete).toBe(false);
  });

  it("omits the parameter entirely when completeness is unknown", async () => {
    // An absent key is what lets the SQL default (NULL) apply. Sending
    // `false` here would relabel an unknown write as a known-partial one, and
    // sending `true` would invent a verified claim.
    await recordCookingCompletion(base);
    expect(Object.keys(argsOf())).not.toContain("p_cost_complete");
  });
});

describe("cost completeness — writer B (completed_meals insert)", () => {
  const row = () => h.state.rows.completed_meals[0]!;

  it("persists TRUE and FALSE verbatim", async () => {
    await insertCompletedMeals([mealEntry({ id: "c-1", costComplete: true })]);
    expect(row().cost_complete).toBe(true);

    h.state.rows.completed_meals = [];
    await insertCompletedMeals([mealEntry({ id: "c-2", costComplete: false })]);
    expect(row().cost_complete).toBe(false);
  });

  it("omits the column when completeness is unknown, leaving it NULL", async () => {
    await insertCompletedMeals([mealEntry({ id: "c-3" })]);
    expect(Object.keys(row())).not.toContain("cost_complete");
  });

  it("leaves the stored estimate untouched — the gate is not a rewrite", async () => {
    // savings_inr stays the row's own estimate; it is also the delivery
    // comparison basis mapMealRow reconstructs, so zeroing a partial row
    // would destroy data rather than remove a claim.
    await insertCompletedMeals([mealEntry({ id: "c-4", costComplete: false })]);
    expect(row().savings_inr).toBe(221); // 303 − 82, unchanged
    expect(row().cost_inr).toBe(82);
  });
});

describe("cost completeness — row mapping", () => {
  const sessionRow = (over: Record<string, unknown> = {}) => ({
    id: "session-c1",
    recipe_id: "masala-omelette",
    recipe_name: "Masala Omelette",
    completed_at: new Date(2026, 8, 17, 9).toISOString(),
    local_date: "2026-09-17",
    servings: 1,
    protein_g: 21,
    calories: 320,
    cost_inr: 40,
    savings_inr: 60,
    ...over,
  });

  it("restores a marker the row actually carries", async () => {
    h.state.rows.cooking_completions = [
      sessionRow({ id: "s-true", cost_complete: true }),
    ];
    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data[0]!.costComplete).toBe(true);
    // The delivery comparison reconstruction is unchanged by the marker.
    expect(r.data[0]!.deliveryCompareCost).toBe(100);
  });

  it("keeps a FALSE marker false — it is evidence, not a missing value", async () => {
    h.state.rows.cooking_completions = [
      sessionRow({ id: "s-false", cost_complete: false }),
    ];
    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data[0]!.costComplete).toBe(false);
  });

  it("leaves an unmarked historical row unknown", async () => {
    h.state.rows.cooking_completions = [sessionRow({ id: "s-null" })];
    const r = await fetchCompletedMeals();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data[0]!.costComplete).toBeUndefined();
  });

  it("maps the recent-cooked reader through the same rule", async () => {
    h.state.rows.cooking_completions = [
      sessionRow({ id: "s-recent", cost_complete: true }),
    ];
    const r = await fetchRecentCookedMeals();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data[0]!.costComplete).toBe(true);
  });
});

describe("cost completeness — aggregate response", () => {
  it("maps verified_meals and unverified_saved when the server sends them", async () => {
    h.state.rows.cooking_stats = [
      {
        user_id: "user-1",
        meals_cooked: 5,
        total_saved: 221,
        last_completed_at: new Date(2026, 8, 16, 21).toISOString(),
        current_streak: 2,
        longest_streak: 3,
        unverified_saved: 400,
        verified_meals: 1,
      },
    ];
    const r = await fetchCookingStats();
    expect(r.ok).toBe(true);
    if (!r.ok || !r.data) return;
    expect(r.data.totalSaved).toBe(221); // verified only
    expect(r.data.verifiedMeals).toBe(1);
    expect(r.data.unverifiedSaved).toBe(400);
    // Counts and streaks are unaffected by the money rule.
    expect(r.data.mealsCooked).toBe(5);
    expect(r.data.currentStreak).toBe(2);
    expect(r.data.longestStreak).toBe(3);
  });

  it("leaves the new fields undefined when the response predates 0008", async () => {
    // A missing key must mean "cannot verify", not "zero verified meals" —
    // `?? 0` here would invite an unqualified claim from the old total.
    h.state.rows.cooking_stats = [
      {
        user_id: "user-1",
        meals_cooked: 5,
        total_saved: 862,
        last_completed_at: null,
        current_streak: 0,
        longest_streak: 1,
      },
    ];
    const r = await fetchCookingStats();
    expect(r.ok).toBe(true);
    if (!r.ok || !r.data) return;
    expect(r.data.verifiedMeals).toBeUndefined();
    expect(r.data.unverifiedSaved).toBeUndefined();
    expect(r.data.mealsCooked).toBe(5);
    expect(r.data.longestStreak).toBe(1);
  });
});

describe("beta feedback", () => {
  it("inserts with the SIGNED-IN user's id only — client cannot choose ownership", async () => {
    h.state.rows.beta_feedback = [];
    const r = await insertBetaFeedback("recipe", "Onion quantity was way off for 2 servings.");
    expect(r.ok).toBe(true);
    expect(h.state.rows.beta_feedback).toHaveLength(1);
    expect(h.state.rows.beta_feedback[0]!.user_id).toBe("user-1");
  });

  it("rejects anonymous use and out-of-range messages before any network call", async () => {
    h.state.rows.beta_feedback = [];
    h.state.user = null;
    expect((await insertBetaFeedback("bug", "Signed out — must fail")).ok).toBe(false);
    h.state.user = { id: "user-1" };
    expect((await insertBetaFeedback("bug", "ab")).ok).toBe(false); // < 3 chars
    expect((await insertBetaFeedback("bug", "x".repeat(1001))).ok).toBe(false);
    expect(h.state.rows.beta_feedback).toHaveLength(0);
  });

  it("propagates insert failure without leaking details", async () => {
    h.state.rows.beta_feedback = [];
    const orig = h.client.from;
    h.client.from = (() => ({
      insert: async () => ({ error: { message: "rls violation" } }),
    })) as unknown as typeof h.client.from;
    const r = await insertBetaFeedback("general", "Network hiccup test message.");
    h.client.from = orig;
    expect(r).toEqual({ ok: false, reason: "error" });
    expect(h.state.rows.beta_feedback).toHaveLength(0);
  });
});

// ── Notification prefs (migration 0004) ──────────────────────

describe("notification prefs", () => {
  it("fetchNotificationPrefs returns null when the user never opted in", async () => {
    const r = await fetchNotificationPrefs();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toBeNull(); // defaults OFF — the app must treat this as all-channels-off
  });

  it("upsertNotificationChannels stores only known channels as booleans", async () => {
    const r = await upsertNotificationChannels({ web_push: true, sms: true } as never);
    expect(r.ok).toBe(true);
    const row = h.state.rows.notification_prefs[0]!;
    expect(row.user_id).toBe("user-1"); // own id only
    expect(row.channels).toEqual({ web_push: true }); // "sms" stripped client-side
  });

  it("fetchNotificationPrefs maps channels/quiet/cap and drops unknown flags", async () => {
    h.state.rows.notification_prefs = [
      {
        user_id: "user-1",
        channels: { web_push: true, email: false, sms: true },
        quiet_hours: { start: 21, end: 9 },
        max_per_week: 3,
        updated_at: new Date(2026, 8, 25, 10).toISOString(),
      },
    ];
    const r = await fetchNotificationPrefs();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data!.channels).toEqual({ web_push: true }); // unknown keys dropped
      expect(r.data!.quietHours).toEqual({ start: 21, end: 9 });
      expect(r.data!.maxPerWeek).toBe(3);
    }
  });

  it("pushAttentionState updates the mirror but never creates a row (opt-in stays explicit)", async () => {
    const mirror = { lastShown: { type: "unused_ingredients", recipeId: "egg-rice", at: 1790000000000 } };
    const rNoRow = await pushAttentionState(mirror);
    expect(rNoRow.ok).toBe(true);
    expect(h.state.rows.notification_prefs).toHaveLength(0); // no side-effect opt-in

    h.state.rows.notification_prefs = [
      { user_id: "user-1", channels: { web_push: true }, attention_state: {} },
    ];
    await pushAttentionState(mirror);
    expect(h.state.rows.notification_prefs[0]!.attention_state).toEqual(mirror);
  });

  it("pushAttentionState propagates failure as { ok: false }", async () => {
    h.state.rows.notification_prefs = [
      { user_id: "user-1", channels: {}, attention_state: {} },
    ];
    const orig = h.client.from;
    h.client.from = (() => ({
      update: () => ({
        eq: async () => ({ data: null, error: { message: "rls" }, rowCount: 0 }),
      }),
    })) as unknown as typeof h.client.from;
    const r = await pushAttentionState({ lastShown: null });
    h.client.from = orig;
    expect(r).toEqual({ ok: false, reason: "error" });
  });
});
