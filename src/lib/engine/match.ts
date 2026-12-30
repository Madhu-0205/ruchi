// ─────────────────────────────────────────────────────────────
// RUCHI — matching engine
// ─────────────────────────────────────────────────────────────
// Deterministic recommendations: score every recipe against what the user
// has, then return 3–4. The AI layer re-ranks within a schema-validated
// envelope — it never invents recipes for the MVP dataset flow.

import { RECIPES } from "@/lib/data/recipes";
import { findIngredient, isAssumedPantry } from "@/lib/data/ingredients";

// ── Inline ingredient role heuristic ────────────────────────────────
// Derives defining/primary ingredients from recipe name matching and
// first-core position, avoiding the maintenance burden of a separate
// role data file.
type IngredientRole = "defining" | "primary" | "supporting" | "flavour" | "pantry" | "optional";

function getIngredientRole(recipe: Recipe, ingredientId: string): IngredientRole {
  const ing = findIngredient(ingredientId);
  const nameLower = recipe.name.toLowerCase();
  const ingNameLower = (ing?.name ?? ingredientId).toLowerCase();
  const firstWord = ingNameLower.split(" ")[0] ?? "";
  // Assumed pantry → pantry
  if (isAssumedPantry(ingredientId)) return "pantry";
  // Optional → optional
  const ri = recipe.ingredients.find((i) => i.ingredientId === ingredientId);
  if (ri?.optional) return "optional";
  // Spice/condiment → flavour (unless name-matched → defining)
  const category = ing?.category ?? "pantry";
  if (category === "spice" || category === "condiment") {
    if (firstWord.length >= 3 && nameLower.includes(firstWord)) return "defining";
    return "flavour";
  }
  // Name match → defining
  if (firstWord.length >= 3 && nameLower.includes(firstWord)) return "defining";
  // First core ingredient → defining
  const core = recipe.ingredients.filter((i) => !i.optional && !isAssumedPantry(i.ingredientId));
  if (core.length > 0 && core[0]?.ingredientId === ingredientId) return "defining";
  // Second/third core → primary
  const pos = core.findIndex((i) => i.ingredientId === ingredientId);
  if (pos >= 0 && pos <= 2 && core.length >= 3) return "primary";
  return "supporting";
}
import type { SelectedReplacements } from "@/lib/cooking/readiness";
import type { PantryItem } from "@/lib/household/pantry";
import { evaluateIngredientReadiness, RecipeReadiness, buildReplacementOptions } from "@/lib/cooking/readiness";

// ── Ingredient frequency index ────────────────────────────────────────
// Computed once at module load. Maps each canonical ingredient id to the
// number of recipes that reference it as a core (non-optional, non-pantry)
// ingredient. Used to weight overlap: a rare identity-defining ingredient
// contributes more relevance than a ubiquitous seasoning or staple.
const _ingredientFrequency = new Map<string, number>();
for (const r of RECIPES) {
  const seen = new Set<string>();
  for (const ing of r.ingredients) {
    if (!ing.optional && !isAssumedPantry(ing.ingredientId)) {
      if (!seen.has(ing.ingredientId)) {
        seen.add(ing.ingredientId);
        _ingredientFrequency.set(
          ing.ingredientId,
          (_ingredientFrequency.get(ing.ingredientId) ?? 0) + 1,
        );
      }
    }
  }
}
const _totalRecipes = RECIPES.length;

/**
 * Ingredient importance weight based on recipe frequency.
 * Ingredients used in fewer recipes get higher weight (more distinctive).
 * Common ingredients (used in >50% of recipes) get dampened weight.
 * Range: ~0.5 (ubiquitous) to ~2.0 (rare/specialty).
 */
function ingredientImportance(id: string): number {
  const freq = _ingredientFrequency.get(id) ?? 0;
  if (freq === 0) return 1.0;
  const ratio = freq / _totalRecipes;
  // Inverse frequency: rare ingredients matter more
  // Clamp to [0.5, 2.0] to avoid extreme weights
  const weight = 1 / (0.5 + ratio);
  return Math.max(0.5, Math.min(2.0, weight));
}
import type {
  AllergyPreferenceStatus,
  Intent,
  NutrientAvailability,
  NutritionWithAvailability,
  Recipe,
} from "@/lib/types";
import {
  computeCostPerServing,
  computeNutrition,
  isNutrientAvailable,
  nutrientForRanking,
  proteinForEligibility,
} from "./nutrition";
import { evaluateRecipe, mealRoleAllowsContext, type MealContext } from "@/lib/food/recommendation-policy";

export type RecommendationContext =
  | "scan"
  | "kitchen"
  | "home"
  | "discover"
  | "planner"
  | "alternatives";

export interface PersonalizationSignals {
  /** Recipe ids the user has completed (from cooking history). */
  completedRecipeIds?: string[];
  /** Recipe ids the user has saved. */
  savedRecipeIds?: string[];
  /** Explicit cuisine preferences. */
  preferredCuisines?: string[];
}

