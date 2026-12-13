// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk configuration guards
// ─────────────────────────────────────────────────────────────
// A bad key must degrade to guest-only, never crash the provider at runtime.
// A relative proxy must be ignored (literally — clerk#8304).

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clerkPublishableKey,
  clerkProxyUrl,
  isClerkConfigured,
  isClerkEnabled,
  isCloudDataEnabled,
  isDevelopmentClerkKey,
} from "../clerk-config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("publishable key detection", () => {
  it("is unconfigured when the variable is absent", () => {
    expect(clerkPublishableKey()).toBeNull();
    expect(isClerkConfigured()).toBe(false);
    // No Clerk → the Supabase data layer is still the only way to read data.
    expect(isCloudDataEnabled()).toBe(true);
  });

  it("accepts test and live publishable keys", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_Y2xlcmsucnVjaGkudGVzdA");
    expect(isClerkConfigured()).toBe(true);
    // A key alone changes nothing for users: accounts stay off (see the
    // "accounts switch" suite), so Supabase remains the data authority.
    expect(isCloudDataEnabled()).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_live_YWJjZGVmZ2hpamtsbW5v");
    expect(clerkPublishableKey()).toBe("pk_live_YWJjZGVmZ2hpamtsbW5v");
  });

  it("rejects a placeholder instead of letting it crash the provider", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "your_key_here");
    expect(clerkPublishableKey()).toBeNull();
    expect(isClerkConfigured()).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it("treats whitespace as absent", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "   ");
    expect(clerkPublishableKey()).toBeNull();
  });
});

describe("Clerk feature gate", () => {
  const KEY = "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY";
  const FLAG = "NEXT_PUBLIC_CLERK_ENABLED";
  const PK = "pk_test_Y2xlcmsucnVjaGkudGVzdA";
  const LK = "pk_live_YWJjZGVmZ2hpamtsbW5v";

  it("is off when only a development key is present", () => {
    vi.stubEnv(KEY, PK);
    expect(isClerkConfigured()).toBe(true);
    expect(isClerkEnabled()).toBe(false);
    expect(isCloudDataEnabled()).toBe(true);
  });

  it("is off when nothing is configured", () => {
    expect(isClerkEnabled()).toBe(false);
  });

  it("turns on only with an explicit opt-in", () => {
    vi.stubEnv(KEY, PK);
    vi.stubEnv(FLAG, "true");
    expect(isClerkEnabled()).toBe(true);
    // Clerk now owns identity, so the Supabase-authorized data path is off.
    expect(isCloudDataEnabled()).toBe(false);

    vi.stubEnv(FLAG, "1");
    expect(isClerkEnabled()).toBe(true);
  });

  it("treats any other value as off", () => {
    vi.stubEnv(KEY, PK);
    for (const value of ["false", "0", "yes", "", "   "]) {
      vi.stubEnv(FLAG, value);
      expect(isClerkEnabled()).toBe(false);
    }
  });

  it("never turns on without a usable key, even if opted in", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv(KEY, "your_key_here");
    vi.stubEnv(FLAG, "true");
    expect(isClerkEnabled()).toBe(false);
    warn.mockRestore();
  });

  it("never turns on with a live key, even if opted in", () => {
    vi.stubEnv(KEY, LK);
    vi.stubEnv(FLAG, "true");
    expect(isClerkConfigured()).toBe(true);
    expect(isDevelopmentClerkKey()).toBe(false);
    expect(isClerkEnabled()).toBe(false);
    expect(isCloudDataEnabled()).toBe(true);
  });

  it("is off in a production build even when fully opted in", () => {
    vi.stubEnv(KEY, PK);
    vi.stubEnv(FLAG, "true");
    vi.stubEnv("NODE_ENV", "production");
    expect(isClerkConfigured()).toBe(true);
    expect(isDevelopmentClerkKey()).toBe(true);
    // A production bundle cannot be switched on by a local development flag.
    expect(isClerkEnabled()).toBe(false);
    expect(isCloudDataEnabled()).toBe(true);
  });

  it("is on in development when every condition holds", () => {
    vi.stubEnv(KEY, PK);
    vi.stubEnv(FLAG, "true");
    vi.stubEnv("NODE_ENV", "development");
    expect(isClerkEnabled()).toBe(true);
  });
});

describe("proxy configuration", () => {
  it("is undefined by default (no proxy is the supported posture)", () => {
    expect(clerkProxyUrl()).toBeUndefined();
  });

  it("ignores a relative path, which crashes SSR on Workers", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_CLERK_PROXY_URL", "/__clerk");
    expect(clerkProxyUrl()).toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it("accepts an absolute URL", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PROXY_URL", "https://ruchi.example.com/__clerk");
    expect(clerkProxyUrl()).toBe("https://ruchi.example.com/__clerk");
  });
});
