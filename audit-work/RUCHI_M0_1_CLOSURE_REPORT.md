# RUCHI M0.1 — Closure Report

**Audit type:** independent, read-only review of the M0 implementation.
**Branch / HEAD:** `main` @ `9bb67bd0226d3d258589e26681e07a724ae04eb1` — unchanged.
**Documents:** this closure report summarises and links
`audit-work/RUCHI_M0_1_INDEPENDENT_REVIEW.md`,
`audit-work/RUCHI_M0_1_FINDINGS_REGISTER.md`,
`audit-work/RUCHI_M0_1_M1_READINESS_GATE.md`.

---

## 1. Verdict

# NOT APPROVED

**Reason:** no critical allergy bypass, no fabricated measurement and no incorrect canonical
identity were found — but M0's own acceptance condition for nutrition honesty ("partial totals
remain explicitly partial; UI components distinguish unavailable, estimated and known values") is
**violated in production** on the two most prominent surfaces:

- the Home featured hero prints a protein figure and `~₹` cost with no partial marker
  (`src/components/screens/HomeScreen.tsx:561-565`, `:1270-1272`);
- the recipe page and the completion screen compute a **money saving** from a partial cost
  (`src/components/screens/MealDetailScreen.tsx:83,425-431`;
  `src/components/screens/CookingMode.tsx:885`).

With 162 of 163 recipes measurably partial, these are the normal case, not an edge case. They are
misleading data-trust results of exactly the class this phase was created to eliminate, and they
were *introduced* by M0's (correct) removal of universal volume→mass conversion.

A second, latent safety-contract defect is also open: `allergyPreferenceState`
(`src/lib/food/allergens.ts:104-108`) still converts a missing review marker into
`confirmed_none`/`confirmed_selection`, and a test locks that behaviour in
(`src/lib/food/__tests__/allergy-confirmation.test.ts:45`). It is not reachable from any
production caller today, which is why it is not rated Critical — but it must close before any new
recommendation surface is built.

**This is not a rejection of M0's direction.** The five corrections are real, correctly
implemented, and better than their predecessors. Closure is blocked by a small, well-defined
presentation/contract phase, not by an architectural problem.

---

## 2. What was genuinely verified

| Area | Verified evidence |
|---|---|
| Allergy gate across entry points | Code trace of every production caller of `evaluateRecipe`/`evaluateCooking`; `MatchFilters.allergyStatus` required; Home/Discover/Kitchen/MealDetail/CookingMode all pass an explicit state; fail-closed persistence repair (`envelope.ts:152-173`) and server-load wrappers (`store/index.ts:324-331,938-966`) |
| Notification safety | Explicit `PreferenceRead` union (`pipeline.ts:77-83`), derived signals (`:352-370`), outer gate (`opportunities.ts:525`), both endpoints share `processUser` |
| Dosakaya | Distinct record, cucumber aliases preserved, 0 alias collisions over 94 ingredients, executed resolver probe (`dosakaya`, `dosakai`, `దోసకాయ`, `yellow cucumber` → dosakaya; `cucumber`, `keera`, `kheera` → cucumber) |
| Measurement | Executed probe: tsp/tbsp/cup/clove/packet unresolved for non-water foods; water resolved 15 g/tbsp, 500 g/500 ml; mass exact; no factor remains in `units.ts`; vessel factors documented as volume in `unit-conversion.ts:20-27` |
| Identity | One resolver, shim compatibility module, parse delegation, Unicode marks preserved, unknown stays unknown, ambiguity explicit |
| Nutrition mechanics | Unavailable composition excluded from nutrition/cost/provenance; `isNutrientAvailable` refuses missing metadata; partial flags on cards, detail, completion; measured 1 complete / 162 partial of 163 |
| Tests | `npx tsc --noEmit` exit 0; `npx vitest run` exit 0, 94 files / 1,445 tests passed, 1 skipped; the new 37-test suite drives real call paths |

## 3. What was not verified

- No browser session, screenshot or interaction test: Home/Kitchen/Discover/Cooking rendering was
  audited by source reading only.
- No Supabase, cron, push-delivery or E2E notification run; `/api/notifications/check-now` has no
  route-level test (F-07).
- `next lint` and `next build` were **not** re-run in this audit (reported by M0, not relied on
  here).
- Git cannot attribute M0 files precisely with 322 dirty entries and a stale HEAD; attribution is
  by content.

## 4. Findings blocking closure (full detail in the register)

| ID | Sev | Summary |
|---|---|---|
| F-01 | High (latent) | Missing allergy marker treated as confirmed by the policy primitive; locked by a test |
| F-02 | High | Home hero shows partial protein and partial cost without any partial marker |
| F-03 | High | Meal-detail/completion savings and delivery math use a partial cost as the meal cost |
| F-05 | Medium | Partial-nutrition copy blames piece weights; real cause is missing density |
| F-06 | Medium | Partial cooked-meal totals persisted with no completeness flag |
| F-04 | Medium | Telugu staple names (`minapappu`, `kandipappu`, `senagapappu`) unresolved (safe fail, coverage gap) |

## 5. Smallest remediation phase — **M0.2 (UI/contract honesty), not a redesign**

1. `allergyPreferenceState`: missing/invalid marker → `needs_review`; make
   `UserPreferences.allergyStatus` required; update the fixtures that assert the legacy default;
   add a regression test. (F-01)
2. Pass a completeness flag into `FeaturedMeal` and render the existing partial wording there.
   (F-02)
3. Gate savings/delivery-math copy on `costBreakdown.complete` (and kcal claims on nutrition
   completeness): show "at least ₹X" or omit the claim. (F-03)
4. Surface `resolveRecipeLines` reasons and fix the "piece weight" copy. (F-05)
5. Decide and document F-06's persisted flag (with migration design) before any stats work.

Estimated surfaces touched: 4 components + 1 policy function + 1 type + tests. No engine,
catalogue, measurement or nutrition-math change required.

## 6. Reconciliation of the implementation record

- Five named M0 reports **exist and were read** (`audit-work/RUCHI_M0_*.md`).
- "6 created files" = 5 reports + `src/lib/food/__tests__/m0-safety.test.ts` — consistent.
- HEAD and branch unchanged; no git write operation was performed by this audit; no earlier
  document was modified or overwritten.
- The worktree is **not clean**: 322 entries before this audit, 326 after (the four M0.1
  documents only). Pre-existing modified/untracked work is preserved untouched.

## 7. Answer to the mission's central question

> Is RUCHI actually safe and trustworthy enough to move forward?

**Safe:** yes, on the allergy axis — no production path lets an unreviewed user receive a
personalised recommendation, a dish-specific notification, or start cooking; direct browsing
remains available with an explicit "not asserted safe" note.

**Trustworthy:** not yet. The product now computes honest partial nutrition and then, on two
surfaces, presents it as complete — including a rupee saving claim. Fixing that is small and
concrete; leaving it unfixed would carry a known misleading claim into every subsequent phase.
