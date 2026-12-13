// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk provider gate (server component)
// ─────────────────────────────────────────────────────────────
// The ONLY place Clerk's provider is mounted. It exists so the decision
// "does this build run Clerk?" is a testable boundary rather than an
// expression buried in `layout.tsx`:
//
//   disabled  → the app shell renders exactly as it did before Clerk existed
//               (guest-first, local-only). No provider, no bridge, no Clerk
//               script — a publishable key in `.env.local` changes nothing.
//   enabled   → the provider wraps the shell and the session bridge translates
//               Clerk's session into RUCHI's identity.
//
// The decision belongs to `isClerkEnabled()` (development key + explicit
// opt-in + non-production build); this component only obeys it.
//
// It is written with `createElement` rather than JSX on purpose: the test suite
// runs with the app's `jsx: "preserve"` tsconfig, so a `.tsx` boundary could not
// be rendered directly in tests — and an untested mounting boundary is exactly
// the thing this file exists to prevent. There is no JSX to lose here.
//
// Server component by construction: `clerkPublishableKey()` reads a build-time
// value, so SSR and hydration always agree on which tree to render.

/* eslint-disable react/no-children-prop -- This module is deliberately
   JSX-free (see below), and Clerk types `children` as a required prop, so
   passing it in the props object is the only typed way to build the tree
   without JSX. The rule targets JSX children semantics, which do not apply
   to `createElement` calls. */
import { createElement, type ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import SafeArea from "@/components/SafeArea";
import ClerkSessionBridge from "@/components/auth/ClerkSessionBridge";
import {
  clerkProxyUrl,
  clerkPublishableKey,
  isClerkEnabled,
} from "@/lib/auth/clerk-config";

export default function ClerkShell({ children }: { children: ReactNode }) {
  const publishableKey = clerkPublishableKey();

  if (isClerkEnabled() && publishableKey) {
    const app = createElement(SafeArea, {
      children: [createElement(ClerkSessionBridge), children],
    });

    return createElement(ClerkProvider, {
      publishableKey,
      proxyUrl: clerkProxyUrl(),
      children: app,
    });
  }

  return createElement(SafeArea, { children });
}
