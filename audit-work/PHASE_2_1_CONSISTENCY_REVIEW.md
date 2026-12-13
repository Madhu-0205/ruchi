# RUCHI — Phase 2.1 Consistency Review

**Scope:** documentation-only review of `audit-work/TARGET_ARCHITECTURE.md` and
`audit-work/NEON_DATA_MIGRATION_PLAN.md`, verified against the actual source tree.

**Method:** read the relevant modules directly and compare with the prose. No production
connection, no credentials, no SQL, no dependency installation, no Docker, no build, no
deployment. Only two existing documents were edited, plus this review.

Tags: **[C]** confirmed by source · **[X]** corrected · **[U]** unresolved · **[T]** requires
implementation testing.

---

## 1. Offline cooking writes and retry behaviour

### 1.1 The discrepancy

The migration plan's rollback section claimed "the app's existing offline queue re-sends on
reconnect". **No such queue exists.** The sentence was written from the Phase 1 audit's phrase
"offline reconnect once" (a test name) without checking what actually retries.

### 1.2 What the code does **[C]**

| Question | Answer | Evidence |
|---|---|---|
| Durable queue? | **No.** No pending-write array, no IndexedDB store, no background sync registration. | `src/lib/store/index.ts` has no such field; persisted state is enumerated at `:912-925` |
| What persists an unsent cook? | Only `history` in `localStorage` (`ruchi.store.v1`). | `logCookedMeal` writes history first (`:563-578`), then tries the network (`:580-624`) |
| Does the write survive reloads? | **The meal does; the request does not.** On reload the entry is in history and re-derives as an upload. | `partialize` `:912-925`; `syncMeals` re-derives from `s.history` (`:336-355`) |
| Do session identifiers survive reloads? | **No — deliberately.** `cookingSessionToken` is memory-only. | field comment `:146` ("In-memory only (excluded from `partialize`)"); `:912-925`; `session-token-persistence.test.ts:1-8` asserts the token is absent from storage |
| Is retry idempotent? | **Per device, yes; across devices, no.** Retry re-reads the server and uploads only missing dish-days, so a single device converges to one row. Two devices racing can both insert (no unique key on `completed_meals`); the client read de-dupes (`:376-386`) and 0007 de-dupes server-side. | `sync.test.ts:203-226` ("recovers an offline meal on reconnect, exactly once"); `sync.test.ts:227-239` (duplicate collapse) |
| What triggers a retry? | Sign-in (`:486`), the next cook (`:596`), or the Profile **"Back up now"** button (`syncNow`, `:868`; `ProfileScreen.tsx:266-268`). **No timer, no `online` listener** anywhere in `src`. | grep for `addEventListener("online"` returns nothing; `ProfileScreen.tsx:259-260` shows the "Retry pending" pill |
| Can writes be lost during a freeze? | **Not while localStorage survives.** They upload on the next trigger. Lost if the user clears site data, or if the entry is trimmed past the 200-item cap before syncing. | `history` slice cap `:577`; failure sets `syncError` and returns (`:586-589`) |

Two further facts the documents did not state:

- An offline cook that later syncs becomes a **legacy `completed_meals` row plus a streak
  day**, never a `cooking_completions` session — `syncMeals` calls `insertCompletedMeals`
  (`:356-359`) and `recordStreakDay` (`:360-365`), and never `recordCookingCompletion`.
  Provenance therefore changes after a reload, not just timing.
- `makeSessionToken()` is `s-${Date.now().toString(36)}-${Math.random()…}` (`:85-89`), not
  `crypto.randomUUID` as the migration 0003 comment suggests. Uniqueness is adequate (and
  bound to the user by the `session_id` CHECK), but the comment is stale.

### 1.3 Correction applied **[X]**

- `TARGET_ARCHITECTURE.md` §A.2: added the verified "no durable queue / memory-only token"
  paragraph with line references and the retry-trigger list.
- `TARGET_ARCHITECTURE.md` new §G.4: write-path table for the five offline situations, plus
  the cutover consequence below.
