"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — client half of server-scheduled timer push
// ─────────────────────────────────────────────────────────────
// On timer Start the browser already has (or can create) a push
// subscription with the VAPID public key from the server. This module
// sends the subscription and deadline to POST /api/timers; the server
// stores it and a scheduled route sends the push at the deadline even
// after the tab closes.
//
// The returned handle cancels that server row (pause, reset, step
// change, exit, or a timer that completed while the page stayed alive).
// Every step degrades silently: no PushManager, no VAPID key, a network
// error or a rejected subscription simply returns null and the local
// hidden-tab alert still works.

import { pushSupported, urlBase64ToUint8Array } from "@/lib/notifications/subscribe";
import type { ServerTimerHandle, TimerAlert } from "./timer-notification";

interface ScheduleResponse {
  ok?: boolean;
  scheduled?: boolean;
  id?: string;
  cancelToken?: string;
}

export async function scheduleServerTimer(
  alert: TimerAlert,
): Promise<ServerTimerHandle | null> {
  if (!pushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const keyRes = await fetch("/api/notifications/vapid-public", { cache: "no-store" });
      if (!keyRes.ok) return null;
      const { publicKey } = (await keyRes.json()) as { publicKey?: string };
      if (!publicKey) return null;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const res = await fetch("/api/timers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipeId: alert.recipeId,
        stepIndex: alert.stepIndex,
        deadline: alert.deadline,
        subscription: sub.toJSON(),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ScheduleResponse;
    if (
      data.scheduled !== true ||
      typeof data.id !== "string" ||
      typeof data.cancelToken !== "string"
    ) {
      return null;
    }

    const id = data.id;
    const cancelToken = data.cancelToken;
    return {
      cancel: async () => {
        try {
          const query = new URLSearchParams({ id, token: cancelToken });
          await fetch(`/api/timers?${query.toString()}`, {
            method: "DELETE",
            keepalive: true,
          });
        } catch {
          // Best effort: the server row also expires/prunes on its own.
        }
      },
    };
  } catch {
    return null;
  }
}
