// ─────────────────────────────────────────────────────────────
// RUCHI — cooking readiness, replacements and the active plan
// ─────────────────────────────────────────────────────────────
// One deterministic model shared by recipe detail and cooking mode:
//
//   • compares a recipe with the current Kitchen using canonical ids;
//   • separates available, not-recorded, confirmed-missing, replaced,
//     pantry-assumed and optional ingredients;
//   • offers ONLY the recipe's own validated substitution rules, ordered by
//     what is already in the Kitchen;
//   • builds the active cooking plan that nutrition, cost and instructions use.
//
// Pure: no React, no store, no storage. It reuses the existing matching,
// allergen and nutrition engines. It never invents substitutes, quantities,
// allergens or nutrition values.

import { findIngredient, isAssumedPantry } from "@/lib/data/ingredients";
import { isMeatIngredient } from "@/lib/data/diet";
import {
  evaluateCooking,
  recipeSafety,
  substitutionAllowed,
  type PreferenceSlice,
} from "@/lib/food/recommendation-policy";
import { allergenLabel, allergyPreferenceState } from "@/lib/food/allergens";
import type { NutritionOptions } from "@/lib/engine/nutrition";
import { formatQuantity } from "@/lib/engine/units";
import type { Recipe, RecipeIngredient, SubstitutionRule, Unit } from "@/lib/types";

export type SelectedReplacements = Readonly<Record<string, string>>;

export type IngredientReadinessStatus =
  | "available"
  | "replaced"
  | "unknown"
  | "missing"
  | "pantry"
  | "optional";

export type ReplacementAvailability = "in_kitchen" | "pantry_assumed" | "not_recorded";

export interface ReplacementOption {
  missingId: string;
  useId: string;
  name: string;
  availability: ReplacementAvailability;
  availabilityLabel: string;
  priority: number;
  /** Authored amount for this recipe at the selected servings, or null. */
  qtyText: string | null;
  message: string;
}

export interface BlockedReplacement {
  missingId: string;
  useId: string;
  name: string;
  reason: string;
}

export interface ReadinessItem {
  ingredientId: string;
  name: string;
  qtyText: string;
  optional: boolean;
  pantry: boolean;
  status: IngredientReadinessStatus;
  replacement?: {
    missingId: string;
    useId: string;
    name: string;
    qtyText: string | null;
    message: string;
  };
  replacements: ReplacementOption[];
  /** Recipe has a swap rule for this item, but it is not safe/usable now. */
  blockedReplacements: BlockedReplacement[];
}

export interface RecipeReadiness {
  items: ReadinessItem[];
  availableItems: ReadinessItem[];
  toCheckItems: ReadinessItem[];
  replacedItems: ReadinessItem[];
  totalRequired: number;
  availableCount: number;
  replacedCount: number;
  /** available + replaced: ingredient needs that are met. */
  readyCount: number;
  unknownCount: number;
  missingCount: number;
  pantryCount: number;
  optionalCount: number;
  readyForCooking: boolean;
  headline: string;
  summaryLine: string;
}

export type StartAction = "cook" | "review_allergy" | "review_ingredients" | "blocked_conflict";

export interface StartDecision {
  action: StartAction;
  helper: string;
  reason: string | null;
}

// ── replacement eligibility (reuses the policy engine) ───────

/**
 * Why a replacement rule cannot be used, or null when it is allowed.
 * Uses the same diet and allergen policy as recipe cooking eligibility.
 */
export function replacementBlockReason(
  rule: SubstitutionRule,
  prefs: PreferenceSlice,
): string | null {
  if (!rule.useId) return "This recipe note has no specific replacement ingredient.";
  if (!findIngredient(rule.useId)) return "That replacement is not in the ingredient catalog.";
  const allergyState = allergyPreferenceState(prefs);
  if (allergyState === "needs_review") return "Confirm your allergy preferences first.";
  if (allergyState === "unrecognized") {
    return "Review your saved allergy entries first.";
  }
  if (isMeatIngredient(rule.useId) && prefs.diet !== "non-vegetarian") {
    return "This replacement does not fit your diet preference.";
  }
  const safety = recipeSafety(
    { ingredients: [{ ingredientId: rule.useId, qty: 1, unit: "count", scalable: false }] },
    prefs.allergies,
  );
  if (safety.status === "unsafe") {
    const labels = [...new Set(safety.conflicts.map((c) => allergenLabel(c.allergen)))];
    return `This replacement contains ${labels.join(", ").toLowerCase()}.`;
  }
  if (safety.status === "unknown") {
    return "We can't confirm this replacement is free of your allergens yet.";
  }
  if (!substitutionAllowed(rule.useId, prefs)) {
    return "This replacement conflicts with your allergy preferences.";
  }
  return null;
}

