"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — meal planner
// ─────────────────────────────────────────────────────────────
// A week (or a month) you can actually hold: four slots a day, real
// recipes, deterministic cost, and one consolidated grocery list.
//
// "Ask RUCHI to plan…" is parsed by `parsePlanRequest` — the sentence
// becomes days, people, diet and budget with no AI call, so planning
// works offline and signed out. The generated plan can then be edited
// (replace, remove, lock, servings, guests, leftovers, eating out).

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Lock,
  Plus,
  ShoppingBasket,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import { Button, EmptyState, SectionHeading } from "@/components/ui";
import { useHousehold, localDateKey, MEAL_SLOTS, type MealSlot } from "@/lib/store/household";
import { useRuchi } from "@/lib/store";
import { useScreen } from "@/lib/store/screens";
import { useScreenMemory } from "@/lib/store/screen-memory";
import { useAsk } from "@/lib/store/ask";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import { stockRecord } from "@/lib/household/pantry";
import { planMealsForGrocery } from "@/lib/household/planner";
import { planMealGroceries } from "@/lib/household/grocery";
import { dateRange, generatePlan, parsePlanRequest } from "@/lib/household/planner";
import { formatINR } from "@/lib/household/units";
import {
  browseCatalog,
  filterForUser,
  isGeneralCatalogBrowsing,
  isPlannerPoolRole,
  isPrimaryMealRole,
} from "@/lib/food/recommendation-policy";
import { recipePartialEvidence } from "@/lib/food/partial-data";

const PLANNER_EXAMPLES = [
  "Plan seven days of vegetarian meals for four people within ₹2,500.",
  "Create a high-protein meal plan for a student with a limited budget.",
  "Plan meals using ingredients already available in my kitchen.",
];

