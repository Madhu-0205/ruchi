// Marks the exact cooking route that just finished, for this tab only.
// A refresh on that URL returns to the recipe instead of reopening the
// completed cook as a new active session. SPA navigation away clears it;
// a hard refresh keeps it, so the next mount can redirect safely.

export interface CookRouteContext {
  recipeId?: string;
  servings?: number;
  optionalIds?: string[];
  substitutions?: Record<string, string>;
}

const COMPLETED_COOK_KEY = "ruchi:cook-completed";

function sessionStore(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function optionalKey(ids?: readonly string[]): string {
  return [...(ids ?? [])].sort().join(",");
}

function substitutionKey(subs?: Record<string, string>): string {
  if (!subs) return "";
  return Object.keys(subs)
    .sort()
    .map((key) => `${key}:${subs[key]}`)
    .join(",");
}

/** True only when both routes name the same cooking context. */
export function sameCookRoute(
  a: CookRouteContext | null | undefined,
  b: CookRouteContext | null | undefined,
): boolean {
  if (!a || !b) return false;
  return (
    a.recipeId === b.recipeId &&
    a.servings === b.servings &&
    optionalKey(a.optionalIds) === optionalKey(b.optionalIds) &&
    substitutionKey(a.substitutions) === substitutionKey(b.substitutions)
  );
}

export function markCookCompleted(context: CookRouteContext): void {
  try {
    sessionStore()?.setItem(COMPLETED_COOK_KEY, JSON.stringify(context));
  } catch {
    /* storage unavailable: refresh protection degrades safely */
  }
}

export function readCompletedCook(): CookRouteContext | null {
  try {
    const raw = sessionStore()?.getItem(COMPLETED_COOK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Record<string, unknown>;
    return {
      recipeId: typeof value.recipeId === "string" ? value.recipeId : undefined,
      servings: typeof value.servings === "number" ? value.servings : undefined,
      optionalIds: Array.isArray(value.optionalIds)
        ? value.optionalIds.filter((id): id is string => typeof id === "string")
        : undefined,
      substitutions:
        value.substitutions && typeof value.substitutions === "object"
          ? (value.substitutions as Record<string, string>)
          : undefined,
    };
  } catch {
    return null;
  }
}

export function clearCompletedCook(): void {
  try {
    sessionStore()?.removeItem(COMPLETED_COOK_KEY);
  } catch {
    /* ignore */
  }
}
