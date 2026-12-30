// ─────────────────────────────────────────────────────────────
// RUCHI — screen router (client-side) + browser history bridge
// ─────────────────────────────────────────────────────────────
// One authority for navigation:
//   • Zustand holds the current route for React.
//   • Browser history holds the route stack (history.state.ruchi), so
//     Back / Forward, refresh and direct URLs all agree with the UI.
//   • The URL carries the route (?screen=...&id=...&servings=...), so a
//     refresh or a shared link restores the same screen.
//
// Notification deep links (?recipe=, ?resume=, ?category=, ?n=) are
// still owned by lib/notifications/deep-link.ts. Their `recipe` param is
// intentionally NOT the app route param (`id`), so the two never clash.

import { create } from "zustand";
import { useScreenMemory } from "@/lib/store/screen-memory";

export type Screen =
  | "home"
  | "discover"
  | "kitchen"
  | "profile"
  | "meal"
  | "cooking"
  | "scan"
  | "grocery"
  | "planner"
  | "builder";

const SCREENS: readonly Screen[] = [
  "home",
  "discover",
  "kitchen",
  "profile",
  "meal",
  "cooking",
  "scan",
  "grocery",
  "planner",
  "builder",
];

const SERVING_OPTIONS = [1, 2, 3, 4, 6];

/** A complete, serialisable destination. */
export interface RouteTarget {
  screen: Screen;
  recipeId?: string;
  servings?: number;
  optionalIds?: string[];
  /** Selected approved replacements: original ingredient id → replacement id. */
  substitutions?: Record<string, string>;
  /** Profile only: open and focus the allergies section. */
  section?: "allergies";
}

export interface RouteEntry {
  route: RouteTarget;
  stack: RouteTarget[];
  index: number;
  /** Present only on overlay history entries (dialog dismissal). */
  overlay?: string;
}

interface GoOptions {
  recipeId?: string;
  servings?: number;
  optionalIds?: string[];
  substitutions?: Record<string, string>;
  section?: "allergies";
  /** Where to return after completing the next screen's task (allergy review). */
  returnTo?: RouteTarget | null;
  /** Replace the current history entry instead of pushing a new one. */
  replace?: boolean;
}

interface ScreenState {
  screen: Screen;
  recipeId?: string;
  /** Portion choice carried from recipe detail to cooking / meal. */
  servings?: number;
  /** Optional ingredient ids the user selected for this cook. */
  optionalIds?: string[];
  /** Selected approved replacements carried from recipe detail to cooking. */
  substitutions?: Record<string, string>;
  cameFrom?: Screen;
  history: Screen[];
  /** Pending destination after finishing a task (allergy review). */
  returnTo: RouteTarget | null;
  /** Profile section to focus when entering the screen. */
  profileSection?: "allergies";
  /** Route entry overlay currently open (browser Back closes it first). */
  overlayId?: string;
  /** How the last route change happened — drives scroll restoration. */
  navKind: "initial" | "push" | "replace" | "back" | "pop";
  navTick: number;

  go: (s: Screen, opts?: GoOptions) => void;
  back: () => void;
  /** True when there is a real internal previous destination. */
  canBack: () => boolean;
  /**
   * Jump straight to home and forget the navigation stack. Used when the
   * current screen's context is gone for good — e.g. after the user's
   * account was deleted, where "back" would return to a dead profile.
   */
  backToHome: () => void;
  /** Keep the current destination but drop owner-specific stack/state. */
  onOwnerChange: () => void;
  /** Update the current entry (servings on recipe detail) without new history. */
  syncRoute: (patch: Partial<RouteTarget>) => void;
  /** Return to the pending destination after a task (allergy review). */
  navigateReturn: () => void;
  /** Push an overlay entry so browser Back dismisses the overlay first. */
  pushOverlay: (id: string) => void;
  /** Close an overlay entry (pops the browser entry when it is the top one). */
  closeOverlay: (id: string) => void;
  hydrate: () => void;
}

// ── pure route helpers ───────────────────────────────────────

export function isScreen(value: unknown): value is Screen {
  return typeof value === "string" && (SCREENS as readonly string[]).includes(value);
}