export default function MealPlannerScreen() {
  const go = useScreen((s) => s.go);
  const prefs = useRuchi((s) => s.prefs);
  const openAsk = useAsk((s) => s.openAsk);

  const mealPlans = useHousehold((s) => s.mealPlans);
  const addMealPlanEntries = useHousehold((s) => s.addMealPlanEntries);
  const addMealPlanEntry = useHousehold((s) => s.addMealPlanEntry);
  const updateMealPlanEntry = useHousehold((s) => s.updateMealPlanEntry);
  const removeMealPlanEntry = useHousehold((s) => s.removeMealPlanEntry);
  const clearMealPlanRange = useHousehold((s) => s.clearMealPlanRange);
  const pantry = useHousehold((s) => s.pantry);
  const prices = useHousehold((s) => s.prices);
  const hhPrefs = useHousehold((s) => s.prefs);
  const saveGroceryList = useHousehold((s) => s.saveGroceryList);

  const [request, setRequest] = useState("");
  // Planner range + start date survive Recipe detail → Back.
  const range = useScreenMemory((s) => s.planner.range);
  const start = useScreenMemory((s) => s.planner.start) || localDateKey();
  const customDays = useScreenMemory((s) => s.planner.customDays);
  const patchPlanner = useScreenMemory((s) => s.patchPlanner);
  const setRange = (r: "today" | "7" | "30" | "custom") => patchPlanner({ range: r });
  const setStart = (d: string) => patchPlanner({ start: d });
  const setCustomDays = (n: number) => patchPlanner({ customDays: n });
  const [generated, setGenerated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const days = range === "today" ? 1 : range === "7" ? 7 : range === "30" ? 30 : customDays;
  const startDate = useMemo(() => new Date(`${start}T12:00:00`), [start]);
  const dates = useMemo(() => dateRange(startDate, days), [startDate, days]);

  const safePool = useMemo(() => {
    const allowed = isGeneralCatalogBrowsing(prefs)
      ? browseCatalog(RECIPES, prefs)
      : filterForUser(RECIPES, prefs).allowed;
    // Main slots admit complete/breakfast meals; the snacks slot admits snacks.
    return allowed.filter(isPlannerPoolRole);
  }, [prefs]);

  const rangeEntries = mealPlans
    .filter((p) => dates.includes(p.date))
    .sort((a, b) => a.date.localeCompare(b.date) || MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot));

  const stats = useMemo(() => {
    let cost = 0;
    let protein = 0;
    let planned = 0;
    let outside = 0;
    // Meals whose protein cannot be substantiated are counted separately:
    // they must not be silently dropped from a "protein per day" claim.
    let proteinUnavailable = 0;
    let proteinPartial = 0;
    for (const entry of rangeEntries) {
      if (entry.kind !== "recipe") {
        outside++;
        continue;
      }
      const recipe = entry.recipeId ? getRecipe(entry.recipeId) : undefined;
      if (!recipe) continue;
      const servings = entry.servings + entry.guests;
      cost += computeCostPerServing(recipe, servings);
      const n = computeNutrition(recipe, 1);
      if (n.availability?.protein !== "unavailable") {
        protein += n.protein * servings;
        if (recipePartialEvidence(recipe, servings)) proteinPartial++;
      } else {
        proteinUnavailable++;
      }
      planned++;
    }
    const budget = hhPrefs.monthlyBudgetPaise;
    return {
      cost: Math.round(cost),
      protein: Math.round(protein),
      proteinUnavailable,
      proteinPartial,
      planned,
      outside,
      slots: rangeEntries.length,
      perDay: days > 0 ? Math.round(cost / days) : 0,
      perPerson: days > 0 && hhPrefs.householdSize > 0 ? Math.round(cost / days / hhPrefs.householdSize) : 0,
      budget,
      over: budget > 0 ? cost * 100 > budget : false,
    };
  }, [rangeEntries, days, hhPrefs]);

  const grocery = useMemo(() => {
    const meals = planMealsForGrocery(
      rangeEntries
        .filter((e) => e.kind === "recipe" && e.recipeId)
        .map((e) => ({
          date: e.date,
          slot: e.slot,
          recipeId: e.recipeId!,
          label: e.label,
          servings: e.servings + e.guests,
          cost: 0,
          proteinPerServing: 0,
        })),
    );
    if (meals.length === 0) return null;
    return planMealGroceries({
      meals,
      getRecipe,
      stock: stockRecord(pantry),
      prices: Object.fromEntries(
        Object.entries(prices).map(([id, p]) => [id, { paise: p.paise, unit: p.unit }]),
      ),
      budgetPaise: hhPrefs.monthlyBudgetPaise,
      confirmedPaise: 0,
    });
  }, [rangeEntries, pantry, prices, hhPrefs.monthlyBudgetPaise]);

  const generate = () => {
    const text = request.trim() || PLANNER_EXAMPLES[0]!;
    const parsed = parsePlanRequest(text, {
      days,
      people: hhPrefs.householdSize,
      diet: prefs.diet,
      budgetPaise: hhPrefs.monthlyBudgetPaise || null,
    });
    const plan = generatePlan({
      recipes: safePool,
      request: {
        days: parsed.days,
        people: parsed.people,
        diet: parsed.diet,
        highProtein: parsed.highProtein,
        usePantry: parsed.usePantry,
        budgetPaise: parsed.budgetPaise,
      },
      allergies: prefs.allergies,
      allergyStatus: prefs.allergyStatus,
      availableIds: pantry.map((p) => p.ingredientId),
      startDate,
      seed: 11,
    });
    if (plan.entries.length === 0) {
      setError("No recipes fit that request. Try a different diet or a wider budget.");
      return;
    }
    setError(null);
    clearMealPlanRange(dates, true);
    addMealPlanEntries(
      plan.entries.map((entry) => ({
        date: entry.date,
        slot: entry.slot,
        kind: "recipe" as const,
        recipeId: entry.recipeId,
        label: entry.label,
        servings: entry.servings,
        guests: 0,
      })),
    );
    setGenerated(
      `${plan.entries.length} meals · ${formatINR(Math.round(plan.totalCost * 100))} estimated · ${plan.distinctRecipes} different dishes`,
    );
  };

  const pickForSlot = (date: string, slot: MealSlot) => {
    const category = slot === "snacks" ? "snack" : slot;
    const used = new Set(
      mealPlans
        .filter((p) => p.date === date && p.kind === "recipe")
        .map((p) => p.recipeId),
    );
    const eligible = safePool.filter((r) => slot === "snacks" || isPrimaryMealRole(r));
    const candidates = eligible.filter((r) => r.category === category && !used.has(r.id));
    const pool = candidates.length > 0 ? candidates : eligible.filter((r) => !used.has(r.id));
    const recipe = pool[0] ?? safePool[0];
    if (!recipe) return;
    addMealPlanEntry({
      date,
      slot,
      kind: "recipe",
      recipeId: recipe.id,
      label: recipe.name,
      servings: hhPrefs.householdSize,
      guests: 0,
    });
  };

  const replace = (entryId: string) => {
    const entry = mealPlans.find((p) => p.id === entryId);
    if (!entry) return;
    const category = entry.slot === "snacks" ? "snack" : entry.slot;
    const used = new Set(mealPlans.filter((p) => p.date === entry.date).map((p) => p.recipeId));
    const eligible = safePool.filter((r) => entry.slot === "snacks" || isPrimaryMealRole(r));
    const candidates = eligible.filter((r) => r.category === category && !used.has(r.id));
    const pool = candidates.length > 0 ? candidates : eligible.filter((r) => !used.has(r.id));
    const next = pool[0];
    if (!next) return;
    updateMealPlanEntry(entryId, { recipeId: next.id, label: next.name, kind: "recipe" });
  };

  const makeGroceryList = () => {
    if (!grocery) return;
    const items = grocery.lines
      .filter((l) => l.purchase && l.purchase.value > 0)
      .map((l) => ({
        id: l.id,
        ingredientId: l.id,
        name: l.name,
        quantity: l.purchase!.value,
        unit: l.purchase!.unit,
        unitPricePaise: l.purchasePaise ?? undefined,
      }));
    saveGroceryList({
      name: `Meal plan · ${dates[0]} → ${dates[dates.length - 1]}`,
      mode: "plan",
      items,
      totalPaise: grocery.totals.totalPaise,
      people: hhPrefs.householdSize,
      days,
    });
    go("grocery");
  };

  return (
    <div className="pt-8 lg:pt-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="kicker">The week, priced</p>
          <h1 className="mt-2 font-display text-display-xl font-semibold">Meal planner</h1>
          <p className="lede mt-2.5 max-w-lg">
            Say it in one line. RUCHI builds a plan from real recipes and prices every meal —
            then turns the whole week into one shopping list.
          </p>
        </div>
        <button
          type="button"
          onClick={() => go("grocery")}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface px-4 text-[13px] font-semibold shadow-soft"
        >
          <ShoppingBasket size={15} aria-hidden /> Grocery calculator
        </button>
      </header>

      {/* Request */}
      <section className="rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5">
        <label htmlFor="plan-request" className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
          Ask RUCHI to plan
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="plan-request"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="A week of vegetarian dinners"
            className="min-w-0 flex-1 rounded-2xl border border-line bg-cream/50 px-4 py-3 text-[14px] outline-none placeholder:text-muted/70 focus:border-ink/35"
          />
          <Button variant="flame" onClick={generate} className="shrink-0">
            <Sparkles size={16} aria-hidden /> Build plan
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PLANNER_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setRequest(example)}
              className="rounded-full border border-line bg-cream/50 px-3 py-1.5 text-[11.5px] text-muted hover:border-line-strong hover:text-ink"
            >
              {example}
            </button>
          ))}
        </div>
        {generated && (
          <p role="status" className="mt-2.5 rounded-xl bg-sage-soft px-3 py-2 text-[12px] font-semibold text-sage">
            <Check size={13} className="mr-1 inline" aria-hidden /> {generated}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2.5 rounded-xl bg-flame-soft px-3 py-2 text-[12px] font-semibold text-flame-deep">
            {error}
          </p>
        )}
      </section>

      {/* Range */}
      <div className="mt-4 flex flex-wrap items-end gap-2">
        {[
          { id: "today" as const, label: "Today" },
          { id: "7" as const, label: "7 days" },
          { id: "30" as const, label: "Month" },
          { id: "custom" as const, label: "Custom" },
        ].map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={range === r.id}
            onClick={() => setRange(r.id)}
            className={`min-h-[44px] sm:min-h-[38px] rounded-full px-3.5 text-[12.5px] font-semibold ${
              range === r.id ? "bg-ink text-cream" : "border border-line bg-surface text-ink"
            }`}
          >
            {r.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
          Start
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value || localDateKey())}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] text-ink"
          />
        </label>
        {range === "custom" && (
          <label className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
            Days
            <input
              type="number"
              min={1}
              max={62}
              value={customDays}
              onChange={(e) => setCustomDays(Math.max(1, Math.min(62, Number(e.target.value) || 1)))}
              className="w-16 rounded-lg border border-line bg-surface px-2 py-1.5 text-[12px] text-ink"
            />
          </label>
        )}
      </div>

      {/* Summary */}
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Summary label="Estimated cost" value={formatINR(stats.cost * 100)} tone="ink" />
        <Summary label="Per day" value={formatINR(stats.perDay * 100)} />
        <Summary
          label="Protein / day"
          value={
            stats.planned > 0 && stats.proteinUnavailable === stats.planned
              ? "Unavailable"
              : `${stats.proteinPartial > 0 ? "~" : ""}${Math.round(
                  stats.protein / Math.max(1, days),
                )} g`
          }
        />
        <Summary
          label="Budget"
          value={
            stats.over
              ? `${formatINR((stats.cost - stats.budget / 100) * 100)} over`
              : `${formatINR(Math.max(0, stats.budget - stats.cost * 100))} left`
          }
          tone={stats.over ? "flame" : "sage"}
        />
      </div>
      {stats.planned > 0 && (
        <p className="mt-2 text-[11.5px] text-muted">
          {stats.planned} planned meals · {formatINR(stats.perPerson * 100)} per person per day ·
          all nutrition and cost figures are estimates from RUCHI&apos;s reference tables.
        </p>
      )}
      {stats.planned > 0 && (stats.proteinPartial > 0 || stats.proteinUnavailable > 0) && (
        <p className="mt-1 text-[11.5px] text-muted">
          Protein / day covers only the meals with measured values
          {stats.proteinUnavailable > 0
            ? ` — ${stats.proteinUnavailable} meal${stats.proteinUnavailable === 1 ? "" : "s"} unavailable`
            : ""}
          .
        </p>
      )}

      {/* Days */}
      {rangeEntries.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<CalendarDays size={20} />}
            title="No meals planned in this range."
            body="Use the line above, or add meals slot by slot. Leftovers and eating out count too."
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dates.map((date) => {
            const entries = rangeEntries.filter((e) => e.date === date);
            const dayCost = entries.reduce((sum, e) => {
              const recipe = e.recipeId ? getRecipe(e.recipeId) : undefined;
              return recipe ? sum + computeCostPerServing(recipe, e.servings + e.guests) : sum;
            }, 0);
            return (
              <section key={date} className="rounded-3xl border border-line bg-surface p-3.5 shadow-soft">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[17px] font-semibold">
                    {new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                  </h2>
                  <span className="text-[11px] font-semibold tabular-nums text-muted">
                    {formatINR(dayCost * 100)}
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {MEAL_SLOTS.map((slot) => {
                    const entry = entries.find((e) => e.slot === slot);
                    if (!entry) {
                      return (
                        <div key={slot} className="flex items-center gap-1.5 rounded-xl border border-dashed border-line px-2 py-1.5">
                          <span className="w-14 shrink-0 text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted">
                            {slot}
                          </span>
                          <button
                            type="button"
                            onClick={() => pickForSlot(date, slot)}
                            className="inline-flex min-h-[44px] sm:min-h-[30px] flex-1 items-center gap-1 text-[11.5px] font-semibold text-flame-text"
                          >
                            <Plus size={12} aria-hidden /> Add
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              addMealPlanEntry({
                                date,
                                slot,
                                kind: "leftover",
                                label: "Leftovers",
                                servings: hhPrefs.householdSize,
                                guests: 0,
                              })
                            }
                            className="rounded-full px-1.5 py-1 text-[10px] font-semibold text-muted hover:text-ink"
                          >
                            Leftover
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              addMealPlanEntry({
                                date,
                                slot,
                                kind: "outside",
                                label: "Eating out",
                                servings: hhPrefs.householdSize,
                                guests: 0,
                              })
                            }
                            className="rounded-full px-1.5 py-1 text-[10px] font-semibold text-muted hover:text-ink"
                          >
                            Out
                          </button>
                        </div>
                      );
                    }
                    const recipe = entry.recipeId ? getRecipe(entry.recipeId) : undefined;
                    return (
                      <div key={slot} className="rounded-xl border border-line bg-cream/40 px-2 py-1.5">
                        <div className="flex items-start gap-1.5">
                          <span className="w-14 shrink-0 pt-0.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted">
                            {slot}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12.5px] font-semibold">
                              {entry.label}
                              {entry.guests > 0 ? ` +${entry.guests}` : ""}
                            </p>
                            <p className="text-[10px] text-muted">
                              {entry.kind === "recipe"
                                ? `${entry.servings + entry.guests} servings${
                                    recipe ? ` · ₹${computeCostPerServing(recipe, entry.servings + entry.guests)}` : ""
                                  }`
                                : entry.kind === "leftover"
                                  ? "Leftovers"
                                  : "Eating out"}
                            </p>
                          </div>
                          {entry.locked && <Lock size={11} className="mt-0.5 text-gold" aria-label="Locked" />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 pl-[62px]">
                          {entry.kind === "recipe" && (
                            <>
                              <MiniButton onClick={() => replace(entry.id)} label="Replace" />
                              <MiniButton
                                onClick={() =>
                                  updateMealPlanEntry(entry.id, {
                                    servings: Math.max(1, entry.servings - 1),
                                  })
                                }
                                label="−"
                                ariaLabel={`Fewer servings for ${entry.label}`}
                              />
                              <MiniButton
                                onClick={() => updateMealPlanEntry(entry.id, { servings: entry.servings + 1 })}
                                label="+"
                                ariaLabel={`More servings for ${entry.label}`}
                              />
                              <MiniButton
                                onClick={() => updateMealPlanEntry(entry.id, { guests: entry.guests + 1 })}
                                label={`+guest`}
                                ariaLabel={`Add a guest to ${entry.label}`}
                              />
                            </>
                          )}
                          <MiniButton
                            onClick={() => updateMealPlanEntry(entry.id, { locked: !entry.locked })}
                            label={entry.locked ? <Unlock size={11} /> : <Lock size={11} />}
                            ariaLabel={entry.locked ? "Unlock meal" : "Lock meal"}
                          />
                          <button
                            type="button"
                            onClick={() => removeMealPlanEntry(entry.id)}
                            aria-label={`Remove ${entry.label}`}
                            className="ml-auto rounded-full p-1 text-muted hover:text-flame-deep"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Groceries */}
      {grocery && (
        <section className="mt-8">
          <SectionHeading
            eyebrow="One trip"
            title="Groceries this plan needs"
            right={
              <button
                type="button"
                onClick={makeGroceryList}
                className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-full bg-ink px-4 text-[12px] font-semibold text-cream"
              >
                <ShoppingBasket size={14} aria-hidden /> Open in calculator
              </button>
            }
          />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {grocery.lines.slice(0, 12).map((line) => (
              <div key={line.id} className="rounded-2xl border border-line bg-surface px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[12.5px] font-semibold">{line.name}</p>
                  <span className="shrink-0 text-[11px] font-semibold text-muted">
                    {line.status === "covered" ? "in stock" : `${line.missing.value} ${line.missing.unit}`}
                  </span>
                </div>
                {line.purchasePaise !== null && (
                  <p className="text-[10.5px] text-muted">{formatINR(line.purchasePaise)}</p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {grocery.totals.unpricedCount > 0
              ? `${grocery.totals.unpricedCount} lines are unpriced until you add local prices in the calculator.`
              : `Estimated total ${grocery.totals.totalPaise === null ? "—" : formatINR(grocery.totals.totalPaise)}.`}
          </p>
        </section>
      )}

      <div className="mt-8 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => go("grocery")}>
          <ShoppingBasket size={15} aria-hidden /> Grocery calculator
        </Button>
        <Button variant="ghost" onClick={() => openAsk("Help me improve this meal plan with what's in my kitchen.")}>
          <Sparkles size={15} aria-hidden /> Ask RUCHI about this plan
        </Button>
        <Button variant="ghost" onClick={() => go("home")}>
          <ArrowLeft size={15} aria-hidden /> Home
        </Button>
      </div>
    </div>
  );
}

function Summary({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "ink" | "sage" | "flame";
}) {
  const color =
    tone === "ink" ? "text-ink" : tone === "sage" ? "text-sage" : tone === "flame" ? "text-flame-deep" : "text-ink-soft";
  return (
    <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
      <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={`mt-0.5 font-display text-[19px] font-semibold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

function MiniButton({
  label,
  onClick,
  ariaLabel,
}: {
  label: React.ReactNode;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="rounded-full border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted hover:text-ink"
    >
      {label}
    </button>
  );
}
