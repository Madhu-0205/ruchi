"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — build your own thali
// ─────────────────────────────────────────────────────────────
// A plate you compose with buttons, not drag-and-drop. Each component
// is a real recipe; the totals are the sum of those recipes, and the
// grocery list is what the plate still needs.
//
// The one non-recipe component is chapati, which is a bread, not a
// plated dish: its figures are explicitly labelled estimates and are
// never presented as measured.

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  Check,
  ChefHat,
  Minus,
  Plus,
  ShoppingBasket,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import { useHousehold, localDateKey } from "@/lib/store/household";
import { useRuchi } from "@/lib/store";
import { useScreen } from "@/lib/store/screens";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import { foodImageFor } from "@/lib/data/food-images";
import { computeCostPerServing, computeNutrition } from "@/lib/engine/nutrition";
import { stockRecord } from "@/lib/household/pantry";
import { aggregateMealRequirements, computeGroceryLine } from "@/lib/household/grocery";
import { conversionsFor } from "@/lib/household/grocery";
import type { Recipe } from "@/lib/types";

const CHAPATI = "custom-chapati";
const CHAPATI_FACTS = {
  label: "Chapati (2)",
  kcal: 140,
  protein: 4,
  cost: 8,
  note: "Estimate for two medium chapatis from atta.",
};

const CATEGORY_FILTERS: { id: string; label: string; match: (r: Recipe) => boolean }[] = [
  {
    id: "rice",
    label: "Rice",
    match: (r) => /rice|pulao|biryani/i.test(r.name),
  },
  {
    id: "bread",
    label: "Roti / chapati",
    match: (r) => /roti|paratha|chapati|phulka/i.test(r.name),
  },
  {
    id: "dal",
    label: "Dal",
    match: (r) => /dal|pappu|sambar|rasam/i.test(r.name),
  },
  {
    id: "curry",
    label: "Curry",
    match: (r) => r.category === "lunch" || r.category === "dinner",
  },
  {
    id: "vegetable",
    label: "Vegetables",
    match: (r) => r.diet === "veg" && /bhaji|fry|curry|poriyal|kootu/i.test(r.name),
  },
  {
    id: "protein",
    label: "Paneer / chicken / egg",
    match: (r) => /paneer|chicken|egg|fish|mutton|soya/i.test(r.name),
  },
  {
    id: "curd",
    label: "Curd / raita",
    match: (r) => /curd|yogurt|raita/i.test(r.name),
  },
  {
    id: "salad",
    label: "Salad / side / accompaniment",
    // New side dishes (for example kimchi or dahi tadka) must be selectable in
    // a thali even when their name does not contain "salad" or "raita".
    match: (r) => r.mealRole === "side" || /salad|chutney|pickle/i.test(r.name),
  },
];

