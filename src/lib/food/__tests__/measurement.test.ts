import { describe, expect, it } from "vitest";
import { INGREDIENTS, searchIngredients } from "@/lib/data/ingredients";
import { resolveIngredientId } from "@/lib/food/identity-map";
import {
  createMeasurementCatalog,
  DEFAULT_MEASUREMENT_CATALOG,
  EMPTY_MEASUREMENT_CATALOG,
  resolveMeasurement,
  resolveMeasurementGrams,
} from "@/lib/food/measurement-resolver";
import { resolveEdiblePortion } from "@/lib/food/edible-portion";
import {
  GRAMS_PER_KG,
  GRAMS_PER_MG,
  ML_PER_L,
  ML_PER_TBSP,
  ML_PER_TSP,
  isValidQuantity,
  massToGrams,
  volumeToMillilitres,
} from "@/lib/food/unit-conversion";
import type {
  DensityEntry,
  MeasurementCatalog,
  PieceMassEntry,
} from "@/lib/food/measurement-types";

// ── Independent fixtures ──────────────────────────────────────
// These values are test evidence, not production data. Expected results are
// computed by hand from the fixture numbers, never by calling the code under
// test to produce its own expected value.

const FIXTURE_SOURCE = { name: "Phase 1B.2 test fixture (independent)" };

const density = (
  ingredientId: string,
  gramsPerMl: number,
  preparation?: DensityEntry["preparation"],
): DensityEntry => ({
  ingredientId,
  gramsPerMl,
  preparation,
  source: FIXTURE_SOURCE,
  confidence: "verified",
});

const piece = (
  ingredientId: string,
  grams: number,
  size?: PieceMassEntry["size"],
  confidence: PieceMassEntry["confidence"] = "verified",
): PieceMassEntry => ({
  ingredientId,
  grams,
  unit: "piece",
  size,
  source: FIXTURE_SOURCE,
  confidence,
});

const FIXTURE_CATALOG: MeasurementCatalog = {
  densities: [
    density("rice", 0.85, "raw"), // 1 ml raw rice = 0.85 g
    density("rice", 1.0, "cooked"), // cooked rice is denser (water)
    density("atta", 0.53),
    density("oil", 0.92),
  ],
  pieceMasses: [
    piece("onion", 100, "small"),
    piece("onion", 150, "medium"),
    piece("onion", 220, "large"),
    piece("tomato", 100, "medium"),
    piece("banana", 120),
  ],
  householdCapacities: [],
  ediblePortions: [],
};

const q = (quantity: number, unit: Parameters<typeof resolveMeasurement>[0]["unit"]) => ({
  quantity,
  unit,
});

