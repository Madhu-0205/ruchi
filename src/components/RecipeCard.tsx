"use client";

import { ArrowUpRight, Clock } from "lucide-react";
import { Card } from "@/components/ui";
import { FoodVisual } from "@/components/FoodVisual";
import { canMakeFor } from "@/lib/personality";
import {
  partialEstimateNotice,
  proteinDisplay,
  type PartialEvidenceSummary,
} from "@/lib/food/partial-data";
import type { Recipe } from "@/lib/types";

// ─────────────────────────────────────────────────────────────
// RUCHI — recipe card
// The core repeatable surface. Premium hierarchy: visual (with intent
// badges + time) → title → decision stats (protein / kcal / cost) →
// why RUCHI picked it → Cook this. Whitespace and type size carry the
// ranking; badges are the exception. All numbers stay estimates.
// ─────────────────────────────────────────────────────────────

const TAG_LABELS: Record<string, string> = {
  "high-protein": "High protein",
  healthy: "Healthy",
  quick: "Quick",
  budget: "Budget",
  comfort: "Comfort",
  spicy: "Spicy",
};

export function RecipeCard({
  recipe,
  protein,
  calories,
  costPerServing,
  missingCount,
  canCookNow,
  missingNames,
  coreMatched,
  coreTotal,
  onClick,
  onCook,
  reason,
  tags = [],
  why = [],
  notNeeded = [],
  size = "md",
  deliveryCompareCost,
  nutritionGap = null,
  proteinAvailable,
  caloriesAvailable,
}: {
  recipe: Recipe;
  protein: number;
  /**
   * Required: the caller must pass the nutrient's availability from the
   * `Nutrition` object. There is no "assume available" default, because a
   * legacy object's 0 may be a fallback rather than a measurement.
   */
  proteinAvailable: boolean;
  /** Required, same contract as `proteinAvailable`. */
  caloriesAvailable: boolean;
  /** kcal per serving — shown when provided (recommendation cards). */
  calories?: number;
  costPerServing: number;
  missingCount: number;
  canCookNow: boolean;
  /** Names of the missing core ingredients, shown in place of the bare count. */
  missingNames?: string[];
  /** matched/total core-ingredient counts ("4/4 core ingredients available"). */
  coreMatched?: number;
  coreTotal?: number;
  onClick: () => void;
  /** When set, the card grows a direct "Cook this →" action that jumps
   * straight into cooking mode, skipping the detail screen. */
  onCook?: () => void;
  reason?: string;
  /** Intent badges overlaid on the visual (max 2 shown). */
  tags?: string[];
  /** "Why RUCHI picked this" lines, rendered inside the card so grid rows
   * stay structurally identical (no h-full stretch dead-space). */
  why?: string[];
  /** Optional ingredient names the user has that this dish doesn't need. */
  notNeeded?: string[];
  size?: "md" | "lg";
  /** Delivered-meal comparison cost — only when the catalog has a defensible
   * basis (recipe.deliveryCompare). Adds "You can make this for ~₹X". */
  deliveryCompareCost?: number;
  /**
   * What could not be measured, with the resolver's own reason. Null when the
   * estimate is complete. The card names the real missing input instead of
   * assuming a piece weight.
   */
  nutritionGap?: PartialEvidenceSummary | null;
}) {
  const lg = size === "lg";
  const proteinClaim = proteinDisplay(proteinAvailable, protein, nutritionGap);
  // The card is always a vertical composition. Shelf and cookbook grids are
  // 3–4 columns, so a side-by-side image at desktop widths left ~90px for the
  // title and collapsed the stats. Whatever the container, the food sits above
  // the copy and the copy gets the full card width.
  return (
    <Card onClick={onClick} className="group flex h-full flex-col overflow-hidden">
      <div className="flex flex-1 flex-col">
        {/* Visual — food first, always */}
        <div className="relative shrink-0">
          <FoodVisual
            recipe={recipe}
            zoom
            showLabel
            emojiClassName={lg ? "text-7xl" : "text-5xl lg:text-6xl"}
            sizes="(max-width: 640px) 100vw, (max-width: 1280px) 45vw, 320px"
            className="w-full aspect-[4/3]"
          />
          {/* Badges and time share one row, so a second intent label can
              never run underneath the time pill and be clipped. */}
          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            {tags.length > 0 ? (
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {tags.slice(0, 2).map((t) => (
                  <span
                    key={t}
                    className="glass-dark rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-cream"
                  >
                    {TAG_LABELS[t] ?? t}
                  </span>
                ))}
              </div>
            ) : (
              <span />
            )}
            <span className="glass-dark inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-cream">
              <Clock size={11} aria-hidden />
              {recipe.timeMin} min
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <h3
              className={`min-w-0 break-words font-display font-semibold leading-snug tracking-tight text-ink transition-colors duration-200 group-hover:text-flame-deep ${
                lg ? "min-h-[2.5em] text-[21px]" : "min-h-[2.6em] text-[17px]"
              }`}
            >
              {recipe.name}
            </h3>
            <ArrowUpRight
              size={16}
              aria-hidden
              className="mt-1 shrink-0 text-muted/50 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-flame"
            />
          </div>

          {recipe.teluguName && (
            <p className="mt-0.5 font-display text-[13px] italic leading-snug text-muted">
              {recipe.teluguName}
            </p>
          )}

          {reason && <p className="mt-1 line-clamp-1 text-[13px] text-muted">{reason}</p>}

          {/* Cost as value — shown only when a defensible comparison exists. */}
          {deliveryCompareCost !== undefined && deliveryCompareCost > costPerServing && (
            <p className="mt-1 text-[13px] font-medium text-gold">{canMakeFor(costPerServing)}</p>
          )}

          {/* Decision stats — the three numbers that close the deal */}
          <div className="mt-3.5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-cream/70 py-2.5">
            {/* A partial estimate is shown as approximate ("~14"), the same
                vocabulary the featured hero uses, so an undercount never
                reads as a measured total. */}
            {proteinClaim.available ? (
              <Stat value={proteinClaim.value} label={`est. ${proteinClaim.label}`} tone="text-sage" />
            ) : (
              <div className="flex flex-col items-center justify-center px-1">
                <span className="text-center text-[11px] font-semibold leading-tight text-muted">
                  {proteinClaim.label}
                </span>
              </div>
            )}
            {calories !== undefined ? (
              <Stat
                value={caloriesAvailable ? `${nutritionGap ? "~" : ""}${calories}` : "—"}
                label="est. kcal"
              />
            ) : (
              <Stat value={recipe.difficulty === "easy" ? "Easy" : "Medium"} label="Level" />
            )}
            <Stat value={costPerServing > 0 ? `₹${costPerServing}` : "—"} label="Est." />
          </div>

          {nutritionGap && (
            <p className="mt-2 text-[11px] font-medium leading-relaxed text-muted">
              Protein and kcal cover only the measured ingredients.{" "}
              {partialEstimateNotice(nutritionGap, { maxNames: 2 })}
            </p>
          )}

          {canCookNow && coreMatched !== undefined && coreTotal !== undefined && (
            <p className="mt-2.5 inline-flex items-center gap-1.5 self-start text-[12px] font-semibold text-sage">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-sage" />
              {coreMatched}/{coreTotal} core ingredients available
            </p>
          )}
          {!canCookNow && missingCount > 0 && (
            <p className="mt-2.5 text-[12px] font-medium text-muted">
              {missingNames && missingNames.length > 0
                ? `Missing: ${missingNames.join(", ")}`
                : `${missingCount} missing`}
            </p>
          )}

          {/* Bottom block pinned down (mt-auto) so "Cook this" sits at a
              uniform height across a grid row even when content differs. */}
          <div className="mt-auto">
            {/* Why RUCHI picked this — labeled, capped at 3 upstream */}
            {why.length > 0 && (
              <div className="mt-3.5 border-t border-line pt-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  Why RUCHI picked this
                </p>
                <ul className="mt-1.5 space-y-1">
                  {why.map((w) => (
                    <li key={w} className="flex gap-2 text-[12.5px] leading-relaxed text-muted">
                      <span className="shrink-0 text-sage" aria-hidden>✓</span>
                      <span className="sr-only">Why: </span>
                      {w}
                    </li>
                  ))}
                  {notNeeded.length > 0 && notNeeded[0] && (
                    <li className="text-[12.5px] text-muted">
                      — but you don&apos;t need {notNeeded[0].toLowerCase()}.
                    </li>
                  )}
                </ul>
              </div>
            )}

            {/* Direct-to-cook action. Lives inside the Card's clickable div,
                so both the click and the keyboard activation are stopped from
                bubbling — the outer card must not also fire. */}
            {onCook && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCook();
                }}
                onKeyDown={(e) => e.stopPropagation()}
                aria-label={`Cook ${recipe.name} now`}
                className="mt-3.5 w-full rounded-2xl bg-flame-cta px-4 py-3 text-[14px] font-bold text-white shadow-cta transition-all duration-200 hover:bg-flame-deep active:scale-[0.99]"
              >
                Cook this <span aria-hidden>→</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** One decision stat: value on top, whisper label below. */
function Stat({ value, label, tone = "text-ink" }: { value: string; label: string; tone?: string }) {
  return (
    <div className="flex flex-col items-center px-1">
      <span className={`tabular-nums text-[15px] font-bold leading-none tracking-tight ${tone}`}>{value}</span>
      <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
        {label}
      </span>
    </div>
  );
}
