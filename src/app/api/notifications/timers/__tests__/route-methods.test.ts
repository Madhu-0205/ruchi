// Cron method-compatibility tests for /api/notifications/timers.
// Vercel Cron invokes cron endpoints via HTTP GET, so GET and POST must be
// the same handler with the same CRON_SECRET gate.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/notifications/timers/route";

const BASE = "http://localhost/api/notifications/timers/timers";
const REAL_SECRET = process.env.CRON_SECRET;
const REAL_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SECRET = "test-timer-cron-secret";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => {
    throw new Error("network disabled in timer cron route tests");
  }));
  process.env.CRON_SECRET = SECRET;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (REAL_SECRET === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = REAL_SECRET;
  if (REAL_SERVICE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = REAL_SERVICE_KEY;
});

describe("timer cron route method compatibility", () => {
  it("GET and POST are the exact same handler", () => {
    expect(GET).toBe(POST);
    expect(typeof GET).toBe("function");
  });

  it("unconfigured CRON_SECRET → 503 cron-not-configured on both methods", async () => {
    delete process.env.CRON_SECRET;
    for (const [name, handler] of [["GET", GET], ["POST", POST]] as const) {
      const res = await handler(new Request(BASE, { method: name }));
      expect(res.status).toBe(503);
      await expect(res.json()).resolves.toEqual({ error: "cron-not-configured" });
    }
  });

  it("rejects missing or wrong Bearer on GET and POST", async () => {
    for (const handler of [GET, POST]) {
      const missing = await handler(new Request(BASE, { method: "GET" }));
      expect(missing.status).toBe(401);
      const wrong = await handler(
        new Request(BASE, {
          method: "POST",
          headers: { Authorization: "Bearer wrong-secret" },
        }),
      );
      expect(wrong.status).toBe(401);
    }
  });

  it("authenticated GET reaches the service-unconfigured gate", async () => {
    const res = await GET(
      new Request(BASE, { headers: { Authorization: `Bearer ${SECRET}` } }),
    );
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({ error: "service-unconfigured" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
