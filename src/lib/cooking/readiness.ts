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
import { formatQuantity, scaledQuantity } from "@/lib/engine/units";
import { expiryStatus, type PantryItem } from "@/lib/household/pantry";
import { conversionsFor, groceryUnitFor } from "@/lib/household/grocery";
import {
  addQuantities,
  subtractQuantities,
  roundQty,
  type GroceryUnit,
  type Quantity,
} from "@/lib/household/units";
import type { Recipe, RecipeIngredient, SubstitutionRule, Unit } from "@/lib/types";

export type SelectedReplacements = Readonly<Record<string, string>>;

export type IngredientReadinessStatus =
  | "available"
  | "replaced"
  | "unknown"
  | "missing"
  | "not_tracked"
  | "insufficient"
  | "expired"
  | "pantry"
  | "optional"

export type QuantityStatus =
  | "sufficient"
  | "insufficient"
  | "unknown"
  | "zero"
  | "expired"
  | "not_tracked"
  | "incompatible";

/** Quantity-aware comparison of one recipe requirement against the pantry. */
export interface QuantityComparison {
  status: QuantityStatus;
  required: Quantity;
  available: Quantity | null;
  shortBy: Quantity | null;
  expired: boolean;
  needsConfirmation: boolean;
  note?: string;
}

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
  /** True only when the replacement is actually usable now. */
  usable: boolean;
  /** Quantity of the replacement currently available, when known. */
  availableQty: Quantity | null;
  shortBy: Quantity | null;
  /** Explicit reason the replacement cannot be used right now. */
  reason: string | null;
  needsConfirmation: boolean;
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
  /** Present when the Kitchen pantry was supplied (quantity-aware mode). */
  quantity?: QuantityComparison;
  /** Why a selected replacement was rejected by kitchen stock. */
  replacementRejectedReason?: string;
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
  notTrackedCount: number;
  missingCount: number;
  insufficientCount: number;
  expiredCount: number;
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

// ── quantity-aware pantry comparison ─────────────────────────

/** The recipe line's required amount at the selected servings, in grocery units. */
export function requiredQuantity(
  ri: RecipeIngredient,
  servings: number,
  baselineServings: number,
): Quantity {
  const qty = scaledQuantity(ri, servings, baselineServings);
  return { value: roundQty(qty), unit: groceryUnitFor(ri.unit) };
}

interface PantryAggregate {
  anyLine: boolean;
  expiredCount: number;
  usableLineCount: number;
  total: Quantity | null;
  hasUnknown: boolean;
  incompatible: boolean;
}

/** Sum every non-expired pantry line for one ingredient. */
export function aggregateUsablePantry(
  pantry: readonly PantryItem[],
  ingredientId: string,
  now: number,
): PantryAggregate {
  const conv = conversionsFor(ingredientId);
  let anyLine = false;
  let expiredCount = 0;
  let usableLineCount = 0;
  let total: Quantity | null = null;
  let hasUnknown = false;
  let incompatible = false;
  for (const item of pantry) {
    if (item.ingredientId !== ingredientId) continue;
    anyLine = true;
    if (expiryStatus(item.expiryDate, now) === "expired") {
      expiredCount++;
      continue;
    }
    usableLineCount++;
    if (item.quantity === null) {
      hasUnknown = true;
      continue;
    }
    const qty: Quantity = { value: Math.max(0, item.quantity), unit: item.unit };
    if (total === null) total = qty;
    else {
      const added = addQuantities(total, qty, conv);
      if (added === null) incompatible = true;
      else total = added;
    }
  }
  return { anyLine, expiredCount, usableLineCount, total, hasUnknown, incompatible };
}

