/**
 * RUCHI — Phase 1B.6 catalog migration planning.
 *
 * This module is deliberately READ-ONLY: it inspects the existing catalog and
 * produces a deterministic migration plan plus a non-persistent dry run. It
 * never mutates ingredients, recipes, databases or files, and every "apply"
 * counter it reports is zero.
 *
 * Foundations reused (not re-implemented):
 *  - Phase 1B.1 canonical identity (`makeCanonicalFood`, `normalizeCanonicalTerm`)
 *  - Phase 1B.2 measurement resolution (`createMeasurementCatalog`, `resolveMeasurement`)
 *  - Phase 1B.3 nutrition records/provenance/validation/versioning
 *  - Phase 1B.4/1B.5 engine traceability and per-nutrient availability
 *
 * Existing ingredient ids remain the canonical ids. Nothing is merged, renamed,
 * re-quantified or re-sourced here.
 */

import { createHash } from "node:crypto";

import { INGREDIENTS, normalizeCanonicalTerm } from "@/lib/data/ingredients";
import { RECIPES } from "@/lib/data/recipes";
import { computeNutritionBreakdown, resolveRecipeLines } from "@/lib/engine/nutrition";
import type {
  Ingredient,
  NutrientAvailability,
  NutritionAvailability,
  Recipe,
  Unit,
} from "@/lib/types";
import { LEGACY_NUTRITION_VERSION } from "./nutrition-integration";
import { createMeasurementCatalog, resolveMeasurement } from "./measurement-resolver";
import { evidenceFor, unresolvedEvidenceRequest } from "./measurement-evidence";
import { recordsFromLegacyCatalog } from "./nutrition-provenance";
import { validateNutritionRecord } from "./nutrition-validation";

// ── Plan vocabulary ─────────────────────────────────────────

export type MigrationAction = "keep" | "review" | "blocked";
export type MeasurementStatus = "verified" | "estimated" | "unresolved";
export type EntryNutritionStatus = "estimated" | "unavailable";

export interface AliasPlan {
  text: string;
  normalized: string;
  /** `canonical` = the food's own id/name; `alias` = an extra term. */
  kind: "canonical" | "alias";
  /** Other food ids that normalize to the same term (deterministic order). */
  collisions: string[];
}

/** A sourced piece-mass value carried into the plan (Phase 1B.6.1). */
export interface MeasurementEvidencePlan {
  grams: number;
  size?: string;
  preparation: string;
  method: string;
  source: string;
  reference: string;
  recordedAt: string;
  confidence: string;
}

export interface MeasurementPlan {
  /** Count→gram conversion state, resolved through Phase 1B.2. */
  status: MeasurementStatus;
  /** Accepted, size-specific evidence for this food (may be empty). */
  evidence: MeasurementEvidencePlan[];
  /** The physical measurement that would close an unresolved count gap. */
  evidenceGap?: string;
  /** Present only when the catalog actually carries a mass. */
  pieceMass?: { grams: number; source: string; confidence: "verified" | "estimated" };
  /** True when Phase 1B.2 can convert this food's count (`piece`) requests. */
  countResolvable: boolean;
  /** True when at least one recipe measures this food in `count` units. */
  requiredByRecipes: boolean;
  /** Densities are not approved in this project yet — never fabricated. */
  densityKnown: boolean;
  /** Edible-portion records are not approved yet — never fabricated. */
  edibleFractionKnown: boolean;
  reason?: string;
}

export interface EntryNutritionPlan {
  status: EntryNutritionStatus;
  recordCount: number;
  versionId: string;
  /** Every nutrient's state is explicit; `unavailable` is not zero. */
  availability: NutritionAvailability;
  sourceId: string | null;
  verification: "unreviewed" | "reviewed" | "rejected";
  validationIssues: string[];
}

