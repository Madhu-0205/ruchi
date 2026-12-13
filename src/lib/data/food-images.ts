// ─────────────────────────────────────────────────────────────
// RUCHI — dish photography access layer
// ─────────────────────────────────────────────────────────────
// The source of truth is image-manifest.ts: one stable record per dish
// (path, dimensions, alt text, focal point, provenance, verification).
// Components read this map or `foodImageFor()` — never a raw asset path.
//
// A recipe with no photo keeps the text-led plate fallback in FoodVisual;
// never a mismatched image.

import { RECIPE_IMAGE_MANIFEST } from "./image-manifest";

export interface FoodImage {
  src: string;
  /** Telugu name shown alongside the English name. */
  telugu?: string;
  alt: string;
  /** CSS object-position for crops that are not centred. */
  focal?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  provenance?: string;
  verification?: "unverified" | "description-review" | "verified";
}

export const FOOD_IMAGES: Record<string, FoodImage> = Object.fromEntries(
  Object.entries(RECIPE_IMAGE_MANIFEST).map(([id, record]) => [
    id,
    {
      src: record.src,
      alt: record.alt,
      telugu: record.telugu || undefined,
      focal: record.focal,
      width: record.width,
      height: record.height,
      aspectRatio: record.aspectRatio,
      provenance: record.provenance,
      verification: record.verification,
    },
  ]),
);

export function foodImageFor(recipeId: string): FoodImage | undefined {
  return FOOD_IMAGES[recipeId];
}

/** Used by the build-your-own thali table for the bread component. */
export const CHAPATI_IMAGE: FoodImage = {
  src: "/food/chapati.webp",
  telugu: "చపాతీ",
  alt: "Soft chapatis stacked on a steel plate with a small bowl of ghee",
};

/** Editorial hero — a complete Andhra thali, square so the rim stays whole. */
export const ANDHRA_THALI_IMAGE: FoodImage = {
  src: "/food/andhra-thali.webp",
  alt: "A complete Andhra thali in steel bowls with rice, pappu, chicken curry, curd rice, pickle and chapati",
  focal: "50% 48%",
};
