"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ChefHat, Flame, ShoppingBag, Sparkles } from "lucide-react";
import { Button, Card, MetaLine, NumberFlow, SectionTitle, ShimmerSweep, Stat } from "@/components/ui";
import { SpringButton } from "@/components/motion";
import { heroReveal } from "@/lib/motion";
import { pushLastAction } from "@/lib/auth/supabase-data";
import { FoodVisual } from "@/components/FoodVisual";
import { RecipeStory } from "@/components/RecipeStory";
import { useScreen } from "@/lib/store/screens";
import { useRuchi } from "@/lib/store";
import { getRecipe } from "@/lib/data/recipes";
import { findIngredient, isAssumedPantry } from "@/lib/data/ingredients";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import { formatQuantity } from "@/lib/engine/units";
import type { People } from "@/lib/types";

const PEOPLE_OPTIONS: People[] = [1, 2, 3, 4];

export default function MealDetailScreen() {
  const recipeId = useScreen((s) => s.recipeId);
  const back = useScreen((s) => s.back);
  const go = useScreen((s) => s.go);
  const addItem = useRuchi((s) => s.addItem);
  const inventory = useRuchi((s) => s.inventory);
  const inventoryIds = useMemo(() => inventory.map((i) => i.ingredientId), [inventory]);

  const [people, setPeople] = useState<People>(1);

  const recipe = recipeId ? getRecipe(recipeId) : undefined;

  useEffect(() => {
    if (!recipe) back();
  }, [recipe, back]);

  // Honest EXPLICIT_FOLLOWUP signal: the user viewed THIS dish (real id,
  // real moment — fire-and-forget, own-row scoped by RLS).
  useEffect(() => {
    if (recipe) void pushLastAction({ kind: "view_recipe", recipeId: recipe.id, at: Date.now() });
  }, [recipe]);

  const servings = people;
  const nutrition = useMemo(
    () => (recipe ? computeNutrition(recipe, servings) : null),
    [recipe, servings],
  );
  const costPerServing = recipe ? computeCostPerServing(recipe, servings) : 0;
  const save = recipe ? Math.max(0, recipe.deliveryCompare.cost - costPerServing) : 0;

  const missing = useMemo(() => {
    if (!recipe) return [];
    return recipe.ingredients
      .filter(
        (ri) =>
          !ri.optional &&
          !isAssumedPantry(ri.ingredientId) &&
          !inventoryIds.includes(ri.ingredientId),
      )
      .map((ri) => ri.ingredientId);
  }, [recipe, inventoryIds]);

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
        qty: formatQuantity(ri, servings, findIngredient(ri.ingredientId)),
      }));
  }, [recipe, inventoryIds, servings]);

  const optionalNotOwned = useMemo(() => {
    if (!recipe) return [];
    return recipe.ingredients
      .filter(
        (ri) =>
          ri.optional &&
          !isAssumedPantry(ri.ingredientId) &&
          !inventoryIds.includes(ri.ingredientId),
      )
      .map((ri) => ({ ri, ing: findIngredient(ri.ingredientId) }));
  }, [recipe, inventoryIds]);

  const pantryUsed = useMemo(() => {
    if (!recipe) return [];
    return recipe.ingredients
      .filter((ri) => isAssumedPantry(ri.ingredientId))
      .map((ri) => findIngredient(ri.ingredientId)?.name ?? ri.ingredientId);
  }, [recipe]);

  if (!recipe || !nutrition) return null;

  const proteinLine =
    nutrition.protein >= 35
      ? `${nutrition.protein}g protein. Solid dinner. 💪`
      : nutrition.protein >= 20
        ? `${nutrition.protein}g protein. Good stuff.`
        : `${nutrition.protein}g protein — pair it with dal or curd for more.`;

  return (
    <div className="pb-8 lg:pb-16">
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

      {/* ── Editorial hero — image settles first, text follows ── */}
      <div className="lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-14">
        <motion.div {...heroReveal.image}>
          <FoodVisual
            recipe={recipe}
            emojiClassName="text-7xl sm:text-8xl lg:text-9xl"
            className="aspect-[4/3] w-full rounded-[2rem] sm:aspect-[16/9] lg:aspect-[4/3]"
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

          {/* Metadata line — typographic, not pills */}
          <MetaLine
            size="lg"
            className="mt-5"
            items={[
              `${recipe.timeMin} min`,
              `${nutrition.protein}g protein`,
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
                onClick={() => {
                  useRuchi.getState().setPrefs({ defaultServings: people });
                  go("cooking", { recipeId: recipe.id });
                }}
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
            value={<NumberFlow value={nutrition.protein} suffix="g" />}
            label="protein"
            tone="protein"
          />
          <Stat value={<NumberFlow value={nutrition.calories} />} label="kcal" />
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
                {p === 4 ? "4+" : p}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-muted">
          Quantities and nutrition update instantly. No math for you.
        </p>
      </div>

      {/* ── The dish, assembled (decorative retelling of the same data) ── */}
      <RecipeStory recipe={recipe} protein={nutrition.protein} costPerServing={costPerServing} />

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

          {/* YOU NEED — genuinely missing cores, honest, with add + swap */}
          {missing.length > 0 && (
            <Card className="border-dashed p-4 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-flame-deep">
                {missing.length === 1 ? "Missing 1 ingredient" : `Missing ${missing.length} ingredients`}
              </p>
              <ul className="mt-2.5 space-y-2">
                {missing.map((mid) => {
                  const sub = recipe.substitutions.find((s) => s.missingId === mid);
                  const name = findIngredient(mid)?.name ?? mid;
                  const swapOwned = sub?.useId ? inventoryIds.includes(sub.useId) : false;
                  const swapName = sub?.useId ? findIngredient(sub.useId)?.name : undefined;
                  return (
                    <li key={mid} className="text-[13.5px] leading-relaxed">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{name}</span>
                        <button
                          onClick={() => addItem(mid)}
                          className="rounded-full bg-ink/[0.055] px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-ink/10"
                        >
                          + I have it
                        </button>
                      </span>
                      {swapOwned && swapName && sub ? (
                        <span className="text-muted">
                          You have <span className="font-semibold text-sage">{swapName.toLowerCase()}</span> — {sub.message}
                        </span>
                      ) : (
                        sub?.message && <span className="text-muted">{sub.message}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          {/* OPTIONAL — nice-to-have; never a blocker (never in YOU NEED) */}
          {optionalNotOwned.length > 0 && (
            <Card className="p-4 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                Optional — nice to have
              </p>
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {optionalNotOwned.map(({ ri, ing }) => (
                  <li
                    key={ri.ingredientId}
                    className="rounded-full border border-line bg-cream px-3 py-1.5 text-[12.5px] font-medium text-ink-soft"
                  >
                    ○ {ing?.name ?? ri.ingredientId}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[12px] text-muted">Skip freely — the dish works without them.</p>
            </Card>
          )}
        </div>

        {/* PANTRY — the assumed staples, one quiet footnote line */}
        {pantryUsed.length > 0 && (
          <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink-soft">You usually have:</span>{" "}
            {pantryUsed.join(", ")} — assumed in every RUCHI recipe.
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
            This meal: about <span className="font-bold text-flame-deep">₹{costPerServing}</span> per
            person.
          </p>
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-gold-soft px-4 py-3.5">
            <span className="text-[14px] font-semibold text-gold">Potential saving</span>
            <span className="font-display text-[24px] font-semibold text-gold">
              <NumberFlow value={save} prefix="₹" />
            </span>
          </div>
          <p className="mt-2.5 text-[12px] text-muted">
            Cost estimated from typical metro India ingredient prices. Estimates, not invoices.
          </p>
        </Card>
      </div>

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

      {/* ── Sticky Start Cooking (mobile) ────────────────── */}
      <div className="sticky bottom-4 z-30 mt-6 lg:hidden">
        <Button
          variant="flame"
          size="lg"
          className="w-full py-4 shadow-cta"
          onClick={() => {
            useRuchi.getState().setPrefs({ defaultServings: people });
            go("cooking", { recipeId: recipe.id });
          }}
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
