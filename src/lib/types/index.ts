// ─────────────────────────────────────────────────────────────
// RUCHI — shared domain types
// ─────────────────────────────────────────────────────────────
// "రుచి" = Cook / Let's cook

export type DietTag = "veg" | "egg" | "nonveg";

/**
 * Binary dietary classification for discovery filters and the veg/non-veg
 * separation. DERIVED from `diet` via `dietTypeOf()` — never stored twice.
 *
 * Product policy (egg): RUCHI follows the common Indian home convention
 * where eggs count as non-veg in the binary view, while the richer 3-way
 * `diet` field keeps "egg" distinct so eggetarian users are served
 * precisely. So: dietType(veg) = "veg", dietType(egg | nonveg) = "non_veg".
 */
export type DietType = "veg" | "non_veg";

export type NotificationOpportunityType =
  | "resume_cooking"
  | "explicit_followup"
  | "ingredient_opportunity"
  | "cook_again"
  | "contextual_meal"
  | "discover_opportunity"
  | "personality";

export type Unit =
  | "count"
  | "g"
  | "ml"
  | "tbsp"
  | "tsp"
  | "cup"
  | "clove"
  | "packet";

export type IngredientCategory =
  | "vegetable"
  | "protein"
  | "grain"
  | "dairy"
  | "spice"
  | "pantry"
  | "fat"
  | "condiment";

export type ProteinSource =
  | "egg"
  | "paneer"
  | "chicken"
  | "mutton"
  | "fish"
  | "seafood"
  | "legume"
  | "dairy"
  | "soy";

export type Intent =
  | "high-protein"
  | "healthy"
  | "quick"
  | "budget"
  | "comfort"
  | "spicy"
  | "indian";

/**
 * Channel a notification may be sent through. Device-scoped opt-ins only;
 * the server validates each channel is wireable for the current user before
 * scheduling, and never sends to a channel the user has not enabled.
 */
export type NotificationChannel =
  | "web_push"
  | "email"
  | "whatsapp"
  | "widget";

/**
 * The subset of Intent values the scan screen exposes as goal chips. This is
 * the ONE definition of that set: the scan UI renders from it and the home
 * screen validates incoming scan goals against it.
 */
export const GOAL_CHIP_IDS: readonly Intent[] = [
  "high-protein",
  "quick",
  "budget",
  "healthy",
] as const;

export type GoalChipId = (typeof GOAL_CHIP_IDS)[number];

/** Type guard for untrusted goal ids (scan transfers, payloads, storage). */
export function isIntentGoalChipId(id: string): id is GoalChipId {
  return (GOAL_CHIP_IDS as readonly string[]).includes(id);
}

/** Meal slot — drives Discover sections and search. */
export type RecipeCategory = "breakfast" | "lunch" | "dinner" | "snack" | "drink";

/** What a recipe is allowed to represent in recommendation and planning flows. */
export type MealRole =
  | "complete"
  | "breakfast"
  | "snack"
  | "side"
  | "condiment"
  | "premix"
  | "beverage"
  | "dessert";

/** Physical output of the recipe; `servings` remains the scaling baseline. */
export interface RecipeYield {
  amount: number;
  unit: "servings" | "pieces" | "ml" | "g";
  label?: string;
}

export type Equipment =
  | "stove"
  | "kadai"
  | "pan"
  | "pot"
  | "pressure_cooker"
  | "oven"
  | "microwave"
  | "blender"
  | "none";

export type HeatLevel = "off" | "low" | "medium-low" | "medium" | "medium-high" | "high";

export type Storage = "pantry" | "fridge" | "freezer";

export type DietPreference = "vegetarian" | "eggetarian" | "non-vegetarian";

export type FitnessGoal = "none" | "high-protein" | "weight-loss" | "lean-bulk";

export type SkillLevel = "beginner" | "comfortable" | "confident";

export type BudgetPerMeal = 50 | 100 | 150 | 200;