- `NEON_DATA_MIGRATION_PLAN.md` §H.2: replaced the false queue claim with the evidence table
  and the corrected loss conditions.
- `NEON_DATA_MIGRATION_PLAN.md` §C.2: recorded that a synced offline cook is a legacy row
  with no session token to replay, and that import must not "repair" it into a session.
- Risk register row 1 rewritten; rows 11–14 added.

### 1.4 The bigger freeze problem **[C]/[X]**

The freeze as originally written ("Vercel/Worker returns 503 for write routes") **cannot stop
writes**. The pre-cutover browser writes to Postgres directly with the publishable key
(`supabase.ts:36-42`), so an open tab, a cached bundle, or the Android WebView bypasses the
app's routes entirely.

Corrected cutover step 3 now requires the freeze at the **database boundary** (invalidate the
publishable credential / revoke write privileges), with step 10 asserting Supabase's row counts
are static after unfreeze. Cost: stale clients fail reads too and must reload — acceptable,
because their local history is intact and the new app uploads it.

**Unresolved [U]:** whether the anon key can be rotated on this project without also breaking
the export path; and whether the owner accepts the read outage for stale clients. Both are
operator decisions, not code facts.

---

## 2. Post-cutover rollback consistency

### 2.1 What the previous plan got wrong

It listed four "replay-safe" tables without defining safety, and set a T+24 h decision point
without acknowledging that some post-cutover records **cannot** be replayed at all.

### 2.2 Verified write surface after cutover

| Writer | Tables | Frequency |
|---|---|---|
| Client (via new API) | `profiles`, `completed_meals`, `cooking_completions`, `cooking_streaks`, `notification_prefs`, `beta_feedback` | per cook/profile edit |
| Cron pipeline | `notification_ledger`, `notification_prefs` (`paused_session` cleanup) | 1/day |
| Account deletion | `users` (cascade), Clerk identity | rare |

### 2.3 Replay matrix (now in the plan, §H.3)

| Table | Replay | Rule |
|---|---|---|
| `cooking_completions` | safe | `on conflict (session_id) do nothing` — the unique constraint *is* the dedupe |
| `completed_meals` | **unsafe by key** (no unique index) | exact-row anti-join over `id` + all nine data columns; `completed_at` is microsecond-exact. Dish-day dedupe would destroy genuine duplicates |
| `profiles` | conditional | only if Neon `updated_at` is newer; that timestamp is set by the **client** (`upsertProfile`), so clock skew can invert it — documented limitation |
| `notification_prefs` | per-key only | merge JSONB keys with newer `updated_at`; **deletions are unreplayable** (opt-out leaves no tombstone) |
| `notification_ledger` | mostly safe | keyed rows via `(user_id, dedup_key)`; null keys by exact anti-join; `opened_at`/`actioned_at` keep the earliest value |
| `cooking_streaks` | **do not replay** | derived cache; `fetchStreak` has no call sites outside its module |
| `beta_feedback` | safe | `on conflict (id) do nothing` |
| `notification_send_log` | **do not replay** | per-user JSONB telemetry, no merge semantics |

### 2.4 Ownership and foreign keys

Pre-cutover rows replay cleanly **because UUIDs are preserved**: Supabase still holds every
`auth.users` row the Neon `users.id` values came from, so FKs resolve and ownership is
unchanged. **Users created after cutover break this**: they exist only in Clerk and Neon, so
their rows have no Supabase `auth.users` parent and cannot be replayed. Creating placeholder
auth users is possible but needs an owner decision plus a reset path; it is not proposed.

### 2.5 Second freeze

**Required.** Sequence: freeze new-app writes → export Neon delta → replay → deploy the
reverted build → unfreeze. Without it, replay races live writes and `completed_meals` (no
unique key) duplicates quickly.

### 2.6 Recommendation **[X]**

The genuinely safe rollback boundary is **before the switch** (R1). After the switch the
decision must be made **before unfreeze** (~2 h), not at T+24 h; T+24 h remains valid only for
pre-cutover users, whose data is fully reconstructible. Documented losses if reverting later:
post-cutover sign-ups' data, notification opt-outs, and any row skipped by the timestamp rules.

