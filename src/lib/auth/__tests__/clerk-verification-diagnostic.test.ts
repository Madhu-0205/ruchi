// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk verification diagnostic tests
// ─────────────────────────────────────────────────────────────
// These tests cover the dev-only diagnostic helpers and the transfer
// outcome decision. They are deliberately narrow: they do not exercise
// the network path, the identity resolver, or the real sign-in/sign-up
// hooks. Those remain covered elsewhere.
import { describe, expect, it } from "vitest";
import {
  readClerkStatuses,
  logClerkVerificationDiagnostic,
  diagnoseTransferOutcome,
} from "../clerk-verification-diagnostic";

describe("readClerkStatuses", () => {
  it("returns empty strings when hooks have no status", () => {
    expect(
      readClerkStatuses({ signIn: null, signUp: null }),
    ).toEqual({ signInStatus: "", signUpStatus: "" });
  });

  it("reads status values when present", () => {
    expect(
      readClerkStatuses({
        signIn: { status: "complete" },
        signUp: { status: "needs_first_name" },
      }),
    ).toEqual({ signInStatus: "complete", signUpStatus: "needs_first_name" });
  });
});

describe("diagnoseTransferOutcome", () => {
  it("reports transfer_then_complete when signUp.status is complete", () => {
    expect(diagnoseTransferOutcome({ signUpStatus: "complete" })).toEqual({
      branch: "transfer_then_complete",
      signUpStatus: "complete",
      reason:
        "signUp.status is complete, finalization is appropriate",
    });
  });

  it("reports transfer_not_complete for other sign-up statuses", () => {
    expect(
      diagnoseTransferOutcome({ signUpStatus: "needs_first_name" }),
    ).toEqual({
      branch: "transfer_not_complete",
      signUpStatus: "needs_first_name",
      reason:
        "signUp.create({ transfer: true }) returned without signUp.status === 'complete'",
    });
  });

  it("reports transfer_not_complete for an unknown sign-up status", () => {
    expect(
      diagnoseTransferOutcome({ signUpStatus: "some_futures_state" }),
    ).toEqual({
      branch: "transfer_not_complete",
      signUpStatus: "some_futures_state",
      reason:
        "signUp.create({ transfer: true }) returned without signUp.status === 'complete'",
    });
  });
});

describe("diagnostic public contract", () => {
  it("exposes the expected diagnostic helpers", async () => {
    const mod = await import("../clerk-verification-diagnostic");
    expect(typeof mod.logClerkVerificationDiagnostic).toBe("function");
    expect(typeof mod.readClerkStatuses).toBe("function");
    expect(typeof mod.diagnoseTransferOutcome).toBe("function");
    expect(typeof mod.isClerkAPIResponseError).toBe("function");
  });
});

describe("logClerkVerificationDiagnostic", () => {
  it("is a stable no-op on the server and does not throw", () => {
    // In Node there is no window, so the diagnostic should quietly do nothing.
    expect(() =>
      logClerkVerificationDiagnostic({
        phase: "verify_code_response",
        failureKind: "error",
        sanitizedSdkError: null,
        signInStatus: "",
        signUpStatus: "",
        branch: "unknown_error",
      }),
    ).not.toThrow();
  });
});
