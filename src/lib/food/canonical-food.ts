/**
 * RUCHI — Phase 1B.1 canonical food identity module.
 *
 * This module provides:
 *  - Canonical food record types (wrapping existing ingredient IDs).
 *  - Deterministic alias normalization using one shared `normalizeCanonicalTerm`.
 *  - Exact normalized matching (no fuzzy/stemming/transliteration).
 *  - Resolution outcomes: resolved / ambiguous / not_found / invalid_input.
 *  - Explicit Telugu/language/region metadata for future localization.
 *
 * Key design decisions (per Phase 1B.1 approved plan):
 *  - Existing ingredient IDs are the canonical IDs. This layer does not
 *    create a duplicate food universe.
 *  - Alias resolution is exact, deterministic, case-insensitive, NFC-normalized,
 *    whitespace-collapsed. No fuzzy matching means no false merges.
 *  - Ambiguous aliases return the candidate list rather than silently picking one.
 *  - Telugu names are supported only when explicitly defined in data.
 *  - Empty/whitespace-only alias text is rejected.
 *  - No changes to nutrition, unit conversion, recipes, or UI.
 */

import type { Alias, CanonicalFood, CanonicalResolution, Ingredient } from "@/lib/types";
import { normalizeCanonicalTerm } from "@/lib/data/ingredients";
import { INGREDIENTS } from "@/lib/data/ingredients";

/**
 * Build a canonical food record that wraps an existing ingredient.
 *
 * The `ingredientId` is the existing catalog id. The `displayName` and
 * `normalizedName` are derived from the ingredient. Aliases start empty
 * and are populated by the identity-map registration process.
 */
export function makeCanonicalFood(ingredient: Ingredient): CanonicalFood {
  const normalizedName = normalizeCanonicalTerm(ingredient.id);

  if (!normalizedName) {
    throw new Error(`Cannot create canonical food: ingredient ${ingredient.id} has no valid id string`);
  }

  return {
    ingredientId: ingredient.id,
    displayName: ingredient.name,
    normalizedName,
    category: ingredient.category,
    status: "active",
    aliases: [],
  };
}

/**
 * Build a canonical alias used for deterministic matching.
 *
 * `text` is stored verbatim. `normalized` is the result of
 * `normalizeCanonicalTerm(text)` — the same function used by the catalog
 * search and the identity-map resolution. This ensures a single source of
 * truth for matching across the entire codebase.
 *
 * Language/region metadata are optional. They are informational only;
 * matching is always based on the normalized text.
 */
export function makeAlias(text: string, options?: { telugu?: true; language?: string; region?: string }): Alias {
  if (!normalizeCanonicalTerm(text)) {
    throw new Error(`Cannot create alias from empty/whitespace-only text: "${text}"`);
  }

  return {
    text,
    normalized: normalizeCanonicalTerm(text),
    ...(options?.telugu ? { telugu: true } : {}),
    ...(options?.language != null ? { language: options.language } : {}),
    ...(options?.region != null ? { region: options.region } : {}),
  };
}

/**
 * Resolve a search term / alias against the existing ingredient catalog.
 *
 * Performs exact normalized matching. Returns one of four outcomes:
 *   - resolved: exactly one ingredient matches; returns the CanonicalFood.
 *   - ambiguous: multiple distinct ingredients match; returns the candidate list.
 *   - not_found: no ingredient matches the normalized term.
 *   - invalid_input: the term is empty, whitespace-only, or not a string.
 *
 * Matching is deterministic: NFC normalization, lowercasing, and whitespace
 * collapse. No stemming, no transliteration, no fuzzy matching.
 *
 * @param term The user-entered name or search term.
 * @returns A canonical resolution outcome.
 */
