// ─────────────────────────────────────────────────────────────
// RUCHI — vision client failure-surface tests
// ─────────────────────────────────────────────────────────────
// The scan screen used to show "I couldn't reach the ingredient scanner"
// for every non-401 HTTP failure, so a busy provider (503), a quota stop
// (429) and an unconfigured server all looked identical. These tests pin
// the mapping from the route's outcome to the honest reason/UI state, and
// the request the client builds (image + Bearer session).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyVisionResponse,
  isTransientScanError,
  scanErrorForFallback,
} from "@/lib/ai/errors";
import { GeminiIngredientVisionService } from "@/lib/ai/vision";
import { getLastVisionFallback } from "@/lib/ai/observability";

// Controllable Supabase session — the service must send it as a Bearer.
const session = vi.hoisted(() => ({ current: null as null | { access_token: string } }));

vi.mock("@/lib/auth/supabase", () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: session.current } }),
    },
  }),
}));

const PNG_1x1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const realFetch = globalThis.fetch;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubFetch(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  const mock = vi.fn(impl);
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
}

beforeEach(() => {
  session.current = null;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

describe("classifyVisionResponse", () => {
  it("maps an expired/missing session to auth-required", () => {
    expect(classifyVisionResponse(401, "unauthorized")).toBe("auth-required");
  });

  it("maps rate limiting to its own reason", () => {
    expect(classifyVisionResponse(429, "rate-limited")).toBe("rate-limited");
    expect(classifyVisionResponse(429)).toBe("rate-limited");
  });

  it("maps a busy provider (503) and timeouts (504) to provider-unavailable", () => {
    expect(classifyVisionResponse(503, "provider-unavailable")).toBe("provider-unavailable");
    expect(classifyVisionResponse(504, "timeout")).toBe("provider-unavailable");
    expect(classifyVisionResponse(503)).toBe("provider-unavailable");
  });

  it("keeps a server that is not configured as a generic server error", () => {
    expect(classifyVisionResponse(503, "not-configured")).toBe("server-error");
  });

  it("falls back to server-error for unclassified statuses", () => {
    expect(classifyVisionResponse(500, "upstream-failure")).toBe("server-error");
    expect(classifyVisionResponse(400, "bad-type")).toBe("server-error");
  });
});

describe("scan screen mapping", () => {
  it("shows the busy message only for retryable capacity failures", () => {
    expect(scanErrorForFallback("provider-unavailable")).toBe("scanner-busy");
    expect(scanErrorForFallback("rate-limited")).toBe("scanner-busy");
    expect(scanErrorForFallback("network")).toBe("network");
    expect(scanErrorForFallback("auth-required")).toBe("sign-in-required");
    expect(scanErrorForFallback("server-error")).toBe("vision-unavailable");
    expect(scanErrorForFallback("unavailable")).toBe("vision-unavailable");
    expect(scanErrorForFallback(null)).toBe("vision-unavailable");
  });

  it("shows nothing-found for a valid empty answer, not scanner unavailable", () => {
    expect(scanErrorForFallback("no-ingredients-detected")).toBe("nothing-found");
  });

  it("offers a retry only for transient failures", () => {
    expect(isTransientScanError("network")).toBe(true);
    expect(isTransientScanError("scanner-busy")).toBe(true);
    expect(isTransientScanError("sign-in-required")).toBe(false);
    expect(isTransientScanError("vision-unavailable")).toBe(false);
    expect(isTransientScanError("nothing-found")).toBe(false);
  });
});

describe("GeminiIngredientVisionService request construction", () => {
  it("uploads the decoded image with the session Bearer and maps the result", async () => {
    session.current = { access_token: "session-token-123" };
    const mock = stubFetch(async () =>
      jsonResponse(200, { ingredients: ["tomato", "onion"] }),
    );

    const analysis = await new GeminiIngredientVisionService().detectIngredients({
      imageDataUrl: PNG_1x1,
    });

    expect(mock).toHaveBeenCalledTimes(1);
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe("/api/analyze-ingredients");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)?.Authorization).toBe(
      "Bearer session-token-123",
    );

    const form = init?.body as FormData;
    const file = form.get("image") as File;
    expect(file).toBeInstanceOf(File);
    expect(file.type).toBe("image/png");
    expect(file.size).toBeGreaterThan(0);

    expect(analysis?.ingredients.map((i) => i.catalogId)).toEqual(["tomato", "onion"]);
    expect(analysis?.uncertainItems).toEqual([]);
  });

  it("does not send an Authorization header without a session", async () => {
    const mock = stubFetch(async () => jsonResponse(200, { ingredients: ["egg"] }));
    await new GeminiIngredientVisionService().detectIngredients({ imageDataUrl: PNG_1x1 });
    const init = mock.mock.calls[0]![1];
    expect(init?.headers).toBeUndefined();
  });
});