/** Compare one required amount with the usable pantry stock. */
export function compareRequiredToPantry(input: {
  ingredientId: string;
  required: Quantity;
  pantry: readonly PantryItem[];
  now: number;
}): QuantityComparison {
  const { ingredientId, required, pantry, now } = input;
  const agg = aggregateUsablePantry(pantry, ingredientId, now);
  const conv = conversionsFor(ingredientId);

  if (!agg.anyLine) {
    return {
      status: "not_tracked",
      required,
      available: null,
      shortBy: null,
      expired: false,
      needsConfirmation: false,
    };
  }
  if (agg.usableLineCount === 0 && agg.expiredCount > 0) {
    return {
      status: "expired",
      required,
      available: null,
      shortBy: required,
      expired: true,
      needsConfirmation: false,
      note: "Expired stock in your Kitchen is excluded.",
    };
  }
  if (agg.incompatible) {
    return {
      status: "incompatible",
      required,
      available: agg.total,
      shortBy: null,
      expired: false,
      needsConfirmation: true,
      note: "Kitchen stock uses a unit this recipe cannot convert safely — confirm you have enough.",
    };
  }
  if (agg.total === null) {
    // Present but every usable line has an unknown quantity.
    return {
      status: "unknown",
      required,
      available: null,
      shortBy: null,
      expired: agg.expiredCount > 0,
      needsConfirmation: true,
      note: "Quantity is not recorded — confirm you have enough.",
    };
  }
  if (agg.total.value <= 0) {
    return {
      status: "zero",
      required,
      available: { value: 0, unit: agg.total.unit },
      shortBy: required,
      expired: agg.expiredCount > 0,
      needsConfirmation: false,
      note: "This is out of stock in your Kitchen.",
    };
  }
  const short = subtractQuantities(required, agg.total, conv);
  if (short === null) {
    return {
      status: "incompatible",
      required,
      available: agg.total,
      shortBy: null,
      expired: false,
      needsConfirmation: true,
      note: "Kitchen stock uses a unit this recipe cannot convert safely — confirm you have enough.",
    };
  }
  if (short.value <= 0) {
    return {
      status: "sufficient",
      required,
      available: agg.total,
      shortBy: null,
      expired: false,
      needsConfirmation: false,
      ...(agg.hasUnknown
        ? { note: "Some stock has no recorded quantity; the known amount is enough." }
        : {}),
    };
  }
  return {
    status: "insufficient",
    required,
    available: agg.total,
    shortBy: short,
    expired: false,
    needsConfirmation: false,
    ...(agg.hasUnknown
      ? { note: "Another batch has no recorded quantity — confirm before buying." }
      : {}),
  };
}

export interface KitchenStockContext {
  pantry?: readonly PantryItem[];
  inventoryIds?: readonly string[];
  servings?: number;
  now?: number;
}

export interface ReplacementUsability {
  usable: boolean;
  needsConfirmation: boolean;
  reason: string | null;
  availability: ReplacementAvailability;
  availableQty: Quantity | null;
  shortBy: Quantity | null;
}

/**
 * Check whether a replacement can actually be used right now.
 * Canonical identity, recipe rule, diet/allergy policy, then real stock:
 * present, unexpired and sufficient when a quantity is known.
 */
