// ─────────────────────────────────────────────────────────────
// RUCHI — default owner-scoped state
// ─────────────────────────────────────────────────────────────
// One definition, imported by both the store's initial state and the
// persistence envelope's normaliser, so a freshly created partition and a
// brand-new in-memory store can never disagree about "empty".

import type { UserPreferences } from "@/lib/types";

export const DEFAULT_PREFERENCES: UserPreferences = {
  diet: "eggetarian",
  allergies: [],
  // Brand-new/local users must explicitly confirm before recommendations.
  allergyStatus: "needs_review",
  fitnessGoal: "none",
  skill: "beginner",
  defaultServings: 1,
  budget: 100,
  cuisines: ["Indian"],
  equipment: ["stove", "pan", "pot"],
};

export const EMPTY_ATTENTION = {
  lastShown: null,
  suppressionUntil: null,
} as const;
