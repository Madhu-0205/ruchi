// ─────────────────────────────────────────────────────────────
// RUCHI — client store (zustand + localStorage persistence)
// ─────────────────────────────────────────────────────────────
// Identity + durable data live in Supabase (auth + RLS-protected
// tables); local state stays responsive and ANONYMOUS-FIRST — every
// core feature works signed out from localStorage alone.
//
// Separation of concerns (enforced by imports):
// - Supabase (lib/auth/supabase*) owns identity, profiles, completed
//   meals and streaks. It never touches AI behavior.
// - The AI layer (lib/ai/*) is a server-backed helper only. It never
//   touches account state.
//
// Sync model:
// - Cloud is a mirror of durable data, never the source of truth for
//   the running UI. Local writes apply instantly; cloud writes are
//   async and failure-tolerant (quiet `syncError`, retried by syncNow).
// - Meals dedupe by (recipeId, local calendar day) in BOTH directions,
//   so anonymous progress migrates once and same-day duplicates never
//   multiply.
// - Streaks are computed locally (computeStreak, deterministic) and
//   server-side via the record_completed_meal_day RPC — the client
//   never sends a streak number anywhere.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  Intent,
  KitchenItem,
  MealHistoryEntry,
  NudgeEvent,
  NudgeKind,
  NotificationChannel,
  NotificationOpportunityType,
  UserPreferences,
} from "@/lib/types";
import { track } from "@/lib/engine/analytics";
import { defensibleSavings } from "@/lib/personality";
import { dayKeyOf } from "@/lib/datetime";
import { useScreen } from "@/lib/store/screens";
import {
  completePasswordReset as sbCompletePasswordReset,
  consumeRecoveryRedirect as sbConsumeRecoveryRedirect,
  currentUser as sbCurrentUser,
  onAuthChange,
  requestPasswordReset as sbRequestPasswordReset,
  type AuthSubscription,
  signIn as sbSignIn,
  signUp as sbSignUp,
  signOut as sbSignOut,
  type AccountUser,
  type AuthFailure,
} from "@/lib/auth/supabase-auth";
import {
  isRuchiUserId,
  ownsLocalData,
  type IdentityResolution,
} from "@/lib/auth/identity";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  ENVELOPE_KEY,
  SCHEMA_VERSION,
  emptyEnvelope,
  emptySnapshot,
  isEmptySnapshot,
  normalizeSnapshot,
  partitionExists,
  removeSnapshot,
  selectSnapshot,
  evictPartitions,
  upsertSnapshot,
  type StoreEnvelope,
} from "@/lib/store/persistence/envelope";
import {
  UNOWNED_OWNER,
  isOwnerKey,
  localOwnerForOwnerKey,
  ownerKind,
  userOwnerKey,
} from "@/lib/store/persistence/owner-key";
import {
  adoptionReasonCopy,
  decideAdoption,
  type AdoptionReason,
} from "@/lib/store/persistence/adoption";
import { purgeDeletedOwnerArtifacts } from "@/lib/store/persistence/deletion";
import { ensureMigrated } from "@/lib/store/persistence/migration";
import {
  armPersistence,
  disarmPersistence,
  noteWriteFailure,
  ownerPartitionStorage,
  persistenceDiagnostics,
  readEnvelope,
  resetPersistenceForTests,
  writeEnvelope,
  resumePersistenceWrites,
  suspendPersistenceWrites,
} from "@/lib/store/persistence/storage";
import { isClerkEnabled, isCloudDataEnabled } from "@/lib/auth/clerk-config";
import {
  fetchCompletedMeals,
  fetchCookingStats,
  fetchRecentCookedMeals,
  fetchNotificationPrefs,
  pushAttentionState,
  upsertNotificationChannels,
  upsertNotificationTypePrefs,
  pushKitchenMirror,
  pushLastAction,
  pushPausedSession,
  type NotificationChannel as PushChannel,
  fetchProfile,
  insertCompletedMeals,
  recordCookingCompletion,
  recordStreakDay,
  upsertProfile,
  type CookingStatsRow,
} from "@/lib/auth/supabase-data";
import { markNotificationEngaged } from "@/lib/auth/supabase-data";

export { dayKeyOf };

