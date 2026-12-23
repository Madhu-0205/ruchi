// ─────────────────────────────────────────────────────────────
// RUCHI — quantity formatting
// ─────────────────────────────────────────────────────────────
// Beginners don't think in 0.5. They think "½ medium onion".

import { resolveMeasurement } from "@/lib/food/measurement-resolver";
import type { MeasurementUnit, MissingEvidenceKind } from "@/lib/food/measurement-types";
import type { Ingredient, RecipeIngredient, Unit } from "@/lib/types";

const FRACTIONS: [number, string][] = [
  [0.25, "¼"],
  [0.33, "⅓"],
  [0.5, "½"],
  [0.66, "⅔"],
  [0.75, "¾"],
];

export function formatNumber(n: number): string {
  const rounded = Math.round(n * 4) / 4; // snap to quarter
  // A real but tiny quantity must never print as "0". Show two decimals
  // instead (e.g. 0.05 g), because zero says "none" to a cook.
  if (n > 0 && rounded === 0) return String(Math.round(n * 100) / 100);
  // only snap when the snap is honest: printing 2½ for 2.4 would confuse
  if (Math.abs(rounded - n) > 0.1) return String(Math.round(n * 10) / 10);
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  if (frac < 0.125) return String(whole);
  for (const [v, sym] of FRACTIONS) {
    if (Math.abs(frac - v) < 0.08) return whole > 0 ? `${whole}${sym}` : sym;
  }
  return String(Math.round(n * 10) / 10);
}

const UNIT_LABEL: Record<Unit, string> = {
  count: "",
  g: "g",
  ml: "ml",
  tbsp: "tbsp",
  tsp: "tsp",
  cup: "cup",
  clove: "clove",
  packet: "packet",
};

export function unitLabel(u: Unit, qty: number): string {
  if (u === "clove") return qty === 1 ? "clove" : "cloves";
  if (u === "cup") return qty === 1 ? "cup" : "cups";
  if (u === "packet") return qty === 1 ? "packet" : "packets";
  return UNIT_LABEL[u];
}

/**
 * Format a recipe ingredient for a given serving count, e.g.
 * "2 Eggs", "100 g Paneer", "½ medium Onion", "1½ tbsp Oil".
 */
export const BASELINE_SERVINGS = 2;

/**
 * The ONE serving multiplier for this recipe line. Display, nutrition and
 * cost all use this function, so a quantity shown on screen is the quantity
 * used in the calculation.
 *
 * Scalable ingredients follow servings exactly. Non-scalable ingredients
 * (oil, spices, leavening) scale down proportionally below the baseline and
 * are capped at 1.5× above two servings. The cap is a documented batch rule:
 * at four servings it deliberately adds less seasoning than a direct 2×
 * multiplication. Every displayed quantity and every nutrition/cost
 * calculation uses this same factor.
 */
export function servingFactor(
  ri: RecipeIngredient,
  servings: number,
  baselineServings: number = BASELINE_SERVINGS,
): number {
  const baseline = Math.max(1, Number.isFinite(baselineServings) ? baselineServings : BASELINE_SERVINGS);
  const safeServings = Math.max(1, Number.isFinite(servings) ? servings : baseline);
  if (ri.scalable) return safeServings / baseline;
  if (safeServings <= baseline) return safeServings / baseline;
  return 1.5;
}

/**
 * The single numeric quantity for a recipe line. Spoon measures are snapped to
 * quarter-spoons because that is what the UI prints and what a cook can
 * measure; nutrition and cost must use that same number, not a hidden more
 * precise one.
 */
export function scaledQuantity(
  ri: RecipeIngredient,
  servings: number,
  baselineServings: number = BASELINE_SERVINGS,
): number {
  const qty = ri.qty * servingFactor(ri, servings, baselineServings);
  // A whole egg cannot be split: the list and the step both name whole eggs,
  // so 3 eggs over two servings reads "2 eggs" for one serving, not "1½".
  if (ri.unit === "count" && ri.ingredientId === "egg") {
    return Math.ceil(qty - 1e-9);
  }
  if (ri.unit === "tsp" || ri.unit === "tbsp") {
    return Math.round(qty * 4) / 4;
  }
  return qty;
}