export interface MatchFilters {
  hasIds: string[]; // ingredient ids the user has
  intents: Intent[];
  timeMax: number; // 0 = no rush
  budgetMax: number; // 0 = no limit
  servings: number;
  diet: "vegetarian" | "eggetarian" | "non-vegetarian";
  /** Selected allergen ids. Omitted/empty = no allergy restriction. */
  allergies?: string[];
  /**
   * Required confirmation state. An omitted value is treated as
   * `needs_review` at runtime (fail closed), so a caller cannot widen
   * eligibility by forgetting it.
   */
  allergyStatus: AllergyPreferenceStatus;
  /** Requested meal context; defaults to a complete meal recommendation. */
  mealContext?: MealContext;
  /** Recommendation context — drives context-specific ranking weights. */
  context?: RecommendationContext;
  /** Existing-data personalization signals (optional, neutral if absent). */
  personalization?: PersonalizationSignals;
  /** Scanned ingredient IDs (subset of hasIds that came from a scan). */
  scannedIds?: string[];
  /** Quantity-aware household pantry (when supplied). */
  pantry?: readonly PantryItem[];
  /** Reference time for expiry checks. */
  now?: number;
  /** Selected replacements (canonical missing -> use). */
  selectedReplacements?: SelectedReplacements;
  /** Confirmed quantities. */
  confirmedIds?: readonly string[];
}

export interface MatchScore {
  recipe: Recipe;
  score: number;
  missing: string[]; // core (non-optional) ingredient ids not in the kitchen
  missingCount: number;
  /** Missing ids that the recipe's substitution table can cover. */
  substitutable: string[];
  reasons: string[]; // human-readable why-lines
  /** Numeric facade: 0 when protein is unavailable. Read the availability. */
  protein: number;
  /** Explicit availability of `protein`; `unavailable` means the 0 is a
   *  ranking placeholder and must never be shown as a measurement. */
  proteinAvailability: NutrientAvailability;
  /**
   * Ingredient-grounded match category. CAN_COOK_NOW = every core
   * ingredient owned (optional/pantry items never block). ONE_OR_FEW_AWAY =
   * genuinely relevant but missing 1+ core items. ADAPTABLE = one or more
   * missing items covered ONLY by the recipe's own validated substitution
   * rules. The engine never invents swaps. NOT_RELEVANT recipes never
   * leave matchRecipes — they are filtered before ranking.
   */
  category: "CAN_COOK_NOW" | "ONE_OR_FEW_AWAY" | "ADAPTABLE";
  /** True when the dish can be cooked with current Kitchen state. */
  readyForCooking: boolean;
  /** Scanned ingredient IDs that appear in this recipe's core. */
  matchedScannedIds: string[];
  /** Required ingredients with insufficient or unrecorded quantity. */
  quantityIssueIds: string[];
  /** matched/total core-ingredient counts powering the "4/4" card line. */
  coreMatched: number;
  coreTotal: number;
  /** Owned optional add-ins — the YOU HAVE row the card can highlight. */
  optionalHave: string[];
  /** Unowned optional add-ins — “you don’t need these”, never a blocker. */
  optionalMissing: string[];
}

/**
 * Recipe-aware substitution check: can this missing ingredient be covered
 * by the recipe's own substitution rules? The user's kitchen is checked
 * against each rule's `useId` — a rule without a concrete swap ("skip it")
 * is not automatically satisfiable, so it stays missing.
 */
function substitutionCover(
  r: Recipe,
  missingIds: string[],
  has: Set<string>,
  opts?: { pantry?: readonly PantryItem[]; prefs?: { diet: "vegetarian" | "eggetarian" | "non-vegetarian"; allergies: string[]; allergyStatus: AllergyPreferenceStatus }; servings?: number; now?: number },
): string[] {
  if (missingIds.length === 0) return [];
  const prefs = opts?.prefs ?? { diet: "vegetarian" as const, allergies: [], allergyStatus: "needs_review" as AllergyPreferenceStatus };
  const servings = opts?.servings ?? 2;
  const covered: string[] = [];
  for (const id of missingIds) {
    const { options } = buildReplacementOptions(r, id, [...has], prefs, servings, {
      pantry: opts?.pantry,
      now: opts?.now ?? Date.now(),
    });
    if (options.some((o) => o.usable)) covered.push(id);
  }
  return covered;
}

