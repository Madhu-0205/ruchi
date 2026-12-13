// ─────────────────────────────────────────────────────────────
// RUCHI — canonical identity rules (Phase 2.2 §6, R1–R10)
// ─────────────────────────────────────────────────────────────
// These are the rules that decide whether a device's cooking history is kept
// or discarded, and whether a Clerk subject can masquerade as a RUCHI id.
// They are pure functions on purpose: no SDK, no network, no store.

import { afterEach, describe, expect, it } from "vitest";
import {
  accountUserFromIdentity,
  anonOwnerFor,
  displayNameFor,
  isRuchiUserId,
  normaliseEmail,
  ownsLocalData,
  sameEmail,
  type ClerkIdentity,
} from "../identity";
import {
  provisionalUserIdFor,
  hasProvisionalUserId,
  remapLocalOwner,
  resetProvisionalIdentitiesForTests,
} from "../provisional-identity";

const UUID_A = "3f1c2a44-9b7e-4c1d-8a2f-6d5b0e7c1a90";
const UUID_B = "a2d4e6f8-1b3c-4d5e-9f00-7a8b9c0d1e2f";
const SUBJECT = "user_2abcDEFghiJKLmno";

const identity = (over: Partial<ClerkIdentity> = {}): ClerkIdentity => ({
  subject: SUBJECT,
  email: "Asha@Ruchi.test",
  emailVerified: true,
  displayName: null,
  ...over,
});

afterEach(() => {
  resetProvisionalIdentitiesForTests();
});

describe("ownsLocalData — the one gate that preserves or discards local history", () => {
  it("a fresh device owns nothing yet, so anything may claim it", () => {
    expect(ownsLocalData(null, UUID_A)).toBe(true);
  });

  it("the same account returning keeps its local data", () => {
    expect(ownsLocalData(UUID_A, UUID_A)).toBe(true);
  });

  it("the same account's guest era keeps its local data", () => {
    expect(ownsLocalData(`anon:${UUID_A}`, UUID_A)).toBe(true);
  });

  it("a different account does not inherit local data", () => {
    expect(ownsLocalData(UUID_A, UUID_B)).toBe(false);
  });

  it("another account's guest era does not inherit either", () => {
    expect(ownsLocalData(`anon:${UUID_A}`, UUID_B)).toBe(false);
  });

  it("ownership is exact — a prefix or near-match is not ownership", () => {
    expect(ownsLocalData(UUID_A.slice(0, 8), UUID_A)).toBe(false);
    expect(ownsLocalData(`anon:${UUID_A}x`, UUID_A)).toBe(false);
  });

  it("the signed-out label is derived, not guessed", () => {
    expect(anonOwnerFor(UUID_A)).toBe(`anon:${UUID_A}`);
  });
});

describe("AccountUser construction — the Clerk subject never becomes an id", () => {
  it("uses the resolved RUCHI id and normalises the email", () => {
    const account = accountUserFromIdentity(identity(), {
      status: "linked",
      userId: UUID_A,
      source: "ruchi",
    });
    expect(account.id).toBe(UUID_A);
    expect(account.email).toBe("asha@ruchi.test");
    expect(account.displayName).toBe("asha");
  });

  it("refuses a resolution whose id is the Clerk subject", () => {
    expect(() =>
      accountUserFromIdentity(identity(), {
        status: "linked",
        userId: SUBJECT,
        source: "ruchi",
      }),
    ).toThrow(/subject must never be used/i);
  });

  it("refuses an empty id rather than producing an account nobody can own", () => {
    expect(() =>
      accountUserFromIdentity(identity(), { status: "linked", userId: "", source: "ruchi" }),
    ).toThrow();
  });

  it("prefers an explicit display name over the email prefix", () => {
    const account = accountUserFromIdentity(identity({ displayName: "Asha R" }), {
      status: "created",
      userId: UUID_A,
      source: "provisional",
    });
    expect(account.displayName).toBe("Asha R");
  });
});

describe("id and email primitives", () => {
  it("accepts canonical UUIDs and nothing else", () => {
    expect(isRuchiUserId(UUID_A)).toBe(true);
    expect(isRuchiUserId(SUBJECT)).toBe(false);
    expect(isRuchiUserId("")).toBe(false);
    expect(isRuchiUserId(null)).toBe(false);
    expect(isRuchiUserId(`${UUID_A} `)).toBe(false);
  });

  it("normalises the way identity comparisons require", () => {
    expect(normaliseEmail("  Asha@Ruchi.TEST ")).toBe("asha@ruchi.test");
    expect(normaliseEmail("")).toBeNull();
    expect(normaliseEmail(null)).toBeNull();
  });

  it("two missing emails are not the same person", () => {
    expect(sameEmail(null, null)).toBe(false);
    expect(sameEmail("a@b.test", "A@B.test")).toBe(true);
    expect(sameEmail("a@b.test", "c@b.test")).toBe(false);
  });

  it("display name falls back to the email prefix, then to null", () => {
    expect(displayNameFor("asha@ruchi.test")).toBe("asha");
    expect(displayNameFor(null)).toBeNull();
    expect(displayNameFor("", "  ")).toBeNull();
  });
});

describe("provisional identity (documented Phase 3.1 development adapter)", () => {
  it("is stable for a subject across calls", () => {
    const first = provisionalUserIdFor(SUBJECT);
    const second = provisionalUserIdFor(SUBJECT);
    expect(first).toBe(second);
    expect(isRuchiUserId(first)).toBe(true);
  });

  it("is isolated per subject — no shared fallback", () => {
    const a = provisionalUserIdFor(SUBJECT);
    const b = provisionalUserIdFor("user_other");
    expect(a).not.toBe(b);
    expect(hasProvisionalUserId(SUBJECT)).toBe(true);
    expect(hasProvisionalUserId("user_never_seen")).toBe(false);
  });

  it("is never derived from the subject itself", () => {
    const id = provisionalUserIdFor(SUBJECT);
    expect(id).not.toBe(SUBJECT);
    expect(id).not.toContain("2abcDEF");
  });

  it("exposes the Phase 3.2 remap hook with both ends explicit", () => {
    expect(remapLocalOwner("prov-1", UUID_A)).toEqual({ from: "prov-1", to: UUID_A });
  });
});