export type TimeRange = 10 | 15 | 30 | 45;

export type People = 1 | 2 | 3 | 4 | 6;

export type NutritionConfidence = "verified" | "calculated" | "estimated";

/**
 * Availability of ONE nutrient's numeric value. This is deliberately separate
 * from the number itself: a genuine `0` and a missing value both read as `0`
 * in the numeric field, so the number must never be used as the signal.
 *
 * - `known`       — numeric value backed by verified provenance
 * - `estimated`   — numeric value derived from estimate-grade data (0 allowed)
 * - `unavailable` — no usable data; render `—`, never `0`
 */
export type NutrientAvailability = "known" | "estimated" | "unavailable";

/** Per-nutrient availability. Independent per field, never a single flag. */
export interface NutritionAvailability {
  calories: NutrientAvailability;
  protein: NutrientAvailability;
  carbs: NutrientAvailability;
  fat: NutrientAvailability;
  fiber: NutrientAvailability;
}

export interface Nutrition {
  calories: number; // kcal, per serving — read `availability` first
  protein: number; // g, per serving — read `availability` first
  carbs: number; // g
  fat: number; // g
  fiber?: number; // g, omitted when no line carries a fibre datum
  /** False when at least one ingredient could not be resolved to grams. */
  complete?: boolean;
  /** Ingredient ids whose quantity could not be converted safely. */
  unresolved?: string[];
  confidence?: NutritionConfidence;
  /**
   * Per-nutrient availability. Optional for backwards compatibility with
   * persisted snapshots and declared recipe values; when absent, callers must
   * fall back to `complete`/`confidence` and must not assume a real zero.
   */
  availability?: NutritionAvailability;
}

/**
 * Nutrition whose per-nutrient availability is explicit. Everything the
 * nutrition engine produces has this shape; a plain `Nutrition` may come from
 * legacy data and must pass through `normalizeNutrition()` before display.
 */
export type NutritionWithAvailability = Nutrition & {
  availability: NutritionAvailability;
};

export interface PieceMass {
  grams: number;
  source: string;
  confidence: "verified" | "estimated";
  /** The counted unit this mass is for; omitted means one piece. */
  unit?: "piece" | "clove" | "packet";
}

export interface Ingredient {
  id: string;
  name: string; // display name, English
  aliases: string[]; // search terms incl. Telugu/Hindi common names
  category: IngredientCategory;
  // Reference nutrition per 100 g/ml (count items normalized by avg piece weight)
  nutritionPer100: { kcal: number; protein: number; carbs: number; fat: number; fiber?: number };
  /** Human-readable source and basis for nutritionPer100, when established. */
  nutritionSource?: string;
  /** Legacy average piece weight. Prefer `pieceMass` when provenance exists. */
  avgPieceG?: number;
  /** Verified/estimated mass of one countable item, with provenance. */
  pieceMass?: PieceMass;
  /**
   * Ingredient-specific density, needed to turn a volume (ml/tsp/tbsp) into a
   * mass. Absent means volume→mass is unresolved — there is no universal
   * "1 tsp = 5 g". Only present when the figure has a source.
   */
  density?: { gramsPerMl: number; source: string; confidence: "verified" | "estimated" };
  /**
   * Present only when this food's composition is not established. Consumers
   * must treat its nutrition and cost as unresolved — the numeric fields are
   * placeholders and must never be shown as values.
   */
  dataStatus?: "unavailable";
  costPer100: number; // ₹ per 100g/ml, Indian metro pricing
  tags: ("high-protein" | "expires-fast" | "pantry-stable")[];
}

export interface RecipeIngredient {
  ingredientId: string;
  qty: number; // for the recipe's servings baseline
  unit: Unit;
  scalable: boolean; // spices/oil don't always scale 1:1 (use 0.75 factor)
  optional?: boolean;
}

