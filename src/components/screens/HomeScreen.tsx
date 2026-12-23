"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — Home
// ─────────────────────────────────────────────────────────────
// The home screen is a kitchen table, not a dashboard:
//
//   greeting + one sentence input + scan
//   the rotating thali (the decision)
//   then only the shelves this household actually has data for:
//   continue cooking, today's plan, cook-with-what-you-have,
//   ready in 15, under ₹100, high protein, expiring, budget,
//   recently cooked, saved.
//
// Every shelf is derived from real state. Empty state is a first-run
// invitation, never a wall of placeholder cards.

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Camera,
  CalendarDays,
  ChefHat,
  Clock,
  IndianRupee,
  Leaf,
  Play,
  Search,
  Sparkles,
  Timer,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Card, EmptyState, SectionHeading, SectionTitle } from "@/components/ui";
import { RecipeCard } from "@/components/RecipeCard";
import { ThaliHero } from "@/components/ThaliHero";
import { RuchiLogo } from "@/components/RuchiLogo";
import { useRuchi } from "@/lib/store";
import { useScreen } from "@/lib/store/screens";
import { useHousehold, localDateKey } from "@/lib/store/household";
import { useAsk } from "@/lib/store/ask";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import { INGREDIENTS, searchIngredients } from "@/lib/data/ingredients";
import { FOOD_IMAGES } from "@/lib/data/food-images";
import {
  chooseForMe,
  nearRecipes,
  recommend,
  type MatchFilters,
} from "@/lib/engine/match";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import { recipePartialEvidence, type PartialEvidenceSummary } from "@/lib/food/partial-data";
import {
  browseCatalog,
  filterForUser,
  isGeneralCatalogBrowsing,
  isPrimaryMealRole,
} from "@/lib/food/recommendation-policy";
import { decideScanGoalTransfer } from "@/lib/store/scan-goals";
import { expiryCopy, expiryStatus } from "@/lib/household/pantry";
import { formatINR } from "@/lib/household/units";
import { MEAL_SLOTS, type MealSlot } from "@/lib/store/household";
import type { Intent, Recipe } from "@/lib/types";

const INTENTS: { id: Intent; label: string }[] = [
  { id: "high-protein", label: "High protein" },
  { id: "quick", label: "Under 15 min" },
  { id: "budget", label: "Budget" },
  { id: "healthy", label: "Healthy" },
];

const ASK_EXAMPLES = [
  "What can I cook with eggs and rice?",
  "Plan a week of vegetarian dinners under ₹2,000",
  "ఇంట్లో ఉన్న వాటితో ఏం చేయగలను?",
];

type CardFacts = {
  protein: number;
  proteinAvailable: boolean;
  calories: number;
  caloriesAvailable: boolean;
  cost: number;
  gap: PartialEvidenceSummary | null;
};

const factsCache = new Map<string, CardFacts>();
function factsFor(recipe: Recipe): CardFacts {
  let facts = factsCache.get(recipe.id);
  if (!facts) {
    const n = computeNutrition(recipe, 1);
    facts = {
      protein: n.protein,
      proteinAvailable: n.availability?.protein !== "unavailable",
      calories: n.calories,
      caloriesAvailable: n.availability?.calories !== "unavailable",
      cost: computeCostPerServing(recipe, 1),
      gap: n.complete === false ? recipePartialEvidence(recipe, 1) : null,
    };
    factsCache.set(recipe.id, facts);
  }
  return facts;
}

function Rail({ children }: { children: React.ReactNode }) {
  return (
    <div className="rail no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
      {children}
    </div>
  );
}

function RailItem({ children }: { children: React.ReactNode }) {
  return <div className="w-[248px] shrink-0 sm:w-[268px] lg:w-auto">{children}</div>;
}

