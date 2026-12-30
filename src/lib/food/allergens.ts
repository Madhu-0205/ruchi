/**
 * RUCHI — Phase B0 allergen model.
 *
 * One explicit, conservative classification per canonical ingredient id.
 * Nothing here is inferred from a name at runtime: a human assigned every
 * value, and the reason is recorded for the entries where judgement was needed.
 *
 * Fail-closed rule: an ingredient id with no entry is UNKNOWN, not safe.
 * `assessRecipeAllergens` reports it, and the recommendation policy excludes
 * recipes that contain it whenever the user has any allergy selected.
 *
 * This module never touches nutrition, measurement or recipe quantities.
 */

import type { AllergyPreferenceStatus, Recipe } from "@/lib/types";

/** Allergen vocabulary. Deliberately small and label-oriented. */
export const ALLERGENS = [
  { id: "milk", label: "Milk & dairy" },
  { id: "egg", label: "Egg" },
  { id: "wheat", label: "Wheat / gluten" },
  { id: "peanut", label: "Peanut" },
  { id: "tree_nut", label: "Tree nuts" },
  { id: "sesame", label: "Sesame" },
  { id: "soy", label: "Soy" },
  { id: "fish", label: "Fish" },
  { id: "shellfish", label: "Shellfish / prawn" },
  { id: "mustard", label: "Mustard" },
] as const;

export type AllergenId = (typeof ALLERGENS)[number]["id"];

const ALLERGEN_IDS: ReadonlySet<string> = new Set(ALLERGENS.map((a) => a.id));

/** The authoritative supported allergen identifier set. */
export const SUPPORTED_ALLERGEN_IDS: ReadonlySet<string> = ALLERGEN_IDS;

/** Narrow untrusted strings (storage, sync payloads) to known allergen ids. */
export function isAllergenId(value: string): value is AllergenId {
  return ALLERGEN_IDS.has(value);
}

/**
 * No alias table is defined. Old ids, misspellings, case variants and
 * synonyms are NOT converted: an exact canonical id is the only accepted
 * form. Converting a string into a different allergen would be a silent
 * safety decision, so the user is asked to review instead.
 */
export interface AllergySelectionInspection {
  status: "confirmed" | "unrecognized";
  known: AllergenId[];
  /** Raw identifiers we could not validate. Never discarded. */
  unknown: string[];
}

/**
 * Validate a stored allergy selection without rewriting it.
 *
 * "confirmed" means every value is a supported canonical id (including the
 * empty list). Any other shape is "unrecognized" and must suppress
 * personalized food recommendations until the user reviews it.
 */
export function inspectAllergySelection(values: unknown): AllergySelectionInspection {
  if (!Array.isArray(values)) {
    return { status: "unrecognized", known: [], unknown: [] };
  }
  const known: AllergenId[] = [];
  const unknown: string[] = [];
  for (const value of values) {
    if (typeof value === "string" && isAllergenId(value)) known.push(value);
    else unknown.push(typeof value === "string" ? value : String(value));
  }
  return {
    status: unknown.length > 0 ? "unrecognized" : "confirmed",
    known,
    unknown,
  };
}

export function allergenLabel(id: AllergenId): string {
  return ALLERGENS.find((a) => a.id === id)?.label ?? id;
}

/**
 * Derive the user-facing allergy state without mutating storage.
 *
 * - unknown identifiers always force `unrecognized`
 * - an explicit confirmed marker is honoured only when it matches the shape
 * - EVERYTHING else — missing, null, malformed or contradictory — is
 *   `needs_review`. Confirmation is only ever an explicit user action, so a
 *   caller that forgets the marker gets the safe state, never a free pass.
 *
 * This is deliberately fail-closed: `[ ]` alone is not proof of
 * "no allergies" any more than a populated list is proof of review.
 */
export function allergyPreferenceState(prefs: {
  allergies: unknown;
  allergyStatus?: unknown;
}): AllergyPreferenceStatus {
  const inspection = inspectAllergySelection(prefs.allergies);
  if (inspection.status === "unrecognized") return "unrecognized";
  const status = prefs.allergyStatus;
  if (status === "confirmed_none" && inspection.known.length === 0) return "confirmed_none";
  if (status === "confirmed_selection" && inspection.known.length > 0) {
    return "confirmed_selection";
  }
  // An explicit "your identifiers are unrecognized" stays unrecognized even
  // when the array now looks clean; only a real confirmation clears it.
  if (status === "unrecognized") return "unrecognized";
  return "needs_review";
}

