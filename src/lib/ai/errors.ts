// ─────────────────────────────────────────────────────────────
// RUCHI — vision error classification (pure, provider-agnostic)
// ─────────────────────────────────────────────────────────────
// The scan screen must not blame the photo for every failure. This module
// turns whatever the vision service threw into a small, honest taxonomy so
// the UI can render the right message. It is deliberately pure (no DOM, no
// React, no fetch) so it can be unit-tested directly.
//
// Note: HTTP errors from /api/analyze-ingredients do NOT reach here as
// throws. The service resolves the response and returns null for
// 401/503/502/504/429; only genuine client-side fetch failures throw.

export type VisionFailure =
  | { kind: "abort" } // user cancelled or a newer scan superseded this one
  | { kind: "network" } // fetch never reached the route (offline, blocked, DNS)
  | { kind: "unavailable" }; // anything else → scanner unavailable / provider error

/**
 * Fine-grained reason the vision chain fell back, recorded by the service and
 * read by the scan screen. Strings (not a union-only contract) because the
 * observability buffer stores them too.
 */
export type VisionFallbackReason =
  | "auth-required" // route returned 401 — session missing/expired
  | "network" // fetch never reached the route
  | "rate-limited" // provider quota / 429
  | "provider-unavailable" // provider 5xx / busy (503) / timeout
  | "server-error" // anything else from the route (incl. not configured)
  | "no-ingredients-detected"; // a valid, empty answer

/**
 * Map the route's HTTP outcome to a fallback reason.
 *
 * The route only exposes its stable `code`; provider text never leaves the
 * server. `not-configured` stays a generic server error — it is not "busy"
 * and retrying will not help.
 */
export function classifyVisionResponse(
  status: number,
  code?: string | null,
): VisionFallbackReason {
  if (status === 401) return "auth-required";
  if (code === "not-configured") return "server-error";
  if (status === 429 || code === "rate-limited") return "rate-limited";
  if (code === "provider-unavailable" || code === "timeout") return "provider-unavailable";
  if (status === 503) return "provider-unavailable";
  if (status === 504) return "provider-unavailable";
  return "server-error";
}

/** UI state for the text fallback — one honest message per real cause. */
export type ScanErrorState =
  | "network" // client could not reach the route
  | "scanner-busy" // provider capacity/quota — retrying can work
  | "sign-in-required" // signed-out caller — scanning needs an account
  | "session-expired" // signed-in caller whose session is no longer valid
  | "nothing-found" // valid empty answer — no ingredients in the photo
  | "vision-unavailable"; // configuration or unclassified server failure

/** Map a recorded fallback reason (or a thrown failure kind) to UI state. */
export function scanErrorForFallback(reason: string | null): ScanErrorState {
  switch (reason) {
    case "network":
      return "network";
    case "rate-limited":
    case "provider-unavailable":
      return "scanner-busy";
    case "auth-required":
      return "sign-in-required";
    case "no-ingredients-detected":
      return "nothing-found";
    default:
      // Includes "unavailable" from a thrown, unclassified error and
      // "server-error".
      return "vision-unavailable";
  }
}

/** Whether re-running the exact same photo could succeed. */
export function isTransientScanError(state: string | null): boolean {
  return state === "network" || state === "scanner-busy";
}

/**
 * Session-aware mapping for a 401. The route can only say "auth required";
 * the client knows whether the user was signed in, so it can distinguish
 * "you need an account" from "your session expired" — two different actions.
 */
export function scanErrorForSession(
  reason: string | null,
  signedIn: boolean,
): ScanErrorState {
  const state = scanErrorForFallback(reason);
  if (state === "sign-in-required" && signedIn) return "session-expired";
  return state;
}

/**
 * Classify an error thrown by `getVisionService().detectIngredients`.
 * AbortError → cancellation (stay silent). TypeError / fetch-style network
 * messages → network. Everything else → unavailable.
 */
export function classifyVisionError(err: unknown): VisionFailure {
  if (
    err &&
    (err instanceof DOMException || err instanceof Error) &&
    err.name === "AbortError"
  ) {
    return { kind: "abort" };
  }

  if (err instanceof Error) {
    const msg = err.message ?? "";
    const isNetwork =
      msg.includes("failed to fetch") ||
      msg.includes("NetworkError") ||
      msg.includes("network") ||
      err instanceof TypeError;
    if (isNetwork) return { kind: "network" };
  }

  return { kind: "unavailable" };
}
