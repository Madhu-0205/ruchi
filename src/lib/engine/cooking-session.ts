// ─────────────────────────────────────────────────────────────
// RUCHI — cooking session outcomes (pure, testable)
// ─────────────────────────────────────────────────────────────
// A cooking session may end in exactly two ways:
//   • completion  → record the meal once
//   • exit/stop   → never record a meal; preserve resumable progress
//
// These helpers are the single source of truth for that distinction. The
// screen renders them; it does not re-derive the rules inline.

export interface ExitOutcome {
  /** Exiting early NEVER records a completed meal. */
  recordCompletion: false;
  /** Whether the current step should be preserved as a paused session. */
  pause: boolean;
  /** True when the user confirmed Stop: the saved cook is dropped, not kept. */
  discard: boolean;
}

/**
 * Exit semantics (unchanged from the existing product behaviour):
 * step 0 has nothing meaningful to resume; any later step is preserved.
 * A confirmed Stop is an explicit exit: it discards the saved cook at
 * every step, including step 0, so a reload cannot resurrect it.
 */
export function exitOutcome(stepIndex: number, stepCount: number, confirmedStop = false): ExitOutcome {
  if (confirmedStop) {
    return { recordCompletion: false, pause: false, discard: true };
  }
  return {
    recordCompletion: false,
    pause: stepIndex > 0 && stepIndex < stepCount,
    discard: false,
  };
}

/**
 * A completion may be recorded only once per cooking session.
 *
 * The claim is intentionally synchronous: React state updates after render,
 * so two activations in the same tick could both observe "not recorded yet".
 * The component calls `claim()` directly before every write; only the first
 * caller gets `true`.
 */
export interface CompletionGuard {
  claim(): boolean;
  /** Start a genuinely new cook ("Cook it again"). */
  reset(): void;
  readonly claimed: boolean;
}

export function createCompletionGuard(): CompletionGuard {
  let claimed = false;
  return {
    claim() {
      if (claimed) return false;
      claimed = true;
      return true;
    },
    reset() {
      claimed = false;
    },
    get claimed() {
      return claimed;
    },
  };
}

/** The label shown on the “Exit / Back” button that returns the user to the home screen after cooking completion. */
export const COMPLETION_EXIT_LABEL = "Back to home";