export interface IngredientAllergenProfile {
  /** Allergens this ingredient contains. Empty = none of the ten. */
  allergens: readonly AllergenId[];
  /**
   * True when the ingredient's identity is not specific enough to decide
   * safety for ANY allergy (fail closed for every selected allergen).
   */
  unknown?: boolean;
  /**
   * Allergens for which this ingredient's identity is unknown. When the user
   * selects one of these, the ingredient is treated as UNKNOWN and fails
   * closed; for other allergies it is treated as free of them. Used for
   * generic `oil`, which could be peanut/sesame/mustard oil but is never
   * milk or egg.
   */
  unknownFor?: readonly AllergenId[];
  /** Why this classification, when it required a judgement call. */
  note?: string;
}

/**
 * Canonical ingredient id → allergen profile.
 *
 * Conservative choices worth knowing:
 *  - Coconut is classed as a tree nut (US labelling practice; EU differs).
 *  - Rava/sooji, atta, maida, bread, breadcrumbs, papdi and pani-puri shells
 *    are wheat.
 *  - Sambar powder contains mustard; soy sauce contains soy and wheat.
 *  - Generic `oil` is deliberately UNCLASSIFIED (unknown): its source is not
 *    stated in the catalog, so it cannot be promised safe for peanut, sesame
 *    or mustard allergies. Named oils (mustard-oil, coconut-oil) carry their
 *    own entries.
 *  - Meat (chicken, mutton) carries no declarable allergen; it is a diet
 *    concern, handled by the diet gate.
 */
