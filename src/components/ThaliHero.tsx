"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — the rotating thali
// ─────────────────────────────────────────────────────────────
// A top-down Indian table that turns. The interaction is the product:
// the plate you bring to the front is the dish RUCHI is recommending,
// and every number in the panel beside it is computed from that recipe.
//
// Inputs:
//   drag / swipe   — pointer events, with momentum and snap
//   ‹ › buttons    — one dish at a time
//   keyboard       — ← → on the table, or tab to any dish button
//   list           — "All dishes" grid, always available
//   reduced motion — no rotation; the list becomes the primary control
//
// Nothing here is decorative: choosing a dish updates the ingredients
// you have, what is missing, the estimate and all four actions.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CalendarPlus,
  ChefHat,
  Clock,
  Flame,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { THALI_DISHES } from "@/lib/data/thali";
import { INGREDIENTS, isAssumedPantry } from "@/lib/data/ingredients";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import { useRuchi } from "@/lib/store";
import { useHousehold, localDateKey } from "@/lib/store/household";
import { useScreen } from "@/lib/store/screens";
import { useAsk } from "@/lib/store/ask";
import { Button } from "@/components/ui";
import { browseCatalog } from "@/lib/food/recommendation-policy";
import type { Recipe } from "@/lib/types";

const INGREDIENT_NAMES = new Map(INGREDIENTS.map((i) => [i.id, i.name]));

