"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CalendarPlus,
  ChefHat,
  Flame,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { Button, Card, MetaLine, NumberFlow, SectionTitle, ShimmerSweep, Stat } from "@/components/ui";
import { SpringButton } from "@/components/motion";
import { heroReveal } from "@/lib/motion";
import { pushLastAction } from "@/lib/auth/supabase-data";
import { FoodVisual } from "@/components/FoodVisual";
import { RecipeStory } from "@/components/RecipeStory";
import { MissingIngredientList } from "@/components/MissingIngredientList";
import { useScreen } from "@/lib/store/screens";
import { useRuchi } from "@/lib/store";
import { useHousehold, localDateKey } from "@/lib/store/household";
import { useAsk } from "@/lib/store/ask";
import { getRecipe, RECIPES } from "@/lib/data/recipes";
import { findIngredient, isAssumedPantry } from "@/lib/data/ingredients";
import {
  computeCostBreakdown,
  computeNutrition,
  isNutrientAvailable,
} from "@/lib/engine/nutrition";
import { defensibleSavings } from "@/lib/personality";
import { partialEstimateNotice, recipePartialEvidence } from "@/lib/food/partial-data";
import { formatNumber, formatQuantity, scaledQuantity, unitLabel } from "@/lib/engine/units";
import { groceryUnitFor } from "@/lib/household/grocery";
import { fromBase, toBase } from "@/lib/household/units";
import { evaluateCooking, filterForUser } from "@/lib/food/recommendation-policy";
import { allergyPreferenceState } from "@/lib/food/allergens";
import type { People, RecipeIngredient } from "@/lib/types";

const PEOPLE_OPTIONS: People[] = [1, 2, 3, 4, 6];