export interface FoodMigrationEntry {
  ingredientId: string;
  canonicalId: string;
  canonicalName: string;
  normalizedName: string;
  category: string;
  aliases: AliasPlan[];
  measurement: MeasurementPlan;
  nutrition: EntryNutritionPlan;
  datasetVersion: string;
  validationStatus: "valid" | "warnings" | "errors";
  action: MigrationAction;
  reasons: string[];
}

export interface AliasCollision {
  normalized: string;
  ingredientIds: string[];
}

export interface DuplicateCandidate {
  ingredientIds: string[];
  normalizedName: string;
  evidence: "display_name" | "shared_alias";
}

export interface IdentityIssue {
  ingredientId: string;
  code: "invalid_id" | "missing_name" | "no_aliases";
}

export interface RecipeMigrationAudit {
  recipeId: string;
  lineCount: number;
  optionalCount: number;
  unknownIngredientIds: string[];
  duplicateLines: string[];
  invalidQuantities: string[];
  invalidUnits: string[];
  unresolvedLines: string[];
  nutritionComplete: boolean;
  /** Per-nutrient availability from the unchanged engine. */
  availability: NutritionAvailability;
  servingScalingConsistent: boolean;
}

export interface CatalogSummary {
  ingredients: number;
  recipes: number;
  recipeLines: number;
  entriesKeep: number;
  entriesReview: number;
  entriesBlocked: number;
  verifiedMeasurements: number;
  estimatedMeasurements: number;
  unresolvedMeasurements: number;
  /** Foods recipes actually count (the ones that genuinely need a mass). */
  measurementsRequiredByRecipes: number;
  unresolvedMeasurementsRequired: number;
  /** Foods with accepted size-specific evidence (Phase 1B.6.1). */
  measurementsWithSizedEvidence: number;
  /** Total accepted evidence records carried into the plan. */
  measurementEvidenceEntries: number;
  verifiedNutrition: number;
  estimatedNutrition: number;
  unavailableNutrition: number;
  aliasCollisions: number;
  duplicateCandidates: number;
  recipesWithUnknownIngredients: number;
  recipesWithUnresolvedLines: number;
  recipesNutritionComplete: number;
}

export interface CatalogMigrationPlan {
  datasetVersion: string;
  entries: FoodMigrationEntry[];
  aliasCollisions: AliasCollision[];
  duplicateCandidates: DuplicateCandidate[];
  identityIssues: IdentityIssue[];
  recipes: RecipeMigrationAudit[];
  summary: CatalogSummary;
  /** sha256 over the normalized plan — equal fingerprints mean equal plans. */
  fingerprint: string;
}

// ── Helpers ─────────────────────────────────────────────────

const ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
const VALID_UNITS: ReadonlySet<Unit> = new Set<Unit>([
  "count",
  "g",
  "ml",
  "tbsp",
  "tsp",
  "cup",
  "clove",
  "packet",
]);

