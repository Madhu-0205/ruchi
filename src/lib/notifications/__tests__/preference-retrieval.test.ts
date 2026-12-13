import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchAllergies, fetchDiet, processUser, type OptedInRow } from "../pipeline";
import {
  generateOpportunities,
  type PreferenceAvailability,
  type ServerSignals,
} from "../opportunities";
import { assessRecipeAllergens, ALLERGENS } from "@/lib/food/allergens";
import { isRecipeAllergenSafe } from "@/lib/food/recommendation-policy";
import { RECIPES } from "@/lib/data/recipes";

const NOW = Date.UTC(2026, 9, 2, 12, 0, 0);
const USER = "user-1";

type ReadResult = { data: unknown; error: unknown };

function fakeClient(
  handler: (table: string, column: string, value: string) => ReadResult | Promise<ReadResult>,
) {
  const calls: { table: string; column: string; value: string }[] = [];
  const client = {
    from(table: string) {
      return {
        select() {
          return {
            eq(column: string, value: string) {
              calls.push({ table, column, value });
              return {
                maybeSingle() {
                  return Promise.resolve(handler(table, column, value));
                },
              };
            },
          };
        },
      };
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const ok = (data: unknown): ReadResult => ({ data, error: null });
const dbError = (): ReadResult => ({ data: null, error: { message: "boom", code: "500" } });

function signals(over: Partial<ServerSignals> = {}): ServerSignals {
  return {
    userId: USER,
    now: NOW,
    history: [],
    weekKey: "2026-10-05",
    preferences: { status: "ok" },
    ...over,
  };
}

const historyEntry = (recipeId: string, cookedAt: number) => ({
  id: `h-${recipeId}`,
  recipeId,
  recipeName: "Paneer Egg Bhurji",
  cookedAt,
  servings: 1,
  proteinG: 30,
  calories: 500,
  cost: 50,
  deliveryCompareCost: 200,
});

describe("fetchAllergies — explicit retrieval state", () => {
  it("returns ok with no allergies only when explicitly confirmed", async () => {
    const { client } = fakeClient(() =>
      ok({ extras: { allergies: [], allergyStatus: "confirmed_none" } }),
    );
    await expect(fetchAllergies(client, USER)).resolves.toEqual({ status: "ok", value: [] });
  });

  it("returns ok with one allergy", async () => {
    const { client } = fakeClient(() =>
      ok({ extras: { allergies: ["milk"], allergyStatus: "confirmed_selection" } }),
    );
    await expect(fetchAllergies(client, USER)).resolves.toEqual({
      status: "ok",
      value: ["milk"],
    });
  });

  it("returns ok with multiple allergies", async () => {
    const { client } = fakeClient(() =>
      ok({
        extras: { allergies: ["milk", "peanut"], allergyStatus: "confirmed_selection" },
      }),
    );
    await expect(fetchAllergies(client, USER)).resolves.toEqual({
      status: "ok",
      value: ["milk", "peanut"],
    });
  });

  it("treats a missing profile as unavailable, not empty", async () => {
    const { client } = fakeClient(() => ok(null));
    await expect(fetchAllergies(client, USER)).resolves.toEqual({
      status: "unavailable",
      reason: "missing_profile",
    });
  });

  it("marks a missing allergy field as legacy, not an explicit empty list", async () => {
    const { client } = fakeClient(() => ok({ extras: { cuisines: ["Indian"] } }));
    await expect(fetchAllergies(client, USER)).resolves.toEqual({ status: "legacy" });
  });

  it("marks a missing extras object as legacy", async () => {
    const { client } = fakeClient(() => ok({ diet_preference: "vegetarian" }));
    await expect(fetchAllergies(client, USER)).resolves.toEqual({ status: "legacy" });
  });

  it("keeps an explicitly confirmed empty array as a successful empty selection", async () => {
    const { client } = fakeClient(() =>
      ok({ extras: { allergies: [], allergyStatus: "confirmed_none" } }),
    );
    await expect(fetchAllergies(client, USER)).resolves.toEqual({ status: "ok", value: [] });
  });

  it("treats a valid array without a confirmation marker as needs_review", async () => {
    const { client } = fakeClient(() => ok({ extras: { allergies: [] } }));
    await expect(fetchAllergies(client, USER)).resolves.toEqual({ status: "needs_review" });
  });

  it("treats a database error as unavailable", async () => {
    const { client } = fakeClient(() => dbError());
    await expect(fetchAllergies(client, USER)).resolves.toEqual({
      status: "unavailable",
      reason: "db_error",
    });
  });

  it("treats a network rejection as unavailable", async () => {
    const { client } = fakeClient(() => {
      throw new Error("network down");
    });
    await expect(fetchAllergies(client, USER)).resolves.toEqual({
      status: "unavailable",
      reason: "network_error",
    });
  });

  it("rejects malformed allergy data instead of guessing", async () => {
    const cases: unknown[] = [
      { extras: { allergies: "milk" } },
      { extras: { allergies: ["milk", 3] } },
      { extras: "not-an-object" },
      { extras: [] },
    ];
    for (const data of cases) {
      const { client } = fakeClient(() => ok(data));
      await expect(fetchAllergies(client, USER)).resolves.toEqual({
        status: "unavailable",
        reason: "malformed",
      });
    }
  });

  it("retrieves unknown allergen identifiers without discarding them", async () => {
    const { client } = fakeClient(() =>
      ok({
        extras: { allergies: ["dairy", "milk"], allergyStatus: "confirmed_selection" },
      }),
    );
    const read = await fetchAllergies(client, USER);
    expect(read.status).toBe("ok");
    if (read.status !== "ok") return;
    expect(read.value).toEqual(["dairy", "milk"]);
    const paneer = RECIPES.find((r) => r.ingredients.some((i) => i.ingredientId === "paneer"))!;
    // Ingredient assessment still sees the known milk; the policy is the
    // layer that rejects the unrecognized set.
    expect(assessRecipeAllergens(paneer, read.value).status).toBe("unsafe");
    expect(assessRecipeAllergens(paneer, ["dairy"]).status).toBe("safe");
    expect(isRecipeAllergenSafe(paneer, read.value)).toBe(false);
  });

  it("reads the current value after the user changes preferences", async () => {
    let current = ["milk"];
    const { client } = fakeClient(() =>
      ok({ extras: { allergies: current, allergyStatus: "confirmed_selection" } }),
    );
    const first = await fetchAllergies(client, USER);
    current = ["peanut"];
    const second = await fetchAllergies(client, USER);
    expect(first).toEqual({ status: "ok", value: ["milk"] });
    expect(second).toEqual({ status: "ok", value: ["peanut"] });
  });

  it("keeps ownership scoped to the requested user id", async () => {
    const { client, calls } = fakeClient(() =>
      ok({ extras: { allergies: [], allergyStatus: "confirmed_none" } }),
    );
    await fetchAllergies(client, USER);
    expect(calls).toEqual([{ table: "profiles", column: "id", value: USER }]);
  });
});

describe("fetchDiet — explicit retrieval state", () => {
  it("returns ok for a valid stored diet", async () => {
    const { client } = fakeClient(() => ok({ diet_preference: "vegetarian" }));
    await expect(fetchDiet(client, USER)).resolves.toEqual({ status: "ok", value: "vegetarian" });
  });

  it("defaults a legacy row with no diet field to eggetarian", async () => {
    const { client } = fakeClient(() => ok({ diet_preference: null }));
    await expect(fetchDiet(client, USER)).resolves.toEqual({
      status: "ok",
      value: "eggetarian",
    });
  });

  it("treats missing profile, db error and malformed diet as unavailable", async () => {
    const missing = fakeClient(() => ok(null)).client;
    const db = fakeClient(() => dbError()).client;
    const malformed = fakeClient(() => ok({ diet_preference: "vegan" })).client;
    await expect(fetchDiet(missing, USER)).resolves.toEqual({
      status: "unavailable",
      reason: "missing_profile",
    });
    await expect(fetchDiet(db, USER)).resolves.toEqual({
      status: "unavailable",
      reason: "db_error",
    });
    await expect(fetchDiet(malformed, USER)).resolves.toEqual({
      status: "unavailable",
      reason: "malformed",
    });
  });
});

describe("processUser — preference failure suppresses delivery", () => {
  function processClient(profile: ReadResult) {
    return {
      from(table: string) {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({ maybeSingle: () => Promise.resolve(profile) }),
            }),
          };
        }
        if (table === "cooking_completions" || table === "completed_meals") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => Promise.resolve({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        throw new Error(`unexpected table ${table}`);
      },
    } as unknown as SupabaseClient;
  }

  const row: OptedInRow = {
    user_id: USER,
    channels: { web_push: true },
    web_push_subscription: { endpoint: "https://example.test/push" },
    quiet_hours: null,
    max_per_week: null,
    type_prefs: null,
    paused_session: null,
    kitchen_mirror: null,
    last_action: null,
    attention_state: null,
  };

  it("returns skipped and never delivers when the profile read fails", async () => {
    const deliver = vi.fn(async () => ({ ok: true }));
    const outcome = await processUser(
      processClient(dbError()),
      row,
      NOW,
      { deliver } as unknown as Parameters<typeof processUser>[3],
    );
    expect(outcome).toBe("skipped");
    expect(deliver).not.toHaveBeenCalled();
  });

  it("suppresses delivery for unknown allergy identifiers", async () => {
    const deliver = vi.fn(async () => ({ ok: true }));
    const outcome = await processUser(
      processClient(
        ok({
          diet_preference: "eggetarian",
          extras: { allergies: ["dairy", "milk"], allergyStatus: "confirmed_selection" },
        }),
      ),
      row,
      NOW,
      { deliver } as unknown as Parameters<typeof processUser>[3],
    );
    expect(outcome).toBe("skipped");
    expect(deliver).not.toHaveBeenCalled();
  });

  it("suppresses delivery for a legacy missing allergy field", async () => {
    const deliver = vi.fn(async () => ({ ok: true }));
    const outcome = await processUser(
      processClient(ok({ diet_preference: "eggetarian", extras: { cuisines: ["Indian"] } })),
      row,
      NOW,
      { deliver } as unknown as Parameters<typeof processUser>[3],
    );
    expect(outcome).toBe("skipped");
    expect(deliver).not.toHaveBeenCalled();
  });

  it("suppresses delivery for a server array without a confirmation marker", async () => {
    const deliver = vi.fn(async () => ({ ok: true }));
    const outcome = await processUser(
      processClient(ok({ diet_preference: "eggetarian", extras: { allergies: [] } })),
      row,
      NOW,
      { deliver } as unknown as Parameters<typeof processUser>[3],
    );
    expect(outcome).toBe("skipped");
    expect(deliver).not.toHaveBeenCalled();
  });
});

describe("generateOpportunities — preference failure suppression", () => {
  const blockedPreferences: PreferenceAvailability[] = [
    { status: "unavailable", reason: "db_error" },
    { status: "legacy" },
    { status: "needs_review" },
    { status: "unrecognized", unknownIds: ["dairy"] },
  ];

  const fixtures: { name: string; signals: ServerSignals }[] = [
    {
      name: "resume_cooking",
      signals: signals({
        pausedSession: {
          recipeId: "paneer-egg-bhurji",
          stepIndex: 1,
          stepCount: 4,
          pausedAt: NOW - 10 * 60_000,
        },
      }),
    },
    {
      name: "explicit_followup",
      signals: signals({
        lastAction: { kind: "scan", at: NOW - 60_000 },
        kitchen: { ids: ["egg", "paneer", "onion", "tomato"], updatedAt: NOW },
      }),
    },
    {
      name: "cook_again",
      signals: signals({ history: [historyEntry("paneer-egg-bhurji", NOW - 2 * 86_400_000)] }),
    },
    {
      name: "contextual_meal",
      signals: signals({
        mealWindowLabel: "dinner",
        kitchen: { ids: ["egg", "paneer", "onion", "tomato"], updatedAt: NOW },
      }),
    },
    {
      name: "discover_opportunity",
      signals: signals({ history: [historyEntry("paneer-egg-bhurji", NOW - 3 * 86_400_000)] }),
    },
    {
      name: "ingredient_opportunity",
      signals: signals({
        kitchen: { ids: ["egg", "paneer", "onion", "tomato"], updatedAt: NOW },
      }),
    },
    {
      name: "personality",
      signals: signals({
        history: [historyEntry("paneer-egg-bhurji", NOW - 60 * 60_000)],
        allergies: ALLERGENS.map((a) => a.id),
      }),
    },
  ];

  for (const preferenceState of blockedPreferences) {
    for (const fixture of fixtures) {
      it(`suppresses ${fixture.name} when preferences are ${preferenceState.status}`, () => {
        expect(
          generateOpportunities({ ...fixture.signals, preferences: preferenceState }),
        ).toEqual([]);
      });
    }
  }

  it("still produces candidates when preferences were read successfully", () => {
    const opps = generateOpportunities(
      signals({
        pausedSession: {
          recipeId: "paneer-egg-bhurji",
          stepIndex: 1,
          stepCount: 4,
          pausedAt: NOW - 10 * 60_000,
        },
      }),
    );
    expect(opps.some((o) => o.type === "resume_cooking")).toBe(true);
  });

  it("never emits a recipe for a diet/allergy the user did not choose", () => {
    // Vegetarian + milk allergy: every returned opportunity that names a
    // recipe must pass the same policy (checked through recommendation engine
    // output already gated by the engine; this asserts no unfiltered pick).
    const opps = generateOpportunities(
      signals({
        diet: "vegetarian",
        allergies: ["milk"],
        kitchen: { ids: ["paneer", "tomato", "onion"], updatedAt: NOW },
        history: [historyEntry("paneer-egg-bhurji", NOW - 3 * 86_400_000)],
      }),
    );
    for (const opp of opps) {
      if (!opp.facts.recipeId) continue;
      const recipe = RECIPES.find((r) => r.id === opp.facts.recipeId)!;
      expect(recipe.diet).not.toBe("nonveg");
      expect(
        assessRecipeAllergens(recipe, ["milk"]).status === "unsafe",
      ).toBe(false);
    }
  });
});