function ActionPill({
  icon,
  label,
  onClick,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-2 text-[12px] font-semibold transition-colors ${
        active
          ? "border-sage/30 bg-sage-soft text-sage"
          : "border-line bg-cream/50 text-ink hover:border-line-strong"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default function MealDetailScreen() {
  const recipeId = useScreen((s) => s.recipeId);
  const routeServings = useScreen((s) => s.servings);
  const back = useScreen((s) => s.back);
  const go = useScreen((s) => s.go);
  const syncRoute = useScreen((s) => s.syncRoute);
  const addItem = useRuchi((s) => s.addItem);
  const prefs = useRuchi((s) => s.prefs);
  const inventory = useRuchi((s) => s.inventory);
  const inventoryIds = useMemo(() => inventory.map((i) => i.ingredientId), [inventory]);
  const savedRecipes = useHousehold((s) => s.savedRecipes);
  const toggleSavedRecipe = useHousehold((s) => s.toggleSavedRecipe);
  const addMealPlanEntry = useHousehold((s) => s.addMealPlanEntry);
  const saveGroceryList = useHousehold((s) => s.saveGroceryList);
  const openAsk = useAsk((s) => s.openAsk);
  const [detailFlash, setDetailFlash] = useState<string | null>(null);

  const recipe = recipeId ? getRecipe(recipeId) : undefined;
  const validRouteServings = (value?: number): People | null =>
    value != null && [1, 2, 3, 4, 6].includes(value) ? (value as People) : null;
  const [people, setPeople] = useState<People>(() => validRouteServings(routeServings) ?? 1);
  const [selectedOptional, setSelectedOptional] = useState<Set<string>>(
    () =>
      new Set(
        recipe?.ingredients.filter((ri) => ri.optional).map((ri) => ri.ingredientId) ?? [],
      ),
  );
  const [optionalRecipeId, setOptionalRecipeId] = useState(recipe?.id);

  // A different recipe starts with all optional add-ins selected, visibly,
  // and resets the portion to the route's portion (if one was carried back).
  // Adjusting state during render is the documented React pattern for a
  // prop/route change; an effect here would cascade an extra render.
  if (recipe && optionalRecipeId !== recipe.id) {
    setOptionalRecipeId(recipe.id);
    setSelectedOptional(
      new Set(
        recipe.ingredients.filter((ri) => ri.optional).map((ri) => ri.ingredientId),
      ),
    );
    setPeople(validRouteServings(routeServings) ?? 1);
  }

  // Keep the chosen portion in the current route entry so cooking → Back and
  // the allergy-review return restore the same serving count.
  const recipeKey = recipe?.id;
  useEffect(() => {
    if (!recipeKey) return;
    syncRoute({ servings: people });
  }, [recipeKey, people, syncRoute]);

  // Honest EXPLICIT_FOLLOWUP signal: the user viewed THIS dish (real id,
  // real moment — fire-and-forget, own-row scoped by RLS).
  useEffect(() => {
    if (recipe) void pushLastAction({ kind: "view_recipe", recipeId: recipe.id, at: Date.now() });
  }, [recipe]);

  const servings = people;
  const nutritionOptions = useMemo(
    () => ({ includedOptionalIds: [...selectedOptional] }),
    [selectedOptional],
  );
  const nutrition = useMemo(
    () => (recipe ? computeNutrition(recipe, servings, nutritionOptions) : null),
    [recipe, servings, nutritionOptions],
  );
  // Cost carries its own completeness: an unresolved line has no price, so the
  // total is a floor until every ingredient can be measured.
  const costBreakdown = useMemo(
    () => (recipe ? computeCostBreakdown(recipe, servings, nutritionOptions) : null),
    [recipe, servings, nutritionOptions],
  );
  const costPerServing = costBreakdown?.perServing ?? 0;
  const totalCost = costBreakdown?.total ?? 0;
  const costComplete = costBreakdown?.complete === true;
  // No saving is claimed from a partial cost: that would understate the meal.
  const save = recipe ? defensibleSavings(totalCost, recipe.deliveryCompare.cost, costComplete) : null;
  // The real reason a line is missing, taken from the resolver itself.
  const partialEvidence = useMemo(
    () => (recipe ? recipePartialEvidence(recipe, servings, nutritionOptions) : null),
    [recipe, servings, nutritionOptions],
  );
  const partialNotice = partialEstimateNotice(partialEvidence, { maxNames: 4 });

  const startCooking = () => {
    if (!recipe) return;
    // Safety: never start cooking a dish we cannot confirm is safe for this
    // user. The banner above explains why.
    if (unsafeReason) return;
    useRuchi.getState().setPrefs({ defaultServings: people });
    go("cooking", {
      recipeId: recipe.id,
      servings: people,
      optionalIds: [...selectedOptional],
    });
  };

  // YOU HAVE / YOU NEED / PANTRY breakdown. Cores first, owned optionals
  // alongside; pantry staples stay a footnote, never a checklist.
  const haveList = useMemo(() => {
    if (!recipe) return [];
    return recipe.ingredients
      .filter(
        (ri) =>
          !isAssumedPantry(ri.ingredientId) && inventoryIds.includes(ri.ingredientId),
      )
      .map((ri) => ({
        ri,
        ing: findIngredient(ri.ingredientId),
        qty: formatQuantity(ri, servings, findIngredient(ri.ingredientId), recipe.servings),
      }));
  }, [recipe, inventoryIds, servings]);

  const optionalChoices = useMemo(() => {
    if (!recipe) return [];
    return recipe.ingredients
      .filter((ri) => ri.optional && !isAssumedPantry(ri.ingredientId))
      .map((ri) => ({ ri, ing: findIngredient(ri.ingredientId) }));
  }, [recipe]);

  // Pantry staples are one footnote, but the footnote still carries the
  // amount. Water is stored in millilitres while the steps speak in cups, so
  // both measures are printed: a cook with a cup and a cook with a jug read
  // the same quantity. 1 cup = 240 ml, the one factor in household/units.
  const pantryUsed = useMemo(() => {
    if (!recipe) return [];
    const groups = new Map<string, { qty: number; unit: RecipeIngredient["unit"] }>();
    for (const ri of recipe.ingredients) {
      if (!isAssumedPantry(ri.ingredientId)) continue;
      const qty = scaledQuantity(ri, servings, recipe.servings);
      const prev = groups.get(ri.ingredientId);
      if (!prev) groups.set(ri.ingredientId, { qty, unit: ri.unit });
      else if (prev.unit === ri.unit) prev.qty += qty;
    }
    return [...groups.entries()].map(([ingredientId, g]) => {
      const name = findIngredient(ingredientId)?.name ?? ingredientId;
      const value = g.unit === "tsp" || g.unit === "tbsp" ? Math.round(g.qty * 4) / 4 : g.qty;
      const base = g.unit === "ml" ? toBase({ value: g.qty, unit: "ml" }) : null;
      const cups = base ? fromBase(base, "cup") : null;
      const cupValue = cups == null ? null : Math.round(cups * 100) / 100;
      const cupText =
        cupValue == null ? "" : ` (${cupValue} ${cupValue === 1 ? "cup" : "cups"})`;
      return `${name} ${formatNumber(value)} ${unitLabel(g.unit, value)}${cupText}`;
    });
  }, [recipe, servings]);

  // An inline suggestion from the SAME policy engine, only when the user's
  // preferences are confirmed and this dish conflicts with them.
  const blockedAlternative = useMemo(() => {
    if (!recipe) return null;
    if (evaluateCooking(recipe, prefs).allowed) return null;
    const state = allergyPreferenceState(prefs);
    if (state === "needs_review" || state === "unrecognized") return null;
    return filterForUser(RECIPES, prefs).allowed.find((r) => r.id !== recipe.id) ?? null;
  }, [recipe, prefs]);

  if (!recipe || !nutrition) {
    return (
      <div className="pt-8 lg:pt-12">
        <Card className="p-6">
          <p className="kicker">Recipe not found</p>
          <h1 className="mt-2 font-display text-[28px] font-semibold">
            We couldn&apos;t find that recipe.
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            The link may be incomplete, or the dish is not in this catalog.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="flame" onClick={back}>
              Back
            </Button>
            <Button variant="secondary" onClick={() => useScreen.getState().backToHome()}>
              Go to Home
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Per-nutrient availability: an unavailable value must never be read as 0.
  const proteinAvailable = isNutrientAvailable(nutrition.availability, "protein");
  const caloriesAvailable = isNutrientAvailable(nutrition.availability, "calories");
  // B0.5: recipe information is browsable while allergy preferences need
  // review, but cooking remains blocked and no personal safety claim is made.
  const cooking = evaluateCooking(recipe, prefs);
  const unsafeReason = cooking.reason;
  const allergyState = allergyPreferenceState(prefs);
  const needsReview = allergyState === "needs_review" || allergyState === "unrecognized";

  const proteinLine = !proteinAvailable
    ? "Protein unavailable — no ingredient in this dish has a measured protein value."
    : partialEvidence
      ? `~${nutrition.protein}g protein from the measured ingredients only.`
      : nutrition.protein >= 35
        ? `${nutrition.protein}g protein. Solid dinner. 💪`
        : nutrition.protein >= 20
          ? `${nutrition.protein}g protein. Good stuff.`
          : `${nutrition.protein}g protein — pair it with dal or curd for more.`;

  return (
    <div>
      {/* Back bar — quiet editorial chrome: a plain back link on the left,
          the dish's own classification on the right. */}
      <div className="mb-4 flex items-center justify-between gap-4 pt-4 lg:pt-8">
        <button
          onClick={back}
          className="group -my-2 inline-flex items-center gap-1.5 py-2 text-[13.5px] font-semibold text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft
            size={15}
            className="transition-transform duration-200 group-hover:-translate-x-0.5"
          />
          Back
        </button>
        <p className="kicker capitalize">
          {recipe.difficulty} <span aria-hidden className="mx-1 text-line-strong">/</span>{" "}
          {recipe.cuisine}
        </p>
      </div>

      {unsafeReason && (
        <div
          id="cook-blocked-reason"
          role="status"
          className="mb-5 rounded-2xl border border-gold/40 bg-gold-soft/70 px-4 py-3 text-[13px] font-medium leading-relaxed text-gold"
        >
          <p>
            {unsafeReason}
            {cooking.hiddenFromPersonalized
              ? " We've hidden this dish from your recommendations."
              : null}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {needsReview ? (
              <button
                type="button"
                onClick={() =>
                  go("profile", {
                    section: "allergies",
                    returnTo: {
                      screen: "meal",
                      recipeId: recipe.id,
                      servings: people,
                    },
                  })
                }
                className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-semibold text-cream"
              >
                Review allergy preferences
              </button>
            ) : blockedAlternative ? (
              <button
                type="button"
                onClick={() => go("meal", { recipeId: blockedAlternative.id })}
                className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-semibold text-cream"
              >
                Try {blockedAlternative.name} instead
              </button>
            ) : (
              <button
                type="button"
                onClick={() => go("discover")}
                className="min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-semibold text-cream"
              >
                Browse dishes that fit your preferences
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Editorial hero — image settles first, text follows ── */}
      <div className="lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-14">
        <motion.div {...heroReveal.image}>
          <FoodVisual
            recipe={recipe}
            showLabel
            priority
            emojiClassName="text-7xl sm:text-8xl lg:text-9xl"
            sizes="(max-width: 1024px) 100vw, 640px"
            className="aspect-[4/3] w-full rounded-[2rem]"
          />
        </motion.div>

        <motion.div {...heroReveal.title} className="mt-7 lg:mt-0">
          <p className="kicker">{recipe.category}</p>
          <h1 className="mt-2 font-display text-display-xl font-semibold text-balance">
            {recipe.name}
          </h1>
          {recipe.teluguName && (
            <p className="mt-2 font-display text-[16px] italic text-muted">{recipe.teluguName}</p>
          )}
          <p className="lede mt-4 max-w-md">{recipe.description}</p>

          {(recipe.prepMin !== undefined || recipe.cookMin !== undefined || recipe.restMin !== undefined) && (
            <p className="mt-3 text-[12.5px] font-medium text-muted">
              {recipe.prepMin !== undefined && `Prep ${recipe.prepMin} min`}
              {recipe.cookMin !== undefined && ` · Cook ${recipe.cookMin} min`}
              {recipe.restMin ? ` · Rest ${recipe.restMin} min` : ""}
              {` · Total ${recipe.timeMin} min`}
            </p>
          )}

          {/* Metadata line — typographic, not pills */}
          <MetaLine
            size="lg"
            className="mt-5"
            items={[
              `${recipe.timeMin} min`,
              proteinAvailable
                ? `${partialEvidence ? "~" : ""}${nutrition.protein}g protein`
                : "protein unavailable",
              `₹${costPerServing} / serving`,
              recipe.diet === "veg" ? "Vegetarian" : recipe.diet === "egg" ? "Egg" : "Non-veg",
            ]}
          />

          <div className="mt-7 hidden lg:block">
            <SpringButton>
              <Button
                variant="flame"
                size="lg"
                className="w-full sm:w-auto"
                onClick={startCooking}
                disabled={!!unsafeReason}
                aria-disabled={!!unsafeReason}
                aria-describedby={unsafeReason ? "cook-blocked-reason" : undefined}
              >
                <ShimmerSweep />
                <ChefHat size={18} />
                <span className="relative">Start cooking</span>
              </Button>
            </SpringButton>
          </div>
        </motion.div>
      </div>

      {/* ── Nutrition band ───────────────────────────────── */}
      <Card className="mt-9 p-5 lg:mt-10">
        <div className="grid grid-cols-4 gap-3">
          <Stat
            value={
              proteinAvailable ? (
                <>
                  {partialEvidence ? "~" : null}
                  <NumberFlow value={nutrition.protein} suffix="g" />
                </>
              ) : (
                <span className="text-[13px] font-semibold leading-tight">Unavailable</span>
              )
            }
            label="protein"
            tone="protein"
          />
          <Stat
            value={caloriesAvailable ? <NumberFlow value={nutrition.calories} /> : "—"}
            label="kcal"
          />
          <Stat value={`${recipe.timeMin}m`} label="time" tone="time" />
          <Stat
            value={<NumberFlow value={costPerServing} prefix="₹" />}
            label="/ serving"
            tone="savings"
          />
        </div>
        <p className="mt-4 border-t border-line pt-3.5 text-[13px] leading-relaxed text-muted">
          {proteinLine} Nutrition is an estimate, not a lab report.
        </p>
        {partialNotice && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-gold-soft/70 px-3 py-2 text-[12px] font-medium leading-relaxed text-gold"
          >
            {partialNotice} The protein and calorie numbers cover only the
            measured ingredients.
          </p>
        )}
      </Card>

      {/* ── Servings scaler ──────────────────────────────── */}
      <div className="mt-10">
        <SectionTitle>Servings</SectionTitle>
        <div className="flex items-center gap-1.5 rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
          {PEOPLE_OPTIONS.map((p) => (
            <button
              key={p}
              onClick={() => setPeople(p)}
              aria-pressed={people === p}
              className="relative h-11 flex-1 rounded-xl text-[15px] font-semibold transition-colors duration-150"
            >
              {people === p && (
                <motion.span
                  layoutId="servings-thumb"
                  className="absolute inset-0 rounded-xl bg-ink shadow-soft"
                  transition={{ type: "spring", damping: 30, stiffness: 350 }}
                />
              )}
              <span
                className={`relative transition-colors duration-150 ${
                  people === p ? "text-cream" : "text-ink"
                }`}
              >
                {p}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-muted">
          Quantities and estimated nutrition update instantly. No math for you. Recipe basis: {recipe.servings}{" "}
          {recipe.servings === 1 ? "serving" : "servings"}
          {recipe.yield
            ? ` · Estimated yield: ${recipe.yield.amount} ${recipe.yield.unit}${
                recipe.yield.label ? ` — ${recipe.yield.label}` : ""
              }`
            : ""}
          .
        </p>
        {servings > 2 && recipe.ingredients.some((ri) => !ri.scalable) && (
          <p className="mt-1 text-[12px] text-muted">
            Oil and seasonings are capped at 1.5× for larger batches, so per-serving values can
            differ slightly.
          </p>
        )}
      </div>

      {/* ── The dish, assembled (decorative retelling of the same data) ── */}
      <RecipeStory
        recipe={recipe}
        protein={nutrition.protein}
        proteinAvailable={proteinAvailable}
        costPerServing={costPerServing}
      />

      {/* ── Ingredients — YOU HAVE / YOU NEED / PANTRY ────────── */}
      {/* The signature cookability pattern: three quiet groups instead of
          one long list. The user sees ownership at a glance — what they
          have, what's genuinely missing, what RUCHI assumes. */}
      <div id="ingredients" className="mt-10 scroll-mt-24">
        <SectionTitle
          right={
            <span className="text-[12px] font-medium text-muted">
              exact amounts · {servings} {servings === 1 ? "person" : "people"}
            </span>
          }
        >
          Ingredients
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {/* YOU HAVE — cores owned first, then owned optionals */}
 {haveList.length > 0 && (
            <Card className="p-4 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sage">
                You have
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {haveList.map(({ ri, ing, qty }) => (
                  <li key={ri.ingredientId} className="flex items-center justify-between gap-3 text-[14.5px]">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span aria-hidden className="text-sage">✓</span>
                      <span className="truncate">{ing?.name ?? ri.ingredientId}</span>
                      {ri.optional && (
                        <span className="text-[11px] font-medium text-muted">optional</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[14px] font-bold text-flame-deep">{qty}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* YOU NEED — missing cores with the same scaled quantities used
              by nutrition and cost. */}
          <MissingIngredientList
            recipe={recipe}
            inventoryIds={inventoryIds}
            servings={servings}
            onAdd={addItem}
            prefs={prefs}
          />

          {/* OPTIONAL — visibly included or skipped, never a silent add-in */}
          {optionalChoices.length > 0 && (
            <Card className="p-4 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                Optional — choose what you&apos;re using
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {optionalChoices.map(({ ri, ing }) => {
                  const included = selectedOptional.has(ri.ingredientId);
                  const owned = inventoryIds.includes(ri.ingredientId);
                  return (
                    <li key={ri.ingredientId}>
                      <button
                        type="button"
                        aria-pressed={included}
                        onClick={() =>
                          setSelectedOptional((prev) => {
                            const next = new Set(prev);
                            if (next.has(ri.ingredientId)) next.delete(ri.ingredientId);
                            else next.add(ri.ingredientId);
                            return next;
                          })
                        }
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors ${
                          included ? "bg-cream text-ink" : "text-muted hover:bg-cream/70"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 font-semibold">
                          <span aria-hidden className={included ? "text-sage" : "text-muted"}>
                            {included ? "✓" : "○"}
                          </span>
                          <span className="truncate">{ing?.name ?? ri.ingredientId}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-medium text-muted">
                          {included ? "Included" : "Skipped"}
                          {owned ? " · you have it" : " · not in kitchen"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-[12px] text-muted">
                Nutrition and cost update with your choices. Skip freely — the dish works without them.
              </p>
            </Card>
          )}
        </div>

        {/* PANTRY — the assumed staples, one quiet footnote line */}
        {pantryUsed.length > 0 && (
          <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink-soft">You usually have:</span>{" "}
            {pantryUsed.join(", ")} — assumed in every RUCHI recipe.
            {pantryUsed.some((line) => /\d(\.\d+)? cups?\)/.test(line))
              ? " Water is listed in millilitres and cups; 1 cup is 240 ml."
              : ""}
          </p>
        )}
      </div>

      {/* ── The delivery math ────────────────────────────── */}
      <div className="mt-9">
        <SectionTitle>The delivery math</SectionTitle>
        <Card className="warm-glow p-5 sm:p-6">
          <p className="text-[15.5px] leading-relaxed">
            You almost ordered {recipe.deliveryCompare.name.toLowerCase()} for{" "}
            <span className="font-bold">₹{recipe.deliveryCompare.cost}</span>.
            <br />
            {costComplete ? (
              <>
                This meal: about <span className="font-bold text-flame-deep">₹{costPerServing}</span>{" "}
                per person, <span className="font-bold text-flame-deep">₹{totalCost}</span> for the
                whole batch.
              </>
            ) : (
              <>
                This meal: at least <span className="font-bold text-flame-deep">₹{costPerServing}</span>{" "}
                per person, at least <span className="font-bold text-flame-deep">₹{totalCost}</span>{" "}
                for the whole batch — a few ingredients have no price on record yet.
              </>
            )}
          </p>
          {save !== null && (
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-gold-soft px-4 py-3.5">
              <span className="text-[14px] font-semibold text-gold">Potential saving</span>
              <span className="font-display text-[24px] font-semibold text-gold">
                <NumberFlow value={save} prefix="₹" />
              </span>
            </div>
          )}
          <p className="mt-2.5 text-[12px] text-muted">
            {costComplete
              ? "Saving compares the whole batch with the whole delivered order. Cost estimated from typical metro India ingredient prices. Estimates, not invoices."
              : "No saving is claimed here: with unpriced ingredients the comparison would overstate what you save. Cost covers only what we can measure and price. Estimates, not invoices."}
          </p>
        </Card>
      </div>

      {/* ── Inspiration & references — discreet, expandable ─ */}
      {(recipe.sourceUrl || recipe.adaptationNote || recipe.sourceCreator) && (
        <details className="group mt-9 rounded-2xl border border-line bg-surface px-4 py-3.5">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 text-[13.5px] font-semibold text-ink">
            <span>
              Recipe inspiration &amp; references
              {recipe.testStatus === "estimated" && (
                <span className="ml-2 font-medium text-muted">· estimated</span>
              )}
            </span>
            <span aria-hidden className="text-[18px] leading-none text-muted transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            {recipe.sourceUrl && (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-line bg-cream/60 px-4 py-2.5 text-[13px] font-semibold text-ink hover:border-line-strong"
              >
                Watch recipe video ↗
              </a>
            )}
            {recipe.sourceCreator && (
              <p className="text-[13px] text-muted">
                Original recipe credit: {recipe.sourceCreator}. This two-serving version is an adaptation by RUCHI, not an independently invented recipe.
              </p>
            )}
            {recipe.adaptationNote && (
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">
                  RUCHI adaptation for two
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink">
                  {recipe.adaptationNote}
                </p>
              </div>
            )}
            <p className="text-[12px] text-muted">
              {recipe.testStatus === "tested"
                ? "Cooked and checked in the RUCHI test kitchen."
                : "Estimated recipe. RUCHI has not physically cooked this exact version. Cooking times are guides, not tested results."}
            </p>
          </div>
        </details>
      )}

      {/* ── Before you start ─────────────────────────────── */}
      <div className="mt-9">
        <SectionTitle>Before you start</SectionTitle>
        <Card className="p-5 sm:p-6">
          <ul className="space-y-2.5">
            {recipe.beginnerTips.map((tip) => (
              <li key={tip} className="flex gap-2.5 text-[14.5px] leading-relaxed">
                <Sparkles size={15} className="mt-0.5 shrink-0 text-flame" aria-hidden />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
          {recipe.equipment.length > 0 && (
            <p className="mt-4 border-t border-line pt-3.5 text-[13px] text-muted">
              You&apos;ll need: {recipe.equipment.map((e) => e.replace("_", " ")).join(", ")}.
            </p>
          )}
        </Card>
      </div>

      {/* Ordering empathy footer — no invented delivery times or prices */}
      <p className="mb-4 mt-8 text-center text-[13px] leading-relaxed text-muted">
        <ShoppingBag size={12} className="mr-1 inline" />
        {recipe.timeMin <= 15
          ? `${recipe.timeMin} minutes from your own kitchen. Ordering can wait.`
          : "Ordering is fine. Cooking this is faster than you think — and you'll learn it once."}
      </p>

      {/* ── Real actions: save, plan, shop, ask ──────────── */}
      {recipe && (
        <div className="mt-6 rounded-3xl border border-line bg-surface p-3 shadow-soft">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <ActionPill
              active={savedRecipes.includes(recipe.id)}
              onClick={() => {
                toggleSavedRecipe(recipe.id);
                setDetailFlash(
                  savedRecipes.includes(recipe.id) ? "Removed from saved." : "Saved to your cookbook.",
                );
              }}
              icon={savedRecipes.includes(recipe.id) ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
              label={savedRecipes.includes(recipe.id) ? "Saved" : "Save recipe"}
            />
            <ActionPill
              onClick={() => {
                addMealPlanEntry({
                  date: localDateKey(),
                  slot: "dinner",
                  kind: "recipe",
                  recipeId: recipe.id,
                  label: recipe.name,
                  servings,
                  guests: 0,
                });
                setDetailFlash("Added to today's dinner.");
              }}
              icon={<CalendarPlus size={15} />}
              label="Add to plan"
            />
            <ActionPill
              onClick={() => {
                const missing = recipe.ingredients
                  .filter(
                    (ri) =>
                      !ri.optional &&
                      !isAssumedPantry(ri.ingredientId) &&
                      !inventoryIds.includes(ri.ingredientId),
                  )
                  .map((ri) => {
                    const ing = findIngredient(ri.ingredientId);
                    return {
                      id: ri.ingredientId,
                      ingredientId: ri.ingredientId,
                      name: ing?.name ?? ri.ingredientId,
                      quantity: scaledQuantity(ri, servings, recipe.servings),
                      unit: groceryUnitFor(ri.unit),
                    };
                  });
                if (missing.length === 0) {
                  setDetailFlash("Nothing missing — you can cook this now.");
                  return;
                }
                saveGroceryList({
                  name: `Missing for ${recipe.name}`,
                  mode: "plan",
                  items: missing,
                  totalPaise: null,
                  people: servings,
                });
                setDetailFlash("Missing ingredients saved to a grocery list.");
              }}
              icon={<ShoppingBag size={15} />}
              label="Add groceries"
            />
            <ActionPill
              onClick={() => openAsk(`${recipe.name} — how do I cook it well?`)}
              icon={<Sparkles size={15} />}
              label="Ask RUCHI"
            />
          </div>
          <p role="status" className="min-h-[16px] pt-1.5 text-center text-[11.5px] font-semibold text-sage">
            {detailFlash ?? ""}
          </p>
        </div>
      )}

      {/* ── Sticky Start Cooking (mobile) ────────────────── */}
      <div className="sticky bottom-0 z-30 mt-6 -mx-4 border-t border-line bg-cream/95 px-4 pb-[calc(8px+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <Button
          variant="flame"
          size="lg"
          className="w-full py-4 shadow-cta disabled:bg-flame-soft disabled:text-flame-text disabled:opacity-100 disabled:shadow-none"
          onClick={startCooking}
          disabled={!!unsafeReason}
          aria-disabled={!!unsafeReason}
          aria-describedby={unsafeReason ? "cook-blocked-reason" : undefined}
        >
          <ShimmerSweep />
          <ChefHat size={18} />
          <span className="relative">Start cooking</span>
        </Button>
        <p className="mt-2 text-center text-[12px] text-muted">
          <Flame size={11} className="mr-1 inline" />
          Step-by-step guidance, one instruction at a time.
        </p>
      </div>
    </div>
  );
}