export function sanitizeRoute(input: Partial<RouteTarget> | null | undefined): RouteTarget {
  if (!input || !isScreen(input.screen)) return { screen: "home" };
  const route: RouteTarget = { screen: input.screen };
  if (
    typeof input.recipeId === "string" &&
    input.recipeId.length > 0 &&
    (input.screen === "meal" || input.screen === "cooking")
  ) {
    route.recipeId = input.recipeId;
  }
  if (
    typeof input.servings === "number" &&
    SERVING_OPTIONS.includes(input.servings) &&
    (input.screen === "meal" || input.screen === "cooking")
  ) {
    route.servings = input.servings;
  }
  if (
    (input.screen === "cooking" || input.screen === "meal") &&
    Array.isArray(input.optionalIds)
  ) {
    route.optionalIds = input.optionalIds.filter((v): v is string => typeof v === "string");
  }
  if (
    (input.screen === "cooking" || input.screen === "meal") &&
    input.substitutions &&
    typeof input.substitutions === "object" &&
    !Array.isArray(input.substitutions)
  ) {
    const clean: Record<string, string> = {};
    for (const [missingId, useId] of Object.entries(input.substitutions)) {
      if (
        typeof useId === "string" &&
        useId.length > 0 &&
        missingId.length > 0 &&
        /^[a-z0-9-]+$/i.test(missingId) &&
        /^[a-z0-9-]+$/i.test(useId)
      ) {
        clean[missingId] = useId;
      }
    }
    if (Object.keys(clean).length > 0) route.substitutions = clean;
  }
  if (input.screen === "profile" && input.section === "allergies") {
    route.section = "allergies";
  }
  return route;
}

function substitutionsKey(value?: Record<string, string>): string {
  if (!value) return "";
  return Object.keys(value)
    .sort()
    .map((key) => `${key}:${value[key]}`)
    .join(",");
}

export function sameRoute(a: RouteTarget, b: RouteTarget): boolean {
  return (
    a.screen === b.screen &&
    a.recipeId === b.recipeId &&
    a.servings === b.servings &&
    a.section === b.section &&
    JSON.stringify(a.optionalIds ?? []) === JSON.stringify(b.optionalIds ?? []) &&
    substitutionsKey(a.substitutions) === substitutionsKey(b.substitutions)
  );
}

/** Parse the app route from a query string. Unknown values fall back to home. */
export function parseRouteFromQuery(search: string): RouteTarget {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return { screen: "home" };
  }
  const rawScreen = params.get("screen");
  if (!isScreen(rawScreen) || rawScreen === "home") return { screen: "home" };
  const rawId = params.get("id") ?? undefined;
  const rawServings = params.get("servings");
  const servings = rawServings ? Number(rawServings) : undefined;
  const optionalIds = params.get("optional")
    ? params
        .get("optional")!
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean)
    : undefined;
  const substitutions: Record<string, string> = {};
  for (const pair of params.getAll("swap")) {
    const [missingId, useId] = pair.split(":");
    if (missingId && useId) substitutions[missingId] = useId;
  }
  return sanitizeRoute({
    screen: rawScreen,
    recipeId: rawId,
    servings,
    optionalIds,
    substitutions: Object.keys(substitutions).length > 0 ? substitutions : undefined,
    section: params.get("section") === "allergies" ? "allergies" : undefined,
  });
}

