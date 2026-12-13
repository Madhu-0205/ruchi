// ─────────────────────────────────────────────────────────────
// RUCHI — owner keys (Phase P1)
// ─────────────────────────────────────────────────────────────
// A partition is named by an OWNER KEY, never by anything the network
// supplies at read time:
//
//   local:unowned        this device's own, never-claimed kitchen
//   user:<RUCHI UUID>    a canonical account's kitchen
//   legacy:<raw>         data whose owner cannot be proven
//
// The Clerk subject never appears here, and no key is ever derived from an
// email address. `localOwner` (the pre-P1 field the UI and identity gate
// already understand) is a *view* over an owner key, so every existing
// consumer keeps working unchanged.

import { isRuchiUserId } from "@/lib/auth/identity";

/** This device's unclaimed kitchen. */
export const UNOWNED_OWNER = "local:unowned";
export const USER_OWNER_PREFIX = "user:";
export const LEGACY_OWNER_PREFIX = "legacy:";

export type OwnerKind = "unowned" | "user" | "legacy";

/**
 * A canonical RUCHI id is a UUID. The legacy Supabase authority (only reachable
 * with the Clerk gate OFF) authenticated opaque ids such as `u1`, and those
 * sessions must still keep their own partition — so a `user:` key accepts any
 * safe account id. Adoption, however, requires `isRuchiUserId`: an opaque id
 * can never claim this device's kitchen.
 */
const SAFE_ACCOUNT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function isAccountId(value: unknown): value is string {
  return isRuchiUserId(value) || (typeof value === "string" && SAFE_ACCOUNT_ID_RE.test(value));
}

/** True for a syntactically valid owner key (any kind). */
export function isOwnerKey(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 256) return false;
  if (value === UNOWNED_OWNER) return true;
  if (value.startsWith(USER_OWNER_PREFIX)) {
    return isAccountId(value.slice(USER_OWNER_PREFIX.length));
  }
  if (value.startsWith(LEGACY_OWNER_PREFIX)) {
    const raw = value.slice(LEGACY_OWNER_PREFIX.length);
    return raw.length > 0 && raw.length <= 200 && !/[\u0000-\u001f]/.test(raw);
  }
  return false;
}

/** Which namespace a key belongs to, or null when malformed. */
export function ownerKind(key: string): OwnerKind | null {
  if (!isOwnerKey(key)) return null;
  if (key === UNOWNED_OWNER) return "unowned";
  return key.startsWith(USER_OWNER_PREFIX) ? "user" : "legacy";
}

/** The canonical key for an account id. Null when the id cannot name a partition. */
export function userOwnerKey(userId: string): string | null {
  return isAccountId(userId) ? `${USER_OWNER_PREFIX}${userId}` : null;
}

/** The account id inside a `user:` key, else null. */
export function userIdFromOwnerKey(key: string): string | null {
  if (!key.startsWith(USER_OWNER_PREFIX)) return null;
  const id = key.slice(USER_OWNER_PREFIX.length);
  return isAccountId(id) ? id : null;
}

/** The raw legacy label inside a `legacy:` key (decoded), else null. */
export function legacyRawFromOwnerKey(key: string): string | null {
  if (!key.startsWith(LEGACY_OWNER_PREFIX)) return null;
  try {
    return decodeURIComponent(key.slice(LEGACY_OWNER_PREFIX.length));
  } catch {
    return null;
  }
}

function legacyOwnerKey(raw: string): string {
  return `${LEGACY_OWNER_PREFIX}${encodeURIComponent(raw)}`;
}

/**
 * Data whose owner could not be read at all (no `localOwner`, or a value that
 * is not a string). It gets a partition nobody can claim, so it is preserved
 * without being handed to whichever account signs in next.
 */
export function unmappedOwnerKey(): { key: string; kind: "legacy" } {
  return { key: `${LEGACY_OWNER_PREFIX}unmapped`, kind: "legacy" };
}

/** A legacy partition for a raw label that must not be treated as an account. */
export function legacyOwnerKeyFor(raw: string): { key: string; kind: "legacy" } {
  return { key: legacyOwnerKey(raw.length > 0 ? raw : "unmapped"), kind: "legacy" };
}

/**
 * Classify a persisted `localOwner` value into an owner key.
 *
 * This is the ONLY place legacy ownership is interpreted, and it reads the
 * stored marker itself — never a session, never an email:
 *
 *   null                  → the device's unclaimed kitchen
 *   <uuid>                → that account
 *   anon:<uuid>           → also that account (P0 signed-out leftovers, which
 *                           the approved P1 policy freezes as the account's own)
 *   anything else         → legacy:<raw>, isolated and never auto-adopted
 *   missing / malformed   → legacy:unmapped
 */
export function ownerKeyForLocalOwner(localOwner: string | null | undefined): {
  key: string;
  kind: OwnerKind;
} {
  if (localOwner === null) return { key: UNOWNED_OWNER, kind: "unowned" };
  if (typeof localOwner !== "string" || localOwner.length === 0) {
    return { key: legacyOwnerKey("unmapped"), kind: "legacy" };
  }
  if (localOwner.startsWith("anon:")) {
    const id = localOwner.slice("anon:".length);
    if (isRuchiUserId(id)) return { key: `${USER_OWNER_PREFIX}${id}`, kind: "user" };
    return { key: legacyOwnerKey(localOwner), kind: "legacy" };
  }
  if (isRuchiUserId(localOwner)) {
    return { key: `${USER_OWNER_PREFIX}${localOwner}`, kind: "user" };
  }
  // A legacy authority id that was already persisted as an owner label (e.g.
  // `u1`) keeps its own partition instead of becoming unresolvable.
  if (SAFE_ACCOUNT_ID_RE.test(localOwner)) {
    return { key: `${USER_OWNER_PREFIX}${localOwner}`, kind: "user" };
  }
  return { key: legacyOwnerKey(localOwner), kind: "legacy" };
}

/**
 * The `localOwner` label for a partition. `signedInAs` is the account
 * currently applied (null when signed out). Under the approved P1 policy a
 * signed-out session shows the unclaimed partition, so this can only be
 * `anon:<id>` for a partition that is *not* the active one — kept so the UI
 * can describe a frozen account honestly if it ever needs to.
 */
export function localOwnerForOwnerKey(
  key: string,
  signedInAs: string | null,
): string | null {
  if (key === UNOWNED_OWNER) return null;
  const id = userIdFromOwnerKey(key);
  if (id) return id === signedInAs ? id : `anon:${id}`;
  return legacyRawFromOwnerKey(key);
}
