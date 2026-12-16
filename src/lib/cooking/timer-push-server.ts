// ─────────────────────────────────────────────────────────────
// RUCHI — server-scheduled cooking timer push (server-only)
// ─────────────────────────────────────────────────────────────
// Stores a pending timer row for a browser push subscription and, from
// the scheduled route, sends the push even after the tab is closed.
//
//  • buildTimerSchedule validates the client request and builds the
//    canonical alert from the recipe catalog. The client never supplies
//    notification copy.
//  • supabaseTimerStore hides the table queries behind a small interface
//    so processDueTimers can be tested without a database.
//  • processDueTimers claims each due row before sending (no double
//    sends when cron runs overlap), settles it sent/failed, and prunes
//    old rows.

import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRecipe } from "@/lib/data/recipes";
import { deliverTimerPush, TIMER_PUSH_GRACE_MS, isValidSubscription } from "@/lib/notifications/web-push";
import type { DeliveryResult } from "@/lib/notifications/types";
import { buildTimerAlert } from "./timer-notification";

export const COOKING_TIMER_TABLE = "cooking_timer_push";
/** A cooking step timer is short; six hours is a generous ceiling. */
export const TIMER_PUSH_MAX_LOOKAHEAD_MS = 6 * 60 * 60 * 1000;
export const TIMER_PUSH_BATCH_SIZE = 100;
export const TIMER_PUSH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** Max schedule requests per browser subscription per minute. */
export const TIMER_PUSH_RATE_LIMIT_PER_MINUTE = 10;
export const TIMER_PUSH_RATE_LIMIT_WINDOW_MS = 60 * 1000;
/** Max schedule requests across all subscriptions per minute (anti-flood). */
export const TIMER_PUSH_GLOBAL_RATE_LIMIT_PER_MINUTE = 60;
/** Hard cap on pending rows so a public endpoint cannot fill the table. */
export const TIMER_PUSH_MAX_PENDING = 1000;

export type TimerPushStatus = "pending" | "sending" | "sent" | "failed" | "cancelled";

export interface TimerPushRow {
  id: string;
  timer_tag: string;
  recipe_id: string;
  step_index: number;
  step_count: number;
  deadline: string;
  title: string;
  body: string;
  deep_link: string;
  subscription: unknown;
  subscription_endpoint: string;
  cancel_token_hash: string;
  status: TimerPushStatus;
  attempts: number;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
}

export interface TimerScheduleInsert {
  timer_tag: string;
  recipe_id: string;
  step_index: number;
  step_count: number;
  deadline: string;
  title: string;
  body: string;
  deep_link: string;
  subscription: unknown;
  subscription_endpoint: string;
}

export type TimerScheduleError =
  | "bad-request"
  | "unknown-recipe"
  | "bad-step"
  | "deadline-passed"
  | "deadline-too-far"
  | "bad-subscription";

export type BuildTimerScheduleResult =
  | { ok: true; schedule: TimerScheduleInsert }
  | { ok: false; error: TimerScheduleError };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate a POST /api/timers body and build the row fields from the
 * recipe catalog. Copy comes only from buildTimerAlert.
 */
export function buildTimerSchedule(body: unknown, now: number): BuildTimerScheduleResult {
  if (!isRecord(body)) return { ok: false, error: "bad-request" };
  const { recipeId, stepIndex, deadline, subscription } = body;
  if (
    typeof recipeId !== "string" ||
    recipeId.length === 0 ||
    recipeId.length > 120 ||
    typeof stepIndex !== "number" ||
    !Number.isInteger(stepIndex) ||
    typeof deadline !== "number" ||
    !Number.isFinite(deadline)
  ) {
    return { ok: false, error: "bad-request" };
  }

  const recipe = getRecipe(recipeId);
  if (!recipe) return { ok: false, error: "unknown-recipe" };
  if (stepIndex < 0 || stepIndex >= recipe.steps.length) {
    return { ok: false, error: "bad-step" };
  }
  if (deadline <= now) return { ok: false, error: "deadline-passed" };
  if (deadline > now + TIMER_PUSH_MAX_LOOKAHEAD_MS) {
    return { ok: false, error: "deadline-too-far" };
  }
  if (!isValidSubscription(subscription)) {
    return { ok: false, error: "bad-subscription" };
  }

  const alert = buildTimerAlert({
    recipeId: recipe.id,
    recipeName: recipe.name,
    stepIndex,
    stepCount: recipe.steps.length,
    deadline,
  });

  return {
    ok: true,
    schedule: {
      timer_tag: alert.tag,
      recipe_id: recipe.id,
      step_index: stepIndex,
      step_count: recipe.steps.length,
      deadline: new Date(deadline).toISOString(),
      title: alert.title,
      body: alert.body,
      deep_link: alert.url,
      subscription,
      subscription_endpoint: subscription.endpoint,
    },
  };
}

/** Random secret returned once to the browser; only its hash is stored. */
export function createCancelToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashCancelToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A schedule/cancel id is a UUID generated by Postgres. */
export async function countRecentSchedules(
  supabase: SupabaseClient,
  endpoint: string,
  sinceIso: string,
): Promise<number> {
  const { count, error } = await supabase
    .from(COOKING_TIMER_TABLE)
    .select("id", { count: "exact", head: true })
    .eq("subscription_endpoint", endpoint)
    .gte("created_at", sinceIso);
  if (error) throw error;
  return count ?? 0;
}

export async function countPendingTimers(supabase: SupabaseClient): Promise<number> {
  const { count, error } = await supabase
    .from(COOKING_TIMER_TABLE)
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw error;
  return count ?? 0;
}

