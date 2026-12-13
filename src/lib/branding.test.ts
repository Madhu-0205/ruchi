// Branding + auth-boundary regression tests.
// The vitest setup is node-environment .ts-only (no DOM, no tsx), so UI
// contracts are asserted against the SOURCE — the same discipline the
// live preview verifies visually. These tests lock:
//   1. one canonical logo asset, no stray copies
//   2. the logo renders on the auth card and Home hero (icon-only)
//   3. favicon + manifest wiring points at the official mark
//   4. auth flows never touch third-party AI; auth has no AI callers

import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(ROOT, p), "utf8");

/**
 * Source trees that carry the *canonical* web brand assets. Generated/copied
 * artifacts (Android asset sync, build intermediates, etc.) are intentionally
 * excluded — the invariant is "one canonical SOURCE asset", not "no copies
 * anywhere a build tool might drop one".
 */
const SOURCE_ROOTS = [path.join(ROOT, "public"), path.join(ROOT, "src")];

/** Paths that are generated/copied and must not count as canonical sources. */
const isGeneratedCopy = (p: string) =>
  /\b(android\/app\/build|android\/app\/src\/main\/assets\/public)\b/.test(p);

/** Strip JS/XML comments so assertions see code, not prose. */
function codeOf(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

describe("brand: one canonical asset", () => {
  it("the canonical SVG exists and is icon-only (no wordmark)", () => {
    const svg = codeOf(read("public/ruchi-logo.svg"));
    expect(svg).toContain("<svg");
    // The standalone icon IS the mark — no text nodes, no wordmark, no
    // tagline inside the artwork itself.
    expect(svg).not.toContain("<text");
    expect(svg).not.toMatch(/>\s*RUCHI\s*</);
  });

  it("no duplicate logo copies in the SOURCE trees", () => {
    const dupes: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".next" || entry.name.startsWith(".")) continue;
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (
          /^ruchi-logo/.test(entry.name) &&
          p.endsWith(".svg") &&
          !isGeneratedCopy(p)
        ) {
          dupes.push(p);
        }
      }
    };
    for (const root of SOURCE_ROOTS) walk(root);
    expect(dupes).toEqual([path.join(ROOT, "public", "ruchi-logo.svg")]);
  });

  it("favicon + PWA PNG artifacts were generated from the canonical SVG", () => {
    for (const size of [32, 48, 64, 96, 128, 192, 512]) {
      expect(existsSync(path.join(ROOT, `public/ruchi-logo-${size}.png`)), `${size}px`).toBe(true);
    }
    expect(existsSync(path.join(ROOT, "public/ruchi-logo-apple-touch.png"))).toBe(true);
    expect(existsSync(path.join(ROOT, "public/ruchi-logo-maskable.png"))).toBe(true);
  });
});

describe("brand: integration points", () => {
  it("the shared auth card renders the logo (icon-only, centered)", () => {
    const src = read("src/components/AuthCard.tsx");
    expect(src).toContain("RuchiLogo");
    expect(src).toMatch(/<RuchiLogo size=\{44\} \/>/);
  });

  it("the welcome gate renders the logo prominently and uses the shared card", () => {
    const src = read("src/components/WelcomeGate.tsx");
    expect(src).toContain("RuchiLogo");
    expect(src).toMatch(/<RuchiLogo size=\{72\} priority \/>/);
    expect(src).toContain("AuthCard");
  });

  it("Home hero renders the logo at priority", () => {
    const src = read("src/components/screens/HomeScreen.tsx");
    expect(src).toContain("RuchiLogo");
    expect(src).toMatch(/<RuchiLogo size=\{28\} priority \/>/);
  });

  it("the logo component never adds wordmark text", () => {
    const src = codeOf(read("src/components/RuchiLogo.tsx"));
    // No visible text node carrying the brand name — alt text only.
    expect(src).not.toMatch(/>\s*RUCHI\s*</);
    expect(src).toContain('alt="RUCHI"');
  });

  it("root layout wires favicon, apple-touch icon and manifest", () => {
    const src = read("src/app/layout.tsx");
    expect(src).toContain('"/ruchi-logo-32.png"');
    expect(src).toContain('"/ruchi-logo.svg"');
    expect(src).toContain('"/ruchi-logo-apple-touch.png"');
    expect(src).toContain('"/manifest.webmanifest"');
  });

  it("the manifest uses any + maskable icons from the official mark", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest"));
    const anyIcons = manifest.icons.filter((i: { purpose?: string }) => i.purpose === "any");
    const maskable = manifest.icons.filter((i: { purpose?: string }) => i.purpose === "maskable");
    expect(anyIcons.length).toBeGreaterThanOrEqual(2);
    expect(maskable.length).toBe(1);
    for (const icon of manifest.icons) {
      expect(icon.src).toMatch(/^\/ruchi-logo-/);
    }
  });
});

