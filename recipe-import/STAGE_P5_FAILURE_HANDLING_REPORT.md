# STAGE P5 — FAILURE HANDLING REPORT

Date: 2026-12-26
Scope: existing controlled failure behaviour. Live provider failures were not produced, and no fabricated success was used.

## 1. Controlled tests run in Stage P5

Command: `npx vitest run` on 17 focused files covering AI failures, provider errors, scan auth errors, data-URL/image handling, the analyze-ingredients route, allergy confirmation/preferences/policy, m0 safety, auth flow, Supabase auth, server session, identity resolver, match grounding, nutrition availability and search.

Result: **17 files passed, 294 tests passed, exit 0.**

## 2. Failure cases covered (controlled tests vs live)

| Case | Covered by | Result | Status |
|---|---|---|---|
| Invalid image | `data-url-to-file.test.ts`, `vision-failures.test.ts`, `analyze-ingredients` route test | Rejected with an honest error, no fabricated ingredients | PASS (controlled) |
| Unsupported image type | same | Rejected cleanly | PASS (controlled) |
| Empty detection result | `vision-failures.test.ts`, `analyze-ingredients` route test | Honest empty state, no invented items | PASS (controlled) |
| Unknown ingredient | `canonical-food` / `analyze-ingredients` tests; engine run this stage: `unicorn-dust` with toor dal + rice returned 1 result, no crash, no `CAN_COOK_NOW` | Honest unmatched/ignored, no ready-to-cook claim | PASS (controlled + engine check) |
| Ambiguous ingredient | `canonical-food.test.ts`, `vision-failures.test.ts` | Not auto-confirmed | PASS (controlled) |
| Malformed AI response | `ai.test.ts`, `ask-ruchi.test.ts`, `provider-errors.test.ts` | Falls back to honest state; no fabricated recipe | PASS (controlled) |
| Gemini timeout | `vision-failures.test.ts`, `provider-errors.test.ts`, `ai.test.ts` | Controlled failure and fallback message | PASS (controlled) |
| HTTP 429 (rate limit) | `provider-errors.test.ts`, `vision-failures.test.ts`, `ask-ruchi.test.ts` | Honest rate-limit state | PASS (controlled) |
| HTTP 503 (unavailable) | `provider-errors.test.ts`, `vision-failures.test.ts` | Honest unavailable state / fallback | PASS (controlled) |
| Network interruption | `ai.test.ts` service-failure fallback ("network") | Returns null/fallback, no throw to crash the screen | PASS (controlled) |
| Session expiration | `scan-auth-errors.test.ts`, `supabase-auth.test.ts`, `server-session.test.ts`, `auth-flow.test.ts` | 401/invalid session handled; no bypass | PASS (controlled) |
| Unconfirmed allergy preferences | `allergy-confirmation.test.ts`, `allergy-preferences.test.ts`, `m0-safety.test.ts`; engine run: `needs_review` returned 0 recipes | Fail closed | PASS (controlled + engine check) |
| No eligible recipes | Engine run: empty inventory returned 0 results; `allergen-policy.test.ts`, `match-grounding.test.ts` | Empty state, no invented recipe | PASS (controlled + engine check) |
| Invalid allergy status value | Engine run with `allergyStatus: "confirmed"` (invalid) returned 0 recipes | Fail closed | PASS (engine check) |
| Live Gemini 429/503/timeout/interruption/session expiry | Not produced — no sign-in, no owner photos, no provider calls | Not exercised | **NOT VERIFIED (live)** |

## 3. Honest error states observed in the browser (public)

- Unconfirmed allergy state: visible banner on Discover/recipe detail; `Start cooking` disabled; not presented as available.
- Signed-out profile: shows normal sign-in entry and states "Optional — everything works without an account."
- Empty profile stats: "Nothing marked cooked yet"; ₹0 confirmed; no fabricated savings.

## 4. Result

| Item | Status |
|---|---|
| Controlled failure handling (17 files / 294 tests) | PASS |
| Engine fail-closed checks run in Stage P5 | PASS |
| Recovery instructions and honest error states | PASS (inspected in tests and public UI) |
| Live provider failure reproduction | **NOT VERIFIED** (no live provider calls were attempted) |