/** Count all schedule rows created in the window (any endpoint). */
export async function countRecentSchedulesGlobal(
  supabase: SupabaseClient,
  sinceIso: string,
): Promise<number> {
  const { count, error } = await supabase
    .from(COOKING_TIMER_TABLE)
    .select("id", { count: "exact", head: true })
    .gte("created_at", sinceIso);
  if (error) throw error;
  return count ?? 0;
}

export function isTimerId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** Narrow storage seam for processDueTimers (injectable in tests). */
export interface TimerPushStore {
  findDue(nowIso: string, limit: number): Promise<{ rows: TimerPushRow[]; error: unknown }>;
  /** Moves one pending row to sending; false means another run claimed it. */
  claim(id: string, nowIso: string): Promise<boolean>;
  settle(id: string, patch: Record<string, unknown>): Promise<void>;
  cancelPendingForEndpoint(endpoint: string, nowIso: string): Promise<void>;
  pruneBefore(cutoffIso: string): Promise<void>;
}

export function supabaseTimerStore(supabase: SupabaseClient): TimerPushStore {
  return {
    async findDue(nowIso, limit) {
      const { data, error } = await supabase
        .from(COOKING_TIMER_TABLE)
        .select("*")
        .eq("status", "pending")
        .lte("deadline", nowIso)
        .order("deadline", { ascending: true })
        .limit(limit);
      return { rows: (data ?? []) as TimerPushRow[], error };
    },
    async claim(id, nowIso) {
      const { data, error } = await supabase
        .from(COOKING_TIMER_TABLE)
        .update({ status: "sending", updated_at: nowIso })
        .eq("id", id)
        .eq("status", "pending")
        .select("id");
      if (error) return false;
      return Array.isArray(data) && data.length > 0;
    },
    async settle(id, patch) {
      await supabase.from(COOKING_TIMER_TABLE).update(patch).eq("id", id);
    },
    async cancelPendingForEndpoint(endpoint, nowIso) {
      await supabase
        .from(COOKING_TIMER_TABLE)
        .update({ status: "cancelled", updated_at: nowIso })
        .eq("subscription_endpoint", endpoint)
        .eq("status", "pending");
    },
    async pruneBefore(cutoffIso) {
      await supabase
        .from(COOKING_TIMER_TABLE)
        .delete()
        .in("status", ["sent", "failed", "cancelled"])
        .lt("updated_at", cutoffIso);
    },
  };
}

export interface TimerRunOutcome {
  due: number;
  delivered: number;
  failed: number;
  skipped: number;
  pruned: boolean;
  /** Rows reset to pending for another attempt inside the grace period. */
  retried: number;
  /** Rows delivered more than a minute after their deadline. */
  late: number;
}



/**
 * Send every due pending timer once. A row is claimed before delivery so
 * two overlapping cron runs cannot both send it. Provider failures settle
 * the row as failed (never retried into a stale alert); old rows prune.
 */
export async function processDueTimers(
  store: TimerPushStore,
  now: number,
  deliver: (row: TimerPushRow) => Promise<DeliveryResult> = (row) =>
    deliverTimerPush(
      {
        subscription: row.subscription,
        timer_tag: row.timer_tag,
        recipe_id: row.recipe_id,
        title: row.title,
        body: row.body,
        deep_link: row.deep_link,
        deadline: row.deadline,
      },
      now,
    ),
): Promise<TimerRunOutcome> {
  const nowIso = new Date(now).toISOString();
  const { rows, error } = await store.findDue(nowIso, TIMER_PUSH_BATCH_SIZE);
  if (error) throw error;

  let delivered = 0;
  let failed = 0;
  let skipped = 0;
  let retried = 0;
  let late = 0;

  for (const row of rows) {
    if (!(await store.claim(row.id, nowIso))) {
      skipped++;
      continue;
    }

    const deadlineMs = new Date(row.deadline).getTime();
    const expiresAt = deadlineMs + TIMER_PUSH_GRACE_MS;
    const attempts = row.attempts ?? 0;

    let result: DeliveryResult;
    try {
      result = await deliver(row);
    } catch {
      result = { ok: false, reason: "provider-error" };
    }

    if (result.ok) {
      await store.settle(row.id, {
        status: "sent",
        sent_at: nowIso,
        updated_at: nowIso,
      });
      delivered++;
      if (now - deadlineMs > 60_000) {
        late++;
        console.warn(`[timer-push] late id=${row.id} delayMs=${now - deadlineMs}`);
      }
    } else if (result.reason === "user-unavailable") {
      // Dead subscription: drop the row and any other pending timers for
      // that subscription immediately so a closed tab cannot keep ringing.
      await store.settle(row.id, {
        status: "cancelled",
        updated_at: nowIso,
      });
      await store.cancelPendingForEndpoint(row.subscription_endpoint, nowIso);
      failed++;
      console.warn(`[timer-push] dead-sub id=${row.id}`);
    } else if (
      result.reason === "provider-error" &&
      now <= expiresAt &&
      attempts + 1 < 3
    ) {
      // Transient failure inside the grace period: reset to pending so the
      // next cron run retries, instead of dropping the alert.
      await store.settle(row.id, {
        status: "pending",
        attempts: attempts + 1,
        updated_at: nowIso,
      });
      retried++;
      console.warn(`[timer-push] retry id=${row.id} attempt=${attempts + 1}`);
    } else {
      await store.settle(row.id, {
        status: "failed",
        attempts: attempts + 1,
        updated_at: nowIso,
      });
      failed++;
      console.warn(`[timer-push] failed id=${row.id} reason=${result.reason}`);
    }
  }

  let pruned = false;
  try {
    await store.pruneBefore(new Date(now - TIMER_PUSH_RETENTION_MS).toISOString());
    pruned = true;
  } catch {
    pruned = false;
  }

  return { due: rows.length, delivered, failed, skipped, pruned, retried, late };
}