/** Build the URL for a route. Home is the clean root path. */
export function routeToUrl(route: RouteTarget, basePath = "/"): string {
  const safe = sanitizeRoute(route);
  const params = new URLSearchParams();
  if (safe.screen !== "home") {
    params.set("screen", safe.screen);
    if (safe.recipeId) params.set("id", safe.recipeId);
    if (safe.servings) params.set("servings", String(safe.servings));
    if (safe.optionalIds && safe.optionalIds.length > 0) {
      params.set("optional", safe.optionalIds.join(","));
    }
    if (safe.substitutions) {
      for (const [missingId, useId] of Object.entries(safe.substitutions)) {
        params.append("swap", `${missingId}:${useId}`);
      }
    }
    if (safe.section) params.set("section", safe.section);
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function routeFromHistoryState(state: unknown): RouteEntry | null {
  if (!state || typeof state !== "object") return null;
  const ruchi = (state as { ruchi?: unknown }).ruchi;
  if (!ruchi || typeof ruchi !== "object") return null;
  const raw = ruchi as {
    route?: Partial<RouteTarget>;
    stack?: Partial<RouteTarget>[];
    index?: number;
    overlay?: unknown;
  };
  if (!raw.route || !isScreen(raw.route.screen)) return null;
  const route = sanitizeRoute(raw.route);
  const stack = Array.isArray(raw.stack)
    ? raw.stack.map((r) => sanitizeRoute(r))
    : [route];
  const index =
    typeof raw.index === "number" && raw.index >= 0 && raw.index < stack.length
      ? raw.index
      : stack.length - 1;
  return {
    route,
    stack,
    index,
    ...(typeof raw.overlay === "string" ? { overlay: raw.overlay } : {}),
  };
}

// ── browser history adapter (no-op in node tests) ────────────

type BrowserHistory = {
  state: unknown;
  pushState: (data: unknown, unused: string, url?: string | URL | null) => void;
  replaceState: (data: unknown, unused: string, url?: string | URL | null) => void;
  back: () => void;
  go: (delta: number) => void;
};

function browserHistory(): BrowserHistory | null {
  if (typeof window === "undefined") return null;
  const h = (window as unknown as { history?: BrowserHistory }).history;
  if (!h || typeof h.pushState !== "function") return null;
  return h;
}

function browserLocation(): { pathname: string; search: string } | null {
  if (typeof window === "undefined") return null;
  const loc = (window as unknown as { location?: { pathname?: string; search?: string } }).location;
  if (!loc || typeof loc.pathname !== "string") return null;
  return { pathname: loc.pathname, search: loc.search ?? "" };
}

function readEntry(): RouteEntry | null {
  const h = browserHistory();
  if (!h) return null;
  return routeFromHistoryState(h.state);
}

let listenerInstalled = false;
let pendingSyncedRoute: RouteTarget | null = null;
/** Route changes made while an overlay is open must also land on the base entry. */
let pendingOverlayRoute: RouteTarget | null = null;

function stateFor(entry: RouteEntry): { ruchi: RouteEntry } {
  // Keep Next.js history internals (__NA and the router tree) on every entry.
  // If they are dropped, Next treats a popstate as a foreign entry and reloads
  // the whole page instead of letting an overlay close in place.
  const current = browserHistory()?.state;
  const base =
    current && typeof current === "object" && !Array.isArray(current)
      ? (current as Record<string, unknown>)
      : null;
  return base ? { ...base, ruchi: entry } : { ruchi: entry };
}

export const useScreen = create<ScreenState>()((set, get) => {
  /** Write the current-entry projection without touching browser history. */
  const setFromRoute = (
    route: RouteTarget,
    extra: Partial<ScreenState> = {},
  ) => {
    const st = get();
    set({
      screen: route.screen,
      recipeId: route.recipeId,
      servings: route.servings,
      optionalIds: route.optionalIds,
      substitutions: route.substitutions,
      profileSection: route.section,
      cameFrom: route.screen === st.screen ? st.cameFrom : st.screen,
      history: [...st.history, st.screen].slice(-20),
      ...extra,
    });
  };

  const replaceBrowserEntry = (entry: RouteEntry) => {
    const loc = browserLocation();
    const base = loc?.pathname === "/" ? "/" : "/";
    browserHistory()?.replaceState(stateFor(entry), "", routeToUrl(entry.route, base));
  };

  const handlePop = (event: { state?: unknown } | Event) => {
    const state = (event as { state?: unknown }).state;
    let entry = routeFromHistoryState(state);
    const current = get();
    if (entry) {
      // Leaving an overlay must not roll back route choices (servings, swaps,
      // optional ingredients) made while it was open. The history entry under
      // the overlay still holds the old route, so write the latest route there.
      if (pendingOverlayRoute && !entry.overlay) {
        const pending = pendingOverlayRoute;
        pendingOverlayRoute = null;
        if (
          entry.route.screen === pending.screen &&
          entry.route.recipeId === pending.recipeId
        ) {
          const route = sanitizeRoute(pending);
          entry = {
            ...entry,
            route,
            stack: entry.stack.map((r, i) => (i === entry!.index ? route : r)),
          };
          replaceBrowserEntry(entry);
        }
      } else if (!entry.overlay) {
        pendingOverlayRoute = null;
      }
      // Same route: an overlay entry was pushed/popped. Only sync the overlay.
      if (
        entry.route.screen === current.screen &&
        entry.route.recipeId === current.recipeId &&
        entry.route.servings === current.servings &&
        entry.route.section === current.profileSection &&
        JSON.stringify(entry.route.optionalIds ?? []) ===
          JSON.stringify(current.optionalIds ?? []) &&
        substitutionsKey(entry.route.substitutions) ===
          substitutionsKey(current.substitutions)
      ) {
        set({ overlayId: entry.overlay });
        return;
      }
      const navKind: ScreenState["navKind"] =
        pendingSyncedRoute &&
        sameRoute(pendingSyncedRoute, entry.route)
          ? "back"
          : "pop";
      pendingSyncedRoute = null;
      set({
        screen: entry.route.screen,
        recipeId: entry.route.recipeId,
        servings: entry.route.servings,
        optionalIds: entry.route.optionalIds,
        substitutions: entry.route.substitutions,
        profileSection: entry.route.section,
        cameFrom: current.screen,
        overlayId: entry.overlay,
        returnTo:
          entry.route.screen === "meal" || entry.route.screen === "home"
            ? null
            : current.returnTo,
        history: [],
        navKind,
        navTick: current.navTick + 1,
      });
      return;
    }
    // A history entry that is not ours (e.g. returning from /privacy).
    const loc = browserLocation();
    const fromUrl = loc ? parseRouteFromQuery(loc.search) : { screen: "home" as const };
    if (
      fromUrl.screen === current.screen &&
      fromUrl.recipeId === current.recipeId &&
      fromUrl.servings === current.servings
    ) {
      set({ overlayId: undefined });
      return;
    }
    set({
      screen: fromUrl.screen,
      recipeId: fromUrl.recipeId,
      servings: fromUrl.servings,
      optionalIds: fromUrl.optionalIds,
      substitutions: fromUrl.substitutions,
      profileSection: fromUrl.section,
      cameFrom: current.screen,
      overlayId: undefined,
      history: [],
      navKind: "pop",
      navTick: current.navTick + 1,
    });
  };

  return {
    screen: "home",
    recipeId: undefined,
    substitutions: undefined,
    cameFrom: undefined,
    history: [],
    returnTo: null,
    profileSection: undefined,
    overlayId: undefined,
    navKind: "initial",
    navTick: 0,

    go: (s, opts) => {
      pendingOverlayRoute = null;
      const st = get();
      const recipeId =
        opts?.recipeId ?? (s === "meal" || s === "cooking" ? st.recipeId : undefined);
      const next = sanitizeRoute({
        screen: s,
        recipeId,
        servings: s === "cooking" || s === "meal" ? opts?.servings : undefined,
        optionalIds:
          s === "cooking" || s === "meal" ? opts?.optionalIds : undefined,
        substitutions:
          s === "cooking" || s === "meal" ? opts?.substitutions : undefined,
        section: s === "profile" ? opts?.section : undefined,
      });

      const currentRoute = sanitizeRoute({
        screen: st.screen,
        recipeId: st.recipeId,
        servings: st.servings,
        optionalIds: st.optionalIds,
        substitutions: st.substitutions,
        section: st.profileSection,
      });
      const nextReturnTo =
        opts && "returnTo" in opts ? (opts.returnTo ? sanitizeRoute(opts.returnTo) : null) : null;

      if (!opts?.replace && sameRoute(currentRoute, next) && nextReturnTo === null) {
        // Same destination: no duplicate history entry, no transition.
        return;
      }

      const h = browserHistory();
      if (h) {
        const entry = readEntry();
        const stack = entry
          ? entry.stack.slice(0, entry.index + 1)
          : [currentRoute];
        const index = stack.length - 1;
        const nextStack = opts?.replace
          ? [...stack.slice(0, index), next]
          : [...stack, next];
        const nextIndex = nextStack.length - 1;
        const newEntry: RouteEntry = { route: next, stack: nextStack, index: nextIndex };
        const url = routeToUrl(next, "/");
        if (opts?.replace) h.replaceState(stateFor(newEntry), "", url);
        else h.pushState(stateFor(newEntry), "", url);
      }

      setFromRoute(next, {
        ...(opts && "returnTo" in opts ? { returnTo: nextReturnTo } : { returnTo: null }),
        overlayId: undefined,
        navKind: opts?.replace ? "replace" : "push",
        navTick: st.navTick + 1,
      });
    },

    back: () => {
      pendingOverlayRoute = null;
      const st = get();
      const h = browserHistory();
      const entry = readEntry();
      if (h && entry && entry.index > 0) {
        const target = entry.stack[entry.index - 1]!;
        pendingSyncedRoute = target;
        // Update the UI immediately; the browser popstate confirms the same route.
        set({
          screen: target.screen,
          recipeId: target.recipeId,
          servings: target.servings,
          optionalIds: target.optionalIds,
          substitutions: target.substitutions,
          profileSection: target.section,
          cameFrom: st.screen,
          overlayId: undefined,
          returnTo: target.screen === "meal" ? null : st.returnTo,
          history: [],
          navKind: "back",
          navTick: st.navTick + 1,
        });
        try {
          // An overlay adds one entry above the current route. Step over
          // both so Back lands on the screen before this route.
          h.go(entry.overlay ? -2 : -1);
        } catch {
          pendingSyncedRoute = null;
        }
        return;
      }
      // No internal previous destination: Home is the safe fallback.
      if (st.screen !== "home") {
        const home: RouteTarget = { screen: "home" };
        const newEntry: RouteEntry = { route: home, stack: [home], index: 0 };
        if (h) {
          try {
            h.replaceState(stateFor(newEntry), "", "/");
          } catch {
            /* history unavailable — state still updates */
          }
        }
        set({
          screen: "home",
          recipeId: undefined,
          servings: undefined,
          optionalIds: undefined,
          substitutions: undefined,
          profileSection: undefined,
          cameFrom: st.screen,
          returnTo: null,
          overlayId: undefined,
          history: [],
          navKind: "back",
          navTick: st.navTick + 1,
        });
      }
    },

    canBack: () => {
      const entry = readEntry();
      return Boolean(entry && entry.index > 0);
    },

    backToHome: () => {
      const st = get();
      const home: RouteTarget = { screen: "home" };
      const entry: RouteEntry = { route: home, stack: [home], index: 0 };
      if (browserHistory()) {
        try {
          browserHistory()!.replaceState(stateFor(entry), "", "/");
        } catch {
          /* ignore */
        }
      }
      set({
        screen: "home",
        recipeId: undefined,
        servings: undefined,
        optionalIds: undefined,
        substitutions: undefined,
        cameFrom: undefined,
        profileSection: undefined,
        returnTo: null,
        overlayId: undefined,
        history: [],
        navKind: "replace",
        navTick: st.navTick + 1,
      });
    },

    onOwnerChange: () => {
      const st = get();
      // A cooking session / transient scan belongs to the previous owner;
      // tab and recipe destinations are safe to keep so sign-in returns the
      // user to the screen they were on instead of bouncing to Home.
      const keep =
        st.screen === "cooking" || st.screen === "scan"
          ? { screen: "home" as const }
          : sanitizeRoute({
              screen: st.screen,
              recipeId: st.recipeId,
              servings: st.servings,
              optionalIds: st.optionalIds,
              substitutions: st.substitutions,
              section: st.profileSection,
            });
      const entry: RouteEntry = { route: keep, stack: [keep], index: 0 };
      if (browserHistory()) {
        try {
          browserHistory()!.replaceState(stateFor(entry), "", routeToUrl(keep, "/"));
        } catch {
          /* ignore */
        }
      }
      set({
        screen: keep.screen,
        recipeId: keep.recipeId,
        servings: keep.servings,
        optionalIds: keep.optionalIds,
        substitutions: keep.substitutions,
        profileSection: keep.section,
        cameFrom: undefined,
        overlayId: undefined,
        returnTo: null,
        history: [],
        navKind: "replace",
        navTick: st.navTick + 1,
      });
      useScreenMemory.getState().reset();
    },

    syncRoute: (patch) => {
      const st = get();
      const current = sanitizeRoute({
        screen: st.screen,
        recipeId: st.recipeId,
        servings: st.servings,
        optionalIds: st.optionalIds,
        substitutions: st.substitutions,
        section: st.profileSection,
      });
      const next = sanitizeRoute({ ...current, ...patch });
      if (sameRoute(current, next)) return;
      const h = browserHistory();
      const entry = h ? readEntry() : null;
      if (entry?.overlay) pendingOverlayRoute = next;
      else if (entry) pendingOverlayRoute = null;
      if (h && entry && sameRoute(entry.route, current)) {
        const stack = entry.stack.map((r, i) =>
          i === entry.index ? next : r,
        );
        replaceBrowserEntry({
          route: next,
          stack,
          index: entry.index,
          ...(entry.overlay ? { overlay: entry.overlay } : {}),
        });
      }
      set({
        screen: next.screen,
        recipeId: next.recipeId,
        servings: next.servings,
        optionalIds: next.optionalIds,
        substitutions: next.substitutions,
        profileSection: next.section,
      });
    },

    navigateReturn: () => {
      const st = get();
      const target = st.returnTo;
      if (!target) return;
      const entry = readEntry();
      const prev = entry && entry.index > 0 ? entry.stack[entry.index - 1] : undefined;
      if (prev && sameRoute(prev, target)) {
        get().back();
        return;
      }
      get().go(target.screen, {
        recipeId: target.recipeId,
        servings: target.servings,
        optionalIds: target.optionalIds,
        substitutions: target.substitutions,
        replace: true,
      });
      set({ returnTo: null });
    },

    pushOverlay: (id) => {
      const st = get();
      const h = browserHistory();
      if (!h) {
        set({ overlayId: id });
        return;
      }
      const entry = readEntry();
      const route = sanitizeRoute({
        screen: st.screen,
        recipeId: st.recipeId,
        servings: st.servings,
        optionalIds: st.optionalIds,
        substitutions: st.substitutions,
        section: st.profileSection,
      });
      const base: RouteEntry = entry ?? { route, stack: [route], index: 0 };
      const overlayEntry: RouteEntry = { ...base, route, overlay: id };
      try {
        h.pushState(stateFor(overlayEntry), "", routeToUrl(route, "/"));
      } catch {
        /* ignore */
      }
      set({ overlayId: id });
    },

    closeOverlay: (id) => {
      const st = get();
      const h = browserHistory();
      const entry = readEntry();
      if (h && entry?.overlay === id) {
        pendingOverlayRoute = sanitizeRoute({
          screen: st.screen,
          recipeId: st.recipeId,
          servings: st.servings,
          optionalIds: st.optionalIds,
          substitutions: st.substitutions,
          section: st.profileSection,
        });
        set({ overlayId: undefined });
        try {
          h.back();
        } catch {
          /* ignore */
        }
        return;
      }
      if (st.overlayId === id) set({ overlayId: undefined });
    },

    hydrate: () => {
      const h = browserHistory();
      const loc = browserLocation();
      if (!h || !loc) return;
      if (!listenerInstalled && typeof window !== "undefined") {
        const target = window as unknown as {
          addEventListener?: (type: string, fn: (e: Event) => void) => void;
        };
        target.addEventListener?.("popstate", handlePop);
        listenerInstalled = true;
      }
      if (get().navKind !== "initial") return;

      const applyInitial = (route: RouteTarget, overlayId?: string) =>
        set({
          screen: route.screen,
          recipeId: route.recipeId,
          servings: route.servings,
          optionalIds: route.optionalIds,
          substitutions: route.substitutions,
          profileSection: route.section,
          overlayId,
          navKind: "initial",
        });

      const parsed = parseRouteFromQuery(loc.search);
      const entry = readEntry();
      const urlMatchesEntry = entry && sameRoute(parsed, entry.route);
      if (entry && urlMatchesEntry) {
        applyInitial(entry.route, entry.overlay);
        return;
      }

      if (parsed.screen === "home") {
        try {
          h.replaceState(
            stateFor({ route: parsed, stack: [parsed], index: 0 }),
            "",
            routeToUrl(parsed, loc.pathname === "/" ? "/" : loc.pathname),
          );
        } catch {
          /* ignore */
        }
        applyInitial(parsed);
        return;
      }

      // Direct URL into the app: place Home underneath so browser Back and
      // the in-app Back button both return to Home instead of leaving the app.
      const home: RouteTarget = { screen: "home" };
      try {
        h.replaceState(stateFor({ route: home, stack: [home], index: 0 }), "", "/");
        const entryForRoute: RouteEntry = { route: parsed, stack: [home, parsed], index: 1 };
        h.pushState(stateFor(entryForRoute), "", routeToUrl(parsed, "/"));
      } catch {
        /* ignore */
      }
      applyInitial(parsed);
    },
  };
});
