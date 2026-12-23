// ─────────────────────────────────────────────────────────────
// RUCHI — meal planner
// ─────────────────────────────────────────────────────────────
// Deterministic plan generation + natural-language request parsing.
// The planner never invents a recipe, a price or a nutrition value:
// it selects from the real catalog and every number is computed by the
// existing engine. Ask RUCHI's sentence is parsed locally, so planning
// works with no account and no AI provider.

import type { AllergyPreferenceStatus, DietPreference, Recipe } from "@/lib/types";
import { dietAllows } from "@/lib/food/recommendation-policy";
import { assessRecipeAllergens } from "@/lib/food/allergens";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import { filterForUser, isPlannerPoolRole, isPrimaryMealRole } from "@/lib/food/recommendation-policy";
import { aggregateMealRequirements, planMealGroceries, type PlannedMeal } from "./grocery";
import type { Quantity } from "./units";

export type PlannerSlot = "breakfast" | "lunch" | "snacks" | "dinner";
export const PLANNER_SLOTS: PlannerSlot[] = ["breakfast", "lunch", "snacks", "dinner"];

export interface PlanRequest {
  days: number;
  people: number;
  budgetPaise: number | null;
  diet: DietPreference;
  highProtein: boolean;
  usePantry: boolean;
  raw: string;
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fourteen: 14,
  fifteen: 15,
  thirty: 30,
};

function numberFrom(raw: string | undefined): number | null {
  if (!raw) return null;
  const clean = raw.replace(/,/g, "").trim().toLowerCase();
  const numeric = Number(clean);
  if (Number.isFinite(numeric)) return numeric;
  return WORD_NUMBERS[clean] ?? null;
}

/**
 * Parse a one-line planning request. Conservative: anything not stated
 * stays at the caller's defaults rather than being assumed.
 */
export function parsePlanRequest(text: string, defaults?: Partial<PlanRequest>): PlanRequest {
  const lower = text.toLowerCase();

  let days = defaults?.days ?? 7;
  const explicitDays =
    lower.match(/(\d+)\s*[- ]?\s*days?\b/) ??
    lower.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|fifteen|thirty)\s+days?\b/);
  if (explicitDays) days = numberFrom(explicitDays[1]) ?? days;
  else if (/\bfortnight\b/.test(lower)) days = 15;
  else if (/\b(month|monthly)\b/.test(lower)) days = 30;
  else if (/\b(week|weekly)\b/.test(lower)) days = 7;
  else if (/\btomorrow\b/.test(lower) || /\btoday\b/.test(lower)) days = 1;
  days = Math.min(31, Math.max(1, Math.round(days)));

  let people = defaults?.people ?? 2;
  const explicitPeople =
    lower.match(/for\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/) ??
    lower.match(/(\d+)\s*(?:people|persons?|members?|adults?)\b/) ??
    lower.match(/family\s+of\s+(\d+)/);
  if (explicitPeople) people = numberFrom(explicitPeople[1]) ?? people;
  people = Math.min(20, Math.max(1, Math.round(people)));

  let budgetPaise = defaults?.budgetPaise ?? null;
  const budgetMatch =
    text.match(/₹\s*([\d,]+(?:\.\d+)?)/) ??
    lower.match(/(?:within|under|budget of|around|about)\s*(?:rs\.?|inr)?\s*([\d,]+)/);
  if (budgetMatch) {
    const rupees = numberFrom(budgetMatch[1]);
    if (rupees && rupees > 0) budgetPaise = Math.round(rupees * 100);
  }

  let diet: DietPreference = defaults?.diet ?? "non-vegetarian";
  if (/\b(vegan|vegetarian|veg only|pure veg)\b/.test(lower)) diet = "vegetarian";
  else if (/\b(eggetarian|eggitarian)\b/.test(lower)) diet = "eggetarian";
  else if (/\bnon[- ]?veg/.test(lower)) diet = "non-vegetarian";

  const highProtein = /\bhigh[- ]protein\b|\bprotein[- ](?:rich|heavy|forward)\b|\bmore protein\b/.test(lower);
  const usePantry = /\b(already (?:have|available)|in my kitchen|what i have|from my pantry|use my pantry)\b/.test(lower);

  return {
    days,
    people,
    budgetPaise: budgetPaise ?? defaults?.budgetPaise ?? null,
    diet,
    highProtein,
    usePantry,
    raw: text,
  };
}

// ── dates ───────────────────────────────────────────────────

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

export function dateRange(start: Date, days: number): string[] {
  return Array.from({ length: days }, (_, i) => dateKey(addDays(start, i)));
}

// ── planning ────────────────────────────────────────────────