export function formatQuantity(
  ri: RecipeIngredient,
  servings: number,
  ing?: Ingredient,
  baselineServings: number = BASELINE_SERVINGS,
): string {
  const qty = scaledQuantity(ri, servings, baselineServings);

  if (ri.unit === "count" && ing?.avgPieceG) {
    // count-based produce: "½ medium Onion"
    const whole = Math.floor(qty);
    const frac = qty - whole;
    const fracSym =
      FRACTIONS.find(([v]) => Math.abs(frac - v) < 0.08)?.[1] ?? "";
    const size = ing.avgPieceG >= 110 ? "medium" : "small";
    const num = whole > 0 ? `${whole}${fracSym}` : fracSym;
    if (ing.id === "egg") return num || "1";
    return `${num} ${size}`;
  }
  if (ri.unit === "count") return formatNumber(qty);
  // Spoon measures only exist in ¼-steps in a real kitchen — always snap.
  // "0.4 tsp turmeric" is machine talk; "½ tsp" is what a cookbook prints.
  if (ri.unit === "tsp" || ri.unit === "tbsp") {
    return `${formatNumber(Math.round(qty * 4) / 4)} ${UNIT_LABEL[ri.unit]}`;
  }
  return `${formatNumber(qty)} ${UNIT_LABEL[ri.unit]}`;
}

export interface GramResolution {
  /** null means the line cannot be converted safely; never guess 1 g. */
  grams: number | null;
  source?: string;
  reason?: string;
  /** Structured cause, so the UI can name the real missing input. */
  reasonKind?: MissingEvidenceKind;
}

/**
 * Resolve a recipe line to edible grams. Countable foods require explicit
 * piece mass (verified, or legacy catalog value); unknowns return null and
 * bubble up as an incomplete nutrition estimate.
 *
 * Volume is NEVER converted to mass here without ingredient evidence. A
 * teaspoon is 5 ml and a tablespoon is 15 ml as VESSEL definitions; how many
 * grams that is depends on the ingredient's density. Without a sourced
 * density the line is unresolved — never 5 g, 15 g, 200 g or 100 g by
 * convention.
 *
 * `explicitGrams` is the user-entered weight escape hatch. When supplied it
 * wins over the catalog conversion and is assumed to be the final edible
 * weight for the scaled line.
 */
export function resolveGrams(
  ri: RecipeIngredient,
  servings: number,
  ing: Ingredient,
  explicitGrams?: number,
  baselineServings: number = BASELINE_SERVINGS,
): GramResolution {
  const qty = scaledQuantity(ri, servings, baselineServings);

  if (explicitGrams !== undefined) {
    if (!Number.isFinite(explicitGrams) || explicitGrams <= 0) {
      return { grams: null, reason: "User-entered weight must be greater than zero." };
    }
    return { grams: explicitGrams, source: "user-entered weight" };
  }

  // ONE conversion engine: delegate to the authoritative measurement resolver
  // (src/lib/food/measurement-resolver.ts). Metric mass is exact; volume needs
  // a catalogued density; count/clove/packet need a catalogued piece mass.
  // This function contributes no factor of its own, so a new evidence source
  // (a density, a piece weight) immediately applies everywhere.
  const measurementUnit: MeasurementUnit = ri.unit === "count" ? "piece" : ri.unit;
  const result = resolveMeasurement({
    quantity: qty,
    unit: measurementUnit,
    ingredientId: ing.id,
  });
  if (result.grams === null || result.grams === undefined) {
    return {
      grams: null,
      reason: result.reason ?? `No measurement evidence for ${ing.name} (${ing.id}).`,
      ...(result.reasonKind ? { reasonKind: result.reasonKind } : {}),
    };
  }
  return { grams: result.grams, source: result.source };
}

export function quantityForGrams(
  ri: RecipeIngredient,
  servings: number,
  ing: Ingredient,
  explicitGrams?: number,
  baselineServings: number = BASELINE_SERVINGS,
): number | null {
  return resolveGrams(ri, servings, ing, explicitGrams, baselineServings).grams;
}

export function scaleForServings(
  ri: RecipeIngredient,
  servings: number,
  baselineServings: number = BASELINE_SERVINGS,
): number {
  return Math.round(scaledQuantity(ri, servings, baselineServings) * 100) / 100;
}

// ── Step-text scaling ───────────────────────────────────────
// Recipe steps are written for the 2-serving baseline. When the user picks
// a different serving count we scale the quantity mentions inside the text
// itself — beginners should never do portion math. Only quantity units and
// countable foods scale; times, temperatures and ratios never do.

const FRACTION_VALUES: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
};

function parseQty(raw: string): number {
  if (FRACTION_VALUES[raw] !== undefined) return FRACTION_VALUES[raw];
  const m = raw.match(/^(\d+)([¼½¾⅓⅔])?$/);
  if (m) {
    const whole = parseInt(m[1] ?? "0", 10);
    const frac = m[2] ? (FRACTION_VALUES[m[2]] ?? 0) : 0;
    return whole + frac;
  }
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : NaN;
}

