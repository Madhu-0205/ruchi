// Phase 1A.2 display regressions.
// These render actual markup so a stale animation-owned value or a missing
// quantity would fail even though the calculation props are correct.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NumberFlow } from "@/components/ui";
import {
  MissingIngredientList,
  missingIngredientItems,
} from "@/components/MissingIngredientList";
import { getRecipe } from "@/lib/data/recipes";

function renderNumber(value: number, prefix = "", suffix = ""): string {
  return renderToStaticMarkup(
    createElement(NumberFlow, { value, prefix, suffix }),
  );
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function renderMissing(recipeId: string, servings: number): string {
  const recipe = getRecipe(recipeId);
  if (!recipe) throw new Error(`${recipeId} missing`);
  return renderToStaticMarkup(
    createElement(MissingIngredientList, {
      recipe,
      inventoryIds: [],
      servings,
      onAdd: () => undefined,
    }),
  );
}

describe("deterministic Nutrition band values", () => {
  it("renders the authoritative value and unit immediately", () => {
    expect(visibleText(renderNumber(16, "", " g"))).toBe("16 g");
    expect(visibleText(renderNumber(285))).toBe("285");
    expect(visibleText(renderNumber(46, "₹"))).toBe("₹46");
  });

  it("shows each new value after consecutive changes without an old frame", () => {
    const sequence = [285, 217, 217, 681, 517, 744, 662, 641, 16];
    for (const value of sequence) {
      const html = renderNumber(value);
      expect(visibleText(html)).toBe(String(value));
    }
  });

  it("does not depend on animation-frame callbacks to show the latest value", () => {
    const original = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => {
      throw new Error("Nutrition rendering must not wait for an animation frame");
    };
    try {
      expect(visibleText(renderNumber(707))).toBe("707");
      expect(visibleText(renderNumber(641))).toBe("641");
    } finally {
      globalThis.requestAnimationFrame = original;
    }
  });
});

describe("missing required ingredient quantities", () => {
  it("renders scaled quantities at 1, 2, 3 and 4 servings", () => {
    const expected = new Map([
      [1, ["60 g", "100 g"]],
      [2, ["120 g", "200 g"]],
      [3, ["180 g", "300 g"]],
      [4, ["240 g", "400 g"]],
    ]);

    for (const [servings, quantities] of expected) {
      const text = visibleText(renderMissing("dal-rice", servings));
      expect(text).toContain("Toor dal");
      expect(text).toContain("Rice");
      for (const qty of quantities) expect(text).toContain(qty);
    }
  });

  it("keeps optional ingredients out of the missing required list", () => {
    const items = missingIngredientItems(getRecipe("cheese-maggi")!, [], 2);
    const names = items.map((item) => item.name);
    expect(names).toContain("Instant noodles");
    expect(names).toContain("Cheese");
    expect(names).not.toContain("Onion");
    expect(names).not.toContain("Tomato");
    expect(names).not.toContain("Green chili");
  });

  it("shows a count for unresolved produce instead of inventing grams", () => {
    for (const [servings, qty] of [
      [1, "½"],
      [2, "1"],
      [3, "1½"],
      [4, "2"],
    ] as const) {
      const text = visibleText(renderMissing("baingan-bharta", servings));
      expect(text).toContain(`Brinjal (eggplant) ${qty}`);
      expect(text).not.toContain(`Brinjal (eggplant) ${qty} g`);
    }
  });
});