export interface GeneratedPlanEntry {
  date: string;
  slot: PlannerSlot;
  recipeId: string;
  label: string;
  servings: number;
  /** rupee estimate for this meal (all servings) */
  cost: number;
  proteinPerServing: number;
}

export interface GeneratePlanInput {
  recipes: readonly Recipe[];
  request: Pick<PlanRequest, "days" | "people" | "diet" | "highProtein" | "usePantry" | "budgetPaise">;
  allergies?: readonly string[];
  allergyStatus?: AllergyPreferenceStatus;
  availableIds?: readonly string[];
  startDate?: Date;
  slots?: PlannerSlot[];
  seed?: number;
}

export interface GeneratedPlan {
  entries: GeneratedPlanEntry[];
  days: number;
  people: number;
  dates: string[];
  totalCost: number;
  costPerDay: number;
  proteinPerDay: number;
  distinctRecipes: number;
  budgetPaise: number | null;
  overBudget: boolean;
}

function slotCategory(slot: PlannerSlot): Recipe["category"] {
  if (slot === "snacks") return "snack";
  return slot;
}

function seededIndex(seed: number, day: number, slotIndex: number, length: number): number {
  // Small deterministic LCG — stable across reloads and tests.
  let x = (seed + day * 97 + slotIndex * 31) >>> 0;
  x = (x * 1664525 + 1013904223) >>> 0;
  return length > 0 ? x % length : 0;
}

/**
 * Build a plan from the catalog. Rules:
 *  • diet and allergy policy applied first (fail closed)
 *  • no recipe twice on one day
 *  • no recipe repeated within three days when alternatives exist
 *  • protein sources rotate within a day
 *  • high-protein requests prefer protein-dense plates
 *  • a stated budget trims the most expensive meals until it fits
 */
export function generatePlan(input: GeneratePlanInput): GeneratedPlan {
  const {
    days,
    people,
    diet,
    highProtein,
    usePantry,
    budgetPaise,
  } = input.request;
  const start = input.startDate ?? new Date();
  const dates = dateRange(start, days);
  const slots = input.slots ?? PLANNER_SLOTS;
  const seed = input.seed ?? 7;
  const available = new Set(input.availableIds ?? []);

  const safePool =
    input.allergyStatus && input.allergyStatus !== "needs_review" && input.allergyStatus !== "unrecognized"
      ? filterForUser(input.recipes as Recipe[], {
          diet,
          allergies: [...(input.allergies ?? [])],
          allergyStatus: input.allergyStatus,
        }).allowed
      : (input.recipes as Recipe[]).filter(
          (r) =>
            dietAllows(r, diet) &&
            assessRecipeAllergens(r, input.allergies ?? []).status !== "unsafe",
        );

  const plannerPool = safePool.filter(isPlannerPoolRole);
  const pool = plannerPool.length > 0
    ? plannerPool
    : (input.recipes as Recipe[]).filter((r) => dietAllows(r, diet) && isPlannerPoolRole(r));
  if (pool.length === 0) {
    return {
      entries: [],
      days,
      people,
      dates,
      totalCost: 0,
      costPerDay: 0,
      proteinPerDay: 0,
      distinctRecipes: 0,
      budgetPaise: budgetPaise ?? null,
      overBudget: false,
    };
  }

  const costCache = new Map<string, { cost: number; protein: number }>();
  const facts = (recipe: Recipe) => {
    let cached = costCache.get(recipe.id);
    if (!cached) {
      const n = computeNutrition(recipe, 1);
      cached = {
        cost: computeCostPerServing(recipe, people),
        protein: n.availability?.protein === "unavailable" ? 0 : n.protein,
      };
      costCache.set(recipe.id, cached);
    }
    return cached;
  };

  const entries: GeneratedPlanEntry[] = [];
  const lastUsed = new Map<string, number>();

  for (let day = 0; day < days; day++) {
    const usedToday = new Set<string>();
    const proteinsToday = new Set<string>();

    slots.forEach((slot, slotIndex) => {
      const category = slotCategory(slot);
      const slotEligible = (r: Recipe) => slot === "snacks" || isPrimaryMealRole(r);
      const slotPool = pool.filter((r) => r.category === category && slotEligible(r));
      const candidates = (slotPool.length >= 2 ? slotPool : pool.filter(slotEligible)).filter(
        (r) => !usedToday.has(r.id),
      );
      if (candidates.length === 0) return;

      const scored = candidates.map((recipe) => {
        const f = facts(recipe);
        const recent = lastUsed.get(recipe.id);
        const recentPenalty = recent !== undefined && day - recent < 3 ? 60 : 0;
        const proteinPenalty = recipe.proteinSource && proteinsToday.has(recipe.proteinSource) ? 25 : 0;
        const pantryMatches = recipe.ingredients.filter(
          (i) => !i.optional && available.has(i.ingredientId),
        ).length;
        const pantryBonus = usePantry ? pantryMatches * 4 : 0;
        const proteinBonus = highProtein ? f.protein * 1.5 : 0;
        const costPenalty = f.cost * 0.35;
        return {
          recipe,
          score: pantryBonus + proteinBonus - recentPenalty - proteinPenalty - costPenalty,
        };
      });

      scored.sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id));
      const top = scored.slice(0, Math.min(5, scored.length));
      const pick = top[seededIndex(seed, day, slotIndex, top.length)]!.recipe;
      const f = facts(pick);

      entries.push({
        date: dates[day]!,
        slot,
        recipeId: pick.id,
        label: pick.name,
        servings: people,
        cost: f.cost,
        proteinPerServing: f.protein,
      });
      usedToday.add(pick.id);
      lastUsed.set(pick.id, day);
      if (pick.proteinSource) proteinsToday.add(pick.proteinSource);
    });
  }

  // Budget: replace the most expensive meals with the cheapest unused
  // alternatives that fit the same slot, until the plan fits.
  let totalCost = entries.reduce((sum, e) => sum + e.cost, 0);
  if (budgetPaise && budgetPaise > 0) {
    const budgetRupees = budgetPaise / 100;
    let guard = 0;
    while (totalCost > budgetRupees && guard++ < 200) {
      const sorted = [...entries].sort((a, b) => b.cost - a.cost);
      const target = sorted[0];
      if (!target || target.cost <= 0) break;
      const usedIds = new Set(entries.map((e) => e.recipeId));
      const alternatives = pool
        .filter(
          (r) =>
            r.category === slotCategory(target.slot) &&
            (target.slot === "snacks" || isPrimaryMealRole(r)) &&
            !usedIds.has(r.id),
        )
        .map((r) => ({ recipe: r, cost: facts(r).cost }))
        .filter((a) => a.cost < target.cost)
        .sort((a, b) => a.cost - b.cost);
      if (alternatives.length === 0) break;
      const replacement = alternatives[0]!;
      totalCost -= target.cost - replacement.cost;
      target.recipeId = replacement.recipe.id;
      target.label = replacement.recipe.name;
      target.cost = replacement.cost;
      target.proteinPerServing = facts(replacement.recipe).protein;
    }
  }

  const distinctRecipes = new Set(entries.map((e) => e.recipeId)).size;
  const proteinPerDay =
    days > 0
      ? entries.reduce((sum, e) => sum + e.proteinPerServing * people, 0) / days
      : 0;

  return {
    entries,
    days,
    people,
    dates,
    totalCost: Math.round(totalCost),
    costPerDay: days > 0 ? Math.round(totalCost / days) : 0,
    proteinPerDay: Math.round(proteinPerDay),
    distinctRecipes,
    budgetPaise: budgetPaise ?? null,
    overBudget: budgetPaise ? Math.round(totalCost * 100) > budgetPaise : false,
  };
}

