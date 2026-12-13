# RUCHI — Phase B0.8 Test and Acceptance Matrix

## Evidence Plan for Server-Authoritative Food Preferences

Date: 2026-11-15<br>
Status: specification only; no test was run in B0.8

---

## 1. Evidence rules

A test is passed only when:

- the test actually ran;
- its assertions cover the stated safety property;
- the exit status was 0;
- required database/browser prerequisites were present.

A test file existing is not evidence. A mocked green test does not prove live RLS, CAS or push behavior.

### Current relevant test assets

| Area | Existing file |
|---|---|
| Allergen/review policy | `src/lib/food/__tests__/allergy-confirmation.test.ts` |
| Notification retrieval | `src/lib/notifications/__tests__/preference-retrieval.test.ts` |
| Notification opportunities | `src/lib/notifications/__tests__/opportunities.test.ts`, `opportunities-characterization.test.ts` |
| Notification policy | `src/lib/notifications/__tests__/policy.test.ts` |
| Ledger | `src/lib/notifications/__tests__/ledger.test.ts` |
| Cron methods | `src/app/api/notifications/run/__tests__/route-methods.test.ts` |
| Profile data | `src/lib/auth/__tests__/supabase-data.test.ts` |
| Store sync | `src/lib/store/__tests__/sync.test.ts`, `profile-push.test.ts` |
| Account switch | `src/lib/store/__tests__/account-switch-isolation.test.ts`, `cross-account-isolation.integration.test.ts` |
| Adoption | `src/lib/store/__tests__/guest-to-account-adoption.test.ts` |
| Envelope | `src/lib/store/persistence/__tests__/envelope.test.ts`, `storage.test.ts` |
| Local DB patterns | `supabase/tests/verify-0006.sh`, `verify-local.sh`, `local_emulation.sql` |

---

## 2. Unit tests

### 2.1 Preference validation

| ID | Case | Expected |
|---|---|---|
| U1 | `confirmed_none` + `[]` | accepted |
| U2 | `confirmed_none` + `["milk"]` | invalid, no write |
| U3 | `confirmed_selection` + `[]` | invalid, no write |
| U4 | `confirmed_selection` + `["milk"]` | accepted |
| U5 | `needs_review` + any array | accepted, generation 0 |
| U6 | Unknown ID + requested confirmed | stored `unrecognized`, generation 0 |
| U7 | Non-string array element | invalid |
| U8 | 65 IDs | invalid |
| U9 | ID length 0 or 65 | invalid |
| U10 | Duplicate IDs | preserved, no silent dedupe |
| U11 | Missing diet on new commit | invalid |
| U12 | Invalid diet | invalid |
| U13 | Unsupported schema version | `unsupported_schema` |
| U14 | Null mutation id | invalid |
| U15 | Negative expected revision | invalid |

### 2.2 Review derivation

Extend `src/lib/food/__tests__/allergy-confirmation.test.ts` or add a pure validation module:

- unknown beats every marker;
- empty array never confirms without marker;
- confirmed selection requires at least one known ID;
- `unrecognized` cannot be user-requested;
- removing the final known ID requires explicit `confirmed_none`;
- missing marker → `needs_review`.

### 2.3 Revision and fingerprint

| ID | Case | Expected |
|---|---|---|
| U20 | Canonical fingerprint stable | same payload → same fingerprint |
| U21 | Array order change | fingerprint changes (order preserved) |
| U22 | Expected revision change | fingerprint changes |
| U23 | Status change | fingerprint changes |
| U24 | Mutation id generation | UUID v4 format |
| U25 | Mutation id not generated on keystroke | only on send |

### 2.4 Legacy mapping

| ID | Legacy condition | New status | New generation |
|---|---|---|---|
| U30 | Valid diet, `confirmed_none` + `[]` | confirmed_none | 1 |
| U31 | Valid diet, `confirmed_selection` + known | confirmed_selection | 1 |
| U32 | Missing marker | needs_review | 0 |
| U33 | Mismatched marker/array | needs_review | 0 |
| U34 | Unknown ID | unrecognized | 0 |
| U35 | Missing diet | needs_review | 0 |
| U36 | Non-array allergies | needs_review | 0 |
| U37 | Raw IDs preserved | exact strings retained | — |

