// Stage P4 image generation: focused integrity checks for the 20 new recipe images.
// These tests assert file integrity and manifest registration only. They do not
// claim owner approval or physical cooking verification.

import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { RECIPES, RECIPE_COUNT } from "@/lib/data/recipes";
import { RECIPE_IMAGE_MANIFEST } from "@/lib/data/image-manifest";
import { foodImageFor } from "@/lib/data/food-images";

const P4_IDS = [
  "meaty-egg-cups",
  "butter-garlic-herb-chicken",
  "lemon-fried-chicken",
  "coconut-fried-chicken",
  "walnut-honey-chicken",
  "chicken-breast-drumstick-leaves",
  "chicken-mince-carrot-balls",
  "garlic-chilli-chicken",
  "chicken-bhuna-masala",
  "tandoori-chicken-pasta",
  "chicken-noodle-soup",
  "peanut-dhaniya-anda-masala",
  "fried-salmon-potato-salad",
  "soya-potato-patties",
  "soya-pav-bhaji",
  "chickpea-masala-rice",
  "paneer-cheese-grill-sandwich",
  "chocolate-protein-porridge",
  "chocolate-chia-pudding",
  "peanut-butter-choc-chip-balls",
];

const PROVENANCE =
  "AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.";

const FOOD_DIR = join(process.cwd(), "public", "food");

function webpSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  expect(b.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(b.subarray(8, 12).toString("ascii")).toBe("WEBP");
  const chunk = b.subarray(12, 16).toString("ascii");
  if (chunk === "VP8 ") {
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  }
  throw new Error(`unknown WebP chunk ${chunk}`);
}

describe("Stage P4 image generation", () => {
  it("registers all 264 recipes with no missing or extra manifest entries", () => {
    const keys = Object.keys(RECIPE_IMAGE_MANIFEST);
    expect(RECIPE_COUNT).toBe(264);
    expect(keys.length).toBe(264);
    const recipeIds = new Set(RECIPES.map((r) => r.id));
    for (const r of RECIPES) {
      expect(RECIPE_IMAGE_MANIFEST[r.id], r.id).toBeDefined();
    }
    for (const k of keys) {
      expect(recipeIds.has(k), k).toBe(true);
    }
  });

  it("describes every Stage P4 entry with the approved fields and provenance", () => {
    for (const id of P4_IDS) {
      const record = RECIPE_IMAGE_MANIFEST[id as keyof typeof RECIPE_IMAGE_MANIFEST];
      expect(record, id).toBeDefined();
      if (!record) throw new Error(id);
      expect(record.src, id).toBe(`/food/${id}.webp`);
      expect(record.telugu, id).toBe("");
      expect(record.focal, id).toBe("50% 50%");
      expect(record.width, id).toBe(1184);
      expect(record.height, id).toBe(880);
      expect(record.aspectRatio, id).toBe("1.3455");
      expect(record.provenance, id).toBe(PROVENANCE);
      expect(record.verification, id).toBe("verified");
      expect(record.alt.length, id).toBeGreaterThan(20);
      expect(record.alt, id).not.toMatch(/undefined|placeholder|TODO/i);
      expect(foodImageFor(id)?.src, id).toBe(record.src);
    }
  });

  it("has an intact 1184x880 WebP file for every Stage P4 entry", () => {
    const hashes = new Set<string>();
    for (const id of P4_IDS) {
      const path = join(FOOD_DIR, `${id}.webp`);
      expect(existsSync(path), id).toBe(true);
      expect(webpSize(path), id).toEqual({ width: 1184, height: 880 });
      const sha = createHash("sha256").update(readFileSync(path)).digest("hex");
      expect(hashes.has(sha), id).toBe(false);
      hashes.add(sha);
    }
    expect(hashes.size).toBe(20);
  });

  it("keeps 267 WebP files in public/food and every manifest source present", () => {
    const files = readdirSync(FOOD_DIR).filter((f) => f.endsWith(".webp"));
    expect(files.length).toBe(267);
    for (const record of Object.values(RECIPE_IMAGE_MANIFEST)) {
      expect(existsSync(join(FOOD_DIR, record.src.replace(/^\/food\//, ""))), record.src).toBe(true);
    }
  });
});
