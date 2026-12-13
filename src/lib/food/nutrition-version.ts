/**
 * RUCHI — Phase 1B.3 nutrition dataset versioning.
 *
 * Versions are immutable descriptors. Publishing a new version means adding
 * records under a new version id, never editing old ones. Nothing here writes
 * to a database; this is an in-memory application data model only.
 */

import type { NutritionRecord, NutritionSource } from "./nutrition-types";
import { basisKey } from "./nutrition-types";
import { hasBlockingErrors, validateNutritionRecords } from "./nutrition-validation";

export type NutritionVersionStatus = "draft" | "reviewed" | "released" | "deprecated";

export interface NutritionDatasetVersion {
  /** Stable dataset version id, e.g. "nutrition-v1". */
  id: string;
  /** Human-facing version label, e.g. "1.0.0". */
  version: string;
  status: NutritionVersionStatus;
  /** ISO timestamp when the version was created, when known. */
  createdAt?: string;
  /** ISO timestamp of the latest review, when known. */
  reviewedAt?: string;
  description: string;
  changeSummary: string;
  /** Source ids this version relies on. */
  sourceIds: string[];
}

/** Lowercase, starts alphanumeric, then alphanumerics/`.`/`_`/`-`, max 64 chars. */
export const NUTRITION_VERSION_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function isValidNutritionVersionId(id: string): boolean {
  return typeof id === "string" && NUTRITION_VERSION_ID_PATTERN.test(id);
}

export type VersionResult =
  | { ok: true; version: NutritionDatasetVersion }
  | { ok: false; reason: string };

export interface CreateNutritionVersionInput {
  id: string;
  version: string;
  description: string;
  changeSummary: string;
  status?: NutritionVersionStatus;
  createdAt?: string;
  reviewedAt?: string;
  sourceIds?: string[];
}

/** Create a version descriptor, rejecting invalid ids and empty metadata. */
export function createNutritionVersion(
  input: CreateNutritionVersionInput,
): VersionResult {
  if (!isValidNutritionVersionId(input.id)) {
    return {
      ok: false,
      reason: `Invalid version id "${String(input.id)}": use lowercase letters, digits, ".", "_" or "-", starting with a letter or digit.`,
    };
  }
  if (typeof input.version !== "string" || input.version.trim() === "") {
    return { ok: false, reason: "A version label is required." };
  }
  if (typeof input.description !== "string" || input.description.trim() === "") {
    return { ok: false, reason: "A version description is required." };
  }
  if (typeof input.changeSummary !== "string") {
    return { ok: false, reason: "A change summary string is required (it may be empty)." };
  }
  const status = input.status ?? "draft";
  if (!(status in ALLOWED_VERSION_TRANSITIONS)) {
    return { ok: false, reason: `Unknown version status "${String(status)}".` };
  }

  return {
    ok: true,
    version: {
      id: input.id,
      version: input.version,
      status,
      createdAt: input.createdAt,
      reviewedAt: input.reviewedAt,
      description: input.description,
      changeSummary: input.changeSummary,
      sourceIds: [...(input.sourceIds ?? [])],
    },
  };
}

/** Legal status transitions. Deprecated is terminal. */
export const ALLOWED_VERSION_TRANSITIONS: Record<
  NutritionVersionStatus,
  readonly NutritionVersionStatus[]
> = {
  draft: ["reviewed", "deprecated"],
  reviewed: ["released", "draft", "deprecated"],
  released: ["deprecated"],
  deprecated: [],
};

