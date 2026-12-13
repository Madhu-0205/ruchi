// ─────────────────────────────────────────────────────────────
// RUCHI — natural language ingredient input
// ─────────────────────────────────────────────────────────────
// "I have eggs, 3 tomatoes, some paneer and rice" → catalog ids.
// Powers the text fallback when vision is unavailable, and the
// free-text "add" field. Deterministic, no AI required.
//
// IDENTITY LIVES IN ONE PLACE: this module tokenises free text and decides
// which spans are ingredient names, but the final canonical decision is
// delegated to `resolveCanonicalTerm` (src/lib/food/canonical-food.ts). It
// must never grow a second alias table of its own.

import { INGREDIENTS, findIngredient, normalizeCanonicalTerm } from "@/lib/data/ingredients";
import { resolveCanonicalTerm } from "@/lib/food/canonical-food";
import type { Ingredient } from "@/lib/types";

export interface ParsedMention {
  ingredient: Ingredient;
  raw: string; // the matched text
  estimatedQty?: string; // "3", "some", "~200 g" when a quantity word adjoined
}

// One normaliser for the whole application (NFC, lowercase, punctuation as
// separator, whitespace collapsed). Digits are preserved for quantities.
const normalize = normalizeCanonicalTerm;

/** Resolve ONE raw ingredient name to its canonical catalog id. */
export function resolveIngredientId(name: string): string | undefined {
  return matchToken(name)?.id;
}

function ingredientFor(term: string): Ingredient | undefined {
  const resolution = resolveCanonicalTerm(term);
  return resolution.outcome === "resolved"
    ? findIngredient(resolution.food.ingredientId)
    : undefined;
}

/**
 * English singular forms of a term. This is the ONLY non-exact step allowed,
 * it is deterministic, and an ambiguous result is never guessed.
 */
function pluralVariants(term: string): string[] {
  const variants: string[] = [];
  if (term.endsWith("es")) variants.push(term.slice(0, -2));
  if (term.endsWith("s")) variants.push(term.slice(0, -1));
  return variants;
}

/** Match a raw token span through the authoritative canonical resolver. */
function matchToken(span: string): Ingredient | undefined {
  const s = normalize(span);
  if (!s) return undefined;
  const exact = ingredientFor(s);
  if (exact) return exact;
  for (const variant of pluralVariants(s)) {
    const resolved = ingredientFor(variant);
    if (resolved) return resolved;
  }
  return undefined;
}

/** Escape a normalised alias for a Unicode-aware literal regex. */
function escapeLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parse free text into catalog mentions. Finds EVERY ingredient mentioned —
 * "I have 4 eggs, some paneer, 2 tomatoes, onion and rice" → all five.
 * Longest alias wins ("spring onion" beats "onion"), matched spans are
 * masked so one word can't serve two ingredients. Unknown words are
 * ignored — the UI asks the user to confirm the list, so a miss is safe.
 */
export function parseIngredientText(text: string): ParsedMention[] {
  const clean = normalize(text);
  if (!clean) return [];

  // Build every (alias → position) candidate across the whole text.
  interface Cand {
    ing: Ingredient;
    alias: string;
    start: number;
    end: number;
  }
  const cands: Cand[] = [];
  for (const ing of INGREDIENTS) {
    const names = new Set([ing.name, ing.id, ...ing.aliases].map((n) => normalize(n)));
    // simple English plurals so "tomatoes"/"eggs"/"onions" match their alias
    for (const a of [...names]) {
      if (!a || a.endsWith("s")) continue;
      names.add(`${a}s`);
      if (/(s|x|z|ch|sh)$/.test(a)) names.add(`${a}es`);
      if (/o$/.test(a)) names.add(`${a}es`); // tomatoes, potatoes
    }
    for (const alias of names) {
      if (!alias) continue;
      // Unicode word boundaries: Telugu (and other scripts) are matched by
      // letter class, not by an ASCII-only range.
      const re = new RegExp(
        `(?<![\\p{L}\\p{N}])${escapeLiteral(alias)}(?![\\p{L}\\p{N}])`,
        "gu",
      );
      let m: RegExpExecArray | null;
      while ((m = re.exec(clean)) !== null) {
        cands.push({ ing, alias, start: m.index, end: m.index + alias.length });
      }
    }
  }

  // Longest alias first, then earliest position; drop overlapping hits.
  cands.sort((a, b) => b.alias.length - a.alias.length || a.start - b.start);
  const accepted: Cand[] = [];
  for (const c of cands) {
    if (accepted.some((a) => c.start < a.end && a.start < c.end)) continue;
    accepted.push(c);
  }
  accepted.sort((a, b) => a.start - b.start);

  const out: ParsedMention[] = [];
  const seen = new Set<string>();
  for (const c of accepted) {
    if (seen.has(c.ing.id)) continue;
    seen.add(c.ing.id);
    // quantity words just before the match: "4 eggs", "some paneer",
    // "3 cloves garlic", "half a lemon"
    const before = clean.slice(Math.max(0, c.start - 18), c.start).trim();
    const numMatch =
      before.match(/(\d+)\s+(?:cloves?|pieces?|slices?)\s*$/) ?? before.match(/(\d+)\s*$/);
    const vagueMatch = before.match(/\b(some|few|lots|plenty|half)\b(?:\s+(?:of|a|an|the)\s*)*$/);
    let estimatedQty: string | undefined;
    if (numMatch?.[1]) estimatedQty = numMatch[1];
    else if (vagueMatch?.[1] === "half") estimatedQty = "½";
    else if (vagueMatch?.[1]) estimatedQty = "some";
    out.push({ ingredient: c.ing, raw: c.alias, estimatedQty });
  }
  return out;
}

/** Suggest catalog ids for a free-text query (used by the add-row). */
export function bestMatch(query: string): Ingredient | undefined {
  const parsed = parseIngredientText(query);
  return parsed[0]?.ingredient ?? matchToken(query);
}
