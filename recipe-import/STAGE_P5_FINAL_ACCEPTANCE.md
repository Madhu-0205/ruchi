# STAGE P5 — FINAL INDEPENDENT QUALITY ASSURANCE AND ACCEPTANCE

Date: 2026-12-26
Status: **Stage P5 independent checks are complete for the parts that do not need the owner. The application is NOT FULLY ACCEPTED yet. Owner image approval and two owner policy decisions are recorded. Open owner-dependent checks: visible normal sign-in and allergy review, real ingredient photographs, and product labels.**
Stage D.3: **remains unaccepted** (its own final acceptance records unresolved source evidence and incomplete owner verification; nothing in P5 changed those records).
Expansion acceptance: **NOT GIVEN.**
Release: **NOT AUTHORIZED — STOP and await explicit owner release authorization.**

## 1. Acceptance criteria

| # | Criterion | Actual | Status |
|---|---|---|---|
| 1 | Baseline verified and preserved (branch, HEAD, tree, 230/162/230/232, 1,736 + 1 skipped, TS/ESLint/build) | `main`, HEAD `1e49ff3`, 71 tree entries preserved, 230 recipes, 162 ingredients, 230 manifest entries, 232 WebP, 1,736 tests passed + 1 skipped, checks exit 0 | PASS |
| 2 | All Stage P3, P4 and D.3 reports read; existing work preserved | Read; no reset/stash/clean/commit/push/deploy/install/migration/env change | PASS |
| 3 | Stage P4 contact sheet presented with exact notes for #29, #35, #36, #38; all 20 full-res images available; wait for explicit owner approval | Presented (contact sheet revealed + review notes). Owner answered "Approve all 20 images" on 2026-12-26. No regeneration done | PASS |
| 4 | No accepted image regenerated without owner request | 0 regenerated | PASS |
| 5 | 20 new recipes audited against `protein-recipes-21-40.md` (ingredients, defaults, quantities, states, servings, yields, methods, equipment, safety, times, image correspondence) | Full table PASS; no silent ingredient change | PASS |
| 6 | #21 retains approved 74 °C finished mixed-poultry preparation | Step 1 mince 74 °C; step 4 egg 71 °C / chicken 74 °C; safety notes present | PASS |
| 7 | #35 retains 30 g uncooked soya chunks | Ingredient line 30 g; step 1 "30 g uncooked soya chunks"; no 30 g protein claim | PASS |
| 8 | #40 no-whey default, no unsupported high-protein claims | No whey line; no "High-Protein" title; not `high-protein` tagged; optional whey only in tip with caveat | PASS |
| 9 | 10 USDA records documented (id, identity, prep state, basis, FDC ref, source version, current values, proposed values, affected recipes, status, uncertainty) | All 10 documented; 3 rate-limited records retried successfully (HTTP 200) | PASS |
| 10 | `whole-wheat-pasta`: inspect FDC 169738 record, verify identity and dry state, compare full profile, calculate effect on every affected recipe, retain values pending owner approval | FDC 169738 detail fetched (SR Legacy, 4/1/2019): 352 / 13.87 / 73.37 / 2.93 / 9.2 vs catalog 348 / 14.6 / 71.4 / 2.5 / 8.3; only #30 affected (50 g dry): +2 kcal, −0.365 g raw protein (still 47 g displayed and still high-protein), +1 g carbs, +0.5 g fiber. Owner decision 2026-12-26: keep current estimated values for now; proposal not applied | PASS (documented limitation retained by owner decision) |
| 11 | 8 provisional records: exact missing product information required from owner; fail-closed preserved; no fabricated labels | Table of required product details per record; labels unchanged; fail-closed checks pass | PASS (documented) / **NOT VERIFIED (labels pending)** |
| 12 | 57-record Stage D.3 legacy nutrition register preserved | Unchanged | PASS |
| 13 | Audit all 230 recipes with the deterministic engine (calories, protein, carbs, fat, fiber, measurement completeness, source coverage, serving scaling, batch vs serving, estimate labels) | 0 unresolved; 0 missing values; 0 scaling errors at default/1/2/3/4/6 servings; all nutrients `estimated`, fiber `unavailable` (not zero) for 2; all confidence `calculated`; estimates labelled | PASS |
| 14 | Do not convert missing nutrition to zero; no partial as complete; no physical-cooking claims | Missing fiber omitted; availability flags honest; reports state no physical cooking | PASS |
| 15 | Protein policy: document actual thresholds/contexts; distinguish 15 g search credit from 20 g tag; unrounded eligibility; rounded display only; verify the two legacy search-credit recipes; no silent threshold change | 20 g tag/shelf/why, 15 g search credit; unrounded confirmed; display-rounding differences verified; `garlic-egg-rice` (14.692) and `veg-biryani-pot` (14.83) no longer earn 15 g search credit (previous display 15 g); `masala-omelette` (14.5049 at 1 serving) also noted; no value changed | PASS |
| 16 | Open app through normal workflow; ask owner to sign in; no credential entry/bypass/fake session; no allergy selection by agent; wait for signed-in + allergy review | Owner answered "I have signed in and completed the allergy review", but after reload the inspected Local browser tab still shows `activeOwner: local:unowned` and `allergyStatus: "needs_review"` in both store partitions (Clerk `__session`/`__client_uat` cookies exist). No bypass; no credentials entered by agent; no allergy selected by agent | PASS (no bypass) / **NOT VERIFIED (signed-in account and allergy review not visible in the inspected app)** |
| 17 | Real ingredient recognition with owner photos via real Gemini route | 0 photographs supplied; 0 live analyses; not faked | **NOT VERIFIED** |
| 18 | Recommendation quality across catalog (confirmed availability, missing primaries, diet, allergies, meal roles, time, equipment, nutrition availability, protein search/ranking, aliases, empty inventory, unknown ingredients, conflicting prefs) | Engine audit: diet/allergy fail-closed, no non-veg in vegetarian, no snack/dessert/condiment/premix in dinner/meal, no `CAN_COOK_NOW` with missing primaries, empty inventory 0, unknown id safe, invalid/needs_review status 0; tests green | PASS (automated) |
| 19 | Cooking journey through authenticated access (upload, live Gemini, confirmation, recommendations, missing details, detail, serving/nutrition, cooking mode, steps, completion, history/statistics); no fabricated completions or savings | Public detail/serving/estimate/empty-profile verified; cooking blocked by allergy gate, not bypassed; no completion or savings fabricated | PASS (public) / **NOT VERIFIED (authenticated journey)** |
| 20 | Responsive visual review at 390/430/768/1440, actual screenshots, image loading, overflow, controls, touch targets, navigation, loading states, console + failed-network review | Screenshots viewed: 1440 Home/Discover/Search/Recipe detail/printable cookbook; 390 Home/Discover/Recipe detail/Profile; 430 Home; 768 Home. 0 overflow, 0 failed images, 0 console messages; aborted in-flight image requests only; loading states/CLS not measured | PASS (checked surfaces) / **NOT VERIFIED (430/768 non-Home screens visual, protected surfaces, loading states)** |
| 21 | Failure handling controlled vs live; honest error states; clear recovery | 17 focused files / 294 tests pass; engine fail-closed checks; live provider failures NOT VERIFIED | PASS (controlled) / **NOT VERIFIED (live)** |
| 22 | Defect management: confirmed defects logged with repro/expected/actual/severity/files/root cause/proposed minimal fix/regression test; only in-scope fixes; report broader issues | Findings logged: (a) High Protein shelf vs tag mismatch (4 legacy egg recipes; root cause whole-egg `Math.ceil` in `scaledQuantity` combined with 1-serving shelf/search basis vs default-serving tag basis) — **owner decided 2026-12-26 to keep current behaviour and record the finding**; (b) legacy `masala-omelette` description "8-minute" vs 10 min (observation, unchanged); (c) minor touch-target sizes (observation, unchanged); (d) `chicken-mince`/`mustard-sauce` rounding and fibre differences (recorded, unchanged). No source changed | PASS (documented) |
| 23 | Final regression: TS, ESLint, catalog/identity/nutrition/safety/allergy/diet/protein/recommendation/image/failure tests, full suite, build; no weakened assertions; skipped test not claimed | All exit 0; 119 files passed + 1 skipped; 1,736 passed + 1 skipped; skipped live smoke test reported as skipped | PASS |
| 24 | 11 `STAGE_P5_*.md` deliverables | All 11 created in `recipe-import/` | PASS |
| 25 | Use PASS/FAIL/NOT VERIFIED for every criterion; do not mark fully accepted while owner checks remain; Stage D.3 status preserved; report limitations; no commit/push/deploy; STOP for release authorization | This table; not fully accepted; D.3 unaccepted; no git write actions | PASS |