export function evaluateReplacementUsability(input: {
  recipe: Recipe;
  rule: SubstitutionRule;
  prefs: PreferenceSlice;
  servings: number;
  pantry?: readonly PantryItem[];
  inventoryIds?: readonly string[];
  now?: number;
}): ReplacementUsability {
  const { recipe, rule, prefs, servings, pantry, inventoryIds = [], now = Date.now() } = input;
  const useId = rule.useId;
  if (!useId) {
    return {
      usable: false,
      needsConfirmation: false,
      reason: "This recipe note has no specific replacement ingredient.",
      availability: "not_recorded",
      availableQty: null,
      shortBy: null,
    };
  }
  const policyReason = replacementBlockReason(rule, prefs);
  if (policyReason) {
    return {
      usable: false,
      needsConfirmation: false,
      reason: policyReason,
      availability: replacementAvailability(useId, inventoryIds),
      availableQty: null,
      shortBy: null,
    };
  }
  const availability = replacementAvailability(useId, inventoryIds);
  const required = requiredReplacementQuantity(recipe, rule, servings);

  if (pantry === undefined) {
    // Legacy presence mode: only ingredients actually known present count.
    if (availability === "not_recorded") {
      return {
        usable: false,
        needsConfirmation: false,
        reason: `${findIngredient(useId)?.name ?? useId} is not in your Kitchen.`,
        availability,
        availableQty: null,
        shortBy: null,
      };
    }
    return {
      usable: true,
      needsConfirmation: false,
      reason: null,
      availability,
      availableQty: null,
      shortBy: null,
    };
  }

  if (isAssumedPantry(useId)) {
    return {
      usable: true,
      needsConfirmation: false,
      reason: null,
      availability: "pantry_assumed",
      availableQty: null,
      shortBy: null,
    };
  }

  const agg = aggregateUsablePantry(pantry, useId, now);
  if (agg.anyLine && agg.usableLineCount === 0 && agg.expiredCount > 0) {
    return {
      usable: false,
      needsConfirmation: false,
      reason: `${findIngredient(useId)?.name ?? useId} in your Kitchen is expired.`,
      availability,
      availableQty: null,
      shortBy: required,
    };
  }
  if (agg.anyLine && agg.usableLineCount > 0) {
    if (agg.total === null) {
      return {
        usable: true,
        needsConfirmation: true,
        reason: null,
        availability: "in_kitchen",
        availableQty: null,
        shortBy: null,
      };
    }
    const effectiveAvailable = agg.total;
    if (required === null) {
      return {
        usable: effectiveAvailable.value > 0,
        needsConfirmation: agg.hasUnknown,
        reason:
          effectiveAvailable.value > 0
            ? null
            : `${findIngredient(useId)?.name ?? useId} is out of stock in your Kitchen.`,
        availability: "in_kitchen",
        availableQty: effectiveAvailable,
        shortBy: null,
      };
    }
    const short = subtractQuantities(required, effectiveAvailable, conversionsFor(useId));
    if (short === null) {
      return {
        usable: true,
        needsConfirmation: true,
        reason: null,
        availability: "in_kitchen",
        availableQty: effectiveAvailable,
        shortBy: null,
      };
    }
    if (short.value > 0) {
      return {
        usable: false,
        needsConfirmation: false,
        reason: `${findIngredient(useId)?.name ?? useId} in your Kitchen is short by ${formatHouseholdQuantity(short)}.`,
        availability,
        availableQty: effectiveAvailable,
        shortBy: short,
      };
    }
    return {
      usable: true,
      needsConfirmation: agg.hasUnknown,
      reason: null,
      availability: "in_kitchen",
      availableQty: effectiveAvailable,
      shortBy: null,
    };
  }
  // Quantity-aware mode: the pantry is authoritative. A stale legacy presence
  // id must never invent stock that the Kitchen does not record.
  return {
    usable: false,
    needsConfirmation: false,
    reason: `${findIngredient(useId)?.name ?? useId} is not in your Kitchen.`,
    availability: "not_recorded",
    availableQty: null,
    shortBy: null,
  };
}

export function formatHouseholdQuantity(q: Quantity): string {
  const value = Math.round(q.value * 100) / 100;
  return `${formatNumberSafe(value)} ${q.unit}`;
}

function formatNumberSafe(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 100) / 100);
}

