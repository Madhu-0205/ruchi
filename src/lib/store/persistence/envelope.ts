// ─────────────────────────────────────────────────────────────
// RUCHI — versioned owner-partitioned envelope (Phase P1)
// ─────────────────────────────────────────────────────────────
// `ruchi.store.v2` is ONE JSON document:
//
//   {
//     version: 2,
//     revision: <monotonic per write>,
//     activeOwner: "local:unowned" | "user:<uuid>" | "legacy:<raw>",
//     partitions: { "<owner key>": OwnerSnapshot, … },
//     device: { lastWriteAt, writeFailures, evictions },   // device-scoped
//     migration: { status, from, at, sourceOwner, note },  // one-shot record
//     recovery: { kind, at, detail } | null
//   }
//
// Rules this module enforces:
//   • every partition is validated field by field — a malformed field is
//     repaired to its default, never used to erase the partition;
//   • unknown keys are dropped, but the ENVELOPE is structural: a document
//     that is not an envelope is rejected outright, so the caller can keep
//     the raw bytes instead of silently replacing them;
//   • writes are single-snapshot (one `setItem` per change) and always
//     revision + 1, which is what the storage adapter's read-modify-write
//     and its stale-detection rely on;
//   • `activeOwner` is a hint. The store only ever hydrates a partition after
//     identity resolution has decided which one is legitimate.
//
// Nothing here imports the store, so it is pure and directly testable.

import type {
  AllergyPreferenceStatus,
  KitchenItem,
  MealHistoryEntry,
  NudgeEvent,
  NudgeKind,
  NotificationChannel,
  NotificationOpportunityType,
  UserPreferences,
} from "@/lib/types";
import type { AttentionType } from "@/lib/context/attention";
import { DEFAULT_PREFERENCES } from "./defaults";
import { UNOWNED_OWNER, isOwnerKey, ownerKind, userIdFromOwnerKey } from "./owner-key";

export const ENVELOPE_KEY = "ruchi.store.v2";
export const LEGACY_STORE_KEY = "ruchi.store.v1";
export const SCHEMA_VERSION = 2;
/** Backup of a snapshot we could not safely parse — never deleted by P1. */
export const UNREADABLE_KEY_PREFIX = "ruchi.store.v2.unreadable.";
/** How many owners' kitchens a device keeps before the least-recent is dropped. */
export const MAX_PARTITIONS = 5;

export interface AttentionState {
  lastShown: { type: AttentionType; recipeId?: string; at: number } | null;
  suppressionUntil: number | null;
}

export interface PausedCookingState {
  recipeId: string;
  stepIndex: number;
  stepCount: number;
  pausedAt: number;
  /** Portions chosen in Cooking Mode, so a reload restores the same cook. */
  servings?: number;
}

/** Exactly the owner-scoped fields the store persists. No identity, no tokens. */
export interface OwnerSnapshot {
  name: string;
  inventory: KitchenItem[];
  prefs: UserPreferences;
  history: MealHistoryEntry[];
  attention: AttentionState;
  pausedCooking: PausedCookingState | null;
  notificationChannels: Partial<Record<NotificationChannel, boolean>>;
  notificationTypePrefs: Partial<Record<NotificationOpportunityType, boolean>>;
  nudges: NudgeEvent[];
  lastNudges: Partial<Record<NudgeKind, number>>;
  lastCookedAt?: number;
  /** Envelope metadata, maintained by the adapter (never by `partialize`). */
  updatedAt: number;
  /** Provenance of a one-time adoption: the owner key it was copied from. */
  adoptedFrom?: string;
}

export type MigrationStatus = "pending" | "complete" | "skipped" | "failed";

export interface MigrationRecord {
  status: MigrationStatus;
  from: number | null;
  at: number;
  sourceOwner: string | null;
  note?: string;
}

export type RecoveryKind =
  | "corrupt-envelope"
  | "legacy-malformed"
  | "legacy-ambiguous"
  | "partition-invalid"
  | "stale-write"
  | "write-failed";