// quantity units + countable foods, written as singular stems (plurals are
// consumed by the (?:es|s)? group so "1 tomato" scales too);
// "minutes", "seconds", "°C", "cm", "1:2" never match
const QTY_PATTERN =
  /(\d+(?:\.\d+)?|[¼½¾⅓⅔]|\d+[¼½¾⅓⅔])\s?(g|ml|tbsp|tsp|cup|clove|egg|onion|tomato|green\s?chili|chili|chilli|carrot|potato|capsicum|slice)(?:es|s)?\b/g;

/**
 * Countable foods written with a prep word between the number and the food
 * ("2 chopped tomatoes", "1 sliced onion", "8 curry leaves", "2 bananas").
 * The second group is the food word the factor lookup and the plural rule
 * use; the middle group is the prep/measure word(s) kept verbatim. Times,
 * temperatures, lengths and ratios never match: their words are not in the
 * food list, and the food word must follow the number directly (allowing
 * only prep words in between). "2 more minutes" and "4 whistles" stay put
 * because "more"/"whistles" are not followed by a food word.
 */
const COUNT_WORDS = new Set([
  "egg",
  "onion",
  "tomato",
  "green chili",
  "chili",
  "chilli",
  "carrot",
  "potato",
  "capsicum",
  "slice",
  "curry leaf",
  "banana",
  "lemon",
  "lime",
  "bread",
  "paratha",
  "ball",
]);

function pluralizedFood(word: string): string {
  if (/(tomato|potato|chili|chilli)$/.test(word)) return `${word}es`;
  if (/leaf$/.test(word)) return word.replace(/leaf$/, "leaves");
  if (/(egg|onion|carrot|capsicum|cup|clove|slice|banana|lemon|lime|bread|paratha|ball)$/.test(word))
    return `${word}s`;
  return word;
}

/** Rewrite quantity mentions with a factor supplied per matched unit word. */
function scaleWithFactor(text: string, factorFor: (word: string) => number): string {
  const out = text.replace(QTY_PATTERN, (match, numRaw: string, unit: string) => {
    const qty = parseQty(numRaw);
    if (!Number.isFinite(qty)) return match;
    const word = unit.toLowerCase().replace(/\s+/g, " ");
    const factor = factorFor(word);
    if (factor === 1) return match;
    let scaled = qty * factor;
    // Whole eggs: a cook cracks whole eggs, never 1½ of one.
    if (word === "egg") scaled = Math.ceil(scaled - 1e-9);
    // Spoon measures live in quarter-spoons, exactly like the ingredient list.
    if (word === "tsp" || word === "tbsp") scaled = Math.round(scaled * 4) / 4;
    // Never turn a real quantity into a printed zero.
    if (scaled <= 0) return match;
    const formatted = formatNumber(scaled);
    if (scaled === 1) return `${formatted} ${unit}`; // "2 tomatoes" → "1 tomato"
    let u = unit;
    if (/(tomato|potato|chili|chilli)$/.test(u)) u = `${u}es`;
    else if (/(egg|onion|carrot|capsicum|cup|clove|slice)$/.test(u)) u = `${u}s`;
    return `${formatted} ${u}`;
  });
  return scaleCountPhrasesOnce(out, text, factorFor);
}

/**
 * Scale prep-word mentions ("2 chopped tomatoes", "8 curry leaves",
 * "2 bananas") from the ORIGINAL text. The plain quantity pass already
 * handled direct mentions ("2 eggs"); this pass only handles mentions the
 * plain pass could not see: a prep word between number and food, or a food
 * word outside the plain pattern. Matches are located in the original
 * text, then applied to the already-scaled output by span, so nothing is
 * scaled twice and span drift from the first pass cannot misalign them.
 */
