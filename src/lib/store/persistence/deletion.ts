// ─────────────────────────────────────────────────────────────
// RUCHI — deletion residue (Phase P1)
// ─────────────────────────────────────────────────────────────
// Deleting an account must remove that account's data from EVERY place this
// device kept a copy of it. The live v2 partition is only one of three:
//
//   • `ruchi.store.v1` — the migration source, retained for recovery. When it
//     was owned by the deleted account, keeping it means a later "v2 is
//     unreadable" rebuild resurrects exactly the account that was deleted.
//   • `ruchi.store.v2.unreadable.*` — raw copies of an envelope we could not
//     parse. They carry whole partitions, the deleted one included.
//   • `legacy:<raw>` partitions — deliberately KEPT. Their owner was never
//     provable, so they are not this account's to delete, and removing them
//     would destroy someone else's only copy of ambiguous data.
//
// Nothing here touches the device's own kitchen or another account's
// partition: only the owner key being deleted is scrubbed. A backup that
// cannot be attributed is dropped rather than kept, because an explicit
// deletion is the one action that may not leave the account's bytes behind.
//
// P1 DELETION POLICY — narrow exception to "never delete v1":
//   The general P1 rule is "retain v1 as a recovery copy, never delete it."
//   The only exception is the account-owned v1 snapshot. If the stored v1
//   `localOwner` value parses to the account being deleted (canonical `user:`
//   owner key, after `ownerKeyForLocalOwner`), that v1 snapshot is removed,
//   because keeping it would let a later "v2 unreadable → rebuild from v1"
//   resurrect the account that was permanently deleted.
//
// Ownership is only ever proven from the v1 snapshot's own `localOwner` marker,
// interpreted by `ownerKeyForLocalOwner` — never from an email, a session, a UI
// label, or a Clerk subject. Ambiguous, device-owned (`localOwner: null`),
// unparseable, or other-account v1 snapshots are NOT removed. This is narrowly
// scoped: deletion never broadens to any other v1 key.

import { LEGACY_STORE_KEY, UNREADABLE_KEY_PREFIX } from "./envelope";
import { UNOWNED_OWNER, ownerKeyForLocalOwner, ownerKind } from "./owner-key";
import { getBrowserStorage, incrementLegacySourceRemovals, incrementUnreadableBackupsRemoved, listStorageKeys, type StorageLike } from "./storage";

export interface DeletionPurge {
  /** A v1 snapshot owned by the deleted account was removed. */
  legacySourceRemoved: boolean;
  /** Unreadable backups that named the account were rewritten without it. */
  backupsScrubbed: number;
  /** Unattributable backups dropped because they could not be scrubbed. */
  backupsRemoved: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Which owner key a v1 snapshot belongs to, or null when that cannot be read. */
function legacySnapshotOwnerKey(raw: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const state = asRecord(asRecord(parsed)?.state);
  if (!state || !Object.prototype.hasOwnProperty.call(state, "localOwner")) return null;
  const localOwner = state.localOwner;
  if (localOwner !== null && typeof localOwner !== "string") return null;
  return ownerKeyForLocalOwner(localOwner as string | null).key;
}

type BackupOutcome =
  | { kind: "foreign" }
  | { kind: "remove" }
  | { kind: "scrub"; value: string };

/**
 * Decide what to do with one unreadable-envelope backup. The backup is our own
 * `{ reason, at, raw }` wrapper around the exact bytes that failed validation.
 */
function scrubBackup(wrapperRaw: string, ownerKey: string): BackupOutcome {
  let wrapper: Record<string, unknown> | null = null;
  try {
    wrapper = asRecord(JSON.parse(wrapperRaw));
  } catch {
    wrapper = null;
  }
  if (!wrapper || typeof wrapper.raw !== "string") return { kind: "remove" };

  let envelope: Record<string, unknown> | null = null;
  try {
    envelope = asRecord(JSON.parse(wrapper.raw));
  } catch {
    envelope = null;
  }
  if (!envelope) return { kind: "remove" };

  const partitions = asRecord(envelope.partitions);
  if (!partitions) return { kind: "remove" };
  if (!Object.prototype.hasOwnProperty.call(partitions, ownerKey)) return { kind: "foreign" };

  const scrubbedPartitions = { ...partitions };
  delete scrubbedPartitions[ownerKey];
  const scrubbedEnvelope: Record<string, unknown> = {
    ...envelope,
    partitions: scrubbedPartitions,
  };
  if (scrubbedEnvelope.activeOwner === ownerKey) {
    scrubbedEnvelope.activeOwner = UNOWNED_OWNER;
  }
  return {
    kind: "scrub",
    value: JSON.stringify({ ...wrapper, raw: JSON.stringify(scrubbedEnvelope) }),
  };
}

/**
 * Remove a deleted account from every recoverable copy on this device. Only
 * `user:` keys are purged: the device kitchen and ambiguous legacy data are
 * not the deleted account's property.
 */
export function purgeDeletedOwnerArtifacts(
  ownerKey: string,
  storage: StorageLike | null = getBrowserStorage(),
): DeletionPurge {
  const result: DeletionPurge = {
    legacySourceRemoved: false,
    backupsScrubbed: 0,
    backupsRemoved: 0,
  };
  if (!storage || ownerKind(ownerKey) !== "user") return result;

  let legacyRaw: string | null = null;
  try {
    legacyRaw = storage.getItem(LEGACY_STORE_KEY);
  } catch {
    legacyRaw = null;
  }
  if (legacyRaw !== null && legacySnapshotOwnerKey(legacyRaw) === ownerKey) {
    try {
      storage.removeItem(LEGACY_STORE_KEY);
      result.legacySourceRemoved = true;
      incrementLegacySourceRemovals();
    } catch {
      // Best effort: the live envelope deletion is what the app relies on.
    }
  }

  for (const key of listStorageKeys(storage)) {
    if (!key.startsWith(UNREADABLE_KEY_PREFIX)) continue;
    let wrapperRaw: string | null = null;
    try {
      wrapperRaw = storage.getItem(key);
    } catch {
      continue;
    }
    if (wrapperRaw === null) continue;

    const outcome = scrubBackup(wrapperRaw, ownerKey);
    if (outcome.kind === "foreign") continue;
    try {
      if (outcome.kind === "scrub") {
        storage.setItem(key, outcome.value);
        result.backupsScrubbed += 1;
      } else {
        storage.removeItem(key);
        result.backupsRemoved += 1;
        incrementUnreadableBackupsRemoved();
      }
    } catch {
      // The backup is a recovery artifact, never read by the app; the failed
      // write leaves it in place without affecting the live envelope.
    }
  }

  return result;
}