export interface RecoveryRecord {
  kind: RecoveryKind;
  at: number;
  detail?: string;
}

export interface DeviceBlock {
  lastWriteAt: number;
  writeFailures: number;
  evictions: number;
}

export interface StoreEnvelope {
  version: typeof SCHEMA_VERSION;
  revision: number;
  activeOwner: string;
  partitions: Record<string, OwnerSnapshot>;
  device: DeviceBlock;
  migration: MigrationRecord | null;
  recovery: RecoveryRecord | null;
}

// ── primitives ────────────────────────────────────────────────

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function normalizeAllergyStatus(
  value: unknown,
  allergies: string[],
): AllergyPreferenceStatus {
  // A missing marker on an existing persisted snapshot is intentionally
  // `needs_review`: an empty array alone never proves any confirmation.
  if (value === "confirmed_none" && allergies.length === 0) return "confirmed_none";
  if (value === "confirmed_selection" && allergies.length > 0) {
    return "confirmed_selection";
  }
  if (value === "unrecognized") return "unrecognized";
  return "needs_review";
}

/** Field-by-field normalisation of a persisted snapshot. */
export function normalizeSnapshot(raw: unknown, now: number): {
  snapshot: OwnerSnapshot;
  repaired: boolean;
} {
  let repaired = false;
  const src = isPlainObject(raw) ? raw : {};
  if (!isPlainObject(raw)) repaired = true;

  const prefsRaw = isPlainObject(src.prefs) ? src.prefs : null;
  if (!prefsRaw) repaired = repaired || src.prefs !== undefined;
  const allergies = prefsRaw
    ? stringArray(prefsRaw.allergies)
    : [...DEFAULT_PREFERENCES.allergies];
  const prefs: UserPreferences = {
    diet: (prefsRaw?.diet as UserPreferences["diet"]) ?? DEFAULT_PREFERENCES.diet,
    allergies,
    allergyStatus: normalizeAllergyStatus(prefsRaw?.allergyStatus, allergies),
    fitnessGoal: (prefsRaw?.fitnessGoal as UserPreferences["fitnessGoal"]) ?? DEFAULT_PREFERENCES.fitnessGoal,
    skill: (prefsRaw?.skill as UserPreferences["skill"]) ?? DEFAULT_PREFERENCES.skill,
    defaultServings: (prefsRaw?.defaultServings as UserPreferences["defaultServings"]) ?? DEFAULT_PREFERENCES.defaultServings,
    budget: (prefsRaw?.budget as UserPreferences["budget"]) ?? DEFAULT_PREFERENCES.budget,
    cuisines: prefsRaw ? stringArray(prefsRaw.cuisines) : [...DEFAULT_PREFERENCES.cuisines],
    equipment: prefsRaw
      ? (stringArray(prefsRaw.equipment) as UserPreferences["equipment"])
      : [...DEFAULT_PREFERENCES.equipment],
  };

  const inventory: KitchenItem[] = Array.isArray(src.inventory)
    ? src.inventory
        .filter((i): i is Record<string, unknown> => isPlainObject(i))
        .map((i) => ({
          id: typeof i.id === "string" ? i.id : "",
          ingredientId: typeof i.ingredientId === "string" ? i.ingredientId : "",
          addedAt: isFiniteNumber(i.addedAt) ? i.addedAt : now,
          ...(isFiniteNumber(i.expiresAt) ? { expiresAt: i.expiresAt } : {}),
          ...(typeof i.qtyKnown === "boolean" ? { qtyKnown: i.qtyKnown } : {}),
        }))
        .filter((i) => i.ingredientId.length > 0)
    : [];
  if (!Array.isArray(src.inventory)) repaired = true;

  const history: MealHistoryEntry[] = Array.isArray(src.history)
    ? src.history
        .filter((e): e is Record<string, unknown> => isPlainObject(e))
        .filter((e) => typeof e.recipeId === "string" && isFiniteNumber(e.cookedAt))
        .map((e) => ({
          id: typeof e.id === "string" ? e.id : "",
          recipeId: e.recipeId as string,
          recipeName: typeof e.recipeName === "string" ? e.recipeName : "",
          cookedAt: e.cookedAt as number,
          servings: isFiniteNumber(e.servings) ? e.servings : 1,
          proteinG: isFiniteNumber(e.proteinG) ? e.proteinG : 0,
          calories: isFiniteNumber(e.calories) ? e.calories : 0,
          cost: isFiniteNumber(e.cost) ? e.cost : 0,
          deliveryCompareCost: isFiniteNumber(e.deliveryCompareCost) ? e.deliveryCompareCost : 0,
          // Preserved, never invented: absent stays absent (unknown), so a
          // legacy row can never be read as a complete total.
          ...(typeof e.nutritionComplete === "boolean"
            ? { nutritionComplete: e.nutritionComplete }
            : {}),
          ...(typeof e.costComplete === "boolean" ? { costComplete: e.costComplete } : {}),
        }))
        .slice(0, 200)
    : [];
  if (!Array.isArray(src.history)) repaired = true;

  const attentionRaw = isPlainObject(src.attention) ? src.attention : null;
  if (!attentionRaw) repaired = true;
  const lastShownRaw = isPlainObject(attentionRaw?.lastShown) ? attentionRaw.lastShown : null;
  const attention: AttentionState = {
    lastShown:
      lastShownRaw && typeof lastShownRaw.type === "string" && isFiniteNumber(lastShownRaw.at)
        ? {
            type: lastShownRaw.type as AttentionType,
            ...(typeof lastShownRaw.recipeId === "string" ? { recipeId: lastShownRaw.recipeId } : {}),
            at: lastShownRaw.at,
          }
        : null,
    suppressionUntil: isFiniteNumber(attentionRaw?.suppressionUntil)
      ? attentionRaw.suppressionUntil
      : null,
  };

  const pausedRaw = isPlainObject(src.pausedCooking) ? src.pausedCooking : null;
  const pausedCooking: PausedCookingState | null =
    pausedRaw &&
    typeof pausedRaw.recipeId === "string" &&
    isFiniteNumber(pausedRaw.stepIndex) &&
    isFiniteNumber(pausedRaw.stepCount)
              ? {
          recipeId: pausedRaw.recipeId,
          stepIndex: pausedRaw.stepIndex,
          stepCount: pausedRaw.stepCount,
          pausedAt: isFiniteNumber(pausedRaw.pausedAt) ? pausedRaw.pausedAt : now,
          ...(isFiniteNumber(pausedRaw.servings) ? { servings: pausedRaw.servings } : {}),
        }
      : null;
  if (src.pausedCooking !== undefined && src.pausedCooking !== null && !pausedCooking) repaired = true;

  const channels: Partial<Record<NotificationChannel, boolean>> = {};
  if (isPlainObject(src.notificationChannels)) {
    for (const [k, v] of Object.entries(src.notificationChannels)) {
      if (typeof v === "boolean") channels[k as NotificationChannel] = v;
    }
  } else if (src.notificationChannels !== undefined) {
    repaired = true;
  }

  const typePrefs: Partial<Record<NotificationOpportunityType, boolean>> = {};
  if (isPlainObject(src.notificationTypePrefs)) {
    for (const [k, v] of Object.entries(src.notificationTypePrefs)) {
      if (typeof v === "boolean") typePrefs[k as NotificationOpportunityType] = v;
    }
  } else if (src.notificationTypePrefs !== undefined) {
    repaired = true;
  }

  const nudges: NudgeEvent[] = Array.isArray(src.nudges)
    ? src.nudges
        .filter((n): n is Record<string, unknown> => isPlainObject(n))
        .filter((n) => typeof n.id === "string" && typeof n.kind === "string" && isFiniteNumber(n.createdAt))
        .map((n) => ({
          id: n.id as string,
          kind: n.kind as NudgeKind,
          title: typeof n.title === "string" ? n.title : "",
          body: typeof n.body === "string" ? n.body : "",
          ...(typeof n.ctaRoute === "string" ? { ctaRoute: n.ctaRoute } : {}),
          createdAt: n.createdAt as number,
          read: n.read === true,
        }))
        .slice(0, 20)
    : [];
  if (!Array.isArray(src.nudges)) repaired = true;

  const lastNudges: Partial<Record<NudgeKind, number>> = {};
  if (isPlainObject(src.lastNudges)) {
    for (const [k, v] of Object.entries(src.lastNudges)) {
      if (isFiniteNumber(v)) lastNudges[k as NudgeKind] = v;
    }
  } else if (src.lastNudges !== undefined) {
    repaired = true;
  }

  const snapshot: OwnerSnapshot = {
    name: typeof src.name === "string" ? src.name : "",
    inventory,
    prefs,
    history,
    attention,
    pausedCooking,
    notificationChannels: channels,
    notificationTypePrefs: typePrefs,
    nudges,
    lastNudges,
    ...(isFiniteNumber(src.lastCookedAt) ? { lastCookedAt: src.lastCookedAt } : {}),
    updatedAt: isFiniteNumber(src.updatedAt) ? src.updatedAt : now,
    ...(nonEmptyString(src.adoptedFrom) ? { adoptedFrom: src.adoptedFrom } : {}),
  };
  if (typeof src.name !== "string") repaired = true;
  if (src.lastCookedAt !== undefined && !isFiniteNumber(src.lastCookedAt)) repaired = true;

  return { snapshot, repaired };
}