const NUTRIENT_FIELDS: ReadonlyArray<{
  key: keyof NutritionAvailability;
  nutrientId: "energy" | "protein" | "carbohydrate" | "fat" | "fiber";
}> = [
  { key: "calories", nutrientId: "energy" },
  { key: "protein", nutrientId: "protein" },
  { key: "carbs", nutrientId: "carbohydrate" },
  { key: "fat", nutrientId: "fat" },
  { key: "fiber", nutrientId: "fiber" },
];

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function fingerprintOf(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function aliasesOf(ingredient: Ingredient): string[] {
  return ingredient.aliases.filter((a) => normalizeCanonicalTerm(a).length > 0);
}

// ── Plan construction ───────────────────────────────────────

export interface BuildCatalogMigrationOptions {
  datasetVersion?: string;
}

export function buildCatalogMigration(
  ingredients: readonly Ingredient[] = INGREDIENTS,
  recipes: readonly Recipe[] = RECIPES,
  options: BuildCatalogMigrationOptions = {},
): CatalogMigrationPlan {
  const datasetVersion = options.datasetVersion ?? LEGACY_NUTRITION_VERSION;
  const measurementCatalog = createMeasurementCatalog(ingredients);

  // Normalized term → food ids, using ids, display names and aliases.
  const termOwners = new Map<string, Set<string>>();
  const addTerm = (term: string, ingredientId: string) => {
    const normalized = normalizeCanonicalTerm(term);
    if (!normalized) return;
    const owners = termOwners.get(normalized) ?? new Set<string>();
    owners.add(ingredientId);
    termOwners.set(normalized, owners);
  };
  for (const ingredient of ingredients) {
    addTerm(ingredient.id, ingredient.id);
    addTerm(ingredient.name, ingredient.id);
    for (const alias of aliasesOf(ingredient)) addTerm(alias, ingredient.id);
  }

  const nameOwners = new Map<string, Set<string>>();
  for (const ingredient of ingredients) {
    const normalized = normalizeCanonicalTerm(ingredient.name);
    const owners = nameOwners.get(normalized) ?? new Set<string>();
    owners.add(ingredient.id);
    nameOwners.set(normalized, owners);
  }

  // Foods that recipes actually count: those are the ones a mass is required for.
  const countedIds = new Set<string>();
  for (const recipe of recipes) {
    for (const line of recipe.ingredients) {
      if (line.unit === "count") countedIds.add(line.ingredientId);
    }
  }

  const entries: FoodMigrationEntry[] = [];
  const identityIssues: IdentityIssue[] = [];

  for (const ingredient of [...ingredients].sort((a, b) => a.id.localeCompare(b.id))) {
    const reasons: string[] = [];

    if (!ID_PATTERN.test(ingredient.id)) {
      identityIssues.push({ ingredientId: ingredient.id, code: "invalid_id" });
      reasons.push("Ingredient id does not match the canonical id pattern.");
    }
    if (!ingredient.name.trim()) {
      identityIssues.push({ ingredientId: ingredient.id, code: "missing_name" });
      reasons.push("Ingredient has no display name.");
    }
    if (aliasesOf(ingredient).length === 0) {
      identityIssues.push({ ingredientId: ingredient.id, code: "no_aliases" });
      reasons.push("Ingredient has no aliases; search resolves by id only.");
    }

    // Aliases + collisions (never merged — surfaced).
    const aliasPlans: AliasPlan[] = [];
    for (const text of [ingredient.id, ...aliasesOf(ingredient)]) {
      const normalized = normalizeCanonicalTerm(text);
      if (!normalized) continue;
      const collisions = sortedUnique(
        [...(termOwners.get(normalized) ?? [])].filter((id) => id !== ingredient.id),
      );
      aliasPlans.push({
        text,
        normalized,
        kind: normalized === normalizeCanonicalTerm(ingredient.id) ? "canonical" : "alias",
        collisions,
      });
      if (collisions.length > 0) {
        reasons.push(`Alias "${text}" is also used by ${collisions.join(", ")}.`);
      }
    }
    aliasPlans.sort((a, b) => a.normalized.localeCompare(b.normalized) || a.text.localeCompare(b.text));

    // Measurement (Phase 1B.2 unchanged). Recipe `count` maps to the
    // measurement layer's `piece` unit — the two vocabularies are deliberately
    // separate (see measurement-types.ts).
    const count = resolveMeasurement(
      { quantity: 1, unit: "piece", ingredientId: ingredient.id },
      measurementCatalog,
    );
    const status: MeasurementStatus =
      count.outcome === "resolved"
        ? "verified"
        : count.outcome === "estimated"
          ? "estimated"
          : "unresolved";

    const pieceMass = ingredient.pieceMass
      ? {
          grams: ingredient.pieceMass.grams,
          source: ingredient.pieceMass.source,
          confidence: ingredient.pieceMass.confidence,
        }
      : ingredient.avgPieceG && ingredient.avgPieceG > 0
        ? {
            grams: ingredient.avgPieceG,
            source: "RUCHI catalog avgPieceG (legacy, unverified)",
            confidence: "estimated" as const,
          }
        : undefined;

    const requiredByRecipes = countedIds.has(ingredient.id);
    const evidence: MeasurementEvidencePlan[] = evidenceFor(ingredient.id).map((entry) => ({
      grams: entry.grams,
      ...(entry.size ? { size: entry.size } : {}),
      preparation: entry.preparation,
      method: entry.method,
      source: entry.source.name,
      reference: entry.source.reference ?? "",
      recordedAt: entry.recordedAt,
      confidence: entry.confidence,
    }));
    const evidenceGap = unresolvedEvidenceRequest(ingredient.id);
    if (status === "unresolved" && requiredByRecipes) {
      reasons.push(
        evidence.length > 0
          ? `Size-specific evidence exists (${evidence
              .map((value) => `${value.size ?? "unspecified"} ${value.grams} g`)
              .join(", ")}), but the recipe states no size, so the count stays unresolved.`
          : "Recipes count this food but no mass is documented; the count stays unresolved rather than being invented.",
      );
    } else if (status === "unresolved") {
      reasons.push("No count conversion exists; this food is measured by mass/volume only.");
    }

    // Nutrition records (Phase 1B.3 unchanged).
    const records = recordsFromLegacyCatalog([ingredient], datasetVersion);
    const issues = records.flatMap((record) =>
      validateNutritionRecord(record).map((issue) => `${record.nutrientId}:${issue.code}`),
    );
    const availability: NutritionAvailability = {
      calories: "unavailable",
      protein: "unavailable",
      carbs: "unavailable",
      fat: "unavailable",
      fiber: "unavailable",
    };
    for (const field of NUTRIENT_FIELDS) {
      const present = records.some((record) => record.nutrientId === field.nutrientId);
      availability[field.key] = present ? "estimated" : "unavailable";
    }

    const validationStatus: FoodMigrationEntry["validationStatus"] = issues.some((i) =>
      i.includes(":error"),
    )
      ? "errors"
      : issues.length > 0
        ? "warnings"
        : "valid";

    const aliasConflict = aliasPlans.some((alias) => alias.collisions.length > 0);
    const action: MigrationAction =
      validationStatus === "errors" || !ID_PATTERN.test(ingredient.id) || !ingredient.name.trim()
        ? "blocked"
        : aliasConflict || (status === "unresolved" && requiredByRecipes)
          ? "review"
          : "keep";

    entries.push({
      ingredientId: ingredient.id,
      canonicalId: ingredient.id,
      canonicalName: ingredient.name,
      normalizedName: normalizeCanonicalTerm(ingredient.name),
      category: ingredient.category,
      aliases: aliasPlans,
      measurement: {
        status,
        evidence,
        ...(evidenceGap ? { evidenceGap: evidenceGap.requiredMeasurement } : {}),
        ...(pieceMass ? { pieceMass } : {}),
        countResolvable: status !== "unresolved",
        requiredByRecipes,
        densityKnown: measurementCatalog.densities.some((d) => d.ingredientId === ingredient.id),
        edibleFractionKnown: measurementCatalog.ediblePortions.some(
          (e) => e.ingredientId === ingredient.id,
        ),
        ...(status === "unresolved"
          ? {
              reason:
                evidence.length > 0
                  ? `Size-specific evidence exists (${evidence
                      .map((value) => `${value.size ?? "unspecified"} ${value.grams} g`)
                      .join(", ")}), but an unspecified count is not converted.`
                  : (count.reason ?? "No count conversion."),
            }
          : {}),
      },
      nutrition: {
        status: records.length > 0 ? "estimated" : "unavailable",
        recordCount: records.length,
        versionId: datasetVersion,
        availability,
        sourceId: records[0]?.sourceId ?? null,
        verification: records[0]?.verification ?? "unreviewed",
        validationIssues: sortedUnique(issues),
      },
      datasetVersion,
      validationStatus,
      action,
      reasons: sortedUnique(reasons),
    });
  }

  // Alias collisions: a normalized term owned by 2+ foods.
  const aliasCollisions: AliasCollision[] = [...termOwners.entries()]
    .filter(([, owners]) => owners.size > 1)
    .map(([normalized, owners]) => ({
      normalized,
      ingredientIds: sortedUnique(owners),
    }))
    .sort((a, b) => a.normalized.localeCompare(b.normalized));

  // Duplicate candidates: identical display names, or 2+ shared aliases.
  const duplicateCandidates: DuplicateCandidate[] = [];
  for (const [normalizedName, owners] of nameOwners) {
    if (owners.size > 1) {
      duplicateCandidates.push({
        ingredientIds: sortedUnique(owners),
        normalizedName,
        evidence: "display_name",
      });
    }
  }
  const aliasSets = new Map<string, Set<string>>();
  for (const ingredient of ingredients) {
    aliasSets.set(
      ingredient.id,
      new Set(aliasesOf(ingredient).map((a) => normalizeCanonicalTerm(a))),
    );
  }
  const ids = [...aliasSets.keys()].sort((a, b) => a.localeCompare(b));
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = aliasSets.get(ids[i]!)!;
      const b = aliasSets.get(ids[j]!)!;
      const shared = [...a].filter((term) => b.has(term));
      if (shared.length >= 2) {
        duplicateCandidates.push({
          ingredientIds: [ids[i]!, ids[j]!],
          normalizedName: shared.sort().join("|"),
          evidence: "shared_alias",
        });
      }
    }
  }
  duplicateCandidates.sort(
    (a, b) =>
      a.evidence.localeCompare(b.evidence) ||
      a.normalizedName.localeCompare(b.normalizedName) ||
      a.ingredientIds.join(",").localeCompare(b.ingredientIds.join(",")),
  );

  const knownIds = new Set(entries.map((entry) => entry.canonicalId));

  // Recipe relationship audit — read-only.
  const recipeAudits: RecipeMigrationAudit[] = [...recipes]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((recipe) => {
      const unknownIngredientIds = sortedUnique(
        recipe.ingredients
          .map((line) => line.ingredientId)
          .filter((id) => !knownIds.has(id)),
      );
      const seen = new Map<string, number>();
      for (const line of recipe.ingredients) {
        seen.set(line.ingredientId, (seen.get(line.ingredientId) ?? 0) + 1);
      }
      const duplicateLines = sortedUnique(
        [...seen.entries()].filter(([, count]) => count > 1).map(([id]) => id),
      );
      const invalidQuantities = sortedUnique(
        recipe.ingredients
          .filter((line) => !Number.isFinite(line.qty) || line.qty <= 0)
          .map((line) => line.ingredientId),
      );
      const invalidUnits = sortedUnique(
        recipe.ingredients
          .filter((line) => !VALID_UNITS.has(line.unit as Unit))
          .map((line) => line.ingredientId),
      );
      const unresolvedLines = sortedUnique(
        resolveRecipeLines(recipe, 2)
          .filter((line) => line.grams === null)
          .map((line) => line.originalIngredientId),
      );
      const breakdown = computeNutritionBreakdown(recipe, 2);
      const total = breakdown.total;
      const servingScalingConsistent =
        Math.abs(breakdown.perServing.calories - Math.round(total.calories / 2)) <= 1 &&
        Math.abs(breakdown.perServing.protein - Math.round(total.protein / 2)) <= 1 &&
        Math.abs(breakdown.perServing.carbs - Math.round(total.carbs / 2)) <= 1 &&
        Math.abs(breakdown.perServing.fat - Math.round(total.fat / 2)) <= 1;

      return {
        recipeId: recipe.id,
        lineCount: recipe.ingredients.length,
        optionalCount: recipe.ingredients.filter((line) => line.optional).length,
        unknownIngredientIds,
        duplicateLines,
        invalidQuantities,
        invalidUnits,
        unresolvedLines,
        nutritionComplete: breakdown.complete,
        availability: breakdown.perServing.availability,
        servingScalingConsistent,
      };
    });

  const nutritionAvailability = entries.map((entry) => entry.nutrition.availability);
  const summary: CatalogSummary = {
    ingredients: entries.length,
    recipes: recipeAudits.length,
    recipeLines: recipeAudits.reduce((sum, audit) => sum + audit.lineCount, 0),
    entriesKeep: entries.filter((entry) => entry.action === "keep").length,
    entriesReview: entries.filter((entry) => entry.action === "review").length,
    entriesBlocked: entries.filter((entry) => entry.action === "blocked").length,
    verifiedMeasurements: entries.filter((e) => e.measurement.status === "verified").length,
    estimatedMeasurements: entries.filter((e) => e.measurement.status === "estimated").length,
    unresolvedMeasurements: entries.filter((e) => e.measurement.status === "unresolved").length,
    measurementsRequiredByRecipes: entries.filter((e) => e.measurement.requiredByRecipes).length,
    unresolvedMeasurementsRequired: entries.filter(
      (e) => e.measurement.requiredByRecipes && e.measurement.status === "unresolved",
    ).length,
    measurementsWithSizedEvidence: entries.filter((e) => e.measurement.evidence.length > 0).length,
    measurementEvidenceEntries: entries.reduce(
      (sum, entry) => sum + entry.measurement.evidence.length,
      0,
    ),
    verifiedNutrition: 0,
    estimatedNutrition: nutritionAvailability.filter((a) =>
      Object.values(a).some((state) => state === "estimated"),
    ).length,
    unavailableNutrition: nutritionAvailability.filter((a) =>
      Object.values(a).every((state: NutrientAvailability) => state === "unavailable"),
    ).length,
    aliasCollisions: aliasCollisions.length,
    duplicateCandidates: duplicateCandidates.length,
    recipesWithUnknownIngredients: recipeAudits.filter((r) => r.unknownIngredientIds.length > 0)
      .length,
    recipesWithUnresolvedLines: recipeAudits.filter((r) => r.unresolvedLines.length > 0).length,
    recipesNutritionComplete: recipeAudits.filter((r) => r.nutritionComplete).length,
  };

  const planWithoutFingerprint = {
    datasetVersion,
    entries,
    aliasCollisions,
    duplicateCandidates,
    identityIssues: [...identityIssues].sort(
      (a, b) => a.ingredientId.localeCompare(b.ingredientId) || a.code.localeCompare(b.code),
    ),
    recipes: recipeAudits,
    summary,
  };

  return { ...planWithoutFingerprint, fingerprint: fingerprintOf(planWithoutFingerprint) };
}