export function canTransitionVersion(
  from: NutritionVersionStatus,
  to: NutritionVersionStatus,
): boolean {
  return ALLOWED_VERSION_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface TransitionOptions {
  /** ISO timestamp to record on review. */
  now?: string;
  /** Dataset records, required to release a version. */
  records?: readonly NutritionRecord[];
  /** Known sources, used to verify cited source ids on release. */
  sources?: readonly NutritionSource[];
}

export type TransitionResult =
  | { ok: true; version: NutritionDatasetVersion }
  | { ok: false; reason: string; issues?: string[] };

/**
 * Transition a version to a new status without mutating the input.
 *
 * Releasing requires: reviewed status path, at least one record for this
 * version, no validation errors, and at least one cited source that exists
 * in the provided source registry (when provided).
 */
export function transitionVersion(
  version: NutritionDatasetVersion,
  to: NutritionVersionStatus,
  options: TransitionOptions = {},
): TransitionResult {
  if (to === version.status) {
    return { ok: false, reason: `Version already has status "${to}".` };
  }
  if (!canTransitionVersion(version.status, to)) {
    return {
      ok: false,
      reason: `Illegal transition "${version.status}" → "${to}".`,
    };
  }

  if (to === "released") {
    if (!options.records) {
      return { ok: false, reason: "Releasing requires the dataset records for validation." };
    }
    const records = options.records.filter((r) => r.version === version.id);
    if (records.length === 0) {
      return { ok: false, reason: `No nutrition records belong to version "${version.id}".` };
    }
    const issues = validateNutritionRecords(records);
    if (hasBlockingErrors(issues)) {
      return {
        ok: false,
        reason: "Version has validation errors and cannot be released.",
        issues: issues.filter((i) => i.severity === "error").map((i) => i.code),
      };
    }
    if (version.sourceIds.length === 0) {
      return { ok: false, reason: "A released version must cite at least one source." };
    }
    if (options.sources) {
      const known = new Set(options.sources.map((s) => s.id));
      const missing = version.sourceIds.filter((id) => !known.has(id));
      if (missing.length > 0) {
        return {
          ok: false,
          reason: `Version cites unknown sources: ${missing.join(", ")}.`,
        };
      }
    }
  }

  const next: NutritionDatasetVersion = {
    ...version,
    status: to,
    reviewedAt: to === "reviewed" || to === "released" ? options.now ?? version.reviewedAt : version.reviewedAt,
  };
  return { ok: true, version: next };
}

// ── Version comparison ───────────────────────────────────────

export interface NutritionVersionChange {
  foodId: string;
  nutrientId: string;
  key: string;
  kind: "added" | "removed" | "changed";
  previous?: NutritionRecord;
  next?: NutritionRecord;
  /** True when the value status changed (e.g. estimated → verified). */
  statusChanged: boolean;
}

function recordKey(record: NutritionRecord): string {
  return [
    record.foodId,
    record.nutrientId,
    basisKey(record.basis),
    String(record.preparation),
  ].join("|");
}

/**
 * Deterministically diff two record sets. Records are matched on
 * (food, nutrient, basis, preparation); a differing amount, unit or source is
 * a `changed` entry. Order is sorted by key.
 */
export function compareNutritionVersions(
  previous: readonly NutritionRecord[],
  next: readonly NutritionRecord[],
): NutritionVersionChange[] {
  const before = new Map<string, NutritionRecord>();
  const after = new Map<string, NutritionRecord>();

  for (const record of previous) before.set(recordKey(record), record);
  for (const record of next) after.set(recordKey(record), record);

  const keys = [...new Set([...before.keys(), ...after.keys()])].sort();
  const changes: NutritionVersionChange[] = [];

  for (const key of keys) {
    const previousRecord = before.get(key);
    const nextRecord = after.get(key);

    if (previousRecord && !nextRecord) {
      changes.push({
        foodId: previousRecord.foodId,
        nutrientId: previousRecord.nutrientId,
        key,
        kind: "removed",
        previous: previousRecord,
        statusChanged: false,
      });
      continue;
    }
    if (!previousRecord && nextRecord) {
      changes.push({
        foodId: nextRecord.foodId,
        nutrientId: nextRecord.nutrientId,
        key,
        kind: "added",
        next: nextRecord,
        statusChanged: false,
      });
      continue;
    }
    if (!previousRecord || !nextRecord) continue;

    const sameValue =
      previousRecord.amount.status === nextRecord.amount.status &&
      previousRecord.amount.value === nextRecord.amount.value &&
      previousRecord.unit === nextRecord.unit &&
      previousRecord.sourceId === nextRecord.sourceId;
    if (!sameValue) {
      changes.push({
        foodId: nextRecord.foodId,
        nutrientId: nextRecord.nutrientId,
        key,
        kind: "changed",
        previous: previousRecord,
        next: nextRecord,
        statusChanged: previousRecord.amount.status !== nextRecord.amount.status,
      });
    }
  }

  return changes;
}

// ── Dataset container ────────────────────────────────────────

export interface NutritionDataset {
  version: NutritionDatasetVersion;
  records: readonly NutritionRecord[];
  sources: readonly NutritionSource[];
}

/** Records belonging to one version, preserving order. */
export function recordsForVersion(
  dataset: NutritionDataset,
  versionId: string,
): NutritionRecord[] {
  return dataset.records.filter((r) => r.version === versionId);
}

/**
 * Return a new dataset with `records` appended. The original dataset and its
 * arrays are never mutated, so historical versions stay intact.
 */
export function withAdditionalRecords(
  dataset: NutritionDataset,
  records: readonly NutritionRecord[],
): NutritionDataset {
  return {
    ...dataset,
    records: [...dataset.records, ...records],
  };
}
