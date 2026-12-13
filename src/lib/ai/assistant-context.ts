// ─────────────────────────────────────────────────────────────
// RUCHI — Ask RUCHI: language, question hygiene, context assembly
// ─────────────────────────────────────────────────────────────
// Everything the assistant knows about the user is built HERE, as a small
// explicit payload — never by shipping the store to the network. The rules:
//
//   • Language is detected from the question itself (Telugu script, Roman
//     Telugu, or English), so a user can switch mid-conversation without a
//     setting. The detector only ever *classifies*; it never rewrites text.
//   • The context is a whitelist. Kitchen items are display names, capped;
//     prefs are diet/allergies/skill/servings/budget. No ids, no email, no
//     token, no history of past meals.
//   • Questions are normalised and bounded before they leave the device.
//
// This module is pure (no React, no network, no store import) so the
// contract can be unit-tested without a renderer.

import type { AskLanguage } from "./types";

/** Language of the *question*. `te-latin` = Telugu written in English letters. */
export type { AskLanguage };

/** Telugu Unicode block (అ…ఽ and the digits). */
const TELUGU_SCRIPT = /[\u0C00-\u0C7F]/;

/**
 * High-signal Roman Telugu words. Deliberately short and unambiguous: a
 * false positive only changes the reply language, but a list full of common
 * English words would flip every English question to Telugu.
 */
const ROMAN_TELUGU_WORDS = [
  "enti",
  "em",
  "emi",
  "emaina",
  "cheyali",
  "cheyyali",
  "cheyyi",
  "ledhu",
  "ledu",
  "unnayi",
  "unnai",
  "undi",
  "kavali",
  "intlo",
  "vandali",
  "vandu",
  "cheppandi",
  "chapandi",
  "malli",
  "taruvata",
  "ekkuva",
  "takkuva",
  "bagundi",
  "tindhi",
  "tinna",
  "kudirithe",
  "saripothundi",
  "chalu",
  "konchem",
  "koncham",
] as const;

const ROMAN_TELUGU_SET = new Set<string>(ROMAN_TELUGU_WORDS);

/** Split on anything that is not a letter — keeps Telugu letters intact. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z\u0C00-\u0C7F]+/)
    .filter(Boolean);
}

/**
 * Classify the question's language.
 *
 * Telugu script wins outright. Otherwise one unambiguous Roman Telugu word is
 * enough — a code-mixed question ("intlo eggs unnayi, what can I cook?") is
 * the common case, and answering it in Telugu is what the user asked for.
 */
export function detectLanguage(text: string): AskLanguage {
  if (TELUGU_SCRIPT.test(text)) return "te";
  const tokens = words(text);
  if (tokens.some((t) => ROMAN_TELUGU_SET.has(t))) return "te-latin";
  return "en";
}

/** Maximum length of a question, in characters. Longer input is truncated. */
export const MAX_QUESTION_CHARS = 500;

/**
 * Normalise a question: strip control characters, collapse whitespace,
 * trim, and bound the length. Returns "" for input with no substance, which
 * callers must treat as "nothing to ask" rather than sending it.
 */
export function sanitizeQuestion(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUESTION_CHARS);
}

/** A recipe step the user is looking at, if the sheet was opened from one. */
export interface AskRecipeStep {
  recipeName: string;
  stepIndex: number;
  stepCount: number;
  stepTitle: string;
  stepText: string;
  heat?: string;
  durationMin?: number;
  lookFor: string;
  /** Display names with quantities, e.g. "onion — 1 medium". */
  ingredients: string[];
}

/** Whitelisted user context. Nothing else is ever sent. */
export interface AskContext {
  /** Kitchen display names, already capped and deduplicated. */
  kitchen: string[];
  servings: number;
  budget: number;
  diet: string;
  allergies: string[];
  skill: string;
  recipe?: AskRecipeStep;
}

export interface AskContextInput {
  kitchenNames: readonly string[];
  servings: number;
  budget: number;
  diet: string;
  allergies: readonly string[];
  skill: string;
  recipe?: AskRecipeStep;
}

/** Cap on kitchen items included in a request (prompt size + privacy). */
export const MAX_KITCHEN_ITEMS = 24;

