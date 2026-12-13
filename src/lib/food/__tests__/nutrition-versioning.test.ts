import { describe, expect, it } from "vitest";
import {
  ALLOWED_VERSION_TRANSITIONS,
  canTransitionVersion,
  compareNutritionVersions,
  createNutritionVersion,
  isValidNutritionVersionId,
  recordsForVersion,
  transitionVersion,
  withAdditionalRecords,
  type NutritionDataset,
  type NutritionDatasetVersion,
} from "@/lib/food/nutrition-version";
import type { NutritionRecord, NutritionSource } from "@/lib/food/nutrition-types";

// ── Fixtures ────────────────────────────────────────────────

const SOURCE: NutritionSource = { id: "fixture-source", name: "Fixture source" };

const rec = (overrides: Partial<NutritionRecord> = {}): NutritionRecord => ({
  foodId: "fixture-food",
  nutrientId: "protein",
  amount: { status: "estimated", value: 18 },
  unit: "g",
  basis: { kind: "per_100_g" },
  preparation: "raw",
  sourceId: SOURCE.id,
  verification: "unreviewed",
  version: "nutrition-v1",
  ...overrides,
});

function makeVersion(
  overrides: Partial<NutritionDatasetVersion> = {},
): NutritionDatasetVersion {
  const created = createNutritionVersion({
    id: "nutrition-v1",
    version: "1.0.0",
    description: "Initial fixture dataset",
    changeSummary: "Created from fixture data.",
    sourceIds: [SOURCE.id],
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  if (!created.ok) throw new Error(created.reason);
  return { ...created.version, ...overrides };
}

describe("version creation", () => {
  it("creates a draft version with its sources", () => {
    const result = createNutritionVersion({
      id: "nutrition-v1",
      version: "1.0.0",
      description: "Initial dataset",
      changeSummary: "",
      sourceIds: ["fixture-source"],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.version.status).toBe("draft");
      expect(result.version.sourceIds).toEqual(["fixture-source"]);
    }
  });

  it("does not share the caller's sourceIds array", () => {
    const ids = ["fixture-source"];
    const result = createNutritionVersion({
      id: "nutrition-v1",
      version: "1.0.0",
      description: "Initial dataset",
      changeSummary: "",
      sourceIds: ids,
    });
    if (!result.ok) throw new Error(result.reason);
    ids.push("mutated");
    expect(result.version.sourceIds).toEqual(["fixture-source"]);
  });

  it("rejects invalid version identifiers", () => {
    for (const id of ["", "Nutrition V1", "1.0 version", "Nutrition.V1", "a".repeat(65)]) {
      expect(isValidNutritionVersionId(id)).toBe(false);
      const result = createNutritionVersion({
        id,
        version: "1.0.0",
        description: "d",
        changeSummary: "",
      });
      expect(result.ok).toBe(false);
    }
  });

  it("accepts documented id shapes", () => {
    expect(isValidNutritionVersionId("nutrition-v1")).toBe(true);
    expect(isValidNutritionVersionId("nutrition_2026.01")).toBe(true);
    expect(isValidNutritionVersionId("1")).toBe(true);
  });

  it("requires a description and a change summary string", () => {
    expect(
      createNutritionVersion({ id: "v1", version: "1", description: "  ", changeSummary: "" }).ok,
    ).toBe(false);
    expect(
      createNutritionVersion({
        id: "v1",
        version: "1",
        description: "ok",
        changeSummary: undefined as never,
      }).ok,
    ).toBe(false);
  });
});

describe("version transitions", () => {
  it("documents the legal transition matrix", () => {
    expect(ALLOWED_VERSION_TRANSITIONS.draft).toContain("reviewed");
    expect(ALLOWED_VERSION_TRANSITIONS.reviewed).toContain("released");
    expect(ALLOWED_VERSION_TRANSITIONS.released).toEqual(["deprecated"]);
    expect(ALLOWED_VERSION_TRANSITIONS.deprecated).toEqual([]);
    expect(canTransitionVersion("draft", "released")).toBe(false);
    expect(canTransitionVersion("deprecated", "draft")).toBe(false);
  });

  it("refuses a same-status transition", () => {
    expect(transitionVersion(makeVersion(), "draft").ok).toBe(false);
  });

  it("refuses an illegal transition", () => {
    expect(transitionVersion(makeVersion(), "released").ok).toBe(false);
  });

  it("moves draft → reviewed without mutating the original", () => {
    const draft = makeVersion();
    const result = transitionVersion(draft, "reviewed", { now: "2026-02-01T00:00:00.000Z" });
    expect(result.ok).toBe(true);
    expect(draft.status).toBe("draft");
    if (result.ok) {
      expect(result.version.status).toBe("reviewed");
      expect(result.version.reviewedAt).toBe("2026-02-01T00:00:00.000Z");
    }
  });

  it("blocks release without records", () => {
    const reviewed = makeVersion({ status: "reviewed" });
    expect(transitionVersion(reviewed, "released").ok).toBe(false);
  });

  it("blocks release when no records belong to the version", () => {
    const reviewed = makeVersion({ status: "reviewed" });
    const result = transitionVersion(reviewed, "released", {
      records: [rec({ version: "nutrition-v2" })],
    });
    expect(result.ok).toBe(false);
  });

  it("blocks release when records have validation errors", () => {
    const reviewed = makeVersion({ status: "reviewed" });
    const result = transitionVersion(reviewed, "released", {
      records: [rec({ amount: { status: "estimated", value: -2 } as never })],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues).toContain("negative_value");
  });

  it("blocks release without a cited source", () => {
    const reviewed = makeVersion({ status: "reviewed", sourceIds: [] });
    const result = transitionVersion(reviewed, "released", { records: [rec()] });
    expect(result.ok).toBe(false);
  });

  it("blocks release when a cited source is unknown", () => {
    const reviewed = makeVersion({ status: "reviewed" });
    const result = transitionVersion(reviewed, "released", {
      records: [rec()],
      sources: [],
    });
    expect(result.ok).toBe(false);
  });

  it("releases a reviewed, valid, sourced version", () => {
    const reviewed = makeVersion({ status: "reviewed" });
    const result = transitionVersion(reviewed, "released", {
      records: [rec()],
      sources: [SOURCE],
      now: "2026-03-01T00:00:00.000Z",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.version.status).toBe("released");
  });

  it("allows a released version to be deprecated and nothing else", () => {
    const released = makeVersion({ status: "released" });
    expect(transitionVersion(released, "deprecated").ok).toBe(true);
    expect(transitionVersion(released, "reviewed").ok).toBe(false);
    expect(transitionVersion(makeVersion({ status: "deprecated" }), "draft").ok).toBe(false);
  });
});

describe("version comparison", () => {
  it("reports added, removed, changed and unchanged values deterministically", () => {
    const previous = [
      rec({ nutrientId: "protein" }),
      rec({ nutrientId: "fat", amount: { status: "estimated", value: 5 } }),
    ];
    const next = [
      rec({
        nutrientId: "protein",
        amount: { status: "verified", value: 18 },
        verification: "reviewed",
        version: "nutrition-v2",
      }),
      rec({
        nutrientId: "fiber",
        amount: { status: "estimated", value: 2 },
        version: "nutrition-v2",
      }),
    ];

    const changes = compareNutritionVersions(previous, next);
    expect(changes.map((c) => [c.nutrientId, c.kind])).toEqual([
      ["fat", "removed"],
      ["fiber", "added"],
      ["protein", "changed"],
    ]);
    const protein = changes.find((c) => c.nutrientId === "protein");
    expect(protein?.statusChanged).toBe(true);
  });

  it("ignores identical values", () => {
    expect(compareNutritionVersions([rec()], [rec()])).toEqual([]);
  });

  it("treats a different basis as a distinct record", () => {
    const changes = compareNutritionVersions(
      [rec()],
      [rec({ basis: { kind: "per_100_ml" } })],
    );
    expect(changes.map((c) => c.kind).sort()).toEqual(["added", "removed"]);
  });
});

describe("dataset history", () => {
  const v1 = makeVersion();
  const v2 = makeVersion({ id: "nutrition-v2", version: "2.0.0", description: "Second dataset" });

  const base: NutritionDataset = {
    version: v1,
    records: [rec()],
    sources: [SOURCE],
  };

  it("adds records without mutating the existing dataset", () => {
    const added = withAdditionalRecords(base, [
      rec({ version: "nutrition-v2", amount: { status: "estimated", value: 20 } }),
    ]);
    expect(base.records).toHaveLength(1);
    expect(added.records).toHaveLength(2);
    expect(base.records[0]).toBe(added.records[0]);
  });

  it("keeps historical version records distinguishable", () => {
    const added = withAdditionalRecords(base, [
      rec({ version: "nutrition-v2", amount: { status: "estimated", value: 20 } }),
    ]);
    expect(recordsForVersion(added, "nutrition-v1")).toHaveLength(1);
    expect(recordsForVersion(added, "nutrition-v2")).toHaveLength(1);
    expect(recordsForVersion(added, v2.id)[0]?.amount.value).toBe(20);
  });

  it("shows a version diff between stored datasets", () => {
    const next: NutritionDataset = {
      version: v2,
      records: [rec({ version: "nutrition-v2", amount: { status: "estimated", value: 19 } })],
      sources: [SOURCE],
    };
    const changes = compareNutritionVersions(
      recordsForVersion(base, v1.id),
      recordsForVersion(next, v2.id),
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]?.kind).toBe("changed");
    expect(changes[0]?.previous?.amount.value).toBe(18);
    expect(changes[0]?.next?.amount.value).toBe(19);
  });
});
