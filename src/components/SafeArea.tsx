"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — app shell: boot splash gate + auth flow routing
// ─────────────────────────────────────────────────────────────
// Startup sequence: the static splash (layout.tsx) stays visible until
// the Supabase session check settles, THEN the right experience renders
// — authenticated users land in the app with no sign-in flash, fresh
// visitors get the welcome gate. The splash is removed only after the
// first settled state (never again during internal navigation), with a
// safety cap so a hung network can never trap the user on the splash.

import { useEffect, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { deriveAuthFlowState, useRuchi } from "@/lib/store";
import { useScreen } from "@/lib/store/screens";
import HomeScreen from "@/components/screens/HomeScreen";
import DiscoverScreen from "@/components/screens/DiscoverScreen";
import KitchenScreen from "@/components/screens/KitchenScreen";
import ProfileScreen from "@/components/screens/ProfileScreen";
import MealDetailScreen from "@/components/screens/MealDetailScreen";
import CookingMode from "@/components/screens/CookingMode";
import ScanScreen from "@/components/screens/ScanScreen";
import BottomNav from "@/components/BottomNav";
import TopNav from "@/components/TopNav";
import WelcomeGate from "@/components/WelcomeGate";
import { LogoIntro } from "@/components/LogoIntro";
import { PageTransition } from "@/components/motion";
import { startContentSession } from "@/lib/content";
import { applyDeepLink } from "@/lib/notifications/deep-link";

/** Max ms the splash may hold before falling through to the real UI. */
const SPLASH_CAP_MS = 4000;

/**
 * Brand-intro duration. The drawn sequence runs ~1.7s (bowl → rim → stem →
 * leaves → steam → wordmark → rule), so the hand-off is timed to land just
 * after the tagline rather than clipping it. Never longer than 1.8s.
 */
const INTRO_MS = 1750;
/** Reduced motion: show the finished mark briefly, then go straight in. */
const INTRO_REDUCED_MS = 350;

export default function SafeArea({ children }: { children: React.ReactNode }) {
  const screen = useScreen((s) => s.screen);
  const hydrate = useScreen((s) => s.hydrate);
  const pathname = usePathname();

  // NOTE: deep-link params are read ONCE, by their consumers (Discover
  // reads ?category, applyDeepLink reads everything). Nothing here may
  // peek at them — a read consumes the param and the target screen
  // would never see the notification's promise.

  // Subscribe to the flags the auth state machine derives from.
  useRuchi((s) => s.authReady);
  useRuchi((s) => s.account);
  useRuchi((s) => s.recoveryMode);
  useRuchi((s) => s.pendingConfirmationEmail);

  // Hydration contract: the FIRST client render must match the server's
  // splash output exactly. The auth probe can settle before React's
  // hydration render runs (unconfigured Supabase resolves in a microtask),
  // so the store may already hold a settled state here — trusting it would
  // mismatch the SSR HTML. Gate the live derivation on `mounted` (false on
  // both sides of the first render, true one effect later). This is the
  // canonical prerender-safe pattern; the one-render-late swap is invisible
  // behind the splash by design.
  const [mounted, setMounted] = useState(false);
  const [capFired, setCapFired] = useState(false);
  const authFlow = mounted
    ? deriveAuthFlowState(useRuchi.getState())
    : ("initializing" as const);

  useEffect(() => {
    hydrate();
    // One personality-engine session per app open: advances the rotation
    // clock so returning visits see fresh (but deterministic) voice.
    startContentSession();
  }, [hydrate]);

  // One render later than the SSR HTML — that single deferred render is
  // what keeps the client's first paint identical to the server output.
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Safety cap, armed once on mount: even if the session check hangs
  // (offline, very slow network), the splash can never trap the user —
  // the auth card's own authReady skeletons take over as the honest
  // loading state.
  const applyDeepLinkOnce = useCallback(() => {
    applyDeepLink();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setCapFired(true), SPLASH_CAP_MS);
    return () => clearTimeout(t);
  }, []);

  // Deep-link bridge: read the URL once, route to the right screen,
  // and record the notification as opened. Runs only after auth settles
  // and the cap has fired, so the real UI surfaces first.
  useEffect(() => {
    if (authFlow === "authenticated" || authFlow === "recovery") {
      applyDeepLinkOnce();
    }
  }, [authFlow, applyDeepLinkOnce]);

  // The splash is DERIVED, not toggled: visible only while the session
  // check is unsettled AND the cap hasn't fired. It can never reappear —
  // neither input flips back during internal navigation.
  const splashUp = !capFired && authFlow === "initializing";

  // Cooking Mode takes over the viewport — lock page scroll behind it.
  useEffect(() => {
    document.body.classList.toggle("cooking-lock", screen === "cooking");
    return () => document.body.classList.remove("cooking-lock");
  }, [screen]);

  // Brand intro: one short, CSS-driven opening per app load. The splash is
  // unmounted BY REACT (via state) — never by a native DOM call, which
  // desynchronizes the fiber tree from the DOM and crashes later commits.
  // `introDone` never flips back, so navigation can never replay it.
  const reduceMotion = useReducedMotion();
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(
      () => setIntroDone(true),
      reduceMotion ? INTRO_REDUCED_MS : INTRO_MS,
    );
    return () => clearTimeout(t);
  }, [reduceMotion]);

  const showNav =
    screen === "home" || screen === "discover" || screen === "kitchen" || screen === "profile";

  // The intro holds the screen for its own short beat AND while the session
  // check is still settling (bounded by the cap). Rendering nothing behind
  // it is cheap and prevents a flash of the wrong experience.
  if (!introDone || splashUp) {
    return (
      <>
        <LogoIntro />
        <span hidden>{children}</span>
      </>
    );
  }

  // Public document routes (the privacy policy) render THEIR OWN
  // server-rendered children — the SPA shell (gate, screens, nav) must
  // never take over a document page, or the policy would silently be
  // replaced by the welcome gate after hydration. usePathname is known
  // on both sides, so SSR and the first client render stay identical.
  if (pathname === "/privacy") {
    return (
      <div className="grain min-h-dvh">
        <main className="relative z-[1]">{children}</main>
      </div>
    );
  }

  // Welcome gate covers every pre-auth state: fresh visitor, just signed
  // out, recovery-link landing, and post-signup confirmation notice. The
  // main app (with the user's data) mounts ONLY for authenticated users —
  // no private UI can flash, and the app mounts only behind a session.
  const gated =
    authFlow === "unauthenticated" ||
    authFlow === "recovery" ||
    authFlow === "confirmation-required";

  // Top nav replaces the bottom bar on desktop; both render their own
  // breakpoint visibility classes.
  const nav = gated ? null : showNav ? (
    <>
      <div className="hidden lg:block">
        <TopNav />
      </div>
      <div className="lg:hidden">
        <BottomNav />
      </div>
    </>
  ) : null;

  return (
    <div className="grain min-h-dvh">
      {nav}
      <main className="relative z-[1] mx-auto w-full max-w-md px-4 pb-28 lg:max-w-6xl lg:px-8 lg:pb-16">
        <AnimatePresence mode="wait" initial={false}>
          <PageTransition screenKey={screen}>
            {gated ? (
              <WelcomeGate />
            ) : (
              <>
                {screen === "home" && <HomeScreen />}
                {screen === "discover" && <DiscoverScreen />}
                {screen === "kitchen" && <KitchenScreen />}
                {screen === "profile" && <ProfileScreen />}
                {screen === "meal" && <MealDetailScreen />}
                {screen === "scan" && <ScanScreen />}
              </>
            )}
          </PageTransition>
        </AnimatePresence>
        {/* children kept for SSR shell parity */}
        <span hidden>{children}</span>
      </main>
      {screen === "cooking" && <CookingMode />}
    </div>
  );
}
