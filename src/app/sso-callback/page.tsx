"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — /sso-callback (OAuth return route)
// ─────────────────────────────────────────────────────────────
// Where Clerk sends the browser back after Google. `HandleSSOCallback`
// finishes the flow (creates the session) and then hands control back to us.
//
// Why a dedicated route: the OAuth handshake needs a stable URL that Clerk can
// redirect to, and it must not be swallowed by the app's deep-path redirect.
// `middleware.ts` therefore exempts `/sso-callback`, and this page renders its
// own minimal surface rather than the app shell (there is no app state yet —
// the session is created in this very component).
//
// Failure handling is deliberately quiet: a cancelled or failed handshake
// returns to `/`, where the welcome gate explains what happened. No error is
// rendered here, because this page is transient and never user-initiated.

import { useEffect } from "react";
import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { isClerkEnabled } from "@/lib/auth/clerk-config";

export default function SsoCallbackPage() {
  const router = useRouter();
  const configured = isClerkEnabled();

  // This route exists in every build, but OAuth does not: without Clerk the
  // callback component has no provider context and would crash the page. Send
  // the visitor home instead — there is nothing to complete.
  useEffect(() => {
    if (!configured) router.replace("/");
  }, [configured, router]);

  if (!configured) {
    return (
      <div className="grid min-h-dvh place-items-center px-6">
        <p className="text-[13px] text-muted" role="status" aria-live="polite">
          Returning to RUCHI…
        </p>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <p className="text-[13px] text-muted" role="status" aria-live="polite">
        Finishing sign-in…
      </p>
      <HandleSSOCallback
        // A pending session task (e.g. an org invitation) is not a RUCHI
        // concept, and this app has no separate sign-in/sign-up screens: the
        // only sensible destination is the app root, where the shell decides
        // what to show.
        navigateToSignIn={() => router.replace("/")}
        navigateToSignUp={() => router.replace("/")}
        navigateToApp={({ decorateUrl }) => {
          const target = decorateUrl("/");
          if (target.startsWith("http")) {
            window.location.href = target;
          } else {
            router.replace(target);
          }
        }}
      />
    </div>
  );
}
