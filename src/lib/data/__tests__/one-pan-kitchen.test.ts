import { describe, expect, it } from "vitest";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import { FOOD_IMAGES } from "@/lib/data/food-images";
import { RECIPE_IMAGE_MANIFEST } from "@/lib/data/image-manifest";
import { searchRecipes } from "@/lib/engine/search";

const COLLECTION = "livezy-one-pan";
const onePan = RECIPES.filter((r) => r.collectionId === COLLECTION);

describe("One-Pan Kitchen collection", () => {
  it("has exactly ten stable recipes in three chapters", () => {
    expect(onePan).toHaveLength(10);
    expect(new Set(onePan.map((r) => r.id)).size).toBe(10);
    expect(onePan.filter((r) => r.chapter === "Chicken & Rice")).toHaveLength(3);
    expect(onePan.filter((r) => r.chapter === "Vegetarian Skillets")).toHaveLength(5);
    expect(onePan.filter((r) => r.chapter === "Egg Creations")).toHaveLength(2);
  });

  it("uses the approved display names", () => {
    expect(onePan.map((r) => r.name)).toEqual([
      "One-Pot Tandoori Chicken Rice",
      "Pepper Chicken & Potato Pot",
      "Lemon Pepper Chicken",
      "Onion Tomato Paneer",
      "Coconut Lime Tawa Paneer",
      "Pepper Bhindi Fry",
      "Coconut Cabbage Stir-Fry",
      "Garlic Pepper Mushrooms",
      "Cauliflower Egg Fried Rice",
      "Brinjal Omelette Rings",
    ]);
  });

  it("keeps external creator branding out of collection-facing copy", () => {
    for (const r of onePan) {
      const copy = [r.name, r.description, ...(r.aliases ?? []), r.chapter ?? ""]
        .join(" ")
        .toLowerCase();
      expect(copy).not.toContain("livezy");
    }
  });

  it("keeps prep, cook, rest and total time consistent", () => {
    for (const r of onePan) {
      expect(r.prepMin).toBeTypeOf("number");
      expect(r.cookMin).toBeTypeOf("number");
      expect(r.restMin).toBeTypeOf("number");
      expect((r.prepMin ?? 0) + (r.cookMin ?? 0) + (r.restMin ?? 0)).toBe(r.timeMin);
      expect(r.testStatus).toBe("estimated");
    }
  });

  it("scales the four-serving tandoori ingredients exactly", () => {
    const r = getRecipe("livezy-tandoori-rice")!;
    const scaled = (id: string, servings: number) => {
      const line = r.ingredients.find((ri) => ri.ingredientId === id)!;
      return (line.qty * servings) / r.servings;
    };
    expect(scaled("chicken-breast", 4)).toBe(600);
    expect(scaled("rice", 4)).toBe(280);
    expect(scaled("curd", 4)).toBe(100);
    expect(scaled("water", 4)).toBe(500);
  });

  it("keeps the no-oil and no-rice claims true", () => {
    const noOil = getRecipe("livezy-pepper-chicken-potato")!;
    expect(noOil.ingredients.some((ri) => /oil/.test(ri.ingredientId))).toBe(false);
    const noRice = getRecipe("livezy-cauliflower-egg")!;
    expect(noRice.ingredients.some((ri) => ri.ingredientId === "rice")).toBe(false);
  });

  it("has a manifest photograph at recipe-card and hero resolution", () => {
    for (const r of onePan) {
      const record = RECIPE_IMAGE_MANIFEST[r.id];
      expect(record, r.id).toBeDefined();
      expect(record!.width).toBeGreaterThanOrEqual(1184);
      expect(record!.height).toBeGreaterThanOrEqual(880);
      expect(record!.alt.length).toBeGreaterThan(20);
      expect(record!.provenance).toContain("AI-generated");
      expect(FOOD_IMAGES[r.id]?.src).toBe(record!.src);
    }
  });

  it("is reachable from search and keeps creator credit in the data", () => {
    const results = searchRecipes("one pan");
    expect(results.filter((r) => r.collectionId === COLLECTION)).toHaveLength(10);
    for (const r of onePan) {
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      expect(r.adaptationNote ?? r.adaptation).toBeTruthy();
    }
    expect(onePan.filter((r) => r.sourceCreator ?? r.creatorCredit ?? r.creator)).toHaveLength(2);
  });
});
