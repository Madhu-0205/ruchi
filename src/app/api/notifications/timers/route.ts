// ─────────────────────────────────────────────────────────────
// RUCHI — GET/POST /api/notifications/timers  (timer push cron target)
// ─────────────────────────────────────────────────────────────
// Sends the web pushes for cooking step timers whose server-stored
// deadline has passed. A scheduler invokes this route via GET or POST;
// both share one handler and require CRON_SECRET as a Bearer token
// (same gate as /api/notifications/run).
//
// Supabase Cron calls this route every minute (see
// supabase/cron/timer_push_cron.sql). Vercel Hobby allows only daily
// crons, so this route is not in vercel.json. A minute cron can deliver
// up to about a minute after the deadline; the service worker still
// shows the alert unless the timer is more than TIMER_PUSH_GRACE_MS late.

import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  processDueTimers,
  supabaseTimerStore,
} from "@/lib/cooking/timer-push-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "cron-not-configured" }, { status: 503 });
  }
  const auth = req.headers.get("Authorization") ?? "";
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = serviceClient();
  if (!supabase) {
    return NextResponse.json({ error: "service-unconfigured" }, { status: 503 });
  }

  const now = Date.now();
  try {
    const outcome = await processDueTimers(supabaseTimerStore(supabase), now);
    console.info("[timer-push] cron", JSON.stringify({ now, ...outcome }));
    return NextResponse.json({ ok: true, now, ...outcome });
  } catch {
    return NextResponse.json({ error: "run-failed" }, { status: 500 });
  }
}

// Schedulers may call with GET; share the exact same handler and auth gate.
export const GET = POST;