export function matchRecipes(f: MatchFilters): MatchScore[] {
  // Assumed pantry: salt, oil and basic spices never block a match.
  const has = new Set(f.hasIds);
  const intents = new Set(f.intents);
  const scores: MatchScore[] = [];
  // One policy call decides diet, allergens and the review state. Missing
  // status fails closed rather than becoming "no allergies".
  const prefs = {
    diet: f.diet,
    allergies: f.allergies ?? [],
    allergyStatus: (f.allergyStatus ?? "needs_review") as AllergyPreferenceStatus,
  };

  for (const r of RECIPES) {
    if (!mealRoleAllowsContext(r, f.mealContext ?? "meal")) continue;
    if (!evaluateRecipe(r, prefs).allowed) continue;

    // Time & budget are PERSONALIZATION RANKERS, not hard gates (spec:
    // "lower-cost compatible meals can rank higher among similarly matched
    // meals"). A ₹58 dish stays visible for someone who owns paneer — it
    // just ranks below affordable equals. 0 = no limit.
    const cost = computeCostPerServing(r, f.servings);
    const timeFit = f.timeMax === 0 || r.timeMin <= f.timeMax;
    const budgetFit = f.budgetMax === 0 || cost <= f.budgetMax;

    // Ingredient overlap (assumed-pantry items count as owned)
    const core = r.ingredients.filter((i) => !i.optional && !isAssumedPantry(i.ingredientId));
    let readiness: RecipeReadiness | undefined;
    let coreHaveIds: string[];
    let missingIds: string[];
    let quantityIssueIds: string[] = [];
    if (f.pantry) {
      readiness = evaluateIngredientReadiness({
        recipe: r,
        servings: f.servings,
        inventoryIds: f.hasIds,
        pantry: f.pantry,
        prefs,
        selectedReplacements: f.selectedReplacements,
        now: f.now ?? Date.now(),
        confirmedIds: f.confirmedIds,
      });
      const requiredItems = readiness.items.filter((i) => !i.optional && !i.pantry);
      // Ingredient identity/presence is separate from quantity sufficiency.
      // A confirmed ingredient contributes relevance even when quantity is
      // unknown or insufficient; only missing/expired ingredients block
      // relevance as missing. Quantity issues affect readiness, not relevance.
      coreHaveIds = requiredItems
        .filter((i) =>
          i.status === "available" ||
          i.status === "replaced" ||
          i.status === "insufficient" ||
          i.status === "unknown",
        )
        .map((i) => i.ingredientId);
      quantityIssueIds = requiredItems
        .filter((i) =>
          i.status === "insufficient" ||
          i.status === "unknown" ||
          i.status === "not_tracked" ||
          i.quantity?.status === "not_tracked",
        )
        .map((i) => i.ingredientId);
      missingIds = requiredItems
        .filter((i) => i.status === "missing" || i.status === "expired" || i.status === "not_tracked")
        .map((i) => i.ingredientId);
      quantityIssueIds = quantityIssueIds;
    } else {
      coreHaveIds = core.filter((i) => has.has(i.ingredientId)).map((i) => i.ingredientId);
      missingIds = core.filter((i) => !has.has(i.ingredientId)).map((i) => i.ingredientId);
    }
    const coreHave = core.filter((i) => coreHaveIds.includes(i.ingredientId));
    const missing = [...new Set(core
      .filter((i) => missingIds.includes(i.ingredientId))
      .map((i) => i.ingredientId))];
    const coverage = core.length === 0 ? 0 : coreHave.length / core.length;

    // Relevance gate — ingredient compatibility is the entry ticket, not a
    // bonus. Coverage ≥ 50% alone is NOT enough: a two-core recipe sharing
    // one generic ingredient (e.g. the user's only hit being "egg") is not
    // a recommendation. Require the matches to be meaningful: at least two
    // distinct owned cores, or full coverage when a recipe is genuinely
    // minimal (a 1-core dish the user actually owns). Optional and pantry
    // items never contribute.
    // Substantive coverage: ingredients that carry the dish's identity.
    // A recipe with many assumed-pantry spices (excluded from `core`) can
    // still be genuinely relevant when two real ingredients match even if
    // the raw fraction is below half (for example spinach + paneer for Palak
    // Paneer, which also needs onion, garlic and green chilli).
    const scanMode = f.context === "scan" || (f.scannedIds?.length ?? 0) > 0;
    const scannedSet = new Set(f.scannedIds ?? []);
    // Ingredient role: use structured role metadata. All ingredients
    // marked "defining" are defining; fall back to the first core ingredient
    // when no role metadata exists.
    const definingIngredients = core
      .filter((i) => getIngredientRole(r, i.ingredientId) === "defining")
      .map((i) => i.ingredientId);
    const definingIngredient = definingIngredients.length > 0
      ? definingIngredients[0]!
      : (core[0]?.ingredientId ?? "");
    const minCoverage = scanMode ? 0.3 : 0.5;
    const scannedCoreHits = coreHave.filter((i) => scannedSet.has(i.ingredientId)).length;
    const matchedScannedIds = coreHave
      .filter((i) => scannedSet.has(i.ingredientId))
      .map((i) => i.ingredientId);
    // A dish that uses EVERY scanned ingredient is relevant to that scan even
    // when it also needs other items — it is labeled as needing purchases, not
    // hidden. This prevents honest-empty results for real scans.
    const usesAllScanned =
      scanMode && scannedSet.size >= 2 && scannedCoreHits === scannedSet.size;
    // Scan-mode relevance: a recipe is relevant when a scanned ingredient
    // appears as a primary/defining ingredient (among the first two core
    // ingredients by recipe order), even when overall coverage is low. This
    // prevents unrelated dishes from appearing while still surfacing genuine
    // single-ingredient matches. Multi-scan uses the stricter coverage gate.
    // For a single scanned ingredient, a recipe is relevant only when the
    // scanned ingredient is a defining/primary ingredient — i.e. it appears
    // among the first two core ingredients AND either the recipe name
    // mentions it or the recipe is simple (<= 3 core ingredients). This
    // prevents supporting-only matches like dal-tadka in a tomato scan.
    const firstScannedId = [...scannedSet][0];
    const scannedIngredientName = firstScannedId ? (findIngredient(firstScannedId)?.name?.toLowerCase() ?? "") : "";
    const recipeNameLower = r.name.toLowerCase();
    const nameMentionsScanned = scannedIngredientName.length > 0 && recipeNameLower.includes((scannedIngredientName.split(" ")[0] ?? ""));
    // A scanned ingredient is "primary" when it has a defining or primary
    // role in the recipe, or appears among the first two core ingredients.
    const scannedHasDefiningRole =
      scanMode &&
      scannedSet.size === 1 &&
      [...scannedSet].some((sid) => {
        const role = getIngredientRole(r, sid);
        return role === "defining" || role === "primary";
      });
    const scannedIsPrimary =
      scanMode &&
      scannedSet.size === 1 &&
      (scannedHasDefiningRole ||
        core.slice(0, 2).some((i) => scannedSet.has(i.ingredientId))) &&
      scannedCoreHits > 0 &&
      (nameMentionsScanned || core.length <= 3);
    const relevant =
      core.length === 0
        ? false
        : coverage === 1
          ? // A single-core recipe is relevant only when the user has very
            // few ingredients — otherwise it trivially matches one ingredient
            // and crowds out genuinely multi-ingredient dishes.
            core.length === 1 ? has.size <= 2 : true
          : scannedIsPrimary
            ? true
            : (coreHave.length >= 2 && coverage >= minCoverage) || usesAllScanned;
    if (!relevant) continue;

    // Recipe-aware substitutions: missing items covered by an owned swap
    // stop counting against the match (and earn a small bonus).
    const substitutable = substitutionCover(r, missing, has, {
      pantry: f.pantry,
      prefs,
      servings: f.servings,
      now: f.now,
    });
    const effectiveMissing = missing.length - substitutable.length;

    // Reasons — generated from actual matched/missing ingredients
    const reasons: string[] = [];
    const matchedNames = coreHave.map((i) => findIngredientName(i.ingredientId));
    const missingNames = missing.map((id) => findIngredientName(id));

    // Main relevance reason: name the actual matched ingredients
    if (matchedNames.length > 0) {
      const scannedMatched = f.scannedIds
        ? matchedNames.filter((_, idx) => {
            const ing = coreHave[idx];
            return ing !== undefined && f.scannedIds!.includes(ing.ingredientId);
          })
        : [];
      if (scannedMatched.length > 0 && scannedMatched.length === matchedNames.length) {
        reasons.push(`Uses your ${scannedMatched.join(", ").toLowerCase()}`);
      } else if (matchedNames.length <= 4) {
        reasons.push(`Uses your ${matchedNames.join(", ").toLowerCase()}`);
      } else {
        reasons.push(`Uses ${matchedNames.length} of your ingredients`);
      }
    }

    if (effectiveMissing === 0) {
      reasons.push(
        substitutable.length > 0
          ? `Everything covered — ${substitutable.length === 1 ? "one swap makes it work" : "swaps make it work"}`
          : "You have everything",
      );
    } else {
      reasons.push(
        `Missing: ${missingNames.join(", ").toLowerCase()}`,
      );
    }
    // Name the owned swaps whether or not anything is still missing.
    for (const subId of substitutable) {
      const rule = r.substitutions.find((s) => s.missingId === subId);
      const swapName = rule?.useId ? findIngredientName(rule.useId) : null;
      const missName = findIngredientName(subId);
      if (swapName) reasons.push(`${swapName} works instead of ${missName.toLowerCase()}`);
    }
    if (r.tags.includes("high-protein")) reasons.push("High protein");
    if (r.timeMin <= 15) reasons.push("15-min meal");

    // Score — weighted by ingredient importance.
    // Instead of flat coverage, weight each matched ingredient by its
    // distinctiveness: rare identity-defining ingredients contribute more
    // than ubiquitous staples (onion, tomato, salt).
    const matchedImportance = coreHave.reduce(
      (sum, ing) => sum + ingredientImportance(ing.ingredientId),
      0,
    );
    const totalImportance = core.reduce(
      (sum, ing) => sum + ingredientImportance(ing.ingredientId),
      0,
    );
    const weightedCoverage =
      totalImportance === 0 ? 0 : matchedImportance / totalImportance;
    let score = weightedCoverage * 60; // up to 60 pts for weighted coverage
    if (timeFit) score += 10;
    if (budgetFit) score += 8;
    let intentHits = 0;
    for (const t of r.tags) if (intents.has(t)) { score += 9; intentHits++; }
    if (intentHits >= 2) score += 6;
    // "indian" is a cuisine intent, not a recipe tag — every dish in the
    // catalog is Indian or Indian-adjacent, so it acts as a gentle tie-break
    // toward the classic regional kitchens rather than a filter.
    if (intents.has("indian")) {
      const c = r.cuisine.toLowerCase();
      if (c.includes("indian") || c.includes("hyderabadi") || c.includes("chettinad") || c.includes("andhra")) score += 5;
    }
    if (r.difficulty === "easy") score += 5;
    if (effectiveMissing === 0) score += 12; // cook-now bonus
    // Every ingredient the user must still obtain lowers relevance. Without
    // this, a dish that happens to share two generic items but needs five
    // more can outrank a dish built from the user's actual ingredients.
    score -= effectiveMissing * 4;
    if (substitutable.length > 0) score += 4 * substitutable.length; // swap-aware bonus
    // Protein matters — up to +8 pts, and it breaks ties (high-protein
    // users should never see an 11g omelette above a 35g bhurji).
    // Downstream policy: an unavailable protein value earns no protein points
    // and never outranks a genuinely known figure. It is never treated as a
    // real measurement of 0 either.
    const nutrition = computeNutrition(r, f.servings);
    const proteinAvailable = isNutrientAvailable(nutrition.availability, "protein");
    const protein = proteinAvailable ? nutrition.protein : 0;
    score += proteinScoreContribution(nutrition);

    // Category: full coverage with no swaps → CAN_COOK_NOW. Full coverage
    // only via the recipe's own validated swaps → ADAPTABLE. Anything still
    // genuinely missing → ONE_OR_FEW_AWAY. CAN_COOK_NOW is the product's
    // headline promise ("you can cook this right now") so it must never be
    // outranked by a swap-dependent recipe — enforced with a strict bonus,
    // not by trusting the weighted sum.
    const category: MatchScore["category"] =
      readiness && !readiness.readyForCooking
        ? "ONE_OR_FEW_AWAY"
        : effectiveMissing === 0
          ? substitutable.length > 0
            ? "ADAPTABLE"
            : "CAN_COOK_NOW"
          : "ONE_OR_FEW_AWAY";
    if (category === "CAN_COOK_NOW") score += 25;
    else if (category === "ADAPTABLE") score -= 5;

    // confidenceHints: recipes whose identity is one specific ingredient
    // (the instant-noodle family) rank their family-mates up when the user
    // owns that ingredient. Deterministic, small, and additive — it can
    // break ties toward Maggi Masala over unrelated equals, never over a
    // better-matched dish.
    if (r.confidenceHints?.some((h) => has.has(h))) score += 6;

    // ── Context-specific ranking weights ─────────────────────────
    // Each context applies different emphasis to the same base score.
    const ctx = f.context ?? "home";
    const hasScannedIngredients = scannedSet.size > 0;

    if (ctx === "scan") {
      // SCAN: prioritize meaningful confirmed scanned ingredient utilization
      // and recipe-specific relevance. Scanned ingredients that appear as
      // core ingredients get a strong boost, weighted by how much of the
      // recipe and how much of the scan they cover. A dish missing several
      // required items is pushed down so unrelated dishes cannot take the
      // scan-specific top positions.
      if (hasScannedIngredients) {
        const scannedCoverage = scannedSet.size > 0 ? scannedCoreHits / scannedSet.size : 0;
        const definingScanHit = definingIngredient ? scannedSet.has(definingIngredient) : false;
        score += scannedCoreHits * 6; // +6 per scanned core ingredient
        if (definingScanHit) score += 18; // defining ingredient boost
        score += coverage * 15; // reward recipes that mostly use what was scanned
        score += scannedCoverage * 8; // reward using the scanned ingredients
        if (scannedCoreHits >= 2) score += 6; // multi-scan relevance bonus
        if (scannedCoreHits === 0) score -= 15;
        // penalize scan results that only match supporting ingredients
        if (scannedCoreHits > 0 && !definingScanHit) score -= 12;
        score -= effectiveMissing * 6; // penalize dishes that still need several items
      }
    } else if (ctx === "kitchen") {
      // KITCHEN: prioritize actual inventory coverage and cooking readiness
      if (effectiveMissing === 0) score += 10; // ready-to-cook bonus
      // Inventory coverage is already in the base score; boost further
      score += coverage * 5;
    } else if (ctx === "home") {
      // HOME: balance readiness, preferences, meal context, discovery
      if (effectiveMissing === 0) score += 5;
      // Gentle discovery boost for variety
      if (r.difficulty === "easy") score += 3;
    } else if (ctx === "discover") {
      // DISCOVER: prioritize explicit search intent and selected filters
      if (intentHits >= 1) score += 5;
      if (timeFit) score += 5;
      if (budgetFit) score += 5;
    } else if (ctx === "planner") {
      // PLANNER: prioritize future meal suitability and planning constraints
      score += 3; // base planning suitability
      if (r.timeMin <= 30) score += 5; // quick for planning
      if (r.difficulty === "easy") score += 3;
    } else if (ctx === "alternatives") {
      // ALTERNATIVES: prioritize relevant, safe, achievable alternatives
      if (substitutable.length > 0) score += 8; // swap feasibility
      if (effectiveMissing <= 1) score += 5;
    }

    // ── Personalization from existing data ──────────────────────
    const personalization = f.personalization;
    if (personalization) {
      let personalScore = 0;
      // Completed meals boost
      if (personalization.completedRecipeIds?.includes(r.id)) personalScore += 5;
      // Saved recipes boost
      if (personalization.savedRecipeIds?.includes(r.id)) personalScore += 4;
      // Cuisine preference boost
      if (personalization.preferredCuisines?.some((c) => r.cuisine.toLowerCase().includes(c.toLowerCase())))
        personalScore += 3;
      // Personalization is additive but never overrides scan relevance or safety
      score += Math.min(personalScore, 15); // cap at 15 to prevent override
    }

    // ── Scanned ingredient utilization tracking ─────────────────
    // (Used for explanation generation, not scoring)

    scores.push({
      recipe: r,
      score,
      missing,
      missingCount: missing.length,
      substitutable,
      reasons,
      protein,
      proteinAvailability: nutrition.availability.protein,
      category,
      readyForCooking: readiness
        ? readiness.readyForCooking && quantityIssueIds.length === 0
        : missing.length === 0,
      matchedScannedIds,
      quantityIssueIds,
      coreMatched: coreHave.length,
      coreTotal: core.length,
      optionalHave: r.ingredients
        .filter((i) => i.optional && has.has(i.ingredientId))
        .map((i) => i.ingredientId),
      optionalMissing: r.ingredients
        .filter((i) => i.optional && !has.has(i.ingredientId))
        .map((i) => i.ingredientId),
    });
  }

  scores.sort((a, b) => b.score - a.score || b.protein - a.protein);
  return scores;
}

