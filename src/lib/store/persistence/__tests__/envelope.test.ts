// ─────────────────────────────────────────────────────────────
// RUCHI — envelope: serialisation, validation, partition isolation
// ─────────────────────────────────────────────────────────────
// Covers the schema obligations of `ruchi.store.v2`:
//   1. serialise → parse round trip
//   2. partition creation
//   3. partition isolation (one owner can never appear in another's read)
//   4. partition switching (selection by key)
//   5. device-scoped fields live OUTSIDE every partition
//   + validation rejects an unusable document instead of guessing
//   + eviction only ever removes non-active, non-unowned partitions

import { describe, expect, it } from "vitest";
import {
  MAX_PARTITIONS,
  emptyEnvelope,
  emptySnapshot,
  evictPartitions,
  isEmptySnapshot,
  normalizeSnapshot,
  partitionExists,
  removeSnapshot,
  selectSnapshot,
  upsertSnapshot,
  validateEnvelope,
} from "../envelope";
import { UNOWNED_OWNER, ownerKeyForLocalOwner, userOwnerKey } from "../owner-key";

const UUID_A = "494ad308-532c-41ea-be17-b6e2438cee24";
const UUID_B = "2e8e4037-a0de-4c4d-8c04-1a53dc8d930a";
const OWNER_A = userOwnerKey(UUID_A)!;
const OWNER_B = userOwnerKey(UUID_B)!;

function withData(name: string, now = 1_000) {
  const snapshot = normalizeSnapshot(
    {
      name,
      inventory: [{ id: "i1", ingredientId: "egg", addedAt: 1 }],
      history: [
        {
          id: "h1",
          recipeId: "dal",
          recipeName: "Dal",
          cookedAt: 10,
          servings: 1,
          proteinG: 1,
          calories: 1,
          cost: 1,
          deliveryCompareCost: 2,
        },
      ],
    },
    now,
  ).snapshot;
  return snapshot;
}

describe("serialise / parse", () => {
  it("round-trips an envelope through JSON", () => {
    const now = 5_000;
    let envelope = emptyEnvelope(now);
    envelope = upsertSnapshot(envelope, OWNER_A, withData("Asha", now), now);
    const parsed = JSON.parse(JSON.stringify(envelope));
    const result = validateEnvelope(parsed, now);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.envelope.version).toBe(2);
    expect(result.envelope.partitions[OWNER_A]!.name).toBe("Asha");
    expect(result.repaired).toBe(false);
  });

  it("rejects a document that is not an envelope, without losing the raw value", () => {
    const result = validateEnvelope({ version: 1, state: {} }, 1_000);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain("unsupported-version");
    expect(result.raw).toEqual({ version: 1, state: {} });
  });

  it("rejects a malformed active owner", () => {
    const envelope = { ...emptyEnvelope(1_000), activeOwner: "not-a-key" };
    const result = validateEnvelope(envelope, 1_000);
    expect(result.ok).toBe(false);
  });

  it("repairs bad fields instead of dropping the partition", () => {
    const raw = {
      ...emptyEnvelope(1_000),
      partitions: {
        [OWNER_A]: { name: "Asha", inventory: "not-an-array", history: [], prefs: null },
      },
    };
    const result = validateEnvelope(raw, 1_000);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repaired).toBe(true);
    expect(result.envelope.partitions[OWNER_A]!.name).toBe("Asha");
    expect(result.envelope.partitions[OWNER_A]!.inventory).toEqual([]);
    expect(result.envelope.partitions[OWNER_A]!.prefs.diet).toBe("eggetarian");
  });

  it("drops an owner key it cannot name", () => {
    const raw = {
      ...emptyEnvelope(1_000),
      partitions: { "not-a-key": withData("Ghost") },
    };
    const result = validateEnvelope(raw, 1_000);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.envelope.partitions)).toHaveLength(0);
    expect(result.repaired).toBe(true);
  });
});