describe("GeminiIngredientVisionService failure reasons", () => {
  it("records auth-required on 401 and returns null (no fake analysis)", async () => {
    stubFetch(async () => jsonResponse(401, { error: "Sign in", code: "unauthorized" }));
    const result = await new GeminiIngredientVisionService().detectIngredients({
      imageDataUrl: PNG_1x1,
    });
    expect(result).toBeNull();
    expect(getLastVisionFallback()).toBe("auth-required");
  });

  it("records provider-unavailable when the server reports a busy provider", async () => {
    stubFetch(async () =>
      jsonResponse(503, { error: "Scanner busy", code: "provider-unavailable" }),
    );
    const result = await new GeminiIngredientVisionService().detectIngredients({
      imageDataUrl: PNG_1x1,
    });
    expect(result).toBeNull();
    expect(getLastVisionFallback()).toBe("provider-unavailable");
  });

  it("records rate-limited on 429", async () => {
    stubFetch(async () => jsonResponse(429, { error: "Busy", code: "rate-limited" }));
    await new GeminiIngredientVisionService().detectIngredients({ imageDataUrl: PNG_1x1 });
    expect(getLastVisionFallback()).toBe("rate-limited");
  });

  it("records server-error when the server is not configured", async () => {
    stubFetch(async () =>
      jsonResponse(503, { error: "Not set up", code: "not-configured" }),
    );
    await new GeminiIngredientVisionService().detectIngredients({ imageDataUrl: PNG_1x1 });
    expect(getLastVisionFallback()).toBe("server-error");
  });

  it("records network when fetch itself throws", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const result = await new GeminiIngredientVisionService().detectIngredients({
      imageDataUrl: PNG_1x1,
    });
    expect(result).toBeNull();
    expect(getLastVisionFallback()).toBe("network");
  });

  it("records no-ingredients-detected for a valid empty answer", async () => {
    stubFetch(async () => jsonResponse(200, { ingredients: [] }));
    const result = await new GeminiIngredientVisionService().detectIngredients({
      imageDataUrl: PNG_1x1,
    });
    expect(result).toBeNull();
    expect(getLastVisionFallback()).toBe("no-ingredients-detected");
  });

  it("stays quiet on cancellation and keeps the previous reason", async () => {
    stubFetch(async () => jsonResponse(401, { error: "Sign in", code: "unauthorized" }));
    await new GeminiIngredientVisionService().detectIngredients({ imageDataUrl: PNG_1x1 });
    expect(getLastVisionFallback()).toBe("auth-required");

    const controller = new AbortController();
    controller.abort();
    stubFetch(async () => {
      throw new DOMException("Aborted", "AbortError");
    });
    const result = await new GeminiIngredientVisionService().detectIngredients({
      imageDataUrl: PNG_1x1,
      signal: controller.signal,
    });
    expect(result).toBeNull();
    expect(getLastVisionFallback()).toBe("auth-required");
  });
});
