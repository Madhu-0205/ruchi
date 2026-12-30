// Static render checks for the cooking-first readiness UI and inline allergy
// review. No DOM library: renderToStaticMarkup pins the real markup and copy.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getRecipe } from "@/lib/data/recipes";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import { evaluateIngredientReadiness } from "@/lib/cooking/readiness";
import {
  IngredientReadinessGroups,
  IngredientReadinessPanel,
  type ReadinessActions,
} from "@/components/cooking/IngredientReadiness";
import { AllergyReviewSheet } from "@/components/cooking/AllergyReviewSheet";
import type { UserPreferences } from "@/lib/types";

const noopActions: ReadinessActions = {
  onHave: () => undefined,
  onMarkMissing: () => undefined,
  onSelectReplacement: () => undefined,
  onClearReplacement: () => undefined,
};

const confirmed = {
  ...DEFAULT_PREFERENCES,
  allergyStatus: "confirmed_none",
} as UserPreferences;

describe("IngredientReadiness markup", () => {
  it("shows the friendly checks for an empty Kitchen and offers I have this and swaps", () => {
    const recipe = getRecipe("paneer-bhurji")!;
    const readiness = evaluateIngredientReadiness({
      recipe,
      servings: 2,
      inventoryIds: [],
      prefs: confirmed,
    });
    const html = renderToStaticMarkup(
      createElement(IngredientReadinessPanel, { readiness, actions: noopActions }),
    );
    expect(html).toContain("You&#x27;re almost ready to cook.");
    expect(html).toContain("0 of 3 ingredients available.");
    expect(html).toContain("Let&#x27;s check what you have.");
    expect(html).toContain("Not recorded in your Kitchen");
    expect(html).toContain("I have this");
    expect(html).toContain("Suitable alternatives");
    expect(html).toContain("Tofu");
    expect(html).toContain("Use tofu");
    expect(html).toContain("Not in your Kitchen list");
    // Optional capsicum is not listed as mandatory.
    const requiredBlock = html.split("Suitable alternatives")[1] ?? "";
    expect(requiredBlock).not.toContain("Capsicum");
  });

  it("states honestly when no suitable replacement exists", () => {
    const recipe = getRecipe("ragda-chaat")!;
    const readiness = evaluateIngredientReadiness({
      recipe,
      servings: 2,
      inventoryIds: [],
      prefs: confirmed,
    });
    const html = renderToStaticMarkup(
      createElement(IngredientReadinessGroups, { readiness, actions: noopActions }),
    );
    expect(html).toContain("No suitable replacement found.");
  });

  it("shows a selected replacement as active and lets the user restore the original", () => {
    const recipe = getRecipe("paneer-bhurji")!;
    const readiness = evaluateIngredientReadiness({
      recipe,
      servings: 2,
      inventoryIds: ["onion", "tomato", "tofu"],
      prefs: confirmed,
      selectedReplacements: { paneer: "tofu" },
    });
    const html = renderToStaticMarkup(
      createElement(IngredientReadinessPanel, { readiness, actions: noopActions }),
    );
    expect(html).toContain("Using");
    expect(html).toContain("Tofu");
    expect(html).toContain("instead of");
    expect(html).toContain("Use original");
    expect(html).toContain("3 of 3 ingredients available.");
  });
});

describe("AllergyReviewSheet markup", () => {
  it("does not preselect no allergies and requires an explicit choice", () => {
    const html = renderToStaticMarkup(
      createElement(AllergyReviewSheet, {
        recipeName: "Paneer Bhurji",
        initialAllergies: [],
        onSave: () => ({ ok: true } as const),
        onSaved: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain("Confirm your allergy preferences");
    expect(html).toContain("I have no known food allergies");
    expect(html).toContain("Paneer Bhurji");
    // The no-allergies option is present and unselected; confirm starts disabled.
    const sections = html.split("I have no known food allergies");
    const noneButtonTag = sections[0]!.slice(sections[0]!.lastIndexOf("<button"));
    expect(noneButtonTag).toContain('aria-pressed="false"');
    expect(html).toMatch(/disabled=""[^>]*>(?:Saving|Confirm|Select)/);
  });

  it("keeps existing saved allergies visible without auto-confirming them", () => {
    const html = renderToStaticMarkup(
      createElement(AllergyReviewSheet, {
        recipeName: "Paneer Bhurji",
        initialAllergies: ["milk"],
        onSave: () => ({ ok: true } as const),
        onSaved: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain("Milk &amp; dairy");
    const sections = html.split("Milk &amp; dairy");
    const milkButtonTag = sections[0]!.slice(sections[0]!.lastIndexOf("<button"));
    expect(milkButtonTag).toContain('aria-pressed="true"');
    expect(html).not.toContain("We couldn&#x27;t save");
  });
});