describe("partition creation and isolation", () => {
  it("creates a partition with empty defaults", () => {
    const envelope = emptyEnvelope(1_000);
    expect(partitionExists(envelope, OWNER_A)).toBe(false);

    const next = upsertSnapshot(envelope, OWNER_A, withData("Asha"), 1_000);
    expect(partitionExists(next, OWNER_A)).toBe(true);
    expect(next.revision).toBe(1);
    expect(next.activeOwner).toBe(OWNER_A);
  });

  it("keeps another owner's partition byte-identical", () => {
    const now = 1_000;
    let envelope = upsertSnapshot(emptyEnvelope(now), OWNER_A, withData("Asha"), now);
    const frozen = JSON.stringify(envelope.partitions[OWNER_A]);

    envelope = upsertSnapshot(envelope, OWNER_B, withData("Bhavya", now + 1), now + 1);

    expect(JSON.stringify(envelope.partitions[OWNER_A])).toBe(frozen);
    expect(envelope.partitions[OWNER_B]!.name).toBe("Bhavya");
  });

  it("never returns another owner's data for a missing partition", () => {
    const now = 1_000;
    const envelope = upsertSnapshot(emptyEnvelope(now), OWNER_A, withData("Asha"), now);
    const other = selectSnapshot(envelope, OWNER_B);
    expect(other.name).toBe("");
    expect(isEmptySnapshot(other)).toBe(true);
  });

  it("switches the active owner without touching data", () => {
    const now = 1_000;
    let envelope = upsertSnapshot(emptyEnvelope(now), OWNER_A, withData("Asha"), now);
    envelope = upsertSnapshot(envelope, OWNER_B, withData("Bhavya"), now);

    const selectedA = selectSnapshot(envelope, OWNER_A);
    const selectedB = selectSnapshot(envelope, OWNER_B);
    expect(selectedA.name).toBe("Asha");
    expect(selectedB.name).toBe("Bhavya");
  });

  it("deletes exactly one partition", () => {
    const now = 1_000;
    let envelope = upsertSnapshot(emptyEnvelope(now), OWNER_A, withData("Asha"), now);
    envelope = upsertSnapshot(envelope, OWNER_B, withData("Bhavya"), now);
    const next = removeSnapshot(envelope, OWNER_A, now + 1);

    expect(partitionExists(next, OWNER_A)).toBe(false);
    expect(partitionExists(next, OWNER_B)).toBe(true);
    expect(next.activeOwner).toBe(OWNER_B);
  });
});

describe("device-scoped data", () => {
  it("keeps device fields outside every partition", () => {
    const now = 1_000;
    const envelope = upsertSnapshot(emptyEnvelope(now), OWNER_A, withData("Asha"), now);
    const serialized = JSON.stringify(envelope);

    // Device block exists once, at the document root.
    expect(envelope.device.writeFailures).toBe(0);
    expect(serialized.match(/"writeFailures"/g)).toHaveLength(1);
    // …and never inside a partition.
    expect(Object.keys(envelope.partitions[OWNER_A]!)).not.toContain("device");
    expect(Object.keys(envelope.partitions[OWNER_A]!)).not.toContain("lastWriteAt");
  });

  it("a partition holds only owner-scoped fields", () => {
    const snapshot = emptySnapshot(1_000);
    expect(Object.keys(snapshot).sort()).toEqual(
      [
        "attention",
        "history",
        "inventory",
        "lastNudges",
        "name",
        "notificationChannels",
        "notificationTypePrefs",
        "nudges",
        "pausedCooking",
        "prefs",
        "updatedAt",
      ].sort(),
    );
    // No identity, no token, no email.
    expect(JSON.stringify(snapshot)).not.toMatch(/account|token|email|cookingSessionToken/i);
  });
});