export function emptySnapshot(now: number): OwnerSnapshot {
  return normalizeSnapshot({}, now).snapshot;
}

/** True when a snapshot carries nothing a user typed or cooked. */
export function isEmptySnapshot(snapshot: OwnerSnapshot): boolean {
  return (
    snapshot.name.trim().length === 0 &&
    JSON.stringify(snapshot.prefs) === JSON.stringify(DEFAULT_PREFERENCES) &&
    snapshot.inventory.length === 0 &&
    snapshot.history.length === 0 &&
    snapshot.nudges.length === 0 &&
    snapshot.pausedCooking === null &&
    snapshot.attention.lastShown === null &&
    Object.keys(snapshot.notificationChannels).length === 0 &&
    Object.keys(snapshot.notificationTypePrefs).length === 0 &&
    snapshot.lastCookedAt === undefined
  );
}

// ── envelope lifecycle ────────────────────────────────────────

export function emptyEnvelope(now: number, activeOwner: string = UNOWNED_OWNER): StoreEnvelope {
  return {
    version: SCHEMA_VERSION,
    revision: 0,
    activeOwner: isOwnerKey(activeOwner) ? activeOwner : UNOWNED_OWNER,
    partitions: {},
    device: { lastWriteAt: 0, writeFailures: 0, evictions: 0 },
    migration: null,
    recovery: null,
  };
}

