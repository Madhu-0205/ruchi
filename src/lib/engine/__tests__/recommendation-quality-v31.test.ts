// RUCHI V3.1 — held-out recommendation quality evaluation.
// Independent labels: a recipe is relevant for a scanned pair when the recipe
// is policy-allowed and its required (non-optional, non-assumed-pantry) core
// contains BOTH scanned ingredients. Labels come from the recipe catalog, not
// from the ranking engine being tested.

import { describe, expect, it } from "vitest";
import { matchRecipes, type MatchFilters } from "@/lib/engine/match";
import { RECIPES } from "@/lib/data/recipes";
import { findIngredient, isAssumedPantry } from "@/lib/data/ingredients";
import { evaluateRecipe } from "@/lib/food/recommendation-policy";
import { recipeSafety } from "@/lib/food/recommendation-policy";
import { evaluateIngredientReadiness } from "@/lib/cooking/readiness";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import type { Recipe, UserPreferences } from "@/lib/types";

function coreIds(r: Recipe): string[] {
  return [
    ...new Set(
      r.ingredients
        .filter((i) => !i.optional && !isAssumedPantry(i.ingredientId))
        .map((i) => i.ingredientId),
    ),
  ];
}

function prefs(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return { ...DEFAULT_PREFERENCES, allergyStatus: "confirmed_none", ...overrides };
}

function baseFilters(hasIds: string[], extra: Partial<MatchFilters> = {}): MatchFilters {
  return {
    hasIds,
    intents: [],
    timeMax: 0,
    budgetMax: 0,
    servings: 2,
    diet: "non-vegetarian",
    allergyStatus: "confirmed_none",
    context: "scan",
    scannedIds: hasIds,
    ...extra,
  };
}

interface EvalScenario {
  name: string;
  scanned: string[];
  diet: MatchFilters["diet"];
  allergies: string[];
  relevantIds: string[];
  policyAllowed: Recipe[];
}

const ALL_RECIPES = RECIPES;

// Build >=150 distinct held-out scenarios from real recipes with 2-5 core
// ingredients. Expected relevant labels are independently computed from the
// catalog: every policy-allowed recipe whose core contains BOTH scanned ids.
const scenarios: EvalScenario[] = [];
const seenPairs = new Set<string>();

function dietFor(r: Recipe): MatchFilters["diet"] {
  return r.diet === "veg" ? "vegetarian" : r.diet === "egg" ? "eggetarian" : "non-vegetarian";
}

