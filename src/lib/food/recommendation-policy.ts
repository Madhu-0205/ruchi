/**
 * RUCHI — Phase B0 single recommendation policy.
 *
 * Every surface that suggests a recipe (Home editorial, Discover, search,
 * kitchen recommendations, "Let RUCHI choose", notifications) runs through
 * these functions. There is exactly one definition of "allowed":
 *
 *   1. diet preference (hard gate)
 *   2. selected allergens (hard gate)
 *   3. unknown allergen classification (fail closed)
 *
 * No scoring, no ranking, no "maybe". A recipe that fails is not suggested.
 */

import type {
  AllergyPreferenceStatus,
  DietPreference,
  Recipe,
  UserPreferences,
} from "@/lib/types";
import { isMeatIngredient } from "@/lib/data/diet";
import {
  assessRecipeAllergens,
  allergenLabel,
  allergyPreferenceState,
  inspectAllergySelection,
  type AllergenId,
  type AllergenStatus,
} from "./allergens";

/**
 * Input to the policy. This is the UNTRUSTED boundary: a persisted payload, a
 * server row or a partial caller, so `allergyStatus` stays optional here — the
 * policy, not the type, decides what an absent marker means (and it now means
 * `needs_review`). Trusted internal state uses `UserPreferences`, where the
 * marker is required.
 */
export type PreferenceSlice = Pick<UserPreferences, "diet" | "allergies"> & {
  allergyStatus?: unknown;
};

export type ExclusionKind =
  | "diet"
  | "allergen"
  | "unknown_allergen"
  | "unrecognized_preferences"
  | "preferences_review_required";

export interface RecipeDecision {
  recipe: Recipe;
  allowed: boolean;
  /** Present only when excluded. */
  kind?: ExclusionKind;
  /** Human-readable reason, safe to show to the user. */
  reason?: string;
}

/** Diet gate. Egg is distinct from meat; vegan is not a supported preference. */
export type MealContext =
  | "meal"
  | "breakfast"
  | "lunch"
  | "dinner"
  | "snack"
  | "dessert"
  | "beverage"
  | "side"
  | "condiment"
  | "premix"
  | "any";

/**
 * Backward-compatible role gate. Existing recipes have no mealRole and keep
 * their previous eligibility. New recipes are eligible only in the matching
 * context: condiments, premixes, sides, snacks, desserts and beverages are
 * never standalone meal recommendations.
 */
export function mealRoleAllowsContext(
  recipe: Pick<Recipe, "mealRole">,
  context: MealContext,
): boolean {
  const role = recipe.mealRole;
  if (!role) return true;
  if (context === "any") return true;
  if (context === "meal" || context === "breakfast") return role === "complete" || role === "breakfast";
  if (context === "lunch" || context === "dinner") return role === "complete";
  return role === context;
}

/** Primary meal recommendations, Home meal shelves and main planner slots. */
export function isPrimaryMealRole(recipe: Pick<Recipe, "mealRole">): boolean {
  return mealRoleAllowsContext(recipe, "meal");
}

/** Planner pool also admits snacks for the dedicated snacks slot. */
export function isPlannerPoolRole(recipe: Pick<Recipe, "mealRole">): boolean {
  return recipe.mealRole === "snack" || isPrimaryMealRole(recipe);
}

export function dietAllows(recipe: Pick<Recipe, "diet">, diet: DietPreference): boolean {
  if (diet === "vegetarian") return recipe.diet === "veg";
  if (diet === "eggetarian") return recipe.diet !== "nonveg";
  if (diet === "non-vegetarian") return true;
  // Unknown/corrupted preference (e.g. a future "vegan" stored by a newer
  // client): fall back to the strictest supported gate rather than opening up.
  return recipe.diet === "veg";
}

export interface SafetySummary {
  status: AllergenStatus;
  conflicts: { allergen: AllergenId; ingredientId: string }[];
  unknownIngredientIds: string[];
}

export function recipeSafety(
  recipe: Pick<Recipe, "ingredients">,
  allergies: readonly string[],
): SafetySummary {
  const assessment = assessRecipeAllergens(recipe, allergies);
  return {
    status: assessment.status,
    conflicts: assessment.conflicts.map((c) => ({
      allergen: c.allergen,
      ingredientId: c.ingredientId,
    })),
    unknownIngredientIds: assessment.unknownIngredientIds,
  };
}

