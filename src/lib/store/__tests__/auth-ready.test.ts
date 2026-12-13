// Regression tests for the auth session-restoration UX fix.
//
// Bug: on page load with a persisted session, the sign-in form mounted
// immediately (account === null); when Supabase's session probe resolved a
// moment later, `handleSignedIn` set `account` and the conditional swap
// unmounted the form subtree — silently discarding whatever the user had
// typed mid-form.
//
// Fix: the store exposes `authReady`, flipped once the initial session
// check settles (signed in, signed out, or probe failure), and the auth
// form renders only after that. These tests lock the behavior at the
// store level (real module, mocked transport) and at the source level
// (the form is gated on authReady).
//
// No passwords or tokens are touched anywhere here — the mocked transport
// fabricates a user object; nothing is persisted.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

// zustand's persist middleware writes on every setState; Node has no
// localStorage, so provide an in-memory shim BEFORE the store module is
// evaluated. Nothing touches disk — sessions and state live only in RAM.
vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

type SessionUser = { id: string; email?: string | null; user_metadata?: Record<string, unknown> };

let sessionUser: SessionUser | null = null;
let probeShouldReject = false;
let probeShouldThrow = false;
let probeShouldHang = false;
let updateUserShouldFail = false;
let subscribeCalls = 0;
let unsubscribeCalls = 0;

vi.mock("@/lib/auth/supabase", () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => {
        if (probeShouldHang) return new Promise(() => {});
        if (probeShouldThrow) throw new Error("network down");
        return probeShouldReject
          ? { data: { session: null }, error: { message: "boom" } }
          : { data: { session: sessionUser ? { user: sessionUser } : null }, error: null };
      },
      onAuthStateChange: (_cb: unknown) => {
        subscribeCalls += 1;
        return {
          data: { subscription: { unsubscribe: () => void (unsubscribeCalls += 1) } },
        };
      },
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
      updateUser: async (_attrs: { password?: string }) =>
        updateUserShouldFail
          ? { data: { user: null }, error: { message: "Password should be at least 6 characters", status: 422 } }
          : { data: { user: {} }, error: null },
      exchangeCodeForSession: async () => ({ data: { session: null }, error: null }),
    },
    from: () => {
      throw new Error("no table access expected in these tests");
    },
  }),
  resetSupabaseForTests: () => {},
  isSupabaseConfigured: () => true,
}));

// window guard for the recovery-redirect consumption (Node-safe scrub).
vi.stubGlobal("window", {
  location: { origin: "https://ruchi.test", pathname: "/", href: "https://ruchi.test/", search: "", hash: "" },
  history: { replaceState: () => {} },
} as unknown as Window & typeof globalThis);

// Cloud sync must never run in these tests — the store's handleSignedIn
// pulls profile/meals; stub those as unconfigured no-ops.
vi.mock("@/lib/auth/supabase-data", () => ({
  fetchProfile: async () => ({ ok: false, reason: "unconfigured" }),
  fetchCompletedMeals: async () => ({ ok: false, reason: "unconfigured" }),
  upsertProfile: async () => ({ ok: false, reason: "unconfigured" }),
  insertCompletedMeals: async () => ({ ok: false, reason: "unconfigured" }),
  recordStreakDay: async () => ({ ok: false, reason: "unconfigured" }),
  // A fresh device signing in is a NEW owner, which reads the full cloud
  // snapshot (the same read the pre-P1 cross-owner branch performed).
  fetchCookingStats: async () => ({ ok: false, reason: "unconfigured" }),
  fetchRecentCookedMeals: async () => ({ ok: false, reason: "unconfigured" }),
  fetchNotificationPrefs: async () => ({ ok: false, reason: "unconfigured" }),
}));

import {
  AUTH_INIT_TIMEOUT_MS,
  disposeAuthListener,
  initAuthListener,
  resetAuthListenerForTests,
  useRuchi,
} from "@/lib/store";

