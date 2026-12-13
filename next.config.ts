import type { NextConfig } from "next";

// ─────────────────────────────────────────────────────────────
// RUCHI — production configuration
// ─────────────────────────────────────────────────────────────
// Security headers applied to every route. CSP: Next.js needs inline
// scripts for hydration and inline styles for its styling pipeline, so
// those are allowed narrowly. Backend origins are named explicitly:
// Supabase (data, until the Neon migration completes) and Clerk
// (authentication, from Phase 3.1). Frames are denied to third parties but
// allowed for Clerk's own challenge widget; sniffing and referrer leakage
// are closed; HSTS asserts HTTPS for a year.
// ─────────────────────────────────────────────────────────────

// React Refresh (the dev-only HMR runtime) evaluates module source with
// `eval`, so a strict script-src stops Next from hydrating at all in
// development — the server-rendered splash stays on screen forever. Allow
// eval in development ONLY; the production header below is unchanged.
const DEV = process.env.NODE_ENV !== "production";

// Clerk's hosted components load from its frontend API (~*.clerk.accounts.dev
// in development, clerk.<domain> in production) and its bot-protection widget
// from challenges.cloudflare.com. Both must be named explicitly; a custom
// domain would need adding here.
const CLERK_SCRIPT = "https://*.clerk.accounts.dev https://*.clerk.com https://clerk.com";
const CLERK_CHALLENGE = "https://challenges.cloudflare.com";

const CSP = [
  "default-src 'self'",
  // Next.js hydration blobs are nonce-able only with middleware; 'unsafe-inline'
  // scripts on a static SPA shell is the accepted production posture here.
  DEV
    ? `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${CLERK_SCRIPT} ${CLERK_CHALLENGE}`
    : `script-src 'self' 'unsafe-inline' ${CLERK_SCRIPT} ${CLERK_CHALLENGE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://img.clerk.com https://*.clerk.com",
  "media-src 'self'",
  "font-src 'self' data:",
  // Supabase carries the data layer until Phase 3.2/3.3; Clerk carries
  // authentication from Phase 3.1. Both are needed during the transition.
  DEV
    ? `connect-src 'self' https://*.supabase.co wss://*.supabase.co http://127.0.0.1:54321 http://localhost:54321 ws://127.0.0.1:54321 ws://localhost:54321 ${CLERK_SCRIPT} https://api.clerk.com`
    : `connect-src 'self' https://*.supabase.co wss://*.supabase.co ${CLERK_SCRIPT} https://api.clerk.com`,
  `frame-src ${CLERK_SCRIPT} ${CLERK_CHALLENGE}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Upgrade is asserted by HSTS in production; in dev we talk to local
  // Supabase over http, so keep it off there.
  ...(DEV ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  // Single-page consumer app; client store persists to localStorage.
  reactStrictMode: true,
  images: {
    // Local dish photography is served through the Next pipeline as AVIF/WebP.
    formats: ["image/avif", "image/webp"],
    qualities: [75, 88],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