/** True only when the recipe is provably free of every selected allergen. */
export function isRecipeAllergenSafe(
  recipe: Pick<Recipe, "ingredients">,
  allergies: readonly string[],
  allergyStatus?: AllergyPreferenceStatus,
): boolean {
  // Unknown stored identifiers mean we cannot know what the user meant. Fail
  // closed instead of silently dropping them and calling the dish safe.
  if (inspectAllergySelection(allergies).status === "unrecognized") return false;
  if (allergyStatus === "needs_review" || allergyStatus === "unrecognized") return false;
  if (allergyStatus === "confirmed_none" && allergies.length > 0) return false;
  return recipeSafety(recipe, allergies).status === "safe";
}

/**
 * The one decision every surface should use.
 *
 * Allergy status `unknown` is a refusal, never a pass — a recipe containing an
 * unclassified ingredient is excluded for anyone with at least one allergy.
 */
export function evaluateRecipe(recipe: Recipe, prefs: PreferenceSlice): RecipeDecision {
  const allergyState = allergyPreferenceState(prefs);
  if (allergyState === "unrecognized") {
    return {
      recipe,
      allowed: false,
      kind: "unrecognized_preferences",
      reason:
        "Your saved allergy preferences need review before we can recommend food.",
    };
  }
  if (allergyState === "needs_review") {
    return {
      recipe,
      allowed: false,
      kind: "preferences_review_required",
      reason: "Review your allergy preferences before we can recommend food.",
    };
  }
  if (!dietAllows(recipe, prefs.diet)) {
    return {
      recipe,
      allowed: false,
      kind: "diet",
      reason:
        prefs.diet === "vegetarian"
          ? "Not vegetarian."
          : "Contains meat, which your eggetarian preference excludes.",
    };
  }

  const safety = recipeSafety(recipe, prefs.allergies);
  if (safety.status === "unsafe") {
    const names = [...new Set(safety.conflicts.map((c) => allergenLabel(c.allergen)))];
    return {
      recipe,
      allowed: false,
      kind: "allergen",
      reason: `Contains ${names.join(", ").toLowerCase()}.`,
    };
  }
  if (safety.status === "unknown") {
    return {
      recipe,
      allowed: false,
      kind: "unknown_allergen",
      reason: "We can't confirm this dish is free of your allergens yet.",
    };
  }
  return { recipe, allowed: true };
}

export interface FilteredRecipes {
  allowed: Recipe[];
  excluded: RecipeDecision[];
}

/**
 * General catalog browsing is deliberately NOT a personalized safety claim.
 *
 * A user whose allergy preferences need review may still explore the complete
 * diet-compatible catalog (information, ingredients, categories, search), but
 * no recipe is asserted to be compatible with their allergies. Personalized recommendations
 * and cooking eligibility continue to use `evaluateRecipe` / `evaluateCooking`
 * and remain paused.
 */
export function isGeneralCatalogBrowsing(prefs: PreferenceSlice): boolean {
  return allergyPreferenceState(prefs) === "needs_review";
}

/** Apply the catalog-browsing rule, preserving input order. */
export function browseCatalog(
  recipes: readonly Recipe[],
  prefs: PreferenceSlice,
): Recipe[] {
  // Dietary compatibility still applies; allergy compatibility does not,
  // because the review state has not established it.
  if (isGeneralCatalogBrowsing(prefs)) {
    return recipes.filter((recipe) => dietAllows(recipe, prefs.diet));
  }
  return filterForUser(recipes, prefs).allowed;
}

/** Copy for the general-catalog safety note (never a personal safety claim). */
export function generalCatalogNotice(prefs: PreferenceSlice): string | null {
  if (!isGeneralCatalogBrowsing(prefs)) return null;
  return "Allergy preferences haven't been confirmed, so we can't mark any dish as personally safe. You can browse recipes that fit your diet; cooking stays blocked until you review your allergies in Profile → Allergies.";
}