function scaleCountPhrasesOnce(
  scaledOut: string,
  original: string,
  factorFor: (word: string) => number,
): string {
  const phrase =
    /(\d+(?:\.\d+)?|[¼½¾⅓⅔]|\d+[¼½¾⅓⅔])(\s+(?:chopped|sliced|cubed|grated|diced|julienned|minced|finely\s+chopped|slit|boiled|crumbled|torn|halved)\s+|\s+|\s*(?:whole\s+)?)(egg|onion|tomato|green\s?chili|chili|chilli|carrot|potato|capsicum|slice|curry\s+leaf|curry\s+leaves|banana|lemon|lime|bread|paratha|ball|pea|peas)(?:es|s)?\b/gi;
  const QTY_WORDS = new Set(["egg","onion","tomato","green chili","chili","chilli","carrot","potato","capsicum","slice"]);
  type Hit = { start: number; end: number; numRaw: string; mid: string; food: string; key: string };
  const hits: Hit[] = [];
  for (const m of original.matchAll(phrase)) {
    const numRaw = m[1]!;
    const mid = m[2] ?? "";
    const food = m[3]!;
    const key = food.toLowerCase().replace(/\s+/g, " ").replace(/leaves$/, "leaf");
    if (!COUNT_WORDS.has(key)) continue;
    const prepWord = /chopped|sliced|cubed|grated|diced|julienned|minced|slit|boiled|crumbled|torn|halved|whole/.test(mid);
    if (!prepWord && QTY_WORDS.has(key)) continue; // plain pass already did it
    hits.push({ start: m.index!, end: m.index! + m[0]!.length, numRaw, mid, food, key });
  }
  if (hits.length === 0) return scaledOut;
  // Rebuild: walk the original, emit scaled/plain text in order. The plain
  // pass result and the original differ only inside quantity spans, so map
  // each plain mention by re-running it on the in-between segments.
  let result = "";
  let cursor = 0;
  for (const h of hits) {
    result += scalePlainMentions(original.slice(cursor, h.start), factorFor);
    const qty = parseQty(h.numRaw);
    const factor = factorFor(h.key);
    if (!Number.isFinite(qty) || factor === 1 || qty * factor <= 0) {
      result += original.slice(h.start, h.end);
    } else {
      const scaled = qty * factor;
      const formatted = formatNumber(Math.ceil(scaled - 1e-9));
      const foodOut = scaled <= 1 ? h.food : pluralizedFood(h.food);
      result += `${formatted}${h.mid}${foodOut}`;
    }
    cursor = h.end;
  }
  result += scalePlainMentions(original.slice(cursor), factorFor);
  return result;
}

function scalePlainMentions(text: string, factorFor: (word: string) => number): string {
  return text.replace(QTY_PATTERN, (match, numRaw: string, unit: string) => {
    const qty = parseQty(numRaw);
    if (!Number.isFinite(qty)) return match;
    const word = unit.toLowerCase().replace(/\s+/g, " ");
    const factor = factorFor(word);
    if (factor === 1) return match;
    let scaled = qty * factor;
    if (word === "egg") scaled = Math.ceil(scaled - 1e-9);
    if (word === "tsp" || word === "tbsp") scaled = Math.round(scaled * 4) / 4;
    if (scaled <= 0) return match;
    const formatted = formatNumber(scaled);
    if (scaled === 1) return `${formatted} ${unit}`;
    let u = unit;
    if (/(tomato|potato|chili|chilli)$/.test(u)) u = `${u}es`;
    else if (/(egg|onion|carrot|capsicum|cup|clove|slice)$/.test(u)) u = `${u}s`;
    return `${formatted} ${u}`;
  });
}

export function scaleStepText(text: string, factor: number): string {
  if (factor === 1) return text;
  return scaleWithFactor(text, () => factor);
}

/**
 * Scale the quantities inside a recipe step with the SAME per-line rule the
 * ingredient list uses. Non-scalable lines (oil, spices) are capped at 1.5×
 * above two servings, so the prose can never say "3 tbsp oil" while the list
 * says "2¼ tbsp". Where a unit maps to more than one line, the smaller factor
 * wins, so the step never overstates a capped ingredient.
 */
export function scaleStepTextForRecipe(
  text: string,
  recipe: { ingredients: RecipeIngredient[]; servings?: number },
  servings: number,
): string {
  const baseline = Math.max(1, recipe.servings ?? BASELINE_SERVINGS);
  const factors = new Map<string, number>();
  for (const line of recipe.ingredients) {
    const key = line.unit === "count" ? "count" : line.unit;
    const factor = servingFactor(line, servings, baseline);
    const previous = factors.get(key);
    factors.set(key, previous === undefined ? factor : Math.min(previous, factor));
  }
  const waterLine = recipe.ingredients.find((line) => line.ingredientId === "water");
  return scaleWithFactor(text, (word) => {
    if (COUNT_WORDS.has(word)) return factors.get("count") ?? 1;
    // Cups in prose are the water line. Use that line's own factor: the
    // smallest millilitre factor can be a capped frying-oil line (1.5×), and
    // it must not cap the cooking water the list scales to twice the amount.
    if (word === "cup") {
      if (waterLine) return servingFactor(waterLine, servings, baseline);
      return factors.get("ml") ?? factors.get("cup") ?? 1;
    }
    if (word === "ml") return factors.get("ml") ?? factors.get("cup") ?? 1;
    return factors.get(word) ?? 1;
  });
}
