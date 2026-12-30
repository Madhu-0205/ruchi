// Stage UX-1 — navigation router and screen-context regressions.
// These tests run with a small fake browser History so the router's real
// history.stack behaviour (push, back, forward, refresh, overlays) is pinned.

import { beforeEach, describe, expect, it, vi } from "vitest";

interface FakeEntry {
  state: unknown;
  url: string;
}

interface FakeBrowser {
  entries: FakeEntry[];
  index: number;
  listeners: ((event: { state: unknown }) => void)[];
}

function installBrowser(path = "/"): FakeBrowser {
  const browser: FakeBrowser = {
    entries: [{ state: null, url: `https://ruchi.test${path}` }],
    index: 0,
    listeners: [],
  };
  const urlOf = () => new URL(browser.entries[browser.index]!.url);
  const win = {
    get history() {
      return {
        get state() {
          return browser.entries[browser.index]!.state;
        },
        pushState(state: unknown, _title: string, url?: string) {
          const next = url ? new URL(url, "https://ruchi.test").toString() : browser.entries[browser.index]!.url;
          browser.entries.splice(browser.index + 1);
          browser.entries.push({ state, url: next });
          browser.index = browser.entries.length - 1;
        },
        replaceState(state: unknown, _title: string, url?: string) {
          const next = url ? new URL(url, "https://ruchi.test").toString() : browser.entries[browser.index]!.url;
          browser.entries[browser.index] = { state, url: next };
        },
        back() {
          if (browser.index > 0) {
            browser.index -= 1;
            const state = browser.entries[browser.index]!.state;
            for (const fn of browser.listeners) fn({ state });
          }
        },
        go(delta: number) {
          const next = browser.index + delta;
          if (next < 0 || next >= browser.entries.length) return;
          browser.index = next;
          const state = browser.entries[browser.index]!.state;
          for (const fn of browser.listeners) fn({ state });
        },
      };
    },
    get location() {
      const u = urlOf();
      return {
        get pathname() {
          return u.pathname;
        },
        get search() {
          return u.search;
        },
        get href() {
          return u.toString();
        },
      };
    },
    addEventListener(type: string, fn: (event: { state: unknown }) => void) {
      if (type === "popstate") browser.listeners.push(fn);
    },
    removeEventListener() {},
  };
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = win;
  return browser;
}

async function loadRouter() {
  vi.resetModules();
  return import("@/lib/store/screens");
}

beforeEach(() => {
  vi.resetModules();
});

describe("route URL helpers", () => {
  it("round-trips recipe, servings and profile section through the query", async () => {
    const { parseRouteFromQuery, routeToUrl } = await loadRouter();
    const meal = { screen: "meal" as const, recipeId: "paneer-bhurji", servings: 4 as const };
    expect(parseRouteFromQuery(routeToUrl(meal).replace("/", ""))).toEqual(meal);

    const profile = { screen: "profile" as const, section: "allergies" as const };
    expect(parseRouteFromQuery(routeToUrl(profile).replace("/", ""))).toEqual(profile);
    expect(routeToUrl({ screen: "home" })).toBe("/");
  });

  it("round-trips selected swaps and optional ingredients through the query", async () => {
    const { parseRouteFromQuery, routeToUrl, sanitizeRoute } = await loadRouter();
    const meal = {
      screen: "meal" as const,
      recipeId: "paneer-bhurji",
      servings: 4 as const,
      optionalIds: ["capsicum", "coriander-leaves"],
      substitutions: { paneer: "tofu", capsicum: "tomato" },
    };
    const url = routeToUrl(meal);
    expect(url).toContain("optional=capsicum%2Ccoriander-leaves");
    expect(url).toContain("swap=paneer%3Atofu");
    expect(url).toContain("swap=capsicum%3Atomato");
    expect(parseRouteFromQuery(url.replace("/", ""))).toEqual(meal);
    // Malformed ids are dropped, never trusted into the URL or state.
    expect(
      sanitizeRoute({
        screen: "cooking",
        recipeId: "paneer-bhurji",
        substitutions: { "bad id": "tofu", paneer: "to fu" },
      }),
    ).toEqual({ screen: "cooking", recipeId: "paneer-bhurji" });
  });

  it("rejects unknown screens, recipe-less recipe URLs and invalid servings", async () => {
    const { parseRouteFromQuery, sanitizeRoute } = await loadRouter();
    expect(parseRouteFromQuery("?screen=unicorn")).toEqual({ screen: "home" });
    expect(sanitizeRoute({ screen: "meal", recipeId: "" })).toEqual({ screen: "meal" });
    expect(sanitizeRoute({ screen: "cooking", recipeId: "x", servings: 9 })).toEqual({
      screen: "cooking",
      recipeId: "x",
    });
    expect(sanitizeRoute({ screen: "home", recipeId: "x", servings: 2 })).toEqual({ screen: "home" });
  });
});