export interface Recommendation {
  recipe: Recipe;
  missing: string[];
  reason: string;
  /** Structured “why this one” lines for the card, e.g. "Uses 5 ingredients you have". */
  why: string[];
  usesCount: number;
  /** Numeric facade: 0 when protein is unavailable. Read the availability. */
  protein: number;
  /** Explicit availability of `protein` — never infer it from the number. */
  proteinAvailability: NutrientAvailability;
  costPerServing: number;
  minutes: number;
  difficulty: "easy" | "medium";
  /** Missing item names that are optional in the recipe — “don’t need it”. */
  notNeeded: string[];
  /** Owned optional add-ins (ids) — the YOU HAVE optional row. */
  optionalHave: string[];
  /** Unowned optional add-ins (ids) — “nice to have”, never a blocker. */
  optionalMissing: string[];
  /** Ingredient-grounded category — drives the "cook right now" framing. */
  category: MatchScore["category"];
  /** matched/total core-ingredient counts, e.g. 4/4. */
  coreMatched: number;
  coreTotal: number;
}

const KITCHEN_MICROCOPY = [
  "Your kitchen is basically asking for this. 👀",
  "Your fridge called. It has dinner plans.",
  "This one's been waiting in your kitchen all day.",
  "Everything you need is already staring at you.",
  "Your future self will thank you for this meal.",
  "15 minutes of cooking > 30 minutes waiting for delivery.",
];

