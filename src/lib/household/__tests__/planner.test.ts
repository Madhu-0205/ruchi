import { describe, expect, it } from "vitest";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import {
  dateRange,
  formatPlanBudget,
  generatePlan,
  parsePlanRequest,
  planIngredientNeeds,
} from "@/lib/household/planner";

describe("plan request parsing", () => {
  it("understands the brief's example sentence", () => {
    const request = parsePlanRequest(
      "Plan seven days of vegetarian meals for four people within ₹2,500.",
    );
    expect(request.days).toBe(7);
    expect(request.people).toBe(4);
    expect(request.diet).toBe("vegetarian");
    expect(request.budgetPaise).toBe(250000);
  });

  it("understands a student budget request and leaves unknowns unset", () => {
    const request = parsePlanRequest("Create a high-protein meal plan for a student with a limited budget.");
    expect(request.highProtein).toBe(true);
    expect(request.days).toBe(7);
    expect(request.budgetPaise).toBeNull();
  });

  it("understands pantry-first phrasing", () => {
    const request = parsePlanRequest("Plan meals using ingredients already available in my kitchen.");
    expect(request.usePantry).toBe(true);
  });
});

describe("plan generation", () => {
  const base = {
    recipes: RECIPES,
    allergyStatus: "confirmed_none" as const,
  };

  it("creates one meal per slot per day with real recipes", () => {
    const plan = generatePlan({
      ...base,
      request: {
        days: 7,
        people: 4,
        diet: "vegetarian",
        highProtein: false,
        usePantry: false,
        budgetPaise: 250000,
      },
      startDate: new Date(2026, 0, 5),
    });
    expect(plan.dates[0]).toBe("2026-01-05");
    expect(plan.entries).toHaveLength(28);
    expect(plan.entries.every((e) => getRecipe(e.recipeId))).toBe(true);
    expect(plan.entries.every((e) => e.servings === 4)).toBe(true);
    expect(plan.distinctRecipes).toBeGreaterThanOrEqual(10);
  });

  it("never repeats a recipe on the same day", () => {
    const plan = generatePlan({
      ...base,
      request: { days: 5, people: 2, diet: "non-vegetarian", highProtein: false, usePantry: false, budgetPaise: null },
      startDate: new Date(2026, 2, 1),
    });
    for (const date of plan.dates) {
      const ids = plan.entries.filter((e) => e.date === date).map((e) => e.recipeId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("respects a vegetarian request", () => {
    const plan = generatePlan({
      ...base,
      request: { days: 7, people: 2, diet: "vegetarian", highProtein: false, usePantry: false, budgetPaise: null },
    });
    expect(
      plan.entries.every((e) => getRecipe(e.recipeId)!.diet === "veg"),
    ).toBe(true);
  });

  it("trims the plan to fit a stated budget when cheaper dishes exist", () => {
    const plan = generatePlan({
      ...base,
      request: {
        days: 3,
        people: 2,
        diet: "vegetarian",
        highProtein: false,
        usePantry: false,
        budgetPaise: 45000,
      },
      startDate: new Date(2026, 5, 1),
    });
    expect(plan.overBudget).toBe(false);
    expect(plan.totalCost * 100).toBeLessThanOrEqual(45000);
  });

  it("reports costs and pantry needs deterministically", () => {
    const plan = generatePlan({
      ...base,
      request: { days: 2, people: 2, diet: "eggetarian", highProtein: true, usePantry: true, budgetPaise: null },
      availableIds: ["rice", "egg", "onion", "tomato"],
      seed: 42,
      startDate: new Date(2026, 7, 1),
    });
    const again = generatePlan({
      ...base,
      request: { days: 2, people: 2, diet: "eggetarian", highProtein: true, usePantry: true, budgetPaise: null },
      availableIds: ["rice", "egg", "onion", "tomato"],
      seed: 42,
      startDate: new Date(2026, 7, 1),
    });
    expect(plan.entries.map((e) => e.recipeId)).toEqual(again.entries.map((e) => e.recipeId));
    expect(plan.totalCost).toBeGreaterThan(0);
    expect(planIngredientNeeds(plan.entries, getRecipe).length).toBeGreaterThan(3);
    expect(formatPlanBudget(plan)).toMatch(/₹/);
  });

  it("builds a date range including month boundaries", () => {
    expect(dateRange(new Date(2026, 0, 30), 3)).toEqual([
      "2026-01-30",
      "2026-01-31",
      "2026-02-01",
    ]);
  });
});
