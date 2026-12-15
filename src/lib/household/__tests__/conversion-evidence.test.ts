import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { INGREDIENTS } from "@/lib/data/ingredients";
import { conversionsFor } from "../grocery";

// The client converts with the ingredient catalog; the server converts with
// the seeded public.ingredient_conversions table (migration 0012). These two
// sources must agree, or a purchase would change stock by one number locally
// and by another on the server.

interface Row {
  gramsPerMl: number | null;
  gramsPerPiece: number | null;
  gramsPerPacket: number | null;
}

function seededRows(): Map<string, Row> {
  const sql = readFileSync(
    resolve(process.cwd(), "supabase/migrations/0012_ingredient_conversions.sql"),
    "utf8",
  );
  const rows = new Map<string, Row>();
  const pattern = /^\s*\('([^']+)', ([\d.]+|null), ([\d.]+|null), ([\d.]+|null)\),?$/gm;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(sql)) !== null) {
    const num = (value: string | undefined) => (value === "null" ? null : Number(value));
    rows.set(match[1]!, {
      gramsPerMl: num(match[2]),
      gramsPerPiece: num(match[3]),
      gramsPerPacket: num(match[4]),
    });
  }
  return rows;
}

describe("migration 0012 conversion seed matches the ingredient catalog", () => {
  const seeded = seededRows();

  it("seeds one row per ingredient that carries conversion evidence", () => {
    const expectedIds = INGREDIENTS.filter((ingredient) => {
      const conv = conversionsFor(ingredient.id);
      return (
        conv.gramsPerMl !== undefined ||
        conv.gramsPerPiece !== undefined ||
        conv.gramsPerPacket !== undefined
      );
    }).map((ingredient) => ingredient.id);
    expect([...seeded.keys()].sort()).toEqual(expectedIds.sort());
    expect(seeded.size).toBe(57);
  });

  it("agrees on every density, piece mass and packet mass", () => {
    for (const ingredient of INGREDIENTS) {
      const conv = conversionsFor(ingredient.id);
      const row = seeded.get(ingredient.id);
      if (!row) {
        expect(conv, ingredient.id).toEqual({});
        continue;
      }
      expect(row.gramsPerMl, `${ingredient.id} gramsPerMl`).toBe(conv.gramsPerMl ?? null);
      expect(row.gramsPerPiece, `${ingredient.id} gramsPerPiece`).toBe(conv.gramsPerPiece ?? null);
      expect(row.gramsPerPacket, `${ingredient.id} gramsPerPacket`).toBe(conv.gramsPerPacket ?? null);
    }
  });

  it("has evidence for the foods that used to block partial nutrition", () => {
    for (const id of ["oil", "salt", "turmeric", "milk", "noodles", "brinjal", "garlic"]) {
      expect(seeded.has(id), id).toBe(true);
    }
  });
});