export function resolveCanonicalTerm(term: string): CanonicalResolution {
  if (typeof term !== "string" || !term.trim()) {
    return { outcome: "invalid_input" };
  }

  const searchNorm = normalizeCanonicalTerm(term);

  // Collect all ingredients that match the normalized search term
  // against either their id or any of their aliases.
  const matches: Ingredient[] = [];

  for (const ingredient of INGREDIENTS) {
    // Check against the ingredient's own id.
    if (normalizeCanonicalTerm(ingredient.id) === searchNorm) {
      matches.push(ingredient);
      continue; // no need to check aliases; already matched by id
    }

    // Check against each alias.
    for (const alias of ingredient.aliases) {
      if (normalizeCanonicalTerm(alias) === searchNorm) {
        matches.push(ingredient);
        break; // avoid duplicate push for same ingredient
      }
    }
  }

  // Remove duplicates (same ingredient may have multiple matching aliases).
  const uniqueMatches: Ingredient[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      uniqueMatches.push(m);
    }
  }

  if (uniqueMatches.length === 0) {
    return { outcome: "not_found" };
  }
  if (uniqueMatches.length === 1) {
    const ing = uniqueMatches[0]!;
    return {
      outcome: "resolved",
      food: {
        ingredientId: ing.id,
        displayName: ing.name,
        normalizedName: normalizeCanonicalTerm(ing.id),
        category: ing.category,
        status: "active",
        aliases: [],
      } as CanonicalFood,
    };
  }

  // Multiple distinct ingredients match → ambiguous.
  return {
    outcome: "ambiguous",
    candidates: uniqueMatches.map((ing) => ({
      ingredientId: ing.id,
      displayName: ing.name,
      normalizedName: normalizeCanonicalTerm(ing.id),
      category: ing.category,
      status: "active",
      aliases: [] as Alias[],
    })),
  };
}

/**
 * Resolve a search term against a provided ingredient catalog.
 *
 * This is the canonical resolution entry point used by the identity map
 * and any downstream components. It performs exact normalized matching
 * against every ingredient's id and its registered aliases.
 *
 * @param term The user-entered name or search term.
 * @param catalog An array of Ingredient records to search against.
 * @returns A canonical resolution outcome.
 */
/** Register a new alias record for an existing ingredient id. */
export function registerAlias(
  ingredientId: string,
  aliasText: string,
): { alias: Alias; ingredientId: string } | null {
  const ingredient = INGREDIENTS.find((ing) => ing.id === ingredientId);
  if (!ingredient) return null;
  try {
    return { alias: makeAlias(aliasText), ingredientId };
  } catch {
    return null;
  }
}

/** Check whether a given ingredient ID is valid (exists in the catalog). */
export function isValidIngredientId(id: string): boolean {
  return INGREDIENTS.some((ing) => ing.id === id);
}

export function resolveAgainstCatalog(
  term: string,
  catalog: Ingredient[],
): CanonicalResolution {
  if (typeof term !== "string" || !term.trim()) {
    return { outcome: "invalid_input" };
  }

  const searchNorm = normalizeCanonicalTerm(term);

  // Collect all ingredients that match the normalized search term
  // against either their id or any of their aliases.
  const matches: Ingredient[] = [];

  for (const ingredient of catalog) {
    // Check against the ingredient's own id.
    if (normalizeCanonicalTerm(ingredient.id) === searchNorm) {
      matches.push(ingredient);
      continue; // no need to check aliases; already matched by id
    }

    // Check against each alias.
    for (const alias of ingredient.aliases) {
      if (normalizeCanonicalTerm(alias) === searchNorm) {
        matches.push(ingredient);
        break; // avoid duplicate push for same ingredient
      }
    }
  }

  // Remove duplicates (same ingredient may have multiple matching aliases).
  const uniqueMatches: Ingredient[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      uniqueMatches.push(m);
    }
  }

  if (uniqueMatches.length === 0) {
    return { outcome: "not_found" };
  }
  if (uniqueMatches.length === 1) {
    const ing = uniqueMatches[0]!;
    return {
      outcome: "resolved",
      food: {
        ingredientId: ing.id,
        displayName: ing.name,
        normalizedName: normalizeCanonicalTerm(ing.id),
        category: ing.category,
        status: "active",
        aliases: [],
      } as CanonicalFood,
    };
  }

  // Multiple distinct ingredients match → ambiguous.
  return {
    outcome: "ambiguous",
    candidates: uniqueMatches.map((ing) => ({
      ingredientId: ing.id,
      displayName: ing.name,
      normalizedName: normalizeCanonicalTerm(ing.id),
      category: ing.category,
      status: "active",
      aliases: [] as Alias[],
    })),
  };
}