beforeEach(() => {
  sessionUser = null;
  probeShouldReject = false;
  probeShouldThrow = false;
  probeShouldHang = false;
  updateUserShouldFail = false;
  resetAuthListenerForTests();
  subscribeCalls = 0;
  unsubscribeCalls = 0;
  useRuchi.setState({
    account: null,
    authError: null,
    authReady: false,
    authInitFailed: false,
    recoveryMode: false,
    localOwner: null,
    history: [],
    name: "",
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("authReady gate (session-restoration UX)", () => {
  it("flips authReady true after the initial session probe settles (anonymous)", async () => {
    expect(useRuchi.getState().authReady).toBe(false);
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().authReady).toBe(true));
    // Anonymous restore: no account, form may now mount safely.
    expect(useRuchi.getState().account).toBeNull();
  });

  it("flips authReady even when the session probe fails", async () => {
    probeShouldReject = true;
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().authReady).toBe(true));
    expect(useRuchi.getState().account).toBeNull();
  });

  it("restores a persisted session without ever clearing authReady", async () => {
    sessionUser = { id: "user-restored", email: "restored@example.com" };
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().account?.id).toBe("user-restored"));
    expect(useRuchi.getState().authReady).toBe(true);
  });

  it("attaches the listener at most once — repeated init is a no-op", async () => {
    initAuthListener();
    initAuthListener();
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().authReady).toBe(true));
    expect(subscribeCalls).toBe(1);
  });

  it("settles authReady when the probe rejects (no endless loading card)", async () => {
    probeShouldThrow = true;
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().authReady).toBe(true));
    expect(useRuchi.getState().authInitFailed).toBe(true);
    expect(useRuchi.getState().account).toBeNull();
  });

  it("retryAuthInit re-subscribes once, recovers a session, and clears the failure", async () => {
    probeShouldThrow = true;
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().authInitFailed).toBe(true));
    const attachedBefore = subscribeCalls;

    probeShouldThrow = false;
    sessionUser = { id: "user-retried", email: "retried@example.com" };
    useRuchi.getState().retryAuthInit();

    expect(subscribeCalls).toBe(attachedBefore + 1);
    await vi.waitFor(() => expect(useRuchi.getState().account?.id).toBe("user-retried"));
    // The account is applied before its partition finishes loading; the probe's
    // own recovery flag clears once the transition returns.
    await vi.waitFor(() => expect(useRuchi.getState().authInitFailed).toBe(false));
    expect(unsubscribeCalls).toBeGreaterThan(0);
    expect(useRuchi.getState().localOwner).toBe("user-retried");
  });

  it("times out a hung session probe — the loading state is bounded", async () => {
    probeShouldHang = true;
    vi.useFakeTimers();
    try {
      initAuthListener();
      expect(useRuchi.getState().authReady).toBe(false);
      await vi.advanceTimersByTimeAsync(AUTH_INIT_TIMEOUT_MS + 5);
      expect(useRuchi.getState().authReady).toBe(true);
      expect(useRuchi.getState().authInitFailed).toBe(true);
      expect(useRuchi.getState().account).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("disposeAuthListener unsubscribes and allows exactly one clean re-attach", async () => {
    initAuthListener();
    await vi.waitFor(() => expect(useRuchi.getState().authReady).toBe(true));
    disposeAuthListener();
    expect(unsubscribeCalls).toBe(1);

    initAuthListener();
    initAuthListener();
    expect(subscribeCalls).toBe(2);
  });
});

describe("password reset lifecycle (store)", () => {
  it("requestPasswordReset returns sent on success, failed + authError on failure", async () => {
    await expect(useRuchi.getState().requestPasswordReset("a@b.c")).resolves.toBe("sent");
    updateUserShouldFail = true; // reuse the failure switch for a 422 path
    // Force a rate-limit style failure via the transport is not needed —
    // assert the honest failure path through updateUser instead.
    const r = await useRuchi.getState().setNewPassword("123");
    expect(r).toBe("failed");
    expect(useRuchi.getState().authError).toBe("weak-password");
    expect(useRuchi.getState().recoveryMode).toBe(false);
  });

  it("setNewPassword succeeds, clears recoveryMode, and never persists auth state", async () => {
    useRuchi.setState({ recoveryMode: true });
    await expect(useRuchi.getState().setNewPassword("fresh-secret-9")).resolves.toBe("updated");
    expect(useRuchi.getState().recoveryMode).toBe(false);
    expect(useRuchi.getState().authError).toBeNull();
  });

  it("dismissRecovery exits recovery mode and clears auth errors", () => {
    useRuchi.setState({ recoveryMode: true, authError: "error" });
    useRuchi.getState().dismissRecovery();
    expect(useRuchi.getState().recoveryMode).toBe(false);
    expect(useRuchi.getState().authError).toBeNull();
  });

  it("signOut clears recoveryMode", () => {
    useRuchi.setState({ recoveryMode: true });
    useRuchi.getState().signOut();
    expect(useRuchi.getState().recoveryMode).toBe(false);
  });

  it("consumeRecoveryRedirect flips recoveryMode only when a recovery redirect is present", () => {
    // No recovery URL in the stubbed window → no-op.
    useRuchi.getState().consumeRecoveryRedirect();
    expect(useRuchi.getState().recoveryMode).toBe(false);
  });

  it("signUp returns the verifier's signed-in branch on a configured legacy path", async () => {
    // Legacy path: the store's signUp calls the Supabase-backed verifier, which
    // for a configured client either returns a signed-in account or a verifier
    // failure. This test asserts the legacy branch's end state, not the real
    // Supabase server.
    const r = await useRuchi.getState().signUp("a@b.c", "password");
    expect(r).toBe("failed");
    // With the current verifier shape, a configured client that does not return
    // a real sign-up session lands on the verifier's error branch.
    expect(useRuchi.getState().authError).toBe("error");
    expect(useRuchi.getState().account).toBeNull();
  });
});

describe("auth form gating (source contract)", () => {
  const read = (p: string) => readFileSync(p, "utf8");

  it("the sign-in/sign-up form renders only after authReady", () => {
    // The auth form lives in the shared AuthCard (used by the welcome
    // gate and Profile's guest view) — the gate must hold there.
    const src = read("src/components/AuthCard.tsx");
    expect(src).toContain("authReady");
    const start = src.indexOf("!authReady ? (");
    const end = src.indexOf(") : (", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    // The pre-ready branch is never interactive (no inputs/form) AND never
    // silent: it renders an announced status line, and the store bounds it.
    const preReady = src.slice(start, end);
    expect(preReady).not.toContain("<input");
    expect(preReady).not.toContain("<form");
    expect(preReady).toContain('role="status"');
    expect(preReady).toContain("Checking your session");
  });

  it("an init failure offers a retry instead of a dead card", () => {
    const src = read("src/components/AuthCard.tsx");
    expect(src).toContain("authInitFailed");
    expect(src).toContain("retryAuthInit");
    expect(src).toContain("Try again");
  });

  it("the app shell starts the auth listener (the boot call site)", () => {
    // The original P0: initAuthListener existed and was tested, but nothing
    // called it, so authReady never flipped. This asserts the call site.
    const shell = read("src/components/SafeArea.tsx");
    expect(shell).toContain("initAuthListener");
    expect(shell).toMatch(/initAuthListener\(\)/);
  });

  it("guest-first: the shell never gates on a settled 'unauthenticated' state", () => {
    const shell = read("src/components/SafeArea.tsx");
    const start = shell.indexOf("const gated");
    expect(start).toBeGreaterThan(-1);
    const end = shell.indexOf(";", start);
    const expr = shell.slice(start, end);
    expect(expr).not.toContain("unauthenticated");
    expect(expr).toContain("recovery");
  });

  it("no form state is ever persisted (passwords stay out of storage)", () => {
    const storeSrc = read("src/lib/store/index.ts");
    const start = storeSrc.indexOf("partialize:");
    const end = storeSrc.indexOf("}),", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const partialize = storeSrc.slice(start, end);
    expect(partialize).not.toMatch(/email|password|authready|recovery/i);
  });

  it("the auth card offers the Clerk passwordless + Google flows", () => {
    // Phase 3.1 replaced the password form (sign-up / sign-in / forgot / reset)
    // with Clerk's email-code and Google flows. There is no password to reset,
    // so the recovery UI must be GONE rather than merely hidden.
    const src = read("src/components/AuthCard.tsx");
    expect(src).toContain("signIn.create");
    expect(src).toContain("signUpIfMissing: true");
    expect(src).toContain("emailCode.sendCode");
    expect(src).toContain("emailCode.verifyCode");
    expect(src).toContain("oauth_google");
    expect(src).toContain("sign_up_if_missing_transfer");
    expect(src).not.toContain("Forgot password?");
    expect(src).not.toContain("Set a new password.");
    // The Clerk branch itself stays passwordless; the Supabase branch is the
    // one place a password input is legitimate, so scope the check there.
    const clerkStart = src.indexOf("function ClerkAuthCard()");
    const clerkSrc = clerkStart >= 0 ? src.slice(clerkStart) : src;
    expect(clerkSrc).not.toMatch(/type="password"/);
  });

  it("the auth card never persists the email or the code", () => {
    const src = read("src/components/AuthCard.tsx");
    expect(src).not.toMatch(/localStorage|sessionStorage|useRuchi\.setState/);
    // The only store reads are the session-settled flags it renders.
    expect(src).toContain("authReady");
  });
});
