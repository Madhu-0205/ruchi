// ─────────────────────────────────────────────────────────────
// RUCHI — dev-only Clerk verification diagnostics
// ─────────────────────────────────────────────────────────────
// Diagnostic-only, development use. Never logged to users and never
// persisted. Explicitly excludes any secret: verification code, email,
// session token/JWT, cookie, trace id, or environment key.
//
// The goal is to make the generic "Something went wrong" banner
// debuggable without exposing secrets and without changing the auth
// architecture or the identity/resolver/DB layer.
export { isClerkAPIResponseError } from "@clerk/nextjs/errors";

type SignInStatus = string;
type SignUpStatus = string;

// Sanitized SDK error info for a ClerkAPIResponseError. Never includes
// trace id, email addresses, identifiers, or any other secret-bearing meta.
type SanitizedClerkSdkError = {
  kind: "clerk_api_response_error";
  code: string;
  status: number | undefined;
  message: string;
};

type DiagnosticEvent = {
  phase:
    | "verify_code_request"
    | "verify_code_response"
    | "transfer_create_request"
    | "transfer_create_response"
    | "finalize_decision";
  failureKind: string | null;
  sanitizedSdkError: SanitizedClerkSdkError | null;
  signInStatus: SignInStatus;
  signUpStatus: SignUpStatus;
  branch:
    | "success_sign_in"
    | "transfer_then_complete"
    | "transfer_not_complete"
    | "classified_error"
    | "unknown_error"
    | "no_error_unexpected_signin_state";
};

export function logClerkVerificationDiagnostic(event: DiagnosticEvent): void {
  if (typeof window === "undefined" || !window.console) return;
  // Keep it on one line and compact so it is easy to scan in the console
  // during a manual verification attempt.
  const encoded: Record<string, unknown> = {
    phase: event.phase,
    failureKind: event.failureKind,
    sdkError: event.sanitizedSdkError,
    signInStatus: event.signInStatus,
    signUpStatus: event.signUpStatus,
    branch: event.branch,
  };
  try {
    window.console.debug(
      "[ruchi:clerk-auth-diag]",
      JSON.stringify(encoded, null, 0),
    );
  } catch {
    // Diagnostic must never break the host app.
  }
}

// A tiny helper the card uses to pull safe status values out of the Clerk
// signal hooks. The status fields are strings/enums, not secrets.
export function readClerkStatuses({
  signIn,
  signUp,
}: {
  signIn: { status?: SignInStatus } | null;
  signUp: { status?: SignUpStatus } | null;
}): { signInStatus: SignInStatus; signUpStatus: SignUpStatus } {
  return {
    signInStatus: signIn?.status ?? "",
    signUpStatus: signUp?.status ?? "",
  };
}

// Diagnosis-only inspection of an `sign_up_if_missing_transfer` path.
// Returns the branch label only; does not change behavior.
export type TransferDiagnostic = {
  branch: "transfer_then_complete" | "transfer_not_complete";
  signUpStatus: SignUpStatus;
  reason: string;
};

export function diagnoseTransferOutcome({
  signUpStatus,
}: {
  signUpStatus: SignUpStatus;
}): TransferDiagnostic {
  // Only "complete" is a definitive success we can safely move forward from.
  if (signUpStatus === "complete") {
    return {
      branch: "transfer_then_complete",
      signUpStatus,
      reason: "signUp.status is complete, finalization is appropriate",
    };
  }
  return {
    branch: "transfer_not_complete",
    signUpStatus,
    reason:
      "signUp.create({ transfer: true }) returned without signUp.status === 'complete'",
  };
}