---

## 3. Account linking review

### 3.1 Scenario outcomes (all now explicit in `TARGET_ARCHITECTURE.md` §C.4)

| Scenario | Behaviour | Safety |
|---|---|---|
| Duplicate claim of one pre-seeded row (two tabs / double tap) | `update … where clerk_subject is null` — exactly one wins; loser re-reads and finds the winner's row; a unique violation retries once | Safe |
| Two different Clerk users with the same mailbox | Second claim fails the `is null` predicate; a **new** row is created; collision logged | Safe — never merged |
| Unverified historical email | Not claimable (`email_verified_at is null`); listed for manual handling | Safe |
| Verified email, but Supabase never confirmed it | Same as above — no auto-claim | Safe |
| Email changed in Clerk after linking | Irrelevant: the link is `clerk_subject`; email was used once, at first claim | Safe — cannot move history to another person |
| Google sign-in | Provider-verified email; same claim predicate | Safe |
| Email-code sign-in | Clerk-verified mailbox; same claim predicate | Safe |
| Concurrent first logins | Unique `clerk_subject` + single retry; no partially-linked state | Safe |
| Existing user with no mailbox access | Not recoverable; stated as a product limitation | Documented |
| Two historical rows sharing an email | Detected at seeding; both excluded from auto-claim; manual list | Safe |

### 3.2 Additional hazard found and documented **[X]**

**`AccountUser.id` must stay the RUCHI UUID — not the Clerk subject.** The store's ownership
guard compares `localOwner` with `user.id` and writes `anon:<id>`
(`store/index.ts:402-403`, `:988-992`, label at `:1061`). On-device data captured before
cutover is keyed that way. If the auth module returned a Clerk subject, every existing local
dataset would look like a *foreign* owner and hit the neutralising branch (`:410-439`), wiping
history, prefs and nudges on first sign-in. The resolver therefore maps subject → `users.id`
at the boundary, and `AccountUser.id` is that UUID.

### 3.3 Never merge on shared email **[C]**

No code path merges two `users` rows. The claim only *attaches a subject* to a row that is
already unclaimed; it never unions two identities, and no unique constraint is relaxed to make
a merge "work".

---

## 4. Neon transaction support

### 4.1 Driver capability **[C docs / I]**

- HTTP transport: **non-interactive batch transactions** — a fixed statement list committed
  atomically. Good for "insert then update" with no branching.
- **Interactive** transactions (`BEGIN` … client logic … `COMMIT`) require the WebSocket
  `Pool`/`Client` — sockets cannot outlive a request in an edge runtime — or Hyperdrive + `pg`.
- Therefore any operation with a conditional middle step must be **one PL/pgSQL function**.

### 4.2 Operation audit (now §C.6 of the plan)

| Operation | Multi-step? | Atomicity required | Approach | Partial failure today |
|---|---|---|---|---|
| `recordCookingCompletion` | no (1 function) | already atomic | same function with an explicit user parameter | none |
| Offline/migrated upload (`syncMeals:352-365`) | **yes** — 1 insert + N streak calls | desirable | one `sync_completed_meals(user, entries jsonb)` function | `completed_meals` lands, `cooking_streaks` may not; the **view** still computes correct stats from rows, and `fetchStreak` is unused in UI |
| Streak-only write | no | yes | same function | none |
| Identity claim | **yes**, conditional | yes | `resolve_user()` + unique retry | partial claim impossible if atomic |
| Profile first write | **yes** (users + profile) | desirable | single CTE | orphan `users` row — harmless, lazy retry |
| Prefs PATCH / opt-out | no | yes | single UPDATE / DELETE | must never INSERT (row = opt-in) |
| Ledger claim → deliver → settle | **yes**, plus external push | **impossible** with an external side effect | keep insert-first ordering | a `sent` row that was never delivered — pre-existing, preserved deliberately |
| Account deletion | **yes**, two systems | impossible | DB delete (cascade) first, then Clerk; both idempotent | see §4.3 |