export interface RecipeStep {
  id: string;
  title: string; // imperative short summary
  text: string; // full instruction with exact quantities
  heat?: HeatLevel;
  durationMin?: number; // active-ish time for timer suggestion
  lookFor: string; // the visual/observable done-cue
  safety?: string; // explicit food-safety note when relevant
  helpIds?: string[]; // contextual help topics for this step
}

export interface Recipe {
  id: string;
  name: string;
  teluguName?: string;
  /**
   * Search/display aliases ("Maggi Masala" → "masala maggi", "plain maggi").
   * Powers searchRecipes and Discover; NOT used for ingredient matching.
   */
  aliases?: string[];
  description: string; // one-liner, RUCHI voice
  cuisine: string;
  diet: DietTag;
  category: RecipeCategory; // meal slot (breakfast/lunch/dinner/snack/drink)
  heroEmoji: string; // no external images in MVP
  timeMin: number; // total, includes prep, cooking and resting time
  /** Estimated preparation time before heat is applied. */
  prepMin?: number;
  /** Estimated time on the heat. */
  cookMin?: number;
  /** Resting, marinating or standing time that is not active cooking. */
  restMin?: number;
  /** How the recipe was validated. Most catalog entries are estimates. */
  testStatus?: "estimated" | "tested";
  difficulty: "easy" | "medium";
  servings: number; // baseline the ingredient quantities are written for
  /** Optional physical yield for pieces, batches, ml or gram-based recipes. */
  yield?: RecipeYield;
  /** Role used to keep condiments, premixes and sides out of complete-meal picks. */
  mealRole?: MealRole;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  /**
   * Declared catalog metadata, NOT a measurement and NOT availability-bearing.
   * Never display it directly; use `computeNutrition()` (or normalise it through
   * `normalizeNutrition()` with `origin: "declared"`) for any user-facing value.
   */
  nutritionPerServing: Nutrition;
  tags: Intent[]; // which intents this recipe satisfies
  proteinSource?: ProteinSource;
  equipment: Equipment[];
  beginnerTips: string[];
  substitutions: SubstitutionRule[];
  deliveryCompare: { name: string; cost: number }; // what ordering this would cost
  /**
   * When to trust this recipe's match: extra ranking signal for dishes whose
   * core identity is one specific ingredient (instant-noodle family: any
   * pack + tastemaker IS the dish). Deterministic: pure ranking bonus.
   */
  confidenceHints?: string[];
  /** Source video URL for adapted recipes. */
  sourceUrl?: string;
  videoUrl?: string;
  sourceVideoUrl?: string;
  /** Original creator credit for adapted recipes. */
  sourceCreator?: string;
  creatorCredit?: string;
  creator?: string;
  /** RUCHI adaptation note for the two-serving version. */
  adaptationNote?: string;
  adaptation?: string;
  /** Collection id, e.g. "livezy-one-pan" (internal id, stable). */
  collectionId?: string;
  /** Chapter label within a collection. */
  chapter?: string;
}

export interface SubstitutionRule {
  missingId: string;
  message: string; // beginner-friendly swap guidance
  useId?: string;
  qty?: number;
  unit?: Unit;
}

/**
 * Explicit local state for allergy preferences. Persisted users without a
 * marker are `needs_review`; an empty array alone never implies confirmed.
 */
export type AllergyPreferenceStatus =
  | "needs_review"
  | "confirmed_none"
  | "confirmed_selection"
  | "unrecognized";

export interface UserPreferences {
  diet: DietPreference;
  allergies: string[];
  /**
   * Required: every producer must state whether the user confirmed their
   * allergies. An absent marker used to mean "confirmed", which let an
   * unreviewed preference set pass the safety policy.
   */
  allergyStatus: AllergyPreferenceStatus;
  fitnessGoal: FitnessGoal;
  skill: SkillLevel;
  defaultServings: People;
  budget: BudgetPerMeal;
  cuisines: string[];
  equipment: Equipment[];
}

export interface KitchenItem {
  id: string; // instance id
  ingredientId: string;
  addedAt: number; // epoch ms
  expiresAt?: number; // epoch ms, optional
  qtyKnown?: boolean; // MVP: track presence, not quantity
}