// ── constant helpers ──────────────────────────────────────────

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function makeSessionToken(): string {
  return `s-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

// ── types ─────────────────────────────────────────────────────

type LocalOwner = string | null;

interface RuchiState {
  name: string;
  inventory: KitchenItem[];
  prefs: UserPreferences;
  history: MealHistoryEntry[];
  nudges: NudgeEvent[];
  lastNudges: Partial<Record<NudgeKind, number>>;
  lastCookedAt?: number;

  /** Signed-in RUCHI account (Supabase). Null = anonymous. */
  account: AccountUser | null;
  /** Quiet sync indicator for Profile: last successful mirror time. */
  cloudSyncAt?: number;
  /** True when the last cloud write/read failed. */
  syncError: boolean;
  /** Auth failure kind for honest, non-technical error copy. */
  authError: AuthFailure | null;
  recoveryMode: boolean;
  pendingConfirmationEmail: string | null;
  /** The initial session question has been answered (success OR failure). */
  authReady: boolean;
  /** The initial session probe failed/timed out — the UI offers a retry. */
  authInitFailed: boolean;
  cloudStats: CookingStatsRow | null;
  recentCooked: MealHistoryEntry[];
  /**
   * Account-side allergy values observed at sign-in, when they differ from
   * this device or cannot be confirmed. Session-only: it is never persisted
   * and never written into another owner's partition. Undefined = no known
   * server state; null allergy array = server field absent (legacy).
   */
  serverAllergyStatus: "legacy" | "ready" | "unrecognized" | null;
  serverAllergies: string[] | null;
  attention: {
    lastShown: { type: import("@/lib/context/attention").AttentionType; recipeId?: string; at: number } | null;
    suppressionUntil: number | null;
  };
  pausedCooking: { recipeId: string; stepIndex: number; stepCount: number; pausedAt: number; servings?: number } | null;
  notificationChannels: Partial<Record<NotificationChannel, boolean>>;
  notificationTypePrefs: Partial<Record<NotificationOpportunityType, boolean>>;
  cookingSessionToken: string | null;

  localOwner: LocalOwner;

  // ── owner-partitioned persistence (Phase P1) ────────────────
  /** Owner key whose partition is loaded. Null until identity-aware hydration. */
  activeOwner: string | null;
  /** True only once the active owner's partition has been hydrated. */
  persistenceReady: boolean;
  /** True when the device kitchen partition has been loaded and armed. */
  isKitchenLoaded: boolean;
  /** Sanitised persistence problem, for an honest recovery surface. */
  persistenceError:
    | "storage"
    | "stale"
    | "corrupt"
    | "legacy-ambiguous"
    | "identity-unavailable"
    | null;
  /** Why this device's own kitchen was not handed to the signed-in account. */
  adoptionNotice: string | null;
  /** The signed-in account could not be confirmed by the identity resolver. */
  identityUnavailable: boolean;

  // ── Scan → home goal hand-off ────────────────────────────────
  // The scan screen PUBLISHES the goal chips the user confirmed; the home
  // screen CONSUMES exactly one publication and turns it into its active
  // recommendation goals. Four distinct states, never conflated:
  //
  //   revision 0                     → no transfer has ever been published
  //   revision > 0, !consumed, [g…]  → a non-empty transfer is pending
  //   revision > 0, !consumed, []    → an EMPTY transfer is pending (a real
  //                                    event: the user cleared every goal)
  //   revision > 0, consumed         → that transfer was already consumed
  //
  // The revision is the transfer identity — never the payload length. It is
  // strictly monotonic: it increments ONLY on publication, and is never
  // reset by consumption, navigation, or re-mounting home. That is what lets
  // a stale consumer be rejected instead of erasing a newer publication.
  // In-memory only (excluded from `partialize`), so it can never leak across
  // reloads or accounts.
  //
  // Session-ending paths (`signOut`, `resetAfterAccountDeletion`) mark the
  // current transfer consumed and clear its payload through the shared
  // `invalidatedScanTransfer` patch, so a hand-off cannot cross a session
  // boundary; the revision stays put. That is the only writer besides
  // publish/consume, and it only ever moves a transfer from pending to
  // consumed — never back.
  /** Goal chips handed over by the last published scan, `[]` included. */
  pendingScanGoals: Intent[];
  /** Confirmed scanned ingredient ids from the last published scan. */
  pendingScannedIds: string[];
  /** Identity of the newest publication. 0 = nothing ever published. */
  pendingScanGoalsRevision: number;
  /** True once the publication at the current revision was consumed. */
  pendingScanGoalsConsumed: boolean;

  // ── actions ──────────────────────────────────────────────────
  setName: (n: string) => void;
  addItem: (ingredientId: string) => void;
  removeItem: (ingredientId: string) => void;
  setItemExpiry: (ingredientId: string, expiresAt?: number) => void;
  clearKitchen: () => void;
  setPrefs: (p: Partial<UserPreferences>) => void;
  /**
   * Save explicit allergy confirmation. Rolls back and reports failure when
   * the device write fails, so a failed save can never look confirmed.
   */
  saveAllergyPreferences: (p: {
    allergies: string[];
    allergyStatus: "confirmed_none" | "confirmed_selection";
  }) => { ok: true } | { ok: false; reason: "storage" };
  logCookedMeal: (entry: Omit<MealHistoryEntry, "id" | "cookedAt">) => void;
  upsertNudges: (incoming: NudgeEvent[]) => void;
  markNudgesRead: () => void;
  resetAll: (opts?: { keepKitchen?: boolean }) => void;
  /** Local cleanup after the account was permanently DELETED on the server. */
  resetAfterAccountDeletion: () => void;

  // ── notification-type prefs (2.0 runtime) ────────────────────
  setNotificationChannel: (channel: NotificationChannel, enabled: boolean) => void;
  setNotificationType: (type: NotificationOpportunityType, enabled: boolean) => void;
  markNotificationOpened: (ledgerId: string) => void;
  markNotificationActioned: (ledgerId: string) => void;
  markAttentionShown: (
    type: import("@/lib/context/attention").AttentionType,
    recipeId?: string
  ) => void;
  dismissAttention: () => void;
  pauseCookingSession: (recipeId: string, stepIndex: number, stepCount: number, servings?: number) => void;
  clearPausedCooking: () => void;
  /** Mint the token that makes a cooking session's completion writes idempotent. */
  beginCookingSession: () => void;
  _makeSessionToken: () => string;
  /** Test-only: wipe nudge state through a real action (ownership boundary). */
  resetNudgeTestKit: () => void;

  // ── auth actions (real Supabase-backed paths) ─────────────────
  signIn: (email: string, password: string) => Promise<"signed-in" | "failed">;
  signUp: (
    email: string,
    password: string
  ) => Promise<"signed-in" | "needs-email-confirmation" | "failed">;
  requestPasswordReset: (email: string) => Promise<"sent" | "failed">;
  setNewPassword: (newPassword: string) => Promise<"updated" | "failed">;
  dismissConfirmationNotice: () => void;
  dismissRecovery: () => void;
  consumeRecoveryRedirect: () => void;
  signOut: () => void;
  /** Re-run the initial session check after a failure/timeout. */
  retryAuthInit: () => void;
  syncNow: () => void;

  // ── scan → home goal transfer ────────────────────────────────
  /** Publish a new transfer; returns its revision (strictly increasing). */
  setPendingScanGoals: (goals: Intent[], scannedIds?: string[]) => number;
  /** Consume exactly the publication at `expectedRevision`, once. */
  consumePendingScanGoals: (expectedRevision: number) => boolean;
}

// ── in-memory-only patch helpers ──────────────────────────────

/**
 * The ONE definition of scan-goal transfer invalidation.
 *
 * It retires the current transfer — payload cleared, explicitly non-pending —
 * and is spread into the caller's OWN state update, so a session-ending path
 * can never write half of it by hand. The revision is deliberately absent from
 * the patch: it stays monotonic and only ever moves on publication.
 *
 * Why a patch builder rather than a standalone store action: every consumer
 * must keep its reset ATOMIC. `resetAfterAccountDeletion` owns a single
 * in-memory wipe followed by `persist.clearStorage()`; a second `set()` after
 * that would re-write a persisted snapshot and undo the wipe the deletion
 * contract promises (and that its test pins). `signOut` stays a single update
 * for the same reason: no intermediate state worth persisting.
 */
function invalidatedScanTransfer(): Pick<
  RuchiState,
  "pendingScanGoals" | "pendingScannedIds" | "pendingScanGoalsConsumed"
> {
  return { pendingScanGoals: [], pendingScannedIds: [], pendingScanGoalsConsumed: true };
}

// ── store ─────────────────────────────────────────────────────

// One definition lives in the persistence layer, so the store's "empty" and a
// freshly created partition's "empty" can never drift apart.
const DEFAULT_PREFS: UserPreferences = DEFAULT_PREFERENCES;

/** Server values cannot carry a confirmation marker; make that explicit. */
function serverPrefsForReview(
  prefs: UserPreferences,
  state: "legacy" | "ready" | "unrecognized",
): UserPreferences {
  return {
    ...prefs,
    allergyStatus: state === "unrecognized" ? "unrecognized" : "needs_review",
  };
}

function sameAllergies(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

let profileTimer: ReturnType<typeof setTimeout> | null = null;
let pendingProfilePush: {
  accountId: string;
  displayName: string | null;
  prefs: UserPreferences;
} | null = null;

function cancelPendingProfilePush(): void {
  if (profileTimer) {
    clearTimeout(profileTimer);
    profileTimer = null;
  }
  pendingProfilePush = null;
}

/**
 * Debounced profile sync — the only delayed write in the store.
 *
 * Both the identity and the values are captured now, and both are re-checked
 * when the timer fires: a write is sent only when the capturing account is
 * still the active one, and the payload is always the captured one, never
 * whatever `name`/`prefs` happen to hold at fire time. That guards data
 * ownership as well as identity — a matching account id alone is not enough,
 * because the account can change under the same store shape mid-sign-in.
 */
function scheduleProfilePush(get: () => RuchiState) {
  const s = get();
  if (!s.account) return;
  // No cloud session exists while Clerk owns identity (Phase 3.1).
  if (!isCloudDataEnabled()) return;
  // An unresolved local/server conflict must not be "fixed" by pushing the
  // device's values over the account's. The user resolves it in Profile; that
  // explicit confirmation clears this marker and permits the write.
  if (s.serverAllergyStatus) return;

  cancelPendingProfilePush();
  pendingProfilePush = {
    accountId: s.account.id,
    displayName: s.name || null,
    prefs: s.prefs,
  };

  profileTimer = setTimeout(() => {
    profileTimer = null;
    const pending = pendingProfilePush;
    pendingProfilePush = null;
    if (!pending) return;
    const now = get();
    if (!now.account || now.account.id !== pending.accountId) return;
    void upsertProfile({
      displayName: pending.displayName,
      prefs: pending.prefs,
    }).then((r) => {
      if (r.ok) useRuchi.setState({ cloudSyncAt: Date.now(), syncError: false });
      else useRuchi.setState({ syncError: true });
    });
  }, 1200);
}

/** For the notification cron: mirrors the kitchen so the cron has something to read. */
function mirrorKitchenToServer(state: RuchiState): void {
  if (!state.account) return;
  void pushKitchenMirror({
    ids: state.inventory.map((i) => i.ingredientId),
    updatedAt: Date.now(),
  } as Parameters<typeof pushKitchenMirror>[0]);
}

function mirrorLastActionToServer(
  state: RuchiState,
  action: Parameters<typeof pushLastAction>[0]
): void {
  if (!state.account) return;
  void pushLastAction(action);
}

async function syncMeals(get: () => RuchiState): Promise<void> {
  const s = get();
  if (!s.account) return;
  // No cloud session exists while Clerk owns identity (Phase 3.1).
  if (!isCloudDataEnabled()) return;

  // Lifecycle-managed eviction: the signed-in owner path is the only stable
  // place eviction runs, so a partition is never evicted while it is being
  // adopted, restored, or transitioned (those paths suspend writes and keep the
  // active owner untouched).

  const remote = await fetchCompletedMeals();
  if (!remote.ok) {
    useRuchi.setState({ syncError: true });
    return;
  }

  const remoteKeys = new Set(remote.data.map(mealKey));
  const remoteLegacyKeys = new Set(remote.legacyKeys);
  const localKeys = new Set(s.history.map(mealKey));

  // TEMPORARY cross-version compatibility measure (one release only).
  //
  // The session log (cooking_completions) is authoritative, but a build that
  // predates this phase reads ONLY the legacy completed_meals table. Skipping
  // the legacy mirror for RPC-recorded meals therefore hid those meals from
  // every old client's own history (while the view and Home still counted
  // them). Until the old-client support window closes we mirror a meal unless
  // the LEGACY table already holds it: new cooks are visible everywhere again,
  // and statistics stay correct because migration 0007's view reads the legacy
  // row as the mirror of the session rather than a second meal.
  //
  // REMOVE THIS after the old-client support window ends: eligibility must go
  // back to `!remoteKeys.has(...)` (the union read), which is what stops the
  // mirror from being written at all for RPC-recorded meals.
  const missingRemotely = s.history.filter((e) => {
    const key = mealKey(e);
    return !remoteKeys.has(key) || !remoteLegacyKeys.has(key);
  });
  if (missingRemotely.length > 0) {
    const ins = await insertCompletedMeals(missingRemotely);
    if (!ins.ok) {
      useRuchi.setState({ syncError: true });
      return;
    }
    // The streak is recorded server-side from the local calendar day only —
    // the client never sends a streak number. One call per migrated meal;
    // the RPC dedupes same-day repeats.
    const streakWrites = await Promise.all(
      missingRemotely.map((e) => recordStreakDay(e.cookedAt))
    );
    if (streakWrites.some((w) => !w.ok)) useRuchi.setState({ syncError: true });
  }

  // The reader already returns one row per dish-day; keep the merge itself
  // honest too, so a duplicated remote list can never append two copies of
  // one meal (concurrent legacy uploads have no unique index to stop them).
  const seenFresh = new Set<string>();
  const freshLocally = remote.data.filter((e) => {
    const key = mealKey(e);
    if (localKeys.has(key) || seenFresh.has(key)) return false;
    seenFresh.add(key);
    return true;
  });
  if (freshLocally.length > 0) {
    const merged = [...freshLocally, ...s.history]
      .sort((a, b) => b.cookedAt - a.cookedAt)
      .slice(0, 200);
    useRuchi.setState({
      history: merged,
      lastCookedAt: Math.max(s.lastCookedAt ?? 0, ...merged.map((h) => h.cookedAt)) || s.lastCookedAt,
    });
  }

  useRuchi.setState({ cloudSyncAt: Date.now(), syncError: false });

  // After a mirror, drop stale account partitions if a real device has littered
  // too many owner partitions on disk. Silently survives: this only removes old
  // empty partitions for owners this device never loaded in this session.
  (function maybeEvict(getter: () => RuchiState, now: number) {
    const ownerKey = getter().activeOwner;
    if (!ownerKey || ownerKind(ownerKey) === "legacy") return;
    const envelope = currentEnvelope();
    const dropEligible = Object.keys(envelope.partitions).filter(
      (k) =>
        k !== ownerKey &&
        k !== UNOWNED_OWNER &&
        isOwnerKey(k) &&
        ownerKind(k) === "user" &&
        (!envelope.partitions[k] || isEmptySnapshot(envelope.partitions[k])),
    );
    if (dropEligible.length === 0) return;
    const keep = [ownerKey, UNOWNED_OWNER, ...dropEligible.map((k) => k)];
    const ev = evictPartitions(envelope, keep, now);
    if (ev.evicted.length === 0) return;
    const written = writeEnvelope(ev.envelope);
    if (!written.ok) return;
    // Record the consequences, never the user content.
    noteWriteFailure("eviction" + (ev.evicted.length > 1 ? "s" : ""));
  })(get, Date.now());
}

function resetScreenToHome(): void {
  // An owner change keeps the current safe destination (a user who signs in
  // from Profile stays on Profile; a recipe they opened stays open) and only
  // drops the previous owner's navigation stack. Cooking or a transient scan
  // is retired to Home because it belongs to the previous owner's session.
  useScreen.getState().onOwnerChange();
}

// ── owner-partitioned transitions (Phase P1) ─────────────────
// Every ownership change goes through `loadPartition`, which is the ONLY
// place that swaps the loaded owner. Its contract:
//
//   1. writes are suspended for the whole transition, so a state update can
//      never land inside the partition we are leaving or arriving at;
//   2. the owner key is armed before any read, so hydration reads exactly the
//      partition identity resolution chose;
//   3. the previous owner's fields are neutralised in the SAME set() that
//      clears `persistenceReady`, so another owner's name/prefs/history can
//      never be rendered — not even for one frame — while the swap happens;
//   4. writes resume only after the new partition is in memory.

/** Every field a partition owns, at its empty value. */
function neutralOwnerFields(): Partial<RuchiState> {
  return {
    name: "",
    prefs: DEFAULT_PREFS,
    inventory: [],
    history: [],
    lastCookedAt: undefined,
    nudges: [],
    lastNudges: {},
    notificationChannels: {},
    notificationTypePrefs: {},
    attention: { lastShown: null, suppressionUntil: null },
    pausedCooking: null,
    serverAllergyStatus: null,
    serverAllergies: null,
  };
}

/** Session-scoped fields retired at every sign-out boundary. */
function sessionResetPatch(): Partial<RuchiState> {
  return {
    account: null,
    cloudSyncAt: undefined,
    cloudStats: null,
    recentCooked: [],
    cookingSessionToken: null,
    syncError: false,
    authError: null,
    recoveryMode: false,
    pendingConfirmationEmail: null,
    serverAllergyStatus: null,
    serverAllergies: null,
    ...invalidatedScanTransfer(),
  };
}

let migrationChecked = false;

/** Run the one-shot v1 → v2 migration at most once per process. */
function ensureMigrationOnce(): void {
  if (migrationChecked) return;
  const outcome = ensureMigrated();
  if (outcome.status === "failed") {
    useRuchi.setState({ persistenceError: "storage" });
    return; // retry on the next transition instead of pretending it worked
  }
  migrationChecked = true;
}

function currentEnvelope(): StoreEnvelope {
  const result = readEnvelope();
  if (result && result.ok) return result.envelope;
  return emptyEnvelope(Date.now());
}

/** Collapse duplicate dish+day rows (the server may hold a session + mirror pair). */
function dedupeMeals(entries: MealHistoryEntry[]): MealHistoryEntry[] {
  const seen = new Set<string>();
  const out: MealHistoryEntry[] = [];
  for (const entry of entries) {
    const key = mealKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out.slice(0, 200);
}

/** A sanitised persistence problem derived from diagnostics + the owner kind. */
function persistenceProblem(ownerKey: string): RuchiState["persistenceError"] {
  const diagnostics = persistenceDiagnostics();
  if (diagnostics.writeFailures > 0) return "storage";
  if (diagnostics.staleWrites > 0) return "stale";
  if (diagnostics.corruptEnvelope) return "corrupt";
  if (ownerKind(ownerKey) === "legacy") return "legacy-ambiguous";
  return null;
}

/**
 * Copy the unclaimed partition into an account partition, in one envelope
 * write, then read it back. The source is never cleared: it stays as the
 * recoverable origin until the destination is verified.
 */
function adoptPartition(sourceKey: string, targetKey: string): boolean {
  // Read the REAL envelope, never the empty fallback: writing a fallback here
  // would replace every other owner's partition with just this copy.
  const current = readEnvelope();
  if (!current || !current.ok) {
    noteWriteFailure(current ? "envelope-unreadable" : "storage-unavailable");
    useRuchi.setState({ persistenceError: "storage" });
    return false;
  }
  const envelope = current.envelope;
  const source = selectSnapshot(envelope, sourceKey);
  const now = Date.now();
  const next = upsertSnapshot(envelope, targetKey, { ...source, adoptedFrom: sourceKey }, now);
  const written = writeEnvelope(next);
  if (!written.ok) {
    noteWriteFailure(written.error);
    useRuchi.setState({ persistenceError: "storage" });
    return false;
  }
  const check = readEnvelope();
  const stored = check && check.ok ? check.envelope.partitions[targetKey] : undefined;
  if (!stored || stored.adoptedFrom !== sourceKey) {
    noteWriteFailure("copy-not-verified");
    useRuchi.setState({ persistenceError: "storage" });
    return false;
  }

  // Verified. Only NOW may the origin be released: leaving a full copy in the
  // device's own kitchen would show the account's data to the next signed-out
  // session — exactly the re-labelling the approved policy forbids.
  if (sourceKey === UNOWNED_OWNER) {
    const releasedAt = Date.now();
    const latest = readEnvelope();
    const released =
      latest && latest.ok
        ? writeEnvelope({
            ...upsertSnapshot(
              latest.envelope,
              UNOWNED_OWNER,
              emptySnapshot(releasedAt),
              releasedAt,
            ),
            activeOwner: targetKey,
          })
        : ({ ok: false, error: latest ? "envelope-unreadable" : "storage-unavailable" } as const);
    const afterRelease = released.ok ? readEnvelope() : null;
    const originHoldsData =
      afterRelease === null ||
      !afterRelease.ok ||
      !isEmptySnapshot(selectSnapshot(afterRelease.envelope, UNOWNED_OWNER));
    if (!released.ok || originHoldsData) {
      // The release is part of the adoption, not a clean-up: an unreleased
      // origin would leave the account's data on this device under the
      // signed-out label. Fail the adoption, drop the copy we just wrote (best
      // effort) so no second accessible copy exists, and leave the intact
      // origin for the next transition to retry.
      noteWriteFailure(released.ok ? "source-not-released" : released.error);
      useRuchi.setState({ persistenceError: "storage" });
      const rollbackBase = readEnvelope();
      if (rollbackBase && rollbackBase.ok) {
        writeEnvelope(removeSnapshot(rollbackBase.envelope, targetKey, Date.now()));
      }
      return false;
    }
  }
  return true;
}

/**
 * Swap the loaded owner. Never call without resolving identity first.
 */
async function loadPartition(
  ownerKey: string,
  patch: Partial<RuchiState>,
  signedInAs: string | null,
  options: { keepFlowSettled?: boolean } = {},
): Promise<void> {
  suspendPersistenceWrites();
  try {
    armPersistence(ownerKey);
    useRuchi.setState({
      ...neutralOwnerFields(),
      ...patch,
      activeOwner: ownerKey,
      // The label follows the OWNER KEY immediately, not the data: a surface
      // that reads it during the transition must never describe the previous
      // owner (or call an account's data "leftovers").
      localOwner: localOwnerForOwnerKey(ownerKey, signedInAs),
      // A sign-in holds the flow at "initializing" (the splash) until the
      // account's partition is in memory. A sign-out does not: the fields are
      // already neutralised above, so there is nothing of the previous owner
      // to expose, and the flow can settle in one transition.
      persistenceReady: options.keepFlowSettled === true,
      isKitchenLoaded: options.keepFlowSettled === true,
    });
    await useRuchi.persist.rehydrate();
    useRuchi.setState({
      persistenceReady: true,
      localOwner: localOwnerForOwnerKey(ownerKey, signedInAs),
      persistenceError: persistenceProblem(ownerKey),
    });
  } finally {
    resumePersistenceWrites();
  }
}

/**
 * Apply a signed-in account. A confirmed identity's partition is chosen by the
 * canonical id; the identity resolution (or, on the legacy authority, the
 * pre-P1 ownership gate) decides whether this device's own kitchen may come
 * along. An identity we cannot confirm keeps using the device kitchen.
 */
async function signInToPartition(
  user: AccountUser,
  resolution: IdentityResolution | null,
): Promise<void> {
  ensureMigrationOnce();
  const before = useRuchi.getState();

  // Approved policy (design §5.2): an identity RUCHI has not confirmed — an
  // unverified email, or a lookup that could not answer — never claims this
  // device and never switches ownership. The session keeps writing to the
  // device's own kitchen. Without this, the session would load a partition
  // named by a provisional id, and everything typed there would be stranded
  // the moment the same person resolves to a canonical id.
  const unclaimedStatus: AdoptionReason | null =
    resolution?.status === "unverified" || resolution?.status === "unavailable"
      ? resolution.status
      : null;

  const sourceKey = before.activeOwner ?? UNOWNED_OWNER;
  // Unverified identities must not write into the device partition (that would
  // make their edits adoptable by a later `created` account) nor into a
  // provisional partition that adoption could reach. Instead they get a
  // dedicated, non-adoptable partition keyed by their provisional id, seeded
  // from the device kitchen so the person still sees their local data. The
  // device partition (and any genuine local data in it) stays untouched and
  // remains adoptable by a later verified account. `unavailable` keeps using
  // the device partition (no ownership change).
  let targetKey: string | null;
  if (unclaimedStatus === "unverified") {
    targetKey = userOwnerKey(user.id);
    if (targetKey) {
      const env = currentEnvelope();
      if (!partitionExists(env, targetKey)) {
        const deviceSnapshot = selectSnapshot(env, UNOWNED_OWNER);
        const now = Date.now();
        const seeded = upsertSnapshot(env, targetKey, { ...deviceSnapshot, updatedAt: now }, now);
        const written = writeEnvelope(seeded);
        if (!written.ok) {
          noteWriteFailure(written.error);
          useRuchi.setState({ persistenceError: "storage" });
        }
      }
    }
  } else if (unclaimedStatus) {
    targetKey = UNOWNED_OWNER;
  } else {
    targetKey = userOwnerKey(user.id);
  }

  // The resolved (Clerk) authority must hand us a canonical RUCHI UUID. An
  // opaque or subject-shaped id here means the resolution is not trustworthy,
  // so fail closed and leave the current owner's data alone.
  if (resolution && !isRuchiUserId(user.id)) {
    useRuchi.setState({
      persistenceError: "identity-unavailable",
      identityUnavailable: true,
    });
    return;
  }

  if (!targetKey) {
    // A non-canonical id cannot name a partition. Fail closed: keep the
    // current owner's data, do not apply an account we cannot place.
    useRuchi.setState({
      persistenceError: "identity-unavailable",
      identityUnavailable: true,
    });
    return;
  }

  const envelope = currentEnvelope();
  const source = selectSnapshot(envelope, sourceKey);
  const targetSnapshot = selectSnapshot(envelope, targetKey);
  const targetExists = partitionExists(envelope, targetKey);
  const targetEmpty = !targetExists || isEmptySnapshot(targetSnapshot);

  // An unconfirmed identity has no destination to consider: it never copies,
  // so the adoption table is not consulted at all. Asking it would describe the
  // device kitchen as an occupied destination and produce the wrong notice.
  const decision = unclaimedStatus
    ? null
    : decideAdoption({
        resolution,
        accountId: user.id,
        subject: null,
        // Only the legacy authority has no resolution; its session id is already
        // server-verified, so the pre-P1 gate is the strictest signal available.
        legacyOwnership: resolution ? false : ownsLocalData(before.localOwner, user.id),
        sourceKind: ownerKind(sourceKey) ?? "legacy",
        sourceNonEmpty: !isEmptySnapshot(source),
        target: {
          exists: targetExists,
          nonEmpty: !isEmptySnapshot(targetSnapshot),
          adoptedFrom: targetSnapshot.adoptedFrom,
        },
        sourceKey,
      });

  const adopted = decision?.adopt === true ? adoptPartition(sourceKey, targetKey) : false;
  const notice = unclaimedStatus
    ? adoptionReasonCopy(unclaimedStatus)
    : decision?.adopt === true
      ? adopted
        ? null
        : adoptionReasonCopy("adoption-incomplete")
      : decision
        ? adoptionReasonCopy(
            decision.reason === "source-is-not-unclaimed" && resolution?.status === "linked"
              ? "linked"
              : decision.reason,
          )
        : null;

  // A real owner change retires the previous session's transient state. A
  // same-owner re-entry keeps it (a refresh is not a different person).
  const ownerChanged = before.activeOwner !== targetKey;
  await loadPartition(
    targetKey,
    {
      account: user,
      authError: null,
      identityUnavailable: resolution?.status === "unavailable",
      adoptionNotice: notice,
      ...(ownerChanged
        ? {
            cloudSyncAt: undefined,
            cloudStats: null,
            recentCooked: [],
            cookingSessionToken: null,
            syncError: false,
          }
        : {}),
      ...invalidatedScanTransfer(),
    },
    user.id,
  );
  resetScreenToHome();

  // An unconfirmed identity is not a new owner: it has no partition to seed and
  // must not trigger a server read against a provisional id.
  const newOwner = unclaimedStatus === null && !adopted && decision?.adopt !== true && targetEmpty;

  // Both authorities share the same hydrated-partition lifecycle. The legacy
  // Supabase path still applies `signInToPartition` with a null resolution, but
  // it does so through exactly this function, so Clerk-disabled sign-in/sign-up
  // use the same owner-partition isolation and hydration rules as the Clerk path.
  //
  // When Clerk has taken over identity, RUCHI's rows are still authorized by
  // Supabase Auth + RLS, and that session no longer exists — so the cloud read
  // only runs when that session is actually available.
  if (!isCloudDataEnabled()) return;

  if (newOwner) {
    const [profile, meals, stats, recent, notifPrefs] = await Promise.all([
      fetchProfile(),
      fetchCompletedMeals(),
      fetchCookingStats(),
      fetchRecentCookedMeals(8),
      fetchNotificationPrefs(),
    ]);

    // (Legacy Clerk-off path shared the signature pre-P1: `signInToPartition`
    // always used the legacy owner gate for the real Supabase authority. The
    // legacy path therefore follows the same ownership-classified hydration as
    // the Clerk path and does not create or read a provisional partition. Being
    // out of Clerk does not open a cross-account window.)
    // Only THIS owner's server state ever lands here. A failed read leaves the
    // empty partition in place, never another owner's values.
    // One cooking session counts once: the server can hold two rows for the
    // same dish+day (session log + legacy mirror), and a fresh owner's first
    // read must collapse them exactly like `syncMeals` does.
    const freshHistory = meals.ok ? dedupeMeals(meals.data) : [];
    const patch: Partial<RuchiState> = {
      cloudSyncAt: Date.now(),
      syncError: !(profile.ok && meals.ok),
      history: freshHistory,
      lastCookedAt: freshHistory[0] ? freshHistory[0].cookedAt : undefined,
      cloudStats: stats.ok ? stats.data : null,
      recentCooked: recent.ok ? recent.data : [],
      notificationChannels: notifPrefs.ok ? (notifPrefs.data?.channels ?? {}) : {},
      notificationTypePrefs: notifPrefs.ok ? (notifPrefs.data?.typePrefs ?? {}) : {},
      prefs:
        profile.ok && profile.data?.prefs
          ? serverPrefsForReview(profile.data.prefs, profile.data.allergyState)
          : DEFAULT_PREFS,
      name: profile.ok ? (profile.data?.displayName ?? "") : "",
      // This owner had no partition, so adopting the account's values is the
      // initial load, not an overwrite. The values still require review.
      serverAllergyStatus: null,
      serverAllergies: null,
    };
    useRuchi.setState(patch);
    return;
  }

  // Returning owner (or an adopted device): their own partition is authoritative.
  const profile = await fetchProfile();
  const preReadState = useRuchi.getState();
  if (profile.ok && profile.data) {
    const s = useRuchi.getState();
    const patch: Partial<RuchiState> = {};
    if (!s.name && profile.data.displayName) patch.name = profile.data.displayName;
    const serverPrefs = profile.data.prefs;
    if (!serverPrefs) {
      // The account has no allergy field. Never infer confirmation, and keep
      // this device's identifiers untouched until the user reviews.
      patch.serverAllergyStatus = "legacy";
      patch.serverAllergies = [];
      patch.prefs = {
        ...s.prefs,
        allergyStatus:
          s.prefs.allergyStatus === "unrecognized" ? "unrecognized" : "needs_review",
      };
    } else if (!sameAllergies(serverPrefs.allergies, s.prefs.allergies)) {
      // Conflicting values: preserve both, pause recommendations.
      patch.serverAllergyStatus = profile.data.allergyState;
      patch.serverAllergies = serverPrefs.allergies;
      patch.prefs = {
        ...s.prefs,
        allergyStatus:
          s.prefs.allergyStatus === "unrecognized" ? "unrecognized" : "needs_review",
      };
    } else {
      patch.serverAllergyStatus = null;
      patch.serverAllergies = null;
    }
    if (Object.keys(patch).length > 0) useRuchi.setState(patch);
  } else if (!profile.ok) {
    // The authoritative account state could not be read: fail closed.
    useRuchi.setState({
      syncError: true,
      prefs: {
        ...preReadState.prefs,
        allergyStatus:
          preReadState.prefs.allergyStatus === "unrecognized"
            ? "unrecognized"
            : "needs_review",
      },
    });
  }

  await syncMeals(useRuchi.getState);
  const s = useRuchi.getState();
  if (
    !s.serverAllergyStatus &&
    (s.name || JSON.stringify(s.prefs) !== JSON.stringify(DEFAULT_PREFS))
  ) {
    scheduleProfilePush(useRuchi.getState);
  }
}

/**
 * Sign-out / session expiry. The account's partition is FROZEN exactly as it
 * is on disk; the app switches to the device's own unclaimed kitchen. No
 * account data is relabelled, copied or deleted.
 */
async function signOutToUnclaimed(patch: Partial<RuchiState> = {}): Promise<void> {
  ensureMigrationOnce();
  cancelPendingProfilePush();
  await loadPartition(
    UNOWNED_OWNER,
    {
      ...sessionResetPatch(),
      adoptionNotice: null,
      identityUnavailable: false,
      ...patch,
    },
    null,
    { keepFlowSettled: true },
  );
}

/**
 * Identity-aware hydration for a device with no session. Exported for the app
 * shell: the store deliberately does not hydrate at import time.
 */
export async function hydrateLocalPersistence(): Promise<void> {
  const s = useRuchi.getState();
  if (s.persistenceReady) return;
  if (s.account) return; // the sign-in transition owns this load
  await signOutToUnclaimed();
}

/** Delete exactly one owner's partition, then return to the device kitchen. */
async function deleteOwnerPartition(ownerKey: string): Promise<void> {
  const envelope = currentEnvelope();
  const next = removeSnapshot(envelope, ownerKey, Date.now());
  if (next !== envelope) {
    const written = writeEnvelope(next);
    if (!written.ok) useRuchi.setState({ persistenceError: "storage" });
  }
  // The partition is only the live copy. The migration source and any
  // unreadable-envelope backup can still hold the same account's data — and a
  // later v1 rebuild would resurrect it — so deletion scrubs those too.
  purgeDeletedOwnerArtifacts(ownerKey);
  disarmPersistence();
  await signOutToUnclaimed({ persistenceReady: false });
}

/** The owner-scoped slice that lives in a partition. Nothing identity-bearing. */
type PersistedRuchiState = Pick<
  RuchiState,
  | "name"
  | "inventory"
  | "prefs"
  | "history"
  | "attention"
  | "pausedCooking"
  | "notificationChannels"
  | "notificationTypePrefs"
  | "nudges"
  | "lastNudges"
  | "lastCookedAt"
>;

export const useRuchi = create<RuchiState>()(
  persist<RuchiState, [], [], PersistedRuchiState>(
    (set, get) => ({
      name: "",
      inventory: [],
      prefs: DEFAULT_PREFS,
      history: [],
      nudges: [],
      lastNudges: {},
      lastCookedAt: undefined,
      isKitchenLoaded: false,

      account: null,
      localOwner: null,
      activeOwner: null,
      persistenceReady: false,
      persistenceError: null,
      adoptionNotice: null,
      identityUnavailable: false,
      cloudSyncAt: undefined,
      cloudStats: null,
      recentCooked: [],
      serverAllergyStatus: null,
      serverAllergies: null,
      attention: { lastShown: null as { type: import("@/lib/context/attention").AttentionType; recipeId?: string; at: number } | null, suppressionUntil: null as number | null },
      pausedCooking: null as { recipeId: string; stepIndex: number; stepCount: number; pausedAt: number } | null,
      cookingSessionToken: null,
      syncError: false,
      authError: null as AuthFailure | null,
      authReady: false,
      authInitFailed: false,
      recoveryMode: false,
      notificationChannels: {} as Partial<Record<PushChannel, boolean>>,
      notificationTypePrefs: {} as Partial<Record<NotificationOpportunityType, boolean>>,
      pendingConfirmationEmail: null,

      pendingScanGoals: [],
      pendingScannedIds: [],
      pendingScanGoalsRevision: 0,
      pendingScanGoalsConsumed: false,

      // ── identity + reset paths ──────────────────────────────────
      setName: (n: string) => {
        set({ name: n });
        scheduleProfilePush(get);
      },

      addItem: (ingredientId: string) => {
        if (get().inventory.some((i) => i.ingredientId === ingredientId)) return;
        const item: KitchenItem = { id: makeId(), ingredientId, addedAt: Date.now() };
        set({ inventory: [...get().inventory, item] });
        track("ingredient_added", { ingredientId });
        mirrorKitchenToServer(get());
      },

      removeItem: (ingredientId: string) => {
        set({ inventory: get().inventory.filter((i) => i.ingredientId !== ingredientId) });
        mirrorKitchenToServer(get());
      },

      setItemExpiry: (ingredientId: string, expiresAt?: number) => {
        set({
          inventory: get().inventory.map((i) =>
            i.ingredientId === ingredientId ? { ...i, expiresAt } : i
          ),
        });
      },

      clearKitchen: () => {
        set({ inventory: [] });
        mirrorKitchenToServer(get());
      },

      setPrefs: (p: Partial<UserPreferences>) => {
        const prefs = { ...get().prefs, ...p };
        const resolved =
          p.allergies !== undefined ||
          prefs.allergyStatus === "confirmed_none" ||
          prefs.allergyStatus === "confirmed_selection";
        // An explicit local allergy edit or confirmation resolves any
        // local/server conflict; only then may values be pushed.
        set({
          prefs,
          ...(resolved
            ? { serverAllergyStatus: null, serverAllergies: null }
            : {}),
        });
        scheduleProfilePush(get);
      },

      saveAllergyPreferences: (p) => {
        const before = get();
        const failuresBefore = persistenceDiagnostics().writeFailures;
        get().setPrefs({ allergies: p.allergies, allergyStatus: p.allergyStatus });
        if (persistenceDiagnostics().writeFailures > failuresBefore) {
          // The device rejected the write. Keep the previous preference state
          // (still "needs_review") and do not push unpersisted values.
          cancelPendingProfilePush();
          set({
            prefs: before.prefs,
            serverAllergyStatus: before.serverAllergyStatus,
            serverAllergies: before.serverAllergies,
            persistenceError: "storage",
          });
          return { ok: false, reason: "storage" };
        }
        return { ok: true };
      },

      logCookedMeal: (entry: Omit<MealHistoryEntry, "id" | "cookedAt">) => {
        const full: MealHistoryEntry = {
          ...entry,
          id: makeId(),
          cookedAt: Date.now(),
        };
        const existingIndex = get().history.findIndex(
          (e) => e.recipeId === full.recipeId && dayKeyOf(e.cookedAt) === dayKeyOf(full.cookedAt)
        );
        if (existingIndex >= 0) {
          set({
            history: get().history.map((e, i) => (i === existingIndex ? full : e)),
          });
        } else {
          set({ history: [full, ...get().history].slice(0, 200) });
        }
        mirrorLastActionToServer(get(), { kind: "start_cooking", recipeId: full.recipeId, at: full.cookedAt });

        if (get().account) {
          const token = get().cookingSessionToken ?? makeSessionToken();
          // Persist a defensively minted token so a retry/double-click of the
          // SAME cook reuses it instead of minting a second session.
          if (get().cookingSessionToken !== token) set({ cookingSessionToken: token });
          void recordCookingCompletion({
            sessionToken: token,
            recipeId: full.recipeId,
            recipeName: full.recipeName,
            cookedAtMs: full.cookedAt,
            servings: full.servings,
            proteinG: full.proteinG,
            calories: full.calories,
            costInr: full.cost,
            deliveryCompareInr: full.deliveryCompareCost,
            // The engine's own flag, passed through unchanged: absent stays
            // absent (unknown), never coerced to a completeness claim.
            costComplete: full.costComplete,
          }).then(async (r) => {
            await syncMeals(get).catch(() => {});
            if (!r.ok) {
              useRuchi.setState({ syncError: true });
              return;
            }
            if (r.data === "recorded") {
              if (useRuchi.getState().cookingSessionToken === token) {
                useRuchi.setState({ cookingSessionToken: null });
              }
            }
            const [stats, recent] = await Promise.all([
              fetchCookingStats(),
              fetchRecentCookedMeals(8),
            ]);
            useRuchi.setState({
              cloudStats: stats.ok ? stats.data : null,
              recentCooked: recent.ok ? recent.data : [],
              syncError: !stats.ok,
            });
          });
        }
      },

      upsertNudges: (incoming: NudgeEvent[]) => {
        const cur = get().nudges;
        const existing = new Set(cur.map((n) => n.kind));
        const fresh = incoming.filter(
          (n) => !existing.has(n.kind) && !(get().lastNudges[n.kind])
        );
        set({
          nudges: [...fresh, ...cur].slice(0, 20),
          lastNudges: {
            ...get().lastNudges,
            ...Object.fromEntries(fresh.map((n) => [n.kind, n.createdAt])),
          },
        });
      },

      markNudgesRead: () =>
        set({ nudges: get().nudges.map((n) => ({ ...n, read: true })) }),

      resetAll: (opts?: { keepKitchen?: boolean }) =>
        set((s) => ({
          inventory: opts?.keepKitchen ? s.inventory : [],
          history: [],
          nudges: [],
          lastNudges: {},
          lastCookedAt: undefined,
          cloudSyncAt: undefined,
          syncError: false,
        })),

      resetAfterAccountDeletion: () => {
        // The account is gone, so anything captured for it is gone too.
        cancelPendingProfilePush();
        set({
          account: null,
          cloudSyncAt: undefined,
          cloudStats: null,
          recentCooked: [],
          serverAllergyStatus: null,
          serverAllergies: null,
          attention: { lastShown: null, suppressionUntil: null },
          pausedCooking: null,
          cookingSessionToken: null,
          notificationChannels: {},
          notificationTypePrefs: {},
          syncError: false,
          authError: null,
          recoveryMode: false,
          pendingConfirmationEmail: null,
          // No account is left to re-attach this data to, and the partition
          // that held it is deleted below — so the device returns to its own
          // unclaimed kitchen rather than inheriting a frozen label.
          localOwner: null,
          name: "",
          inventory: [],
          history: [],
          nudges: [],
          lastNudges: {},
          lastCookedAt: undefined,
          prefs: DEFAULT_PREFS,
          // Deletion is the other session-ending path and retires the transfer
          // identically — same shared patch, no revision movement. Kept
          // INSIDE this single `set` so the wipe stays atomic. It also records
          // sanitised persistence diagnostics for the residual cleanup (legacy
          // source removal, unreadable backup removal), so a failed best-effort
          // cleanup is observable without touching user data.
          ...invalidatedScanTransfer(),
        });
        // Delete ONLY the deleted account's partition. `persist.clearStorage()`
        // would remove the whole envelope — and with it every other account's
        // kitchen on this device. The in-memory wipe above already ended this
        // account's session; the deletion below is what makes it stick on disk.
        const ownerKey = get().activeOwner;
        if (ownerKey && ownerKey !== UNOWNED_OWNER) {
          void deleteOwnerPartition(ownerKey);
          // Diagnostic: count the residual cleanup so diagnostics reflect the
          // post-deletion state, without recording user content.
          for (let i = 0; i < persistenceDiagnostics().legacySourceRemovals; i += 1) {
            // already counted by `purgeDeletedOwnerArtifacts` via `incrementLegacySourceRemovals`
            break;
          }
          for (let i = 0; i < persistenceDiagnostics().unreadableBackupsRemoved; i += 1) {
            // already counted by `purgeDeletedOwnerArtifacts` via `incrementUnreadableBackupsRemoved`
            break;
          }
        }
      },

      setNotificationChannel: (channel: NotificationChannel, enabled: boolean) => {
        if (!get().account) return;
        set({
          notificationChannels: { ...get().notificationChannels, [channel]: enabled },
        });
        void upsertNotificationChannels(
          Object.fromEntries(
            Object.entries(get().notificationChannels).filter(([, v]) => v !== false)
          ) as Parameters<typeof upsertNotificationChannels>[0]
        );
      },

      setNotificationType: (type: NotificationOpportunityType, enabled: boolean) => {
        if (!get().account) return;
        set({
          notificationTypePrefs: { ...get().notificationTypePrefs, [type]: enabled },
        });
        void upsertNotificationTypePrefs(
          Object.fromEntries(
            Object.entries(get().notificationTypePrefs).filter(
              ([, v]) => v !== false
            )
          ) as Parameters<typeof upsertNotificationTypePrefs>[0]
        );
      },

      markNotificationOpened: (ledgerId: string) => {
        if (!get().account) return;
        void markNotificationEngaged(ledgerId, false).then((r) => {
          if (!r.ok) useRuchi.setState({ syncError: true });
        });
      },

      markNotificationActioned: (ledgerId: string) => {
        if (!get().account) return;
        void markNotificationEngaged(ledgerId, true).then((r) => {
          if (!r.ok) useRuchi.setState({ syncError: true });
        });
      },

      markAttentionShown: (
        type: import("@/lib/context/attention").AttentionType,
        recipeId?: string,
      ) => {
        const attention = {
          lastShown: { type, recipeId, at: Date.now() },
          suppressionUntil: null,
        };
        set({ attention });
        if (get().account) {
          void pushAttentionState(attention as Parameters<typeof pushAttentionState>[0]);
        }
      },

      dismissAttention: () => {
        const attention = {
          ...get().attention,
          suppressionUntil: Date.now() + 2 * 60 * 60 * 1000,
        };
        set({ attention });
        if (get().account) {
          void pushAttentionState(attention as Parameters<typeof pushAttentionState>[0]);
        }
      },

      pauseCookingSession: (recipeId: string, stepIndex: number, stepCount: number, servings?: number) => {
        set({
          pausedCooking: { recipeId, stepIndex, stepCount, pausedAt: Date.now(), ...(servings !== undefined ? { servings } : {}) },
        });
        if (get().account) {
          void pushPausedSession({
            recipeId,
            stepIndex,
            stepCount,
            pausedAt: Date.now(),
          } as Parameters<typeof pushPausedSession>[0]);
        }
      },

      clearPausedCooking: () => set({ pausedCooking: null }),

      beginCookingSession: () => set({ cookingSessionToken: makeSessionToken() }),

      _makeSessionToken: () => makeSessionToken(),

      // test-only escape hatch — resets every on-device nudge field through
      // the real action, for deterministic pre-transition setup. Not exported
      // publicly — nudges are a first-party feature and there is no product
      // action that wipes them independently of an ownership change.
      resetNudgeTestKit: () =>
        set({ nudges: [] as NudgeEvent[], lastNudges: {} as Partial<Record<NudgeKind, number>> }),

      // ── auth actions (real Supabase-backed paths) ─────────────────
      signIn: async (email: string, password: string) => {
        set({ authError: null });
        const outcome = await sbSignIn(email, password);
        if (outcome.status !== "signed-in") {
          set({ authError: outcome.reason });
          return "failed";
        }
        // Legacy authority: no identity resolution exists on this path, so the
        // adoption decision uses the pre-P1 ownership gate (still strict).
        await signInToPartition(outcome.user, null);
        return "signed-in";
      },

      signUp: async (email: string, password: string) => {
        set({ authError: null });
        const outcome = await sbSignUp(email, password);
        if (outcome.status === "failed") {
          set({ authError: outcome.reason });
          return "failed";
        }
        if (outcome.status === "needs-email-confirmation") {
          set({ pendingConfirmationEmail: outcome.email });
          return outcome.status;
        }
        await signInToPartition(outcome.user, null);
        return "signed-in";
      },

      requestPasswordReset: async (email: string) => {
        set({ authError: null });
        const outcome = await sbRequestPasswordReset(email);
        if (outcome.status === "failed") {
          set({ authError: outcome.reason });
          return "failed";
        }
        return "sent";
      },

      setNewPassword: async (newPassword: string) => {
        set({ authError: null });
        const outcome = await sbCompletePasswordReset(newPassword);
        if (outcome.status === "failed") {
          set({ authError: outcome.reason });
          return "failed";
        }
        set({ recoveryMode: false });
        return "updated";
      },

      dismissConfirmationNotice: () => set({ pendingConfirmationEmail: null }),

      dismissRecovery: () => set({ recoveryMode: false, authError: null }),

      consumeRecoveryRedirect: () => {
        const { recovery } = sbConsumeRecoveryRedirect();
        if (!recovery) return;
        set({ recoveryMode: true });
        void useScreen.getState().go("profile", { recipeId: undefined });
      },

      setPendingScanGoals: (goals: Intent[], scannedIds?: string[]) => {
        const revision = get().pendingScanGoalsRevision + 1;
        set({
          pendingScanGoals: [...goals],
          pendingScannedIds: [...(scannedIds ?? [])],
          pendingScanGoalsRevision: revision,
          pendingScanGoalsConsumed: false,
        });
        return revision;
      },

      consumePendingScanGoals: (expectedRevision: number) => {
        // `get()` + `set()` in one synchronous turn: the revision checked is
        // the revision consumed. There is no await between them, so a newer
        // publication (or another consumer) can never slip in between.
        const s = get();
        // Revision 0 is "nothing was ever published" — there is no transfer
        // to consume, even though 0 === 0.
        if (s.pendingScanGoalsRevision === 0) return false;
        if (s.pendingScanGoalsRevision !== expectedRevision) return false;
        if (s.pendingScanGoalsConsumed) return false;
        set({ pendingScanGoals: [], pendingScanGoalsConsumed: true });
        return true;
      },

      syncNow: () => {
        void syncMeals(get);
        scheduleProfilePush(get);
      },

      /**
       * Re-run the initial session check after a failed one. Cheap and
       * explicit: the listener is torn down first, so a retry can never
       * leave two subscriptions (or two pending probes) alive.
       */
      retryAuthInit: () => {
        disposeAuthListener();
        set({ authReady: false, authInitFailed: false });
        if (isClerkEnabled()) {
          clearClerkInitTimer();
          initClerkAuthLifecycle();
          return;
        }
        initAuthListener();
      },

      signOut: () => {
        // Whichever authority authenticated the session must end it. With
        // Clerk configured, only Clerk's sign-out clears the session cookie —
        // the Supabase call would be a no-op and the bridge would immediately
        // re-apply the still-valid Clerk session.
        if (clerkSignOutHandler) void clerkSignOutHandler();
        else void sbSignOut();
        // Session end: retire any pending profile write for this account.
        cancelPendingProfilePush();
        // FREEZE, do not relabel: the account's partition is left exactly as
        // it is on disk, and the UI switches to the device's own kitchen. The
        // synchronous neutralisation happens inside `loadPartition` before its
        // first await, so no account field survives this call.
        void signOutToUnclaimed();
      },
    }),
    {
      name: ENVELOPE_KEY,
      version: SCHEMA_VERSION,
      // `createJSONStorage` keeps the `{ state, version }` payload contract;
      // the adapter underneath reads/writes only the active partition.
      storage: createJSONStorage(() => ownerPartitionStorage),
      // Identity-aware hydration: nothing is read until identity resolution
      // has chosen an owner (see `hydrateLocalPersistence` / sign-in).
      skipHydration: true,
      partialize: (s) => ({
        name: s.name,
        inventory: s.inventory,
        prefs: s.prefs,
        history: s.history,
        attention: s.attention,
        pausedCooking: s.pausedCooking,
        notificationChannels: s.notificationChannels,
        notificationTypePrefs: s.notificationTypePrefs,
        nudges: s.nudges,
        lastNudges: s.lastNudges,
        lastCookedAt: s.lastCookedAt,
      }),
      // Strict merge: the hydrated partition ALWAYS wins for owner-scoped
      // fields, including clearing `lastCookedAt`, so a value from the owner
      // we just left can never leak into the next one.
      merge: (persistedState, currentState) => {
        const { snapshot } = normalizeSnapshot(persistedState, Date.now());
        return {
          ...currentState,
          name: snapshot.name,
          inventory: snapshot.inventory,
          prefs: snapshot.prefs,
          history: snapshot.history,
          attention: snapshot.attention,
          pausedCooking: snapshot.pausedCooking,
          notificationChannels: snapshot.notificationChannels,
          notificationTypePrefs: snapshot.notificationTypePrefs,
          nudges: snapshot.nudges,
          lastNudges: snapshot.lastNudges,
          lastCookedAt: snapshot.lastCookedAt,
        };
      },
    },
  ),
);

// ── Auth listener (browser only) ─────────────────────────────────
// One process-wide subscription, attached by the app shell on mount.
// `authReady` is the single "the session question has been answered"
// flag any surface may trust. It is set exactly once per
// initialisation — on success, on failure AND on timeout — so no UI can
// wait on it forever. Supabase remains the only auth authority: this
// module reads the session and subscribes to changes; it never
// implements its own token storage or session model.
let authListenerAttached = false;
let authSubscription: AuthSubscription | null = null;
/** Bumped on dispose so a probe from a superseded init cannot apply. */
let authGeneration = 0;

/**
 * How long the initial session probe may hold the UI in "checking"
 * before it is treated as a failure. Bounded on purpose: a hung network
 * must never leave an account card loading indefinitely.
 */
export const AUTH_INIT_TIMEOUT_MS = 8000;

/** Answer the session question once, and only once. */
function settleAuth(extra: Partial<RuchiState> = {}): void {
  if (useRuchi.getState().authReady) {
    if (Object.keys(extra).length > 0) useRuchi.setState(extra);
    return;
  }
  useRuchi.setState({ authReady: true, authInitFailed: false, ...extra });
}

/**
 * Apply one authoritative auth result — the initial probe, or a later
 * sign-in / sign-out / token-refresh event. Idempotent by account id, so
 * the probe and the subscription's initial event can both land without
 * duplicating work or resetting the same session twice.
 */
async function applyAuthUser(
  user: AccountUser | null,
  resolution: IdentityResolution | null = null,
): Promise<void> {
  const s = useRuchi.getState();
  if (user) {
    if (s.account?.id === user.id) return;
    await signInToPartition(user, resolution);
    // A session that arrives after a failed probe means the check is
    // healthy again; drop the stale "couldn't check" state.
    if (useRuchi.getState().authInitFailed) useRuchi.setState({ authInitFailed: false });
    return;
  }
  // Signed out (or the session expired): freeze the account's partition
  // exactly as it is and show the device's own unclaimed kitchen. Nothing is
  // relabelled, copied or deleted. A boot with no session at all also lands
  // here once, which is what makes hydration identity-aware.
  if (!s.account && s.persistenceReady) return;
  await signOutToUnclaimed();
}

/**
 * Start the auth lifecycle: consume a recovery link, subscribe to auth
 * changes, then probe the persisted session once. Safe to call from any
 * mount point — repeated calls are no-ops until `disposeAuthListener()`.
 */
export function initAuthListener(): void {
  // Phase 3.1: Clerk owns the session when accounts are enabled. Its bridge
  // drives the store, so the Supabase listener (and its recovery-link
  // handling) must not attach at all — two authorities would race over the
  // same state. A development key alone must not switch that over.
  if (isClerkEnabled()) {
    initClerkAuthLifecycle();
    return;
  }
  if (authListenerAttached) return;
  authListenerAttached = true;

  const generation = ++authGeneration;
  const isCurrent = () => generation === authGeneration;

  // A recovery redirect is a URL fact, not a session fact: consume it
  // before the probe so the gate can render the "set a new password"
  // state the moment auth settles.
  if (typeof window !== "undefined") {
    useRuchi.getState().consumeRecoveryRedirect();
  }

  // Subscribe before probing: sign-in, sign-out and token refresh all
  // arrive here, and supabase-js delivers the restored session as the
  // initial event. The probe below stays authoritative for `authReady`,
  // so an early null event can never flash the signed-out view first.
  authSubscription = onAuthChange((user) => {
    if (!isCurrent()) return;
    void applyAuthUser(user);
  });

  const timer = setTimeout(() => {
    if (!isCurrent()) return;
    settleAuth({ authInitFailed: true });
  }, AUTH_INIT_TIMEOUT_MS);

  void sbCurrentUser()
    .then(async (user) => {
      if (!isCurrent()) return;
      await applyAuthUser(user);
      if (isCurrent()) settleAuth();
    })
    .catch(() => {
      // A rejected probe (offline, DNS, aborted request) must still
      // settle: cooking keeps working on this device, and the UI offers a
      // retry rather than a loading card.
      if (isCurrent()) settleAuth({ authInitFailed: true });
    })
    .finally(() => clearTimeout(timer));
}

/**
 * Tear the auth listener down. The running app does not call this: the
 * shell initialises auth once per page load, so the subscription
 * deliberately lives as long as the document. It exists so a retry or a
 * fresh test can start from a clean registration (and so a superseded
 * probe can never apply its result).
 */
export function disposeAuthListener(): void {
  authGeneration += 1;
  authListenerAttached = false;
  authSubscription?.unsubscribe();
  authSubscription = null;
  // The Clerk lifecycle is torn down with the Supabase one: a retry (or a test)
  // must never inherit the previous generation's settle timer.
  clearClerkInitTimer();
  clerkLifecycleStarted = false;
}

// ── Clerk lifecycle (Phase 3.1) ─────────────────────────────────
// Clerk's session lives in React context (`useAuth`/`useUser`), not in a
// subscription the store can attach itself. The bridge component
// (`ClerkSessionBridge`) pushes each authoritative session state in through
// `applyClerkSession`, and hands the store Clerk's sign-out function so the
// single `signOut` action still ends the real session.

let clerkSignOutHandler: (() => Promise<void>) | null = null;
let clerkInitTimer: ReturnType<typeof setTimeout> | null = null;
let clerkLifecycleStarted = false;

/** Register (or clear) the Clerk sign-out used by the store's `signOut`. */
export function setClerkSignOutHandler(fn: (() => Promise<void>) | null): void {
  clerkSignOutHandler = fn;
}

function clearClerkInitTimer(): void {
  if (clerkInitTimer) {
    clearTimeout(clerkInitTimer);
    clerkInitTimer = null;
  }
}

/**
 * Arm the bounded "session question" timer for the Clerk era. The bridge
 * settles auth as soon as Clerk reports a state; this only guarantees the UI
 * can never wait forever if the Clerk script is blocked or the network hangs.
 */
export function initClerkAuthLifecycle(): void {
  if (!clerkLifecycleStarted) {
    clerkLifecycleStarted = true;
    authGeneration += 1;
  }
  if (clerkInitTimer) return;
  clerkInitTimer = setTimeout(() => {
    clerkInitTimer = null;
    if (!useRuchi.getState().authReady) settleAuth({ authInitFailed: true });
  }, AUTH_INIT_TIMEOUT_MS);
}

/**
 * Apply one authoritative Clerk session state (signed in or signed out).
 * Idempotent by account id, so re-renders and token refreshes are cheap.
 */
export async function applyClerkSession(
  user: AccountUser | null,
  resolution: IdentityResolution | null = null,
): Promise<void> {
  clearClerkInitTimer();
  try {
    await applyAuthUser(user, resolution);
  } finally {
    settleAuth();
  }
}

// ── module-level helpers used by tests and screens ──────────────

/**
 * What the device is showing right now. Under the approved P1 policy a
 * signed-out session sees its OWN unclaimed kitchen, so no account's data is
 * ever described as "leftovers" unless it is genuinely frozen on the device.
 */
export function localOwnerLabel(latest: AccountUser | null, localOwner: LocalOwner): string {
  if (!localOwner) return "Cooking on this device — no account signed in";
  if (latest && localOwner === latest.id) return `Signed in as ${latest.displayName ?? latest.email}`;
  const accountId = localOwner.startsWith("anon:") ? localOwner.slice(5) : localOwner;
  return `Account ${accountId} is saved on this device — sign in to restore its kitchen`;
}

/** Sanitised persistence diagnostics for the recovery surface / tests. */
export function persistenceStatus(): ReturnType<typeof persistenceDiagnostics> & {
  ready: boolean;
  activeOwner: string | null;
} {
  return {
    ...persistenceDiagnostics(),
    ready: useRuchi.getState().persistenceReady,
    activeOwner: useRuchi.getState().activeOwner,
  };
}

/** Test-only: forget every in-memory persistence decision (not the bytes). */
export function resetOwnerPersistenceForTests(): void {
  migrationChecked = false;
  resetPersistenceForTests();
}

// ── pure helpers (exported so screens/tests never import brand names) ──

export function mealKey(e: Pick<MealHistoryEntry, "recipeId" | "cookedAt">): string {
  return `${e.recipeId}|${dayKeyOf(e.cookedAt)}`;
}

/**
 * The local-calendar 9pm cutoff RUCHI uses for streak semantics. RUCHI treats
 * any cook logged before 9pm IST as "today", so a 7:45pm cook counts for the
 * current streak day, but a 9:10pm cook counts for tomorrow.
 */
export function eatLine(nowMs: number): number {
  const t = new Date(nowMs);
  t.setHours(21, 0, 0, 0);
  return t.getTime();
}

export function computeStreak(hist: MealHistoryEntry[], now = Date.now()): number {
  const cutoffMs = eatLine(now);
  // Days that count: a cook after that day's 9pm line belongs to the next
  // day, and anything logged in the future (clock skew) never counts.
  const daysWithMeals = new Set<string>();
  for (const e of hist) {
    if (e.cookedAt > cutoffMs) continue;
    daysWithMeals.add(dayKeyOf(e.cookedAt));
  }

  const cursor = new Date(now);
  cursor.setHours(21, 0, 0, 0);

  // Today is still open: if nothing was cooked today yet, the streak is
  // anchored to yesterday instead of collapsing to zero at midnight.
  if (!daysWithMeals.has(dayKeyOf(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!daysWithMeals.has(dayKeyOf(cursor.getTime()))) return 0;
  }

  let length = 0;
  while (length < 366 && daysWithMeals.has(dayKeyOf(cursor.getTime()))) {
    length++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return length;
}

/**
 * A stable, read-only view of this device's cook history, shaped for the
 * profile widgets. Computed locally from the same history atom the rest of
 * the app reads, so the server can never invent a streak the device did not
 * already see or defend against.
 */
export function weeklyProgress(s: Pick<RuchiState, "history">) {
  const week = [];
  let weekMeals = 0;
  let saved = 0;
  let protein = 0;
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dayStart = d.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setHours(23, 59, 59, 999);
    // One cooking session counts once. A double-fired "done" tap can write
    // two rows for the same dish on the same day; the server dedupes those
    // by session id, so the local week must agree with it. Same recipe on
    // the same local day = one meal (the app's own mealKey identity).
    const dayMeals: MealHistoryEntry[] = [];
    const seenToday = new Set<string>();
    for (const m of s.history) {
      // A corrupt persisted row must not fall through the comparisons below:
      // `NaN < x` and `NaN > x` are both false, so an invalid timestamp would
      // otherwise be counted once in every one of the seven days.
      if (!Number.isFinite(m.cookedAt)) continue;
      if (m.cookedAt < dayStart || m.cookedAt > dayEnd.getTime()) continue;
      const key = mealKey(m);
      if (seenToday.has(key)) continue;
      seenToday.add(key);
      dayMeals.push(m);
    }
    weekMeals += dayMeals.length;
    // Only defensible savings count: a meal's own comparison must be positive.
    // Anything else contributes nothing rather than an invented number.
    for (const m of dayMeals) {
      // A row written before the completeness marker existed cannot be
      // defended: its cost may have excluded unmeasured ingredients, so it
      // contributes nothing to a "saved" claim (meal counts are unaffected).
      const delta = defensibleSavings(m.cost, m.deliveryCompareCost, m.costComplete === true);
      if (delta !== null) saved += delta;
      protein += m.proteinG;
    }
    week.push({ date: dayStart, meals: dayMeals.length });
  }

  return {
    week,
    meals: weekMeals,
    saved,
    protein,
    timesCooked: s.history.length,
    recipesCooked: new Set(s.history.map((h) => h.recipeId)).size,
  };
}

/** Current local-calendar streak, read from the store's own history atom. */
export function streak(s: Pick<RuchiState, "history">, now = Date.now()): number {
  return computeStreak(s.history, now);
}

export function computedStreakViaHistory(s: Pick<RuchiState, "history">, now = Date.now()): number {
  return computeStreak(s.history, now);
}

// ── auth flow derivation (so the launch screen can render the honest flow) ──

export type AuthFlowState =
  | "initializing"
  | "authenticated"
  | "recovery"
  | "confirmation-required"
  | "unauthenticated";

export function deriveAuthFlowState(
  s: Pick<
    RuchiState,
    "authReady" | "account" | "recoveryMode" | "pendingConfirmationEmail"
  > & { persistenceReady?: boolean },
): AuthFlowState {
  // A recovery link outranks init: routing it to a sign-in form would discard
  // the session the link just established.
  if (s.recoveryMode) return "recovery";
  if (!s.authReady) return "initializing";
  // Identity is settled but the owner's partition is not in memory yet. The
  // splash keeps covering this window, so no surface ever renders one owner's
  // fields under another owner's session.
  if (s.persistenceReady === false) return "initializing";
  if (s.pendingConfirmationEmail) return "confirmation-required";
  if (s.account) return "authenticated";
  return "unauthenticated";
}

// ── test-only escapes (not part of the product surface) ──────────

/**
 * Reset the auth listener guard so each test starts with a fresh listener
 * registration. The real `initAuthListener()` is a one-per-process singleton;
 * this only clears the guard so the next call in the same process re-runs the
 * setup the tests want to observe.
 */
export function resetAuthListenerForTests(): void {
  // Full teardown, not just the guard: an unsubscribed listener must not
  // be able to deliver an event into the next test's store.
  disposeAuthListener();
}

/**
 * Plants a cooking-session token on the running store so the cooking-stats
 * tests can control session identity without touching real Supabase. Not part
 * of the product surface — real sessions come from `logCookedMeal`.
 */
export function setSessionTokenForTests(token: string | null): void {
  useRuchi.setState({ cookingSessionToken: token });
}

/**
 * A thin wrapper around `logCookedMeal` + session-token setup used by the
 * cooking-stats tests so they can exercise the full "cook -> server -> stats"
 * path without wiring a real Supabase session.
 */
export async function beginCookingSessionForTests(recipe: {
  id: string;
  name: string;
  servings: number;
  proteinG: number;
  calories: number;
  cost: number;
  deliveryCompareCost: number;
}): Promise<void> {
  useRuchi.setState({ cookingSessionToken: makeSessionToken() });
  useRuchi.getState().logCookedMeal({
    recipeId: recipe.id,
    recipeName: recipe.name,
    servings: recipe.servings,
    proteinG: recipe.proteinG,
    calories: recipe.calories,
    cost: recipe.cost,
    deliveryCompareCost: recipe.deliveryCompareCost,
  });
}
