import { describe, expect, it } from "vitest";
import { sameCookRoute } from "@/lib/cooking/completion-marker";

describe("completed cook route matching", () => {
  const base = {
    recipeId: "paneer-bhurji",
    servings: 4,
    optionalIds: ["capsicum", "coriander-leaves"],
    substitutions: { paneer: "tofu" },
  };

  it("matches the same recipe, servings, options and swaps in any key order", () => {
    expect(
      sameCookRoute(base, {
        recipeId: "paneer-bhurji",
        servings: 4,
        optionalIds: ["coriander-leaves", "capsicum"],
        substitutions: { paneer: "tofu" },
      }),
    ).toBe(true);
  });

  it("does not treat a different cooking context as the finished session", () => {
    expect(sameCookRoute(base, { ...base, servings: 2 })).toBe(false);
    expect(sameCookRoute(base, { ...base, recipeId: "dal-rice" })).toBe(false);
    expect(sameCookRoute(base, { ...base, substitutions: {} })).toBe(false);
    expect(sameCookRoute(base, { ...base, optionalIds: ["capsicum"] })).toBe(false);
    expect(sameCookRoute(base, null)).toBe(false);
  });
});
