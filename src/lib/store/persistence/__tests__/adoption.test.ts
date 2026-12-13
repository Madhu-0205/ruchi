// ─────────────────────────────────────────────────────────────
// RUCHI — adoption decision table (pure)
// ─────────────────────────────────────────────────────────────
// One test per policy branch. The decision function is the only place that may
// authorise handing this device's kitchen to an account, so every "no" is
// pinned here as firmly as the single "yes".

import { describe, expect, it } from "vitest";
import { decideAdoption, adoptionReasonCopy, type AdoptionInput } from "../adoption";
import type { IdentityResolution } from "@/lib/auth/identity";
import { UNOWNED_OWNER } from "../owner-key";

const UUID = "494ad308-532c-41ea-be17-b6e2438cee24";
const SUBJECT = "user_3LseMd9O6mfCHfGsITCTcl7s5cf";

const created: IdentityResolution = { status: "created", userId: UUID, source: "provisional" };
const linked: IdentityResolution = { status: "linked", userId: UUID, source: "ruchi" };
const unverified: IdentityResolution = { status: "unverified", userId: UUID, source: "provisional" };
const unavailable: IdentityResolution = { status: "unavailable", userId: UUID, source: "provisional" };

function input(over: Partial<AdoptionInput> = {}): AdoptionInput {
  return {
    resolution: created,
    accountId: UUID,
    subject: null,
    sourceKind: "unowned",
    sourceNonEmpty: true,
    target: { exists: false, nonEmpty: false },
    sourceKey: UNOWNED_OWNER,
    ...over,
  };
}

describe("created identity", () => {
  it("adopts when the destination is absent and the source has data", () => {
    expect(decideAdoption(input())).toEqual({ adopt: true, reason: "created" });
  });

  it("adopts into an existing EMPTY destination", () => {
    expect(
      decideAdoption(input({ target: { exists: true, nonEmpty: false } })),
    ).toEqual({ adopt: true, reason: "created" });
  });

  it("never overwrites an occupied destination", () => {
    expect(
      decideAdoption(input({ target: { exists: true, nonEmpty: true } })),
    ).toEqual({ adopt: false, reason: "destination-occupied" });
  });

  it("does nothing when the source is empty", () => {
    expect(decideAdoption(input({ sourceNonEmpty: false }))).toEqual({
      adopt: false,
      reason: "nothing-to-adopt",
    });
  });

  it("is idempotent once this exact copy was applied", () => {
    expect(
      decideAdoption(
        input({
          target: { exists: true, nonEmpty: true, adoptedFrom: UNOWNED_OWNER },
        }),
      ),
    ).toEqual({ adopt: false, reason: "already-adopted" });
  });
});

describe("non-created resolutions never adopt", () => {
  it("linked", () => {
    expect(decideAdoption(input({ resolution: linked }))).toEqual({
      adopt: false,
      reason: "linked",
    });
  });

  it("unverified", () => {
    expect(decideAdoption(input({ resolution: unverified }))).toEqual({
      adopt: false,
      reason: "unverified",
    });
  });

  it("unavailable", () => {
    expect(decideAdoption(input({ resolution: unavailable }))).toEqual({
      adopt: false,
      reason: "unavailable",
    });
  });
});

describe("identity safety", () => {
  it("refuses an opaque (non-UUID) account on the resolved path", () => {
    expect(decideAdoption(input({ accountId: "u1" }))).toEqual({
      adopt: false,
      reason: "invalid-account-id",
    });
  });

  it("refuses the Clerk subject as the account id", () => {
    expect(
      decideAdoption(
        input({
          accountId: SUBJECT,
          subject: SUBJECT,
          resolution: { status: "created", userId: SUBJECT, source: "provisional" },
        }),
      ),
    ).toEqual({ adopt: false, reason: "subject-as-id" });
  });

  it("refuses a resolution for a different account", () => {
    expect(
      decideAdoption(
        input({ resolution: { ...created, userId: "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a" } }),
      ),
    ).toEqual({ adopt: false, reason: "identity-mismatch" });
  });

  it("refuses when the source is not the unclaimed partition", () => {
    expect(decideAdoption(input({ sourceKind: "user" }))).toEqual({
      adopt: false,
      reason: "source-is-not-unclaimed",
    });
    expect(decideAdoption(input({ sourceKind: "legacy" }))).toEqual({
      adopt: false,
      reason: "source-is-not-unclaimed",
    });
  });
});

describe("legacy authority (no resolution)", () => {
  it("adopts only when its own ownership gate says the data is this account's", () => {
    expect(
      decideAdoption(
        input({
          resolution: null,
          accountId: "u1",
          legacyOwnership: true,
          target: { exists: true, nonEmpty: false },
          sourceKey: "user:u1",
        }),
      ),
    ).toEqual({ adopt: true, reason: "legacy-owner" });
  });

  it("never adopts for a foreign owner label", () => {
    expect(
      decideAdoption(input({ resolution: null, accountId: "u1", legacyOwnership: false })),
    ).toEqual({ adopt: false, reason: "no-resolution" });
  });
});

describe("copy", () => {
  it("explains the safe outcomes and stays silent for routine ones", () => {
    expect(adoptionReasonCopy("linked")).toMatch(/stays separate/i);
    expect(adoptionReasonCopy("unavailable")).toMatch(/left untouched/i);
    expect(adoptionReasonCopy("unverified")).toMatch(/verify your email/i);
    expect(adoptionReasonCopy("destination-occupied")).toMatch(/already has a kitchen/i);
    expect(adoptionReasonCopy("created")).toBeNull();
    expect(adoptionReasonCopy("nothing-to-adopt")).toBeNull();
  });
});