export type ValidationResult =
  | { ok: true; envelope: StoreEnvelope; repaired: boolean }
  | { ok: false; reason: string; raw: unknown };

/**
 * Structural validation. A returned envelope is always safe to read; a
 * rejected document must be preserved (backed up) rather than replaced.
 */
export function validateEnvelope(raw: unknown, now: number): ValidationResult {
  if (!isPlainObject(raw)) return { ok: false, reason: "not-an-object", raw };
  if (raw.version !== SCHEMA_VERSION) {
    return { ok: false, reason: `unsupported-version:${String(raw.version)}`, raw };
  }
  if (!isFiniteNumber(raw.revision) || raw.revision < 0) {
    return { ok: false, reason: "bad-revision", raw };
  }
  if (!isOwnerKey(raw.activeOwner)) return { ok: false, reason: "bad-active-owner", raw };
  if (!isPlainObject(raw.partitions)) return { ok: false, reason: "bad-partitions", raw };

  let repaired = false;
  const partitions: Record<string, OwnerSnapshot> = {};
  for (const [key, value] of Object.entries(raw.partitions)) {
    if (!isOwnerKey(key)) {
      // A key we cannot name is not something any owner may claim.
      repaired = true;
      continue;
    }
    if (!isPlainObject(value)) return { ok: false, reason: `bad-partition:${key}`, raw };
    const normalized = normalizeSnapshot(value, now);
    if (normalized.repaired) repaired = true;
    partitions[key] = normalized.snapshot;
  }

  const deviceRaw = isPlainObject(raw.device) ? raw.device : null;
  if (!deviceRaw) repaired = true;
  const device: DeviceBlock = {
    lastWriteAt: isFiniteNumber(deviceRaw?.lastWriteAt) ? deviceRaw.lastWriteAt : 0,
    writeFailures: isFiniteNumber(deviceRaw?.writeFailures) ? deviceRaw.writeFailures : 0,
    evictions: isFiniteNumber(deviceRaw?.evictions) ? deviceRaw.evictions : 0,
  };

  let migration: MigrationRecord | null = null;
  if (isPlainObject(raw.migration)) {
    const status = raw.migration.status;
    if (status === "pending" || status === "complete" || status === "skipped" || status === "failed") {
      migration = {
        status,
        from: isFiniteNumber(raw.migration.from) ? raw.migration.from : null,
        at: isFiniteNumber(raw.migration.at) ? raw.migration.at : now,
        sourceOwner:
          typeof raw.migration.sourceOwner === "string" ? raw.migration.sourceOwner : null,
        ...(typeof raw.migration.note === "string" ? { note: raw.migration.note } : {}),
      };
    } else {
      repaired = true;
    }
  } else if (raw.migration !== null && raw.migration !== undefined) {
    repaired = true;
  }

  let recovery: RecoveryRecord | null = null;
  if (isPlainObject(raw.recovery) && typeof raw.recovery.kind === "string") {
    recovery = {
      kind: raw.recovery.kind as RecoveryKind,
      at: isFiniteNumber(raw.recovery.at) ? raw.recovery.at : now,
      ...(typeof raw.recovery.detail === "string" ? { detail: raw.recovery.detail } : {}),
    };
  } else if (raw.recovery !== null && raw.recovery !== undefined) {
    repaired = true;
  }

  return {
    ok: true,
    repaired,
    envelope: {
      version: SCHEMA_VERSION,
      revision: raw.revision,
      activeOwner: raw.activeOwner,
      partitions,
      device,
      migration,
      recovery,
    },
  };
}

