// ─────────────────────────────────────────────────────────────
// RUCHI — the signature thali
// ─────────────────────────────────────────────────────────────
// A curated top-down table of dishes from the real recipe catalog.
// Every entry points at a recipe that exists and has a photograph, so
// the table can never advertise a dish the app cannot cook.

import { getRecipe } from "@/lib/data/recipes";
import { foodImageFor, type FoodImage } from "@/lib/data/food-images";
import type { Recipe } from "@/lib/types";

export interface ThaliDish {
  recipeId: string;
  recipe: Recipe;
  image: FoodImage;
  /** Short editorial line for the table label. */
  short: string;
  accent: string;
}

const ORDER: { recipeId: string; short: string; accent: string }[] = [
  { recipeId: "dum-chicken-biryani", short: "Sunday centrepiece", accent: "#b2471f" },
  { recipeId: "andhra-chicken-curry", short: "Fiery, curry-leaf heavy", accent: "#8f3d1a" },
  { recipeId: "tomato-pappu", short: "Everyday comfort dal", accent: "#8b6526" },
  { recipeId: "paneer-butter-masala", short: "Silky, mild, crowd-pleaser", accent: "#c9562b" },
  { recipeId: "masala-dosa", short: "Crisp with potato masala", accent: "#a86b22" },
  { recipeId: "idli", short: "Steamed, soft, 3-ingredient", accent: "#5f612c" },
  { recipeId: "pesarattu", short: "Green gram, ginger forward", accent: "#35452d" },
  { recipeId: "veg-pulao", short: "One pot, weekday fast", accent: "#858744" },
  { recipeId: "egg-rice", short: "Ten-minute lunch", accent: "#b2471f" },
  { recipeId: "curd-rice", short: "Cooling finish", accent: "#5f612c" },
];

export const THALI_DISHES: ThaliDish[] = ORDER.flatMap((entry) => {
  const recipe = getRecipe(entry.recipeId);
  const image = foodImageFor(entry.recipeId);
  if (!recipe || !image) return [];
  return [{ ...entry, recipe, image }];
});