// ── plan → groceries ────────────────────────────────────────

export function planMealsForGrocery(entries: readonly GeneratedPlanEntry[]): PlannedMeal[] {
  return entries.map((e) => ({
    recipeId: e.recipeId,
    servings: e.servings,
    batches: 1,
  }));
}

export function planIngredientNeeds(
  entries: readonly GeneratedPlanEntry[],
  getRecipe: (id: string) => Recipe | undefined,
): { ingredientId: string; quantity: Quantity }[] {
  return aggregateMealRequirements(planMealsForGrocery(entries), getRecipe).map((r) => ({
    ingredientId: r.ingredientId,
    quantity: r.quantity,
  }));
}

export function planGroceries(
  entries: readonly GeneratedPlanEntry[],
  getRecipe: (id: string) => Recipe | undefined,
  options: {
    stock?: Record<string, Quantity | null | undefined>;
    prices?: Record<string, { paise: number; unit: import("./units").GroceryUnit }>;
    packs?: Record<string, import("./grocery").PackSize>;
    budgetPaise: number;
    confirmedPaise?: number;
  },
) {
  return planMealGroceries({
    meals: planMealsForGrocery(entries),
    getRecipe,
    ...options,
  });
}

export function formatPlanBudget(plan: GeneratedPlan): string {
  const budget = plan.budgetPaise === null ? null : Math.round(plan.budgetPaise / 100);
  if (budget === null) return `₹${plan.totalCost} estimated`;
  const diff = budget - plan.totalCost;
  return diff >= 0
    ? `₹${plan.totalCost} of ₹${budget} — ₹${diff} left`
    : `₹${plan.totalCost} of ₹${budget} — ₹${Math.abs(diff)} over`;
}