function replacementAllowed(rule: SubstitutionRule, prefs: PreferenceSlice): boolean {
  return replacementBlockReason(rule, prefs) === null;
}

function replacementAvailability(
  useId: string,
  inventoryIds: readonly string[],
): ReplacementAvailability {
  if (inventoryIds.includes(useId)) return "in_kitchen";
  if (isAssumedPantry(useId)) return "pantry_assumed";
  return "not_recorded";
}

const AVAILABILITY_LABEL: Record<ReplacementAvailability, string> = {
  in_kitchen: "In your Kitchen",
  pantry_assumed: "Usually in your pantry",
  not_recorded: "Not in your Kitchen list",
};

const AVAILABILITY_PRIORITY: Record<ReplacementAvailability, number> = {
  in_kitchen: 1,
  pantry_assumed: 2,
  not_recorded: 3,
};

/** Authored replacement amount scaled by the same portion rules as the recipe. */
export function replacementQtyText(
  recipe: Recipe,
  rule: SubstitutionRule,
  servings: number,
): string | null {
  if (!rule.useId || rule.qty == null || !rule.unit) return null;
  const sourceLine = recipe.ingredients.find((ri) => ri.ingredientId === rule.missingId);
  const line: RecipeIngredient = {
    ingredientId: rule.useId,
    qty: rule.qty,
    unit: rule.unit,
    scalable: sourceLine?.scalable ?? true,
  };
  const ing = findIngredient(rule.useId);
  return formatQuantity(line, servings, ing, recipe.servings);
}

/**
 * Validated alternatives for one missing ingredient from the recipe's OWN
 * substitution table, ordered: already in Kitchen → pantry staple → not
 * recorded. Rules that fail diet/allergy policy are reported separately and
 * never offered.
 */
export function buildReplacementOptions(
  recipe: Recipe,
  missingId: string,
  inventoryIds: readonly string[],
  prefs: PreferenceSlice,
  servings: number,
): { options: ReplacementOption[]; blocked: BlockedReplacement[] } {
  const rules = recipe.substitutions.filter((rule) => rule.missingId === missingId);
  const options: ReplacementOption[] = [];
  const blocked: BlockedReplacement[] = [];

  for (const rule of rules) {
    const useId = rule.useId;
    if (!useId) continue; // guidance-only note, not a selectable replacement
    const reason = replacementBlockReason(rule, prefs);
    const name = findIngredient(useId)?.name ?? useId;
    if (reason) {
      blocked.push({ missingId, useId, name, reason });
      continue;
    }
    const availability = replacementAvailability(useId, inventoryIds);
    options.push({
      missingId,
      useId,
      name,
      availability,
      availabilityLabel: AVAILABILITY_LABEL[availability],
      priority: AVAILABILITY_PRIORITY[availability],
      qtyText: replacementQtyText(recipe, rule, servings),
      message: rule.message,
    });
  }

  options.sort((a, b) => a.priority - b.priority);
  return { options, blocked };
}

// ── readiness model ──────────────────────────────────────────

function activeReplacementRule(
  recipe: Recipe,
  missingId: string,
  useId: string,
  prefs: PreferenceSlice,
): SubstitutionRule | null {
  const rule = recipe.substitutions.find(
    (s) => s.missingId === missingId && s.useId === useId,
  );
  if (!rule || !rule.useId) return null;
  return replacementAllowed(rule, prefs) ? rule : null;
}

/** Keep only selected replacements that are still valid for this recipe and user. */
export function sanitizeReplacements(
  recipe: Recipe,
  selected: SelectedReplacements | undefined,
  prefs: PreferenceSlice,
): SelectedReplacements {
  if (!selected) return {};
  const valid: Record<string, string> = {};
  const requiredIds = new Set(
    recipe.ingredients
      .filter((ri) => !ri.optional && !isAssumedPantry(ri.ingredientId))
      .map((ri) => ri.ingredientId),
  );
  for (const [missingId, useId] of Object.entries(selected)) {
    if (!requiredIds.has(missingId)) continue;
    if (activeReplacementRule(recipe, missingId, useId, prefs)) valid[missingId] = useId;
  }
  return valid;
}

export interface ReadinessInput {
  recipe: Recipe;
  servings: number;
  inventoryIds: readonly string[];
  prefs: PreferenceSlice;
  /** Optional ingredient ids included for this cook. Undefined = all. */
  includedOptionalIds?: readonly string[];
  /** Ingredients the user explicitly marked as not available. */
  markedMissingIds?: readonly string[];
  selectedReplacements?: SelectedReplacements;
}