describe("brand: palette tokens", () => {
  it("the semantic tokens carry the premium botanical palette", () => {
    const css = read("src/app/globals.css");
    const tokens: Record<string, string> = {
      "--color-cream": "#faf3e7",
      "--color-surface": "#fffaf2",
      "--color-flame": "#c9562b",
      "--color-flame-soft": "#f5d4bd",
      "--color-olive": "#858744",
      "--color-sage": "#35452d",
      "--color-ink": "#2f1d13",
      "--color-line": "#e8d9c8",
    };
    for (const [token, value] of Object.entries(tokens)) {
      expect(css, token).toContain(`${token}: ${value};`);
    }
  });

  it("no retired brand hexes remain in application source", () => {
    const retired = ["#e4572e", "#faf6ef", "#c7431f", "#43755a", "#b97f10", "#26201a"];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".next" || entry.name.startsWith(".")) continue;
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|jsx|mjs|css)$/.test(entry.name) && p !== __filename) {
          const src = readFileSync(p, "utf8").toLowerCase();
          if (retired.some((hex) => src.includes(hex))) offenders.push(p);
        }
      }
    };
    walk(path.join(ROOT, "src"));
    expect(offenders, `Retired palette values remain in: ${offenders.join(", ")}`).toEqual([]);
  });
});

describe("brand: animated opening", () => {
  const canonical = read("public/ruchi-logo.svg");
  const intro = read("src/components/LogoIntro.tsx");
  const shell = read("src/components/SafeArea.tsx");

  /** Path data, whitespace-normalized, for cross-file comparison. */
  const pathsOf = (src: string) =>
    [...src.matchAll(/d="([^"]+)"/g)].map((m) => m[1]!.replace(/\s+/g, " ").trim());

  it("the intro mark is the same artwork as the canonical logo", () => {
    const canon = pathsOf(canonical);
    const animated = new Set(pathsOf(intro));
    expect(canon.length).toBeGreaterThan(4);
    for (const d of canon) expect(animated.has(d), `missing path: ${d.slice(0, 40)}`).toBe(true);
  });

  it("the intro is inline SVG (no image request) and decorative only", () => {
    expect(intro).toContain("<svg");
    expect(intro).not.toContain("<img");
    expect(intro).toContain("aria-hidden");
  });

  it("the intro plays once per app open and cannot replay on navigation", () => {
    // Rendered only by the app shell, from the derived boot-splash gate.
    expect(shell).toContain("LogoIntro");
    expect(shell).toContain("useState(false)");
    expect(shell).toMatch(/!introDone \|\| splashUp/);
    expect(shell).not.toContain("splashGone");

    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".next" || entry.name.startsWith(".")) continue;
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(entry.name) && p !== __filename) {
          if (readFileSync(p, "utf8").includes("LogoIntro")) importers.push(path.relative(ROOT, p));
        }
      }
    };
    walk(path.join(ROOT, "src"));
    expect(importers.sort()).toEqual([
      path.join("src", "components", "LogoIntro.tsx"),
      path.join("src", "components", "SafeArea.tsx"),
    ]);
  });

  it("the opening is brief and respects reduced motion", () => {
    const ms = /const INTRO_MS = (\d+);/.exec(shell)?.[1];
    const reduced = /const INTRO_REDUCED_MS = (\d+);/.exec(shell)?.[1];
    expect(Number(ms)).toBeGreaterThanOrEqual(1200);
    expect(Number(ms)).toBeLessThanOrEqual(1800);
    expect(Number(reduced)).toBeLessThan(Number(ms));
    expect(shell).toContain("useReducedMotion");

    const css = read("src/app/globals.css");
    expect(css).toContain(".intro-word");
    expect(css).toContain("@keyframes introBowl");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("a single-tone variant exists and is exposed by the logo component", () => {
    const mono = read("public/ruchi-mark-mono.svg");
    expect(mono).toContain("<svg");
    expect(mono).not.toContain("<text");
    // One ink colour only.
    const fills = new Set([...mono.matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1]!.toLowerCase()));
    expect([...fills]).toEqual(["#422719"]);
    expect(read("src/components/RuchiLogo.tsx")).toContain('tone === "mono"');
  });
});

describe("auth boundary: no third-party AI in auth flows", () => {
  it("auth modules never import or reference the AI bridge", () => {
    for (const f of [
      "src/lib/auth/supabase.ts",
      "src/lib/auth/supabase-auth.ts",
      "src/lib/auth/supabase-data.ts",
    ]) {
      const src = codeOf(read(f));
      expect(src, f).not.toMatch(/lib\/ai|puter/i);
    }
  });

  it("no screen calls third-party AI auth helpers", () => {
    for (const f of ["src/components/screens/HomeScreen.tsx", "src/components/screens/ProfileScreen.tsx"]) {
      const src = read(f);
      expect(src, `${f} must not call AI-provider auth`).not.toMatch(/puterSignIn|puterSignOut|puter\.auth|puter\.user/);
    }
  }
  );

  it("auth screens keep a startup-safe import graph (no eager AI modules)", () => {
    // The auth surfaces (welcome gate, shared card, Profile) import only
    // Supabase-backed store/auth modules — never a direct lib/ai module.
    for (const f of [
      "src/components/AuthCard.tsx",
      "src/components/WelcomeGate.tsx",
      "src/components/screens/ProfileScreen.tsx",
    ]) {
      const src = read(f);
      expect(src, f).not.toMatch(/from "@\/lib\/ai\//);
    }
  });

  it("Puter.js is fully removed from the source tree", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        if (entry === "node_modules" || entry === ".next" || entry.startsWith(".")) continue;
        const p = path.join(dir, entry);
        if (statSync(p).isDirectory()) {
          walk(p);
        } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry) && p !== __filename && /puter/i.test(readFileSync(p, "utf8"))) {
          offenders.push(p);
        }
      }
    };
    walk(path.join(ROOT, "src"));
    expect(offenders, `Puter references remain in: ${offenders.join(", ")}`).toEqual([]);
  });
});
