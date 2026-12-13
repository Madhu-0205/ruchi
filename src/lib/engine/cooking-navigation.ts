// Cooking-mode step navigation is intentionally pure. The counter, body and
// completion action all derive from the same clamped step index.

export function nextCookingStep(index: number, stepCount: number): number {
  if (stepCount <= 0) return 0;
  return Math.min(Math.max(0, index) + 1, stepCount - 1);
}

export function previousCookingStep(index: number, stepCount: number): number {
  if (stepCount <= 0) return 0;
  return Math.max(0, Math.min(index, stepCount - 1) - 1);
}

export interface PausedStep {
  recipeId: string;
  stepIndex: number;
}

/** A fresh recipe starts at step 0; only a pause for this exact recipe resumes. */
export function initialCookingStep(
  recipeId: string,
  paused: PausedStep | null | undefined,
  stepCount: number,
): number {
  if (stepCount <= 0) return 0;
  if (!paused || paused.recipeId !== recipeId) return 0;
  return Math.min(Math.max(0, paused.stepIndex), stepCount - 1);
}

export interface StartupCookTarget {
  recipeId: string;
  servings: number;
}

/**
 * The one startup choice: what a reload lands on. A saved cook for the
 * loaded owner wins over Home; anything else (no cook, an empty first
 * step, a missing recipe, no owner loaded yet) lands on Home. Servings
 * fall back to 1 when the saved value is absent or invalid.
 */
export function startupCookTarget(
  paused: (PausedStep & { servings?: number }) | null | undefined,
  recipeKnown: (recipeId: string) => boolean,
): StartupCookTarget | null {
  if (!paused || !paused.recipeId) return null;
  if (!(paused.stepIndex > 0)) return null;
  if (!recipeKnown(paused.recipeId)) return null;
  const servings =
    typeof paused.servings === "number" &&
    Number.isFinite(paused.servings) &&
    [1, 2, 3, 4, 6].includes(paused.servings)
      ? paused.servings
      : 1;
  return { recipeId: paused.recipeId, servings };
}