function ingredientNames(recipe: Recipe, present: Set<string>) {
  const core = recipe.ingredients.filter(
    (i) => !i.optional && !isAssumedPantry(i.ingredientId),
  );
  const available: string[] = [];
  const missing: string[] = [];
  for (const line of core) {
    const name = INGREDIENT_NAMES.get(line.ingredientId) ?? line.ingredientId;
    if (present.has(line.ingredientId)) available.push(name);
    else missing.push(name);
  }
  return { available, missing, coreCount: core.length };
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function shortestDelta(next: number, current: number): number {
  return ((next - current + 540) % 360) - 180;
}

export function ThaliHero() {
  const inventory = useRuchi((s) => s.inventory);
  const prefs = useRuchi((s) => s.prefs);
  const go = useScreen((s) => s.go);
  const openAsk = useAsk((s) => s.openAsk);
  const savedRecipes = useHousehold((s) => s.savedRecipes);
  const toggleSavedRecipe = useHousehold((s) => s.toggleSavedRecipe);
  const addMealPlanEntry = useHousehold((s) => s.addMealPlanEntry);
  const reduce = useReducedMotion();

  // The thali makes ingredient claims about the user's kitchen, so it follows
  // the same diet/allergy policy as every other suggestion surface.
  const dishes = useMemo(() => {
    const allowed = new Set(
      browseCatalog(THALI_DISHES.map((d) => d.recipe), prefs).map((r) => r.id),
    );
    return THALI_DISHES.filter((d) => allowed.has(d.recipeId));
  }, [prefs]);
  const step = 360 / Math.max(1, dishes.length);

  const [rotation, setRotation] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const rotationRef = useRef(0);
  const dragRef = useRef<{ angle: number; time: number; velocity: number } | null>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  const activeIndex = dishes.length === 0 ? 0 : mod(Math.round(-rotation / step), dishes.length);
  const dish = dishes[activeIndex];

  const present = useMemo(
    () => new Set(inventory.map((i) => i.ingredientId)),
    [inventory],
  );

  const facts = useMemo(() => {
    if (!dish) return null;
    const nutrition = computeNutrition(dish.recipe, 1);
    return {
      cost: computeCostPerServing(dish.recipe, 1),
      protein: nutrition.protein,
      proteinAvailable: nutrition.availability?.protein !== "unavailable",
      kcal: nutrition.calories,
      kcalAvailable: nutrition.availability?.calories !== "unavailable",
      ...ingredientNames(dish.recipe, present),
    };
  }, [dish, present]);

  const snapTo = useCallback(
    (rawRotation: number, animate = true) => {
      const nearest = Math.round(rawRotation / step) * step;
      rotationRef.current = nearest;
      if (snapTimer.current) clearTimeout(snapTimer.current);
      if (animate && !reduce) {
        setSnapping(true);
        setRotation(nearest);
        snapTimer.current = setTimeout(() => setSnapping(false), 420);
      } else {
        setSnapping(false);
        setRotation(nearest);
      }
    },
    [reduce, step],
  );

  const stepBy = useCallback(
    (direction: 1 | -1) => {
      const currentIndex = mod(Math.round(-rotationRef.current / step), dishes.length);
      const nextIndex = mod(currentIndex + direction, dishes.length);
      const currentBase = -currentIndex * step;
      const nextBase = currentBase + shortestDelta(-nextIndex * step, currentBase);
      snapTo(nextBase, true);
    },
    [dishes.length, snapTo, step],
  );

  // Clean up timers on unmount.
  useEffect(
    () => () => {
      if (snapTimer.current) clearTimeout(snapTimer.current);
    },
    [],
  );

  if (!dish || !facts) return null;

  const saved = savedRecipes.includes(dish.recipeId);
  const servings = prefs.defaultServings;
  const prepMin = dish.recipe.prepMin ?? Math.max(5, Math.round(dish.recipe.timeMin * 0.35));
  const cookMin = dish.recipe.cookMin ?? Math.max(1, dish.recipe.timeMin - prepMin);

  const angleAt = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = tableRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(event.clientY - cy, event.clientX - cx) * 180) / Math.PI;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduce) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (snapTimer.current) clearTimeout(snapTimer.current);
    setSnapping(false);
    setDragging(true);
    dragRef.current = { angle: angleAt(event), time: performance.now(), velocity: 0 };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const angle = angleAt(event);
    const delta = shortestDelta(angle, dragRef.current.angle);
    const now = performance.now();
    const dt = Math.max(1, now - dragRef.current.time);
    dragRef.current = {
      angle,
      time: now,
      // deg per ms, smoothed slightly so a single jittery frame cannot
      // throw the table.
      velocity: dragRef.current.velocity * 0.6 + (delta / dt) * 0.4,
    };
    rotationRef.current += delta;
    setRotation(rotationRef.current);
  };

  const onPointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    const velocity = dragRef.current?.velocity ?? 0;
    dragRef.current = null;
    // Small flick → project a little, then snap to the nearest dish.
    const projected = rotationRef.current + velocity * 140;
    snapTo(projected, true);
  };

  const choose = (index: number) => {
    const nextIndex = mod(index, dishes.length);
    const currentBase = Math.round(rotationRef.current / step) * step;
    const nextBase = currentBase + shortestDelta(-nextIndex * step, currentBase);
    snapTo(nextBase, true);
  };

  const addToPlan = () => {
    addMealPlanEntry({
      date: localDateKey(),
      slot: "dinner",
      kind: "recipe",
      recipeId: dish.recipeId,
      label: dish.recipe.name,
      servings,
      guests: 0,
    });
    setFeedback("Added to today's dinner");
    setTimeout(() => setFeedback(null), 2600);
  };

  return (
    <section aria-label="Rotating thali — pick a dish" className="w-full">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="kicker">Today&apos;s table</p>
          <h2 className="mt-1.5 font-display text-[24px] font-semibold leading-tight text-ink sm:text-[28px]">
            Turn the thali. Pick dinner.
          </h2>
        </div>
        <div className="hidden items-center gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => stepBy(-1)}
            aria-label="Previous dish"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-soft transition-all hover:border-line-strong hover:shadow-lifted active:scale-95"
          >
            <ArrowLeft size={17} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => stepBy(1)}
            aria-label="Next dish"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-soft transition-all hover:border-line-strong hover:shadow-lifted active:scale-95"
          >
            <ArrowRight size={17} aria-hidden />
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:items-start xl:gap-6">
        <div className="min-w-0">
          {/* One square frame holds the whole plate. The frame is cream so
              the table reads as a serving object, not a floating disc. */}
          <div className="mx-auto w-[min(88vw,380px)] rounded-[2rem] border border-line bg-surface p-2.5 shadow-card xl:w-full xl:max-w-[440px]">
      <div
        ref={tableRef}
        role="group"
        aria-roledescription="carousel"
        aria-label="Indian thali table"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            stepBy(-1);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            stepBy(1);
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`thali-table relative aspect-square w-full touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-flame focus-visible:ring-offset-4 focus-visible:ring-offset-cream ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{
          // Warm lacquered wood: one base, one light pool, a thin rim.
          background:
            "radial-gradient(120% 120% at 32% 18%, #6b4326 0%, #4a2c19 55%, #341d11 100%)",
          boxShadow:
            "0 30px 70px -30px rgb(44 27 18 / 0.65), inset 0 0 0 1px rgb(255 240 214 / 0.10), inset 0 2px 18px rgb(255 255 255 / 0.06)",
        }}
      >
        {/* Rim + linen runner: static, so the table reads as a real object
            even while the dishes turn. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-[7%] rounded-full"
          style={{
            background:
              "radial-gradient(circle at 38% 26%, #f6ead6 0%, #e9d5b8 58%, #d8bd98 100%)",
            boxShadow:
              "inset 0 0 0 1px rgb(66 39 25 / 0.18), inset 0 10px 28px rgb(66 39 25 / 0.14), 0 2px 2px rgb(255 255 255 / 0.18)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-[13%] rounded-full opacity-70"
          style={{
            background:
              "repeating-radial-gradient(circle at 50% 50%, transparent 0 22px, rgb(66 39 25 / 0.04) 22px 23px)",
          }}
        />

        {/* The turning layer */}
        <div
          className="absolute inset-0"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: snapping && !dragging ? "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
            willChange: "transform",
          }}
        >
          {dishes.map((item, index) => {
            const angle = index * step + 180;
            const active = index === activeIndex;
            return (
              <div
                key={item.recipeId}
                className="absolute left-1/2 top-1/2"
                style={{
                  transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(calc(-1 * var(--thali-radius))) rotate(${-angle}deg)`,
                  // Counter-rotate so plates stay upright as the table turns.
                  // The wrapper's rotation is inherited, so we apply the
                  // negative of the table's own rotation here too.
                  // (Set below via the inner style.)
                }}
              >
                <button
                  type="button"
                  onClick={() => choose(index)}
                  aria-label={`${item.recipe.name} — ${item.short}`}
                  aria-pressed={active}
                  className="group relative block rounded-full outline-none transition-transform duration-300 focus-visible:ring-2 focus-visible:ring-flame focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
                  style={{
                    width: "var(--thali-plate)",
                    height: "var(--thali-plate)",
                    // Stay upright while the table turns; the selected plate
                    // sits a touch proud of the rest.
                    transform: `rotate(${-rotation}deg) scale(${active ? 1.08 : 1})`,
                  }}
                >
                  <span
                    className="absolute inset-0 rounded-full"
                    style={{
                      background: "linear-gradient(150deg, #fffdf8, #efe0cb)",
                      boxShadow: active
                        ? "0 10px 24px -8px rgb(44 27 18 / 0.55), 0 0 0 2px var(--color-gold), 0 0 0 6px rgb(217 154 43 / 0.18)"
                        : "0 8px 18px -8px rgb(44 27 18 / 0.5), 0 0 0 1px rgb(66 39 25 / 0.12)",
                    }}
                  />
                  <span className="absolute inset-[6%] overflow-hidden rounded-full">
                    <Image
                      src={item.image.src}
                      alt=""
                      fill
                      sizes="96px"
                      loading="eager"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Centre — the lazy-susan boss. Kept quiet: the dishes are the
            content, the centre only explains the gesture. */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 flex h-[30%] w-[30%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-ink/90 text-center text-cream shadow-lifted">
          <span className="font-display text-[13px] font-semibold tracking-[0.18em]">RUCHI</span>
          <span aria-hidden className="my-1 h-px w-6 bg-cream/30" />
          <span className="px-2 text-[8.5px] font-semibold uppercase leading-tight tracking-[0.1em] text-cream/70">
            {reduce ? "Use ← →" : dragging ? "Release to settle" : "Drag to turn"}
          </span>
        </div>
      </div>
          </div>

      <div className="mt-4 flex items-center justify-between gap-3 sm:hidden">
        <button
          type="button"
          onClick={() => stepBy(-1)}
          aria-label="Previous dish"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-soft"
        >
          <ArrowLeft size={17} aria-hidden />
        </button>
        <p className="text-[12px] font-semibold text-muted" aria-live="polite">
          {activeIndex + 1} of {dishes.length} · {dish.recipe.name}
        </p>
        <button
          type="button"
          onClick={() => stepBy(1)}
          aria-label="Next dish"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-soft"
        >
          <ArrowRight size={17} aria-hidden />
        </button>
        </div>
        </div>

      {/* The selected dish — every field synchronised with the table. The
          photograph sits above the copy at every width, so the plate and the
          chosen dish read as one decision. */}
      <article
        aria-live="polite"
        className="relative overflow-hidden rounded-3xl border border-line bg-surface shadow-card"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden">
          <Image
            src={dish.image.src}
            alt={dish.image.alt}
            fill
            sizes="(max-width: 1024px) 100vw, 520px"
            quality={88}
            className="object-cover"
            priority={activeIndex === 0}
          />
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                {dish.short}
              </p>
              <h3 className="mt-1 break-words font-display text-[24px] font-semibold leading-tight text-ink sm:text-[27px]">
                {dish.recipe.name}
              </h3>
              {dish.image.telugu && (
                <p lang="te" className="mt-1 break-words text-[13px] text-muted">
                  {dish.image.telugu}
                </p>
              )}
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-cream px-3 py-1.5 text-[12px] font-bold text-ink">
              ₹{facts.cost}
              <span className="font-medium text-muted">{"\u00a0"}/serving</span>
            </span>
          </div>

          <p className="mt-3 text-[14px] leading-relaxed text-muted">{dish.recipe.description}</p>

          <dl className="mt-3.5 grid grid-cols-4 divide-x divide-line rounded-2xl bg-cream/70 py-2.5">
            <Fact label="Prep" value={`${prepMin}m`} />
            <Fact label="Cook" value={`${cookMin}m`} />
            <Fact
              label="Protein"
              value={facts.proteinAvailable ? `${facts.protein}g` : "—"}
            />
            <Fact label="Kcal" value={facts.kcalAvailable ? `${facts.kcal}` : "—"} />
          </dl>

          <div className="mt-3 space-y-1.5 text-[12.5px] leading-relaxed">
            {facts.available.length > 0 && (
              <p className="text-sage">
                <span className="font-semibold">In your kitchen:</span>{" "}
                {facts.available.slice(0, 4).join(", ")}
                {facts.available.length > 4 ? ` +${facts.available.length - 4}` : ""}
              </p>
            )}
            {facts.missing.length > 0 ? (
              <p className="text-flame-text">
                <span className="font-semibold">Missing:</span>{" "}
                {facts.missing.slice(0, 4).join(", ")}
                {facts.missing.length > 4 ? ` +${facts.missing.length - 4}` : ""}
              </p>
            ) : (
              <p className="font-semibold text-sage">You have the core ingredients.</p>
            )}
          </div>

          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            {facts.missing.length === 0
              ? `All ${facts.coreCount} core ingredients are in your kitchen — quantities aren't checked.`
              : `${facts.coreCount - facts.missing.length} of ${facts.coreCount} core ingredients are in your kitchen.`}{" "}
            Nutrition and cost are estimates.
          </p>

          <div className="mt-4 grid gap-2">
            <Button
              variant="flame"
              className="w-full"
              onClick={() => go("cooking", { recipeId: dish.recipeId, servings })}
            >
              <ChefHat size={17} aria-hidden />
              Start cooking
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => go("meal", { recipeId: dish.recipeId })}
            >
              <UtensilsCrossed size={17} aria-hidden />
              View recipe
            </Button>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2">
            <SmallAction
              active={saved}
              onClick={() => toggleSavedRecipe(dish.recipeId)}
              icon={saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
              label={saved ? "Saved" : "Save"}
            />
            <SmallAction
              onClick={addToPlan}
              icon={<CalendarPlus size={15} />}
              label="Plan"
            />
            <SmallAction
              onClick={() =>
                openAsk(`${dish.recipe.name} — how do I get it right?`)
              }
              icon={<Sparkles size={15} />}
              label="Ask"
            />
          </div>

          <p role="status" className="min-h-[18px] pt-2 text-[11.5px] font-semibold text-sage">
            {feedback ?? ""}
          </p>
        </div>
      </article>
      </div>

      {/* List alternative — visible, not a hidden accessibility annex. */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-semibold text-ink underline decoration-line-strong decoration-1 underline-offset-4 hover:text-flame-deep"
        >
          <Flame size={13} aria-hidden />
          {showAll ? "Hide all dishes" : "All dishes as a list"}
        </button>
        {showAll && (
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {dishes.map((item, index) => (
              <li key={item.recipeId}>
                <button
                  type="button"
                  onClick={() => {
                    choose(index);
                    setShowAll(false);
                  }}
                  aria-current={index === activeIndex ? "true" : undefined}
                  className={`flex w-full items-center gap-2 rounded-2xl border px-2 py-2 text-left text-[12px] font-semibold transition-colors ${
                    index === activeIndex
                      ? "border-flame/40 bg-flame-soft/40 text-ink"
                      : "border-line bg-surface text-ink hover:border-line-strong"
                  }`}
                >
                  <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full">
                    <Image src={item.image.src} alt="" fill sizes="32px" className="object-cover" />
                  </span>
                  <span className="min-w-0 truncate">{item.recipe.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center px-1">
      <dd className="text-[14px] font-bold leading-none tracking-tight text-ink">{value}</dd>
      <dt className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">
        {label}
      </dt>
    </div>
  );
}

function SmallAction({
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
      className={`inline-flex min-h-[44px] sm:min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border px-2 text-[12px] font-semibold transition-all active:scale-[0.98] ${
        active
          ? "border-sage/30 bg-sage-soft text-sage"
          : "border-line bg-cream/60 text-ink hover:border-line-strong hover:bg-surface"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/** Compact empty-state CTA used by Home when nothing is planned yet. */
export function ThaliClockHint() {
  return (
    <p className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
      <Clock size={12} aria-hidden />
      Estimates for one serving
    </p>
  );
}
