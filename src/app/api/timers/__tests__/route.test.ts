import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, POST } from "@/app/api/timers/route";
import {
  countPendingTimers,
  countRecentSchedules,
  countRecentSchedulesGlobal,
} from "@/lib/cooking/timer-push-server";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ from: vi.fn() })),
}));

vi.mock("@/lib/cooking/timer-push-server", async () => {
  const actual = await vi.importActual("@/lib/cooking/timer-push-server");
  return {
    ...actual,
    countRecentSchedules: vi.fn(),
    countRecentSchedulesGlobal: vi.fn(),
    countPendingTimers: vi.fn(),
  };
});

const BASE = "http://localhost/api/timers";
const REAL_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const REAL_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    recipeId: "plain-dosa",
    stepIndex: 0,
    deadline: Date.now() + 60_000,
    subscription: {
      endpoint: "https://push.example/timer-sub",
      keys: { p256dh: "k", auth: "a" },
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => {
    throw new Error("network disabled in timer route tests");
  }));
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (REAL_SERVICE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = REAL_SERVICE_KEY;
  if (REAL_SUPABASE_URL === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = REAL_SUPABASE_URL;
});

describe("POST /api/timers", () => {
  it("rejects bad JSON", async () => {
    const res = await POST(new Request(BASE, { method: "POST", body: "{" }));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "bad-json" });
  });

  it("rejects an unknown recipe", async () => {
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody({ recipeId: "not-a-recipe" })),
      }),
    );
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "unknown-recipe" });
  });

  it("rejects a malformed subscription before any storage call", async () => {
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody({ subscription: { endpoint: "http://x" } })),
      }),
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "bad-subscription" });
  });

  it("stops at service-unconfigured when no service key exists", async () => {
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody()),
      }),
    );
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: "service-unconfigured" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("POST /api/timers rate limits and caps", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
  });

  it("returns 429 when the per-endpoint rate limit is exceeded", async () => {
    vi.mocked(countRecentSchedules).mockResolvedValue(10);
    vi.mocked(countRecentSchedulesGlobal).mockResolvedValue(0);
    vi.mocked(countPendingTimers).mockResolvedValue(0);
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody()),
      }),
    );
    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toEqual({ error: "rate-limited" });
  });

  it("returns 429 when the global rate limit is exceeded", async () => {
    vi.mocked(countRecentSchedules).mockResolvedValue(0);
    vi.mocked(countRecentSchedulesGlobal).mockResolvedValue(60);
    vi.mocked(countPendingTimers).mockResolvedValue(0);
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody()),
      }),
    );
    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toEqual({ error: "rate-limited" });
  });

  it("returns 503 when a count query fails (fail closed)", async () => {
    vi.mocked(countRecentSchedules).mockRejectedValue(new Error("db down"));
    vi.mocked(countRecentSchedulesGlobal).mockResolvedValue(0);
    vi.mocked(countPendingTimers).mockResolvedValue(0);
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody()),
      }),
    );
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: "storage-failed" });
  });

  it("returns 503 when the pending-row cap is reached", async () => {
    vi.mocked(countRecentSchedules).mockResolvedValue(0);
    vi.mocked(countRecentSchedulesGlobal).mockResolvedValue(0);
    vi.mocked(countPendingTimers).mockResolvedValue(1000);
    const res = await POST(
      new Request(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody()),
      }),
    );
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: "too-many-pending" });
  });
});

describe("DELETE /api/timers", () => {
  it("requires a timer id and cancel token", async () => {
    const res = await DELETE(new Request(BASE, { method: "DELETE" }));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "bad-request" });
  });

  it("rejects a non-UUID id", async () => {
    const res = await DELETE(
      new Request(`${BASE}?id=bad&token=abcdefghijklmnopqrstuvwxyz`, { method: "DELETE" }),
    );
    expect(res.status).toBe(400);
  });

  it("stops at service-unconfigured without a service key", async () => {
    const res = await DELETE(
      new Request(
        `${BASE}?id=11111111-1111-4111-8111-111111111111&token=abcdefghijklmnopqrstuvwxyz`,
        { method: "DELETE" },
      ),
    );
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: "service-unconfigured" });
  });
});