// ── Unit conversion constants ─────────────────────────────────
describe("unit-conversion — mathematical factors", () => {
  it("defines exact mass and volume factors", () => {
    expect(GRAMS_PER_KG).toBe(1000);
    expect(GRAMS_PER_MG).toBe(0.001);
    expect(ML_PER_L).toBe(1000);
    expect(ML_PER_TSP).toBe(5);
    expect(ML_PER_TBSP).toBe(15);
  });

  it("converts mass to grams", () => {
    expect(massToGrams(1, "kg")).toBe(1000);
    expect(massToGrams(2.5, "kg")).toBe(2500);
    expect(massToGrams(0.125, "kg")).toBe(125);
    expect(massToGrams(500, "mg")).toBe(0.5);
    expect(massToGrams(0, "g")).toBe(0);
    expect(massToGrams(1234567, "g")).toBe(1234567);
  });

  it("converts volume to millilitres", () => {
    expect(volumeToMillilitres(2.5, "l")).toBe(2500);
    expect(volumeToMillilitres(750, "ml")).toBe(750);
    expect(volumeToMillilitres(2, "tsp")).toBe(10);
    expect(volumeToMillilitres(3, "tbsp")).toBe(45);
  });

  it("accepts zero and rejects negative/NaN quantities", () => {
    expect(isValidQuantity(0)).toBe(true);
    expect(isValidQuantity(12.5)).toBe(true);
    expect(isValidQuantity(-1)).toBe(false);
    expect(isValidQuantity(Number.NaN)).toBe(false);
    expect(isValidQuantity(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

// ── Mass measurements through the resolver ────────────────────
describe("resolver — mass", () => {
  it("resolves g, kg and mg exactly", () => {
    expect(resolveMeasurement(q(250, "g"))).toMatchObject({ outcome: "resolved", grams: 250 });
    expect(resolveMeasurement(q(1.5, "kg"))).toMatchObject({ outcome: "resolved", grams: 1500 });
    expect(resolveMeasurement(q(500, "mg"))).toMatchObject({ outcome: "resolved", grams: 0.5 });
  });

  it("resolves zero without inventing a value", () => {
    expect(resolveMeasurement(q(0, "g"))).toMatchObject({ outcome: "resolved", grams: 0 });
  });

  it("rejects negative quantities", () => {
    const result = resolveMeasurement(q(-5, "g"));
    expect(result.outcome).toBe("invalid_input");
    expect(result.grams).toBeUndefined();
  });

  it("rejects non-finite quantities", () => {
    expect(resolveMeasurement(q(Number.NaN, "g")).outcome).toBe("invalid_input");
    expect(resolveMeasurement(q(Number.POSITIVE_INFINITY, "kg")).outcome).toBe("invalid_input");
  });

  it("handles very large values deterministically", () => {
    expect(resolveMeasurement(q(1_000_000, "g")).grams).toBe(1_000_000);
  });
});

// ── Volume and ingredient-specific density ────────────────────
describe("resolver — volume and density", () => {
  it("resolves millilitres to grams only with a density", () => {
    const result = resolveMeasurement({ ...q(100, "ml"), ingredientId: "oil" }, FIXTURE_CATALOG);
    expect(result.outcome).toBe("resolved");
    expect(result.grams).toBeCloseTo(92); // 100 × 0.92, hand-computed
  });

  it("resolves litres through density", () => {
    const result = resolveMeasurement({ ...q(0.5, "l"), ingredientId: "oil" }, FIXTURE_CATALOG);
    expect(result.grams).toBeCloseTo(460); // 500 ml × 0.92
  });

  it("uses metric spoons, not a universal 15 g/5 g food weight", () => {
    const tbsp = resolveMeasurement({ ...q(1, "tbsp"), ingredientId: "oil" }, FIXTURE_CATALOG);
    const tsp = resolveMeasurement({ ...q(2, "tsp"), ingredientId: "oil" }, FIXTURE_CATALOG);
    expect(tbsp.grams).toBeCloseTo(13.8); // 15 ml × 0.92 — NOT 15 g
    expect(tsp.grams).toBeCloseTo(9.2); // 10 ml × 0.92 — NOT 10 g
  });

  it("resolves a cup only when capacity is explicit", () => {
    const result = resolveMeasurement(
      { ...q(1, "cup"), ingredientId: "rice", capacityMl: 240 },
      FIXTURE_CATALOG,
    );
    expect(result.outcome).toBe("resolved");
    expect(result.grams).toBeCloseTo(204); // 240 ml × 0.85
  });

  it("resolves a cup through an explicit catalog capacity", () => {
    const catalog: MeasurementCatalog = {
      ...FIXTURE_CATALOG,
      householdCapacities: [
        { unit: "cup", millilitres: 200, source: FIXTURE_SOURCE, confidence: "verified" },
      ],
    };
    const result = resolveMeasurement({ ...q(1, "cup"), ingredientId: "atta" }, catalog);
    expect(result.grams).toBeCloseTo(106); // 200 × 0.53
  });

  it("leaves a cup unresolved with no capacity at all", () => {
    const result = resolveMeasurement({ ...q(1, "cup"), ingredientId: "rice" }, FIXTURE_CATALOG);
    expect(result.outcome).toBe("unresolved");
    expect(result.grams).toBeUndefined();
  });

  it("leaves katori and glass unresolved without explicit capacity", () => {
    expect(resolveMeasurement({ ...q(1, "katori"), ingredientId: "rice" }, FIXTURE_CATALOG).outcome)
      .toBe("unresolved");
    expect(resolveMeasurement({ ...q(1, "glass"), ingredientId: "rice" }, FIXTURE_CATALOG).outcome)
      .toBe("unresolved");
  });

  it("leaves volume unresolved when the ingredient has no density", () => {
    const result = resolveMeasurement({ ...q(1, "cup"), ingredientId: "paneer", capacityMl: 240 }, FIXTURE_CATALOG);
    expect(result.outcome).toBe("unresolved");
    expect(result.reason).toMatch(/density/i);
  });

  it("uses catalogued densities and never invents a cup size", () => {
    const oil = resolveMeasurement({ ...q(1, "tbsp"), ingredientId: "oil" });
    expect(oil.outcome).toBe("estimated");
    expect(oil.grams).toBeCloseTo(13.65); // 15 ml × 0.91

    // A cup still needs an explicit capacity, even with a density.
    expect(resolveMeasurement({ ...q(1, "cup"), ingredientId: "oil" }).outcome).toBe("unresolved");
    // An ingredient with no density stays unresolved.
    const paneer = resolveMeasurement({ ...q(1, "cup"), ingredientId: "paneer", capacityMl: 240 });
    expect(paneer.outcome).toBe("unresolved");
    expect(paneer.reason).toMatch(/density/i);
    expect(resolveMeasurement({ ...q(100, "ml"), ingredientId: "paneer" }).outcome).toBe("unresolved");
  });
});

// ── Piece conversion ─────────────────────────────────────────
describe("resolver — piece conversion", () => {
  it("uses a verified piece mass from the live catalog (egg)", () => {
    const result = resolveMeasurement({ ...q(1.5, "piece"), ingredientId: "egg" });
    expect(result.outcome).toBe("resolved");
    expect(result.grams).toBeCloseTo(75); // 1.5 × 50 g verified
  });

  it("marks legacy avgPieceG produce as estimated, never verified", () => {
    const result = resolveMeasurement({ ...q(2, "piece"), ingredientId: "onion" });
    expect(result.outcome).toBe("estimated");
    expect(result.confidence).toBe("estimated");
    expect(result.grams).toBeCloseTo(240); // 2 × 120 g legacy
  });

  it("uses verified fixture piece masses for onion and tomato", () => {
    const onion = resolveMeasurement({ ...q(2, "piece"), ingredientId: "onion", size: "medium" }, FIXTURE_CATALOG);
    const tomato = resolveMeasurement({ ...q(2, "piece"), ingredientId: "tomato", size: "medium" }, FIXTURE_CATALOG);
    expect(onion).toMatchObject({ outcome: "resolved", grams: 300 }); // 2 × 150
    expect(tomato).toMatchObject({ outcome: "resolved", grams: 200 }); // 2 × 100
    expect(onion.grams).not.toBe(tomato.grams); // 1 onion ≠ 1 tomato
  });

  it("keeps small, medium and large piece weights separate", () => {
    const small = resolveMeasurement({ ...q(1, "piece"), ingredientId: "onion", size: "small" }, FIXTURE_CATALOG);
    const medium = resolveMeasurement({ ...q(1, "piece"), ingredientId: "onion", size: "medium" }, FIXTURE_CATALOG);
    const large = resolveMeasurement({ ...q(1, "piece"), ingredientId: "onion", size: "large" }, FIXTURE_CATALOG);
    expect([small.grams, medium.grams, large.grams]).toEqual([100, 150, 220]);
  });

  it("returns unresolved when no piece mass exists", () => {
    const result = resolveMeasurement({ ...q(1, "piece"), ingredientId: "paneer" });
    expect(result.outcome).toBe("unresolved");
    expect(result.grams).toBeUndefined();
  });

  it("returns unresolved for an unlisted size when only other sizes exist", () => {
    const catalog: MeasurementCatalog = {
      ...FIXTURE_CATALOG,
      pieceMasses: [piece("onion", 150, "medium")],
    };
    const result = resolveMeasurement({ ...q(1, "piece"), ingredientId: "onion", size: "large" }, catalog);
    expect(result.outcome).toBe("unresolved");
  });

  it("requires an ingredient for piece measurements", () => {
    expect(resolveMeasurement(q(1, "piece")).outcome).toBe("unresolved");
  });

  it("resolves a garlic clove and a noodle packet from estimated catalog masses", () => {
    const clove = resolveMeasurement({ ...q(1, "clove"), ingredientId: "garlic" });
    expect(clove.outcome).toBe("estimated");
    expect(clove.grams).toBe(3);
    const packet = resolveMeasurement({ ...q(1, "packet"), ingredientId: "noodles" });
    expect(packet.outcome).toBe("estimated");
    expect(packet.grams).toBe(70);
  });

  it("uses the estimated catalog piece mass for a counted brinjal, and still prefers a given size", () => {
    const unspecified = resolveMeasurement({ ...q(1, "piece"), ingredientId: "brinjal" });
    expect(unspecified.outcome).toBe("estimated");
    expect(unspecified.grams).toBe(250);
    const small = resolveMeasurement({ ...q(1, "piece"), ingredientId: "brinjal", size: "small" });
    expect(small.grams).toBe(21);
  });
});

// ── Edible portion ───────────────────────────────────────────
describe("edible portion", () => {
  const bananaRecord = {
    ingredientId: "banana",
    purchasedWeightG: 200,
    edibleFraction: 0.67,
    source: FIXTURE_SOURCE,
    confidence: "verified" as const,
  };

  it("computes edible weight and waste from a fraction", () => {
    const result = resolveEdiblePortion(bananaRecord);
    expect(result.outcome).toBe("resolved");
    expect(result.edibleWeightG).toBeCloseTo(134); // 200 × 0.67
    expect(result.wasteG).toBeCloseTo(66);
    expect(result.edibleWeightG! + result.wasteG!).toBeCloseTo(200);
  });

  it("computes edible weight from an absolute edible weight", () => {
    const result = resolveEdiblePortion(
      { ...bananaRecord, edibleFraction: undefined, edibleWeightG: 130 },
      200,
    );
    expect(result.edibleWeightG).toBe(130);
    expect(result.wasteG).toBe(70);
  });

  it("returns unresolved with no record", () => {
    const result = resolveEdiblePortion(undefined, 200);
    expect(result.outcome).toBe("unresolved");
    expect(result.edibleWeightG).toBeUndefined();
  });

  it("rejects invalid fractions", () => {
    for (const fraction of [0, -0.2, 1.2]) {
      const result = resolveEdiblePortion({ ...bananaRecord, edibleFraction: fraction }, 200);
      expect(result.outcome).toBe("invalid_input");
    }
  });

  it("rejects edible weight greater than purchased weight", () => {
    const result = resolveEdiblePortion(
      { ...bananaRecord, edibleFraction: undefined, edibleWeightG: 250 },
      200,
    );
    expect(result.outcome).toBe("invalid_input");
  });

  it("returns unresolved when a fraction has no purchased weight", () => {
    const result = resolveEdiblePortion(
      { ...bananaRecord, purchasedWeightG: undefined },
    );
    expect(result.outcome).toBe("unresolved");
  });

  it("applies an edible portion through the resolver when asked", () => {
    const catalog: MeasurementCatalog = {
      ...FIXTURE_CATALOG,
      ediblePortions: [bananaRecord],
    };
    const result = resolveMeasurement(
      { ...q(1, "piece"), ingredientId: "banana", applyEdiblePortion: true },
      catalog,
    );
    expect(result.outcome).toBe("resolved");
    expect(result.grams).toBeCloseTo(80.4); // 120 g × 0.67
  });

  it("stays unresolved when edible portion is requested but unrecorded", () => {
    const result = resolveMeasurement(
      { ...q(1, "piece"), ingredientId: "banana", applyEdiblePortion: true },
      FIXTURE_CATALOG,
    );
    expect(result.outcome).toBe("unresolved");
  });

  it("has no edible-portion data in the live catalog", () => {
    expect(DEFAULT_MEASUREMENT_CATALOG.ediblePortions).toEqual([]);
  });
});

// ── Preparation states ───────────────────────────────────────
describe("preparation states", () => {
  it("keeps raw and cooked rice distinct", () => {
    const raw = resolveMeasurement(
      { ...q(1, "cup"), ingredientId: "rice", preparation: "raw", capacityMl: 240 },
      FIXTURE_CATALOG,
    );
    const cooked = resolveMeasurement(
      { ...q(1, "cup"), ingredientId: "rice", preparation: "cooked", capacityMl: 240 },
      FIXTURE_CATALOG,
    );
    expect(raw.grams).toBeCloseTo(204);
    expect(cooked.grams).toBeCloseTo(240);
    expect(raw.grams).not.toBe(cooked.grams);
  });

  it("does not convert raw to cooked without a preparation-specific record", () => {
    const catalog: MeasurementCatalog = {
      ...FIXTURE_CATALOG,
      densities: [density("rice", 0.85, "raw")],
    };
    const result = resolveMeasurement(
      { ...q(1, "cup"), ingredientId: "rice", preparation: "cooked", capacityMl: 240 },
      catalog,
    );
    expect(result.outcome).toBe("unresolved");
  });

  it("falls back only to an unspecified preparation record, never another state", () => {
    const catalog: MeasurementCatalog = {
      ...FIXTURE_CATALOG,
      densities: [density("atta", 0.53)], // no preparation attached
    };
    const result = resolveMeasurement(
      { ...q(1, "cup"), ingredientId: "atta", preparation: "cooked", capacityMl: 240 },
      catalog,
    );
    expect(result.grams).toBeCloseTo(127.2);
  });

  it("rejects an unknown preparation state at runtime", () => {
    const result = resolveMeasurement({
      ...q(100, "g"),
      preparation: "fermented" as never,
    });
    expect(result.outcome).toBe("invalid_input");
  });
});

// ── Catalog construction and safety ──────────────────────────
describe("catalog construction", () => {
  it("carries verified piece masses as verified", () => {
    const catalog = createMeasurementCatalog(INGREDIENTS);
    const egg = catalog.pieceMasses.find((p) => p.ingredientId === "egg");
    expect(egg?.grams).toBe(50);
    expect(egg?.confidence).toBe("verified");
  });

  it("carries legacy avgPieceG as estimated", () => {
    const catalog = createMeasurementCatalog(INGREDIENTS);
    const onion = catalog.pieceMasses.find((p) => p.ingredientId === "onion");
    expect(onion?.grams).toBe(120);
    expect(onion?.confidence).toBe("estimated");
  });

  it("ships catalogued densities (verified water, estimated foods) and no household capacities", () => {
    const ids = DEFAULT_MEASUREMENT_CATALOG.densities.map((d) => d.ingredientId);
    expect(ids).toContain("water");
    expect(ids).toContain("oil");
    expect(ids.length).toBeGreaterThan(1);
    const water = DEFAULT_MEASUREMENT_CATALOG.densities.find((d) => d.ingredientId === "water");
    expect(water?.gramsPerMl).toBe(1);
    expect(water?.confidence).toBe("verified");
    const oil = DEFAULT_MEASUREMENT_CATALOG.densities.find((d) => d.ingredientId === "oil");
    expect(oil?.gramsPerMl).toBe(0.91);
    expect(oil?.confidence).toBe("estimated");
    expect(DEFAULT_MEASUREMENT_CATALOG.householdCapacities).toEqual([]);
  });

  it("resolves nothing ingredient-dependent with an empty catalog", () => {
    expect(
      resolveMeasurement({ ...q(1, "piece"), ingredientId: "egg" }, EMPTY_MEASUREMENT_CATALOG).outcome,
    ).toBe("unresolved");
  });

  it("never silently returns grams for unresolved measurements", () => {
    expect(resolveMeasurementGrams({ ...q(1, "cup"), ingredientId: "rice" })).toBeNull();
    expect(resolveMeasurementGrams(q(100, "g"))).toBe(100);
  });
});

// ── Regression: Phase 1B.1 identity and catalog unchanged ─────
describe("regression — existing food foundation intact", () => {
  it("keeps all ingredient ids unique", () => {
    const ids = INGREDIENTS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps canonical identity resolution working", () => {
    const result = resolveIngredientId("ulli");
    expect(result.outcome).toBe("resolved");
    if (result.outcome === "resolved") {
      expect(result.food.ingredientId).toBe("onion");
    }
  });

  it("keeps existing ingredient search working", () => {
    expect(searchIngredients("tomato").length).toBeGreaterThan(0);
    expect(searchIngredients("paneer").some((i) => i.id === "paneer")).toBe(true);
  });

  it("keeps existing catalog piece data untouched", () => {
    const onion = INGREDIENTS.find((i) => i.id === "onion");
    const egg = INGREDIENTS.find((i) => i.id === "egg");
    expect(onion?.avgPieceG).toBe(120);
    expect(egg?.pieceMass?.grams).toBe(50);
    expect(egg?.pieceMass?.confidence).toBe("verified");
  });
});
