// Regression tests for the Profile "7 days" numbers.
//
// Bug: `weeklyProgress` summed every history row in the window, so a
// double-fired "done" tap (two rows, same dish, same day) counted as two
// meals — while the server's cooking_stats view dedupes by session id.
// The two surfaces could disagree for the same user.
//
// The local rule now matches the server's: one dish on one local day is
// one meal. Nothing else about the calculation changed.

import { describe, expect, it, vi } from "vitest";

// zustand's persist middleware touches localStorage as soon as the store
// module is evaluated; Node has no Storage. In-memory only — nothing is
// written to disk.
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

function meal(
  id: string,
  recipeId: string,
  daysAgo: number,
  proteinG = 12,
  cost = 50,
  deliveryCompareCost = 120,
): MealHistoryEntry {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(12, 0, 0, 0);
  return {
    id,
    recipeId,
    recipeName: recipeId,
    cookedAt: d.getTime(),
    servings: 1,
    proteinG,
    calories: 300,
    cost,
    deliveryCompareCost,
    // Complete totals: a saving may only be claimed from a complete cost.
    nutritionComplete: true,
    costComplete: true,
  };
}

describe("weeklyProgress", () => {
  it("counts a dish once per day, even when the completion fires twice", () => {
    const w = weeklyProgress({ history: [meal("a", "egg-rice", 1), meal("b", "egg-rice", 1)] });
    expect(w.meals).toBe(1);
    expect(w.protein).toBe(12);
    expect(w.saved).toBe(70);
  });

  it("still counts different dishes on the same day separately", () => {
    const w = weeklyProgress({
      history: [meal("a", "egg-rice", 1), meal("b", "dal-rice", 1)],
    });
    expect(w.meals).toBe(2);
  });

  it("ignores meals outside the 7-day window", () => {
    const w = weeklyProgress({ history: [meal("old", "egg-rice", 20)] });
    expect(w.meals).toBe(0);
    expect(w.saved).toBe(0);
    expect(w.protein).toBe(0);
  });

  it("returns a 7-day series with the same deduped counts", () => {
    const w = weeklyProgress({ history: [meal("a", "egg-rice", 1), meal("b", "egg-rice", 1)] });
    expect(w.week).toHaveLength(7);
    expect(w.week.reduce((n, d) => n + d.meals, 0)).toBe(1);
  });

  it("never invents savings when the comparison isn't positive", () => {
    const w = weeklyProgress({ history: [meal("a", "egg-rice", 1, 12, 120, 100)] });
    expect(w.meals).toBe(1);
    expect(w.saved).toBe(0);
  });
});
