// ─────────────────────────────────────────────────────────────
// RUCHI — one-time adoption decision (Phase P1, pure)
// ─────────────────────────────────────────────────────────────
// The ONLY place that decides whether this device's unclaimed kitchen may be
// handed to an account. No I/O, no store import, so every branch is testable
// and every caller (store, tests, a future resolver) shares one answer.
//
// Approved policy (final):
//
//   created      may adopt — but only after the destination is proven safe:
//                canonical UUID, not the Clerk subject, matching the resolved
//                id, source non-empty, destination absent or empty, and this
//                exact copy not already applied.
//   linked       never adopts. The device's unclaimed data stays separate.
//   unverified   never adopts.
//   unavailable  never adopts, and ownership does not change.
//   none         no identity resolution at all (the legacy Supabase authority).
//                The store passes its own ownership gate as `legacyOwnership`;
//                adoption still needs an empty destination.
//
// Nothing here reads an email, and nothing merges two accounts.

import { isRuchiUserId, type IdentityResolution } from "@/lib/auth/identity";
import type { OwnerKind } from "./owner-key";

export type AdoptionReason =
  | "created"
  | "legacy-owner"
  | "linked"
  | "unverified"
  | "unavailable"
  | "no-resolution"
  | "invalid-account-id"
  | "subject-as-id"
  | "identity-mismatch"
  | "nothing-to-adopt"
  | "destination-occupied"
  | "already-adopted"
  | "source-is-not-unclaimed"
  /** Decided to adopt, but the copy could not be completed on this device. */
  | "adoption-incomplete";

export interface DestinationState {
  exists: boolean;
  nonEmpty: boolean;
  /** Present when this partition was already created by a previous adoption. */
  adoptedFrom?: string;
}

export interface AdoptionInput {
  /** The identity resolution from the bridge, or null on the legacy authority. */
  resolution: IdentityResolution | null;
  /** `AccountUser.id` — the canonical RUCHI id that is being applied. */
  accountId: string;
  /** The Clerk subject, when the Clerk authority supplied one. */
  subject?: string | null;
  /** Legacy (non-Clerk) ownership gate result; ignored when resolution exists. */
  legacyOwnership?: boolean;
  /** Kind of the source partition (must be the unclaimed one to be adoptable). */
  sourceKind: OwnerKind;
  /** True when the unclaimed partition holds anything a user would miss. */
  sourceNonEmpty: boolean;
  target: DestinationState;
  /** The source key, recorded as provenance. */
  sourceKey: string;
}

export interface AdoptionDecision {
  adopt: boolean;
  reason: AdoptionReason;
}

/** A destination is safe only when it holds nothing yet. */
function destinationIsFree(target: DestinationState, sourceKey: string): boolean {
  if (!target.exists) return true;
  if (target.adoptedFrom === sourceKey) return true; // idempotent re-run
  return target.nonEmpty === false;
}

export function decideAdoption(input: AdoptionInput): AdoptionDecision {
  const { resolution, accountId, target, sourceNonEmpty, sourceKind, sourceKey } = input;

  if (sourceKind !== "unowned") return { adopt: false, reason: "source-is-not-unclaimed" };
  if (!accountId) return { adopt: false, reason: "invalid-account-id" };
  if (input.subject && accountId === input.subject) {
    return { adopt: false, reason: "subject-as-id" };
  }

  if (!sourceNonEmpty) return { adopt: false, reason: "nothing-to-adopt" };

  if (target.exists && target.adoptedFrom === sourceKey) {
    return { adopt: false, reason: "already-adopted" };
  }

  if (!destinationIsFree(target, sourceKey)) {
    return { adopt: false, reason: "destination-occupied" };
  }

  if (resolution) {
    // The resolved path is strictly canonical: a RUCHI UUID, never the subject.
    if (!isRuchiUserId(accountId)) return { adopt: false, reason: "invalid-account-id" };
    if (resolution.userId !== accountId) return { adopt: false, reason: "identity-mismatch" };
    switch (resolution.status) {
      case "created":
        return { adopt: true, reason: "created" };
      case "linked":
        return { adopt: false, reason: "linked" };
      case "unverified":
        return { adopt: false, reason: "unverified" };
      case "unavailable":
        return { adopt: false, reason: "unavailable" };
      default:
        return { adopt: false, reason: "no-resolution" };
    }
  }

  // Legacy authority: the session id is already server-verified, so the
  // pre-P1 ownership gate is the strictest signal available here.
  return input.legacyOwnership === true
    ? { adopt: true, reason: "legacy-owner" }
    : { adopt: false, reason: "no-resolution" };
}

/** Human-readable, non-technical copy for the recovery surface. */
export function adoptionReasonCopy(reason: AdoptionReason): string | null {
  switch (reason) {
    case "linked":
      return "This device has a kitchen of its own. It stays separate from your account.";
    case "unverified":
      return "Verify your email to link this device's kitchen to your account.";
    case "unavailable":
      return "We couldn't confirm this account right now, so your device's kitchen was left untouched.";
    case "destination-occupied":
      return "This account already has a kitchen on this device. Your separate device kitchen was kept.";
    case "adoption-incomplete":
      return "We couldn't finish moving this device's kitchen into your account, so it was left on this device. Try signing in again.";
    default:
      return null;
  }
}