### 2.5 Notification mapping

| ID | Read result | Preference status |
|---|---|---|
| U40 | valid confirmed gen 2 | ok |
| U41 | needs_review | needs_review |
| U42 | unrecognized | unrecognized |
| U43 | missing | missing |
| U44 | legacy | legacy |
| U45 | unsupported schema | unavailable |
| U46 | conflict_blocked | conflict |
| U47 | read error | unavailable |

---

## 3. Database integration tests

Proposed harness: `supabase/tests/verify-0008.sh`, modeled on `verify-0006.sh` and `verify-local.sh`.

It must:

1. create a throwaway Postgres database;
2. apply `local_emulation.sql`;
3. apply migrations 0001→0008;
4. create two auth users and profiles;
5. run as `authenticated` with `request.jwt.claim.sub`;
6. run service-role statements without `SET ROLE` for the cron posture.

### 3.1 Structure and policy

| ID | Check | Expected |
|---|---|---|
| D1 | Tables exist | preference, mutation, registry, audit |
| D2 | RLS enabled | all four |
| D3 | Preference SELECT own | A reads A, B cannot read A |
| D4 | Direct insert | permission denied |
| D5 | Direct update | permission denied |
| D6 | Direct delete | permission denied |
| D7 | Mutation ledger client access | denied |
| D8 | Registry read | authenticated can read |
| D9 | Registry write | denied |
| D10 | Anon execute RPC | denied |
| D11 | Authenticated execute RPC | allowed |

### 3.2 First write

| ID | Setup | Expected |
|---|---|---|
| D20 | No row, expected 0 | revision 1, committed |
| D21 | No row, expected 4 | conflict, current null |
| D22 | Concurrent expected 0 | exactly one revision 1, one conflict |
| D23 | First write unknown ID | revision 1, unrecognized |
| D24 | First write malformed | invalid, no row |

### 3.3 CAS

| ID | Setup | Expected |
|---|---|---|
| D30 | rev 4, expected 4 | revision 5 |
| D31 | rev 4, expected 3 | conflict, rev 4 unchanged |
| D32 | rev 4, expected 5 | conflict |
| D33 | two sessions both expected 4 | one rev 5, one conflict |
| D34 | conflict sets guard | `conflict_blocked = true` |
| D35 | successful commit clears guard | false |
| D36 | conflict does not alter values | exact prior values |
| D37 | conflict does not increment revision | rev unchanged |

### 3.4 Idempotency

| ID | Setup | Expected |
|---|---|---|
| D40 | same mutation/payload committed twice | one revision, same response |
| D41 | same mutation/payload conflict twice | same conflict response |
| D42 | same mutation id different payload | `mutation_reused`, no write |
| D43 | separate mutation ids same base | one commit, one conflict |
| D44 | same mutation id for different users | independent |
| D45 | replay after app restart simulation | same response |

### 3.5 Backfill

| ID | Legacy row | Expected |
|---|---|---|
| D50 | no marker | rev 1 needs_review gen 0 |
| D51 | valid confirmed_none | rev 1 confirmed_none gen 1 |
| D52 | valid confirmed_selection | rev 1 confirmed_selection gen 1 |
| D53 | unknown ID | rev 1 unrecognized gen 0 |
| D54 | null diet | rev 1 needs_review gen 0, diet null |
| D55 | malformed array | needs_review, raw still in profiles |
| D56 | rerun migration | no overwrite, idempotent |
| D57 | audit counts | match source/insert/status counts |
| D58 | legacy values | still present in profiles |

### 3.6 RLS and ownership

| ID | Check | Expected |
|---|---|---|
| D60 | A reads own row | 1 row |
| D61 | B reads A row | 0 rows |
| D62 | A updates B row via RPC | impossible; auth.uid is A |
| D63 | service role reads all | allowed |
| D64 | service role claim only for opted row | caller filters |

