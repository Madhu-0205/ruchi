import { describe, expect, it } from "vitest";
import {
  initialCookingStep,
  nextCookingStep,
  previousCookingStep,
  startupCookTarget,
} from "@/lib/engine/cooking-navigation";

describe("cooking step navigation", () => {
  it("advances exactly one step and clamps at the final step", () => {
    expect(nextCookingStep(0, 3)).toBe(1);
    expect(nextCookingStep(1, 3)).toBe(2);
    expect(nextCookingStep(2, 3)).toBe(2);
  });

  it("goes back exactly one step and clamps at the first step", () => {
    expect(previousCookingStep(2, 3)).toBe(1);
    expect(previousCookingStep(1, 3)).toBe(0);
    expect(previousCookingStep(0, 3)).toBe(0);
  });

  it("keeps rapid consecutive transitions in a valid single-step sequence", () => {
    let index = 0;
    const visited: number[] = [index];
    for (let i = 0; i < 8; i += 1) {
      index = nextCookingStep(index, 4);
      visited.push(index);
    }
    expect(visited).toEqual([0, 1, 2, 3, 3, 3, 3, 3, 3]);

    let back = index;
    const returned: number[] = [back];
    for (let i = 0; i < 8; i += 1) {
      back = previousCookingStep(back, 4);
      returned.push(back);
    }
    expect(returned).toEqual([3, 2, 1, 0, 0, 0, 0, 0, 0]);
  });

  it("resets safely for an empty or single-step recipe", () => {
    expect(nextCookingStep(0, 0)).toBe(0);
    expect(previousCookingStep(0, 0)).toBe(0);
    expect(nextCookingStep(0, 1)).toBe(0);
    expect(previousCookingStep(0, 1)).toBe(0);
  });

  it("resumes only a pause for the active recipe and otherwise starts fresh", () => {
    const paused = { recipeId: "cheese-maggi", stepIndex: 2 };
    expect(initialCookingStep("cheese-maggi", paused, 3)).toBe(2);
    expect(initialCookingStep("masala-egg-sandwich", paused, 4)).toBe(0);
    expect(initialCookingStep("cheese-maggi", null, 3)).toBe(0);
    expect(initialCookingStep("cheese-maggi", { recipeId: "cheese-maggi", stepIndex: 99 }, 3)).toBe(2);
  });

  // Regression: a reload used to land on Home because nothing read the saved
  // cook at startup. `startupCookTarget` is that decision; these cases pin
  // the startup path SafeArea runs once the owner's partition is loaded.
  it("startup: a saved cook past step one resumes its recipe and servings, not Home", () => {
    const known = (id: string) => id === "cheese-maggi";
    expect(startupCookTarget({ recipeId: "cheese-maggi", stepIndex: 2, servings: 4 }, known)).toEqual({
      recipeId: "cheese-maggi",
      servings: 4,
    });
    // Absent or invalid saved servings fall back to 1, never an invented portion.
    expect(startupCookTarget({ recipeId: "cheese-maggi", stepIndex: 1 }, known)).toEqual({
      recipeId: "cheese-maggi",
      servings: 1,
    });
    expect(startupCookTarget({ recipeId: "cheese-maggi", stepIndex: 1, servings: 9 }, known)).toEqual({
      recipeId: "cheese-maggi",
      servings: 1,
    });
  });

  it("startup: no saved cook, a first-step or unknown-recipe cook lands on Home (null)", () => {
    const known = (id: string) => id === "cheese-maggi";
    expect(startupCookTarget(null, known)).toBeNull();
    expect(startupCookTarget(undefined, known)).toBeNull();
    expect(startupCookTarget({ recipeId: "cheese-maggi", stepIndex: 0, servings: 2 }, known)).toBeNull();
    expect(startupCookTarget({ recipeId: "gone-recipe", stepIndex: 2, servings: 2 }, known)).toBeNull();
    expect(startupCookTarget({ recipeId: "", stepIndex: 2 }, known)).toBeNull();
  });
});
