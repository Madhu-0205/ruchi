"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — app shell: boot splash gate + auth flow routing
// ─────────────────────────────────────────────────────────────
// Startup sequence: this shell is the single place the auth lifecycle is
// started — one listener, one initial session probe. The static splash
// (layout.tsx) stays visible until that check settles, THEN the app
// renders with no sign-in flash. RUCHI is guest-first: settling without a
// session lands in the app, not on a wall. The welcome gate is reserved
// for states the user is already inside an auth action (a password
// recovery link, or the post-signup confirmation notice). The splash is
// removed only after the first settled state (never again during
// internal navigation), with a safety cap so a hung network can never
// trap the user on the splash.

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import {
  deriveAuthFlowState,
  hydrateLocalPersistence,
  initAuthListener,
  useRuchi,
} from "@/lib/store";
import { useScreen } from "@/lib/store/screens";
import HomeScreen from "@/components/screens/HomeScreen";
import DiscoverScreen from "@/components/screens/DiscoverScreen";
import KitchenScreen from "@/components/screens/KitchenScreen";
import GroceryScreen from "@/components/screens/GroceryScreen";
import MealPlannerScreen from "@/components/screens/MealPlannerScreen";
import ThaliBuilderScreen from "@/components/screens/ThaliBuilderScreen";
import { useHousehold } from "@/lib/store/household";
import {
  activateHousehold,
  householdOwnerKey,
  resolveGuestImport,
  syncHousehold,
  type GuestImportDecision,
  type GuestLedgerSummary,
} from "@/lib/household/lifecycle";
import HouseholdImportPrompt from "@/components/HouseholdImportPrompt";
import ProfileScreen from "@/components/screens/ProfileScreen";
import MealDetailScreen from "@/components/screens/MealDetailScreen";
import CookingMode from "@/components/screens/CookingMode";
import ScanScreen from "@/components/screens/ScanScreen";
import BottomNav from "@/components/BottomNav";
import TopNav from "@/components/TopNav";
import AskRuchi from "@/components/AskRuchi";
import { useAsk } from "@/lib/store/ask";
import { Sparkles } from "lucide-react";
import WelcomeGate from "@/components/WelcomeGate";
import { LogoIntro } from "@/components/LogoIntro";
import { PageTransition } from "@/components/motion";
import { startContentSession } from "@/lib/content";
import { applyDeepLink } from "@/lib/notifications/deep-link";
import { startupCookTarget } from "@/lib/engine/cooking-navigation";
import { useScreenMemory } from "@/lib/store/screen-memory";
import { getRecipe } from "@/lib/data/recipes";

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
  const navKind = useScreen((s) => s.navKind);
  const navTick = useScreen((s) => s.navTick);
  const pathname = usePathname();
  const openAsk = useAsk((s) => s.openAsk);

  // The floating assistant must not sit over cards, totals or form actions.
  // It appears only near the top or bottom of a screen, hides while the
  // mobile keyboard is open, and is removed on screens that already own a
  // sticky primary action (meal detail, cooking, scan, groceries, planner).
  const [fabVisible, setFabVisible] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Screens that have no other Ask RUCHI entry point. Everything else owns a
  // contextual assistant button or a sticky action bar.
  const fabScreen =
    screen !== "cooking" &&
    screen !== "scan" &&
    screen !== "meal" &&
    screen !== "grocery" &&
    screen !== "planner" &&
    screen !== "home" &&
    screen !== "discover";
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      // Only at the very end of the page, where the reserved bottom padding
      // means the button cannot sit over content.
      setFabVisible(max <= 0 ? true : y > max - 140);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // Content can grow after the splash/intro or after async data arrives.
    // Re-check visibility when the page height changes so the floating
    // assistant does not stay on top of cards near the top of a long screen.
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(onScroll) : null;
    if (ro) {
      ro.observe(document.body);
      const main = document.querySelector("main");
      if (main) ro.observe(main);
    }
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      ro?.disconnect();
    };
  }, [screen]);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKeyboardOpen(vv.height < window.innerHeight * 0.75);
    onResize();
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  // NOTE: deep-link params are read ONCE, by their consumers (Discover
  // reads ?category, applyDeepLink reads everything). Nothing here may
  // peek at them — a read consumes the param and the target screen
  // would never see the notification's promise.

  // Subscribe to the flags the auth state machine derives from.
  const authReady = useRuchi((s) => s.authReady);
  const account = useRuchi((s) => s.account);
  const persistenceReady = useRuchi((s) => s.persistenceReady);
  const inventory = useRuchi((s) => s.inventory);
  const householdReady = useHousehold((s) => s.hydrated);
  const migrateKitchen = useHousehold((s) => s.migrateKitchen);
  useRuchi((s) => s.recoveryMode);
  useRuchi((s) => s.pendingConfirmationEmail);

  // Identity-aware hydration for a device with no session: the store never
  // reads localStorage until an owner has been chosen, so this is the one
  // call that loads the device's own kitchen. It runs only after the session
  // question settles, and never for a signed-in session (that transition
  // hydrates its own account partition).
  useEffect(() => {
    if (!authReady || account || persistenceReady) return;
    void hydrateLocalPersistence();
  }, [authReady, account, persistenceReady]);

  // Household ledger (pantry quantities, plans, groceries) is owner-scoped:
  // a guest keeps the device partition, a signed-in account gets its own
  // (adopting the device's data once, on the first account that claims it).
  // Waiting for auth prevents reading one owner's ledger under another.
  const accountId = account?.id ?? null;
  const [guestImport, setGuestImport] = useState<GuestLedgerSummary | null>(null);
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    // `activateHousehold` establishes ownership before it uploads anything.
    // The first account on a device that holds guest records gets a
    // question back instead of a silent upload.
    void activateHousehold(accountId ? householdOwnerKey(accountId) : null).then((result) => {
      if (!cancelled) setGuestImport(result.pendingImport);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, accountId]);

  const chooseGuestImport = (decision: GuestImportDecision) => {
    if (!accountId) return;
    const ownerKey = householdOwnerKey(accountId);
    resolveGuestImport(ownerKey, decision);
    setGuestImport(null);
    void syncHousehold(ownerKey);
  };
  useEffect(() => {
    if (!householdReady || !persistenceReady) return;
    if (inventory.length === 0) return;
    migrateKitchen(inventory);
  }, [householdReady, persistenceReady, inventory, migrateKitchen]);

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
    // The auth lifecycle starts here — exactly once per page load. The
    // store's listener is idempotent, so a remount (or StrictMode's
    // deliberate double-invoke) cannot attach a second subscription.
    initAuthListener();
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
  // and the cap has fired, so the real UI surfaces first. A settled signed-out
  // guest is a real app user too, so notification taps (including a timer
  // alert's ?resume=<recipeId>) must land on their screen as well.
  const deepLinkReady =
    authFlow === "authenticated" ||
    authFlow === "recovery" ||
    authFlow === "unauthenticated";
  useEffect(() => {
    if (deepLinkReady) {
      applyDeepLinkOnce();
    }
  }, [deepLinkReady, applyDeepLinkOnce]);

  // Reload recovery: once the loaded owner's saved cook is in memory,
  // land back in Cooking Mode at that step instead of Home. Runs once per
  // load and only for the owner whose partition is already loaded, so a
  // different account's cook can never appear. A deep link that already
  // chose a screen wins; the saved cook only fills an untouched Home.
  const reloadResumeDone = useRef(false);
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    if (deepLinkReady) deepLinkApplied.current = true;
  }, [deepLinkReady]);
  useEffect(() => {
    if (reloadResumeDone.current) return;
    if (!persistenceReady) return;
    if (useScreen.getState().screen !== "home") {
      reloadResumeDone.current = true;
      return;
    }
    if (deepLinkApplied.current) {
      reloadResumeDone.current = true;
      return;
    }
    const paused = useRuchi.getState().pausedCooking;
    const target = startupCookTarget(paused, (id) => Boolean(getRecipe(id)));
    reloadResumeDone.current = true;
    if (!target) return;
    useScreen.getState().go("cooking", { recipeId: target.recipeId, servings: target.servings });
  }, [persistenceReady]);

  // The splash is DERIVED, not toggled: visible only while the session
  // check is unsettled AND the cap hasn't fired. It can never reappear —
  // neither input flips back during internal navigation.
  const splashUp = !capFired && authFlow === "initializing";

  // Cooking Mode takes over the viewport — lock page scroll behind it.
  useEffect(() => {
    document.body.classList.toggle("cooking-lock", screen === "cooking");
    return () => document.body.classList.remove("cooking-lock");
  }, [screen]);

  // Scroll restoration: remember where each screen was left. Back / browser
  // Back / Forward restore it; a new push starts at the top.
  useEffect(() => {
    if (screen === "cooking") return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        useScreenMemory.getState().setScroll(screen, window.scrollY);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [screen]);
  const lastNavTick = useRef(0);
  useEffect(() => {
    if (lastNavTick.current === navTick) return;
    lastNavTick.current = navTick;
    if (screen === "cooking") return;
    const restore = navKind === "back" || navKind === "pop";
    const y = restore ? useScreenMemory.getState().scrollFor(screen) : 0;
    const id = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(id);
  }, [screen, navTick, navKind]);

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
    screen === "home" ||
    screen === "discover" ||
    screen === "kitchen" ||
    screen === "profile" ||
    screen === "grocery" ||
    screen === "planner" ||
    screen === "builder";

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
  if (pathname === "/privacy" || pathname === "/cookbook") {
    return (
      <div className="grain min-h-dvh">
        <main className="relative z-[1]">{children}</main>
      </div>
    );
  }

  // Guest-first by product decision: cooking never requires an account,
  // so a settled "no session" state renders the app with its local data —
  // never an auth wall. The gate is only for states the user is already
  // inside an auth action: a password-recovery link (the session exists
  // but the password must be replaced before anything else is shown) and
  // the post-signup confirmation notice.
  const gated = authFlow === "recovery" || authFlow === "confirmation-required";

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
      <main className={`relative z-[1] mx-auto w-full max-w-md px-4 sm:max-w-2xl sm:px-6 lg:max-w-6xl lg:px-8 ${screen === "meal" ? "pb-0 lg:pb-16" : fabScreen ? "pb-[calc(188px+env(safe-area-inset-bottom))] lg:pb-28" : "pb-[calc(104px+env(safe-area-inset-bottom))] lg:pb-16"}`}>
        {/* Navigation is correctness-critical: never hold the incoming screen
            behind an exit animation. The old screen may finish exiting while
            the new one is already mounted. */}
        <AnimatePresence initial={false}>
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
                {screen === "grocery" && <GroceryScreen />}
                {screen === "planner" && <MealPlannerScreen />}
                {screen === "builder" && <ThaliBuilderScreen />}
              </>
            )}
          </PageTransition>
        </AnimatePresence>
        {/* children kept for SSR shell parity */}
        <span hidden>{children}</span>
      </main>
      {screen === "cooking" && <CookingMode />}

      {/* Ask RUCHI — one entry point for every cooking surface. Hidden while
          Cooking Mode owns the screen (its own step help calls the same
          assistant) and on the scan flow, which has a single job. */}
      {!gated && fabScreen && (
          <button
            onClick={() => openAsk()}
            aria-label="Ask RUCHI"
            tabIndex={fabVisible && !keyboardOpen ? 0 : -1}
            className={`fixed bottom-[calc(env(safe-area-inset-bottom)+98px)] right-4 z-40 h-12 w-12 items-center justify-center gap-2 rounded-full bg-ink text-cream shadow-lifted transition-all duration-200 active:scale-[0.97] sm:right-6 sm:h-auto sm:w-auto sm:min-h-[46px] sm:px-4 sm:py-3 lg:bottom-8 lg:right-8 ${
              fabVisible && !keyboardOpen
                ? "inline-flex opacity-100"
                : "pointer-events-none opacity-0"
            }`}
          >
            <Sparkles size={16} strokeWidth={2.2} aria-hidden />
            <span className="hidden text-[13px] font-semibold sm:inline">Ask RUCHI</span>
          </button>
        )}

      <AskRuchi />

      {guestImport && account && (
        <HouseholdImportPrompt
          summary={guestImport}
          accountLabel={
            account.email
              ? account.displayName && account.displayName !== account.email
                ? `${account.displayName} (${account.email})`
                : account.email
              : "your account"
          }
          onChoose={chooseGuestImport}
        />
      )}
    </div>
  );
}
