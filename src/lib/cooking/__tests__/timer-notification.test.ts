import { describe, expect, it, vi } from "vitest";
import {
  buildTimerAlert,
  createTimerAlerts,
  type TimerAlert,
  type TimerEnv,
  type TimerRegistration,
} from "../timer-notification";

function alert(overrides: Partial<TimerAlert> = {}): TimerAlert {
  return {
    ...buildTimerAlert({
      recipeId: "masala-omelette",
      recipeName: "Masala Omelette",
      stepIndex: 1,
      stepCount: 4,
      deadline: 10_000,
    }),
    ...overrides,
  };
}

function setup(
  options: {
    now?: number;
    permission?: NotificationPermission | "unsupported";
    requestResult?: NotificationPermission;
    hidden?: boolean;
    registration?: TimerRegistration | null;
  } = {},
) {
  let now = options.now ?? 1_000;
  let permission: NotificationPermission | "unsupported" = options.permission ?? "granted";
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let nextTimer = 1;

  const registration: TimerRegistration = options.registration ?? {
    showNotification: async (title, opts) => {
      shown.push({ title, options: opts });
    },
  };

  const env: TimerEnv = {
    now: () => now,
    permission: () => permission,
    requestPermission: vi.fn(async () => {
      permission = options.requestResult ?? "granted";
      return permission as NotificationPermission;
    }),
    registration: vi.fn(async () => (options.registration === null ? null : registration)),
    hidden: () => options.hidden ?? true,
    setTimeout: (fn, ms) => {
      const id = nextTimer++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => void timers.delete(id),
  };

  return {
    env,
    shown,
    timers,
    alerts: createTimerAlerts(env),
    advance(ms: number) {
      now += ms;
    },
    fireTimers() {
      const due = [...timers.values()];
      timers.clear();
      for (const t of due) t.fn();
    },
  };
}

describe("timer alert copy", () => {
  it("names the recipe and step and links back to Cooking Mode", () => {
    const a = buildTimerAlert({
      recipeId: "maggi-masala",
      recipeName: "Maggi Masala",
      stepIndex: 2,
      stepCount: 5,
      deadline: 42_000,
    });
    expect(a.title).toBe("Time's up — Maggi Masala");
    expect(a.body).toBe("Step 3 of 5: give it a look — the pan decides, not the clock.");
    expect(a.url).toBe("/?resume=maggi-masala");
    expect(a.tag).toBe("ruchi-timer:maggi-masala:2");
    expect(a.stepIndex).toBe(2);
    expect(a.deadline).toBe(42_000);
  });
});

describe("timer alerts — guards", () => {
  it("does not schedule without permission", async () => {
    const ctx = setup({ permission: "denied" });
    await ctx.alerts.arm(alert());
    expect(ctx.shown).toHaveLength(0);
    expect(ctx.timers.size).toBe(0);
    expect(ctx.env.registration).not.toHaveBeenCalled();
  });

  it("does not schedule without notification support", async () => {
    const ctx = setup({ permission: "unsupported", registration: null });
    await ctx.alerts.arm(alert());
    expect(ctx.shown).toHaveLength(0);
    expect(ctx.timers.size).toBe(0);
  });

  it("does not schedule a deadline that has already passed", async () => {
    const ctx = setup({ now: 20_000 });
    await ctx.alerts.arm(alert());
    expect(ctx.timers.size).toBe(0);
    expect(ctx.env.requestPermission).not.toHaveBeenCalled();
  });

  it("asks for permission on Start, then schedules the alert", async () => {
    const ctx = setup({ permission: "default", requestResult: "granted" });
    await ctx.alerts.arm(alert());
    expect(ctx.env.requestPermission).toHaveBeenCalledTimes(1);
    expect(ctx.timers.size).toBe(1);
  });

  it("never prompts when restoring a timer ({ prompt: false })", async () => {
    const ctx = setup({ permission: "default", requestResult: "granted" });
    await ctx.alerts.arm(alert(), { prompt: false });
    expect(ctx.env.requestPermission).not.toHaveBeenCalled();
    expect(ctx.timers.size).toBe(0);
  });
});

describe("timer alerts — hidden tab", () => {
  it("shows the notification at the deadline when the page is hidden", async () => {
    const ctx = setup({ now: 1_000, hidden: true });
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    const [timer] = [...ctx.timers.values()];
    expect(timer?.ms).toBe(9_000);
    expect(ctx.shown).toHaveLength(0);

    ctx.advance(9_000);
    ctx.fireTimers();
    expect(ctx.shown).toHaveLength(1);
    expect(ctx.shown[0]!.title).toBe("Time's up — Masala Omelette");
    expect(ctx.shown[0]!.options.body).toContain("Step 2 of 4");
    expect(ctx.shown[0]!.options.tag).toBe("ruchi-timer:masala-omelette:1");
    expect(ctx.shown[0]!.options.data).toEqual({
      deepLink: "/?resume=masala-omelette",
      recipeId: "masala-omelette",
      kind: "timer",
    });
  });

  it("stays silent on a visible page, where the in-app Time's up state shows", async () => {
    const ctx = setup({ now: 1_000, hidden: false });
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    ctx.advance(9_000);
    ctx.fireTimers();
    expect(ctx.shown).toHaveLength(0);
  });

  it("does not fire at the deadline after cancel (pause, reset, step change or exit)", async () => {
    const ctx = setup({ now: 1_000, hidden: true });
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    ctx.alerts.cancel();
    expect(ctx.timers.size).toBe(0);
    ctx.advance(9_000);
    ctx.fireTimers();
    expect(ctx.shown).toHaveLength(0);
  });

  it("a newer arm replaces the older timer, and a stale callback cannot fire", async () => {
    const ctx = setup({ now: 1_000, hidden: true });
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    const stale = [...ctx.timers.values()][0]!.fn;
    await ctx.alerts.arm(alert({ tag: "ruchi-timer:other:0", deadline: 20_000 }));
    expect(ctx.timers.size).toBe(1);
    expect([...ctx.timers.values()][0]?.ms).toBe(19_000);

    ctx.advance(9_000);
    stale();
    expect(ctx.shown).toHaveLength(0);

    ctx.advance(10_000);
    ctx.fireTimers();
    expect(ctx.shown).toHaveLength(1);
    expect(ctx.shown[0]!.options.tag).toBe("ruchi-timer:other:0");
  });
});

describe("timer alerts — server-scheduled push", () => {
  async function flush() {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  }

  it("schedules a server copy alongside the local hidden-tab alert", async () => {
    const cancel = vi.fn(async () => {});
    const ctx = setup({ now: 1_000, hidden: true });
    ctx.env.scheduleServer = vi.fn(async () => ({ cancel }));
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    await flush();
    expect(ctx.env.scheduleServer).toHaveBeenCalledTimes(1);
    expect(ctx.timers.size).toBe(1);
    expect(cancel).not.toHaveBeenCalled();
  });

  it("cancel (pause/reset/step/exit) also cancels the server copy", async () => {
    const cancel = vi.fn(async () => {});
    const ctx = setup({ now: 1_000, hidden: true });
    ctx.env.scheduleServer = vi.fn(async () => ({ cancel }));
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    await flush();
    ctx.alerts.cancel();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(ctx.timers.size).toBe(0);
  });

  it("a cancel before server scheduling resolves cancels the late handle", async () => {
    let resolveSchedule: ((handle: { cancel: () => Promise<void> }) => void) | undefined;
    const cancel = vi.fn(async () => {});
    const ctx = setup({ now: 1_000, hidden: true });
    ctx.env.scheduleServer = vi.fn(
      () =>
        new Promise<{ cancel: () => Promise<void> }>((resolve) => {
          resolveSchedule = resolve;
        }),
    );
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    ctx.alerts.cancel();
    resolveSchedule?.({ cancel });
    await flush();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("a timer that completes while the page is alive drops the server copy", async () => {
    const cancel = vi.fn(async () => {});
    const ctx = setup({ now: 1_000, hidden: true });
    ctx.env.scheduleServer = vi.fn(async () => ({ cancel }));
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    await flush();
    ctx.advance(9_000);
    ctx.fireTimers();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(ctx.shown).toHaveLength(1);
  });

  it("a server schedule that resolves after the local deadline cancels itself", async () => {
    let resolveSchedule: ((handle: { cancel: () => Promise<void> }) => void) | undefined;
    const cancel = vi.fn(async () => {});
    const ctx = setup({ now: 1_000, hidden: true });
    ctx.env.scheduleServer = vi.fn(
      () =>
        new Promise<{ cancel: () => Promise<void> }>((resolve) => {
          resolveSchedule = resolve;
        }),
    );
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    ctx.advance(9_000);
    ctx.fireTimers();
    resolveSchedule?.({ cancel });
    await flush();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(ctx.shown).toHaveLength(1);
  });

  it("a failed server schedule never blocks the local alert", async () => {
    const ctx = setup({ now: 1_000, hidden: true });
    ctx.env.scheduleServer = vi.fn(async () => {
      throw new Error("offline");
    });
    await ctx.alerts.arm(alert({ deadline: 10_000 }));
    await flush();
    ctx.advance(9_000);
    ctx.fireTimers();
    expect(ctx.shown).toHaveLength(1);
  });
});

describe("timer alerts — permission prompt race", () => {
  function pendingPermission() {
    const ctx = setup({ now: 1_000 });
    const grants: ((permission: NotificationPermission) => void)[] = [];
    let current: NotificationPermission = "default";
    ctx.env.permission = () => current;
    ctx.env.requestPermission = vi.fn(
      () =>
        new Promise<NotificationPermission>((resolve) =>
          grants.push((permission) => {
            current = permission;
            resolve(permission);
          }),
        ),
    );
    return { ctx, grants };
  }

  it("a permission grant after pause, reset or exit cannot arm the old alert", async () => {
    const { ctx, grants } = pendingPermission();
    const arm = ctx.alerts.arm(alert({ deadline: 10_000 }));
    expect(ctx.env.requestPermission).toHaveBeenCalledTimes(1);

    ctx.alerts.cancel();
    grants[0]!("granted");
    await arm;

    expect(ctx.shown).toHaveLength(0);
    expect(ctx.timers.size).toBe(0);
  });

  it("a stale Start can never arm after a newer Start", async () => {
    const { ctx, grants } = pendingPermission();
    const first = ctx.alerts.arm(alert({ deadline: 10_000 }));
    const second = ctx.alerts.arm(
      alert({ tag: "ruchi-timer:other:0", recipeId: "other", deadline: 20_000 }),
    );

    // The first prompt is answered first, but it belongs to the old Start.
    grants[0]!("granted");
    await first;
    expect(ctx.timers.size).toBe(0);

    grants[1]!("granted");
    await second;
    expect(ctx.timers.size).toBe(1);
    ctx.advance(19_000);
    ctx.fireTimers();
    expect(ctx.shown).toHaveLength(1);
    expect(ctx.shown[0]!.options.tag).toBe("ruchi-timer:other:0");
  });
});