export interface NudgeEvent {
  id: string;
  kind: NudgeKind;
  title: string;
  body: string;
  ctaRoute?: string;
  createdAt: number;
  read: boolean;
}

export type NudgeKind =
  | "morning-ingredient"
  | "evening-dinner"
  | "after-cook"
  | "habit"
  | "expiry"
  | "comeback";

// ── Analytics ───────────────────────────────────────────────
export type AnalyticsEventName =
  | "ingredient_added"
  | "ingredients_added"
  | "ingredient_scan_started"
  | "ingredient_scan_completed"
  | "find_my_meal_clicked"
  | "recommendations_loaded"
  | "ruchi_choose_clicked"
  | "meal_recommendation_viewed"
  | "meal_selected"
  | "cooking_started"
  | "cooking_step_completed"
  | "cooking_completed"
  | "meal_completed"
  | "meal_saved"
  | "ingredient_substituted"
  | "substitution_opened"
  | "recipe_help_requested"
  | "meal_shared"
  | "notification_opened"
  | "notification_suppressed"
  | "notification_sent"
  | "notification_failed"
  | "notification_actioned"
  | "re_attention_generated"
  | "re_attention_shown"
  | "re_attention_clicked"
  | "re_attention_dismissed"
  | "re_attention_suppressed"
  | "re_attention_recipe_selected"
  | "re_attention_cooking_started"
  | "re_attention_cooking_completed"
  | "content_shown" // personality-engine line surfaced (rotation-quality signal)
  | "delivery_saved_metric" // intended-delivery → cooked conversion metric
  | "scan_from_home";

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  props?: Record<string, string | number | boolean>;
  ts: number;
}



// ── Session/history ─────────────────────────────────────────
export interface MealHistoryEntry {
  id: string;
  recipeId: string;
  recipeName: string;
  cookedAt: number;
  servings: number;
  proteinG: number;
  calories: number;
  cost: number;
  deliveryCompareCost: number;
  /**
   * Whether the stored protein/kcal totals covered every ingredient. Absent on
   * rows written before this marker existed — unknown, never "complete".
   */
  nutritionComplete?: boolean;
  /**
   * Whether the stored cost covered every ingredient. Absent means unknown: a
   * saving derived from such a row must not be presented as complete.
   */
  costComplete?: boolean;
}
export interface WeeklyProgress {
  meals: number;
  saved: number;
  protein: number;
  streak: number;
}

// ── Canonical food identity (Phase 1B.1) ─────────────────────
export interface CanonicalFood {
  /** Existing ingredient id this canonical food wraps. */
  ingredientId: string;
  /** Display name for the canonical food, English. */
  displayName: string;
  /** Primary search name, normalized for alias matching. */
  normalizedName: string;
  category: IngredientCategory;
  /** Status for future catalog maintenance; active during Phase 1B.1. */
  status: CanonicalFoodStatus;
  /** Supported alternative names. May be empty for a canonical-only food. */
  aliases: Alias[];
}

export type CanonicalFoodStatus = "active";
export interface Alias {
  /** Alias text, stored verbatim. */
  text: string;
  /** Normalized alias text used for matching. */
  normalized: string;
  /** Whether this alias is a Telugu regional name. */
  telugu?: true;
  /** Optional language/script metadata for future localization concerns. */
  language?: string;
  /** Optional region metadata. Absent means not regionally scoped. */
  region?: string;
}

/** Canonical resolution outcome. */
export type CanonicalResolution =
  | { outcome: "resolved"; food: CanonicalFood; matchedAlias?: string }
  | { outcome: "ambiguous"; candidates: CanonicalFood[]; matchedAlias?: string }
  | { outcome: "not_found" }
  | { outcome: "invalid_input" };

/** Alias registration used by identity-map builders. */
export interface AliasRegistration {
  ingredientId: string;
  alias: string;
}
