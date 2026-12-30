// RUCHI V3.1 — navigation, overlays and history behaviour (10+ separate cases).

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
  (globalThis as unknown as Record<string, unknown>).window = win;
  return browser;
}

async function loadRouter() {
  vi.resetModules();
  return import("@/lib/store/screens");
}

beforeEach(() => {
  vi.resetModules();
});

describe("V3.1 navigation routing", () => {
  it("starts on home and records no back destination", async () => {
    installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    expect(useScreen.getState().screen).toBe("home");
    expect(useScreen.getState().canBack()).toBe(false);
  });

  it("pushes a destination with recipe and servings into the URL", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 4 });
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().servings).toBe(4);
    expect(browser.entries[browser.index]!.url).toBe(
      "https://ruchi.test/?screen=meal&id=paneer-bhurji&servings=4",
    );
  });

  it("ignores an immediate repeat navigation to the same destination", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("discover");
    const count = browser.entries.length;
    useScreen.getState().go("discover");
    expect(browser.entries.length).toBe(count);
  });

  it("replaces the current history entry when replace is requested", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 1 });
    const length = browser.entries.length;
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 2, replace: true });
    expect(browser.entries.length).toBe(length);
    expect(browser.entries[browser.index]!.url).toContain("servings=2");
  });

  it("returns to the previous screen with recipe, servings and swaps intact", async () => {
    installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("discover");
    useScreen.getState().go("meal", {
      recipeId: "paneer-bhurji",
      servings: 2,
      optionalIds: ["onion"],
      substitutions: { paneer: "tofu" },
    });
    useScreen.getState().go("cooking", {
      recipeId: "paneer-bhurji",
      servings: 2,
      optionalIds: ["onion"],
      substitutions: { paneer: "tofu" },
    });
    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(2);
    expect(useScreen.getState().optionalIds).toEqual(["onion"]);
    expect(useScreen.getState().substitutions).toEqual({ paneer: "tofu" });
  });

  it("restores a recipe when the browser moves forward with popstate", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 2 });
    useScreen.getState().back();
    browser.index += 1;
    const state = browser.entries[browser.index]!.state;
    for (const fn of browser.listeners) fn({ state });
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().recipeId).toBe("paneer-bhurji");
    expect(useScreen.getState().servings).toBe(2);
  });

  it("restores a direct recipe URL on refresh and puts home underneath", async () => {
    const browser = installBrowser("/?screen=meal&id=paneer-bhurji&servings=4&swap=paneer%3Atofu");
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().servings).toBe(4);
    expect(useScreen.getState().substitutions).toEqual({ paneer: "tofu" });
    expect(browser.entries).toHaveLength(2);
    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("home");
  });

  it("falls back to home for an unknown screen and drops invalid route fields", async () => {
    installBrowser("/?screen=unicorn&id=paneer-bhurji");
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    expect(useScreen.getState().screen).toBe("home");
    const { sanitizeRoute } = await loadRouter();
    expect(
      sanitizeRoute({
        screen: "meal",
        recipeId: "paneer-bhurji",
        servings: 9,
        substitutions: { "bad id": "tofu" },
      }),
    ).toEqual({ screen: "meal", recipeId: "paneer-bhurji" });
  });

  it("closes an overlay on browser Back without leaving the recipe screen", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 2 });
    useScreen.getState().pushOverlay("meal-prep");
    expect(useScreen.getState().overlayId).toBe("meal-prep");
    expect(browser.entries).toHaveLength(3);
    browser.index -= 1;
    const state = browser.entries[browser.index]!.state;
    for (const fn of browser.listeners) fn({ state });
    expect(useScreen.getState().overlayId).toBeUndefined();
    expect(useScreen.getState().screen).toBe("meal");
  });

  it("closing an overlay removes its history entry and keeps the route", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("discover");
    useScreen.getState().pushOverlay("ask");
    useScreen.getState().closeOverlay("ask");
    expect(useScreen.getState().overlayId).toBeUndefined();
    expect(useScreen.getState().screen).toBe("discover");
    // Fake History back() dispatches popstate synchronously, landing on discover.
    expect(browser.entries[browser.index]!.url).toContain("screen=discover");
  });

  it("syncRoute updates the current entry without adding history and keeps the overlay marker", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 1 });
    useScreen.getState().pushOverlay("meal-prep");
    const length = browser.entries.length;
    useScreen.getState().syncRoute({ servings: 2 });
    expect(browser.entries.length).toBe(length);
    expect(useScreen.getState().servings).toBe(2);
    expect(useScreen.getState().overlayId).toBe("meal-prep");
    expect(
      (browser.entries[browser.index]!.state as { ruchi: { overlay?: string } }).ruchi.overlay,
    ).toBe("meal-prep");
  });

  it("returns from allergy review to the pending recipe destination", async () => {
    installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().go("meal", { recipeId: "paneer-bhurji", servings: 4 });
    useScreen.getState().go("profile", {
      section: "allergies",
      returnTo: { screen: "meal", recipeId: "paneer-bhurji", servings: 4 },
    });
    useScreen.getState().navigateReturn();
    expect(useScreen.getState().screen).toBe("meal");
    expect(useScreen.getState().servings).toBe(4);
    expect(useScreen.getState().returnTo).toBeNull();
  });

  it("keeps back() on home a no-op instead of leaving the app", async () => {
    const browser = installBrowser();
    const { useScreen } = await loadRouter();
    useScreen.getState().hydrate();
    useScreen.getState().back();
    expect(useScreen.getState().screen).toBe("home");
    expect(browser.entries).toHaveLength(1);
    expect(browser.index).toBe(0);
  });
});
