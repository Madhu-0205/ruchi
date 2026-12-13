// ─────────────────────────────────────────────────────────────
// RUCHI — screen router (client-side, no URL routing for MVP)
// ─────────────────────────────────────────────────────────────

import { create } from "zustand";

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

interface ScreenState {
  screen: Screen;
  recipeId?: string;
  /** Cooking-only portion choice carried from recipe detail. */
  servings?: number;
  /** Optional ingredient ids the user selected for this cook. */
  optionalIds?: string[];
  cameFrom?: Screen;
  history: Screen[];

  go: (
    s: Screen,
    opts?: { recipeId?: string; servings?: number; optionalIds?: string[] },
  ) => void;
  back: () => void;
  /**
   * Jump straight to home and forget the navigation stack. Used when the
   * current screen's context is gone for good — e.g. after the user's
   * account was deleted, where "back" would return to a dead profile.
   */
  backToHome: () => void;
  hydrate: () => void;
}

export const useScreen = create<ScreenState>()((set, get) => ({
  screen: "home",
  recipeId: undefined,
  cameFrom: undefined,
  history: [],

  go: (s, opts) =>
    set((st) => ({
      screen: s,
      recipeId: opts?.recipeId ?? (s === "meal" || s === "cooking" ? st.recipeId : undefined),
      // Only cooking consumes these. Never leak a previous cook's portion
      // choice or optional selection into a different screen/session.
      servings: s === "cooking" ? opts?.servings : undefined,
      optionalIds: s === "cooking" ? opts?.optionalIds : undefined,
      cameFrom: st.screen,
      history: [...st.history, st.screen].slice(-20),
    })),

  back: () =>
    set((st) => {
      const h = [...st.history];
      const prev = h.pop() ?? "home";
      return {
        screen: prev,
        history: h,
        recipeId: prev === "meal" ? st.recipeId : undefined,
        servings: undefined,
        optionalIds: undefined,
      };
    }),

  backToHome: () =>
    set({
      screen: "home",
      recipeId: undefined,
      servings: undefined,
      optionalIds: undefined,
      cameFrom: undefined,
      history: [],
    }),

  hydrate: () => void get(),
}));