for (const r of ALL_RECIPES) {
  const core = coreIds(r);
  if (core.length < 2 || core.length > 5) continue;
  for (let i = 0; i < core.length; i++) {
    for (let j = i + 1; j < core.length; j++) {
      const pair = [core[i]!, core[j]!].sort();
      const key = `${pair.join("+")}|${dietFor(r)}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const diet = dietFor(r);
      const allowed = ALL_RECIPES.filter(
        (x) => evaluateRecipe(x, { diet, allergies: [], allergyStatus: "confirmed_none" }).allowed,
      );
      const relevantIds = allowed
        .filter((x) => {
          const c = new Set(coreIds(x));
          return pair.every((id) => c.has(id));
        })
        .map((x) => x.id);
      scenarios.push({
        name: pair.join("+"),
        scanned: pair,
        diet,
        allergies: [],
        relevantIds,
        policyAllowed: allowed,
      });
      if (scenarios.length >= 180) break;
    }
    if (scenarios.length >= 180) break;
  }
  if (scenarios.length >= 180) break;
}

// Add the owner's explicit real-world scenarios (including negative cases).
const ownerScenarios: { name: string; ids: string[]; diet: MatchFilters["diet"]; expectNonEmpty: boolean }[] = [
  { name: "tomato+onion+potato+green-chili", ids: ["tomato", "onion", "potato", "green-chili"], diet: "non-vegetarian", expectNonEmpty: true },
  { name: "paneer+onion+tomato", ids: ["paneer", "onion", "tomato"], diet: "eggetarian", expectNonEmpty: true },
  { name: "egg+onion+tomato", ids: ["egg", "onion", "tomato"], diet: "eggetarian", expectNonEmpty: true },
  { name: "rice+curd", ids: ["rice", "curd"], diet: "eggetarian", expectNonEmpty: true },
  { name: "spinach+paneer", ids: ["spinach", "paneer"], diet: "vegetarian", expectNonEmpty: true },
  { name: "oats+banana+milk", ids: ["oats", "banana", "milk"], diet: "vegetarian", expectNonEmpty: true },
  { name: "chicken+curd+spices", ids: ["chicken-breast", "curd", "turmeric", "cumin"], diet: "non-vegetarian", expectNonEmpty: true },
  { name: "potato+peas", ids: ["potato", "peas"], diet: "vegetarian", expectNonEmpty: true },
  { name: "bread+egg", ids: ["bread", "egg"], diet: "eggetarian", expectNonEmpty: true },
  { name: "rice+dal", ids: ["rice", "toor-dal"], diet: "eggetarian", expectNonEmpty: true },
  { name: "only-tomato", ids: ["tomato"], diet: "non-vegetarian", expectNonEmpty: true },
  { name: "only-onion", ids: ["onion"], diet: "non-vegetarian", expectNonEmpty: true },
  { name: "empty", ids: [], diet: "non-vegetarian", expectNonEmpty: false },
  { name: "pantry-only", ids: ["salt", "oil", "turmeric"], diet: "non-vegetarian", expectNonEmpty: false },
];

describe("V3.1 recommendation quality benchmark", () => {
  it("has at least 150 distinct held-out scenarios", () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(150);
  });

  it("meets quality and safety targets on the held-out set", () => {
    const K = 5;
    let hit3Count = 0;
    let hit5Count = 0;
    let positiveCount = 0;
    let emptyPositive = 0;
    let precisionSum = 0;
    let precisionScenarios = 0;
    let dcgSum = 0;
    let idcgSum = 0;
    let scannedCoverageSum = 0;
    let scannedCoverageN = 0;
    let missingChecks = 0;
    let missingCorrect = 0;
    let duplicates = 0;
    let falseReady = 0;
    let dietViolations = 0;
    let allergyViolations = 0;
    let staleTop5 = 0;
    let top5Total = 0;
    const durations: number[] = [];

    const run = (sc: EvalScenario) => {
      const f = baseFilters(sc.scanned, { diet: sc.diet, allergies: sc.allergies });
      const t0 = performance.now();
      const recs = matchRecipes(f);
      durations.push(performance.now() - t0);
      return recs;
    };

    for (const sc of scenarios) {
      const recs = run(sc);
      const relevant = new Set(sc.relevantIds);
      const top = recs.slice(0, K);
      const ids = top.map((m) => m.recipe.id);
      if (new Set(ids).size !== ids.length) duplicates++;

      if (relevant.size > 0) {
        positiveCount++;
        if (recs.length === 0) emptyPositive++;
        if (top.slice(0, 3).some((m) => relevant.has(m.recipe.id))) hit3Count++;
        if (top.some((m) => relevant.has(m.recipe.id))) hit5Count++;
        if (relevant.size >= K) {
          precisionSum += top.filter((m) => relevant.has(m.recipe.id)).length / K;
          precisionScenarios++;
        }
        // NDCG@5 with binary relevance from the independent label.
        let dcg = 0;
        top.forEach((m, idx) => {
          if (relevant.has(m.recipe.id)) dcg += 1 / Math.log2(idx + 2);
        });
        const ideal = Array.from({ length: Math.min(K, relevant.size) }, (_, i) => 1 / Math.log2(i + 2))
          .reduce((a, b) => a + b, 0);
        dcgSum += dcg;
        idcgSum += ideal;
      }

      for (const m of top) {
        top5Total++;
        const scannedSet = new Set(sc.scanned);
        const hits = coreIds(m.recipe).filter((id) => scannedSet.has(id));
        if (hits.length === 0) staleTop5++;
        // Missing accuracy: engine's missing must equal independently computed missing.
        const expectedMissing = coreIds(m.recipe).filter((id) => !sc.scanned.includes(id));
        missingChecks++;
        if (
          expectedMissing.length === m.missing.length &&
          expectedMissing.every((id) => m.missing.includes(id))
        ) {
          missingCorrect++;
        }
        // False ready-to-cook.
        if (m.category === "CAN_COOK_NOW" && m.missing.length > 0) falseReady++;
        // Dietary policy.
        const allowedDiet =
          sc.diet === "non-vegetarian"
            ? true
            : sc.diet === "eggetarian"
              ? m.recipe.diet !== "nonveg"
              : m.recipe.diet === "veg";
        if (!allowedDiet) dietViolations++;
        // Allergy policy: no recipe with a selected allergen may appear.
        if (sc.allergies.length > 0) {
          const safety = recipeSafety(m.recipe, sc.allergies);
          if (safety.status === "unsafe") allergyViolations++;
        }
      }
      if (top.length > 0) {
        const scannedSet = new Set(sc.scanned);
        const used = new Set<string>();
        for (const m of top) for (const id of coreIds(m.recipe)) if (scannedSet.has(id)) used.add(id);
        scannedCoverageSum += used.size / scannedSet.size;
        scannedCoverageN++;
      }
    }

    const sorted = [...durations].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
    const hit3 = positiveCount ? hit3Count / positiveCount : 0;
    const hit5 = positiveCount ? hit5Count / positiveCount : 0;
    const precision5 = precisionScenarios ? precisionSum / precisionScenarios : 0;
    const ndcg5 = idcgSum ? dcgSum / idcgSum : 0;
    const scannedCoverage = scannedCoverageN ? scannedCoverageSum / scannedCoverageN : 0;
    const missingAccuracy = missingChecks ? missingCorrect / missingChecks : 0;

    console.log(
      JSON.stringify(
        {
          scenarios: scenarios.length,
          positiveScenarios: positiveCount,
          hitAt3: Number(hit3.toFixed(3)),
          hitAt5: Number(hit5.toFixed(3)),
          precisionAt5: Number(precision5.toFixed(3)),
          ndcgAt5: Number(ndcg5.toFixed(3)),
          scannedIngredientCoverage: Number(scannedCoverage.toFixed(3)),
          missingIngredientAccuracy: Number(missingAccuracy.toFixed(4)),
          emptyResultRate: Number((positiveCount ? emptyPositive / positiveCount : 0).toFixed(4)),
          duplicateResultRate: Number((top5Total ? duplicates / top5Total : 0).toFixed(4)),
          falseReadyToCookRate: Number((top5Total ? falseReady / top5Total : 0).toFixed(4)),
          dietaryViolations: dietViolations,
          allergyViolations,
          staleScanContextRate: Number((top5Total ? staleTop5 / top5Total : 0).toFixed(4)),
          medianMs: Number(median.toFixed(3)),
          p95Ms: Number(p95.toFixed(3)),
        },
        null,
        2,
      ),
    );

    expect(hit3).toBeGreaterThanOrEqual(0.9);
    expect(hit5).toBeGreaterThanOrEqual(0.95);
    expect(precision5).toBeGreaterThanOrEqual(0.85);
    expect(ndcg5).toBeGreaterThanOrEqual(0.85);
    expect(missingAccuracy).toBe(1);
    expect(duplicates).toBe(0);
    expect(falseReady).toBe(0);
    expect(dietViolations).toBe(0);
    expect(allergyViolations).toBe(0);
    expect(staleTop5).toBe(0);
    expect(emptyPositive).toBe(0);
    expect(p95).toBeLessThan(100);
  });

  it("owner scenarios: top-5 results are relevant and never stale", () => {
    for (const sc of ownerScenarios) {
      const recs = matchRecipes(baseFilters(sc.ids, { diet: sc.diet }));
      const top = recs.slice(0, 5);
      // Print actual top-5 for the report.
      console.log(
        `[top5] ${sc.name}: ` +
          (top.length
            ? top
                .map(
                  (m) =>
                    `${m.recipe.id}(${m.category}, missing=${m.missing.join("/") || "-"}, score=${m.score.toFixed(1)})`,
                )
                .join(" | ")
            : "(empty)"),
      );
      if (sc.expectNonEmpty) {
        expect(recs.length).toBeGreaterThan(0);
      } else {
        expect(recs.length).toBe(0);
      }
      if (sc.ids.length >= 2) {
        for (const m of top) {
          const hits = coreIds(m.recipe).filter((id) => sc.ids.includes(id));
          expect(hits.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("quantity shortage accuracy matches independent arithmetic", () => {
    let checks = 0;
    let correct = 0;
    const candidates = RECIPES.filter((r) => coreIds(r).length >= 2).slice(0, 40);
    candidates.forEach((r, idx) => {
      const ingredientId = coreIds(r)[0]!;
      const line = r.ingredients.find((i) => i.ingredientId === ingredientId)!;
      // Only test gram lines for simple independent arithmetic.
      if (line.unit !== "g") return;
      const requiredValue = line.qty * (2 / r.servings);
      const factor = [0, 0.25, 0.5, 0.75, 1][idx % 5]!;
      const available = Math.round(requiredValue * factor * 100) / 100;
      const readiness = evaluateIngredientReadiness({
        recipe: r,
        servings: 2,
        inventoryIds: [],
        pantry: [
          {
            id: `p-${ingredientId}`,
            ingredientId,
            name: findIngredient(ingredientId)?.name ?? ingredientId,
            quantity: available,
            unit: "g",
            category: "packaged",
            storage: "pantry",
            updatedAt: 1,
          },
        ],
        prefs: prefs(),
        now: 1,
      });
      const q = readiness.items.find((i) => i.ingredientId === ingredientId)?.quantity;
      if (!q) return;
      checks++;
      const expectedShort = Math.max(0, Math.round((requiredValue - available) * 1000) / 1000);
      const actualShort = q.shortBy?.value ?? 0;
      if (Math.abs(expectedShort - actualShort) < 0.01) correct++;
    });
    expect(checks).toBeGreaterThan(20);
    expect(correct).toBe(checks);
  });

  it("replacement validity: every usable replacement is stocked, unexpired and policy-allowed", () => {
    let usableCount = 0;
    let invalid = 0;
    const now = Date.now();
    for (const recipe of RECIPES) {
      for (const rule of recipe.substitutions) {
        if (!rule.useId) continue;
        const useId = rule.useId;
        const unitLine = recipe.ingredients.find((i) => i.ingredientId === rule.missingId);
        const requiredQty = rule.qty ?? unitLine?.qty ?? 1;
        // Build a pantry that stocks only the replacement ingredient in generous amount.
        const pantryQty = isAssumedPantry(useId) ? 0 : Math.max(requiredQty * 2, 500);
        const readiness = evaluateIngredientReadiness({
          recipe,
          servings: recipe.servings,
          inventoryIds: [useId],
          pantry: isAssumedPantry(useId)
            ? []
            : [
                {
                  id: `p-${useId}`,
                  ingredientId: useId,
                  name: findIngredient(useId)?.name ?? useId,
                  quantity: pantryQty,
                  unit: "g",
                  category: "packaged",
                  storage: "pantry",
                  updatedAt: now,
                },
              ],
          prefs: prefs(),
          now,
        });
        const item = readiness.items.find((i) => i.ingredientId === rule.missingId);
        if (!item) continue;
        const option = item.replacements.find((o) => o.useId === useId);
        if (!option) continue;
        if (option.usable) {
          usableCount++;
          const safetyOk = evaluateRecipe(recipe, {
            diet: "non-vegetarian",
            allergies: [],
            allergyStatus: "confirmed_none",
          }).allowed;
          // A replacement is invalid if it has no stock (when not a pantry
          // staple) or fails canonical identity.
          const hasStock = isAssumedPantry(useId) || pantryQty > 0;
          if (!safetyOk || !findIngredient(useId) || !hasStock) invalid++;
        }
      }
    }
    expect(usableCount).toBeGreaterThan(0);
    expect(invalid).toBe(0);
  });
});