export function evaluateIngredientReadiness(input: ReadinessInput): RecipeReadiness {
  const {
    recipe,
    servings,
    inventoryIds,
    prefs,
    markedMissingIds = [],
    selectedReplacements = {},
  } = input;
  const marked = new Set(markedMissingIds);
  const items: ReadinessItem[] = [];

  for (const ri of recipe.ingredients) {
    const id = ri.ingredientId;
    const ing = findIngredient(id);
    const name = ing?.name ?? id;
    const qtyText = formatQuantity(ri, servings, ing, recipe.servings);
    const optional = Boolean(ri.optional);
    const pantry = !optional && isAssumedPantry(id);

    if (optional) {
      items.push({
        ingredientId: id,
        name,
        qtyText,
        optional: true,
        pantry: false,
        status: "optional",
        replacements: [],
        blockedReplacements: [],
      });
      continue;
    }

    if (pantry) {
      items.push({
        ingredientId: id,
        name,
        qtyText,
        optional: false,
        pantry: true,
        status: "pantry",
        replacements: [],
        blockedReplacements: [],
      });
      continue;
    }

    const selectedUseId = selectedReplacements[id];
    const rule = selectedUseId
      ? activeReplacementRule(recipe, id, selectedUseId, prefs)
      : null;

    if (rule?.useId) {
      const replacementName = findIngredient(rule.useId)?.name ?? rule.useId;
      items.push({
        ingredientId: id,
        name,
        qtyText,
        optional: false,
        pantry: false,
        status: "replaced",
        replacement: {
          missingId: id,
          useId: rule.useId,
          name: replacementName,
          qtyText: replacementQtyText(recipe, rule, servings),
          message: rule.message,
        },
        replacements: [],
        blockedReplacements: [],
      });
      continue;
    }

    if (inventoryIds.includes(id)) {
      items.push({
        ingredientId: id,
        name,
        qtyText,
        optional: false,
        pantry: false,
        status: "available",
        replacements: [],
        blockedReplacements: [],
      });
      continue;
    }

    const status: IngredientReadinessStatus = marked.has(id) ? "missing" : "unknown";
    const { options, blocked } = buildReplacementOptions(
      recipe,
      id,
      inventoryIds,
      prefs,
      servings,
    );
    items.push({
      ingredientId: id,
      name,
      qtyText,
      optional: false,
      pantry: false,
      status,
      replacements: options,
      blockedReplacements: blocked,
    });
  }

  const requiredItems = items.filter((i) => !i.optional && !i.pantry);
  const pantryItems = items.filter((i) => i.pantry);
  const optionalItems = items.filter((i) => i.optional);
  const availableItems = requiredItems.filter((i) => i.status === "available");
  const replacedItems = requiredItems.filter((i) => i.status === "replaced");
  const toCheckItems = requiredItems.filter(
    (i) => i.status === "unknown" || i.status === "missing",
  );
  const unknownCount = requiredItems.filter((i) => i.status === "unknown").length;
  const missingCount = requiredItems.filter((i) => i.status === "missing").length;
  const totalRequired = requiredItems.length;
  const availableCount = availableItems.length;
  const replacedCount = replacedItems.length;
  const readyCount = availableCount + replacedCount;
  const readyForCooking = unknownCount === 0 && missingCount === 0;

  const headline =
    totalRequired === 0
      ? "Everything here is a pantry staple."
      : readyForCooking
        ? "You're ready to cook."
        : "You're almost ready to cook.";

  const summaryLine =
    totalRequired === 0
      ? `${pantryItems.length} pantry ${pantryItems.length === 1 ? "staple" : "staples"} assumed.`
      : `${readyCount} of ${totalRequired} ingredients available.${
          toCheckItems.length > 0 ? " Let's check what you have." : ""
        }`;

  return {
    items,
    availableItems,
    toCheckItems,
    replacedItems,
    totalRequired,
    availableCount,
    replacedCount,
    readyCount,
    unknownCount,
    missingCount,
    pantryCount: pantryItems.length,
    optionalCount: optionalItems.length,
    readyForCooking,
    headline,
    summaryLine,
  };
}

// ── start-cooking decision ───────────────────────────────────

/**
 * What Start Cooking should do for the current state. Order is safety first:
 * inline allergy review, then hard diet/allergen conflicts, then ingredient
 * confirmation, then cooking.
 */
export function decideStartAction(
  recipe: Recipe,
  prefs: PreferenceSlice,
  readiness: RecipeReadiness,
): StartDecision {
  const allergyState = allergyPreferenceState(prefs);
  if (allergyState === "needs_review" || allergyState === "unrecognized") {
    return {
      action: "review_allergy",
      helper: "Confirm your allergy preferences to continue.",
      reason: "Allergy preferences need confirmation before cooking.",
    };
  }
  const cooking = evaluateCooking(recipe, prefs);
  if (!cooking.allowed) {
    return {
      action: "blocked_conflict",
      helper: "This dish doesn't fit your preferences. See the alternatives.",
      reason: cooking.reason,
    };
  }
  if (!readiness.readyForCooking) {
    const count = readiness.toCheckItems.length;
    return {
      action: "review_ingredients",
      helper: `Check ${count} ingredient${count === 1 ? "" : "s"} to continue.`,
      reason: "Some required ingredients need confirmation.",
    };
  }
  return {
    action: "cook",
    helper: "Step-by-step guidance, one instruction at a time.",
    reason: null,
  };
}

