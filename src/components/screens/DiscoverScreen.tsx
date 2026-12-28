"use client";

import { useDeferredValue, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { EmptyState, SectionTitle } from "@/components/ui";
import { Reveal } from "@/components/motion";
import { RecipeCard } from "@/components/RecipeCard";
import { useScreen } from "@/lib/store/screens";
import { useScreenMemory } from "@/lib/store/screen-memory";
import { useRuchi } from "@/lib/store";
import { useAsk } from "@/lib/store/ask";
import { useHousehold } from "@/lib/store/household";
import { getPendingCategory, peekRoutedCategory } from "@/lib/notifications/deep-link";
import {
  discoverBrowsingCategories,
  discoverCategories,
  type DiscoverGroupId,
  type ResolvedCategory,
} from "@/lib/data/taxonomy";
import { isAssumedPantry } from "@/lib/data/ingredients";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import {
  recipePartialEvidence,
  type PartialEvidenceSummary,
} from "@/lib/food/partial-data";
import { filterRecipes, searchRecipes, type RecipeFilters } from "@/lib/engine/search";
import {
  allergyExclusionNote,
  browseCatalog,
  filterForUser,
  generalCatalogNotice,
  isGeneralCatalogBrowsing,
} from "@/lib/food/recommendation-policy";
import { RECIPES } from "@/lib/data/recipes";
import { ANDHRA_THALI_IMAGE } from "@/lib/data/food-images";
import type { Recipe } from "@/lib/types";

const TIME_FILTERS = [
  { label: "Any", value: 0 },
  { label: "≤ 15 min", value: 15 },
  { label: "≤ 30 min", value: 30 },
  { label: "≤ 45 min", value: 45 },
];

const DIET_FILTERS = [
  { label: "All", value: "all" as const },
  { label: "Veg", value: "veg" as const },
  { label: "Egg", value: "egg" as const },
  // The binary Non-veg chip filters on dietTypeOf(r) === "non_veg" — egg
  // dishes included per the documented product policy — while keeping the
  // rich `diet` state untouched so the two filter systems stay independent.
  { label: "Non-veg", value: "nonveg" as const },
];

/**
 * Per-serving card facts (1-serving Discover grid) — computed once per
 * recipe per session instead of on every render of every card (collection
 * switches, filter changes and search keystrokes used to redo this work
 * for up to 163 recipes at a time).
 */
const cardFactsMemo = new Map<
  string,
  {
    protein: number;
    calories: number;
    cost: number;
    gap: PartialEvidenceSummary | null;
    proteinAvailable: boolean;
    caloriesAvailable: boolean;
  }
>();
function cardFacts(r: Recipe) {
  let f = cardFactsMemo.get(r.id);
  if (!f) {
    const n = computeNutrition(r, 1);
    f = {
      protein: n.protein,
      calories: n.calories,
      cost: computeCostPerServing(r, 1),
      gap: n.complete === false ? recipePartialEvidence(r, 1) : null,
      proteinAvailable: n.availability?.protein !== "unavailable",
      caloriesAvailable: n.availability?.calories !== "unavailable",
    };
    cardFactsMemo.set(r.id, f);
  }
  return f;
}

/** Group presentation order + the question each row answers. */
const GROUP_META: { id: DiscoverGroupId; eyebrow: string }[] = [
  { id: "mood", eyebrow: "What's your mood?" },
  { id: "meal", eyebrow: "By meal" },
  { id: "ingredient", eyebrow: "By ingredient" },
  { id: "style", eyebrow: "By style" },
];

/**
 * The cookbook's chapters. These are editorial groupings over the real
 * catalog — a chapter with no dishes is simply not offered, so the book
 * never promises an empty page.
 */
const CHAPTERS: {
  id: string;
  label: string;
  blurb: string;
  match: (r: Recipe) => boolean;
}[] = [
  { id: "breakfast", label: "Breakfast", blurb: "Slow mornings, ten-minute mornings — both count.", match: (r) => r.category === "breakfast" },
  { id: "lunch", label: "Lunch", blurb: "A plate that carries you to dinner.", match: (r) => r.category === "lunch" },
  { id: "dinner", label: "Dinner", blurb: "The meal this whole app is really about.", match: (r) => r.category === "dinner" },
  { id: "snacks", label: "Snacks", blurb: "Small plates, chai-time things.", match: (r) => r.category === "snack" },
  { id: "andhra", label: "Andhra specials", blurb: "Curry leaves, red chilli, a little ferocity.", match: (r) => /andhra|telugu|hyderabadi/i.test(r.cuisine) },
  { id: "telangana", label: "Telangana specials", blurb: "Talc-like jonna rotte, deep mutton gravies.", match: (r) => /telangana|hyderabadi/i.test(r.cuisine) },
  { id: "one-pan-kitchen", label: "One-Pan Kitchen", blurb: "Less mess. More flavour.", match: (r) => r.collectionId === "livezy-one-pan" || r.id.startsWith("livezy-") },
  { id: "south", label: "South Indian", blurb: "Rice, lentils, coconut, fermentation.", match: (r) => /south indian|tamil|kerala|karnataka|andhra|telangana|hyderabadi/i.test(r.cuisine) },
  { id: "north", label: "North Indian", blurb: "Wheat, dairy, slow-simmered gravies.", match: (r) => /north indian|punjabi|mughlai|awadhi|rajasthani|gujarati/i.test(r.cuisine) },
  { id: "protein", label: "High protein", blurb: "The plates that keep you full.", match: (r) => r.tags.includes("high-protein") || /paneer|chicken|egg|dal|soya|fish/i.test(r.name) },
  { id: "budget", label: "Budget meals", blurb: "Dinner that costs less than a delivery fee.", match: (r) => r.tags.includes("budget") },
  { id: "quick", label: "Quick meals", blurb: "On the table before the rice finishes.", match: (r) => r.timeMin <= 20 },
  { id: "hostel", label: "Hostel recipes", blurb: "One pan, one plate, one plug point.", match: (r) => r.timeMin <= 20 && r.difficulty === "easy" },
  { id: "leftovers", label: "Leftover recipes", blurb: "Yesterday's rice has a second act.", match: (r) => /fried rice|pulao|paratha|upma|poha|omelette/i.test(r.name) },
  { id: "saved", label: "Saved recipes", blurb: "The ones you kept on purpose.", match: () => false },
];

export default function DiscoverScreen() {
  const openAsk = useAsk((s) => s.openAsk);
  // Screen context lives in the session store so returning from a recipe
  // restores the exact search, chapter, shelf and filters the user left.
  const query = useScreenMemory((s) => s.discover.query);
  const view = useScreenMemory((s) => s.discover.view);
  const chapter = useScreenMemory((s) => s.discover.chapter);
  const showFilters = useScreenMemory((s) => s.discover.showFilters);
  const maxTime = useScreenMemory((s) => s.discover.maxTime);
  const diet = useScreenMemory((s) => s.discover.diet) as RecipeFilters["diet"];
  const dietType = useScreenMemory((s) => s.discover.dietType) as RecipeFilters["dietType"];
  const active = useScreenMemory((s) => s.discover.active);
  const patchDiscover = useScreenMemory((s) => s.patchDiscover);
  const setQuery = (q: string) => patchDiscover({ query: q });
  const setView = (v: "chapters" | "shelves") => patchDiscover({ view: v });
  const setChapter = (c: string) => patchDiscover({ chapter: c });
  const setShowFilters = (fn: (v: boolean) => boolean) =>
    patchDiscover({ showFilters: fn(showFilters) });
  const setMaxTime = (n: number) => patchDiscover({ maxTime: n });
  const setDiet = (d: RecipeFilters["diet"]) =>
    patchDiscover({ diet: (d ?? "all") as "all" | "veg" | "egg" | "nonveg" });
  const setDietType = (d: RecipeFilters["dietType"]) =>
    patchDiscover({ dietType: (d ?? "all") as "all" | "veg" | "non_veg" });
  const setActive = (id: string) => patchDiscover({ active: id });
  // Deep-link: land on the category the notification promised. The router
  // already consumed the param (and cleaned the URL) to get here, so its
  // routed value is preferred; the URL read stays as the fallback for any
  // other way Discover can be opened. Both are plain reads, so the value is
  // stable across renders and StrictMode's double render cannot eat it.
  const pendingCategory = peekRoutedCategory() ?? getPendingCategory();
  useEffect(() => {
    if (pendingCategory) patchDiscover({ active: pendingCategory });
  }, [pendingCategory, patchDiscover]);
  const go = useScreen((s) => s.go);
  const inventory = useRuchi((s) => s.inventory);
  const prefs = useRuchi((s) => s.prefs);
  const savedRecipes = useHousehold((s) => s.savedRecipes);
  const inventoryIds = useMemo(() => inventory.map((i) => i.ingredientId), [inventory]);

  // B0.5: while review is pending, Discover is general catalog browsing —
  // full categories and search, with no personalized safety claim. Confirmed
  // states keep the existing policy narrowing.
  const browsing = isGeneralCatalogBrowsing(prefs);
  const policy = useMemo(
    () =>
      browsing
        ? { allowed: browseCatalog(RECIPES, prefs), excluded: [] }
        : filterForUser(RECIPES, {
            diet: prefs.diet,
            allergies: prefs.allergies,
            allergyStatus: prefs.allergyStatus,
          }),
    [browsing, prefs],
  );
  const allowedIds = useMemo(() => new Set(policy.allowed.map((r) => r.id)), [policy]);
  const hiddenNote = browsing ? null : allergyExclusionNote(policy.excluded);
  const reviewNotice = generalCatalogNotice(prefs);

  // Resolve every category against the real catalog — membership, counts and
  // ordering stay deterministic (taxonomy.ts), narrowed by the policy.
  const categories = useMemo(
    () =>
      browsing
        ? discoverBrowsingCategories(prefs)
        : discoverCategories({
            diet: prefs.diet,
            allergies: prefs.allergies,
            allergyStatus: prefs.allergyStatus,
          }),
    [browsing, prefs],
  );
  const activeCategory: ResolvedCategory | undefined =
    categories.find((c) => c.id === active) ?? categories[0];

  // Defer search work so typing stays instant on mid-range phones.
  const deferredQuery = useDeferredValue(query);
  const searching = deferredQuery.trim().length > 0;

  const items = useMemo(() => {
    // Structured filters apply on top of either source. The Diet chips use
    // the rich 3-way enum; the "Non-veg" chip maps to the binary dietType
    // (egg included) INSTEAD of the rich value — the rich "nonveg" value
    // would exclude egg dishes and contradict the chip's own label.
    const rich = diet === "veg" || diet === "egg" ? diet : undefined;
    const binary =
      diet === "nonveg" ? "non_veg" : dietType && dietType !== "all" ? dietType : undefined;
    const structured = filterRecipes({
      diet: rich,
      dietType: binary,
      maxTime,
      allergies: browsing ? undefined : prefs.allergies,
      allergyStatus: browsing ? undefined : prefs.allergyStatus,
    }).filter((r) => allowedIds.has(r.id));
    if (searching) {
      // Search keeps its own ranked order, narrowed to the same safe pool.
      const ranked = searchRecipes(
        deferredQuery,
        browsing
          ? { ...prefs, allergies: [], allergyStatus: "confirmed_none" }
          : prefs,
      );
      const pool = new Set(structured);
      return ranked.filter((r) => pool.has(r));
    }
    // Browsing keeps the category's curated order (protein-first on Egg,
    // cheapest-first on Budget, …) — the structured chips only narrow it.
    if (!activeCategory) return [];
    const allowed = new Set(structured);
    return activeCategory.recipes.filter((r) => allowed.has(r));
  }, [
    searching,
    deferredQuery,
    activeCategory,
    diet,
    dietType,
    maxTime,
    prefs,
    browsing,
    allowedIds,
  ]);

  // ── Cookbook chapters ─────────────────────────────────────
  const chapterDef = CHAPTERS.find((c) => c.id === chapter) ?? CHAPTERS[0]!;
  const chapterItems = useMemo(() => {
    let pool = policy.allowed;
    if (chapter === "saved") {
      pool = savedRecipes.flatMap((id) => {
        const recipe = pool.find((r) => r.id === id);
        return recipe ? [recipe] : [];
      });
    } else {
      pool = pool.filter(chapterDef.match);
    }
    if (maxTime > 0) pool = pool.filter((r) => r.timeMin <= maxTime);
    if (dietType && dietType !== "all") {
      pool = pool.filter((r) => (dietType === "veg" ? r.diet === "veg" : r.diet !== "veg"));
    }
    if (diet === "veg" || diet === "egg") pool = pool.filter((r) => r.diet === diet);
    if (chapter === "protein") return [...pool].sort((a, b) => cardFacts(b).protein - cardFacts(a).protein);
    if (chapter === "budget") return [...pool].sort((a, b) => cardFacts(a).cost - cardFacts(b).cost);
    if (chapter === "quick" || chapter === "hostel") return [...pool].sort((a, b) => a.timeMin - b.timeMin);
    return pool;
  }, [policy, chapter, chapterDef, savedRecipes, maxTime, diet, dietType]);

  const chapterCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of CHAPTERS) {
      counts[c.id] =
        c.id === "saved"
          ? policy.allowed.filter((r) => savedRecipes.includes(r.id)).length
          : policy.allowed.filter(c.match).length;
    }
    return counts;
  }, [policy, savedRecipes]);

  const displayed = !searching && view === "chapters" ? chapterItems : items;

  const filtersActive = maxTime !== 0 || (diet && diet !== "all") || (dietType && dietType !== "all");

  return (
    <div className="pt-8 lg:pt-14">
      {/* Editorial header — kicker, display line, lede, then a hairline that
          separates the masthead from the working surface below it. */}
      <header className="mb-6 lg:mb-8">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end lg:gap-8">
          <div>
            <p className="kicker">The whole kitchen</p>
            <h1 className="mt-2 font-display text-display-xl font-semibold">The cookbook</h1>
            <p className="lede mt-2.5 max-w-lg">
              {CHAPTERS.length} chapters, one real catalog. Turn to a section instead of scrolling a feed.
            </p>
            <Link
              href="/cookbook"
              className="mt-3 inline-flex min-h-[44px] items-center text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-flame-deep"
            >
              Open the printable One-Pan Kitchen cookbook
            </Link>
          </div>
          {/* Editorial hero — the full Andhra table, with its whole rim. */}
          <button
            type="button"
            onClick={() => {
              setView("chapters");
              setChapter("andhra");
            }}
            className="group mx-auto w-full overflow-hidden rounded-[1.75rem] border border-line bg-surface text-left shadow-card sm:mx-0 sm:max-w-[260px] lg:max-w-none"
          >
            <span className="relative block aspect-square w-full overflow-hidden">
              <Image
                src={ANDHRA_THALI_IMAGE.src}
                alt={ANDHRA_THALI_IMAGE.alt}
                fill
                priority
                quality={88}
                sizes="(max-width: 640px) 100vw, 280px"
                className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                style={{ objectPosition: ANDHRA_THALI_IMAGE.focal }}
              />
            </span>
            <span className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-[9.5px] font-bold uppercase tracking-[0.18em] text-muted">
                  The Andhra table
                </span>
                <span className="mt-0.5 block font-display text-[18px] font-semibold leading-tight text-ink">
                  See the chapter
                </span>
              </span>
              <span aria-hidden className="pb-0.5 text-[18px] text-ink">
                →
              </span>
            </span>
          </button>
        </div>
        <hr className="hairline mt-6" />
      {reviewNotice && (
        <p
          role="status"
          className="mt-4 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[12.5px] font-medium leading-relaxed text-muted"
        >
          {reviewNotice}
        </p>
      )}
      {hiddenNote && (
        <p
          role="status"
          className="mt-4 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[12.5px] font-medium leading-relaxed text-muted"
        >
          {hiddenNote} Change this in Profile → Allergies.
        </p>
      )}
      </header>

      {/* Chapters / shelves */}
      <div className="mb-4 inline-flex rounded-full border border-line bg-surface p-1 shadow-soft">
        {[
          { id: "chapters" as const, label: "Chapters" },
          { id: "shelves" as const, label: "Shelves" },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={view === option.id}
            onClick={() => setView(option.id)}
            className={`min-h-[44px] sm:min-h-[36px] rounded-full px-4 text-[12.5px] font-semibold transition-colors ${
              view === option.id ? "bg-ink text-cream" : "text-muted hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* Search + filter toggle */}
      <div className="mb-5 flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search recipes, ingredients…"
            aria-label="Search recipes"
            className="w-full rounded-2xl border border-line bg-surface py-3.5 pl-11 pr-9 text-[15px] text-ink shadow-soft outline-none transition-colors placeholder:text-muted/70 focus:border-ink/40"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-label="Toggle filters"
          className={`flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-2xl border transition-colors ${
            filtersActive || showFilters
              ? "border-ink bg-ink text-cream"
              : "border-line bg-surface text-ink shadow-soft"
          }`}
        >
          <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden />
        </button>
      </div>

      {/* Ask RUCHI — a labelled entry at the top of the catalogue. The long
          Discover list would otherwise hide the end-of-page button behind
          every recipe, which a first-time user will not scroll past. */}
      <button
        type="button"
        onClick={() => openAsk()}
        className="mb-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 py-2.5 text-[13.5px] font-semibold text-ink shadow-soft transition-colors hover:border-ink/30"
      >
        <Sparkles size={16} strokeWidth={2.2} aria-hidden />
        Ask RUCHI what to cook
      </button>

      {/* Filters */}
      {showFilters && (
        <div className="mb-5 space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <FilterRow label="Time">
            {TIME_FILTERS.map((t) => (
              <FilterChip key={t.value} selected={maxTime === t.value} onClick={() => setMaxTime(t.value)}>
                {t.label}
              </FilterChip>
            ))}
          </FilterRow>
          <FilterRow label="Diet">
            {DIET_FILTERS.map((d) => (
              <FilterChip key={d.value} selected={diet === d.value} onClick={() => setDiet(d.value)}>
                {d.label}
              </FilterChip>
            ))}
          </FilterRow>
          <FilterRow label="Veg / Non-veg">
            {[
              { label: "All", value: "all" as const },
              { label: "Veg only", value: "veg" as const },
              { label: "Non-veg (incl. egg)", value: "non_veg" as const },
            ].map((d) => (
              <FilterChip key={d.value} selected={dietType === d.value} onClick={() => setDietType(d.value)}>
                {d.label}
              </FilterChip>
            ))}
          </FilterRow>
          {filtersActive && (
            <button
              onClick={() => {
                setMaxTime(0);
                setDiet("all");
                setDietType("all");
              }}
              className="text-[13px] font-semibold text-flame underline underline-offset-2"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Category architecture — grouped, progressive, all backed by real
          metadata (taxonomy.ts). Hidden while searching. */}
      {!searching && view === "chapters" && (
        <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
          {CHAPTERS.filter((c) => chapterCounts[c.id]! > 0).map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={chapter === c.id}
              onClick={() => setChapter(c.id)}
              className={`min-h-[44px] sm:min-h-[40px] shrink-0 rounded-full px-3.5 text-[12px] font-semibold transition-colors ${
                chapter === c.id
                  ? "bg-ink text-cream shadow-soft"
                  : "border border-line bg-surface text-ink hover:border-line-strong"
              }`}
            >
              {c.label}
              <span className={`ml-1.5 ${chapter === c.id ? "text-cream/55" : "text-muted"}`}>
                {chapterCounts[c.id]}
              </span>
            </button>
          ))}
        </div>
      )}

      {!searching && view === "chapters" && (
        <div key={chapter} className="mb-6 animate-fade">
          <p className="font-display text-[22px] font-semibold text-ink">
            {chapterDef.label}
          </p>
          <p className="mt-0.5 text-[13px] italic text-muted">{chapterDef.blurb}</p>
          <hr className="hairline mt-3" />
        </div>
      )}

      {!searching && view === "shelves" && (
        <div className="mb-8 space-y-5">
          {GROUP_META.map(({ id, eyebrow }) => {
            const groupCategories = categories.filter((c) => c.group === id);
            if (groupCategories.length === 0) return null;
            const isMood = id === "mood";
            return (
              <nav key={id} aria-label={eyebrow}>
                <p
                  className={`mb-2 font-semibold text-muted ${
                    isMood
                      ? "text-[13px] font-bold uppercase tracking-[0.14em]"
                      : "text-[12px] font-bold uppercase tracking-[0.14em]"
                  }`}
                >
                  {eyebrow}
                </p>
                <div className="flex flex-wrap gap-2">
                  {groupCategories.map((c) => (
                    <CategoryChip
                      key={c.id}
                      label={c.label}
                      count={c.recipes.length}
                      active={active === c.id}
                      prominent={isMood}
                      onClick={() => setActive(c.id)}
                    />
                  ))}
                </div>
              </nav>
            );
          })}
          <p className="border-t border-line pt-4 text-[14px] text-muted">
            {activeCategory?.blurb ?? "Review your allergy preferences to see shelves."}
          </p>
        </div>
      )}

      <SectionTitle
        right={<span className="text-[12px] font-medium text-muted">{displayed.length} dishes</span>}
      >
        {searching
          ? `Results for “${deferredQuery.trim()}”`
          : view === "chapters"
            ? chapterDef.label
            : (activeCategory?.label ?? "All recipes")}
      </SectionTitle>

      {/* Grid — editorial slow reveals, one-shot as cards scroll in */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {displayed.map((r, i) => {
          const { protein, calories, cost, gap, proteinAvailable, caloriesAvailable } =
            cardFacts(r);
          const missingCount = r.ingredients.filter(
            (ri) =>
              !ri.optional &&
              !isAssumedPantry(ri.ingredientId) &&
              !inventoryIds.includes(ri.ingredientId),
          ).length;
          return (
            <Reveal key={r.id} delay={Math.min(i * 0.03, 0.2)}>
              <RecipeCard
                recipe={r}
                protein={protein}
                calories={calories}
                proteinAvailable={proteinAvailable}
                caloriesAvailable={caloriesAvailable}
                costPerServing={cost}
                nutritionGap={gap}
                missingCount={missingCount}
                canCookNow={missingCount === 0}
                onClick={() => go("meal", { recipeId: r.id })}
              />
            </Reveal>
          );
        })}
      </div>

      {displayed.length === 0 && (
        <div className="mt-2">
          <EmptyState
            icon={<Search size={20} />}
            title={
              searching
                ? `Nothing matches “${deferredQuery.trim()}”.`
                : chapter === "saved"
                  ? "Nothing saved yet."
                  : "This chapter is empty right now."
            }
            body={
              searching
                ? "Try an ingredient — “egg”, “paneer” — or a word like “quick”."
                : chapter === "saved"
                  ? "Save a dish from the thali, a recipe or a plan and it appears here."
                  : "Try another chapter, or switch to Shelves."
            }
          />
        </div>
      )}
    </div>
  );
}

// ── Category chip — the shelf selector ──────────────────────
function CategoryChip({
  label,
  count,
  active,
  prominent,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  prominent: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`relative shrink-0 rounded-full transition-colors duration-150 ${
        prominent ? "px-4 py-2.5 text-[14px]" : "px-3.5 py-2 text-[13px]"
      } font-semibold ${active ? "text-cream" : "border border-line bg-surface text-ink hover:border-line-strong hover:shadow-soft"}`}
    >
      {active && (
        <motion.span
          layoutId="discover-pill"
          className="absolute inset-0 rounded-full bg-ink shadow-soft"
          transition={{ type: "spring", damping: 30, stiffness: 350 }}
        />
      )}
      <span className="relative">
        {label}
        <span className={`ml-1.5 ${active ? "text-cream/60" : "text-muted"}`}>{count}</span>
      </span>
    </button>
  );
}

// ── Filter primitives (local, single-screen use) ────────────
function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function FilterChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
        selected ? "bg-ink text-cream" : "border border-line bg-surface text-ink hover:border-line-strong"
      }`}
    >
      {children}
    </button>
  );
}