/** The partition for an owner, or a fresh empty one (never another owner's). */
export function selectSnapshot(envelope: StoreEnvelope, ownerKey: string): OwnerSnapshot {
  const existing = envelope.partitions[ownerKey];
  return existing ?? emptySnapshot(Date.now());
}

export function partitionExists(envelope: StoreEnvelope, ownerKey: string): boolean {
  return Object.prototype.hasOwnProperty.call(envelope.partitions, ownerKey);
}

/** Write one partition into the envelope. Other partitions are untouched. */
export function upsertSnapshot(
  envelope: StoreEnvelope,
  ownerKey: string,
  snapshot: OwnerSnapshot,
  now: number,
): StoreEnvelope {
  if (!isOwnerKey(ownerKey)) return envelope;
  const next: StoreEnvelope = {
    ...envelope,
    revision: envelope.revision + 1,
    activeOwner: ownerKey,
    partitions: {
      ...envelope.partitions,
      [ownerKey]: { ...snapshot, updatedAt: now },
    },
    device: { ...envelope.device, lastWriteAt: now },
  };
  return next;
}

/** Delete exactly one owner's partition. Everything else survives. */
export function removeSnapshot(envelope: StoreEnvelope, ownerKey: string, now: number): StoreEnvelope {
  if (!partitionExists(envelope, ownerKey)) return envelope;
  const partitions = { ...envelope.partitions };
  delete partitions[ownerKey];
  return {
    ...envelope,
    revision: envelope.revision + 1,
    activeOwner: ownerKey === envelope.activeOwner ? UNOWNED_OWNER : envelope.activeOwner,
    partitions,
    device: { ...envelope.device, lastWriteAt: now },
  };
}