/** Apply the policy to a recipe pool, preserving input order. */
export function filterForUser(
  recipes: readonly Recipe[],
  prefs: PreferenceSlice,
): FilteredRecipes {
  const allowed: Recipe[] = [];
  const excluded: RecipeDecision[] = [];
  for (const recipe of recipes) {
    const decision = evaluateRecipe(recipe, prefs);
    if (decision.allowed) allowed.push(recipe);
    else excluded.push(decision);
  }
  return { allowed, excluded };
}

/** Count only allergy-driven exclusions (diet exclusions are expected, not news). */
export function allergyExclusionCount(excluded: readonly RecipeDecision[]): number {
  return excluded.filter(
    (d) =>
      d.kind === "allergen" ||
      d.kind === "unknown_allergen" ||
      d.kind === "unrecognized_preferences" ||
      d.kind === "preferences_review_required",
  ).length;
}

/**
 * One sentence explaining why dishes are missing. Null when nothing was
 * excluded for allergy reasons — diet filtering is the user's own choice and
 * needs no apology.
 */
export function allergyExclusionNote(excluded: readonly RecipeDecision[]): string | null {
  if (
    excluded.some(
      (d) =>
        d.kind === "unrecognized_preferences" || d.kind === "preferences_review_required",
    )
  ) {
    return "Your allergy preferences need review before personalized recommendations can resume.";
  }
  const allergy = allergyExclusionCount(excluded);
  if (allergy === 0) return null;
  const unknown = excluded.filter((d) => d.kind === "unknown_allergen").length;
  const known = allergy - unknown;
  const parts: string[] = [];
  if (known > 0) parts.push(`${known} ${known === 1 ? "dish" : "dishes"} containing your allergens`);
  if (unknown > 0) parts.push(`${unknown} we can't confirm safe`);
  return `Hidden for you: ${parts.join(" and ")}.`;
}

/** Reason text for a directly-opened recipe that fails the policy. */
export function unsafeRecipeReason(recipe: Recipe, prefs: PreferenceSlice): string | null {
  const decision = evaluateRecipe(recipe, prefs);
  return decision.allowed ? null : (decision.reason ?? "This dish doesn't match your preferences.");
}

/**
 * Whether a recipe's suggested swap is safe for this user. Applies the same
 * diet and allergen rules as evaluateRecipe to the swap ingredient. A rule
 * without a concrete swap ("skip it") is allowed; an unrecognized allergy
 * selection fails closed.
 */
export function substitutionAllowed(
  useId: string | undefined,
  prefs: PreferenceSlice,
): boolean {
  if (!useId) return true;
  if (isMeatIngredient(useId) && prefs.diet !== "non-vegetarian") return false;
  if (allergyPreferenceState(prefs) === "unrecognized") return false;
  return (
    recipeSafety(
      { ingredients: [{ ingredientId: useId, qty: 1, unit: "count", scalable: false }] },
      prefs.allergies,
    ).status === "safe"
  );
}

export interface CookingDecision {
  allowed: boolean;
  reason: string | null;
  /** True when the blocker is the personalized policy, not a general review. */
  hiddenFromPersonalized: boolean;
}

/**
 * Cooking is the point where an unverified recipe becomes a real meal, so it
 * stays blocked until allergy preferences are explicitly confirmed — even
 * though recipe information remains browsable.
 */
export function evaluateCooking(recipe: Recipe, prefs: PreferenceSlice): CookingDecision {
  const state = allergyPreferenceState(prefs);
  if (state === "needs_review") {
    return {
      allowed: false,
      reason:
        "Allergy compatibility hasn't been established for this dish because your allergy preferences need review. You can inspect the recipe, but cooking stays blocked until you confirm them in Profile → Allergies.",
      hiddenFromPersonalized: false,
    };
  }
  if (state === "unrecognized") {
    return {
      allowed: false,
      reason:
        "Some saved allergy entries need review, so we can't establish whether this dish is safe for you. You can inspect the recipe, but cooking stays blocked until you review them in Profile → Allergies.",
      hiddenFromPersonalized: true,
    };
  }
  const decision = evaluateRecipe(recipe, prefs);
  return {
    allowed: decision.allowed,
    reason: decision.allowed
      ? null
      : (decision.reason ?? "This dish doesn't match your preferences."),
    hiddenFromPersonalized: !decision.allowed,
  };
}