describe("eviction", () => {
  it("keeps the active and unowned partitions, dropping the least recent", () => {
    const now = 10_000;
    let envelope = emptyEnvelope(now);
    // Fill past the cap with plain user partitions, then protect the two
    // partitions the active-owner/empty-origin test cares about.
    for (let i = 0; i < MAX_PARTITIONS + 2; i++) {
      const key = `user:user-${i}`;
      envelope = upsertSnapshot(envelope, key, withData(`Owner ${i}`, now + i), now + i);
    }
    const active = `user:user-${MAX_PARTITIONS + 1}`;
    const device = UNOWNED_OWNER;
    envelope = upsertSnapshot(envelope, device, withData("Device", now + 300), now + 300);
    envelope = upsertSnapshot(envelope, active, withData("Active", now + 200), now + 200);

    const { envelope: evicted, evicted: removed } = evictPartitions(
      envelope,
      [active, device],
      now + 400,
    );

    expect(removed.length).toBeGreaterThan(0);
    expect(evicted.device.evictions).toBe(removed.length);
    expect(partitionExists(evicted, device)).toBe(true);
    expect(partitionExists(evicted, evicted.activeOwner)).toBe(true);
    expect(evicted.activeOwner).toBe(active);
    expect(Object.keys(evicted.partitions).length).toBeLessThanOrEqual(MAX_PARTITIONS);
    // The oldest were the ones to go.
    expect(partitionExists(evicted, "user:user-0")).toBe(false);
  });

  it("does nothing below the cap", () => {
    const envelope = upsertSnapshot(emptyEnvelope(1_000), OWNER_A, withData("Asha"), 1_000);
    const { evicted } = evictPartitions(envelope, [], 2_000);
    expect(evicted).toEqual([]);
  });

  it("never evicts the active owner or the unowned partition", () => {
    const now = 10_000;
    let envelope = emptyEnvelope(now);
    for (let i = 0; i < MAX_PARTITIONS + 2; i++) {
      const key = `user:spare-${i}`;
      envelope = upsertSnapshot(envelope, key, withData(`Spare ${i}`, now + i), now + i);
    }
    // Active owner and unowned are the freshest and protected.
    const active = `user:active-owner`;
    envelope = upsertSnapshot(envelope, active, withData("Active", now + 200), now + 200);
    envelope = upsertSnapshot(envelope, UNOWNED_OWNER, withData("Device", now + 300), now + 300);

    const { envelope: evicted, evicted: removed } = evictPartitions(
      envelope,
      [active, UNOWNED_OWNER],
      now + 400,
    );

    expect(removed.length).toBeGreaterThan(0);
    expect(partitionExists(evicted, active)).toBe(true);
    expect(partitionExists(evicted, UNOWNED_OWNER)).toBe(true);
    // The protected partitions were never considered for eviction.
    expect(removed).not.toContain(active);
    expect(removed).not.toContain(UNOWNED_OWNER);
    expect(Object.keys(evicted.partitions).length).toBeLessThanOrEqual(MAX_PARTITIONS);
  });

  it("keeps the empty origin when a fresh account adopts the device kitchen", () => {
    // Adoption writes a copy into the account partition and blanks the origin.
    // This is the stable-on-disk shape that the eviction helper must tolerate.
    const now = 1_000;
    let envelope = emptyEnvelope(now);
    envelope = upsertSnapshot(envelope, UNOWNED_OWNER, withData("Device Kitchen", now), now);
    envelope = upsertSnapshot(envelope, OWNER_A, { ...withData("Asha", now), adoptedFrom: UNOWNED_OWNER }, now + 1);
    envelope = upsertSnapshot(envelope, UNOWNED_OWNER, emptySnapshot(now + 2), now + 2);

    // Overfill past the cap, then protect the freshly adopted owner, the empty
    // origin, and the active owner so eviction cannot produce an envelope whose
    // active owner has no partition.
    for (let i = 0; i < MAX_PARTITIONS; i++) {
      const key = `user:spare-${i}`;
      envelope = upsertSnapshot(envelope, key, withData(`Spare ${i}`, now + 3 + i), now + 3 + i);
    }

    const { envelope: evicted } = evictPartitions(envelope, [OWNER_A, UNOWNED_OWNER], now + 300);
    expect(partitionExists(evicted, UNOWNED_OWNER)).toBe(true);
    expect(partitionExists(evicted, OWNER_A)).toBe(true);
    expect(partitionExists(evicted, evicted.activeOwner)).toBe(true);
    expect(Object.keys(evicted.partitions).length).toBeLessThanOrEqual(MAX_PARTITIONS);
  });

  it("does not lose a protected owner when that owner is also the oldest eviction candidate", () => {
    // Regression for the path where activeOwner has no partition when eviction
    // drops the last partition keyed by that owner during candidate pruning.
    const now = 1_000;
    let envelope = emptyEnvelope(now);
    const owner = `user:owned`;
    envelope = upsertSnapshot(envelope, owner, withData("Owned", now), now);
    // Fill past the cap with newer owners so the oldest is the protected one.
    for (let i = 0; i < MAX_PARTITIONS; i++) {
      const key = `user:extra-${i}`;
      envelope = upsertSnapshot(envelope, key, withData(`Extra ${i}`, now + 1 + i), now + 1 + i);
    }

    const { envelope: evicted, evicted: removed } = evictPartitions(envelope, [owner], now + 100);
    expect(partitionExists(evicted, owner)).toBe(true);
    // The active owner in the input is the last upserted extra; eviction
    // preserves a surviving active owner rather than rewriting it.
    expect(Object.keys(evicted.partitions).length).toBeLessThanOrEqual(MAX_PARTITIONS);
    expect(removed).toContain("user:extra-0");
  });
});

