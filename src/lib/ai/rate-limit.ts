// ─────────────────────────────────────────────────────────────
// RUCHI — in-process rate limiter (server-only)
// ─────────────────────────────────────────────────────────────
// Ask RUCHI spends real model quota per question, so the route bounds how
// often one caller can ask. This is a per-instance sliding window: on a
// multi-instance deployment it limits each instance separately, which is
// enough to stop a single client from looping, and it is honest about what
// it is (no shared store, no false claim of global enforcement).
//
// The implementation is pure and clock-injected so the window behaviour can
// be tested without sleeping.

export interface RateLimiterOptions {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Maximum allowed hits inside one window. */
  max: number;
  /** Upper bound on tracked keys; the oldest key is evicted first. */
  maxKeys?: number;
}

export interface RateLimitVerdict {
  allowed: boolean;
  /** Hits still available in the current window (0 when blocked). */
  remaining: number;
  /** How long until the caller may try again (0 when allowed). */
  retryAfterMs: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitVerdict;
  /** Drop all state — used by tests. */
  reset(): void;
  /** Number of tracked keys (diagnostics + tests). */
  size(): number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { windowMs, max } = options;
  const maxKeys = options.maxKeys ?? 5_000;
  // Insertion order is the eviction order: Map preserves it.
  const hits = new Map<string, number[]>();

  function prune(times: number[], now: number): number[] {
    const cutoff = now - windowMs;
    let i = 0;
    while (i < times.length && times[i]! <= cutoff) i += 1;
    return i === 0 ? times : times.slice(i);
  }

  return {
    check(key: string, now: number = Date.now()): RateLimitVerdict {
      const recent = prune(hits.get(key) ?? [], now);

      if (recent.length >= max) {
        hits.set(key, recent);
        const oldest = recent[0] ?? now;
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(0, oldest + windowMs - now),
        };
      }

      recent.push(now);
      // Re-insert so the key moves to the end of the eviction order.
      hits.delete(key);
      hits.set(key, recent);

      if (hits.size > maxKeys) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }

      return { allowed: true, remaining: Math.max(0, max - recent.length), retryAfterMs: 0 };
    },

    reset() {
      hits.clear();
    },

    size() {
      return hits.size;
    },
  };
}

/** Ask RUCHI: 12 questions a minute and 120 an hour, per caller. */
export const ASK_RATE_LIMITS = {
  perMinute: createRateLimiter({ windowMs: 60_000, max: 12 }),
  perHour: createRateLimiter({ windowMs: 3_600_000, max: 120 }),
} as const;

export interface AskQuotaVerdict {
  allowed: boolean;
  retryAfterMs: number;
}

/**
 * Check both windows for one caller. A rejected minute window still records
 * nothing in the hour window, so a burst cannot consume an hourly budget it
 * never used.
 */
export function checkAskQuota(userKey: string, now: number = Date.now()): AskQuotaVerdict {
  const minute = ASK_RATE_LIMITS.perMinute.check(userKey, now);
  if (!minute.allowed) {
    return { allowed: false, retryAfterMs: minute.retryAfterMs };
  }
  const hour = ASK_RATE_LIMITS.perHour.check(userKey, now);
  if (!hour.allowed) {
    return { allowed: false, retryAfterMs: hour.retryAfterMs };
  }
  return { allowed: true, retryAfterMs: 0 };
}