/**
 * Keep at most `MAX_PARTITIONS`: drop the least-recently-updated partition
 * that is neither active nor the unclaimed one. Deterministic (ties break on
 * the key) and it never drops a partition it was told to keep.
 *
 * Lifecycle-managed callers MUST not run this while a partition is mid-
 * adoption, mid-restore, or mid-transition: eviction is an envelope write and
 * those paths already hold the appropriate isolation themselves. When in doubt,
 * call eviction only from the stable signed-in owner path (see `syncMeals`),
 * never from a transitory state.
 */
export function evictPartitions(
  envelope: StoreEnvelope,
  keep: string[],
  now: number,
): { envelope: StoreEnvelope; evicted: string[] } {
  const keys = Object.keys(envelope.partitions);
  if (keys.length <= MAX_PARTITIONS) return { envelope, evicted: [] };

  const protectedKeys = new Set(
    [...keep, UNOWNED_OWNER, envelope.activeOwner].filter(isOwnerKey),
  );
  const evictable = keys
    .filter((k) => isOwnerKey(k) && !protectedKeys.has(k))
    .sort((a, b) => {
      const ua = envelope.partitions[a]?.updatedAt ?? 0;
      const ub = envelope.partitions[b]?.updatedAt ?? 0;
      return ua === ub ? a.localeCompare(b) : ua - ub;
    });

  // Retain all protected partitions plus the newest eligible ones up to the
  // cap. Only the oldest excess eligible partitions are evicted.
  const protectedCount = keys.filter((k) => protectedKeys.has(k)).length;
  const keepEvictableCount = Math.max(0, MAX_PARTITIONS - protectedCount);
  const evictCount = Math.max(0, evictable.length - keepEvictableCount);
  const toEvict = evictable.slice(0, evictCount);
  const keptEvictable = new Set(evictable.slice(evictCount));

  if (toEvict.length === 0) return { envelope, evicted: [] };

  const parts: Record<string, OwnerSnapshot> = {};
  for (const k of keys) {
    if (!isOwnerKey(k)) continue;
    if (protectedKeys.has(k) || keptEvictable.has(k)) {
      parts[k] = envelope.partitions[k]!;
    }
  }

  // Preserve a valid active owner: keep it if its partition survives, otherwise
  // fall back to the first explicitly protected owner that survived.
  let newActiveOwner = envelope.activeOwner;
  if (!Object.prototype.hasOwnProperty.call(parts, newActiveOwner)) {
    const fallback = keep.find((k) => isOwnerKey(k) && Object.prototype.hasOwnProperty.call(parts, k));
    newActiveOwner = fallback ?? Object.keys(parts).sort()[0] ?? UNOWNED_OWNER;
    if (!isOwnerKey(newActiveOwner)) newActiveOwner = UNOWNED_OWNER;
  }

  return {
    envelope: {
      ...envelope,
      revision: envelope.revision + 1,
      activeOwner: newActiveOwner,
      partitions: parts,
      device: {
        ...envelope.device,
        lastWriteAt: now,
        evictions: envelope.device.evictions + toEvict.length,
      },
    },
    evicted: toEvict,
  };
}

/** Sanitised diagnostics: keys and counts only — never user content. */
export function describeEnvelope(envelope: StoreEnvelope): {
  version: number;
  revision: number;
  owners: string[];
  activeKind: string | null;
  migration: MigrationStatus | null;
  recovery: RecoveryKind | null;
  userIds: string[];
} {
  const owners = Object.keys(envelope.partitions);
  return {
    version: envelope.version,
    revision: envelope.revision,
    owners: owners.map((k) => `${k.split(":")[0]}:${owners.indexOf(k)}`),
    activeKind: ownerKind(envelope.activeOwner),
    migration: envelope.migration?.status ?? null,
    recovery: envelope.recovery?.kind ?? null,
    userIds: owners.map((k) => userIdFromOwnerKey(k) ?? "").filter(Boolean),
  };
}
