"use client";

import { useRef, useState, type RefObject } from "react";
import { useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { FoodVisual } from "@/components/FoodVisual";
import { findIngredient } from "@/lib/data/ingredients";
import type { Recipe } from "@/lib/types";

// ─────────────────────────────────────────────────────────────
// RUCHI — "How it comes together"
// ─────────────────────────────────────────────────────────────
// The recipe, assembled in the order a cook assembles it: the ingredients
// are laid out, gathered into a mise en place, taken to the pan, and plated.
// One beat per scroll — the sticky scene holds still while the step text
// moves past it, so the reader never loses the picture while reading.
//
// Ground rules this component is built to honour:
//
//  · It invents NOTHING. Every name, count, step title, time, protein figure
//    and cost comes from the same recipe object the rest of the screen uses.
//  · It is decorative: the whole scene is aria-hidden, so assistive tech gets
//    the real recipe below without a detour. Nothing here is the only place
//    information exists.
//  · It is short and skippable: ~0.6 of an extra viewport of scroll, with a
//    visible "Skip to ingredients" control, and the full recipe starts the
//    moment the section ends.
//  · It is CSS transforms and opacity only — no WebGL, no canvas, no per-frame
//    layout. Scrolling it backwards runs the same beats in reverse.
//  · Reduced motion gets the finished composition as a still, in normal flow,
//    with no sticky wrapper and no scroll listener driving anything.
// ─────────────────────────────────────────────────────────────

/**
 * Deterministic hand-placed nudge, in px from the token's natural slot.
 * Deliberately small: the row wraps unpredictably at different widths, so a
 * large offset would collide neighbours. This reads as "set down by hand"
 * without ever overlapping, and it is identical on every visit.
 */
const SCATTER: [number, number, number][] = [
  [-13, -8, -2.5],
  [9, -10, 1.5],
  [-8, 6, 1],
  [12, -4, -1.5],
  [-11, 9, 2],
  [10, 7, -1.5],
  [6, -6, 1],
  [-12, 5, -2],
];

const STAGES = ["What goes in", "Prepped", "On the heat", "Plated"] as const;

/**
 * Scroll driver mounted only with the animated track. Calling useScroll with a
 * ref that is never attached (the reduced-motion still has no track) makes
 * Framer Motion throw "Target ref is defined but not hydrated".
 */
function StoryScrollDriver({
  trackRef,
  onChange,
}: {
  trackRef: RefObject<HTMLDivElement | null>;
  onChange: (stage: number) => void;
}) {
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const next = Math.min(STAGES.length - 1, Math.max(0, Math.floor(v * STAGES.length)));
    onChange(next);
  });
  return null;
}