function findIngredientName(id: string): string {
  return findIngredient(id)?.name ?? id;
}

/**
 * Protein facade for consumers that only receive a Recommendation/MatchScore.
 * The number stays backwards compatible; the availability travels with it so a
 * fallback 0 can never be mistaken for a measured value.
 */
export function proteinFacade(nutrition: NutritionWithAvailability) {
  return {
    protein: nutrientForRanking(nutrition, "protein"),
    proteinAvailability: nutrition.availability.protein,
  };
}

/** Protein points for matching: unavailable protein earns none. */
export function proteinScoreContribution(nutrition: NutritionWithAvailability): number {
  if (!isNutrientAvailable(nutrition.availability, "protein")) return 0;
  return Math.min(8, (nutrition.protein / 50) * 8);
}

/** Build the “Why this one?” checklist for a match. */
export function whyThis(m: MatchScore, f: MatchFilters): string[] {
  const why: string[] = [];
  const n = computeNutrition(m.recipe, f.servings);
  const proteinAvailable = isNutrientAvailable(n.availability, "protein");
  const cost = computeCostPerServing(m.recipe, f.servings);
  // Same core definition as matching: non-optional, assumed-pantry excluded.
  const coreCount = m.recipe.ingredients.filter(
    (i) => !i.optional && !isAssumedPantry(i.ingredientId),
  ).length;

  why.push(
    m.missingCount === 0
      ? `Uses all ${coreCount} ingredients you have`
      : `Uses ${coreCount - m.missingCount} of ${coreCount} ingredients you already have`,
  );
  const proteinEligibility = proteinForEligibility(m.recipe, f.servings);
  if (proteinAvailable && proteinEligibility.available && proteinEligibility.protein >= 30)
    why.push(`${n.protein}g protein (estimate) — seriously filling`);
  else if (proteinAvailable && proteinEligibility.available && proteinEligibility.protein >= 20)
    why.push(`${n.protein}g protein (estimate)`);
  if (m.recipe.timeMin <= 15) why.push(`${m.recipe.timeMin} minutes, faster than delivery`);
  else why.push(`${m.recipe.timeMin} minutes`);
  if (cost <= 100) why.push(`₹${cost} per serving — under ₹100`);
  else why.push(`₹${cost} per serving`);
  if (m.recipe.difficulty === "easy") why.push("Beginner friendly");
  return why;
}