export const INGREDIENT_ALLERGENS: Readonly<Record<string, IngredientAllergenProfile>> = {
  egg: { allergens: ["egg"] },
  paneer: { allergens: ["milk"] },
  "chicken-breast": { allergens: [] },
  curd: { allergens: ["milk"] },
  tofu: { allergens: ["soy"] },
  "soya-chunks": { allergens: ["soy"] },
  "moong-dal": { allergens: [] },
  "toor-dal": { allergens: [] },
  "urad-dal": { allergens: [] },
  "chana-dried": { allergens: [] },
  rajma: { allergens: [] },
  peanut: { allergens: ["peanut"] },
  cashew: { allergens: ["tree_nut"] },
  onion: { allergens: [] },
  tomato: { allergens: [] },
  potato: { allergens: [] },
  capsicum: { allergens: [] },
  carrot: { allergens: [] },
  "green-chili": { allergens: [] },
  peas: { allergens: [] },
  spinach: { allergens: [] },
  cabbage: { allergens: [] },
  cauliflower: { allergens: [] },
  "spring-onion": { allergens: [] },
  mushroom: { allergens: [] },
  okra: { allergens: [] },
  "curry-leaves": { allergens: [] },
  mint: { allergens: [] },
  coconut: {
    allergens: ["tree_nut"],
    note: "Coconut is classed as a tree nut per US labelling practice; EU guidance treats it separately.",
  },
  banana: { allergens: [] },
  cucumber: { allergens: [] },
  "sweet-corn": { allergens: [] },
  rice: { allergens: [] },
  rava: { allergens: ["wheat"], note: "Rava/sooji is semolina (wheat)." },
  bread: {
    allergens: ["wheat"],
    note: "Wheat declared; commercial bread may also carry milk or egg traces not represented here.",
  },
  oats: {
    allergens: [],
    note: "Oats are not wheat, but cross-contact with wheat is common in milling.",
  },
  poha: { allergens: [] },
  atta: { allergens: ["wheat"] },
  besan: { allergens: [] },
  noodles: {
    allergens: ["wheat"],
    note: "Instant-noodle cakes are wheat-based; tastemaker composition varies by brand.",
  },
  maida: { allergens: ["wheat"] },
  "corn-flour": { allergens: [] },
  "idli-batter": { allergens: [] },
  oil: {
    allergens: [],
    unknownFor: ["peanut", "sesame", "mustard"],
    note: "Unspecified oil: source identity unknown. Fails closed for peanut, sesame or mustard allergies. Never assumed safe for those; for other allergies it carries no declared allergen.",
  },
  ghee: { allergens: ["milk"] },
  butter: { allergens: ["milk"] },
  salt: { allergens: [] },
  turmeric: { allergens: [] },
  "chili-powder": { allergens: [] },
  "coriander-powder": { allergens: [] },
  "black-pepper": { allergens: [] },
  cumin: { allergens: [] },
  "mustard-seeds": { allergens: ["mustard"] },
  "garam-masala": { allergens: [] },
  cinnamon: { allergens: [] },
  "green-chutney": {
    allergens: [],
    note: "Composition is recipe-dependent; the catalog version is herb/chili based.",
  },
  "chaat-masala": { allergens: [] },
  "sambar-powder": { allergens: ["mustard"], note: "Commercial sambar powder commonly includes mustard." },
  "ginger-garlic": { allergens: [] },
  ginger: { allergens: [] },
  garlic: { allergens: [] },
  "soy-sauce": { allergens: ["soy", "wheat"], note: "Brewed soy sauce contains wheat." },
  vinegar: { allergens: [], note: "Assumed spirit vinegar; malt vinegar would contain gluten." },
  milk: { allergens: ["milk"] },
  lemon: { allergens: [] },
  "coriander-leaves": { allergens: [] },
  "bread-crumbs": { allergens: ["wheat"] },
  sugar: { allergens: [] },
  tamarind: { allergens: [] },
  tea: { allergens: [] },
  water: { allergens: [] },
  mutton: { allergens: [] },
  fish: { allergens: ["fish"] },
  prawn: { allergens: ["shellfish"] },
  cheese: { allergens: ["milk"] },
  cream: { allergens: ["milk"] },
  "coconut-milk": { allergens: ["tree_nut"], note: "Derived from coconut; see coconut note." },
  "coconut-oil": { allergens: ["tree_nut"], note: "Derived from coconut; see coconut note." },
  "rice-flour": { allergens: [] },
  sabudana: { allergens: [] },
  "moth-beans": { allergens: [] },
  brinjal: { allergens: [] },
  "poppy-seeds": { allergens: [] },
  "kasuri-methi": { allergens: [] },
  "baking-soda": { allergens: [] },
  "puffed-rice": { allergens: [] },
  "chaat-papdi": { allergens: ["wheat"], note: "Deep-fried maida crisps." },
  "nylon-sev": { allergens: [] },
  "pani-puri-shells": { allergens: ["wheat"], note: "Semolina/rava shells." },
  "tamarind-chutney": { allergens: [] },
  "mustard-oil": { allergens: ["mustard"] },
  "beans-french": { allergens: [] },
  drumstick: { allergens: [] },
  pumpkin: { allergens: [] },
  "dried-white-peas": { allergens: [] },
  "whole-green-moong": { allergens: [] },
  "moong-sprouts": { allergens: [] },
  "sprouted-black-chickpeas": { allergens: [] },
  "sprouted-moth-beans": { allergens: [] },
  "chana-dal": { allergens: [] },
  "roasted-chana-dal": { allergens: [] },
  "cooked-rice": { allergens: [] },
  "ragi-flour": { allergens: [] },
  "sesame-seeds": { allergens: ["sesame"] },
  flaxseeds: { allergens: [] },
  "pumpkin-seeds": { allergens: [] },
  "sunflower-seeds": { allergens: [] },
  almonds: { allergens: ["tree_nut"] },
  pistachios: { allergens: ["tree_nut"] },
  dates: { allergens: [] },
  raisins: { allergens: [] },
  "dry-coconut": {
    allergens: ["tree_nut"],
    note: "Dried coconut is classed as a tree nut per US labelling practice, matching the existing coconut entry.",
  },
  makhana: { allergens: [] },
  "cocoa-powder": {
    allergens: [],
    note: "Pure unsweetened cocoa has no declarable allergen; check labels for milk or soy cross-contact.",
  },
  "peanut-butter": { allergens: ["peanut"] },
  amla: { allergens: [] },
  "raw-mango": { allergens: [] },
  "napa-cabbage": { allergens: [] },
  "hung-curd": { allergens: ["milk"] },
  "whole-wheat-bread": {
    allergens: ["wheat"],
    note: "Whole-wheat bread is wheat; commercial loaves may carry milk, soy or sesame traces.",
  },
  "fruit-salt": {
    allergens: [],
    note: "ENO-style fruit salt is based on sodium bicarbonate and citric acid; check the label for the specific brand.",
  },
  "baking-powder": { allergens: [] },
  jaggery: { allergens: [] },
  "rock-salt": { allergens: [] },
  "black-salt": { allergens: [] },
  hing: {
    allergens: ["wheat"],
    note: "Compounded Indian hing commonly uses a wheat-flour carrier, so wheat is declared. Check the label for a gluten-free carrier.",
  },
  ajwain: { allergens: [] },
  "bay-leaf": { allergens: [] },
  cardamom: { allergens: [] },
  cloves: { allergens: [] },
  "coriander-seeds": { allergens: [] },
  "fenugreek-seeds": { allergens: [] },
  "dry-red-chilli": { allergens: [] },
  gochugaru: {
    allergens: [],
    note: "Pure Korean chilli flakes; some commercial blends may add wheat or soy, so check the label.",
  },
  "fennel-seeds": { allergens: [] },
  amchur: { allergens: [] },
  "goda-masala": {
    allergens: ["sesame", "wheat"],
    note: "Composite Maharashtrian masala: many traditional blends include sesame and hing, whose carrier is commonly wheat. Fails closed for both.",
  },
  "dry-ginger-powder": { allergens: [] },
  "ginger-chilli-paste": { allergens: [] },
  oregano: { allergens: [] },
  "chilli-flakes": { allergens: [] },
  "tamarind-powder": { allergens: [] },
  saffron: { allergens: [] },
  // ── Stage P3 protein expansion ────────────────────────────
  "egg-white": { allergens: ["egg"] },
  "chicken-mince": { allergens: [], note: "Meat carries no declarable allergen of the ten; diet gate handles it." },
  honey: { allergens: [] },
  "moringa-leaves": { allergens: [], note: "Fresh moringa leaves; distinct from drumstick pods." },
  walnuts: { allergens: ["tree_nut"] },
  "italian-herb-mix": {
    allergens: [],
    unknownFor: ["wheat", "milk", "soy", "sesame", "mustard"],
    note: "Dried herb blend; label required for carrier and cross-contact allergens. Fails closed for listed allergens.",
  },
  "chilli-sauce": {
    allergens: ["soy", "wheat"],
    unknownFor: ["fish", "shellfish", "sesame", "mustard"],
    note: "Provisional: bottled chilli sauce often contains soy sauce/vinegar (soy, wheat) and may contain fish extract. Label required.",
  },
  "whole-wheat-pasta": { allergens: ["wheat"], note: "Dry whole-wheat pasta; check the label if egg pasta is bought." },
  "whole-wheat-noodles": {
    allergens: ["wheat"],
    unknownFor: ["egg", "soy"],
    note: "Dry wheat noodles; check the label for egg or soy additives.",
  },
  salmon: { allergens: ["fish"] },
  "mustard-sauce": {
    allergens: ["mustard"],
    unknownFor: ["wheat", "milk", "egg"],
    note: "Prepared mustard; some brands add wheat flour, milk or egg. Label required.",
  },
  "pav-bhaji-masala": {
    allergens: [],
    unknownFor: ["wheat", "mustard", "sesame", "milk"],
    note: "Composite blend; asafoetida is often carried on wheat flour. Label required.",
  },
  "tandoori-masala": {
    allergens: [],
    unknownFor: ["wheat", "milk", "mustard", "sesame"],
    note: "Composite blend; carrier and cross-contact allergens need a label.",
  },
  "chickpeas-cooked": { allergens: [], note: "Boiled chickpeas; distinct from dried chickpeas." },
  "whey-protein": {
    allergens: ["milk"],
    unknownFor: ["soy"],
    note: "Milk-derived whey; many powders contain soy lecithin. Label required.",
  },
  "chia-seeds": { allergens: [] },
  "vanilla-extract": { allergens: [] },
  "dark-chocolate-chips": {
    allergens: ["milk", "soy"],
    unknownFor: ["tree_nut", "peanut", "wheat"],
    note: "Provisional: most chocolate chips contain milk or soy lecithin and may share lines with nuts. Label required.",
  },
  // ── Stage P7 protein collection additions ──────────────────
  "soya-granules": { allergens: ["soy"], note: "Soy protein (dry granules)." },
  "soya-boiled": { allergens: ["soy"], note: "Soy protein; prepared/boiled weight." },
  broccoli: { allergens: [] },
  quinoa: { allergens: [] },
  "rajma-cooked": { allergens: [], note: "Boiled kidney beans; distinct from dry rajma." },
  "sweet-potato": { allergens: [] },
  "peri-peri-seasoning": {
    allergens: [],
    unknownFor: ["wheat", "milk", "soy", "mustard", "sesame"],
    note: "Composite seasoning blend; carrier and cross-contact allergens need a product label.",
  },
  "paneer-low-fat": { allergens: ["milk"] },
  zucchini: { allergens: [] },
  tilapia: { allergens: ["fish"] },
  lettuce: { allergens: [] },
  "pita-bread": {
    allergens: ["wheat"],
    unknownFor: ["milk", "soy", "sesame"],
    note: "Wheat flatbread; commercial pita may carry milk, soy or sesame traces. Label required.",
  },
  "foxtail-millet": { allergens: [] },
  "skimmed-milk": { allergens: ["milk"] },
  "masoor-dal": { allergens: [] },
  "kala-chana-cooked": { allergens: [], note: "Boiled black chickpeas; distinct from kabuli chickpeas and raw sprouts." },
  "biryani-masala": {
    allergens: [],
    unknownFor: ["wheat", "milk", "soy", "mustard", "sesame"],
    note: "Composite spice blend; carrier and cross-contact allergens need a product label.",
  },
  "roasted-chana": {
    allergens: [],
    note: "Whole roasted Bengal gram; check the brand label for cross-contact allergens.",
  },
  "tomato-sauce": {
    allergens: [],
    unknownFor: ["milk", "wheat", "soy", "mustard", "sesame"],
    note: "Bottled composite tomato/pizza sauce; carrier and cross-contact allergens need a product label.",
  },
  mozzarella: { allergens: ["milk"], note: "Mozzarella cheese; distinct from processed cheese." },
  "whole-wheat-chapati": {
    allergens: ["wheat"],
    unknownFor: ["milk", "soy", "sesame"],
    note: "Whole-wheat flatbread; commercial chapati may carry milk, soy or sesame traces. Label required.",
  },
  "oat-flour": {
    allergens: [],
    note: "Oats are not wheat; cross-contact with wheat is common in milling. Check the label.",
  },
};