---

## 4. Client tests

### 4.1 Durable outbox

| ID | Case | Expected |
|---|---|---|
| C1 | edit offline | draft persisted, status offline/pending |
| C2 | restart | draft and in-flight restored |
| C3 | reconnect | same mutation id sent |
| C4 | timeout after commit | same id returns committed |
| C5 | timeout before commit | one commit |
| C6 | auth expiry | paused, draft preserved |
| C7 | sign-out | partition frozen, no send |
| C8 | sign-in A again | resumes |
| C9 | A→B | A mutation never sent |
| C10 | response for A after B active | ignored |
| C11 | delete account with draft | purged |
| C12 | storage corrupt | unreadable backup, no false confirmation |

### 4.2 Conflict

| ID | Case | Expected |
|---|---|---|
| C20 | stale commit | both copies preserved |
| C21 | use account | draft discarded only after explicit action |
| C22 | replace | commit against current revision |
| C23 | replace conflicts again | refresh server, keep draft |
| C24 | crash during conflict | conflict restored |
| C25 | union/intersection | no automatic operation exists |
| C26 | conflict sets server guard | notifications suppress |
| C27 | resolution clears guard | notifications eligible again if valid |

### 4.3 Adoption

| ID | Case | Expected |
|---|---|---|
| C30 | guest → created, server rev 0 | commit rev 1 |
| C31 | guest → created, server rev 4 | conflict, no overwrite |
| C32 | guest → linked | no adoption |
| C33 | guest → unverified | no adoption |
| C34 | adopted partition metadata | preserved |
| C35 | source release failure | adoption fails, source remains |

### 4.4 Multi-tab

| ID | Case | Expected |
|---|---|---|
| C40 | tab A writes, tab B clean | B adopts server |
| C41 | tab B dirty, stored revision ahead | local conflict |
| C42 | both send same base | server CAS one winner |
| C43 | storage event lag | correctness still by CAS |

---

## 5. Notification tests

Extend `src/lib/notifications/__tests__/preference-retrieval.test.ts`, `opportunities.test.ts`, `ledger.test.ts`, and route tests.

| ID | Case | Expected |
|---|---|---|
| N1 | Confirmed gen 2, no guard | eligible |
| N2 | Confirmed gen 1 | suppressed |
| N3 | needs_review | suppressed |
| N4 | unrecognized | suppressed |
| N5 | missing row | suppressed |
| N6 | malformed row | suppressed |
| N7 | read error | suppressed |
| N8 | conflict_blocked | suppressed |
| N9 | stale revision at claim | claim rejected |
| N10 | newer revision before claim | no claim/send |
| N11 | newer revision after claim | documented residual |
| N12 | scheduled run | same gate |
| N13 | check-now | same gate |
| N14 | duplicate dedup key | no second send |
| N15 | DB failure during claim | no send |
| N16 | diet null | suppressed |
| N17 | allergen no longer in registry | suppressed |
| N18 | unknown ID in array | suppressed |
| N19 | legacy profile columns only | suppressed |
| N20 | old client writes profiles | new doc unchanged |
| N21 | claim called with `null` or `0` expected revision | claim rejected (`expected_revision_invalid`), no ledger row |
| N22 | claim called with `null`/blank dedup key | claim rejected (`dedup_key_invalid`), no ledger row |
| N23 | confirmed_none with nonempty array, or confirmed_selection with empty array | claim rejected (`preferences_not_eligible`) |
| N24 | non-string element in `allergies` (service-role write) | claim rejected (`preferences_malformed`) |
| N25 | valid row, claim twice with the same dedup key | second claim `duplicate`, one ledger row |

---

## 6. Browser acceptance

Two isolated browser contexts/profiles represent two devices. The app is local; Supabase may be mocked or a staging project may be used. Do not claim production verification without a real project.

### B1 — Two-device concurrent allergy edit