describe("allergy confirmation persistence", () => {
  const normalizePrefs = (prefs: Record<string, unknown>) =>
    normalizeSnapshot({ name: "A", prefs }, 1_000).snapshot.prefs;

  it("puts a legacy snapshot with no marker into needs_review", () => {
    const prefs = normalizePrefs({ diet: "vegetarian", allergies: [] });
    expect(prefs.allergies).toEqual([]);
    expect(prefs.allergyStatus).toBe("needs_review");
  });

  it("preserves an explicit empty-confirmation marker", () => {
    const prefs = normalizePrefs({
      diet: "vegetarian",
      allergies: [],
      allergyStatus: "confirmed_none",
    });
    expect(prefs.allergyStatus).toBe("confirmed_none");
  });

  it("preserves a confirmed non-empty selection", () => {
    const prefs = normalizePrefs({
      diet: "vegetarian",
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(prefs.allergies).toEqual(["milk"]);
    expect(prefs.allergyStatus).toBe("confirmed_selection");
  });

  it("never lets an inconsistent marker confirm an empty or non-empty list", () => {
    expect(
      normalizePrefs({ diet: "vegetarian", allergies: [], allergyStatus: "confirmed_selection" })
        .allergyStatus,
    ).toBe("needs_review");
    expect(
      normalizePrefs({ diet: "vegetarian", allergies: ["milk"], allergyStatus: "confirmed_none" })
        .allergyStatus,
    ).toBe("needs_review");
  });

  it("keeps unknown identifiers instead of rewriting them", () => {
    const prefs = normalizePrefs({
      diet: "vegetarian",
      allergies: ["milk", "legacy-alias"],
      allergyStatus: "unrecognized",
    });
    expect(prefs.allergies).toEqual(["milk", "legacy-alias"]);
    expect(prefs.allergyStatus).toBe("unrecognized");
  });
});

describe("owner-key classification", () => {
  it("maps the legacy marker forms without consulting a session", () => {
    expect(ownerKeyForLocalOwner(null).key).toBe(UNOWNED_OWNER);
    expect(ownerKeyForLocalOwner(UUID_A).key).toBe(OWNER_A);
    expect(ownerKeyForLocalOwner(`anon:${UUID_A}`).key).toBe(OWNER_A);
    expect(ownerKeyForLocalOwner("anon:not-a-uuid").kind).toBe("legacy");
    expect(ownerKeyForLocalOwner("").kind).toBe("legacy");
  });

  it("gives an opaque legacy id its own partition, never an unclaimed one", () => {
    expect(ownerKeyForLocalOwner("u1").key).toBe("user:u1");
  });
});
