import { describe, expect, it, vi } from "vitest";
import {
  buildTimerSchedule,
  createCancelToken,
  hashCancelToken,
  isTimerId,
  processDueTimers,
  type TimerPushRow,
  type TimerPushStore,
} from "../timer-push-server";
import { buildTimerPushPayload } from "@/lib/notifications/web-push";

const NOW = new Date("2026-12-15T12:00:00.000Z").getTime();
const SUB = { endpoint: "https://push.example/timer-sub", keys: { p256dh: "k", auth: "a" } };

function row(overrides: Partial<TimerPushRow> = {}): TimerPushRow {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    timer_tag: "ruchi-timer:plain-dosa:0",
    recipe_id: "plain-dosa",
    step_index: 0,
    step_count: 3,
    deadline: new Date(NOW - 1000).toISOString(),
    title: "Time's up — Plain Dosa",
    body: "Step 1 of 3: give it a look — the pan decides, not the clock.",
    deep_link: "/?resume=plain-dosa",
    subscription: SUB,
    subscription_endpoint: SUB.endpoint,
    cancel_token_hash: "hash",
    status: "pending",
    attempts: 0,
    created_at: new Date(NOW - 60_000).toISOString(),
    updated_at: new Date(NOW - 60_000).toISOString(),
    sent_at: null,
    ...overrides,
  };
}

function fakeStore(rows: TimerPushRow[] = [], claimable = true) {
  const state = {
    rows,
    claimed: new Set<string>(),
    updates: new Map<string, Record<string, unknown>>(),
    pruned: false,
    pruneCutoff: "",
  };
  const store: TimerPushStore = {
    findDue: vi.fn(async () => ({ rows: state.rows, error: null })),
    claim: vi.fn(async (id: string) => {
      if (!claimable || state.claimed.has(id)) return false;
      state.claimed.add(id);
      return true;
    }),
    settle: vi.fn(async (id: string, patch: Record<string, unknown>) => {
      state.updates.set(id, patch);
    }),
    cancelPendingForEndpoint: vi.fn(async () => {}),
    pruneBefore: vi.fn(async (cutoff: string) => {
      state.pruned = true;
      state.pruneCutoff = cutoff;
    }),
  };
  return { store, state };
}

describe("buildTimerSchedule", () => {
  it("builds canonical timer copy from the recipe catalog", () => {
    const result = buildTimerSchedule(
      { recipeId: "plain-dosa", stepIndex: 0, deadline: NOW + 60_000, subscription: SUB },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.schedule).toMatchObject({
      timer_tag: "ruchi-timer:plain-dosa:0",
      recipe_id: "plain-dosa",
      step_index: 0,
      title: "Time's up — Plain Dosa",
      body: "Step 1 of 3: give it a look — the pan decides, not the clock.",
      deep_link: "/?resume=plain-dosa",
      subscription_endpoint: SUB.endpoint,
    });
    expect(result.schedule.deadline).toBe(new Date(NOW + 60_000).toISOString());
  });

  it("rejects unknown recipes, bad steps, past or far deadlines and bad subscriptions", () => {
    const base = { recipeId: "plain-dosa", stepIndex: 0, deadline: NOW + 60_000, subscription: SUB };
    expect(buildTimerSchedule(null, NOW)).toEqual({ ok: false, error: "bad-request" });
    expect(buildTimerSchedule({ ...base, recipeId: "no-such-recipe" }, NOW)).toEqual({
      ok: false,
      error: "unknown-recipe",
    });
    expect(buildTimerSchedule({ ...base, stepIndex: 99 }, NOW)).toEqual({
      ok: false,
      error: "bad-step",
    });
    expect(buildTimerSchedule({ ...base, stepIndex: -1 }, NOW)).toEqual({
      ok: false,
      error: "bad-step",
    });
    expect(buildTimerSchedule({ ...base, deadline: NOW - 1 }, NOW)).toEqual({
      ok: false,
      error: "deadline-passed",
    });
    expect(buildTimerSchedule({ ...base, deadline: NOW + 7 * 60 * 60 * 1000 }, NOW)).toEqual({
      ok: false,
      error: "deadline-too-far",
    });
    expect(
      buildTimerSchedule({ ...base, subscription: { endpoint: "http://insecure" } }, NOW),
    ).toEqual({ ok: false, error: "bad-subscription" });
  });
});

