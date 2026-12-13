// ─────────────────────────────────────────────────────────────
// RUCHI — server-side session verification
// ─────────────────────────────────────────────────────────────
// The helper answers with authentication facts only. 503 means "this build has
// no Clerk" (a deployment fact); 401 means "no valid session" (a user fact).
// Every SDK/transport failure must fail closed.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  clerkClient: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: h.auth,
  clerkClient: h.clerkClient,
}));

import { verifyClerkSession } from "../server-session";

const clerkUser = (over: Record<string, unknown> = {}) => ({
  id: "user_2abc",
  firstName: "Asha",
  lastName: "Rao",
  username: null,
  primaryEmailAddressId: "idn_1",
  emailAddresses: [
    { id: "idn_1", emailAddress: "asha@ruchi.test", verification: { status: "verified" } },
  ],
  ...over,
});

beforeEach(() => {
  h.auth.mockReset();
  h.clerkClient.mockReset();
  h.getUser.mockReset();
  h.clerkClient.mockResolvedValue({ users: { getUser: h.getUser } });
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_Y2xlcmsucnVjaGkudGVzdA");
  vi.stubEnv("NEXT_PUBLIC_CLERK_ENABLED", "true");
});

describe("verifyClerkSession", () => {
  it("reports 503 when Clerk is not configured in this build", async () => {
    vi.unstubAllEnvs();
    const result = await verifyClerkSession();
    expect(result).toEqual({ ok: false, status: 503 });
    expect(h.auth).not.toHaveBeenCalled();
  });

  it("reports 503 when a key is present but accounts are not switched on", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_ENABLED", "");
    const result = await verifyClerkSession();
    expect(result).toEqual({ ok: false, status: 503 });
    expect(h.auth).not.toHaveBeenCalled();
  });

  it("reports 401 when there is no session", async () => {
    h.auth.mockResolvedValue({ userId: null });
    const result = await verifyClerkSession();
    expect(result).toEqual({ ok: false, status: 401 });
  });

  it("returns the verified subject and verification state", async () => {
    h.auth.mockResolvedValue({ userId: "user_2abc" });
    h.getUser.mockResolvedValue(clerkUser());

    const result = await verifyClerkSession();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.session.subject).toBe("user_2abc");
    expect(result.session.email).toBe("asha@ruchi.test");
    expect(result.session.emailVerified).toBe(true);
    expect(result.session.displayName).toBe("Asha Rao");
  });

  it("marks an unverified primary email as unverified", async () => {
    h.auth.mockResolvedValue({ userId: "user_2abc" });
    h.getUser.mockResolvedValue(
      clerkUser({
        emailAddresses: [
          { id: "idn_1", emailAddress: "asha@ruchi.test", verification: { status: "unverified" } },
        ],
      }),
    );

    const result = await verifyClerkSession();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.session.emailVerified).toBe(false);
  });

  it("falls back to the first address when no primary is set", async () => {
    h.auth.mockResolvedValue({ userId: "user_2abc" });
    h.getUser.mockResolvedValue(clerkUser({ primaryEmailAddressId: null }));
    const result = await verifyClerkSession();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.session.email).toBe("asha@ruchi.test");
  });

  it("fails closed when the SDK throws", async () => {
    h.auth.mockRejectedValue(new Error("boom"));
    expect(await verifyClerkSession()).toEqual({ ok: false, status: 401 });
  });

  it("fails closed when the user lookup throws", async () => {
    h.auth.mockResolvedValue({ userId: "user_2abc" });
    h.getUser.mockRejectedValue(new Error("boom"));
    expect(await verifyClerkSession()).toEqual({ ok: false, status: 401 });
  });

  it("uses the session subject, never a client-supplied value", async () => {
    // There is no parameter to pass an id — this pins the shape of the API.
    h.auth.mockResolvedValue({ userId: "user_from_session" });
    h.getUser.mockResolvedValue(clerkUser({ id: "user_from_session" }));
    const result = await verifyClerkSession();
    expect(result.ok && result.session.subject).toBe("user_from_session");
    expect(h.getUser).toHaveBeenCalledWith("user_from_session");
  });
});