### 4.3 Account deletion ordering **[I]**

DB-first is the safer order: if Clerk then fails, rows are already gone and the retry deletes
nothing before removing the identity. The reverse order (identity first, rows second) would
leave rows with no owner. Preserved idempotency rule: "already gone = success".

### 4.4 What still needs testing **[T]**

- Real latency of the HTTP driver for `syncMeals` (1 read + 1 insert + N streak writes).
- Whether `sql.transaction([...])` is sufficient for the ledger settle under Workers.
- Whether Hyperdrive is needed at all; if it is, whether `nodejs_compat` + `pg` stays within
  the Workers bundle budget.

---

## 5. Document changes made

| Document | Section | Change |
|---|---|---|
| `TARGET_ARCHITECTURE.md` | §A.2 | verified offline/no-queue/memory-only-token paragraph |
| | §C.4 | `AccountUser.id` must remain the UUID; email-change behaviour; never-merge statement |
| | §D.2 | HTTP driver transaction semantics (batch vs interactive) and the PL/pgSQL rule |
| | §G.4 (new) | freeze write-path table + stale-client direct-write hazard + mitigation |
| `NEON_DATA_MIGRATION_PLAN.md` | §C.2 | offline uploads are legacy rows; token not persisted; stale `crypto.randomUUID` comment |
| | §C.6 (new) | per-operation transaction boundaries and partial-failure behaviour |
| | §G step 3, 8, 10 | freeze at the database boundary; confirm credential invalid; assert static counts |
| | §H.2 | replaced the false "offline queue" claim with the evidence table |
| | §H.3 | full replay matrix, FK/ownership limits, required second freeze, corrected rollback boundary |
| | §J | risk 1 corrected; risks 11–14 added |
| | §I Stage 4, Stage 10 | offline-provenance test; DB-boundary freeze and rollback-boundary agreement |

No diagram, table, line reference or architectural decision was removed.

---

## 6. Findings ledger

### Confirmed **[C]**
- No durable queue; retry is event-driven.
- `cookingSessionToken` is memory-only by design and asserted by its own test.
- Offline uploads become legacy rows + streak days, never sessions.
- `fetchStreak` is dead code; `cooking_streaks` does not drive the UI.
- Ledger dedupe depends on a partial unique index; the flow is insert-then-settle.
- Account deletion relies on the FK cascade and the service-role admin API.

### Corrected **[X]**
- "Offline queue resends on reconnect" — false, removed from both documents.
- Freeze scope — must be enforced at the database boundary, not only the app.
- Rollback decision point — T+24 h was too late; before-unfreeze is the safe boundary.
- `AccountUser.id` identity requirement — added as an explicit constraint.
- Transaction model — batch vs interactive stated; multi-step operations assigned to
  PL/pgSQL.

### Unresolved **[U]**
- Whether the Supabase publishable credential can be invalidated without breaking the export,
  and whether an owner-approved read outage for stale clients is acceptable.
- Whether notification opt-outs after cutover can ever be replayed (currently: no).
- Account recovery for users with no mailbox access.
- Clerk error-code mapping for `AuthFailure` (needs a test instance).

### Requires implementation testing **[T]**
- HTTP-driver latency for `syncMeals`; batch transaction sufficiency for the ledger.
- Workers bundle size, Gemini route budget, `web-push` under `nodejs_compat`, cron semantics,
  Clerk behind the proxy, `/sw.js` scope.
- Cross-user attack matrix (10 cases) against the real handlers.
- Rehearsal of export/import and of the rollback replay rules.

---

## 7. Confirmations

- No application source, SQL migration, configuration, dependency or workflow was modified.
- No production service was contacted; no credentials or `.env` file read.
- No SQL was executed; no database was modified; no migration applied.
- No packages installed, no Docker, no build, no deployment, no commit, no push.
- Existing uncommitted work is intact; only the two planning documents were edited and this
  review added.
