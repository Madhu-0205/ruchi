// Phase 2 verification: does "one dish per local day" equal the server's
// "one session per session_id"?
//
// Server (0003_cooking_stats.sql): `cooking_completions.session_id` is
// UNIQUE, and `record_cooking_completion()` returns 'duplicate' without
// writing for a repeat of the same session token. A cooking session in this
// app is one recipe (CookingMode mounts once per recipe and mints one token),
// so the server's unit is "one completed session", not "one dish per day".
//
// Client (`weeklyProgress`): de-duplicates on `mealKey` = recipeId + local
// day, which is also the identity `logCookedMeal` uses when it replaces an
// existing same-day row instead of appending.
//
// These tests pin the client rules so any future change to either side is
// visible. Where the two rules genuinely differ (two separate sessions of the
// same dish on one day) the difference is asserted explicitly.
//
// NOTE: not covered — the legacy `completed_meals` mirror. The server view
// unions `cooking_completions` with `completed_meals`, and the client still
// writes both, so server-side all-time totals can count a signed-in meal
// twice. That is a data-layer defect; see the Phase 2 verification report.

import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

import { weeklyProgress } from "@/lib/store";
import type { MealHistoryEntry } from "@/lib/types";

function at(recipeId: string, when: Date, id = `${recipeId}-${when.getTime()}`): MealHistoryEntry {
  return {
    id,
    recipeId,
    recipeName: recipeId,
    cookedAt: when.getTime(),
    servings: 1,
    proteinG: 10,
    calories: 300,
    cost: 60,
    deliveryCompareCost: 140,
    nutritionComplete: true,
    costComplete: true,
  };
}

function daysAgo(days: number, hour = 12): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

describe("weeklyProgress vs session dedupe", () => {
  it("counts two sessions of the same dish on one day once (server would count two rows)", () => {
    // Two CookingMode runs today → two session tokens → two server rows.
    // Locally the second `logCookedMeal` replaces the first (same recipeId +
    // day), so the week card shows one. The rules differ here by design;
    // this test documents which number the Profile shows.
    const w = weeklyProgress({
      history: [at("egg-rice", daysAgo(0, 9), "s1"), at("egg-rice", daysAgo(0, 20), "s2")],
    });
    expect(w.meals).toBe(1);
    expect(w.week.at(-1)?.meals).toBe(1);
  });

  it("counts several dishes cooked on the same day separately", () => {
    const w = weeklyProgress({
      history: [
        at("egg-rice", daysAgo(1, 12)),
        at("dal-rice", daysAgo(1, 12)),
        at("paneer-bhurji", daysAgo(1, 13)),
      ],
    });
    expect(w.meals).toBe(3);
  });

  it("counts the same recipe on different days once per day", () => {
    const w = weeklyProgress({
      history: [at("egg-rice", daysAgo(0)), at("egg-rice", daysAgo(1)), at("egg-rice", daysAgo(6))],
    });
    expect(w.meals).toBe(3);
    expect(w.week.map((d) => d.meals).reduce((n, x) => n + x, 0)).toBe(3);
  });

  it("ignores exact duplicate history records", () => {
    const m = at("egg-rice", daysAgo(2));
    const w = weeklyProgress({ history: [m, { ...m }, { ...m, id: "copy" }] });
    expect(w.meals).toBe(1);
    expect(w.protein).toBe(10);
    expect(w.saved).toBe(80);
  });

  it("treats a minute either side of local midnight as two days", () => {
    const lateYesterday = new Date();
    lateYesterday.setDate(lateYesterday.getDate() - 1);
    lateYesterday.setHours(23, 59, 0, 0);
    const earlyToday = new Date();
    earlyToday.setHours(0, 1, 0, 0);
    const w = weeklyProgress({
      history: [at("egg-rice", lateYesterday), at("egg-rice", earlyToday)],
    });
    expect(w.meals).toBe(2);
    expect(w.week.at(-1)?.meals).toBe(1);
    expect(w.week.at(-2)?.meals).toBe(1);
  });

  it("handles empty history without producing a week of phantom days", () => {
    const w = weeklyProgress({ history: [] });
    expect(w.meals).toBe(0);
    expect(w.saved).toBe(0);
    expect(w.protein).toBe(0);
    expect(w.week).toHaveLength(7);
    expect(w.week.every((d) => d.meals === 0)).toBe(true);
  });

  it("skips records whose timestamp is missing or invalid", () => {
    const bad = [
      { ...at("egg-rice", daysAgo(1)), cookedAt: Number.NaN },
      { ...at("dal-rice", daysAgo(1)), cookedAt: undefined as unknown as number },
      { ...at("khichdi", daysAgo(1)), cookedAt: "yesterday" as unknown as number },
    ];
    const w = weeklyProgress({ history: bad });
    expect(w.meals).toBe(0);
    expect(w.saved).toBe(0);
    expect(w.protein).toBe(0);
    expect(w.week.every((d) => d.meals === 0)).toBe(true);
  });

  it("keeps one bad record from suppressing the valid ones", () => {
    const w = weeklyProgress({
      history: [{ ...at("egg-rice", daysAgo(1)), cookedAt: Number.NaN }, at("dal-rice", daysAgo(1))],
    });
    expect(w.meals).toBe(1);
  });
});
