import { describe, expect, it } from "vitest";
import { COMPLETION_EXIT_LABEL, createCompletionGuard, exitOutcome } from "@/lib/engine/cooking-session";

describe("cooking session exits", () => {
  it("COMPLETION_EXIT_LABEL is the expected back label", () => {
    expect(COMPLETION_EXIT_LABEL).toBe("Back to home");
  });

  it("first-step exit records nothing and does not pause", () => {
    expect(exitOutcome(0, 6)).toEqual({ recordCompletion: false, pause: false, discard: false });
  });

  it("middle-step exit records nothing and preserves the paused step", () => {
    expect(exitOutcome(3, 6)).toEqual({ recordCompletion: false, pause: true, discard: false });
  });

  it("exiting from the final step still never records completion", () => {
    expect(exitOutcome(5, 6)).toEqual({ recordCompletion: false, pause: true, discard: false });
  });

  it("confirmed Stop discards the saved cook at every step", () => {
    expect(exitOutcome(0, 6, true)).toEqual({ recordCompletion: false, pause: false, discard: true });
    expect(exitOutcome(3, 6, true)).toEqual({ recordCompletion: false, pause: false, discard: true });
    expect(exitOutcome(5, 6, true)).toEqual({ recordCompletion: false, pause: false, discard: true });
  });
});

describe("cooking completion guard", () => {
  it("first final-step completion claims the write", () => {
    const guard = createCompletionGuard();
    expect(guard.claim()).toBe(true);
    expect(guard.claimed).toBe(true);
  });

  it("rapid repeated activation cannot claim twice", () => {
    const guard = createCompletionGuard();
    const results = [guard.claim(), guard.claim(), guard.claim(), guard.claim()];
    expect(results).toEqual([true, false, false, false]);
  });

  it("re-rendering without an explicit reset cannot re-claim", () => {
    const guard = createCompletionGuard();
    expect(guard.claim()).toBe(true);
    // The component keeps this guard in a ref across renders, so calling the
    // action again after a render still hits the same claimed instance.
    expect(guard.claim()).toBe(false);
    expect(guard.claimed).toBe(true);
  });

  it("an explicit new cook resets the guard once", () => {
    const guard = createCompletionGuard();
    expect(guard.claim()).toBe(true);
    guard.reset();
    expect(guard.claim()).toBe(true);
    expect(guard.claim()).toBe(false);
  });

  it("separate cooks do not share a guard", () => {
    const first = createCompletionGuard();
    const second = createCompletionGuard();
    expect(first.claim()).toBe(true);
    expect(second.claim()).toBe(true);
  });

  it("exit and Stop cooking never record completion", () => {
    expect(exitOutcome(0, 6).recordCompletion).toBe(false);
    expect(exitOutcome(3, 6).recordCompletion).toBe(false);
    expect(exitOutcome(5, 6).recordCompletion).toBe(false);
  });
});
