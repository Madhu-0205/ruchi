// ─────────────────────────────────────────────────────────────
// RUCHI — step timer persistence
// ─────────────────────────────────────────────────────────────
// The timer is stored per recipe step. A running timer stores its DEADLINE,
// not only the seconds left, so a reload (or an iOS background kill) resumes
// from the real end time instead of restarting the step. A paused timer
// stores its remaining seconds and stays paused.
//
// These helpers are pure and storage-injected so the restore rules can be
// tested without a browser.

export interface StoredTimer {
  /** Seconds left when the snapshot was written. */
  remaining: number;
  /** Absolute end time (ms) while running; null while paused. */
  endsAt: number | null;
}

export const TIMER_KEY_PREFIX = "ruchi.timer.v1:";

export function timerKey(key: string): string {
  return `${TIMER_KEY_PREFIX}${key}`;
}

export function parseStoredTimer(raw: string | null): StoredTimer | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredTimer>;
    if (typeof parsed.remaining !== "number" || !Number.isFinite(parsed.remaining)) {
      return null;
    }
    return {
      remaining: Math.max(0, Math.round(parsed.remaining)),
      endsAt:
        typeof parsed.endsAt === "number" && Number.isFinite(parsed.endsAt)
          ? parsed.endsAt
          : null,
    };
  } catch {
    return null;
  }
}

export const memoryTimerStorage: Record<string, string> = {};

function defaultStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStoredTimer(
  key: string | undefined,
  storage = defaultStorage(),
): StoredTimer | null {
  if (!key || !storage) return null;
  try {
    return parseStoredTimer(storage.getItem(timerKey(key)));
  } catch {
    return null;
  }
}

export function writeStoredTimer(
  key: string,
  value: StoredTimer,
  storage = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(timerKey(key), JSON.stringify(value));
  } catch {
    // Private mode / full storage: the timer still runs in memory.
  }
}

export function clearStoredTimer(key: string, storage = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(timerKey(key));
  } catch {
    // ignore
  }
}

export interface RestoredTimer {
  remaining: number | null;
  running: boolean;
}

/**
 * The one restore rule, shared by the first render and every step change.
 *
 *   no timer        → full length, stopped
 *   running timer   → seconds until its deadline, still running (or finished)
 *   paused timer    → its stored seconds, still paused
 *   longer step     → never more than the step's own length
 */
export function restoredTimer(
  stored: StoredTimer | null,
  minutes: number | undefined,
  now: number,
): RestoredTimer {
  if (!minutes || minutes <= 0) return { remaining: null, running: false };
  const total = minutes * 60;
  if (!stored) return { remaining: total, running: false };

  if (stored.endsAt !== null) {
    const remaining = Math.max(0, Math.ceil((stored.endsAt - now) / 1000));
    return { remaining, running: remaining > 0 };
  }

  return { remaining: Math.min(total, Math.max(0, stored.remaining)), running: false };
}