/**
 * "Not sure? Let RUCHI choose" — the single best deterministic pick for
 * this kitchen: same strict eligibility as recommend(), settled with the
 * matcher's tie-breakers. No AI involved; the engine stays the source of
 * truth, this just ends the comparison so the user can start cooking.
 */
export function chooseForMe(f: MatchFilters): Recommendation | null {
  const [best] = recommend(f);
  return best ?? null;
}

/**
 * "Almost there" candidates — recipes the user is 1–2 confirmed ingredients
 * away from. ALWAYS a separate, clearly-labeled section; NEVER mixed into
 * primary results (see recommend()'s strict eligibility gate). Swap-covered
 * recipes (Soya Chunks Curry ↔ paneer) land here, not in primary.
 */
export function nearRecipes(f: MatchFilters, limit = 4): Recommendation[] {
  const ranked = matchRecipes(f).filter(
    (m) => m.missing.length >= 1 && m.missing.length <= 2,
  );
  return ranked.slice(0, limit).map((m) => {
    const missingSet = new Set(m.missing);
    const notNeeded = m.recipe.ingredients
      .filter((ri) => ri.optional && !missingSet.has(ri.ingredientId))
      .map((ri) => findIngredientName(ri.ingredientId));
    const coreIds = m.recipe.ingredients.filter(
      (ri) => !ri.optional && !isAssumedPantry(ri.ingredientId),
    );
    return {
      recipe: m.recipe,
      missing: m.missing,
      reason:
        m.missing.length === 1
          ? "You're missing 1 ingredient"
          : `You're missing ${m.missing.length} ingredients`,
      why: whyThis(m, f),
      usesCount: coreIds.length - m.missing.length,
      ...proteinFacade(computeNutrition(m.recipe, f.servings)),
      costPerServing: computeCostPerServing(m.recipe, f.servings),
      minutes: m.recipe.timeMin,
      difficulty: m.recipe.difficulty,
      notNeeded,
      optionalHave: m.optionalHave,
      optionalMissing: m.optionalMissing,
      category: m.category,
      coreMatched: m.coreMatched,
      coreTotal: m.coreTotal,
    };
  });
}