export default function ThaliBuilderScreen() {
  const go = useScreen((s) => s.go);
  const prefs = useRuchi((s) => s.prefs);
  const pantry = useHousehold((s) => s.pantry);
  const prices = useHousehold((s) => s.prices);
  const addMealPlanEntry = useHousehold((s) => s.addMealPlanEntry);
  const saveGroceryList = useHousehold((s) => s.saveGroceryList);
  const savedRecipes = useHousehold((s) => s.savedRecipes);

  const [selected, setSelected] = useState<string[]>([]);
  const [servings, setServings] = useState<number>(prefs.defaultServings);
  const [flash, setFlash] = useState<string | null>(null);
  const [category, setCategory] = useState("rice");

  const options = useMemo(() => {
    const filter = CATEGORY_FILTERS.find((c) => c.id === category);
    if (!filter) return [];
    const pool = RECIPES.filter(filter.match).filter(
      (r) => r.mealRole !== "condiment" && r.mealRole !== "premix",
    );
    if (category === "bread") {
      return [{ id: CHAPATI, name: CHAPATI_FACTS.label, custom: true }, ...pool.slice(0, 6).map((r) => ({ id: r.id, name: r.name, custom: false }))];
    }
    return pool.slice(0, 8).map((r) => ({ id: r.id, name: r.name, custom: false }));
  }, [category]);

  const selectedRecipes = selected
    .map((id) => (id === CHAPATI ? null : getRecipe(id)))
    .filter((r): r is Recipe => r !== null);
  const hasChapati = selected.includes(CHAPATI);

  const totals = useMemo(() => {
    let kcal = 0;
    let protein = 0;
    let cost = 0;
    for (const recipe of selectedRecipes) {
      const n = computeNutrition(recipe, 1);
      if (n.availability?.calories !== "unavailable") kcal += n.calories;
      if (n.availability?.protein !== "unavailable") protein += n.protein;
      cost += computeCostPerServing(recipe, 1);
    }
    if (hasChapati) {
      kcal += CHAPATI_FACTS.kcal;
      protein += CHAPATI_FACTS.protein;
      cost += CHAPATI_FACTS.cost;
    }
    return {
      kcal: Math.round(kcal * servings),
      protein: Math.round(protein * servings),
      cost: Math.round(cost * servings),
      perServingKcal: Math.round(kcal),
      perServingCost: Math.round(cost),
    };
  }, [selectedRecipes, hasChapati, servings]);

  const needs = useMemo(() => {
    if (selectedRecipes.length === 0) return [];
    return aggregateMealRequirements(
      selectedRecipes.map((r) => ({ recipeId: r.id, servings })),
      getRecipe,
    );
  }, [selectedRecipes, servings]);

  const missing = useMemo(() => {
    const stock = stockRecord(pantry);
    return needs
      .map((need) => {
        const recipe = RECIPES.find((r) => r.ingredients.some((i) => i.ingredientId === need.ingredientId));
        const price = prices[need.ingredientId];
        return computeGroceryLine({
          id: need.ingredientId,
          name: need.ingredientId,
          required: need.quantity,
          available: stock[need.ingredientId],
          price: price ? { paise: price.paise, unit: price.unit } : null,
          conversions: conversionsFor(need.ingredientId),
          category: recipe?.cuisine,
        });
      })
      .filter((l): l is NonNullable<typeof l> => l !== null);
  }, [needs, pantry, prices]);

  const inStock = missing.filter((m) => m.status === "covered");
  const toBuy = missing.filter((m) => m.status !== "covered");

  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((s) => s !== id) : [...current, id],
    );
  };

  const saveMeal = () => {
    if (selected.length === 0) return;
    addMealPlanEntry({
      date: localDateKey(),
      slot: "dinner",
      kind: "recipe",
      recipeId: selectedRecipes[0]?.id,
      label: `Custom thali · ${selected.length} dishes`,
      servings,
      guests: 0,
    });
    setFlash("Custom thali added to today's dinner.");
  };

  const grocery = () => {
    if (toBuy.length === 0) {
      setFlash("Nothing missing — your pantry covers this plate.");
      return;
    }
    saveGroceryList({
      name: `Custom thali · ${new Date().toLocaleDateString("en-IN")}`,
      mode: "plan",
      items: toBuy.map((l) => ({
        id: l.id,
        ingredientId: l.id,
        name: l.name,
        quantity: l.purchase?.value ?? l.missing.value,
        unit: l.purchase?.unit ?? l.missing.unit,
        unitPricePaise: l.purchasePaise ?? undefined,
      })),
      totalPaise: toBuy.every((l) => l.purchasePaise !== null)
        ? toBuy.reduce((sum, l) => sum + (l.purchasePaise ?? 0), 0)
        : null,
    });
    go("grocery");
  };

  return (
    <div className="pt-8 lg:pt-12">
      <header className="mb-6">
        <p className="kicker">Your plate</p>
        <h1 className="mt-2 font-display text-display-xl font-semibold">Build your own thali</h1>
        <p className="lede mt-2.5 max-w-lg">
          Rice, dal, a curry, something cool on the side. Choose with buttons — no dragging
          required — and RUCHI adds up the plate and the shopping.
        </p>
        <hr className="hairline mt-6" />
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="min-w-0">
          {/* Categories */}
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={category === cat.id}
                onClick={() => setCategory(cat.id)}
                className={`min-h-[44px] sm:min-h-[38px] rounded-full px-3.5 text-[12px] font-semibold ${
                  category === cat.id ? "bg-ink text-cream" : "border border-line bg-surface text-ink"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.map((opt) => {
              const active = selected.includes(opt.id);
              const recipe = opt.custom ? null : getRecipe(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(opt.id)}
                  className={`flex items-center gap-2.5 rounded-2xl border p-2 text-left transition-all ${
                    active
                      ? "border-sage/40 bg-sage-soft/50 shadow-soft"
                      : "border-line bg-surface hover:border-line-strong"
                  }`}
                >
                  <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-cream-deep">
                    {recipe && foodImageFor(recipe.id) ? (
                      <Image src={foodImageFor(recipe.id)!.src} alt="" fill sizes="48px" className="object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[20px]" aria-hidden>
                        {recipe?.heroEmoji ?? "🫓"}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{opt.name}</span>
                    <span className="block text-[10.5px] text-muted">
                      {recipe
                        ? `₹${computeCostPerServing(recipe, 1)} · ${computeNutrition(recipe, 1).protein}g protein (est.)`
                        : "Estimate · bread"}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${
                      active ? "bg-sage text-white" : "border border-line text-muted"
                    }`}
                  >
                    {active ? <Check size={11} /> : <Plus size={11} />}
                  </span>
                </button>
              );
            })}
            {options.length === 0 && (
              <p className="text-[13px] text-muted">No dishes match this section yet.</p>
            )}
          </div>

          {savedRecipes.length > 0 && (
            <p className="mt-3 text-[11.5px] text-muted">
              Tip: saved recipes appear first in the cookbook, not here — this plate is built from
              the full catalog.
            </p>
          )}
        </div>

        {/* Plate */}
        <aside className="lg:sticky lg:top-24">
          <div className="rounded-3xl border border-line bg-surface p-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[20px] font-semibold">Your thali</h2>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setServings((s) => Math.max(1, s - 1))} aria-label="Fewer servings" className="rounded-full border border-line p-1.5"><Minus size={13} /></button>
                <span className="min-w-[46px] text-center text-[12px] font-bold">{servings} serv.</span>
                <button type="button" onClick={() => setServings((s) => Math.min(20, s + 1))} aria-label="More servings" className="rounded-full border border-line p-1.5"><Plus size={13} /></button>
              </div>
            </div>

            <div
              className="relative mx-auto mt-3 aspect-square w-full max-w-[290px] rounded-full"
              style={{
                background: "radial-gradient(circle at 38% 26%, #fbf3e4 0%, #efdfc7 62%, #e2cdae 100%)",
                boxShadow: "inset 0 0 0 1px rgb(66 39 25 / 0.12), inset 0 10px 20px rgb(66 39 25 / 0.08)",
              }}
            >
              <div className="absolute inset-[14%] rounded-full border border-line-strong/40" aria-hidden />
              {selected.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                  <UtensilsCrossed size={22} className="text-muted" aria-hidden />
                  <p className="mt-2 text-[12px] font-semibold text-muted">
                    Your plate is empty. Add rice, dal, a curry.
                  </p>
                </div>
              ) : (
                selected.map((id, index) => {
                  const recipe = id === CHAPATI ? null : getRecipe(id);
                  const image = recipe ? foodImageFor(recipe.id) : undefined;
                  const angle = (index / Math.max(1, selected.length)) * Math.PI * 2 - Math.PI / 2;
                  const radius = 34;
                  const x = 50 + Math.cos(angle) * radius;
                  const y = 50 + Math.sin(angle) * radius;
                  return (
                    <div
                      key={id}
                      className="absolute h-[28%] w-[28%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-surface shadow-card"
                      style={{ left: `${x}%`, top: `${y}%` }}
                      title={recipe?.name ?? CHAPATI_FACTS.label}
                    >
                      {image ? (
                        <Image src={image.src} alt="" fill sizes="80px" className="object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center bg-cream-deep text-[20px]" aria-hidden>
                          {recipe?.heroEmoji ?? "🫓"}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
              {selected.length > 0 && (
                <div className="absolute left-1/2 top-1/2 flex h-[22%] w-[22%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ink/90 text-center text-[8px] font-bold uppercase tracking-[0.12em] text-cream">
                  RUCHI
                </div>
              )}
            </div>

            <dl className="mt-3 grid grid-cols-3 divide-x divide-line rounded-2xl bg-cream/60 py-2">
              <div className="px-1 text-center">
                <dd className="text-[14px] font-bold tabular-nums">{totals.kcal}</dd>
                <dt className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">kcal</dt>
              </div>
              <div className="px-1 text-center">
                <dd className="text-[14px] font-bold tabular-nums text-sage">{totals.protein}g</dd>
                <dt className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">protein</dt>
              </div>
              <div className="px-1 text-center">
                <dd className="text-[14px] font-bold tabular-nums">₹{totals.cost}</dd>
                <dt className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">cost</dt>
              </div>
            </dl>
            <p className="mt-1 text-center text-[10px] text-muted">
              Estimates for {servings} {servings === 1 ? "serving" : "servings"}.
            </p>

            <ul className="mt-3 space-y-1">
              {selected.map((id) => {
                const recipe = id === CHAPATI ? null : getRecipe(id);
                return (
                  <li key={id} className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="truncate">{recipe?.name ?? CHAPATI_FACTS.label}</span>
                    <button type="button" onClick={() => toggle(id)} aria-label={`Remove ${recipe?.name ?? CHAPATI_FACTS.label}`} className="text-muted hover:text-flame-deep">
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 space-y-2">
              <Button variant="flame" className="w-full" onClick={saveMeal} disabled={selected.length === 0}>
                <CalendarIcon /> Add to today&apos;s plan
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={grocery} disabled={selected.length === 0}>
                  <ShoppingBasket size={14} aria-hidden /> Groceries
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    const first = selectedRecipes[0];
                    if (first) go("cooking", { recipeId: first.id, servings });
                  }}
                  disabled={selectedRecipes.length === 0}
                >
                  <ChefHat size={14} aria-hidden /> Cook
                </Button>
              </div>
            </div>
            <p role="status" className="min-h-[16px] pt-1.5 text-[11px] font-semibold text-sage">
              {flash ?? ""}
            </p>
          </div>

          {missing.length > 0 && (
            <div className="mt-3 rounded-2xl border border-line bg-surface p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Plate ingredients</p>
              <p className="mt-1 text-[11.5px] text-sage">
                {inStock.length} in stock
                {toBuy.length > 0 ? ` · ${toBuy.length} to buy` : ""}
              </p>
              {toBuy.length > 0 && (
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {toBuy.slice(0, 5).map((l) => l.name).join(", ")}
                  {toBuy.length > 5 ? ` +${toBuy.length - 5}` : ""}
                </p>
              )}
            </div>
          )}
        </aside>
      </div>

      {selected.length === 0 && (
        <div className="mt-8">
          <EmptyState
            icon={<Sparkles size={20} />}
            title="Start with rice or roti."
            body="A thali is a balance: one grain, one dal, one vegetable, something cool. Add what you like — the totals follow."
          />
        </div>
      )}
    </div>
  );
}

function CalendarIcon() {
  return <Plus size={14} aria-hidden />;
}