export default function HomeScreen() {
  const inventory = useRuchi((s) => s.inventory);
  const addItem = useRuchi((s) => s.addItem);
  const removeItem = useRuchi((s) => s.removeItem);
  const prefs = useRuchi((s) => s.prefs);
  const name = useRuchi((s) => s.name);
  const history = useRuchi((s) => s.history);
  const recentCooked = useRuchi((s) => s.recentCooked);
  const paused = useRuchi((s) => s.pausedCooking);
  const go = useScreen((s) => s.go);
  const openAsk = useAsk((s) => s.openAsk);

  const pantry = useHousehold((s) => s.pantry);
  const mealPlans = useHousehold((s) => s.mealPlans);
  const expenses = useHousehold((s) => s.expenses);
  const savedRecipes = useHousehold((s) => s.savedRecipes);
  const householdPrefs = useHousehold((s) => s.prefs);

  const [askText, setAskText] = useState("");
  const [query, setQuery] = useState("");
  const [intents, setIntents] = useState<Intent[]>(["high-protein"]);

  const today = localDateKey();
  const now = useMemo(() => new Date(), []);
  const hour = now.getHours();
  const greeting =
    hour < 11 ? "Good morning" : hour < 16 ? "Good afternoon" : hour < 21 ? "Good evening" : "Late-night kitchen";
  const firstName = name.trim().split(/\s+/)[0] || null;

  // ── scan → home goal transfer (preserved exactly once) ─────
  const pendingScanGoals = useRuchi((s) => s.pendingScanGoals);
  const scanGoalsRevision = useRuchi((s) => s.pendingScanGoalsRevision);
  const scanGoalsConsumed = useRuchi((s) => s.pendingScanGoalsConsumed);
  const consumePendingScanGoals = useRuchi((s) => s.consumePendingScanGoals);
  const [appliedScanRevision, setAppliedScanRevision] = useState(0);
  const scanGoalDecision = decideScanGoalTransfer(
    { goals: pendingScanGoals, revision: scanGoalsRevision, consumed: scanGoalsConsumed },
    appliedScanRevision,
  );
  if (scanGoalDecision.apply) {
    setAppliedScanRevision(scanGoalDecision.revision);
    setIntents(scanGoalDecision.goals);
    consumePendingScanGoals(scanGoalDecision.revision);
  }

  const inventoryIds = useMemo(() => inventory.map((i) => i.ingredientId), [inventory]);
  const availableIds = useMemo(
    () => new Set([...inventoryIds, ...pantry.filter((p) => p.quantity === null || p.quantity > 0).map((p) => p.ingredientId)]),
    [inventoryIds, pantry],
  );

  const safePool = useMemo(() => {
    const allowed = isGeneralCatalogBrowsing(prefs)
      ? browseCatalog(RECIPES, prefs)
      : filterForUser(RECIPES, prefs).allowed;
    // Home shelves are meal suggestions; condiments, premixes and sides stay
    // available in Cookbook search and recipe detail.
    return allowed.filter(isPrimaryMealRole);
  }, [prefs]);

  const matchFilters = useMemo<MatchFilters>(
    () => ({
      hasIds: [...availableIds],
      intents,
      timeMax: 0,
      budgetMax: 0,
      servings: prefs.defaultServings,
      diet: prefs.diet,
      allergies: prefs.allergies,
      allergyStatus: prefs.allergyStatus,
    }),
    [availableIds, intents, prefs],
  );

  const recommendations = useMemo(
    () => (inventory.length >= 2 ? recommend(matchFilters).slice(0, 4) : []),
    [inventory.length, matchFilters],
  );

  // The single deterministic pick for this kitchen, from the same strict gate.
  const ruchiPick = useMemo(
    () => (inventory.length >= 2 ? chooseForMe(matchFilters) : null),
    [inventory.length, matchFilters],
  );

  // Clearly separate 1–2-ingredient-away candidates; never mixed into ready picks.
  const almostThere = useMemo(
    () => (inventory.length >= 2 ? nearRecipes(matchFilters, 4) : []),
    [inventory.length, matchFilters],
  );

  // Variety: one recipe appears in only one shelf, in this priority order.
  const used = new Set<string>();
  const take = (pool: Recipe[], count: number) => {
    const picked = pool.filter((r) => !used.has(r.id)).slice(0, count);
    for (const r of picked) used.add(r.id);
    return picked;
  };

  for (const rec of recommendations) used.add(rec.recipe.id);
  const almostTherePicks = almostThere;
  for (const rec of almostTherePicks) used.add(rec.recipe.id);

  const quick = useMemo(
    () =>
      [...safePool]
        .filter((r) => r.timeMin <= 15)
        .sort((a, b) => factsFor(b).protein - factsFor(a).protein || a.timeMin - b.timeMin),
    [safePool],
  );
  const budget = useMemo(
    () =>
      [...safePool]
        // A ₹0 estimate means the catalog had no price for at least one line,
        // not that the dish is free. It does not belong on a budget shelf.
        .filter((r) => factsFor(r).cost > 0 && factsFor(r).cost <= 100)
        .sort((a, b) => factsFor(a).cost - factsFor(b).cost),
    [safePool],
  );
  const protein = useMemo(
    () => [...safePool].filter((r) => factsFor(r).protein >= 18).sort((a, b) => factsFor(b).protein - factsFor(a).protein),
    [safePool],
  );
  const popular = useMemo(() => [...safePool].sort((a, b) => a.timeMin - b.timeMin), [safePool]);

  const quickPicks = take(quick, 4);
  const budgetPicks = take(budget, 4);
  const proteinPicks = take(protein, 4);
  const recommendedPicks = take(popular, 4);
  // Editorial shelves obey the same diet/allergy policy as every other
  // suggestion surface (for needs_review: diet-filtered catalog browsing).
  const onePanPicks = take(
    safePool.filter((r) => r.collectionId === "livezy-one-pan" || r.id.startsWith("livezy-")),
    4,
  );

  const savedPool = savedRecipes.flatMap((id) => {
    const recipe = getRecipe(id);
    return recipe ? [recipe] : [];
  });
  const recentlyCooked = (recentCooked.length > 0 ? recentCooked : history).slice(0, 5);

  const todayPlan = mealPlans
    .filter((p) => p.date === today)
    .sort((a, b) => MEAL_SLOTS.indexOf(a.slot as MealSlot) - MEAL_SLOTS.indexOf(b.slot as MealSlot));

  const expiring = pantry
    .filter((p) => ["soon", "today", "expired"].includes(expiryStatus(p.expiryDate, now.getTime())))
    .slice(0, 4);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const spentThisMonth = expenses
    .filter((e) => e.at >= monthStart)
    .reduce((sum, e) => sum + e.amountPaise, 0);
  const monthlyBudget = householdPrefs.monthlyBudgetPaise;
  const remainingBudget = monthlyBudget - spentThisMonth;

  const pausedRecipe = paused ? getRecipe(paused.recipeId) : undefined;
  const firstRun = history.length === 0 && recentCooked.length === 0 && inventory.length === 0;

  const ingredientResults = query.trim() ? searchIngredients(query.trim()).slice(0, 8) : [];

  return (
    <div className="pb-4">
      {/* ── Masthead ───────────────────────────────────────── */}
      <header className="pt-7 lg:pt-12">
        <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-soft">
                <RuchiLogo size={28} priority />
              </span>
              <p className="kicker">
                {greeting}
                {firstName ? `, ${firstName}` : ""}
              </p>
            </div>
            <h1 className="mt-4 max-w-xl font-display text-[clamp(1.85rem,4.4vw,3.4rem)] font-semibold leading-[1.03] tracking-tight text-ink">
              {firstRun ? (
                <>
                  Show RUCHI what
                  <br className="hidden sm:block" /> you have.{" "}
                  <span className="accent-italic text-flame-deep">Let&apos;s cook.</span>
                </>
              ) : (
                <>
                  What&apos;s for dinner,
                  <br className="hidden sm:block" />{" "}
                  <span className="accent-italic text-flame-deep">really?</span>
                </>
              )}
            </h1>
            <p className="lede mt-3 max-w-md">
              {firstRun
                ? "Add three things from your kitchen. RUCHI turns them into dinner with exact quantities — no scrolling, no guesswork."
                : "Your kitchen, your budget, your evening. Turn the thali or tell RUCHI what you feel like."}
            </p>
        </div>
      </header>

      {/* ── Desktop composition: decision left, table right ── */}
      <div className="mt-7 grid gap-8 lg:mt-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start lg:gap-10">
        <div className="min-w-0">
          {/* One sentence, one field */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              openAsk(askText.trim() || undefined);
              setAskText("");
            }}
            className="relative"
          >
            <label htmlFor="home-ask" className="sr-only">
              Ask RUCHI what to cook
            </label>
            <Sparkles
              size={18}
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-flame"
            />
            <input
              id="home-ask"
              value={askText}
              onChange={(e) => setAskText(e.target.value)}
              placeholder="Ask RUCHI — dinner"
              className="w-full rounded-2xl border border-line bg-surface py-4 pl-12 pr-16 text-[16px] text-ink shadow-soft outline-none transition-colors placeholder:text-muted/70 focus:border-ink/35 sm:text-[15px]"
            />
            <button
              type="submit"
              aria-label="Ask RUCHI"
              className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl bg-ink text-cream transition-transform active:scale-95"
            >
              <ArrowRight size={18} aria-hidden />
            </button>
          </form>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {ASK_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  openAsk(example);
                }}
                className="rounded-full border border-line bg-cream/60 px-3 py-1.5 text-[11.5px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                {example}
              </button>
            ))}
          </div>

          {/* Ingredient input + scan — the original USP, still first */}
          <div className="mt-5 rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">
                In your kitchen
              </p>
              <button
                type="button"
                onClick={() => go("scan")}
                className="inline-flex items-center gap-1.5 rounded-full bg-flame-cta px-3 py-2 text-[12px] font-bold text-white shadow-cta transition-colors hover:bg-flame-deep"
              >
                <Camera size={14} aria-hidden />
                Scan
              </button>
            </div>

            <div className="relative mt-3">
              <Search size={16} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Add an ingredient"
                aria-label="Add an ingredient"
                className="w-full rounded-2xl border border-line bg-cream/50 py-3 pl-10 pr-3 text-[14px] outline-none placeholder:text-muted/70 focus:border-ink/35"
              />
            </div>

            {query.trim() ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ingredientResults.map((ing) => {
                  const present = inventory.some((i) => i.ingredientId === ing.id);
                  return (
                    <button
                      key={ing.id}
                      type="button"
                      aria-pressed={present}
                      onClick={() => {
                        if (present) removeItem(ing.id);
                        else addItem(ing.id);
                        setQuery("");
                      }}
                      className={`min-h-[44px] sm:min-h-[40px] rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                        present
                          ? "bg-sage-soft text-sage"
                          : "border border-line bg-surface text-ink hover:border-line-strong"
                      }`}
                    >
                      {present ? "✓ " : "+ "}
                      {ing.name}
                    </button>
                  );
                })}
                {ingredientResults.length === 0 && (
                  <p className="text-[12.5px] text-muted">Nothing found — try another spelling.</p>
                )}
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {inventory.slice(0, 8).map((item) => {
                  const name = INGREDIENTS.find((i) => i.id === item.ingredientId)?.name ?? item.ingredientId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => removeItem(item.ingredientId)}
                      aria-label={`Remove ${name}`}
                      className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1.5 text-[12px] font-semibold text-sage transition-colors hover:bg-sage/15"
                    >
                      {name}
                      <span aria-hidden className="text-sage/50">×</span>
                    </button>
                  );
                })}
                {inventory.length === 0 && (
                  <p className="text-[12.5px] leading-relaxed text-muted">
                    Add what you actually have — eggs, rice, that one onion. Three is enough.
                  </p>
                )}
                {inventory.length > 8 && (
                  <button
                    type="button"
                    onClick={() => go("kitchen")}
                    className="rounded-full px-2 py-1.5 text-[12px] font-semibold text-flame-text underline underline-offset-2"
                  >
                    +{inventory.length - 8} more
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Mood chips */}
          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Cooking mood">
            {INTENTS.map((intent) => {
              const active = intents.includes(intent.id);
              return (
                <button
                  key={intent.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setIntents((current) =>
                      current.includes(intent.id)
                        ? current.filter((i) => i !== intent.id)
                        : [...current, intent.id],
                    )
                  }
                  className={`min-h-[44px] sm:min-h-[40px] rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? "bg-ink text-cream shadow-soft"
                      : "border border-line bg-surface text-ink hover:border-line-strong"
                  }`}
                >
                  {intent.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => go("builder")}
            className="mt-3 inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-flame-deep"
          >
            <Leaf size={13} aria-hidden /> Build your own thali
          </button>

          {firstRun && (
            <ol className="mt-5 grid gap-2">
              {[
                { n: "01", title: "Add three ingredients", body: "Type them or scan the fridge.", icon: <Leaf size={15} /> },
                { n: "02", title: "Turn the thali", body: "Pick a dish that fits tonight.", icon: <ChefHat size={15} /> },
                { n: "03", title: "Cook with exact quantities", body: "One step at a time, timer included.", icon: <Timer size={15} /> },
              ].map((step) => (
                <li key={step.n} className="flex items-start gap-3 rounded-2xl border border-line/70 bg-surface/60 px-3.5 py-3">
                  <span className="menu-num text-[18px] font-semibold text-flame">{step.n}</span>
                  <span className="mt-0.5 text-muted">{step.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-semibold text-ink">{step.title}</span>
                    <span className="block text-[12px] leading-relaxed text-muted">{step.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}

          {paused && pausedRecipe && (
            <Card className="mt-5 overflow-hidden">
              <div className="flex items-center gap-3 p-4">
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl">
                  {FOOD_IMAGES[pausedRecipe.id] ? (
                    <Image
                      src={FOOD_IMAGES[pausedRecipe.id]!.src}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-cream-deep text-2xl" aria-hidden>
                      {pausedRecipe.heroEmoji}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-flame-text">
                    Continue cooking
                  </p>
                  <p className="truncate font-display text-[17px] font-semibold">{pausedRecipe.name}</p>
                  <p className="text-[12px] text-muted">
                    Step {paused.stepIndex + 1} of {paused.stepCount}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => go("cooking", { recipeId: paused.recipeId })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-bold text-cream"
                >
                  <Play size={14} aria-hidden />
                  Resume
                </button>
              </div>
            </Card>
          )}
        </div>

        {/* The signature table */}
        <div className="lg:sticky lg:top-24">
          <ThaliHero />
        </div>
      </div>

      <hr className="hairline my-10 lg:my-14" />

      {/* ── Today's plan ───────────────────────────────────── */}
      <section className="mb-10">
        <SectionHeading
          eyebrow="The day, settled"
          title="Today's meals"
          right={
            <button
              type="button"
              onClick={() => go("planner")}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-flame-deep"
            >
              <CalendarDays size={14} aria-hidden />
              {todayPlan.length > 0 ? "Open planner" : "Plan the week"}
            </button>
          }
        />
        {todayPlan.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {MEAL_SLOTS.map((slot) => {
              const entry = todayPlan.find((p) => p.slot === slot);
              return (
                <div
                  key={slot}
                  className={`rounded-2xl border px-3.5 py-3 ${
                    entry ? "border-line bg-surface shadow-soft" : "border-dashed border-line bg-cream/40"
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{slot}</p>
                  {entry ? (
                    <>
                      <p className="mt-1 truncate text-[14px] font-semibold text-ink">{entry.label}</p>
                      <p className="text-[11.5px] text-muted">
                        {entry.kind === "outside"
                          ? "Eating out"
                          : entry.kind === "leftover"
                            ? "Leftovers"
                            : `${entry.servings} ${entry.servings === 1 ? "serving" : "servings"}`}
                      </p>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => go("planner")}
                      className="mt-1 text-[12px] font-semibold text-flame-text underline underline-offset-2"
                    >
                      + Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-[18px] font-semibold">Nothing planned for today.</p>
              <p className="mt-0.5 text-[13px] text-muted">
                Ask for a week that fits your budget — RUCHI will price every meal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => go("planner")}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-flame-cta px-5 py-2.5 text-[13.5px] font-bold text-white shadow-cta"
            >
              <Sparkles size={15} aria-hidden />
              Plan my week
            </button>
          </div>
        )}
      </section>

      {/* ── Cook with what you have ────────────────────────── */}
      {recommendations.length > 0 && (
        <section className="mb-10">
          <SectionHeading
            eyebrow="From your kitchen"
            title="Cook with what you have"
            right={
              <div className="flex items-center gap-3">
                <span className="text-[12px] font-medium text-muted">
                  {recommendations.length} ready now
                </span>
                {ruchiPick && (
                  <button
                    type="button"
                    onClick={() => go("meal", { recipeId: ruchiPick.recipe.id })}
                    className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-flame-deep"
                  >
                    Let RUCHI choose
                    <ArrowRight size={13} aria-hidden />
                  </button>
                )}
              </div>
            }
          />
          <Rail>
            {recommendations.map((rec) => {
              const f = factsFor(rec.recipe);
              return (
                <RailItem key={rec.recipe.id}>
                  <RecipeCard
                    recipe={rec.recipe}
                    protein={rec.protein}
                    proteinAvailable={rec.proteinAvailability !== "unavailable"}
                    calories={f.calories}
                    caloriesAvailable={f.caloriesAvailable}
                    costPerServing={rec.costPerServing}
                    nutritionGap={f.gap}
                    missingCount={rec.missing.length}
                    canCookNow={rec.missing.length === 0}
                    coreMatched={rec.coreMatched}
                    coreTotal={rec.coreTotal}
                    reason={rec.reason}
                    why={rec.why}
                    notNeeded={rec.notNeeded}
                    tags={rec.recipe.tags.slice(0, 2)}
                    onClick={() => go("meal", { recipeId: rec.recipe.id })}
                    onCook={() => go("cooking", { recipeId: rec.recipe.id, servings: prefs.defaultServings })}
                  />
                </RailItem>
              );
            })}
          </Rail>
        </section>
      )}

      {/* ── Almost there: 1–2 ingredients away ───────────── */}
      {almostTherePicks.length > 0 && (
        <section className="mb-10">
          <SectionHeading
            eyebrow="Not ready yet"
            title="Almost there"
            right={
              <span className="text-[12px] font-medium text-muted">
                {almostTherePicks.length} close {almostTherePicks.length === 1 ? "pick" : "picks"}
              </span>
            }
          />
          <p className="mb-3 -mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">
            These dishes need 1–2 more ingredients. They are not ready to cook yet. Open one to see
            what is missing.
          </p>
          <Rail>
            {almostTherePicks.map((rec) => {
              const f = factsFor(rec.recipe);
              const missingNames = rec.missing.map(
                (id) => INGREDIENTS.find((i) => i.id === id)?.name ?? id,
              );
              return (
                <RailItem key={rec.recipe.id}>
                  <RecipeCard
                    recipe={rec.recipe}
                    protein={rec.protein}
                    proteinAvailable={rec.proteinAvailability !== "unavailable"}
                    calories={f.calories}
                    caloriesAvailable={f.caloriesAvailable}
                    costPerServing={rec.costPerServing}
                    nutritionGap={f.gap}
                    missingCount={rec.missing.length}
                    missingNames={missingNames}
                    canCookNow={false}
                    coreMatched={rec.coreMatched}
                    coreTotal={rec.coreTotal}
                    reason={rec.reason}
                    why={rec.why}
                    notNeeded={rec.notNeeded}
                    tags={rec.recipe.tags.slice(0, 2)}
                    onClick={() => go("meal", { recipeId: rec.recipe.id })}
                  />
                </RailItem>
              );
            })}
          </Rail>
        </section>
      )}

      {/* ── One-Pan Kitchen collection ───────────────────── */}
      {onePanPicks.length > 0 && (
        <Shelf
          eyebrow="Less mess. More flavour."
          title="One-Pan Kitchen"
          icon={<ChefHat size={14} aria-hidden />}
          recipes={onePanPicks}
          go={go}
          note="Everyday meals with simple ingredients, minimal cookware and clear instructions. Find all ten in Discover → Shelves → One-Pan Kitchen, or read the printable cookbook at /cookbook."
        />
      )}

      {/* ── Shelf: ready in 15 ────────────────────────────── */}
      {quickPicks.length > 0 && (
        <Shelf
          eyebrow="Short evening"
          title="Ready in 15 minutes"
          icon={<Clock size={14} aria-hidden />}
          recipes={quickPicks}
          go={go}
        />
      )}

      {/* ── Shelf: under ₹100 ─────────────────────────────── */}
      {budgetPicks.length > 0 && (
        <Shelf
          eyebrow="Everyday money"
          title="Meals under ₹100"
          icon={<IndianRupee size={14} aria-hidden />}
          recipes={budgetPicks}
          go={go}
          note="Estimated ingredient cost per serving."
        />
      )}

      {/* ── Shelf: high protein ───────────────────────────── */}
      {proteinPicks.length > 0 && (
        <Shelf
          eyebrow="Protein first"
          title="High-protein plates"
          icon={<TrendingUp size={14} aria-hidden />}
          recipes={proteinPicks}
          go={go}
        />
      )}

      {/* ── Expiring + budget ─────────────────────────────── */}
      <div className="mb-10 grid gap-4 lg:grid-cols-2">
        {expiring.length > 0 && (
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="kicker">Use these first</p>
                <h2 className="mt-1 font-display text-[21px] font-semibold">Nearing expiry</h2>
              </div>
              <button
                type="button"
                onClick={() => go("kitchen")}
                className="text-[12px] font-semibold text-flame-text underline underline-offset-2"
              >
                Open pantry
              </button>
            </div>
            <ul className="mt-3 space-y-1.5">
              {expiring.map((item) => {
                const status = expiryStatus(item.expiryDate, now.getTime());
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 text-[13px]">
                    <span className="font-medium text-ink">{item.name}</span>
                    <span className={status === "expired" ? "text-flame-deep" : "text-gold-text"}>
                      {expiryCopy(status, item.expiryDate, now.getTime())}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="kicker">This month</p>
              <h2 className="mt-1 font-display text-[21px] font-semibold">Grocery budget</h2>
            </div>
            <Wallet size={18} aria-hidden className="text-gold" />
          </div>
          <p className="mt-3 font-display text-[26px] font-semibold tabular-nums">
            {formatINR(Math.max(0, remainingBudget))}{" "}
            <span className="font-sans text-[12px] font-medium text-muted">left</span>
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream-deep" aria-hidden>
            <div
              className={`h-full rounded-full ${remainingBudget < 0 ? "bg-flame" : "bg-sage"}`}
              style={{
                width: `${monthlyBudget > 0 ? Math.min(100, (spentThisMonth / monthlyBudget) * 100) : 0}%`,
              }}
            />
          </div>
          <p className="mt-2 text-[12px] text-muted">
            {formatINR(spentThisMonth)} confirmed of {formatINR(monthlyBudget)}
            {remainingBudget < 0 ? ` — ${formatINR(-remainingBudget)} over` : ""}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => go("grocery")}
              className="inline-flex min-h-[44px] sm:min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-cream/60 px-3 text-[12.5px] font-semibold hover:border-line-strong"
            >
              Grocery calculator
            </button>
          </div>
        </section>
      </div>

      {/* ── Shelf: recommended ────────────────────────────── */}
      {recommendedPicks.length > 0 && (
        <Shelf
          eyebrow="A good place to start"
          title="Recommended for you"
          icon={<Sparkles size={14} aria-hidden />}
          recipes={recommendedPicks}
          go={go}
        />
      )}

      {/* ── Recently cooked + saved ───────────────────────── */}
      <div className="grid gap-8 lg:grid-cols-2">
        {recentlyCooked.length > 0 && (
          <section>
            <SectionTitle>Recently cooked</SectionTitle>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {recentlyCooked.map((entry) => {
                const recipe = getRecipe(entry.recipeId);
                if (!recipe) return null;
                return (
                  <li key={`${entry.recipeId}-${entry.cookedAt}`}>
                    <button
                      type="button"
                      onClick={() => go("meal", { recipeId: recipe.id })}
                      className="flex w-full min-h-[56px] items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-cream/60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold">{entry.recipeName}</span>
                        <span className="block text-[11.5px] text-muted">
                          {new Date(entry.cookedAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                          })}{" "}
                          · {entry.servings} {entry.servings === 1 ? "serving" : "servings"}
                        </span>
                      </span>
                      <ArrowRight size={14} aria-hidden className="shrink-0 text-muted" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section>
          <SectionTitle right={
            <button
              type="button"
              onClick={() => go("discover")}
              className="text-[12px] font-medium text-muted hover:text-ink"
            >
              Browse cookbook
            </button>
          }>
            Saved recipes
          </SectionTitle>
          {savedPool.length > 0 ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {savedPool.slice(0, 4).map((recipe) => (
                <li key={recipe.id}>
                  <button
                    type="button"
                    onClick={() => go("meal", { recipeId: recipe.id })}
                    className="flex w-full items-center gap-2.5 rounded-2xl border border-line bg-surface p-2 text-left transition-all hover:border-line-strong hover:shadow-soft"
                  >
                    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-cream-deep">
                      {FOOD_IMAGES[recipe.id] ? (
                        <Image src={FOOD_IMAGES[recipe.id]!.src} alt="" fill sizes="44px" className="object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-lg" aria-hidden>
                          {recipe.heroEmoji}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold">{recipe.name}</span>
                      <span className="block text-[11px] text-muted">{recipe.timeMin} min</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<ChefHat size={20} />}
              title="Nothing saved yet."
              body="Tap Save on any dish — the thali, a recipe or a plan — and it lives here."
              action={
                <button
                  type="button"
                  onClick={() => go("discover")}
                  className="inline-flex min-h-[44px] sm:min-h-[42px] items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-cream"
                >
                  Open the cookbook
                </button>
              }
            />
          )}
        </section>
      </div>

      <p className="mt-10 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
        <span>Nutrition and cost are estimates, not medical or financial advice.</span>
        <span aria-hidden>·</span>
        <span>Allergy preferences are enforced in recommendations.</span>
      </p>
    </div>
  );
}

function Shelf({
  eyebrow,
  title,
  icon,
  recipes,
  go,
  note,
}: {
  eyebrow: string;
  title: string;
  icon: React.ReactNode;
  recipes: Recipe[];
  go: (screen: "meal" | "discover", opts?: { recipeId?: string }) => void;
  note?: string;
}) {
  return (
    <section className="mb-10">
      <SectionHeading
        eyebrow={eyebrow}
        title={title}
        right={
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted">
            {icon}
            {recipes.length} picks
          </span>
        }
      />
      {note && (
        <p className="mb-3 -mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">{note}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {recipes.map((recipe) => {
          const f = factsFor(recipe);
          return (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              protein={f.protein}
              proteinAvailable={f.proteinAvailable}
              calories={f.calories}
              caloriesAvailable={f.caloriesAvailable}
              costPerServing={f.cost}
              nutritionGap={f.gap}
              missingCount={0}
              canCookNow={false}
              tags={recipe.tags.slice(0, 2)}
              onClick={() => go("meal", { recipeId: recipe.id })}
            />
          );
        })}
      </div>
    </section>
  );
}
