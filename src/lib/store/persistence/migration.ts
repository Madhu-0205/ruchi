// ─────────────────────────────────────────────────────────────
// RUCHI — v1 → v2 migration (Phase P1)
// ─────────────────────────────────────────────────────────────
// The eleven-step sequence, in order, with every intermediate state safe to
// reload into:
//
//   1. read v1                  → nothing to do if absent
//   2. parse + validate         → malformed v1 is preserved, never replaced
//   3. classify ownership       → from `localOwner` ONLY
//   4. build a plan             → one owner key, one snapshot
//   5. construct v2             → migration.status = "pending"
//   6. validate v2              → refuse to write a document we cannot read
//   7. write v2                 → single setItem
//   8. read v2 back             → the only proof the write landed
//   9. verify integrity         → partition deep-equals the plan
//  10. mark complete            → second write, status = "complete"
//  11. retain v1                → never deleted in P1
//
// Idempotent by the PRESENCE OF A USABLE v2, not by a marker: a crash after
// step 7 simply skips migration next boot; a crash between 8 and 10 leaves
// `pending`, which the next boot verifies and completes. Ambiguous legacy
// ownership becomes a `legacy:<raw>` partition (isolated, never adopted) and
// v2's active owner is the unclaimed kitchen, so nothing ambiguous is shown
// to anybody.

import {
  LEGACY_STORE_KEY,
  SCHEMA_VERSION,
  emptyEnvelope,
  normalizeSnapshot,
  partitionExists,
  selectSnapshot,
  upsertSnapshot,
  validateEnvelope,
  type MigrationRecord,
  type StoreEnvelope,
} from "./envelope";
import { UNOWNED_OWNER, ownerKeyForLocalOwner, ownerKind, unmappedOwnerKey } from "./owner-key";
import {
  backupUnreadable,
  getBrowserStorage,
  readEnvelope,
  writeEnvelope,
  type StorageLike,
} from "./storage";

export const MIGRATION_MARKER_KEY = "ruchi.store.v1.migrated";

export interface MigrationOutcome {
  status: "complete" | "skipped" | "failed";
  from: number | null;
  sourceOwner: string | null;
  createdEnvelope: boolean;
  note?: string;
  backupKey?: string | null;
}

function fail(note: string, sourceOwner: string | null = null): MigrationOutcome {
  return { status: "failed", from: 1, sourceOwner, createdEnvelope: false, note };
}

/** Deep equality for the planner's verification step. */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

type LegacyRead =
  | { kind: "absent" }
  | { kind: "malformed"; raw: string }
  | { kind: "ok"; state: Record<string, unknown> };

function readLegacy(storage: StorageLike): LegacyRead {
  let raw: string | null = null;
  try {
    raw = storage.getItem(LEGACY_STORE_KEY);
  } catch {
    return { kind: "malformed", raw: "" };
  }
  if (raw === null) return { kind: "absent" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: "malformed", raw };
  }
  if (typeof parsed !== "object" || parsed === null) return { kind: "malformed", raw };
  const state = (parsed as { state?: unknown }).state;
  if (typeof state !== "object" || state === null || Array.isArray(state)) {
    return { kind: "malformed", raw };
  }
  return { kind: "ok", state: state as Record<string, unknown> };
}