/** Authored replacement amount scaled for the selected servings, or null. */
export function requiredReplacementQuantity(
  recipe: Recipe,
  rule: SubstitutionRule,
  servings: number,
): Quantity | null {
  if (!rule.useId || rule.qty == null || !rule.unit) return null;
  const sourceLine = recipe.ingredients.find((ri) => ri.ingredientId === rule.missingId);
  const line: RecipeIngredient = {
    ingredientId: rule.useId,
    qty: rule.qty,
    unit: rule.unit,
    scalable: sourceLine?.scalable ?? true,
  };
  return requiredQuantity(line, servings, recipe.servings);
}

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
  opts?: { pantry?: readonly PantryItem[]; now?: number },
): { options: ReplacementOption[]; blocked: BlockedReplacement[] } {
  const rules = recipe.substitutions.filter((rule) => rule.missingId === missingId);
  const options: ReplacementOption[] = [];
  const blocked: BlockedReplacement[] = [];

  for (const rule of rules) {
    const useId = rule.useId;
    if (!useId) continue; // guidance-only note, not a selectable replacement
    const policyReason = replacementBlockReason(rule, prefs);
    const name = findIngredient(useId)?.name ?? useId;
    if (policyReason) {
      blocked.push({ missingId, useId, name, reason: policyReason });
      continue;
    }
    const usability = evaluateReplacementUsability({
      recipe,
      rule,
      prefs,
      servings,
      pantry: opts?.pantry,
      inventoryIds,
      now: opts?.now,
    });
    const availability = usability.availability;
    options.push({
      missingId,
      useId,
      name,
      availability,
      availabilityLabel: AVAILABILITY_LABEL[availability],
      priority: usability.usable
        ? AVAILABILITY_PRIORITY[availability]
        : 9,
      qtyText: replacementQtyText(recipe, rule, servings),
      message: rule.message,
      usable: usability.usable,
      availableQty: usability.availableQty,
      shortBy: usability.shortBy,
      reason: usability.reason,
      needsConfirmation: usability.needsConfirmation,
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
  /** Quantity-aware household pantry. Undefined keeps legacy presence mode. */
  pantry?: readonly PantryItem[];
  /** Reference time for expiry checks. */
  now?: number;
  /** Ingredients the user explicitly confirmed they have enough of. */
  confirmedIds?: readonly string[];
}

/** Keep only selected replacements that are valid for this recipe, user and stock. */
export function sanitizeReplacementsForKitchen(
  recipe: Recipe,
  selected: SelectedReplacements | undefined,
  prefs: PreferenceSlice,
  opts: KitchenStockContext,
): SelectedReplacements {
  const safe = sanitizeReplacements(recipe, selected, prefs);
  const valid: Record<string, string> = {};
  for (const [missingId, useId] of Object.entries(safe)) {
    const rule = recipe.substitutions.find(
      (s) => s.missingId === missingId && s.useId === useId,
    );
    if (!rule || !rule.useId) continue;
    const usability = evaluateReplacementUsability({
      recipe,
      rule,
      prefs,
      servings: opts.servings ?? recipe.servings,
      pantry: opts.pantry,
      inventoryIds: opts.inventoryIds,
      now: opts.now,
    });
    if (usability.usable) valid[missingId] = useId;
  }
  return valid;
}

/** Build grocery deficit lines from a quantity-aware readiness result. */
export function buildGroceryDeficits(readiness: RecipeReadiness): {
  ingredientId: string;
  name: string;
  quantity: Quantity;
  unit: GroceryUnit;
}[] {
  const out: { ingredientId: string; name: string; quantity: Quantity; unit: GroceryUnit }[] = [];
  for (const item of readiness.items) {
    if (item.optional || item.pantry || item.status === "replaced") continue;
    if (!item.quantity) continue;
    if (item.quantity.shortBy && item.quantity.shortBy.value > 0) {
      out.push({
        ingredientId: item.ingredientId,
        name: item.name,
        quantity: item.quantity.shortBy,
        unit: item.quantity.shortBy.unit,
      });
    } else if (
      (item.status === "unknown" || item.status === "missing" || item.status === "not_tracked") &&
      item.quantity.status === "not_tracked"
    ) {
      out.push({
        ingredientId: item.ingredientId,
        name: item.name,
        quantity: item.quantity.required,
        unit: item.quantity.required.unit,
      });
    }
  }
  return out;
}

export function evaluateIngredientReadiness(input: ReadinessInput): RecipeReadiness {
  const {
    recipe,
    servings,
    inventoryIds,
    prefs,
    markedMissingIds = [],
    selectedReplacements = {},
    pantry: pantryStock,
    now = Date.now(),
    confirmedIds = [],
  } = input;
  const marked = new Set(markedMissingIds);
  const confirmed = new Set(confirmedIds);
  const quantityMode = pantryStock !== undefined;
  const items: ReadinessItem[] = [];

  for (const ri of recipe.ingredients) {
    const id = ri.ingredientId;
    const ing = findIngredient(id);
    const name = ing?.name ?? id;
    const qtyText = formatQuantity(ri, servings, ing, recipe.servings);
    const optional = Boolean(ri.optional);
    const assumedPantry = !optional && isAssumedPantry(id);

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

    if (assumedPantry) {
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

    const quantity: QuantityComparison | undefined = quantityMode
      ? compareRequiredToPantry({
          ingredientId: id,
          required: requiredQuantity(ri, servings, recipe.servings),
          pantry: pantryStock!,
          now,
        })
      : undefined;

    const selectedUseId = selectedReplacements[id];
    const rule = selectedUseId
      ? activeReplacementRule(recipe, id, selectedUseId, prefs)
      : null;
    let replacementRejectedReason: string | undefined;

    if (rule?.useId) {
      const usability = evaluateReplacementUsability({
        recipe,
        rule,
        prefs,
        servings,
        pantry: pantryStock,
        inventoryIds,
        now,
      });
      if (usability.usable) {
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
          quantity: usability.needsConfirmation
            ? {
                status: "unknown",
                required: quantity?.required ?? requiredQuantity(ri, servings, recipe.servings),
                available: usability.availableQty,
                shortBy: null,
                expired: false,
                needsConfirmation: true,
                note: `Confirm you have enough ${replacementName}.`,
              }
            : quantity,
        });
        continue;
      }
      // The selected replacement is not actually available. Never mark the
      // recipe ready on an unavailable swap; fall through to the true status.
      replacementRejectedReason = usability.reason ?? "That replacement is not in your Kitchen.";
    }

    if (quantityMode) {
      // Explicit confirmation overrides insufficient/unknown/expired? Expired
      // stock stays excluded: confirming you have enough means you obtain it,
      // not that expired food becomes usable.
      if (confirmed.has(id) && quantity && quantity.status !== "expired") {
        items.push({
          ingredientId: id,
          name,
          qtyText,
          optional: false,
          pantry: false,
          status: "available",
          replacements: [],
          blockedReplacements: [],
          quantity: {
            ...quantity,
            status: "sufficient",
            shortBy: null,
            needsConfirmation: false,
          },
          ...(replacementRejectedReason ? { replacementRejectedReason } : {}),
        });
        continue;
      }
      const qStatus = quantity!.status;
      // Distinguish NOT_TRACKED (no confirmed inventory evidence) from
      // UNKNOWN_QUANTITY (confirmed identity, unknown quantity). A not_tracked
      // result means no household pantry line exists; if the ingredient is
      // still present in the legacy confirmed inventory, treat it as an
      // unknown-quantity item. Otherwise it is genuinely not tracked.
      let effectiveQStatus = qStatus;
      if (qStatus === "not_tracked" && inventoryIds.includes(id)) {
        effectiveQStatus = "unknown";
      }
      const mapped: IngredientReadinessStatus =
        effectiveQStatus === "sufficient"
          ? "available"
          : effectiveQStatus === "insufficient"
            ? "insufficient"
            : effectiveQStatus === "zero"
              ? "missing"
              : effectiveQStatus === "expired"
                ? "expired"
                : effectiveQStatus === "not_tracked"
                  ? "not_tracked"
                  : "unknown";
      const status: IngredientReadinessStatus =
        effectiveQStatus === "sufficient"
          ? mapped
          : marked.has(id)
            ? "missing"
            : mapped;
      const { options, blocked } = buildReplacementOptions(
        recipe,
        id,
        inventoryIds,
        prefs,
        servings,
        { pantry: pantryStock, now },
      );
      // Keep quantity.status consistent with the effective classification.
      const effectiveQuantity =
        quantity && effectiveQStatus !== qStatus
          ? { ...quantity, status: effectiveQStatus === "unknown" ? "unknown" : quantity.status }
          : quantity;
      items.push({
        ingredientId: id,
        name,
        qtyText,
        optional: false,
        pantry: false,
        status,
        replacements: options,
        blockedReplacements: blocked,
        quantity: effectiveQuantity,
        ...(replacementRejectedReason ? { replacementRejectedReason } : {}),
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
        ...(replacementRejectedReason ? { replacementRejectedReason } : {}),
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
      ...(replacementRejectedReason ? { replacementRejectedReason } : {}),
    });
  }

  const requiredItems = items.filter((i) => !i.optional && !i.pantry);
  const pantryItems = items.filter((i) => i.pantry);
  const optionalItems = items.filter((i) => i.optional);
  const availableItems = requiredItems.filter((i) => i.status === "available");
  const replacedItems = requiredItems.filter((i) => i.status === "replaced");
  const toCheckItems = requiredItems.filter(
    (i) =>
      i.status === "unknown" ||
      i.status === "missing" ||
      i.status === "not_tracked" ||
      i.status === "insufficient" ||
      i.status === "expired",
  );
  const unknownCount = requiredItems.filter((i) => i.status === "unknown").length;
  const notTrackedCount = requiredItems.filter((i) => i.status === "not_tracked").length;
  const missingCount = requiredItems.filter((i) => i.status === "missing").length;
  const insufficientCount = requiredItems.filter((i) => i.status === "insufficient").length;
  const expiredCount = requiredItems.filter((i) => i.status === "expired").length;
  const needsConfirmation = requiredItems.some(
    (i) => i.quantity?.needsConfirmation === true,
  );
  const totalRequired = requiredItems.length;
  const availableCount = availableItems.length;
  const replacedCount = replacedItems.length;
  const readyCount = availableCount + replacedCount;
  const readyForCooking =
    unknownCount === 0 &&
    notTrackedCount === 0 &&
    missingCount === 0 &&
    insufficientCount === 0 &&
    expiredCount === 0 &&
    !needsConfirmation;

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
    notTrackedCount,
    missingCount,
    insufficientCount,
    expiredCount,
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

/**
 * What to deduct from the pantry after cooking. Uses the selected, validated
 * replacement as the ingredient actually used, so a tofu swap deducts tofu
 * (not the paneer that was never in the kitchen). The replacement's authored
 * amount is used when present; otherwise a 1:1 swap follows the original line.
 */
export function cookedPantryRequirements(input: {
  recipe: Recipe;
  servings: number;
  selectedReplacements?: SelectedReplacements;
  prefs: PreferenceSlice;
}): { ingredientId: string; quantity: { value: number; unit: GroceryUnit } }[] {
  const { recipe, servings, selectedReplacements = {}, prefs } = input;
  const valid = sanitizeReplacements(recipe, selectedReplacements, prefs);
  const out: { ingredientId: string; quantity: { value: number; unit: GroceryUnit } }[] = [];
  for (const ri of recipe.ingredients) {
    if (ri.optional) continue;
    const useId = valid[ri.ingredientId];
    const rule = useId ? activeReplacementRule(recipe, ri.ingredientId, useId, prefs) : null;
    if (rule?.useId) {
      const line: RecipeIngredient =
        rule.qty != null && rule.unit
          ? { ingredientId: rule.useId, qty: rule.qty, unit: rule.unit, scalable: ri.scalable }
          : { ...ri, ingredientId: rule.useId };
      const qty = scaledQuantity(line, servings, recipe.servings);
      out.push({
        ingredientId: rule.useId,
        quantity: { value: roundQty(qty), unit: groceryUnitFor(line.unit) },
      });
      continue;
    }
    const qty = scaledQuantity(ri, servings, recipe.servings);
    out.push({
      ingredientId: ri.ingredientId,
      quantity: { value: roundQty(qty), unit: groceryUnitFor(ri.unit) },
    });
  }
  return out;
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
  /** Quantity-aware pantry: rejects swaps that are not actually stocked. */
  pantry?: readonly PantryItem[];
  inventoryIds?: readonly string[];
  now?: number;
}): ActiveCookingPlan {
  const { recipe, servings, includedOptionalIds, selectedReplacements = {}, prefs } = input;
  const included = includedOptionalIds ? new Set(includedOptionalIds) : null;
  const stockAware = input.pantry !== undefined || input.inventoryIds !== undefined;
  const valid = stockAware
    ? sanitizeReplacementsForKitchen(recipe, selectedReplacements, prefs, {
        pantry: input.pantry,
        inventoryIds: input.inventoryIds,
        servings,
        now: input.now,
      })
    : sanitizeReplacements(recipe, selectedReplacements, prefs);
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
    // Word boundaries only apply when both ends of the name are word
    // characters. Names that end with punctuation (for example
    // "Chicken mince (ground chicken)") must still be replaced in full.
    const escaped = escapeRegExp(swap.originalName);
    const pattern = /^[A-Za-z0-9]/.test(swap.originalName) && /[A-Za-z0-9]$/.test(swap.originalName)
      ? new RegExp(`\\b${escaped}\\b`, "gi")
      : new RegExp(escaped, "gi");
    result = result.replace(pattern, swap.name);
  }
  return result;
}

