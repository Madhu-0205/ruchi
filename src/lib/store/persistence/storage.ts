// ─────────────────────────────────────────────────────────────
// RUCHI — envelope I/O + the zustand storage adapter (Phase P1)
// ─────────────────────────────────────────────────────────────
// `persist` sees a familiar `{ state, version }` payload; underneath, that
// payload is ONE owner's partition inside `ruchi.store.v2`.
//
// Three guarantees this adapter is responsible for:
//
//  1. READ-MODIFY-WRITE. Every write re-reads the stored envelope and inserts
//     only the active partition. A tab (or a code path) holding stale
//     in-memory state can therefore never clobber another owner's partition.
//  2. NO WRITE BEFORE THE OWNER IS KNOWN. Until `armPersistence(ownerKey)` is
//     called, writes are dropped. Without this, the very first `set()` on a
//     page load would persist the empty in-memory defaults over the device's
//     real kitchen — the exact data-loss failure this phase exists to remove.
//  3. FAILURE IS NON-DESTRUCTIVE. A failed write (quota, private mode) keeps
//     the stored bytes, records a sanitised diagnostic and never throws out
//     of an auth transition.
//
// A stale storage revision (the stored envelope went backwards) also aborts
// the write: the adapter prefers losing this one write over overwriting an
// envelope it cannot account for.

import type { StateStorage } from "zustand/middleware";
import {
  ENVELOPE_KEY,
  SCHEMA_VERSION,
  UNREADABLE_KEY_PREFIX,
  selectSnapshot,
  upsertSnapshot,
  removeSnapshot,
  validateEnvelope,
  type StoreEnvelope,
} from "./envelope";
import { UNOWNED_OWNER, isOwnerKey } from "./owner-key";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** Optional enumeration, as the real `Storage` provides. */
  readonly length?: number;
  key?(index: number): string | null;
}

/** Every key this storage holds. Empty when the backend cannot enumerate. */
export function listStorageKeys(storage: StorageLike | null = getBrowserStorage()): string[] {
  if (!storage || typeof storage.key !== "function" || typeof storage.length !== "number") {
    return [];
  }
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    try {
      const key = storage.key(i);
      if (key) keys.push(key);
    } catch {
      return keys;
    }
  }
  return keys;
}

/**
 * Best-effort storage enumeration. Some backends cannot enumerate keys; in
 * that case the result is empty and the caller must treat it as "no keys
 * known", not "no keys exist". Never throws to the caller.
 */
export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export type ReadEnvelopeResult =
  | { ok: true; envelope: StoreEnvelope; raw: string; repaired: boolean }
  | { ok: false; reason: string; raw: string };

/** Read and validate the stored envelope. Never throws, never mutates. */
export function readEnvelope(
  storage: StorageLike | null = getBrowserStorage(),
  now: number = Date.now(),
): ReadEnvelopeResult | null {
  if (!storage) return null;
  let raw: string | null = null;
  try {
    raw = storage.getItem(ENVELOPE_KEY);
  } catch {
    return { ok: false, reason: "read-error", raw: "" };
  }
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "unparseable", raw };
  }
  const result = validateEnvelope(parsed, now);
  if (!result.ok) return { ok: false, reason: result.reason, raw };
  return { ok: true, envelope: result.envelope, raw, repaired: result.repaired };
}

export type WriteEnvelopeResult = { ok: true } | { ok: false; error: string };

/** One `setItem` per change: the snapshot is atomic at the key level. */
export function writeEnvelope(
  envelope: StoreEnvelope,
  storage: StorageLike | null = getBrowserStorage(),
): WriteEnvelopeResult {
  if (!storage) return { ok: false, error: "unavailable" };
  try {
    storage.setItem(ENVELOPE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.name : "write-error" };
  }
}

/**
 * Preserve bytes we could not parse. The backup is additive and never read
 * by the app; P1 never deletes it.
 */
/**
 * Preserve bytes we could not parse. The backup is additive and never read
 * by the app; P1 never deletes it. If the write errors out, the original bytes
 * are still untouched — we just do not account for the failure in diagnostics.
 */
export function backupUnreadable(
  raw: string,
  reason: string,
  storage: StorageLike | null = getBrowserStorage(),
  now: number = Date.now(),
): string | null {
  if (!storage || raw.length === 0) return null;
  const key = `${UNREADABLE_KEY_PREFIX}${now}`;
  try {
    storage.setItem(key, JSON.stringify({ reason, at: now, raw }));
    incrementUnreadableBackupsCreated();
    return key;
  } catch {
    return null;
  }
}

// ── adapter state ─────────────────────────────────────────────

interface Diagnostics {
  writeFailures: number;
  lastError: string | null;
  staleWrites: number;
  corruptEnvelope: boolean;
  suspended: boolean;
  armed: boolean;
  unreadableBackupsCreated: number;
  unreadableBackupsRemoved: number;
  legacySourceRemovals: number;
}

let activeOwner: string | null = null;
let armed = false;
let suspendDepth = 0;
let lastSeenRevision = 0;

const diagnostics: Diagnostics = {
  writeFailures: 0,
  lastError: null,
  staleWrites: 0,
  corruptEnvelope: false,
  suspended: false,
  armed: false,
  unreadableBackupsCreated: 0,
  unreadableBackupsRemoved: 0,
  legacySourceRemovals: 0,
};

/** The partition the app is currently allowed to read and write. */
export function currentActiveOwner(): string | null {
  return activeOwner;
}

/** Allow reads/writes for one owner. Always paired with a rehydrate. */
export function armPersistence(ownerKey: string): void {
  if (!isOwnerKey(ownerKey)) return;
  activeOwner = ownerKey;
  armed = true;
  diagnostics.armed = true;
}