/** Apply the migration. Safe to call on every boot. */
export function ensureMigrated(
  storage: StorageLike | null = getBrowserStorage(),
  now: number = Date.now(),
): MigrationOutcome {
  if (!storage) return { status: "skipped", from: null, sourceOwner: null, createdEnvelope: false };

  const existing = readEnvelope(storage, now);
  if (existing && existing.ok) {
    const record = existing.envelope.migration;
    if (record?.status === "pending") {
      // Steps 8–10 were interrupted. Verify what is on disk, then complete.
      const key = record.sourceOwner;
      const verified = key ? partitionExists(existing.envelope, key) : true;
      const completed: StoreEnvelope = {
        ...existing.envelope,
        revision: existing.envelope.revision + 1,
        migration: {
          status: verified ? "complete" : "failed",
          from: 1,
          at: now,
          sourceOwner: key,
          ...(verified ? {} : { note: "partition-missing-after-write" }),
        },
      };
      writeEnvelope(completed, storage);
      return {
        status: verified ? "complete" : "failed",
        from: 1,
        sourceOwner: key,
        createdEnvelope: false,
      };
    }
    if (existing.repaired) {
      // Keep the original bytes too; the validated form is what the app uses
      // from the next write on.
      backupUnreadable(existing.raw, "repaired-on-read", storage, now);
    }
    return {
      status: "skipped",
      from: null,
      sourceOwner: existing.envelope.migration?.sourceOwner ?? null,
      createdEnvelope: false,
    };
  }

  let backupKey: string | null = null;
  if (existing && !existing.ok) {
    // Unreadable v2: preserve it, then rebuild from the untouched v1.
    backupKey = backupUnreadable(existing.raw, existing.reason, storage, now);
  }

  const legacy = readLegacy(storage);

  if (legacy.kind === "absent") {
    const envelope = emptyEnvelope(now);
    const written = writeEnvelope(envelope, storage);
    return {
      status: written.ok ? "complete" : "failed",
      from: null,
      sourceOwner: null,
      createdEnvelope: true,
      ...(written.ok ? {} : { note: `write-failed:${written.error}` }),
    };
  }

  if (legacy.kind === "malformed") {
    // Steps 1–2 failed. The bytes stay exactly where they are; the app starts
    // on an empty unclaimed partition and records the recovery state.
    const envelope: StoreEnvelope = {
      ...emptyEnvelope(now),
      migration: {
        status: "failed",
        from: 1,
        at: now,
        sourceOwner: null,
        note: "legacy-unparseable",
      },
      recovery: { kind: "legacy-malformed", at: now },
    };
    const written = writeEnvelope(envelope, storage);
    return {
      status: "failed",
      from: 1,
      sourceOwner: null,
      createdEnvelope: true,
      note: written.ok ? "legacy-unparseable" : `write-failed:${written.error}`,
      backupKey,
    };
  }

  // ── step 3: classify ownership from the stored marker only ──
  const state = legacy.state;
  const hasOwnerField = Object.prototype.hasOwnProperty.call(state, "localOwner");
  const rawOwner = state.localOwner;
  const ownerIsStringOrNull = rawOwner === null || typeof rawOwner === "string";
  const classification =
    hasOwnerField && ownerIsStringOrNull
      ? ownerKeyForLocalOwner(rawOwner as string | null)
      : unmappedOwnerKey();
  const ambiguous = ownerKind(classification.key) === "legacy";

  // ── step 4: plan ──
  // Field-level repair is fine here: v1 is retained byte-for-byte, so the
  // original remains the recoverable copy if a value had to be coerced.
  const { snapshot: planned } = normalizeSnapshot(state, now);

  // ── steps 5–6: construct + validate ──
  const withPartition = upsertSnapshot(
    emptyEnvelope(now, ambiguous ? UNOWNED_OWNER : classification.key),
    classification.key,
    planned,
    now,
  );
  const pendingRecord: MigrationRecord = {
    status: "pending",
    from: 1,
    at: now,
    sourceOwner: classification.key,
    ...(ambiguous ? { note: "ambiguous-legacy-owner" } : {}),
  };
  const plannedEnvelope: StoreEnvelope = {
    ...withPartition,
    activeOwner: ambiguous ? UNOWNED_OWNER : classification.key,
    migration: pendingRecord,
    recovery: ambiguous ? { kind: "legacy-ambiguous", at: now } : null,
  };
  const validated = validateEnvelope(plannedEnvelope, now);
  if (!validated.ok) return fail(`planned-envelope-invalid:${validated.reason}`, classification.key);

  // ── steps 7–8: write, then read back ──
  const written = writeEnvelope(validated.envelope, storage);
  if (!written.ok) return fail(`write-failed:${written.error}`, classification.key);

  const readBack = readEnvelope(storage, now);
  if (!readBack || !readBack.ok) {
    return fail(
      readBack ? `read-back-invalid:${readBack.reason}` : "read-back-missing",
      classification.key,
    );
  }

  // ── step 9: verify integrity ──
  const expected = selectSnapshot(validated.envelope, classification.key);
  const actual = readBack.envelope.partitions[classification.key];
  const verified =
    readBack.envelope.version === SCHEMA_VERSION &&
    Boolean(actual) &&
    sameJson(actual, expected) &&
    readBack.envelope.activeOwner === validated.envelope.activeOwner;
  if (!verified) {
    // Leave the pending record in place: the next boot re-verifies rather than
    // claiming success, and the v1 snapshot is still untouched.
    return fail("verification-failed", classification.key);
  }

  // ── step 10: mark complete (second write, after verification) ──
  const completed: StoreEnvelope = {
    ...readBack.envelope,
    revision: readBack.envelope.revision + 1,
    migration: { ...pendingRecord, status: "complete" },
  };
  const marked = writeEnvelope(completed, storage);
  try {
    storage.setItem(
      MIGRATION_MARKER_KEY,
      JSON.stringify({ at: new Date(now).toISOString(), from: 1, owners: [classification.key] }),
    );
  } catch {
    // Informational only: the marker is never read to decide migration.
  }

  return {
    status: marked.ok ? "complete" : "failed",
    from: 1,
    sourceOwner: classification.key,
    createdEnvelope: true,
    ...(marked.ok ? {} : { note: `complete-mark-failed:${marked.error}` }),
    backupKey,
  };
}

/** Test/diagnostic helper: the informational marker, if present. */
export function readMigrationMarker(storage: StorageLike | null = getBrowserStorage()): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MIGRATION_MARKER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
