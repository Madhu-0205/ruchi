// ─────────────────────────────────────────────────────────────
// RUCHI — provider failure classification tests
// ─────────────────────────────────────────────────────────────
// Pins the taxonomy that stops a busy model (503 UNAVAILABLE) from being
// reported as an unclassified upstream failure — the shape of the real
// production error that made every scan fail.

import { describe, expect, it } from "vitest";
import { classifyProviderError } from "@/lib/ai/provider-errors";

/** The exact error body Gemini returned in production on 2026-10-24. */
const REAL_503 =
  '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}';

/** ApiError-shaped error (the SDK exposes `.status` and a JSON message). */
function apiError(status: number, body: string): Error {
  const err = new Error(body) as Error & { status: number };
  err.status = status;
  return err;
}

describe("classifyProviderError", () => {
  it("classifies the real production 503 UNAVAILABLE as retryable provider-unavailable", () => {
    expect(classifyProviderError(apiError(503, REAL_503))).toEqual({
      httpStatus: 503,
      code: "provider-unavailable",
      retryable: true,
    });
  });

  it("classifies high-demand text without a status as provider-unavailable", () => {
    expect(classifyProviderError(new Error(REAL_503)).code).toBe("provider-unavailable");
  });

  it("classifies quota / RESOURCE_EXHAUSTED as 429 rate-limited", () => {
    const failure = classifyProviderError(
      apiError(
        429,
        '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}',
      ),
    );
    expect(failure).toEqual({ httpStatus: 429, code: "rate-limited", retryable: true });
  });

  it("classifies an invalid API key as provider-auth (not retryable)", () => {
    const failure = classifyProviderError(
      apiError(
        400,
        '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}',
      ),
    );
    expect(failure).toEqual({ httpStatus: 502, code: "provider-auth", retryable: false });
  });

  it("classifies PERMISSION_DENIED as provider-auth", () => {
    expect(classifyProviderError(apiError(403, '{"status":"PERMISSION_DENIED"}')).code).toBe(
      "provider-auth",
    );
  });

  it("classifies a route timeout as retryable timeout", () => {
    expect(classifyProviderError(new Error("deadline exceeded"), true)).toEqual({
      httpStatus: 504,
      code: "timeout",
      retryable: true,
    });
    expect(classifyProviderError(new Error("This operation was aborted")).code).toBe("timeout");
  });

  it("classifies safety refusals as blocked", () => {
    expect(classifyProviderError(apiError(400, '{"status":"SAFETY"}'))).toEqual({
      httpStatus: 502,
      code: "blocked",
      retryable: false,
    });
  });

  it("falls back to upstream-failure for unclassified errors", () => {
    expect(classifyProviderError(new Error("something odd happened"))).toEqual({
      httpStatus: 502,
      code: "upstream-failure",
      retryable: false,
    });
  });

  it("returns only safe fields — no provider text or credentials", () => {
    const failure = classifyProviderError(apiError(503, REAL_503));
    expect(Object.keys(failure).sort()).toEqual(["code", "httpStatus", "retryable"]);
    expect(JSON.stringify(failure)).not.toContain("high demand");
    expect(JSON.stringify(failure)).not.toContain("UNAVAILABLE");
  });
});