/**
 * Build the minimal context payload. Kitchen names are trimmed, emptied
 * entries dropped, de-duplicated case-insensitively, and capped; numeric
 * fields are coerced into a safe range so a corrupt persisted value can
 * never produce a nonsense prompt.
 */
export function buildAskContext(input: AskContextInput): AskContext {
  const seen = new Set<string>();
  const kitchen: string[] = [];
  for (const raw of input.kitchenNames) {
    const name = String(raw ?? "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kitchen.push(name.slice(0, 40));
    if (kitchen.length >= MAX_KITCHEN_ITEMS) break;
  }

  const servings = Number.isFinite(input.servings)
    ? Math.min(12, Math.max(1, Math.round(input.servings)))
    : 2;
  const budget = Number.isFinite(input.budget)
    ? Math.min(10_000, Math.max(0, Math.round(input.budget)))
    : 0;

  return {
    kitchen,
    servings,
    budget,
    diet: String(input.diet ?? "").slice(0, 40),
    allergies: input.allergies
      .map((a) => String(a ?? "").trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 8),
    skill: String(input.skill ?? "").slice(0, 40),
    ...(input.recipe ? { recipe: input.recipe } : {}),
  };
}

/** A suggested question shown as a chip above the composer. */
export interface AskQuickAction {
  /** Stable id — used for analytics and tests, never shown. */
  id: string;
  label: string;
  /** The question actually sent when the chip is tapped. */
  prompt: string;
}

const QUICK_ACTIONS: Record<AskLanguage, AskQuickAction[]> = {
  en: [
    { id: "cook-now", label: "What can I cook?", prompt: "What can I cook right now with what I have?" },
    { id: "cheaper", label: "Make it cheaper", prompt: "How can I make this cheaper without losing the taste?" },
    { id: "protein", label: "High protein", prompt: "How do I make this higher in protein?" },
    { id: "swap", label: "Replace an ingredient", prompt: "What can I use instead of the ingredient I don't have?" },
    { id: "leftovers", label: "Use leftovers", prompt: "What can I make with leftover cooked rice?" },
    { id: "explain", label: "Explain this step", prompt: "Explain this step simply, like I'm a beginner." },
  ],
  "te-latin": [
    { id: "cook-now", label: "Em cheyachu?", prompt: "Intlo unna vaatitho ippudu em cheyachu?" },
    { id: "cheaper", label: "Cheap ga cheyandi", prompt: "Deeenini cheap ga ela cheyachu?" },
    { id: "protein", label: "Protein ekkuva", prompt: "Protein ekkuva ga ela cheyachu?" },
    { id: "swap", label: "Badulu em vadali?", prompt: "Na daggara leni ingredient badulu em vadali?" },
    { id: "leftovers", label: "Migilina annam", prompt: "Migilina annam tho em cheyachu?" },
    { id: "explain", label: "Step cheppandi", prompt: "Ee step ni simple ga cheppandi." },
  ],
  te: [
    { id: "cook-now", label: "ఏం చేయచ్చు?", prompt: "ఇంట్లో ఉన్న వాటితో ఇప్పుడు ఏం చేయచ్చు?" },
    { id: "cheaper", label: "చవకగా", prompt: "దీన్ని చవకగా ఎలా చేయచ్చు?" },
    { id: "protein", label: "ప్రోటీన్ ఎక్కువ", prompt: "ప్రోటీన్ ఎక్కువగా ఎలా చేయచ్చు?" },
    { id: "swap", label: "బదులు ఏమి?", prompt: "నా దగ్గర లేని పదార్థం బదులు ఏమి వాడాలి?" },
    { id: "leftovers", label: "మిగిలిన అన్నం", prompt: "మిగిలిన అన్నంతో ఏం చేయచ్చు?" },
    { id: "explain", label: "స్టెప్ చెప్పండి", prompt: "ఈ స్టెప్‌ను సింపుల్‌గా చెప్పండి." },
  ],
};

/** Quick actions for the detected language (always a fresh copy). */
export function quickActionsFor(language: AskLanguage): AskQuickAction[] {
  return QUICK_ACTIONS[language].map((a) => ({ ...a }));
}

/** BCP-47 tag used for speech synthesis and the `lang` attribute. */
export function speechLang(language: AskLanguage): string {
  return language === "en" ? "en-IN" : "te-IN";
}