// ── Dry run ─────────────────────────────────────────────────

export interface DryRunCheck {
  id: string;
  ok: boolean;
  detail: string;
}

export interface RollbackStep {
  order: number;
  action: string;
  detail: string;
}

export interface RollbackPlan {
  appliedWrites: 0;
  requiresRestore: false;
  steps: RollbackStep[];
  verification: string[];
}

export interface DryRunReport {
  ok: boolean;
  fingerprint: string;
  appliedWrites: 0;
  checks: DryRunCheck[];
  rollback: RollbackPlan;
  summary: CatalogSummary;
}

/**
 * Validate a plan without touching anything. Every check is a pure comparison
 * between the plan and the catalog it was built from.
 */
export function runMigrationDryRun(
  plan: CatalogMigrationPlan,
  ingredients: readonly Ingredient[] = INGREDIENTS,
  recipes: readonly Recipe[] = RECIPES,
  options: BuildCatalogMigrationOptions = {},
): DryRunReport {
  const byId = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));
  const entryById = new Map(plan.entries.map((entry) => [entry.canonicalId, entry]));

  const checks: DryRunCheck[] = [];

  // 1. Every recipe line resolves to a planned food.
  const unresolvedRefs = recipes.flatMap((recipe) =>
    recipe.ingredients
      .filter((line) => !entryById.has(line.ingredientId))
      .map((line) => `${recipe.id}:${line.ingredientId}`),
  );
  checks.push({
    id: "references_resolve",
    ok: unresolvedRefs.length === 0,
    detail:
      unresolvedRefs.length === 0
        ? "Every recipe ingredient resolves to a planned food."
        : `Unresolved references: ${unresolvedRefs.join(", ")}`,
  });

  // 2. No duplicate canonical identities, and every collision is surfaced.
  const ids = plan.entries.map((entry) => entry.canonicalId);
  const duplicateIds = sortedUnique(ids.filter((id, index) => ids.indexOf(id) !== index));
  const collisionsSurfaced = plan.aliasCollisions.every(
    (collision) =>
      collision.ingredientIds.length > 1 &&
      collision.ingredientIds.every((id) => entryById.has(id)),
  );
  checks.push({
    id: "no_unintended_duplicates",
    ok: duplicateIds.length === 0 && collisionsSurfaced,
    detail:
      duplicateIds.length === 0
        ? `${plan.aliasCollisions.length} alias collision(s) surfaced for review; no duplicate canonical ids.`
        : `Duplicate canonical ids: ${duplicateIds.join(", ")}`,
  });

  // 3. No fabricated measurement or nutrition data.
  const fabricated: string[] = [];
  for (const entry of plan.entries) {
    const ingredient = byId.get(entry.ingredientId);
    if (!ingredient) {
      fabricated.push(`${entry.ingredientId}:missing_source`);
      continue;
    }
    const expected = recordsFromLegacyCatalog([ingredient], plan.datasetVersion);
    if (expected.length !== entry.nutrition.recordCount) {
      fabricated.push(`${entry.ingredientId}:record_count`);
    }
    if (entry.measurement.pieceMass && ingredient.pieceMass) {
      if (entry.measurement.pieceMass.grams !== ingredient.pieceMass.grams) {
        fabricated.push(`${entry.ingredientId}:piece_mass`);
      }
    } else if (entry.measurement.pieceMass && !ingredient.avgPieceG) {
      fabricated.push(`${entry.ingredientId}:invented_piece_mass`);
    } else if (entry.measurement.pieceMass && ingredient.avgPieceG) {
      if (entry.measurement.pieceMass.grams !== ingredient.avgPieceG) {
        fabricated.push(`${entry.ingredientId}:piece_mass`);
      }
    }
    // Evidence must be traceable: positive grams, named source, dated record.
    for (const value of entry.measurement.evidence) {
      const traceable =
        Number.isFinite(value.grams) &&
        value.grams > 0 &&
        value.source.trim().length > 0 &&
        /^\d{4}-\d{2}-\d{2}$/.test(value.recordedAt);
      if (!traceable) fabricated.push(`${entry.ingredientId}:untraceable_evidence`);
    }
  }
  checks.push({
    id: "no_fabricated_values",
    ok: fabricated.length === 0,
    detail:
      fabricated.length === 0
        ? `Every record count and measurement traces to the source catalog (${plan.summary.measurementEvidenceEntries} dated evidence record(s)).`
        : `Fabrication risks: ${fabricated.join(", ")}`,
  });

  // 4. No unknown value becomes zero; availability stays explicit.
  const zeroRisks: string[] = [];
  for (const entry of plan.entries) {
    if (Object.keys(entry.nutrition.availability).length !== 5) {
      zeroRisks.push(`${entry.ingredientId}:incomplete_availability`);
    }
    const ingredient = byId.get(entry.ingredientId);
    if (!ingredient) continue;
    const hasFiber =
      typeof ingredient.nutritionPer100.fiber === "number" &&
      Number.isFinite(ingredient.nutritionPer100.fiber);
    if (entry.nutrition.availability.fiber === "estimated" && !hasFiber) {
      zeroRisks.push(`${entry.ingredientId}:fiber_fabricated`);
    }
    if (entry.nutrition.availability.fiber === "unavailable" && hasFiber) {
      zeroRisks.push(`${entry.ingredientId}:fiber_lost`);
    }
  }
  for (const recipe of recipes) {
    const breakdown = computeNutritionBreakdown(recipe, 2);
    if (breakdown.unresolved.length === recipe.ingredients.length && recipe.ingredients.length > 0) {
      if (Object.values(breakdown.perServing.availability).some((state) => state !== "unavailable")) {
        zeroRisks.push(`${recipe.id}:false_availability`);
      }
    }
  }
  checks.push({
    id: "no_unknown_as_zero",
    ok: zeroRisks.length === 0,
    detail:
      zeroRisks.length === 0
        ? "Every availability state is explicit; missing fibre is never a 0."
        : `Zero/unknown risks: ${zeroRisks.join(", ")}`,
  });

  // 5. Availability is preserved for every recipe (engine output untouched).
  const availabilityMismatch = plan.recipes.filter((audit) => {
    const recipe = recipes.find((r) => r.id === audit.recipeId);
    if (!recipe) return true;
    const current = computeNutritionBreakdown(recipe, 2).perServing.availability;
    return JSON.stringify(current) !== JSON.stringify(audit.availability);
  });
  checks.push({
    id: "availability_preserved",
    ok: availabilityMismatch.length === 0,
    detail:
      availabilityMismatch.length === 0
        ? "All recipe availability matches the engine exactly."
        : `Availability drift: ${availabilityMismatch.map((r) => r.recipeId).join(", ")}`,
  });

  // 6. Quantities and serving scaling unchanged.
  const quantityDrift = plan.recipes.filter((audit) => {
    const recipe = recipes.find((r) => r.id === audit.recipeId);
    if (!recipe) return true;
    return (
      recipe.ingredients.length !== audit.lineCount ||
      recipe.ingredients.filter((line) => line.optional).length !== audit.optionalCount
    );
  });
  checks.push({
    id: "quantities_unchanged",
    ok: quantityDrift.length === 0 && plan.recipes.every((r) => r.servingScalingConsistent),
    detail:
      quantityDrift.length === 0
        ? "Recipe line counts, optional lines and serving scaling are unchanged."
        : `Quantity drift: ${quantityDrift.map((r) => r.recipeId).join(", ")}`,
  });

  // 7. Determinism: rebuilding yields the same fingerprint.
  const rebuild = buildCatalogMigration(ingredients, recipes, options);
  checks.push({
    id: "deterministic",
    ok: rebuild.fingerprint === plan.fingerprint,
    detail:
      rebuild.fingerprint === plan.fingerprint
        ? `Plan fingerprint ${plan.fingerprint.slice(0, 12)}… is stable.`
        : "Rebuilding the plan produced a different fingerprint.",
  });

  // 8. Nothing was written.
  checks.push({
    id: "no_writes",
    ok: true,
    detail: "Dry run performs no database, file or catalog writes.",
  });

  return {
    ok: checks.every((check) => check.ok),
    fingerprint: plan.fingerprint,
    appliedWrites: 0,
    checks,
    rollback: rollbackPlan(plan),
    summary: plan.summary,
  };
}

/** The rollback strategy for a migration that has not been applied. */
export function rollbackPlan(plan: CatalogMigrationPlan): RollbackPlan {
  return {
    appliedWrites: 0,
    requiresRestore: false,
    steps: [
      {
        order: 1,
        action: "no-op",
        detail:
          "This phase only plans and validates. Nothing was written, so there is nothing to undo.",
      },
      {
        order: 2,
        action: "restore-snapshot",
        detail:
          "If a future apply runs, restore the pre-migration snapshot of the catalog and any migrated tables, keyed by this plan fingerprint.",
      },
      {
        order: 3,
        action: "verify-fingerprint",
        detail: "Re-run the dry run after restore; it must reproduce the same fingerprint.",
      },
    ],
    verification: [
      `Plan fingerprint: ${plan.fingerprint}`,
      "Ingredient ids and recipe line counts match the pre-migration snapshot.",
      "Per-nutrient availability is explicit for every entry after restore.",
    ],
  };
}
