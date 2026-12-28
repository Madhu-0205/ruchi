// ─────────────────────────────────────────────────────────────
// RUCHI — in-memory screen context (per session)
// ─────────────────────────────────────────────────────────────
// Screens unmount when the user opens a recipe. Without this store a
// return to Discover / Kitchen / Planner would lose the search text,
// filters, chapter, category and date range the user had chosen.
// Nothing here is persisted to disk and nothing sensitive is kept:
// no photos, no account data, only temporary screen context and scroll.

import { create } from "zustand";

export interface DiscoverMemory {
  query: string;
  view: "chapters" | "shelves";
  chapter: string;
  active: string;
  showFilters: boolean;
  maxTime: number;
  diet: "all" | "veg" | "egg" | "nonveg";
  dietType: "all" | "veg" | "non_veg";
}

export interface KitchenMemory {
  query: string;
  category: string;
}

export interface PlannerMemory {
  range: "today" | "7" | "30" | "custom";
  start: string;
  customDays: number;
}

const DEFAULT_DISCOVER: DiscoverMemory = {
  query: "",
  view: "chapters",
  chapter: "breakfast",
  active: "quick-easy",
  showFilters: false,
  maxTime: 0,
  diet: "all",
  dietType: "all",
};

const DEFAULT_KITCHEN: KitchenMemory = {
  query: "",
  category: "all",
};

const DEFAULT_PLANNER: PlannerMemory = {
  range: "7",
  start: "",
  customDays: 7,
};

interface ScreenMemoryState {
  discover: DiscoverMemory;
  kitchen: KitchenMemory;
  planner: PlannerMemory;
  scroll: Record<string, number>;
  patchDiscover: (patch: Partial<DiscoverMemory>) => void;
  patchKitchen: (patch: Partial<KitchenMemory>) => void;
  patchPlanner: (patch: Partial<PlannerMemory>) => void;
  setScroll: (screen: string, y: number) => void;
  scrollFor: (screen: string) => number;
  reset: () => void;
}

export const useScreenMemory = create<ScreenMemoryState>()((set, get) => ({
  discover: { ...DEFAULT_DISCOVER },
  kitchen: { ...DEFAULT_KITCHEN },
  planner: { ...DEFAULT_PLANNER },
  scroll: {},
  patchDiscover: (patch) =>
    set((s) => ({ discover: { ...s.discover, ...patch } })),
  patchKitchen: (patch) => set((s) => ({ kitchen: { ...s.kitchen, ...patch } })),
  patchPlanner: (patch) => set((s) => ({ planner: { ...s.planner, ...patch } })),
  setScroll: (screen, y) =>
    set((s) => ({ scroll: { ...s.scroll, [screen]: y } })),
  scrollFor: (screen) => get().scroll[screen] ?? 0,
  reset: () =>
    set({
      discover: { ...DEFAULT_DISCOVER },
      kitchen: { ...DEFAULT_KITCHEN },
      planner: { ...DEFAULT_PLANNER },
      scroll: {},
    }),
}));