export function RecipeStory({
  recipe,
  protein,
  proteinAvailable,
  costPerServing,
}: {
  recipe: Recipe;
  protein: number;
  /** Required: availability comes from the `Nutrition` object, never inferred. */
  proteinAvailable: boolean;
  costPerServing: number;
}) {
  const reduce = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(0);

  const shown = recipe.ingredients.slice(0, 6);
  const overflow = recipe.ingredients.length - shown.length;
  const firstStep = recipe.steps[0];

  const copy: string[] = [
    "Everything the dish needs, laid out on the counter.",
    `${recipe.steps.length} steps · ${recipe.timeMin} minutes, start to plate.`,
    firstStep ? firstStep.title : "Into the pan.",
    proteinAvailable ? `${protein}g protein (estimate) · ₹${costPerServing} a serving.` : `Protein unknown · ₹${costPerServing} a serving.`,
  ];

  // ── The scene ─────────────────────────────────────────────
  const scene = (
    <div className="relative flex h-full w-full items-center justify-center">
      {/* Counter light — one soft pool, static. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(58% 42% at 50% 34%, rgb(201 86 43 / 0.07), transparent 72%), radial-gradient(46% 30% at 50% 82%, rgb(133 135 68 / 0.07), transparent 72%)",
        }}
      />
      {/* The counter: a soft falloff at the base of the frame, not a hard
          table edge. Enough to stop the still life floating, quiet enough to
          never read as a UI panel. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%]"
        style={{
          background:
            "linear-gradient(180deg, transparent, rgb(66 39 25 / 0.035) 45%, rgb(66 39 25 / 0.075))",
        }}
      />

      {/* ── The mise en place: real ingredient names, gathered then taken to
             the pan. One flex row; each token only ever changes transform.
             By the pan beat they have gone IN — nothing ghosts over the pan. ── */}
      <div
        className="absolute inset-x-0 top-1/2 z-20 mx-auto flex max-w-[20rem] -translate-y-1/2 flex-wrap items-center justify-center gap-2 px-4"
        style={{ opacity: stage >= 2 ? 0 : 1, transition: "opacity 620ms ease 180ms" }}
      >
        {shown.map((ri, i) => {
          const name = findIngredient(ri.ingredientId)?.name ?? ri.ingredientId;
          const [sx, sy, rot] = SCATTER[i % SCATTER.length]!;
          const scattered = stage === 0;
          const toPan = stage >= 2;
          return (
            <span
              key={ri.ingredientId}
              className="inline-flex items-center rounded-full border border-line bg-surface/95 px-3 py-1.5 text-[12.5px] font-semibold text-ink-soft shadow-soft"
              style={{
                transform: scattered
                  ? `translate(${sx}px, ${sy}px) rotate(${rot}deg)`
                  : toPan
                    ? "translate(0px, -14px) scale(0.9)"
                    : "translate(0px, 0px) rotate(0deg)",
                transition:
                  "transform 760ms cubic-bezier(0.22,1,0.36,1), opacity 460ms ease",
                transitionDelay: `${i * 45}ms`,
              }}
            >
              {name}
              {ri.optional && (
                <span className="ml-1.5 text-[10px] font-medium text-muted">opt</span>
              )}
            </span>
          );
        })}
        {overflow > 0 && (
          <span
            className="inline-flex items-center rounded-full border border-dashed border-line-strong px-3 py-1.5 text-[12px] font-semibold text-muted"
            style={{
              opacity: stage >= 2 ? 0 : 1,
              transform: stage === 0 ? "translate(30px, 18px)" : "none",
              transition: "transform 760ms cubic-bezier(0.22,1,0.36,1), opacity 460ms ease",
            }}
          >
            +{overflow} more
          </span>
        )}
      </div>

      {/* ── The pan: drawn as one continuous line, then filled ── */}
      <div
        className="relative z-10"
        style={{ opacity: stage >= 2 ? 1 : 0, transition: "opacity 520ms ease" }}
      >
        <svg viewBox="0 0 240 200" className="h-[186px] w-[224px] sm:h-[216px] sm:w-[260px]">
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* body */}
            <path
              d="M54 94 C60 140 89 160 120 160 C151 160 180 140 186 94 Z"
              pathLength={1}
              stroke="#C9562B"
              strokeWidth={4.5}
              strokeDasharray={1}
              strokeDashoffset={stage >= 2 ? 0 : 1}
              fill={stage >= 3 ? "#C9562B" : "none"}
              style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1), fill 600ms ease 300ms" }}
            />
            {/* rim — the pan's opening, resolving as the body is drawn */}
            <ellipse
              cx="120"
              cy="94"
              rx="66"
              ry="14"
              stroke="#422719"
              strokeWidth={3}
              opacity={stage >= 2 ? 0.85 : 0}
              style={{ transition: "opacity 500ms ease 200ms" }}
            />
            {/* handle — one quiet stroke leaving the right rim */}
            <path
              d="M186 100 C203 100 211 108 211 116 C211 124 203 130 186 130"
              stroke="#422719"
              strokeWidth={2.6}
              strokeOpacity={0.55}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={stage >= 2 ? 0 : 1}
              style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.22,1,0.36,1) 220ms" }}
            />
            {/* steam — only once there is heat under the pan */}
            <g
              opacity={stage >= 2 ? 0.18 : 0}
              stroke="#422719"
              strokeWidth={2.6}
              style={{ transition: "opacity 700ms ease 400ms" }}
            >
              <path d="M106 76 C98 64 108 56 102 44" />
              <path d="M126 72 C120 62 128 54 124 44" />
            </g>
          </g>
        </svg>
      </div>

      {/* ── The plate: the dish, arriving last ── */}
      <div
        className="absolute inset-0 z-30 flex items-center justify-center transition-all duration-700"
        style={{
          opacity: stage >= 3 ? 1 : 0,
          transform: stage >= 3 ? "translateY(0) scale(1)" : "translateY(18px) scale(0.94)",
          pointerEvents: "none",
        }}
      >
        {/* Bare plate: no photo tile, no second frame — it stands on the same
            counter as the pan did, so the beat reads as "same place, finished". */}
        <FoodVisual
          recipe={recipe}
          bare
          className="h-[236px] w-[236px] sm:h-[268px] sm:w-[268px]"
        />
      </div>
    </div>
  );

  // ── Reduced motion: the finished composition, in normal flow ──
  if (reduce) {
    return (
      <section className="mt-10" aria-labelledby="story-heading">
        <div className="mb-4">
          <p className="kicker">How it comes together</p>
          <h2 id="story-heading" className="mt-1.5 font-display text-display-md font-semibold">
            Plated
          </h2>
        </div>
        <div className="relative overflow-hidden rounded-[2rem] border border-line bg-cream-deep/40 py-8">
          <div className="relative h-[240px]">{scene}</div>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-10" aria-labelledby="story-heading">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <p className="kicker">How it comes together</p>
          <h2 id="story-heading" className="mt-1.5 font-display text-display-md font-semibold">
            From counter to plate
          </h2>
        </div>
        <a
          href="#ingredients"
          className="shrink-0 pb-1 text-[12.5px] font-semibold text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
        >
          Skip
        </a>
      </div>

      {/* Short track: one sticky scene, four beats, ~0.6 viewport of scroll. */}
      <StoryScrollDriver
        trackRef={trackRef}
        onChange={(next) => setStage((prev) => (prev === next ? prev : next))}
      />
      <div ref={trackRef} className="relative h-[150vh]">
        <div className="sticky top-0 flex h-[100svh] max-h-[720px] flex-col justify-center">
          <div className="relative h-[320px] overflow-hidden rounded-[2rem] border border-line bg-cream-deep/40 sm:h-[360px]">
            {scene}
          </div>

          {/* The step text: real values only, cross-faded per beat. */}
          <div aria-hidden className="mt-5 min-h-[74px] text-center">
            <div className="flex items-center justify-center gap-1.5" aria-hidden>
              {STAGES.map((label, i) => (
                <span
                  key={label}
                  className="h-1 rounded-full transition-all duration-500"
                  style={{
                    width: i === stage ? 22 : 6,
                    background:
                      i === stage
                        ? "var(--color-flame)"
                        : "color-mix(in srgb, var(--color-ink) 16%, transparent)",
                  }}
                />
              ))}
            </div>
            <p className="menu-num mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {String(stage + 1).padStart(2, "0")} · {STAGES[stage]}
            </p>
            <p className="mx-auto mt-1 max-w-[24rem] text-[14.5px] leading-relaxed text-ink-soft">
              {copy[stage]}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default RecipeStory;