export interface RecommendationGroups {
  readyToCook: Recommendation[];
  readyAfterCheckingQuantities: Recommendation[];
  cookWithReplacement: Recommendation[];
  oneIngredientMissing: Recommendation[];
  twoIngredientsMissing: Recommendation[];
  moreUsingScannedIngredients: Recommendation[];
}

function toRecommendation(m: MatchScore, f: MatchFilters, reason: string): Recommendation {
  const missingSet = new Set(m.missing);
  const notNeeded = m.recipe.ingredients
    .filter((ri) => ri.optional && !missingSet.has(ri.ingredientId))
    .map((ri) => findIngredientName(ri.ingredientId));
  const coreIds = m.recipe.ingredients.filter(
    (ri) => !ri.optional && !isAssumedPantry(ri.ingredientId),
  );
  return {
    recipe: m.recipe,
    missing: m.missing,
    reason,
    why: whyThis(m, f),
    usesCount: coreIds.length - m.missing.length,
    ...proteinFacade(computeNutrition(m.recipe, f.servings)),
    costPerServing: computeCostPerServing(m.recipe, f.servings),
    minutes: m.recipe.timeMin,
    difficulty: m.recipe.difficulty,
    notNeeded,
    optionalHave: m.optionalHave,
    optionalMissing: m.optionalMissing,
    category: m.category,
    coreMatched: m.coreMatched,
    coreTotal: m.coreTotal,
  };
}

export function recommendationGroups(f: MatchFilters, limit = 4): RecommendationGroups {
  const ranked = matchRecipes(f);
  const scanMode = (f.scannedIds?.length ?? 0) > 0;
  // Absolute policy gate: every group must exclude diet- and allergy-incompatible recipes.
  const prefs = {
    diet: f.diet,
    allergies: f.allergies ?? [],
    allergyStatus: f.allergyStatus,
  };
  const allowed = (m: MatchScore) => evaluateRecipe(m.recipe, prefs).allowed;
  const used = new Set<string>();
  const take = (predicate: (m: MatchScore) => boolean, reasonFor: (m: MatchScore) => string) => {
    const out: Recommendation[] = [];
    for (const m of ranked) {
      if (out.length >= limit) break;
      if (used.has(m.recipe.id)) continue;
      if (!predicate(m)) continue;
      used.add(m.recipe.id);
      out.push(toRecommendation(m, f, reasonFor(m)));
    }
    return out;
  };

  // In scan mode, scan-specific groups only contain recipes that use at
  // least one scanned ingredient. Recipes that do not use any scanned
  // ingredient go to the separate "more from kitchen" group.
  const usesScanned = (m: MatchScore) => !scanMode || m.matchedScannedIds.length > 0;

  const readyToCook = take(
    (m) => usesScanned(m) && m.missing.length === 0 && m.readyForCooking && allowed(m),
    () => "Ready to cook now",
  );
  const readyAfterCheckingQuantities = take(
    (m) => usesScanned(m) && m.missing.length === 0 && !m.readyForCooking && allowed(m),
    () => "Confirm quantities before cooking",
  );
  const cookWithReplacement = take(
    (m) => usesScanned(m) && m.missing.length > 0 && m.substitutable.length >= m.missing.length && allowed(m),
    (m) => `Cook with ${m.substitutable.length} replacement${m.substitutable.length === 1 ? "" : "s"}`,
  );
  const oneIngredientMissing = take(
    (m) => usesScanned(m) && m.missing.length === 1 && m.quantityIssueIds.length === 0 && m.substitutable.length < m.missing.length && allowed(m),
    () => "Just one ingredient away",
  );
  const twoIngredientsMissing = take(
    (m) => usesScanned(m) && m.missing.length === 2 && m.quantityIssueIds.length === 0 && m.substitutable.length < m.missing.length && allowed(m),
    () => "Two ingredients away",
  );
  const moreUsingScannedIngredients = take(
    (m) => scanMode && m.matchedScannedIds.length > 0 && allowed(m),
    (m) => `Uses ${m.matchedScannedIds.length} scanned ingredient${m.matchedScannedIds.length === 1 ? "" : "s"}`,
  );

  return {
    readyToCook,
    readyAfterCheckingQuantities,
    cookWithReplacement,
    oneIngredientMissing,
    twoIngredientsMissing,
    moreUsingScannedIngredients,
  };
}

