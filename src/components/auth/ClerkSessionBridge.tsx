"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — Clerk session bridge
// ─────────────────────────────────────────────────────────────
// Clerk's session lives in React context, not in a subscription the store can
// attach itself. This component is the single translation point:
//
//   Clerk session  →  identity resolution  →  canonical RUCHI account  →  store
//
// Three rules make it safe:
//
//   1. It never applies a session before Clerk has loaded the *user object*.
//      Acting on `isSignedIn` alone would briefly resolve with a null email,
//      mint a provisional id, and then switch ids once the email arrived —
//      which would look like an owner change and neutralise local history.
//   2. It resolves each subject at most once per page load. A transient
//      failure therefore cannot flip an id mid-session; the device keeps the
//      id it started with until the next load.
//   3. A resolution that would use the Clerk subject as the RUCHI id throws in
//      `accountUserFromIdentity`; the bridge fails closed to signed-out rather
//      than presenting a wrong identity.
//
// The bridge renders nothing: it has no UI, no layout influence and no effect
// on guest rendering.

import { useEffect, useRef } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import {
  applyClerkSession,
  initClerkAuthLifecycle,
  setClerkSignOutHandler,
} from "@/lib/store";
import {
  accountUserFromIdentity,
  type ClerkIdentity,
  type IdentityResolution,
} from "@/lib/auth/identity";
import { resolveClerkIdentity } from "@/lib/auth/identity-resolver";

export default function ClerkSessionBridge() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { isLoaded: userLoaded, user } = useUser();
  const { signOut } = useClerk();

  // subject → FULL resolution (status + id), for this page load only. The
  // status is what the store needs: `created` may adopt this device's own
  // kitchen, `linked`/`unverified`/`unavailable` must not.
  const resolved = useRef(new Map<string, IdentityResolution>());

  useEffect(() => {
    initClerkAuthLifecycle();
  }, []);

  // The store's `signOut` action needs the real Clerk sign-out; the Supabase
  // call would be a no-op and the session would survive the click.
  useEffect(() => {
    setClerkSignOutHandler(async () => {
      await signOut({ redirectUrl: "/" });
    });
    return () => setClerkSignOutHandler(null);
  }, [signOut]);

  const subject = userId ?? null;
  const primary = user?.primaryEmailAddress ?? null;
  const email = primary?.emailAddress ?? null;
  const emailVerified = primary?.verification?.status === "verified";
  const displayName =
    [user?.firstName, user?.lastName]
      .map((part) => (part ?? "").trim())
      .filter((part) => part.length > 0)
      .join(" ") ||
    user?.username ||
    null;

  useEffect(() => {
    if (!isLoaded || !userLoaded) return;

    if (!isSignedIn || !subject) {
      resolved.current.clear();
      void applyClerkSession(null, null);
      return;
    }

    const identity: ClerkIdentity = { subject, email, emailVerified, displayName };
    let cancelled = false;

    void (async () => {
      let resolution = resolved.current.get(subject);
      if (!resolution) {
        resolution = await resolveClerkIdentity(identity);
        if (cancelled) return;
        resolved.current.set(subject, resolution);
      }

      // Re-run the resolution through the canonical constructor so the
      // subject-as-id guard is enforced on the applied value, not just on the
      // fresh network result. The REAL status is preserved — no "linked"
      // substitution.
      let account;
      try {
        account = accountUserFromIdentity(identity, resolution);
      } catch {
        await applyClerkSession(null, null);
        return;
      }

      if (cancelled) return;
      await applyClerkSession(account, resolution);
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, userLoaded, isSignedIn, subject, email, emailVerified, displayName]);

  return null;
}
