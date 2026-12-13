import { describe, expect, it } from "vitest";
import {
  clearStoredTimer,
  parseStoredTimer,
  readStoredTimer,
  restoredTimer,
  timerKey,
  writeStoredTimer,
} from "../timer";

function storage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe("step timer restore", () => {
  it("starts a fresh step at full length, stopped", () => {
    expect(restoredTimer(null, 5, 1_000)).toEqual({ remaining: 300, running: false });
  });

  it("resumes a running timer from its deadline, including closed-tab time", () => {
    const now = 1_000_000;
    const stored = { remaining: 240, endsAt: now + 90_000 };
    const result = restoredTimer(stored, 5, now);
    expect(result.running).toBe(true);
    // 90 seconds left, not the 240 seconds the snapshot stored.
    expect(result.remaining).toBe(90);
  });

  it("keeps a paused timer paused at its stored remainder", () => {
    expect(restoredTimer({ remaining: 75, endsAt: null }, 5, 0)).toEqual({
      remaining: 75,
      running: false,
    });
  });

  it("reports an expired timer as finished and stopped", () => {
    const now = 2_000_000;
    const result = restoredTimer({ remaining: 30, endsAt: now - 5_000 }, 5, now);
    expect(result).toEqual({ remaining: 0, running: false });
  });

  it("never restores more than the step's own length", () => {
    expect(restoredTimer({ remaining: 9_999, endsAt: null }, 2, 0)).toEqual({
      remaining: 120,
      running: false,
    });
  });

  it("round-trips through storage and clears without leaving a stale deadline", () => {
    const store = storage();
    writeStoredTimer("maggi:2", { remaining: 45, endsAt: 123_456 }, store);
    expect(readStoredTimer("maggi:2", store)).toEqual({ remaining: 45, endsAt: 123_456 });
    clearStoredTimer("maggi:2", store);
    expect(readStoredTimer("maggi:2", store)).toBeNull();
  });

  it("ignores corrupt snapshots instead of inventing a timer", () => {
    expect(parseStoredTimer("{not json")).toBeNull();
    expect(parseStoredTimer(JSON.stringify({ remaining: "x" }))).toBeNull();
    expect(timerKey("a:1")).toBe("ruchi.timer.v1:a:1");
  });
});
