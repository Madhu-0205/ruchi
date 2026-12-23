// ─────────────────────────────────────────────────────────────
// RUCHI — /api/analyze-ingredients regression tests
// ─────────────────────────────────────────────────────────────
// The production failure was a 503 UNAVAILABLE from Gemini that reached the
// route as a plain un-retried error: one transient provider spike made every
// scan fail for every client. These tests pin:
//   • transient failures are retried and then handed to the fallback model;
//   • persistent capacity failures surface as 503 provider-unavailable;
//   • auth/quota/safety failures do NOT silently turn into a retry loop;
//   • client-visible bodies never include provider text or the API key.
// The provider is mocked here — no paid quota is consumed.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/analyze-ingredients/route";

const holder = vi.hoisted(() => ({
  generateContent: vi.fn(),
  constructorOptions: [] as unknown[],
  authenticateRequest: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: holder.generateContent };
    constructor(options: unknown) {
      holder.constructorOptions.push(options);
    }
  },
}));

vi.mock("@/lib/auth/api-auth", () => ({
  authenticateRequest: holder.authenticateRequest,
}));

const REAL_KEY = process.env.GEMINI_API_KEY;
const TEST_KEY = "test-gemini-key-not-real";

/** The exact provider body observed in production. */
const REAL_503 =
  '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}';

function providerError(status: number, body: string): Error & { status: number } {
  const err = new Error(body) as Error & { status: number };
  err.status = status;
  return err;
}

async function makeRequest(
  file: File = new File([new Uint8Array(2048)], "photo.jpg", { type: "image/jpeg" }),
): Promise<NextRequest> {
  const form = new FormData();
  form.append("image", file, "photo.jpg");
  return new NextRequest("http://localhost/api/analyze-ingredients", {
    method: "POST",
    body: form,
    headers: { Authorization: "Bearer test-session" },
  });
}

const OK_BODY = { text: JSON.stringify({ ingredients: ["tomato", "onion"] }) };

beforeEach(() => {
  holder.generateContent.mockReset();
  holder.constructorOptions.length = 0;
  holder.authenticateRequest.mockReset();
  holder.authenticateRequest.mockResolvedValue({ ok: true, user: { id: "user-1" } });
  process.env.GEMINI_API_KEY = TEST_KEY;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  if (REAL_KEY === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = REAL_KEY;
});

describe("POST /api/analyze-ingredients — success + retry configuration", () => {
  it("returns validated ingredients from a valid image", async () => {
    holder.generateContent.mockResolvedValue(OK_BODY);

    const res = await POST(await makeRequest());
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ingredients: ["tomato", "onion"] });
    expect(holder.generateContent).toHaveBeenCalledTimes(1);
    expect(holder.generateContent.mock.calls[0]![0].model).toBe("gemini-2.5-flash");
  });

  it("asks the model for the catalog's own ingredient names", async () => {
    holder.generateContent.mockResolvedValue(OK_BODY);
    await POST(await makeRequest());

    const call = holder.generateContent.mock.calls[0]![0] as {
      contents: { parts: { text?: string }[] }[];
    };
    const prompt = call.contents[0]!.parts.find((p) => typeof p.text === "string")!.text!;
    // Models returned "chilli" for green chillies, which the alias index
    // cannot map — the prompt must ask for the catalog's exact names.
    expect(prompt).toContain('Write "green chilli"');
    expect(prompt).toContain("coriander leaves");
    expect(prompt).toContain("drumstick");
    expect(prompt).toContain("toor dal");
  });

  it("configures SDK backoff retries for transient provider statuses", async () => {
    holder.generateContent.mockResolvedValue(OK_BODY);
    await POST(await makeRequest());

    const options = holder.constructorOptions[0] as {
      httpOptions?: { retryOptions?: { attempts?: number; httpStatusCodes?: number[] } };
    };
    const retry = options.httpOptions?.retryOptions;
    expect(retry?.attempts).toBeGreaterThanOrEqual(2);
    expect(retry?.httpStatusCodes).toEqual(expect.arrayContaining([503, 429, 504]));
  });

  it("normalizes, dedupes and caps model output through the route schema", async () => {
    holder.generateContent.mockResolvedValue({
      text: JSON.stringify({ ingredients: [" Tomato ", "tomato", 42, "", "onion"] }),
    });
    const res = await POST(await makeRequest());
    await expect(res.json()).resolves.toEqual({ ingredients: ["tomato", "onion"] });
  });

  it("treats an empty ingredient list as a valid answer, not an error", async () => {
    holder.generateContent.mockResolvedValue({ text: JSON.stringify({ ingredients: [] }) });
    const res = await POST(await makeRequest());
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ingredients: [] });
  });
});