## 2. Findings and recommended follow-ups (no fix applied)

1. **High Protein shelf vs tag mismatch (severity: low/medium, pre-existing legacy).** Shelf (`taxonomy.ts`) and search credit (`search.ts`) evaluate protein at 1 serving; tags (`recipes.ts`) at default servings; eggs are rounded up to whole eggs when scaling. Four legacy 2-serving recipes (`egg-fried-rice`, `egg-rice`, `egg-toast`, `egg-paneer-wrap`) are not tagged but appear in the High Protein shelf (shelf 84 vs tag 80). Proposed minimal correction: use `proteinForEligibility(r, r.servings)` or the requested servings in `taxonomy.ts` and `search.ts`. Needs owner approval (changes recommendation/shelf policy). Regression test can be added with the fix.
2. **`whole-wheat-pasta` FDC mismatch.** Owner decided on 2026-12-26 to keep the current estimated values; the proposed values (352 / 13.87 / 73.37 / 2.93 / 9.2; effect on #30 only) remain documented as an unresolved evidence limitation.
3. **8 provisional ingredient labels.** Need product brand + nutrition label per 100 g (+ scoop mass for whey) if exact evidence is required; none supplied.
4. **Legacy `masala-omelette` description** says 8 minutes while total time is 10 min.
5. **Touch targets**: suggestion chips 32 px, `Scan` 35 px, `Browse cookbook` link 19 px at 768 px. Minor accessibility observation.
6. **Stage D.3** remains unaccepted: its own unresolved items (owner sign-in journey, real photo journeys, original Flaxseed source text, legacy nutrition register decisions) are unchanged.

## 3. Remaining blockers to full acceptance

1. **Visible normal sign-in** and **completed allergy review** in the app instance the agent can inspect (`http://127.0.0.1:3100/`, Local browser tab). The owner reported both done, but the inspected tab still shows `activeOwner: local:unowned` and `allergyStatus: "needs_review"`; the signed-in state is not visible yet.
2. **Owner-supplied real ingredient photographs** for the live Scan → Gemini → confirmation → recommendations → cooking → completion journey (none supplied).
3. **Product labels** for the 8 provisional ingredients (no labels supplied; values remain estimated and fail-closed).
4. **Live failure / loading-state / CLS checks** and 430/768 screenshots of Discover, Search, recipe detail and protected surfaces.

## 4. Recorded owner decisions (2026-12-26)

| Item | Owner answer | Effect |
|---|---|---|
| 20 Stage P4 images | "Approve all 20 images" | Image approval gate PASS; no image regenerated |
| `whole-wheat-pasta` FDC values | "Keep current estimated values for now" | No catalog change; mismatch documented as limitation |
| High Protein shelf vs tag mismatch | "Keep current behaviour and record the finding" | No policy/source change; finding documented |
| Owner sign-in and allergy review | "I have signed in and completed the allergy review" | Claimed done, but not visible in the inspected app (`local:unowned`, `needs_review`) — remains NOT VERIFIED |
| Ingredient photographs | No answer / none supplied | Live recognition stays NOT VERIFIED |

## 5. Decision

Stage P5 independent QA is complete for the owner-independent scope: recipe authenticity, nutrition evidence closure, 230-recipe nutrition/serving audit, protein policy audit, recommendation audit, controlled failure handling, public visual review and full regression all pass as recorded. Owner image approval and the two owner decisions are recorded. **The application is NOT FULLY ACCEPTED while the remaining owner-dependent checks (visible signed-in account and allergy review, real photographs, product labels) are open.** Stage D.3 remains unaccepted. No commit, push or deploy was made.

**STOP and wait for explicit owner release authorization.**