export function allergenProfile(ingredientId: string): IngredientAllergenProfile | undefined {
  return INGREDIENT_ALLERGENS[ingredientId];
}

export interface AllergenConflict {
  allergen: AllergenId;
  ingredientId: string;
  ingredientName: string;
}

export type AllergenStatus = "safe" | "unsafe" | "unknown";

export interface RecipeAllergenAssessment {
  status: AllergenStatus;
  /** Selected allergens actually present in the recipe (empty when safe). */
  conflicts: AllergenConflict[];
  /** Recipe ingredients with no classification — never treated as safe. */
  unknownIngredientIds: string[];
  /** Ingredients examined (all recipe lines, optional included). */
  checkedIngredients: number;
}

/**
 * Assess a recipe against the user's selected allergens.
 *
 * - No allergies selected → safe, and no catalog walk is needed.
 * - Any ingredient with no profile → `unknown`, even if other lines conflict.
 * - Otherwise `unsafe` when a selected allergen appears, else `safe`.
 *
 * Optional ingredients count: an optional paneer add-in still contains milk.
 */
export function assessRecipeAllergens(
  recipe: Pick<Recipe, "ingredients">,
  selected: readonly string[],
): RecipeAllergenAssessment {
  const selectedIds = [...new Set(selected.filter(isAllergenId))];
  if (selectedIds.length === 0) {
    return {
      status: "safe",
      conflicts: [],
      unknownIngredientIds: [],
      checkedIngredients: recipe.ingredients.length,
    };
  }
  const selectedSet = new Set<AllergenId>(selectedIds);
  const conflicts: AllergenConflict[] = [];
  const unknown: string[] = [];
  for (const line of recipe.ingredients) {
    const profile = INGREDIENT_ALLERGENS[line.ingredientId];
    const isUnknown =
      !profile ||
      profile.unknown === true ||
      (Array.isArray(profile.unknownFor) &&
        profile.unknownFor.some((a) => selectedSet.has(a)));
    if (isUnknown) {
      unknown.push(line.ingredientId);
      continue;
    }
    for (const allergen of profile.allergens) {
      if (selectedSet.has(allergen)) {
        conflicts.push({
          allergen,
          ingredientId: line.ingredientId,
          ingredientName: line.ingredientId,
        });
      }
    }
  }
  return {
    status: conflicts.length > 0 ? "unsafe" : unknown.length > 0 ? "unknown" : "safe",
    conflicts,
    unknownIngredientIds: [...new Set(unknown)].sort(),
    checkedIngredients: recipe.ingredients.length,
  };
}
