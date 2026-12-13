// ─────────────────────────────────────────────────────────────
// RUCHI — deletion residue: v1 source + unreadable backups
// ─────────────────────────────────────────────────────────────
// Deleting the live v2 partition is not enough: the device also keeps a v1
// migration source (which a later rebuild would resurrect) and raw copies of
// any envelope it could not parse. This suite pins the purge's boundaries:
//
//   • a v1 snapshot OWNED by the deleted account is removed;
//   • a device-owned (`localOwner: null`) or ambiguous v1 snapshot is kept —
//     it is not the account's to delete, and it cannot resurrect the account;
//   • a backup naming the account loses that partition and nothing else;
//   • an unrelated backup is untouched;
//   • a backup that cannot be attributed is dropped (explicit deletion may not
//     leave the account's bytes behind);
//   • non-account owner keys are never purged.

import { beforeEach, describe, expect, it } from "vitest";
import { LEGACY_STORE_KEY, UNREADABLE_KEY_PREFIX } from "../envelope";
import { purgeDeletedOwnerArtifacts } from "../deletion";
import type { StorageLike } from "../storage";

const UUID_A = "494ad308-532c-41ea-be17-b6e2438cee24";
const UUID_B = "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a";
const OWNER_A = `user:${UUID_A}`;
const OWNER_B = `user:${UUID_B}`;
const UNOWNED = "local:unowned";

class FakeStorage implements StorageLike {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
});

const legacy = (state: Record<string, unknown>) =>
  JSON.stringify({ state, version: 0 });

const backupKey = (n = 1) => `${UNREADABLE_KEY_PREFIX}${n}`;

function writeBackup(raw: string, n = 1): string {
  const key = backupKey(n);
  storage.setItem(key, JSON.stringify({ reason: "invalid", at: n, raw }));
  return key;
}

describe("the v1 migration source", () => {
  it("is removed when the deleted account owned it", () => {
    storage.setItem(LEGACY_STORE_KEY, legacy({ localOwner: UUID_A, name: "Asha" }));

    const result = purgeDeletedOwnerArtifacts(OWNER_A, storage);

    expect(result.legacySourceRemoved).toBe(true);
    expect(storage.getItem(LEGACY_STORE_KEY)).toBeNull();
  });

  it("is kept when it belongs to the device's own kitchen", () => {
    const raw = legacy({ localOwner: null, name: "Device Kitchen" });
    storage.setItem(LEGACY_STORE_KEY, raw);

    const result = purgeDeletedOwnerArtifacts(OWNER_A, storage);

    expect(result.legacySourceRemoved).toBe(false);
    expect(storage.getItem(LEGACY_STORE_KEY)).toBe(raw);
  });

  it("is kept when it belongs to another account or an ambiguous label", () => {
    const other = legacy({ localOwner: UUID_B, name: "Bhavya" });
    storage.setItem(LEGACY_STORE_KEY, other);
    purgeDeletedOwnerArtifacts(OWNER_A, storage);
    expect(storage.getItem(LEGACY_STORE_KEY)).toBe(other);

    const ambiguous = legacy({ localOwner: "anon:not-a-uuid", name: "Mystery" });
    storage.setItem(LEGACY_STORE_KEY, ambiguous);
    purgeDeletedOwnerArtifacts(OWNER_A, storage);
    expect(storage.getItem(LEGACY_STORE_KEY)).toBe(ambiguous);
  });

  it("is kept when it cannot be parsed at all", () => {
    storage.setItem(LEGACY_STORE_KEY, "{not json");
    purgeDeletedOwnerArtifacts(OWNER_A, storage);
    expect(storage.getItem(LEGACY_STORE_KEY)).toBe("{not json");
  });
});

describe("unreadable-envelope backups", () => {
  const document = {
    version: 2,
    revision: 4,
    activeOwner: OWNER_A,
    partitions: {
      [OWNER_A]: { name: "Asha" },
      [OWNER_B]: { name: "Bhavya" },
      [UNOWNED]: { name: "Device Kitchen" },
    },
  };

  it("loses only the deleted account's partition", () => {
    const key = writeBackup(JSON.stringify(document));

    const result = purgeDeletedOwnerArtifacts(OWNER_A, storage);

    expect(result.backupsScrubbed).toBe(1);
    const wrapper = JSON.parse(storage.getItem(key) as string) as { raw: string; reason: string };
    expect(wrapper.reason).toBe("invalid");
    const scrubbed = JSON.parse(wrapper.raw) as typeof document;
    expect(scrubbed.partitions[OWNER_A]).toBeUndefined();
    expect(scrubbed.partitions[OWNER_B]).toEqual({ name: "Bhavya" });
    expect(scrubbed.partitions[UNOWNED]).toEqual({ name: "Device Kitchen" });
    // The backup can no longer name the deleted account as its active owner.
    expect(scrubbed.activeOwner).toBe(UNOWNED);
  });

  it("is untouched when it does not name the account", () => {
    const raw = JSON.stringify({
      version: 2,
      revision: 1,
      activeOwner: OWNER_B,
      partitions: { [OWNER_B]: { name: "Bhavya" } },
    });
    const key = writeBackup(raw);
    const before = storage.getItem(key);

    const result = purgeDeletedOwnerArtifacts(OWNER_A, storage);

    expect(result.backupsScrubbed).toBe(0);
    expect(result.backupsRemoved).toBe(0);
    expect(storage.getItem(key)).toBe(before);
  });

  it("is dropped when it cannot be attributed", () => {
    const unparseableWrapper = backupKey(1);
    storage.setItem(unparseableWrapper, "not-a-wrapper");
    const unparseableRaw = writeBackup("{not json", 2);

    const result = purgeDeletedOwnerArtifacts(OWNER_A, storage);

    expect(result.backupsRemoved).toBe(2);
    expect(storage.getItem(unparseableWrapper)).toBeNull();
    expect(storage.getItem(unparseableRaw)).toBeNull();
  });
});

describe("only an account's artifacts are purged", () => {
  it("never touches the device kitchen or ambiguous legacy data", () => {
    storage.setItem(LEGACY_STORE_KEY, legacy({ localOwner: null, name: "Device" }));
    const key = writeBackup(
      JSON.stringify({ version: 2, revision: 1, activeOwner: UNOWNED, partitions: {} }),
    );
    const before = storage.getItem(key);

    const forUnowned = purgeDeletedOwnerArtifacts(UNOWNED, storage);
    const forLegacy = purgeDeletedOwnerArtifacts("legacy:unmapped", storage);

    expect(forUnowned).toEqual({
      legacySourceRemoved: false,
      backupsScrubbed: 0,
      backupsRemoved: 0,
    });
    expect(forLegacy).toEqual(forUnowned);
    expect(storage.getItem(LEGACY_STORE_KEY)).not.toBeNull();
    expect(storage.getItem(key)).toBe(before);
  });
});