describe("POST /api/analyze-ingredients — provider capacity failures", () => {
  it("falls back to the lighter model when the primary is unavailable", async () => {
    holder.generateContent
      .mockRejectedValueOnce(providerError(503, REAL_503))
      .mockResolvedValueOnce(OK_BODY);

    const res = await POST(await makeRequest());
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ingredients: ["tomato", "onion"] });
    expect(holder.generateContent).toHaveBeenCalledTimes(2);
    expect(holder.generateContent.mock.calls[0]![0].model).toBe("gemini-2.5-flash");
    expect(holder.generateContent.mock.calls[1]![0].model).toBe("gemini-2.5-flash-lite");
  });

  it("returns a retryable 503 provider-unavailable when both models are busy", async () => {
    holder.generateContent.mockRejectedValue(providerError(503, REAL_503));

    const res = await POST(await makeRequest());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe("provider-unavailable");
    expect(body.error).toMatch(/busy/i);
    // Provider text must never reach the client.
    expect(JSON.stringify(body)).not.toContain("high demand");
    expect(JSON.stringify(body)).not.toContain("UNAVAILABLE");
    expect(holder.generateContent).toHaveBeenCalledTimes(2);
  });

  it("logs the failure classification server-side (with no API key)", async () => {
    holder.generateContent.mockRejectedValue(providerError(503, REAL_503));
    await POST(await makeRequest());

    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain("provider-unavailable");
    expect(logged).toContain("gemini-2.5-flash");
    expect(logged).not.toContain(TEST_KEY);
  });

  it("returns 429 rate-limited without trying the fallback model", async () => {
    holder.generateContent.mockRejectedValue(
      providerError(429, '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}'),
    );

    const res = await POST(await makeRequest());
    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toMatchObject({ code: "rate-limited" });
    expect(holder.generateContent).toHaveBeenCalledTimes(1);
  });

  it("returns 504 on a provider timeout", async () => {
    holder.generateContent.mockRejectedValue(new Error("deadline exceeded"));
    const res = await POST(await makeRequest());
    expect(res.status).toBe(504);
    await expect(res.json()).resolves.toMatchObject({ code: "timeout" });
  });

  it("maps an invalid API key to provider-auth and does not retry another model", async () => {
    holder.generateContent.mockRejectedValue(
      providerError(
        400,
        '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}',
      ),
    );
    const res = await POST(await makeRequest());
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.code).toBe("provider-auth");
    expect(JSON.stringify(body)).not.toContain("API key not valid");
    expect(holder.generateContent).toHaveBeenCalledTimes(1);
  });

  it("rejects unparseable model JSON as invalid-response (not a fake success)", async () => {
    holder.generateContent.mockResolvedValue({ text: "not json at all" });
    const res = await POST(await makeRequest());
    expect(res.status).toBe(502);
    await expect(res.json()).resolves.toMatchObject({ code: "invalid-response" });
  });
});

describe("POST /api/analyze-ingredients — gates before any provider spend", () => {
  it("returns 401 without a verified session", async () => {
    holder.authenticateRequest.mockResolvedValue({ ok: false, status: 401 });
    const res = await POST(await makeRequest());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toMatchObject({ code: "unauthorized" });
    expect(holder.generateContent).not.toHaveBeenCalled();
  });

  it("returns 503 not-configured when GEMINI_API_KEY is absent", async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await POST(await makeRequest());
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({ code: "not-configured" });
    expect(holder.generateContent).not.toHaveBeenCalled();
  });

  it("rejects an unsupported MIME type before calling the provider", async () => {
    const pdf = new File([new Uint8Array(2048)], "notes.pdf", { type: "application/pdf" });
    const res = await POST(await makeRequest(pdf));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ code: "bad-type" });
    expect(holder.generateContent).not.toHaveBeenCalled();
  });

  it("rejects an oversized upload before calling the provider", async () => {
    const huge = new File([new Uint8Array(9 * 1024 * 1024)], "huge.jpg", { type: "image/jpeg" });
    const res = await POST(await makeRequest(huge));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ code: "too-large" });
    expect(holder.generateContent).not.toHaveBeenCalled();
  });

  it("rejects a non-multipart body", async () => {
    const req = new NextRequest("http://localhost/api/analyze-ingredients", {
      method: "POST",
      body: "not-multipart",
      headers: { Authorization: "Bearer test-session", "content-type": "text/plain" },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ code: "bad-request" });
  });
});
