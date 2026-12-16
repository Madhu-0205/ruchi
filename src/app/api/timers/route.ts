// ─────────────────────────────────────────────────────────────
// RUCHI — POST/DELETE /api/timers
// ─────────────────────────────────────────────────────────────
// Server-side schedule for a cooking step timer push.
//
//   POST   { recipeId, stepIndex, deadline, subscription }
//          → { ok, scheduled, id, cancelToken }
//   DELETE ?id=<timer id>&token=<cancel token>
//          → { ok }
//
// No account is required: the browser sends its own push subscription
// and receives the cancel token once. The route validates the recipe,
// step, deadline window and subscription shape; copy comes from the
// recipe catalog. A new schedule cancels the older pending timer for the
// same browser subscription, so an abandoned tab never rings later.
// Delivery happens in /api/notifications/timers (CRON_SECRET gate).

import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  COOKING_TIMER_TABLE,
  TIMER_PUSH_GLOBAL_RATE_LIMIT_PER_MINUTE,
  TIMER_PUSH_MAX_PENDING,
  TIMER_PUSH_RATE_LIMIT_PER_MINUTE,
  TIMER_PUSH_RATE_LIMIT_WINDOW_MS,
  buildTimerSchedule,
  countPendingTimers,
  countRecentSchedules,
  countRecentSchedulesGlobal,
  createCancelToken,
  hashCancelToken,
  isTimerId,
  supabaseTimerStore,
} from "@/lib/cooking/timer-push-server";

export const dynamic = "force-dynamic";

function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad-json" }, { status: 400 });
  }

  const built = buildTimerSchedule(body, Date.now());
  if (!built.ok) {
    return NextResponse.json(
      { error: built.error },
      { status: built.error === "unknown-recipe" ? 404 : 400 },
    );
  }

  const supabase = serviceClient();
  if (!supabase) {
    return NextResponse.json({ error: "service-unconfigured" }, { status: 503 });
  }

  // Rate limit per browser subscription so a public endpoint cannot be
  // hammered into storing thousands of rows.
  const sinceIso = new Date(Date.now() - TIMER_PUSH_RATE_LIMIT_WINDOW_MS).toISOString();
  let recent = 0;
  let globalRecent = 0;
  let pending = 0;
  try {
    [recent, globalRecent, pending] = await Promise.all([
      countRecentSchedules(supabase, built.schedule.subscription_endpoint, sinceIso),
      countRecentSchedulesGlobal(supabase, sinceIso),
      countPendingTimers(supabase),
    ]);
  } catch {
    return NextResponse.json({ error: "storage-failed" }, { status: 503 });
  }
  if (recent >= TIMER_PUSH_RATE_LIMIT_PER_MINUTE || globalRecent >= TIMER_PUSH_GLOBAL_RATE_LIMIT_PER_MINUTE) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  // Hard cap on pending rows so the table cannot grow without bound.
  if (pending >= TIMER_PUSH_MAX_PENDING) {
    return NextResponse.json({ error: "too-many-pending" }, { status: 503 });
  }

  const nowIso = new Date().toISOString();
  const cancelToken = createCancelToken();
  const store = supabaseTimerStore(supabase);

  // One pending timer per browser subscription: replace an older one.
  await store.cancelPendingForEndpoint(built.schedule.subscription_endpoint, nowIso);

  const { data, error } = await supabase
    .from(COOKING_TIMER_TABLE)
    .insert({
      ...built.schedule,
      cancel_token_hash: hashCancelToken(cancelToken),
      status: "pending",
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select("id")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "storage-failed" }, { status: 500 });
  }

  const id = (data as { id?: unknown }).id;
  if (typeof id !== "string") {
    return NextResponse.json({ error: "storage-failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, scheduled: true, id, cancelToken });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if (!isTimerId(id) || token.length < 16) {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }

  const supabase = serviceClient();
  if (!supabase) {
    return NextResponse.json({ error: "service-unconfigured" }, { status: 503 });
  }

  const { error } = await supabase
    .from(COOKING_TIMER_TABLE)
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("cancel_token_hash", hashCancelToken(token))
    .in("status", ["pending", "sending"]);

  if (error) {
    return NextResponse.json({ error: "storage-failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
