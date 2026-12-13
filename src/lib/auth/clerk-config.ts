// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk configuration (client-safe)
// ─────────────────────────────────────────────────────────────
// Only NEXT_PUBLIC_* values are read here, so this module is safe in both the
// browser and the server. The secret key is never referenced.
//
// Two Phase 2.2 findings are encoded as behaviour rather than comments:
//
//   1. §9.6 / clerk#8304 — a *relative* NEXT_PUBLIC_CLERK_PROXY_URL (e.g.
//      `/__clerk`) crashes SSR on Workers with `window is not defined`.
//      A relative proxy is therefore ignored: the app falls back to Clerk's
//      own frontend API host, which is the supported default.
//   2. A malformed key must not crash the whole app at import time. It is
//      treated as "not configured", which degrades to guest-only — the same
//      honest behaviour the app already has when Supabase env vars are absent.

/** True when the value looks like a Clerk publishable key. */
function looksLikePublishableKey(value: string): boolean {
  return /^pk_(test|live)_[A-Za-z0-9._-]+$/.test(value);
}

let warnedAboutInvalidKey = false;

/**
 * The configured Clerk publishable key, or null.
 *
 * Returns null for absent values AND for values that cannot be a publishable
 * key (`pk_test_…` / `pk_live_…`). A placeholder like `your_key_here` would
 * otherwise crash the provider at runtime, taking the whole app down.
 */
export function clerkPublishableKey(): string | null {
  const raw = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const value = (raw ?? "").trim();
  if (value.length === 0) return null;
  if (!looksLikePublishableKey(value)) {
    if (!warnedAboutInvalidKey && typeof console !== "undefined") {
      warnedAboutInvalidKey = true;
      console.warn(
        "[ruchi/auth] NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is set but is not a publishable key (expected pk_test_… or pk_live_…). Accounts stay disabled in this build.",
      );
    }
    return null;
  }
  return value;
}

/** True when Clerk authentication is usable in this build. */
export function isClerkConfigured(): boolean {
  return clerkPublishableKey() !== null;
}

/** True when the configured key is a DEVELOPMENT key (`pk_test_…`). */
export function isDevelopmentClerkKey(): boolean {
  return (clerkPublishableKey() ?? "").startsWith("pk_test_");
}

/**
 * True when Clerk is switched on for this build.
 *
 * A key is a *deployment artifact*, not a product decision: development keys
 * live in a local `.env.local` while the feature is built, and the agreed
 * Phase 3.1 posture is that normal users must not see accounts until the Neon
 * identity mapping and cloud persistence exist.
 *
 * Enabling therefore requires ALL four, and the unset default is disabled:
 *
 *   1. a usable publishable key,
 *   2. that key is a DEVELOPMENT key (`pk_test_…`) — a live key never turns
 *      accounts on, so a copied production key cannot enable the feature,
 *   3. an explicit `NEXT_PUBLIC_CLERK_ENABLED=true|1` opt-in (anything else,
 *      including absent, is off),
 *   4. a non-production build. `next build` inlines `NODE_ENV=production`, so a
 *      production bundle can never enable Clerk — not even with the local
 *      development opt-in present. Turning it on there is a separate decision
 *      that requires a code change, not an environment variable.
 *
 * There is deliberately no other switch: no query parameter, no localStorage
 * key and no console hook can enable Clerk at runtime.
 *
 * Every consumer that decides "may a user sign in / is Clerk the identity
 * authority?" asks this, not `isClerkConfigured()`.
 */
export function isClerkEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isDevelopmentClerkKey()) return false;
  // Read as a literal member expression: Next inlines public env vars by
  // static analysis, and `process.env[name]` would be undefined in the browser.
  const value = (process.env.NEXT_PUBLIC_CLERK_ENABLED ?? "").trim().toLowerCase();
  return value === "true" || value === "1";
}

/**
 * The Clerk proxy URL, but only when it is absolute.
 *
 * A relative path is rejected (see the header note). Absent is the normal
 * case: RUCHI does not use a proxy, which is also the safest Cloudflare
 * posture until a staging deploy proves otherwise.
 */
export function clerkProxyUrl(): string | undefined {
  const raw = (process.env.NEXT_PUBLIC_CLERK_PROXY_URL ?? "").trim();
  if (raw.length === 0) return undefined;
  if (!/^https?:\/\//i.test(raw)) {
    if (typeof console !== "undefined") {
      console.warn(
        "[ruchi/auth] Ignoring relative NEXT_PUBLIC_CLERK_PROXY_URL — a relative proxy path is a known SSR crash on Workers (clerk#8304). Use an absolute URL, or unset it.",
      );
    }
    return undefined;
  }
  return raw;
}

/**
 * True when RUCHI may read/write its Cloud data.
 *
 * Cloud rows are still authorized by Supabase Auth + RLS, and that session does
 * not exist once Clerk owns identity. Until Phase 3.2/3.3 swaps the data layer,
 * signing in with Clerk must therefore degrade to local-only rather than
 * hammering Supabase with requests that can only fail. This is the single
 * switch that expresses that transitional state.
 *
 * It follows the Clerk switch, not the key: a development key with Clerk
 * disabled leaves the app in its pre-Clerk, Supabase-authorized posture, which
 * is the state that key is not allowed to change by itself.
 */
export function isCloudDataEnabled(): boolean {
  return !isClerkEnabled();
}
