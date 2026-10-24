// ─────────────────────────────────────────────────────────────
// RUCHI — provider failure classification (server-only, pure)
// ─────────────────────────────────────────────────────────────
// The Gemini API answers 503 UNAVAILABLE ("high demand") and 429
// RESOURCE_EXHAUSTED routinely under load. Before this module existed the
// route collapsed EVERY provider error into one 502, so a busy model looked
// identical to a broken key, and the client could only show the generic
// "I couldn't reach the ingredient scanner" message.
//
// This module turns whatever @google/genai threw into a stable, safe
// taxonomy the route can act on (retry / fall back / stop) and expose to the
// client as a code — never as raw provider text. It is pure so it can be
// unit-tested without network or SDK imports.

export type ProviderFailureCode =
  | "rate-limited" // 429 / RESOURCE_EXHAUSTED / quota — retry later
  | "provider-unavailable" // 503 UNAVAILABLE / overloaded / 5xx — retry or fall back
  | "provider-auth" // bad or revoked API key, permission denied — never retry
  | "timeout" // deadline exceeded / aborted
  | "blocked" // safety / recitation refusal
  | "upstream-failure"; // anything unclassified

export interface ProviderFailure {
  /** HTTP status the app should return to its own client. */
  httpStatus: number;
  /** Stable machine code, safe to expose. */
  code: ProviderFailureCode;
  /** Whether a later attempt (or another model) could plausibly succeed. */
  retryable: boolean;
}

const MESSAGE_LIMIT = 500;

/** Best-effort provider status from the SDK's ApiError (or any error shape). */
function statusOf(err: unknown): number | null {
  if (err && typeof err === "object") {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number" && status >= 400 && status <= 599) return status;
    const code = (err as { code?: unknown }).code;
    if (typeof code === "number" && code >= 400 && code <= 599) return code;
  }
  return null;
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return (err.message ?? "").slice(0, MESSAGE_LIMIT);
  if (typeof err === "string") return err.slice(0, MESSAGE_LIMIT);
  try {
    return JSON.stringify(err).slice(0, MESSAGE_LIMIT);
  } catch {
    return "";
  }
}

/**
 * Classify a failed Gemini call.
 *
 * `aborted` is the route's own timeout signal: when it fired, the request
 * timed out regardless of what the SDK threw last.
 */
export function classifyProviderError(err: unknown, aborted = false): ProviderFailure {
  const status = statusOf(err);
  const msg = messageOf(err);

  if (aborted || status === 408 || status === 504) {
    return { httpStatus: 504, code: "timeout", retryable: true };
  }
  if (err instanceof Error && err.name === "AbortError") {
    return { httpStatus: 504, code: "timeout", retryable: true };
  }
  if (/aborted|timeout|timed out|deadline|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT/i.test(msg)) {
    return { httpStatus: 504, code: "timeout", retryable: true };
  }

  if (
    status === 401 ||
    status === 403 ||
    /API key not valid|API_KEY_INVALID|UNAUTHENTICATED|PERMISSION_DENIED|invalid api key/i.test(msg)
  ) {
    return { httpStatus: 502, code: "provider-auth", retryable: false };
  }

  if (status === 429 || /429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) {
    return { httpStatus: 429, code: "rate-limited", retryable: true };
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    /UNAVAILABLE|overloaded|high demand|INTERNAL|service unavailable|server error/i.test(msg)
  ) {
    return { httpStatus: 503, code: "provider-unavailable", retryable: true };
  }

  if (/SAFETY|blocked|RECITATION|PROHIBITED_CONTENT/i.test(msg)) {
    return { httpStatus: 502, code: "blocked", retryable: false };
  }

  return { httpStatus: 502, code: "upstream-failure", retryable: false };
}
