"use client";

import { useId } from "react";
import Image from "next/image";
import { foodImageFor } from "@/lib/data/food-images";
import type { Recipe } from "@/lib/types";

// ─────────────────────────────────────────────────────────────
// RUCHI — recipe visuals
// The catalog is emoji-first by design (no external food photos in the
// dataset), so this component gives every dish a consistent, editorial
// food identity instead of a stock-photo placeholder:
//
//   warm paper field (deterministic per recipe)
//   + an ivory plate: rim, inner well, contact shadow
//   + the dish's own glyph, sitting ON the plate with a soft cast shadow
//   + a hand-drawn botanical garnish at the plate's edge
//
// Everything is inline SVG + CSS, so a card can show twelve of these with
// no image requests, no layout shift and no lazy-loading flicker. Palette,
// plate angle and garnish are derived from the recipe id, so the same dish
// always looks the same — a menu, not a randomiser.
// ─────────────────────────────────────────────────────────────

const PALETTES: { bg: string; ring: string; plate: string }[] = [
  {
    bg: "linear-gradient(140deg, #fdf7ee 0%, #f8e7d5 52%, #efd6bd 100%)",
    ring: "rgb(201 86 43 / 0.10)",
    plate: "#fffcf6",
  },
  {
    bg: "linear-gradient(140deg, #f6f6ec 0%, #eaf0dc 52%, #d9e2c6 100%)",
    ring: "rgb(53 69 45 / 0.10)",
    plate: "#fffdf6",
  },
  {
    bg: "linear-gradient(140deg, #fbf6e6 0%, #f1e9c9 52%, #e2d6a5 100%)",
    ring: "rgb(133 135 68 / 0.12)",
    plate: "#fffdf4",
  },
  {
    bg: "linear-gradient(150deg, #fdfaf4 0%, #f6ead9 52%, #ecdcc4 100%)",
    ring: "rgb(66 39 25 / 0.08)",
    plate: "#fffdf8",
  },
  {
    bg: "linear-gradient(140deg, #fdf2e9 0%, #f9dfcf 52%, #eec4ad 100%)",
    ring: "rgb(201 86 43 / 0.10)",
    plate: "#fffcf5",
  },
  {
    bg: "linear-gradient(140deg, #f7f8ee 0%, #ecefdb 52%, #dce3c4 100%)",
    ring: "rgb(133 135 68 / 0.10)",
    plate: "#fffdf6",
  },
];

/** Deterministic palette index for a recipe — same dish, same look, always. */
export function paletteFor(id: string): { bg: string; ring: string; plate: string } {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTES[h % PALETTES.length] ?? PALETTES[0]!;
}

/**
 * Large editorial food visual — the "photograph" layer for recipe cards and
 * hero banners. `zoom` enables the hover push-in (cards opt in via a parent
 * `group`); it is transform-only, so it stays on the compositor.
 */