describe("cancel token helpers", () => {
  it("creates a high-entropy token and stores only its hash", () => {
    const token = createCancelToken();
    expect(token.length).toBeGreaterThanOrEqual(30);
    expect(hashCancelToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCancelToken(token)).not.toBe(token);
    expect(hashCancelToken(token)).toBe(hashCancelToken(token));
    expect(createCancelToken()).not.toBe(token);
  });

  it("accepts only UUID timer ids", () => {
    expect(isTimerId("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isTimerId("not-a-uuid")).toBe(false);
  });
});

describe("timer push payload", () => {
  it("carries the timer tag/kind so hidden and server alerts collapse", () => {
    const payload = buildTimerPushPayload({
      subscription: SUB,
      timer_tag: "ruchi-timer:plain-dosa:0",
      recipe_id: "plain-dosa",
      title: "Time's up — Plain Dosa",
      body: "Step 1 of 3: give it a look — the pan decides, not the clock.",
      deep_link: "/?resume=plain-dosa",
      deadline: new Date(NOW).toISOString(),
    });
    expect(payload).toEqual({
      title: "Time's up — Plain Dosa",
      body: "Step 1 of 3: give it a look — the pan decides, not the clock.",
      deepLink: "/?resume=plain-dosa",
      contextType: "timer",
      tag: "ruchi-timer:plain-dosa:0",
      kind: "timer",
      recipeId: "plain-dosa",
      expiresAt: NOW + 10 * 60_000,
    });
  });
});

describe("processDueTimers", () => {
  it("claims, delivers and settles each due timer as sent", async () => {
    const { store, state } = fakeStore([row()]);
    const deliver = vi.fn(async () => ({ ok: true }));
    const outcome = await processDueTimers(store, NOW, deliver);
    expect(outcome).toEqual({ due: 1, delivered: 1, failed: 0, skipped: 0, pruned: true, retried: 0, late: 0 });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(state.updates.get(row().id)).toMatchObject({
      status: "sent",
      sent_at: new Date(NOW).toISOString(),
    });
    expect(state.pruned).toBe(true);
  });

  it("retries a transient provider failure inside the grace period", async () => {
    const { store, state } = fakeStore([row()]);
    const outcome = await processDueTimers(store, NOW, async () => ({
      ok: false,
      reason: "provider-error",
    }));
    expect(outcome).toMatchObject({ due: 1, delivered: 0, failed: 0, skipped: 0, retried: 1 });
    expect(state.updates.get(row().id)).toMatchObject({ status: "pending", attempts: 1 });
  });

  it("treats a thrown delivery error as a retry inside the grace period", async () => {
    const { store, state } = fakeStore([row()]);
    const outcome = await processDueTimers(store, NOW, async () => {
      throw new Error("network down");
    });
    expect(outcome).toMatchObject({ retried: 1, delivered: 0 });
    expect(state.updates.get(row().id)).toMatchObject({ status: "pending" });
  });

  it("skips a row another overlapping run already claimed", async () => {
    const { store } = fakeStore([row()], false);
    const deliver = vi.fn(async () => ({ ok: true }));
    const outcome = await processDueTimers(store, NOW, deliver);
    expect(outcome).toMatchObject({ due: 1, delivered: 0, skipped: 1 });
    expect(deliver).not.toHaveBeenCalled();
  });

  it("settles a dead subscription as cancelled and cancels pending timers for that endpoint", async () => {
    const r = row();
    const { store, state } = fakeStore([r]);
    const deliver = async () => ({ ok: false as const, reason: "user-unavailable" as const });
    const outcome = await processDueTimers(store, NOW, deliver);
    expect(outcome).toMatchObject({ due: 1, delivered: 0, failed: 1, retried: 0 });
    expect(state.updates.get(r.id)).toMatchObject({ status: "cancelled" });
    expect(store.cancelPendingForEndpoint).toHaveBeenCalledWith(r.subscription_endpoint, new Date(NOW).toISOString());
  });
});
