// ─────────────────────────────────────────────────────────────
// RUCHI — step timer notification
// ─────────────────────────────────────────────────────────────
// At the timer deadline, show a notification through the service worker
// registration while the page is still alive but hidden (a background tab or
// a locked phone). A visible page already shows the in-app "Time's up" state,
// so it shows no duplicate notification.
//
// A closed tab cannot be served from page code: Notification Triggers
// (`showTrigger` / `TimestampTrigger`) never shipped. Closed-tab delivery
// goes through a server-scheduled web push (timer-server.ts): the browser
// sends its push subscription and deadline to POST /api/timers, and the
// scheduled route /api/notifications/timers sends the push at the deadline
// even when the tab is gone. If the page stays alive to the deadline, the
// local callback cancels the server copy and (only when hidden) shows the
// notification itself, using the same tag so the two never double up.
//
// Permission is requested from the Start click (a user gesture). Every step
// degrades silently: no service worker, no permission, no VAPID key or a
// missing registration never blocks the timer.
//
// The browser surface is injected so the rules can be tested without a browser.

export interface TimerAlert {
  /** Replaces a previous alert for the same recipe step. */
  tag: string;
  /** Absolute deadline in ms (epoch). */
  deadline: number;
  title: string;
  body: string;
  /** In-app route opened when the notification is tapped. */
  url: string;
  recipeId: string;
  stepIndex: number;
}

export interface TimerAlertInput {
  recipeId: string;
  recipeName: string;
  stepIndex: number;
  stepCount: number;
  deadline: number;
}

/** The calm, factual copy for a finished step timer. */
export function buildTimerAlert(input: TimerAlertInput): TimerAlert {
  const step = Math.max(1, Math.min(Math.max(1, input.stepCount), input.stepIndex + 1));
  return {
    tag: `ruchi-timer:${input.recipeId}:${input.stepIndex}`,
    deadline: input.deadline,
    title: `Time's up — ${input.recipeName}`,
    body: `Step ${step} of ${input.stepCount}: give it a look — the pan decides, not the clock.`,
    url: `/?resume=${encodeURIComponent(input.recipeId)}`,
    recipeId: input.recipeId,
    stepIndex: input.stepIndex,
  };
}

/** The part of ServiceWorkerRegistration this module uses. */
export interface TimerRegistration {
  showNotification(title: string, options: Record<string, unknown>): Promise<void>;
}

/** Handle for cancelling the server-scheduled copy of a timer alert. */
export interface ServerTimerHandle {
  cancel(): Promise<void>;
}

/** Injectable browser surface. */
export interface TimerEnv {
  now(): number;
  permission(): NotificationPermission | "unsupported";
  requestPermission(): Promise<NotificationPermission>;
  registration(): Promise<TimerRegistration | null>;
  hidden(): boolean;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
  /** Optional server-scheduled push; absent in older tests/environments. */
  scheduleServer?(alert: TimerAlert): Promise<ServerTimerHandle | null>;
}

function notificationsAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Notification !== "undefined" &&
    "serviceWorker" in navigator
  );
}

/** Real browser environment. Every method is lazy so SSR imports are safe. */
export function browserTimerEnv(): TimerEnv {
  return {
    now: () => Date.now(),
    permission: () => (notificationsAvailable() ? Notification.permission : "unsupported"),
    requestPermission: async () => {
      try {
        return await Notification.requestPermission();
      } catch {
        return "denied";
      }
    },
    registration: async () => {
      if (!notificationsAvailable()) return null;
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        return reg as unknown as TimerRegistration;
      } catch {
        return null;
      }
    },
    hidden: () => typeof document !== "undefined" && document.visibilityState === "hidden",
    setTimeout: (fn, ms) => Number(setTimeout(fn, ms)),
    clearTimeout: (id) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>),
    scheduleServer: async (alert) => {
      try {
        const mod = await import("./timer-server");
        return await mod.scheduleServerTimer(alert);
      } catch {
        return null;
      }
    },
  };
}

export interface TimerAlerts {
  /**
   * Arm the alert for this timer. A newer call replaces the previous alert,
   * and cancel() invalidates a pending call: permission resolved after a
   * pause, reset, step change, exit or newer Start can never arm the old
   * alert. Pass `{ prompt: false }` when restoring a timer so a reload never
   * opens a permission prompt.
   */
  arm(alert: TimerAlert, options?: { prompt?: boolean }): Promise<void>;
  /** Cancel the pending alert: pause, reset, step change or cook exit. */
  cancel(): void;
}

export function createTimerAlerts(env: TimerEnv): TimerAlerts {
  let token = 0;
  let timerId: number | null = null;
  let serverHandle: ServerTimerHandle | null = null;
  // Token whose server-scheduled copy should still exist; -1 after cancel
  // or after the local timer reached its deadline.
  let serverArmToken = -1;

  function stopTimer(): void {
    if (timerId === null) return;
    env.clearTimeout(timerId);
    timerId = null;
  }

  function releaseServer(): void {
    const handle = serverHandle;
    serverHandle = null;
    if (handle) void handle.cancel().catch(() => undefined);
  }

  function cancel(): void {
    token += 1;
    serverArmToken = -1;
    stopTimer();
    releaseServer();
  }

  async function arm(alert: TimerAlert, options: { prompt?: boolean } = {}): Promise<void> {
    cancel();
    const mine = token;
    if (alert.deadline <= env.now()) return;

    const permission = options.prompt === false ? env.permission() : await requestPermission();
    if (token !== mine || permission !== "granted") return;

    let reg: TimerRegistration | null = null;
    try {
      reg = await env.registration();
    } catch {
      reg = null;
    }
    if (token !== mine || !reg) return;
    serverArmToken = mine;

    // Schedule the server push without blocking the local hidden-tab
    // timer. If cancel(), a newer arm or the local deadline wins before
    // this resolves, the returned handle is cancelled immediately so no
    // stale push remains.
    if (env.scheduleServer) {
      const scheduleServer = env.scheduleServer;
      void Promise.resolve()
        .then(() => scheduleServer(alert))
        .then((handle) => {
          if (!handle) return;
          if (token !== mine || serverArmToken !== mine) {
            void handle.cancel().catch(() => undefined);
            return;
          }
          serverHandle = handle;
        })
        .catch(() => undefined);
    }

    const registration = reg;
    timerId = env.setTimeout(
      () => {
        timerId = null;
        if (token !== mine) return;
        // The page reached the deadline, so the hidden-tab path below
        // owns this alert; drop the server-scheduled copy (and any
        // schedule request that is still in flight).
        serverArmToken = -1;
        releaseServer();
        // A visible screen shows the in-app "Time's up" state already.
        if (!env.hidden()) return;
        void registration
          .showNotification(alert.title, {
            body: alert.body,
            tag: alert.tag,
            icon: "/ruchi-logo-192.png",
            badge: "/ruchi-logo-192.png",
            data: { deepLink: alert.url, recipeId: alert.recipeId, kind: "timer" },
          })
          .catch(() => undefined);
      },
      Math.max(0, alert.deadline - env.now()),
    );
  }

  async function requestPermission(): Promise<NotificationPermission | "unsupported"> {
    const current = env.permission();
    if (current !== "default") return current;
    try {
      return await env.requestPermission();
    } catch {
      return "denied";
    }
  }

  return { arm, cancel };
}

/** App-wide timer alerts used by Cooking Mode. */
export const timerAlerts = createTimerAlerts(browserTimerEnv());