// ── active cooking plan ──────────────────────────────────────

export interface CookingPlanSwap {
  missingId: string;
  useId: string;
  originalName: string;
  name: string;
  qtyText: string | null;
  message: string;
}

export interface CookingPlanLine {
  originalId: string;
  originalName: string;
  effectiveId: string;
  name: string;
  qtyText: string;
  replaced: boolean;
  optional: boolean;
  pantry: boolean;
  adjustment?: string;
}

export interface ActiveCookingPlan {
  lines: CookingPlanLine[];
  swaps: CookingPlanSwap[];
  nutritionOptions: NutritionOptions;
  hasReplacements: boolean;
  /** True when a swap has no authored amount, so nutrition is an estimate. */
  nutritionEstimated: boolean;
}

export function buildCookingPlan(input: {
  recipe: Recipe;
  servings: number;
  includedOptionalIds?: readonly string[];
  selectedReplacements?: SelectedReplacements;
  prefs: PreferenceSlice;
}): ActiveCookingPlan {
  const { recipe, servings, includedOptionalIds, selectedReplacements = {}, prefs } = input;
  const included = includedOptionalIds ? new Set(includedOptionalIds) : null;
  const valid = sanitizeReplacements(recipe, selectedReplacements, prefs);
  const lines: CookingPlanLine[] = [];
  const swaps: CookingPlanSwap[] = [];
  const substitutions: Record<string, string> = {};
  const substitutionQuantities: Record<string, { qty: number; unit: Unit }> = {};
  let nutritionEstimated = false;

  for (const ri of recipe.ingredients) {
    if (ri.optional && included && !included.has(ri.ingredientId)) continue;
    const originalName = findIngredient(ri.ingredientId)?.name ?? ri.ingredientId;
    const originalQty = formatQuantity(
      ri,
      servings,
      findIngredient(ri.ingredientId),
      recipe.servings,
    );
    const useId = valid[ri.ingredientId];
    const rule = useId
      ? activeReplacementRule(recipe, ri.ingredientId, useId, prefs)
      : null;
    if (rule?.useId) {
      const replacement = rule.useId;
      const name = findIngredient(replacement)?.name ?? replacement;
      const authoredQty = replacementQtyText(recipe, rule, servings);
      if (!authoredQty) nutritionEstimated = true;
      substitutions[ri.ingredientId] = replacement;
      if (rule.qty != null && rule.unit) {
        substitutionQuantities[ri.ingredientId] = { qty: rule.qty, unit: rule.unit };
      }
      const swap: CookingPlanSwap = {
        missingId: ri.ingredientId,
        useId: replacement,
        originalName,
        name,
        qtyText: authoredQty,
        message: rule.message,
      };
      swaps.push(swap);
      lines.push({
        originalId: ri.ingredientId,
        originalName,
        effectiveId: replacement,
        name,
        // Never invent an amount: show the authored amount, or follow the note.
        qtyText: authoredQty ?? "Follow the recipe note",
        replaced: true,
        optional: Boolean(ri.optional),
        pantry: isAssumedPantry(ri.ingredientId),
        adjustment: rule.message,
      });
      continue;
    }
    lines.push({
      originalId: ri.ingredientId,
      originalName,
      effectiveId: ri.ingredientId,
      name: originalName,
      qtyText: originalQty,
      replaced: false,
      optional: Boolean(ri.optional),
      pantry: isAssumedPantry(ri.ingredientId),
    });
  }

  return {
    lines,
    swaps,
    nutritionOptions: {
      ...(includedOptionalIds !== undefined
        ? { includedOptionalIds: [...includedOptionalIds] }
        : {}),
      substitutions,
      substitutionQuantities,
    },
    hasReplacements: swaps.length > 0,
    nutritionEstimated,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replace original ingredient names in a step with the selected replacement
 * name. Names come only from the recipe line and the validated rule; the swap
 * note and quantity are shown separately in cooking mode.
 */
export function adaptInstructionForPlan(text: string, plan: ActiveCookingPlan): string {
  if (!plan.hasReplacements) return text;
  let result = text;
  const swaps = [...plan.swaps].sort((a, b) => b.originalName.length - a.originalName.length);
  for (const swap of swaps) {
    if (!swap.originalName || /^water$/i.test(swap.originalName)) continue;
    result = result.replace(
      new RegExp(`\\b${escapeRegExp(swap.originalName)}\\b`, "gi"),
      swap.name,
    );
  }
  return result;
}