export function FoodVisual({
  recipe,
  className = "",
  emojiClassName = "text-6xl",
  zoom = false,
  bare = false,
  showLabel = false,
  priority = false,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px",
}: {
  recipe: Pick<Recipe, "id" | "heroEmoji" | "name"> &
    Partial<Pick<Recipe, "timeMin" | "difficulty">>;
  className?: string;
  emojiClassName?: string;
  zoom?: boolean;
  /**
   * Drop the paper field, frame and grain and keep only the plate and the
   * dish, transparent behind. Used where the food already sits on a composed
   * surface (the recipe story's counter) — a photo tile inside a scene reads
   * as a card inside a card.
   */
  bare?: boolean;
  /**
   * Text-led fallback for unphotographed dishes. Used on cards and detail
   * heroes where the dish name can carry the frame; small avatars keep the
   * compact glyph instead.
   */
  showLabel?: boolean;
  /** Eager-load the first hero image; everything else stays lazy. */
  priority?: boolean;
  sizes?: string;
}) {
  const palette = paletteFor(recipe.id);
  // Unique gradient ids — twelve cards share a page, ids must not collide.
  const uid = useId().replace(/:/g, "");
  const photo = foodImageFor(recipe.id);

  // Photographed dishes lead with the photograph. The illustrated plate stays
  // as the honest fallback for everything without a shot.
  if (photo) {
    return (
      <div
        role="img"
        aria-label={photo.alt}
        className={`relative overflow-hidden ${className}`}
        style={{ background: palette.bg }}
      >
        <Image
          src={photo.src}
          alt=""
          fill
          sizes={sizes}
          quality={88}
          priority={priority}
          className={`object-cover ${
            zoom
              ? "transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
              : ""
          }`}
          style={{ objectPosition: photo.focal ?? "50% 50%" }}
        />
        {!bare && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.22]"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.05'/%3E%3C/svg%3E\")",
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={recipe.name}
      className={`relative flex items-center justify-center overflow-hidden ${className}`}
      style={{
        background: bare ? undefined : palette.bg,
        boxShadow: bare ? undefined : `inset 0 0 0 1px ${palette.ring}`,
        // Size the dish against the FRAME, not against a hard-coded font size:
        // a 48px avatar and a full-width hero then show the same proportion of
        // plate to food. Containers without size containment support simply
        // fall back to the caller's text size.
        containerType: "size",
      }}
    >
      {/* Window light from the upper left, one soft falloff into the lower
          right — the same light source on every dish in the app. */}
      {!bare && (
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(115% 85% at 26% 12%, rgb(255 255 255 / 0.55), transparent 58%), radial-gradient(120% 110% at 84% 98%, rgb(66 39 25 / 0.12), transparent 62%)",
          }}
        />
      )}

      {/* ── The plate: rim, inner well, contact shadow, botanical garnish ──
          viewBox is square and `meet`, so the plate stays circular whether the
          frame is a wide hero (16/9) or a small square avatar. */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid meet"
        className={`absolute inset-0 h-full w-full origin-center ${
          zoom
            ? "transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
            : ""
        }`}
      >
        <defs>
          <radialGradient id={`plate-${uid}`} cx="40%" cy="28%" r="80%">
            <stop offset="0%" stopColor="#fffdf8" />
            <stop offset="58%" stopColor={palette.plate} />
            <stop offset="100%" stopColor="#f2e4d2" />
          </radialGradient>
          <linearGradient id={`rim-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(66 39 25 / 0.15)" />
            <stop offset="55%" stopColor="rgb(66 39 25 / 0.04)" />
            <stop offset="100%" stopColor="rgb(66 39 25 / 0.11)" />
          </linearGradient>
        </defs>

        {/* contact shadow under the plate */}
        <ellipse cx="50" cy="87" rx="34" ry="5" fill="rgb(66 39 25 / 0.10)" />
        {/* plate — sized to fill the frame's short edge, so a 16/9 hero and a
            4/3 detail hero share the same proportioned plate. */}
        <circle cx="50" cy="50" r="43" fill={`url(#plate-${uid})`} />
        <circle cx="50" cy="50" r="43" fill="none" stroke={`url(#rim-${uid})`} strokeWidth="0.5" />
        {/* inner well — the faint line a real plate has */}
        <circle cx="50" cy="50" r="35" fill="none" stroke="rgb(66 39 25 / 0.055)" strokeWidth="0.45" />
        {/* shadow the food itself casts on the plate */}
        <ellipse cx="50" cy="63" rx="13" ry="2.6" fill="rgb(66 39 25 / 0.13)" />

        {/* Garnish — a sprig laid across the lower-right of the plate, drawn
            with the same tapered-leaf geometry as the RUCHI mark. Small seed
            dots opposite it keep the composition from leaning. */}
        <g opacity="0.68">
          <path
            d="M82 81 C77 74.5 73.5 69.5 69 63"
            fill="none"
            stroke="#35452D"
            strokeWidth="1"
            strokeLinecap="round"
            opacity="0.5"
          />
          <path
            d="M75.5 71 C82.5 71.5 88.5 76 90.5 82 C83.5 81.5 77.5 77 75.2 71.8 C75 71.2 75.1 70.9 75.5 71 Z"
            fill="#858744"
            opacity="0.5"
          />
          <path
            d="M71.8 64.8 C78 64.7 83.2 68.2 85.5 73.6 C79.2 73.7 74 70.5 71.6 65.8 C71.3 65.3 71.4 64.8 71.8 64.8 Z"
            fill="#35452D"
            opacity="0.38"
          />
          {/* seeds — three quiet dots at 8 o'clock */}
          <circle cx="24" cy="66" r="0.85" fill="#8b6526" opacity="0.4" />
          <circle cx="28.5" cy="70" r="0.7" fill="#8b6526" opacity="0.32" />
          <circle cx="22" cy="72" r="0.6" fill="#8b6526" opacity="0.26" />
        </g>
      </svg>

      {/* The dish itself. A single transform on hover, GPU-only. */}
      {showLabel ? (
        <span className="relative z-10 flex w-[78%] flex-col items-center text-center">
          <span
            className="font-display font-semibold leading-tight text-ink"
            style={{ fontSize: "clamp(15px, 7.4cqmin, 32px)" }}
          >
            {recipe.name}
          </span>
          {recipe.timeMin !== undefined && (
            <>
              <span className="mt-2 h-px w-8 bg-line-strong" aria-hidden />
              <span className="mt-1.5 text-[clamp(8px,2.6cqmin,10px)] font-semibold uppercase tracking-[0.14em] text-muted">
                {recipe.timeMin} min · {recipe.difficulty === "easy" ? "Easy" : "Medium"}
              </span>
            </>
          )}
        </span>
      ) : (
        <span
          aria-hidden
          className={`relative select-none leading-none ${
            zoom
              ? "transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07]"
              : ""
          } ${emojiClassName}`}
          style={{
            filter: "drop-shadow(0 5px 8px rgb(66 39 25 / 0.20))",
            // 46% of the frame's short edge — the dish reads as plated food
            // rather than a small sticker in the middle of a big plate.
            fontSize: "46cqmin",
          }}
        >
          {recipe.heroEmoji}
        </span>
      )}

      {/* Film grain — the same barely-there texture the page uses, so cards
          and full-bleed frames read as one printed surface. */}
      {!bare && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.05'/%3E%3C/svg%3E\")",
          }}
        />
      )}
    </div>
  );
}