1. Sign both into the same account.
2. Both load revision R.
3. A confirms `peanut`, commits.
4. B confirms `sesame` against R.
5. Expected: A synced at R+1; B conflict; B's draft preserved.
6. Resolve B with “Use account”: B shows `peanut`; no new revision.
7. Resolve B with “Replace”: B explicitly confirms `sesame`; revision R+2.
8. Verify Profile, Home, Discover, cooking gate and notification eligibility.

### B2 — Offline edit and reconnect

1. B offline; remove milk, add sesame, confirm.
2. Verify “not synced” UI and local browsing/cooking policy.
3. Reconnect.
4. A had changed to peanut in the meantime.
5. Expected: conflict, not overwrite; notification guard suppresses.
6. Resolve; verify server doc and eligibility.

### B3 — Account switch

1. A has a pending draft.
2. Sign out; sign into B.
3. Expected: B sees no A draft; no A RPC.
4. Sign back into A; pending draft returns.
5. A resolves; B unaffected.

### B4 — Conflict resolution and notification

1. Create conflict.
2. Verify notifications suppressed while guard true.
3. Resolve with explicit replace.
4. Verify new revision and eligibility.
5. Verify no raw allergen value in console/network logs beyond the necessary encrypted transport.

### B5 — Legacy account

1. Seed a profile with a B0.6 marker and no preference row.
2. Run backfill.
3. Verify generation 1 and notifications suppressed.
4. Re-confirm on a B0.8 client → generation 2, revision +1.
5. Verify notification eligibility.

### B6 — Unknown identifier

1. Seed/commit an unknown ID.
2. Verify it is preserved in the UI and server.
3. Verify `unrecognized`, no notifications, cooking blocked.
4. Remove/confirm; verify eligibility only after explicit confirmation.

### Browser evidence to capture

- revision before/after;
- network RPC outcome codes;
- Profile conflict text;
- notification outcome (`skipped`/`suppressed`) from the server;
- no screenshots are required unless the reviewer asks.

---

## 7. Acceptance gates

| Gate | Evidence |
|---|---|
| Database CAS | verify-0008 concurrent sessions |
| RLS | two-user database test |
| Idempotency | duplicate mutation test |
| Backfill | audit counts + legacy preservation |
| Local outbox | restart/offline/sign-out tests |
| Conflict | crash/restart + resolution tests |
| Notification | unit + mocked pipeline + real claim RPC |
| Rollout | old-client simulation |
| Browser | B1–B6 |

No gate passes on a test file that exists but was not executed.

---

## 8. Commands for a future authorized implementation

Not run in B0.8:

```bash
npx vitest run src/lib/food/__tests__/allergy-confirmation.test.ts
npx vitest run src/lib/notifications/__tests__/preference-retrieval.test.ts
npx vitest run src/lib/notifications/__tests__/opportunities.test.ts
npx vitest run src/lib/notifications/__tests__/ledger.test.ts
npx vitest run src/lib/store/__tests__/profile-push.test.ts
npx vitest run src/lib/store/__tests__/account-switch-isolation.test.ts
npx vitest run src/lib/store/__tests__/guest-to-account-adoption.test.ts
bash supabase/tests/verify-0008.sh
npm run typecheck
npx eslint <touched files>
npm run build
git diff --check
```

These are placeholders. The implementation phase must add the actual new test files.

---

## 9. Severity of a missed test

| Area | Consequence |
|---|---|
| CAS | A stale device can overwrite a confirmed restriction |
| RLS | Cross-account data exposure |
| Idempotency | Duplicate revisions or duplicate notifications |
| Backfill | Silent confirmation or dropped identifiers |
| Outbox | Lost offline restriction change |
| Conflict UI | User cannot recover; silent overwrite |
| Notification gate | Unsafe personalized recommendation |
| Rollout | Old clients create an invisible stale state |

The test plan must prioritize CAS, RLS, backfill and notification suppression over UI polish.

---

## 10. Open test decisions

1. Whether a staging Supabase project is available for live RLS/CAS tests.
2. Whether `pgTAP` or the existing shell/psql style is used.
3. How to run two browser contexts against one local account without production auth.
4. Whether push delivery can be exercised with a test adapter only.
5. How long to retain CI evidence for concurrent tests.
