// ─────────────────────────────────────────────────────────────
// RUCHI — provisional identity map (DEVELOPMENT ADAPTER, PHASE 3.1 ONLY)
// ─────────────────────────────────────────────────────────────
// ⚠️  THIS IS NOT THE PERMANENT IDENTITY STORE.  ⚠️
//
// Until Phase 3.2 creates the Neon `users` + identity-mapping schema, there is
// nowhere authoritative to record `clerk_subject → RUCHI UUID` for a person
// who has no RUCHI account yet. This module keeps that mapping on the device
// so a new user's id is stable across sign-ins of the same browser, which is
// what lets their local cooking history survive a sign-in/sign-out cycle.
//
// What it deliberately does NOT do:
//   • it never claims an existing RUCHI UUID (that is the server's job, and
//     only for a verified email);
//   • it never shares state between subjects — per-subject keys, no fallback;
//   • it never leaves the browser.
//
// Consequences, documented in the Phase 3.1 report:
//   • a returning user on a *new device* gets a fresh provisional id until
//     3.2 links the account;
//   • Phase 3.2 must perform a ONE-TIME local owner remap
//     (`provisional id → canonical id`) so a sign-in after the swap does not
//     neutralise that device's history. The remap hook is
//     `remapLocalOwner()` below, unused in 3.1 by design.

const STORAGE_KEY = "ruchi.clerk.provisional.v1";

type ProvisionalMap = Record<string, string>;

function readableStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    // Safari private mode / blocked storage: identity still works for this
    // page session, it just cannot survive a reload.
    return null;
  }
}

let memoryFallback: ProvisionalMap = {};

function readMap(): ProvisionalMap {
  const storage = readableStorage();
  if (!storage) return memoryFallback;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: ProvisionalMap = {};
    for (const [subject, id] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof id === "string" && id.length > 0) clean[subject] = id;
    }
    return clean;
  } catch {
    return {};
  }
}

function writeMap(map: ProvisionalMap): void {
  const storage = readableStorage();
  if (!storage) {
    memoryFallback = map;
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    memoryFallback = map;
  }
}

/** RFC 4122 v4 shape from the platform, or a Math.random fallback. */
function newUuid(): string {
  const cryptoApi = typeof crypto !== "undefined" ? crypto : null;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

/**
 * The device's provisional RUCHI id for a Clerk subject, creating it once.
 * Deterministic per subject per device — never derived from the subject
 * string itself (a hash would look canonical while being unverifiable).
 */
export function provisionalUserIdFor(subject: string): string {
  const map = readMap();
  const existing = map[subject];
  if (existing && existing.length > 0) return existing;
  const created = newUuid();
  map[subject] = created;
  writeMap(map);
  return created;
}

/** True when this device minted a provisional id for the subject. */
export function hasProvisionalUserId(subject: string): boolean {
  return Boolean(readMap()[subject]);
}

/**
 * Phase 3.2 hook: move a device's local ownership from a provisional id to the
 * canonical one. Not called in Phase 3.1 — the canonical id does not exist yet.
 * Kept (and tested) so the swap has a single, obvious place to do it.
 */
export function remapLocalOwner(
  fromUserId: string,
  toUserId: string,
): { from: string; to: string } {
  return { from: fromUserId, to: toUserId };
}

/** Test hook: forget every provisional mapping. */
export function resetProvisionalIdentitiesForTests(): void {
  memoryFallback = {};
  const storage = readableStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clean up
  }
}