/**
 * Top recommendations with microcopy + structured why-lines (exactly
 * RECOMMENDATION_LIMIT strong picks).
 *
 * `aiPicks` (optional) is the AI's selection/order over the candidate list —
 * validated recipeIds only (enforced by the recommendation service contract). The AI
 * reorders the deterministic top slice and can replace the "why" copy with
 * its matchReason lines; it can never introduce a recipe that didn't score.
 */
/** Product decision: the first recommendation screen shows exactly three. */
export const RECOMMENDATION_LIMIT = 3;

export function recommend(f: MatchFilters, aiPicks?: { recipeId: string; matchReason: string[] }[]): Recommendation[] {
  const ranked = matchRecipes(f);

  // ── STRICT ELIGIBILITY (hard gate, before any ranking or AI) ──
  // Primary results may only contain recipes whose non-optional, non-pantry
  // ingredient set is FULLY OWNED: recipeRequiredIngredients ⊆ user's
  // confirmed ingredients. This is deliberately stricter than the score's
  // substitution awareness — even a catalog-validated swap (paneer for
  // soya-chunks) does not make a recipe eligible for primary results,
  // because the user never confirmed the headline ingredient. Swap-covered
  // and near-miss recipes surface ONLY in the clearly-labeled "Almost
  // there" section via nearRecipes(). AI ordering below operates only
  // within this already-filtered list; it can reorder, never expand.
  const eligible = ranked.filter((m) => m.missing.length === 0 && m.readyForCooking);

  // Apply AI ordering (only ids present in the deterministic eligible slice).
  const byId = new Map(eligible.map((m) => [m.recipe.id, m]));
  const top: MatchScore[] = [];
  if (aiPicks && aiPicks.length > 0) {
    for (const pick of aiPicks) {
      const m = byId.get(pick.recipeId);
      if (m && !top.includes(m)) top.push(m);
    }
    // Fill remaining slots with the best deterministic scores not already picked.
    for (const m of eligible) {
      if (top.length >= RECOMMENDATION_LIMIT) break;
      if (!top.includes(m)) top.push(m);
    }
  } else {
    top.push(...eligible.slice(0, RECOMMENDATION_LIMIT));
  }
  const ordered = top.slice(0, RECOMMENDATION_LIMIT);

  return ordered.map((m, idx) => {
    let reason: string;
    const aiReasons = aiPicks?.find((p) => p.recipeId === m.recipe.id)?.matchReason ?? [];
    if (aiReasons.length > 0) {
      reason = aiReasons[0] ?? "";
    } else if (m.missingCount === 0) {
      reason =
        idx === 0
          ? "You have literally everything. The kitchen chose this. 👀"
          : "You have everything for this one.";
    } else if (m.missingCount === 1) {
      reason = "One ingredient away. Worth a look.";
    } else {
      reason = KITCHEN_MICROCOPY[idx % KITCHEN_MICROCOPY.length] ?? "Your kitchen knows best. 👀";
    }

    // Missing items that the recipe marks optional → “you don’t need it”.
    const missingSet = new Set(m.missing);
    const notNeeded = m.recipe.ingredients
      .filter((ri) => ri.optional && !missingSet.has(ri.ingredientId))
      .map((ri) => findIngredientName(ri.ingredientId));
    const coreIds = m.recipe.ingredients.filter(
      (ri) => !ri.optional && !isAssumedPantry(ri.ingredientId),
    );
    const usesCount = coreIds.length - m.missing.length;

    return {
      recipe: m.recipe,
      missing: m.missing,
      reason,
      // Hard cap regardless of pick shape: at most RECOMMENDATION_LIMIT
      // entries ever reach the card, so a malformed AI payload can only
      // reorder copy, never lengthen the list. Deterministic why-lines get
      // the same treatment — the card shows the top three, non-redundant
      // (cost and time are already on the card body).
      why: [...(aiReasons.length > 0 ? aiReasons : []), ...whyThis(m, f)].slice(
        0,
        RECOMMENDATION_LIMIT,
      ),
      usesCount,
      ...proteinFacade(computeNutrition(m.recipe, f.servings)),
      costPerServing: computeCostPerServing(m.recipe, f.servings),
      minutes: m.recipe.timeMin,
      difficulty: m.recipe.difficulty,
      notNeeded,
      optionalHave: m.optionalHave,
      optionalMissing: m.optionalMissing,
      category: m.category,
      coreMatched: m.coreMatched,
      coreTotal: m.coreTotal,
    };
  });
}