describe("history-backed screen navigation", () => {
  it("pushes one entry per destination and ignores a repeated tab tap", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();

    useScreen.getState().go("discover");
    const afterFirst = browser.entries.length;
    useScreen.getState().go("discover");
    expect(browser.entries.length).toBe(afterFirst);
    expect(browser.entries.length).toBe(2);
    expect(browser.entries[1]!.url).toBe("https://ruchi.test/?screen=discover");

    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 4 });
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(4);
    expect(browser.entries[2]!.url).toBe(
      "https://ruchi.test/?screen=meal&id=paneer-bhurji&servings=4",
    );
  });

  it("Back returns to the previous screen with its recipe, servings and swaps intact", async () => {
    installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();

    useScreen.getState().go("discover");
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 2 });
    // The recipe screen updates its own history entry with the active plan.
    useScreen.getState().go(
      "meal",
      {
        recipeId: "paneer-bhurji",
        servings: 2,
        optionalIds: ["onion"],
        substitutions: { paneer: "tofu" },
        replace: true,
      },
    );
    useScreen.getState().go("cooking", {
      recipeId: "paneer-bhurji",
      servings: 2,
      optionalIds: ["onion"],
      substitutions: { paneer: "tofu" },
    });
    expect(useScreen.getState().screen).toBe("cooking");

    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(2);
    expect(useScreen.getState().optionalIds).toEqual(["onion"]);
    expect(useScreen.getState().substitutions).toEqual({ paneer: "tofu" });

    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("discover");

    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("home");

    // No internal previous destination: Back on Home is a no-op, never a loop.
    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("home");
  });

  it("rapid repeated Start Cooking clicks push only one cooking entry", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 2 });
    const before = browser.entries.length;
    const target = {
      recipeId: "paneer-bhurji",
      servings: 2 as const,
      substitutions: { paneer: "tofu" },
    };
    useScreen.getState().go("cooking", target);
    useScreen.getState().go("cooking", target);
    useScreen.getState().go("cooking", target);
    expect(browser.entries.length).toBe(before + 1);
    expect(useScreen.getState().screen).toBe("cooking");
    expect(useScreen.getState().substitutions).toEqual({ paneer: "tofu" });
  });

  it("Browser Forward after Back restores the recipe detail", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();

    useScreen.getState().go("discover");
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji" });
    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("discover");

    // Simulate the browser's Forward button: move to the next entry and
    // dispatch popstate with that entry's state.
    browser.index += 1;
    const state = browser.entries[browser.index]!.state;
    for (const fn of browser.listeners) fn({ state });

    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
  });

  it("a direct recipe URL restores on refresh and puts Home underneath", async () => {
    const browser = installBrowser("/?screen=meal&id=paneer-bhurji&servings=4");
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();

    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(4);
    expect(browser.entries).toHaveLength(2);
    expect(browser.entries[0]!.url).toBe("https://ruchi.test/");

    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("home");
  });

  it("ignores stale history state when the URL names a different route", async () => {
    const browser = installBrowser("/?screen=meal&id=paneer-bhurji&servings=2");
    browser.entries[0]!.state = {
      ruchi: {
        route: { screen: "profile" },
        stack: [{ screen: "home" }, { screen: "profile" }],
        index: 1,
      },
    };
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();

    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(2);
    expect(browser.entries[browser.entries.length - 1]!.url).toBe(
      "https://ruchi.test/?screen=meal&id=paneer-bhurji&servings=2",
    );
  });

  it("a refresh keeps the history entry's stack (recipe → back → discover)", async () => {
    installBrowser();
    const first = await loadRouter();
    first.useScreen.getState().hydrate();
    first.useScreen.getState().go("discover");
    first.useScreen.getState().go("meal", { recipeId: "paneer-bhurji" });

    // "Reload": fresh modules, same browser history state.
    const second = await loadRouter();
    second.useScreen.getState().hydrate();
    expect(second.useScreen.getState().screen).toBe("meal");
    second.useScreen.getState().back();
    expect(second.useScreen.getState().screen).toBe("discover");
  });

  it("Back from an open overlay skips the overlay and lands on the previous screen", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 2 });
    useScreen.getState().go("cooking", { recipeId: "paneer-bhurji", servings: 2 });
    // Browser entries: home → meal → cooking → overlay.
    useScreen.getState().pushOverlay("cook-stop");

    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().overlayId).toBeUndefined();
    expect(browser.entries[browser.index]!.url).toBe(
      "https://ruchi.test/?screen=meal&id=paneer-bhurji&servings=2",
    );
  });

  it("keeps the overlay history entry when the recipe route syncs while a sheet is open", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 1 });
    useScreen.getState().pushOverlay("meal-prep");

    useScreen.getState().syncRoute({ servings: 2 });
    expect(useScreen.getState().servings).toBe(2);
    expect(useScreen.getState().overlayId).toBe("meal-prep");
    expect((browser.entries[browser.index]!.state as { ruchi: { overlay?: string } }).ruchi.overlay).toBe(
      "meal-prep",
    );

    // Back still closes only the sheet and keeps the recipe screen.
    browser.index -= 1;
    const state = browser.entries[browser.index]!.state;
    for (const fn of browser.listeners) fn({ state });
    expect(useScreen.getState().overlayId).toBeUndefined();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    // The route sync survives closing the sheet: base entry and URL stay at 2.
    expect(useScreen.getState().servings).toBe(2);
    expect(browser.entries[browser.index]!.url).toBe(
      "https://ruchi.test/?screen=meal&id=paneer-bhurji&servings=2",
    );
  });

  it("closing a sheet after choosing a swap keeps the swap on the base recipe entry", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 1 });
    useScreen.getState().pushOverlay("meal-prep");
    useScreen.getState().syncRoute({ servings: 2, substitutions: { paneer: "tofu" } });
    useScreen.getState().closeOverlay("meal-prep");
    expect(useScreen.getState().overlayId).toBeUndefined();
    expect(useScreen.getState().substitutions).toEqual({ paneer: "tofu" });
    expect(browser.entries[browser.index]!.url).toBe(
      "https://ruchi.test/?screen=meal&id=paneer-bhurji&servings=2&swap=paneer%3Atofu",
    );
    const baseState = browser.entries[browser.index]!.state as {
      ruchi: { route: { substitutions?: Record<string, string> } };
    };
    expect(baseState.ruchi.route.substitutions).toEqual({ paneer: "tofu" });
  });

  it("an overlay entry is dismissed by Back without leaving the screen", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("discover");

    useScreen.getState().pushOverlay("ask");
    expect(useScreen.getState().overlayId).toBe("ask");
    expect(browser.entries).toHaveLength(3);

    // Browser Back pops the overlay entry only.
    browser.index -= 1;
    const state = browser.entries[browser.index]!.state;
    for (const fn of browser.listeners) fn({ state });
    expect(useScreen.getState().overlayId).toBeUndefined();
    expect(useScreen.getState().screen).toBe("discover");
  });

  it("returnTo navigates back to the recipe after allergy review", async () => {
    installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();

    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 4 });
    useScreen.getState().go("profile", {
      section: "allergies",
      returnTo: { screen: "meal", recipeId: "paneer-bhurji", servings: 4 },
    });
    expect(useScreen.getState().screen).toBe("profile");
    expect(useScreen.getState().profileSection).toBe("allergies");

    useScreen.getState().navigateReturn();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(4);
    expect(useScreen.getState().returnTo).toBeNull();
  });

  it("an owner change keeps the current safe screen instead of bouncing to Home", async () => {
    installBrowser();
    const { useScreen } = await loadRouter();
    const { useScreenMemory } = await import("@/lib/store/screen-memory");
    useScreen.getState().hydrate();
    useScreen.getState().go("profile", {
      section: "allergies",
      returnTo: { screen: "meal", recipeId: "paneer-bhurji", servings: 4 },
    });
    useScreenMemory.getState().patchDiscover({ query: "private-search" });
    useScreenMemory.getState().setScroll("discover", 640);

    useScreen.getState().onOwnerChange();
    expect(useScreen.getState().screen).toBe("profile");
    expect(useScreen.getState().returnTo).toBeNull();
    expect(useScreenMemory.getState().discover.query).toBe("");
    expect(useScreenMemory.getState().scrollFor("discover")).toBe(0);
    expect(useScreen.getState().canBack()).toBe(false);

    useScreen.getState().go("cooking", { recipeId: "paneer-bhurji" });
    useScreen.getState().onOwnerChange();
    expect(useScreen.getState().screen).toBe("home");
  });
});

describe("screen context memory", () => {
  it("keeps Discover search, filters, chapter and scroll across a detail visit", async () => {
    vi.resetModules();
    const { useScreenMemory } = await import("@/lib/store/screen-memory");
    useScreenMemory.getState().patchDiscover({
      query: "paneer",
      view: "shelves",
      chapter: "saved",
      active: "high-protein",
      maxTime: 30,
      diet: "veg",
    });
    useScreenMemory.getState().setScroll("discover", 420);

    expect(useScreenMemory.getState().discover).toMatchObject({
      query: "paneer",
      view: "shelves",
      chapter: "saved",
      active: "high-protein",
      maxTime: 30,
      diet: "veg",
    });
    expect(useScreenMemory.getState().scrollFor("discover")).toBe(420);
  });
});
