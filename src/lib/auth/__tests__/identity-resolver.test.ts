// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk → RUCHI identity resolution ladder
// ─────────────────────────────────────────────────────────────
// The resolver must never invent a link. Only a validated UUID returned by the
// same-origin route can produce `linked`; everything else degrades to a usable
// provisional id, so the person can still cook.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveClerkIdentity, IDENTITY_ENDPOINT } from "../identity-resolver";
import { resetProvisionalIdentitiesForTests } from "../provisional-identity";
import { isRuchiUserId, type ClerkIdentity } from "../identity";

const UUID_A = "3f1c2a44-9b7e-4c1d-8a2f-6d5b0e7c1a90";
const SUBJECT = "user_2abcDEFghiJKLmno";

const identity = (over: Partial<ClerkIdentity> = {}): ClerkIdentity => ({
  subject: SUBJECT,
  email: "asha@ruchi.test",
  emailVerified: true,
  displayName: null,
  ...over,
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const fetchMock = (body: unknown, status = 200) =>
  vi.fn(async () => jsonResponse(body, status)) as unknown as typeof fetch;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_Y2xlcmsucnVjaGkudGVzdA");
  // Accounts are an explicit opt-in; the key alone must not resolve identities.
  vi.stubEnv("NEXT_PUBLIC_CLERK_ENABLED", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetProvisionalIdentitiesForTests();
});

describe("resolveClerkIdentity", () => {
  it("links to the existing RUCHI UUID the server returns", async () => {
    const fetchImpl = fetchMock({ status: "linked", userId: UUID_A });
    const result = await resolveClerkIdentity(identity(), { fetchImpl });

    expect(result).toEqual({ status: "linked", userId: UUID_A, source: "ruchi" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calls = (fetchImpl as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock
      .calls;
    const [url, init] = calls[0]!;
    expect(url).toBe(IDENTITY_ENDPOINT);
    expect(init.method).toBe("POST");
    // The request carries no identity: the server can only answer for the
    // caller's own session.
    expect(init.body).toBeUndefined();
  });

  it("treats an unknown address as a new person", async () => {
    const fetchImpl = fetchMock({ status: "new" });
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("created");
    expect(result.source).toBe("provisional");
    expect(isRuchiUserId(result.userId)).toBe(true);
  });

  it("never claims on an unverified email — and never asks the server", async () => {
    const fetchImpl = fetchMock({ status: "linked", userId: UUID_A });
    const result = await resolveClerkIdentity(identity({ emailVerified: false }), { fetchImpl });
    expect(result.status).toBe("unverified");
    expect(result.source).toBe("provisional");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a server response that tries to use the subject as the id", async () => {
    const fetchImpl = fetchMock({ status: "linked", userId: SUBJECT });
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("unavailable");
    expect(result.userId).not.toBe(SUBJECT);
  });

  it("rejects a malformed id", async () => {
    const fetchImpl = fetchMock({ status: "linked", userId: "not-a-uuid" });
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("unavailable");
  });

  it("falls back to a provisional id on an HTTP failure", async () => {
    const fetchImpl = fetchMock({ status: "unauthorized" }, 401);
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("unavailable");
    expect(isRuchiUserId(result.userId)).toBe(true);
  });

  it("falls back on a network throw", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("unavailable");
  });

  it("falls back on an unparseable body", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("<html>nope</html>", { status: 200 }),
    ) as unknown as typeof fetch;
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("unavailable");
  });

  it("is unavailable (no network call) when Clerk is not configured", async () => {
    vi.unstubAllEnvs();
    const fetchImpl = fetchMock({ status: "linked", userId: UUID_A });
    const result = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(result.status).toBe("unavailable");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("keeps the same provisional id for the same subject across resolutions", async () => {
    const fetchImpl = fetchMock({ status: "new" });
    const first = await resolveClerkIdentity(identity(), { fetchImpl });
    const second = await resolveClerkIdentity(identity(), { fetchImpl });
    expect(first.userId).toBe(second.userId);
  });
});
