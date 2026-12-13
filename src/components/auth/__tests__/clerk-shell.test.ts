// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk provider mounting boundary
// ─────────────────────────────────────────────────────────────
// The gate helper being false is not enough: the point of the gate is that
// Clerk's provider is never mounted. These tests render the real `ClerkShell`
// (with the provider, the shell and the bridge stubbed so nothing touches the
// network or the Zustand store) and assert on the markup it produces.

import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ClerkShell from "../ClerkShell";


// Stubs are factories: vitest hoists them above the imports, so they must not
// close over module-level bindings. Each marker makes its presence visible in
// the rendered HTML, which is what the assertions read.
vi.mock("@clerk/nextjs", async () => {
  const React = await import("react");
  return {
    ClerkProvider: (props: { publishableKey?: string; children?: unknown }) =>
      React.createElement(
        "div",
        { "data-clerk-provider": "1", "data-key": props.publishableKey ?? "" },
        props.children as never,
      ),
  };
});

vi.mock("@/components/SafeArea", async () => {
  const React = await import("react");
  return {
    default: (props: { children?: unknown }) =>
      React.createElement("div", { "data-safe-area": "1" }, props.children as never),
  };
});

vi.mock("@/components/auth/ClerkSessionBridge", async () => {
  const React = await import("react");
  return { default: () => React.createElement("span", { "data-bridge": "1" }) };
});

const KEY = "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY";
const FLAG = "NEXT_PUBLIC_CLERK_ENABLED";
const PK = "pk_test_Y2xlcmsucnVjaGkudGVzdA";

function renderShell(): string {
  return renderToStaticMarkup(
    createElement(ClerkShell, null, createElement("span", { "data-child": "1" }, "kid")),
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ClerkShell", () => {
  it("mounts no provider and no bridge when nothing is configured", () => {
    const html = renderShell();
    expect(html).not.toContain("data-clerk-provider");
    expect(html).not.toContain("data-bridge");
    // Guest app shell still renders (and so does its content).
    expect(html).toContain("data-safe-area");
    expect(html).toContain("data-child");
  });

  it("does not mount the provider just because a publishable key exists", () => {
    vi.stubEnv(KEY, PK);
    const html = renderShell();
    expect(html).not.toContain("data-clerk-provider");
    expect(html).not.toContain("data-bridge");
    expect(html).toContain("data-child");
  });

  it("does not mount the provider for a non-true flag value", () => {
    vi.stubEnv(KEY, PK);
    for (const value of ["false", "0", "yes", "", " "]) {
      vi.stubEnv(FLAG, value);
      const html = renderShell();
      expect(html).not.toContain("data-clerk-provider");
    }
  });

  it("mounts the provider and the bridge when correctly opted in", () => {
    vi.stubEnv(KEY, PK);
    vi.stubEnv(FLAG, "true");
    vi.stubEnv("NODE_ENV", "development");
    const html = renderShell();
    expect(html).toContain("data-clerk-provider");
    expect(html).toContain("data-bridge");
    expect(html).toContain("data-child");
  });

  it("does not mount the provider in a production build", () => {
    vi.stubEnv(KEY, PK);
    vi.stubEnv(FLAG, "true");
    vi.stubEnv("NODE_ENV", "production");
    const html = renderShell();
    expect(html).not.toContain("data-clerk-provider");
    expect(html).not.toContain("data-bridge");
    expect(html).toContain("data-child");
  });

  it("does not mount the provider when opted in with a live key", () => {
    vi.stubEnv(KEY, "pk_live_YWJjZGVmZ2hpamtsbW5v");
    vi.stubEnv(FLAG, "true");
    vi.stubEnv("NODE_ENV", "development");
    const html = renderShell();
    expect(html).not.toContain("data-clerk-provider");
  });

  it("does not mount the provider when opted in with a malformed key", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv(KEY, "your_key_here");
    vi.stubEnv(FLAG, "true");
    const html = renderShell();
    expect(html).not.toContain("data-clerk-provider");
    warn.mockRestore();
  });
});
