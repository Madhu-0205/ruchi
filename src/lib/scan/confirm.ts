// ─────────────────────────────────────────────────────────────
// RUCHI — scan confirmation (pure, testable)
// ─────────────────────────────────────────────────────────────
// The confirm screen is the trust boundary between an untrusted model
// response and the kitchen. These helpers enforce one rule: a row is either
// mapped to a REAL catalog id and explicitly confirmed, or it is reported as
// unresolved — never silently discarded.
//
// Pure: no DOM, no React. The screen renders from these results.

import { findIngredient } from "@/lib/data/ingredients";
import { parseIngredientText } from "@/lib/engine/parse";

export interface ConfirmItem {
  /** Stable row key. */
  key: string;
  /** Catalog id — only present when mapped to the catalog. */
  id?: string;
  /** Display name (catalog name, or the raw model name when unmapped). */
  name: string;
  quantity?: string;
  /** true → must be confirmed/corrected/removed before cooking. */
  uncertain: boolean;
}

export type ConfirmResolution =
  | { ok: true; item: ConfirmItem }
  | { ok: false; reason: "unmapped" };

/**
 * Resolve a displayed name to a canonical catalog id. Uses the same parser as
 * manual entry, so vision and text input cannot drift into two match systems.
 */
export function resolveCatalogId(name: string): string | undefined {
  return parseIngredientText(name)[0]?.ingredient.id;
}

/**
 * Confirm one row. A row with a valid catalog id is accepted as-is; an
 * unmapped row is re-parsed by name. If the name cannot be mapped, the row is
 * NOT confirmed — the caller must ask the user to correct or remove it.
 */
export function confirmItem(item: ConfirmItem): ConfirmResolution {
  const existing = item.id ? findIngredient(item.id) : undefined;
  if (existing) {
    return {
      ok: true,
      item: {
        ...item,
        id: existing.id,
        name: existing.name,
        uncertain: false,
      },
    };
  }

  const parsed = parseIngredientText(item.name)[0];
  if (!parsed) return { ok: false, reason: "unmapped" };

  return {
    ok: true,
    item: {
      ...item,
      id: parsed.ingredient.id,
      name: parsed.ingredient.name,
      quantity: parsed.estimatedQty ?? item.quantity,
      uncertain: false,
    },
  };
}

/** Correct a row by replacing its name with a user-supplied catalog match. */
export function changeConfirmItem(item: ConfirmItem, rawName: string): ConfirmResolution {
  const name = rawName.trim();
  if (!name) return { ok: false, reason: "unmapped" };
  return confirmItem({ ...item, id: undefined, name, uncertain: true });
}

export interface KitchenSelection {
  /** Deduplicated, catalog-backed ids that will enter the kitchen. */
  ids: string[];
  /** Rows that will NOT be saved — always surfaced to the caller. */
  unresolved: ConfirmItem[];
}

/**
 * The only function that decides what the kitchen receives. It never trusts
 * `uncertain` alone: a row must have a valid catalog id AND be confirmed.
 * Every excluded row is returned, so "nothing disappeared" is checkable.
 */
export function kitchenSelection(items: ConfirmItem[]): KitchenSelection {
  const ids: string[] = [];
  const seen = new Set<string>();
  const unresolved: ConfirmItem[] = [];

  for (const item of items) {
    const ing = item.id ? findIngredient(item.id) : undefined;
    if (!ing || item.uncertain) {
      unresolved.push(item);
      continue;
    }
    if (seen.has(ing.id)) continue;
    seen.add(ing.id);
    ids.push(ing.id);
  }

  return { ids, unresolved };
}
