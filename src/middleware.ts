// ─────────────────────────────────────────────────────────────
// RUCHI — middleware: single-application route posture + Clerk context
// ─────────────────────────────────────────────────────────────
// RUCHI is a single-page application: the product lives at `/`. Any manually
// entered deep path gets a hard HTTP 307 back to `/`, where the shell decides
// what to show. No protected content is ever served at a deep path, and the
// redirect works for non-browser clients.
//
// Phase 3.1 adds one responsibility: when Clerk accounts are explicitly
// enabled, its middleware runs first so that server routes and the OAuth
// callback have a verified session context. It does not authorize anything by itself — no `auth.protect()`
// here, because the app is guest-first and `/` must stay public.
//
// Exemptions (both eras):
//   • `/api/*`        — routes verify their own caller; Clerk needs context
//   • `/_next/*`, icons, manifest, service worker — static assets
//   • `/privacy`      — public policy document (app-store requirement)
//   • `/sso-callback` — where Google returns; it must reach its page

import { NextResponse, type NextRequest } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { isClerkEnabled } from "@/lib/auth/clerk-config";

/** Paths that must resolve without the deep-path redirect. */
const PASSTHROUGH = [
  "/api",
  "/_next",
  "/favicon.ico",
  "/sw.js",
  "/manifest.webmanifest",
  "/ruchi-logo",
  "/food",
  "/privacy",
  "/cookbook",
  "/sso-callback",
] as const;

function passesThrough(pathname: string): boolean {
  if (pathname === "/") return true;
  return PASSTHROUGH.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`) || pathname.startsWith(prefix),
  );
}

/** The product's only route posture: deep paths go home. */
function route(req: NextRequest): NextResponse {
  if (passesThrough(req.nextUrl.pathname)) return NextResponse.next();
  return NextResponse.redirect(new URL("/", req.url), 307);
}

// `clerkMiddleware` needs a publishable key at construction time, so it is
// built only when accounts are enabled (key AND the explicit opt-in). Without
// both, the app keeps the exact behaviour it had before this phase — a stray
// development key cannot switch Clerk on by itself.
const handler = isClerkEnabled()
  ? clerkMiddleware((_auth, req) => route(req))
  : route;

export default handler;

export const config = {
  // Everything except Next internals and the static files that must always be
  // reachable. `/api` is INCLUDED so Clerk can attach request context; the
  // handler passes it through unchanged.
  matcher: [
    "/((?!_next|favicon.ico|sw.js|manifest.webmanifest|ruchi-logo).+)",
  ],
};