export function disarmPersistence(): void {
  armed = false;
  diagnostics.armed = false;
}

/**
 * Drop writes while a transition moves between owners. Reads are unaffected,
 * so a rehydrate inside the window still works — it does not write.
 */
export function suspendPersistenceWrites(): void {
  suspendDepth += 1;
  diagnostics.suspended = true;
}
export function resumePersistenceWrites(): void {
  suspendDepth = Math.max(0, suspendDepth - 1);
  diagnostics.suspended = suspendDepth > 0;
}
export function persistenceDiagnostics(): Readonly<Diagnostics> {
  return { ...diagnostics };
}

export function noteCorruptEnvelope(): void {
  diagnostics.corruptEnvelope = true;
}

/**
 * Record a failed envelope write made outside the zustand adapter (adoption,
 * migration). Keeps `persistenceProblem()` honest about the device's storage.
 */
export function noteWriteFailure(error: string): void {
  diagnostics.writeFailures += 1;
  diagnostics.lastError = error;
}

export function incrementUnreadableBackupsCreated(): void {
  diagnostics.unreadableBackupsCreated = diagnostics.unreadableBackupsCreated + 1;
}

export function incrementUnreadableBackupsRemoved(): void {
  diagnostics.unreadableBackupsRemoved = diagnostics.unreadableBackupsRemoved + 1;
}

export function incrementLegacySourceRemovals(): void {
  diagnostics.legacySourceRemovals = diagnostics.legacySourceRemovals + 1;
}

export function resetPersistenceForTests(): void {
  activeOwner = null;
  armed = false;
  suspendDepth = 0;
  lastSeenRevision = 0;
  diagnostics.writeFailures = 0;
  diagnostics.lastError = null;
  diagnostics.staleWrites = 0;
  diagnostics.corruptEnvelope = false;
  diagnostics.suspended = false;
  diagnostics.armed = false;
  diagnostics.unreadableBackupsCreated = 0;
  diagnostics.unreadableBackupsRemoved = 0;
  diagnostics.legacySourceRemovals = 0;
}

// ── the StateStorage implementation ──────────────────────────

function parsePersistPayload(value: string | { state?: unknown }): unknown {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed.state ?? undefined;
    } catch {
      return undefined;
    }
  }
  return value?.state;
}

export const ownerPartitionStorage: StateStorage = {
  getItem(name: string): string | null {
    if (name !== ENVELOPE_KEY) return null;
    const result = readEnvelope();
    if (!result) return null;
    if (!result.ok) {
      noteCorruptEnvelope();
      return null;
    }
    if (result.repaired) noteCorruptEnvelope();
    lastSeenRevision = result.envelope.revision;
    const key = activeOwner ?? result.envelope.activeOwner ?? UNOWNED_OWNER;
    return JSON.stringify({
      state: selectSnapshot(result.envelope, key),
      version: SCHEMA_VERSION,
    });
  },

  setItem(name: string, value: string): void {
    if (name !== ENVELOPE_KEY) return;
    // No owner decided yet, or a transition is in flight: never persist.
    if (!armed || suspendDepth > 0 || !activeOwner) return;

    const snapshotSource = parsePersistPayload(value);
    if (snapshotSource === undefined) return;

    const storage = getBrowserStorage();
    const current = readEnvelope(storage);
    if (current && !current.ok) {
      // Do not overwrite bytes we cannot parse; keep them for recovery.
      backupUnreadable(current.raw, current.reason, storage);
      noteCorruptEnvelope();
      diagnostics.lastError = "corrupt-envelope";
      return;
    }

    const now = Date.now();
    const base = current ? current.envelope : null;
    if (!base) {
      diagnostics.lastError = "missing-envelope";
      return;
    }
    if (base.revision < lastSeenRevision) {
      // The stored envelope went backwards (another tab recreated it, or the
      // device was restored). Refuse to guess which copy is authoritative.
      diagnostics.staleWrites += 1;
      diagnostics.lastError = "stale-revision";
      return;
    }

    // Preserve partition metadata the store's `partialize` does not carry
    // (its provenance marker and update stamp); only the 11 owner fields come
    // from the in-memory state.
    const previous = base.partitions[activeOwner];
    const withMetadata =
      previous?.adoptedFrom && typeof snapshotSource === "object" && snapshotSource !== null
        ? { ...(snapshotSource as Record<string, unknown>), adoptedFrom: previous.adoptedFrom }
        : snapshotSource;

    const normalized = validateEnvelope(
      {
        version: SCHEMA_VERSION,
        revision: base.revision,
        activeOwner,
        partitions: { [activeOwner]: withMetadata },
        device: base.device,
        migration: base.migration,
        recovery: base.recovery,
      },
      now,
    );
    if (!normalized.ok) {
      diagnostics.lastError = `partition-invalid:${normalized.reason}`;
      return;
    }
    const snapshot = normalized.envelope.partitions[activeOwner];
    if (!snapshot) return;

    const next = upsertSnapshot(base, activeOwner, snapshot, now);
    const written = writeEnvelope(next, storage);
    if (!written.ok) {
      diagnostics.writeFailures += 1;
      diagnostics.lastError = written.error;
      return;
    }
    lastSeenRevision = next.revision;
    diagnostics.lastError = null;
  },

  removeItem(name: string): void {
    if (name !== ENVELOPE_KEY) return;
    // "Clear the store" means clear the LOADED owner's data. Wiping every
    // partition here would destroy other accounts' kitchens.
    if (!activeOwner) return;
    const storage = getBrowserStorage();
    const current = readEnvelope(storage);
    if (!current || !current.ok) return;
    const next = removeSnapshot(current.envelope, activeOwner, Date.now());
    writeEnvelope(next, storage);
  },
};
