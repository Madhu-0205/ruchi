# RUCHI M0.2.1 — Findings Register

**Companion to:** `RUCHI_M0_2_1_INDEPENDENT_REVIEW.md`
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28

Two kinds of entry:

- **F-xx** — the M0.2 findings under review, with this review's independent status.
- **R-xx** — findings raised *by this review*, i.e. defects and gaps M0.2 did not record.

Severity: **Critical** (safety or money claim that is wrong for real users) · **High** (wrong
user-visible claim on a primary surface) · **Medium** (wrong claim or missing guarantee on a
secondary surface / structural gap) · **Low** (latent, unreachable today, or documentation) ·
**Info** (observation, no action required now).

---

## Part 1 — M0.2 findings under review

### F-01 — Allergy policy default hardening

**Status: RESOLVED** · Severity: High (latent) · No action.

- `src/lib/food/allergens.ts:96` returns `needs_review` for every missing/null/malformed/
  contradictory marker; `unrecognized` for any non-canonical identifier.
- `src/lib/types/index.ts:286` requires the marker on trusted state;
  `src/lib/food/recommendation-policy.ts` keeps it optional only at the untrusted edge.
- Producers: `defaults.ts:14`, `envelope.ts:141-155`, `store/index.ts:323-331, 938-966`,
  `supabase-data.ts:90, 130`, `pipeline.ts:255-266`.
- Callers: Home, Discover, Kitchen, MealDetail, CookingMode, Profile, `search.ts:121`,
  `match.ts:40,102`, `taxonomy.ts:284-289`, `opportunities.ts:141-468`.
- Preserved: confirmed users unaffected; browsing available diet-filtered with an explicit
  "can't mark safe" notice; recommendations, cooking and notifications blocked.

### F-02 — Featured hero completeness

**Status: PARTIAL** · Severity: Medium · See **R-03** and **R-09**.

- Resolved for five of six combinations: `partial-data.ts:141` produces
  `27g / ~27g / — protein` and `~₹26 / from ₹26` plus a note naming only the partial side;
  both hero call sites use it (`HomeScreen.tsx:354-357, 921-926`); unavailable nutrition never
  becomes `0`; complete recipes are unchanged.
- Open: cost entirely unavailable renders **`from ₹0`** (R-03).
- No rendered-DOM verification (R-09).

### F-03 — Savings integrity

**Status: NOT RESOLVED** · Severity: **High** · See **R-01**, **R-02**.

- Client: fully gated. `personality.ts:223-231` (required argument),
  `MealDetailScreen.tsx:88-90, 437-470`, `CookingMode.tsx:225, 317-322, 913, 1027-1031`,
  `store/index.ts:1842`, `ProfileScreen.tsx:89-96`, analytics `saved` omitted.
- Server: **open.** `savings_inr` is generated from `cost_inr` (`0003_cooking_stats.sql:48`),
  the client also writes a saving to `completed_meals` (`supabase-data.ts:195`), the 0007 view
  sums both into `total_saved` (`0007:88`), and `HomeScreen.tsx:548` + `623-631` and
  `ProfileScreen.tsx:411, 1231-1233` render it. No completeness column exists in `supabase/`.

### F-04 — Telugu alias coverage

**Status: UNCHANGED — out of scope** · Severity: Medium (carried from M0.1) · Owner: M1 or later.

Not inspected beyond confirming M0.2 did not touch `src/lib/data/ingredients.ts` alias data for
this purpose.

### F-05 — Partial-data explanations

**Status: RESOLVED** · Severity: Medium · No action; see **R-04** (Low).

- `MissingEvidenceKind` at `measurement-types.ts:96-110`; set on every unresolved return in
  `measurement-resolver.ts` (lines 269, 282, 290, 298, 314, 328, 343, 355, 371);
  propagated by `units.ts:165-171`; `composition`/`unknown_ingredient` set at
  `nutrition.ts:380` / `367`.
- Density, capacity, piece mass, conversion, composition and unknown-ingredient are distinct and
  correctly ordered (capacity is tested before density).
- One sentence, one module (`partial-data.ts:92`), shared by cards, detail and completion.
- No consumer parses `reason` prose; `reasonKind` is the only classifier.

### F-06 — Persisted completeness (client store)

**Status: RESOLVED within scope** · Severity: Medium · See **R-02** (server) and **R-07**.

- Marker: `types/index.ts:375-387` (optional; absent = unknown).
- Writer: `CookingMode.tsx:306-307`.
- Envelope: `envelope.ts:209-217` preserves booleans, never synthesises.
- Readers: `store/index.ts:1842`, `ProfileScreen.tsx:89-96` — both fail closed.
- Historical rows untouched; no relabelling; meal/protein/streak counts unaffected.
- Server records remain structurally blind (R-02).

---

## Part 2 — Findings raised by this review

### R-01 — The server savings aggregate is completeness-blind and user-visible

**Severity: High · Status: Open · Blocks closure · Blocks M1 for anything relying on savings**

**Evidence**

| Step | Path | Line(s) |
|---|---|---|
| Client sends a cost floor | `src/components/screens/CookingMode.tsx` | 289-291 |
| RPC write (no completeness parameter) | `src/lib/auth/supabase-data.ts` | 312-325 |
| Server-derived saving | `supabase/migrations/0003_cooking_stats.sql` | 48 |
| Second writer, no completeness gate | `src/lib/auth/supabase-data.ts` | 195 |
| SQL sum over all rows | `supabase/migrations/0007_cooking_stats_dedupe.sql` | 88 |
| Read into the client | `src/lib/auth/supabase-data.ts` | 348 |
| Unqualified render | `src/components/screens/HomeScreen.tsx` | 548 (`keptInPocket`) |
| Second render | `src/components/screens/HomeScreen.tsx` | 623-631 |
| Profile all-time | `src/components/screens/ProfileScreen.tsx` | 411, 1231-1233 |

`grep -r "cost_complete\|costComplete\|nutrition_complete" supabase/` → **0 matches**.

**Impact.** For any partial recipe (162 of 163) the stored `cost_inr` excludes unmeasured
ingredients, so `delivery_compare_inr − cost_inr` overstates the saving. Home prints a definite
"₹X kept in your pocket." That is a wrong money claim on a primary surface, and it is the only
surface in the product that F-03's client gate does not cover.

**Why it cannot be fixed without a migration.** No existing column encodes completeness; no
predicate can identify a partial row; no historical value can be recovered without inventing
one. Changing the write path is itself a migration and cannot repair existing rows. See the
review §4.4 for the six alternatives evaluated.

**Recommendation.** One migration:
`cost_complete boolean not null default false` on `cooking_completions` (+ the same on
`completed_meals`, or a single shared marker), default `false` = unknown; the RPC and
`insertCompletedMeals` write it; the view sums `savings_inr` only where true. Until it lands,
either stop rendering `totalSaved` or label it explicitly as excluding unpriced ingredients.

---

### R-02 — Server records and restored history carry no completeness metadata

**Severity: Medium · Status: Open (same root cause as R-01) · Blocks M1 savings work**

**Evidence.** `src/lib/auth/supabase-data.ts:184-198` (`insertCompletedMeals` sends none),
`:202-215` (`mapMealRow` rebuilds the entry without either marker),
`src/lib/notifications/pipeline.ts:141-153` (engine history likewise).

**Impact.** Correct direction but a real cost: a history restored on a new device is entirely
"unknown", so `weeklyProgress.saved` and the per-meal saving are 0 for every restored meal even
when the original cook was complete. Nothing is mislabelled — the failure is loss of a
defensible number, not a wrong one. It also means the server can never distinguish the two after
the fact.

**Recommendation.** The R-01 column is the same fix; the client mapping should then restore both
markers from the row.

---

### R-03 — "Cost unavailable" renders as `from ₹0`

**Severity: Low (latent — unreachable in the current catalog) · Status: Open**

**Evidence.** `src/lib/food/partial-data.ts:163` —
`costLabel: costComplete ? \`~₹${cost.perServing}\` : \`from ₹${cost.perServing}\``.
`computeCostBreakdown` (`nutrition.ts:472-507`) returns `perServing: 0, complete: false` when
every line is unpriced, so the label becomes `from ₹0`. Nutrition has an availability channel
(`— protein`); cost has none.

**Reachability.** Only `src/lib/data/ingredients.ts:340` (dosakaya) is
`dataStatus: "unavailable"`, and every recipe using it has other priced lines, so no shipped
recipe renders `from ₹0`. The F-02 test asserts `proteinLabel` for the `UNKNOWN` fixture but not
`costLabel`.

**Recommendation.** Mirror the nutrition rule: expose a cost availability signal (or a
`anyLinePriced` count) and render `— cost` when nothing is priced. Add the missing assertion.

---

### R-04 — Missing `reasonKind` defaults to "no supported conversion"

**Severity: Low · Status: Open**

**Evidence.** `src/lib/food/partial-data.ts:73` — `kind: line.reasonKind ?? "conversion"`.
`invalid_input` returns in `measurement-resolver.ts` (230-241, 247-253, 335-337) carry no
`reasonKind`.

**Impact.** A malformed quantity/size/unit would be explained as a conversion gap. Recipe data is
static and valid, so this is unreachable today; it matters if user-supplied quantities ever
reach the resolver.

**Recommendation.** Add `invalid_input` to `MissingEvidenceKind` (or a `malformed` kind) and set
it on those returns, so the fallback disappears.

---

### R-05 — Browsing search synthesises a confirmed allergy marker

**Severity: Info · Status: Accepted as designed today**

**Evidence.** `src/components/screens/DiscoverScreen.tsx:164-172` passes
`{ ...prefs, allergies: [], allergyStatus: "confirmed_none" }` to `searchRecipes` while browsing.

**Assessment.** Not a safety claim: the result is intersected with `allowedIds`
(`browseCatalog`, diet-filtered, empty for an `unrecognized` user) and `reviewNotice` is shown.
It is nonetheless the only place a confirmed state is manufactured from an unconfirmed one.

**Recommendation.** Comment it as a "no-safety-claim search" and keep the intersection
mandatory; add a test that pins the intersection so a future refactor cannot drop it.

---

### R-06 — Storage normaliser validates the marker, not the identifiers

**Severity: Info · Status: Open (defence in depth holds)**

**Evidence.** `src/lib/store/persistence/envelope.ts:141-155` (`normalizeAllergyStatus`) checks
the marker against array length only. `{allergies:["dairy"], allergyStatus:"confirmed_selection"}`
survives storage unchanged.

**Assessment.** Safe because `allergyPreferenceState` (`allergens.ts:96`) and
`isRecipeAllergenSafe` both run `inspectAllergySelection` first. A future consumer reading
`prefs.allergyStatus` directly would be misled.

**Recommendation.** Run `inspectAllergySelection` inside `normalizeAllergyStatus` and return
`unrecognized` on unknown ids, or document the invariant at the field.

---

### R-07 — Nutrition totals are not gated by `nutritionComplete`

**Severity: Low · Status: Open (deliberate in M0.2)**

**Evidence.** `src/lib/store/index.ts:1843` sums `m.proteinG` for every row;
`ProfileScreen.tsx:1163-1168` renders it as `protein tracked` with a caveat that it is recipe
protein, not intake. `CookingMode` stores the marker (`306`), but no display consumes it.

**Impact.** A 7-day protein figure can be a sum of floors with no qualifier. No completeness
claim is made in words, so this is not a false statement — but the marker M0.2 added is unused
on the nutrition side, which is an asymmetry reviewers will keep re-finding.

**Recommendation.** Either qualify the figure when any contributing row has
`nutritionComplete !== true`, or record explicitly that protein is intentionally unqualified.

---

### R-08 — M0.2 git-status attribution is arithmetically impossible

**Severity: Low (documentation) · Status: Open**

**Evidence.** `git status --short` reports `?? src/lib/food/` — the directory is untracked and
predates M0.2. Files added inside it add **zero** status entries.
`RUCHI_M0_2_IMPLEMENTATION_REPORT.md` §9 says 326 → 328, "exactly the two new source files";
`RUCHI_M0_2_CLOSURE_REPORT.md` §6 says 326 → 331. The observed value is 331.
331 − 326 = +5 = 3 required documents + 2 entries this review cannot attribute.

**Impact.** A report-accuracy defect only; no code or product impact. It also means exact
per-file attribution of M0.2 versus the pre-existing dirty work is not establishable, because
the baseline was a count, not a file list.

**Recommendation.** Correct the record in a future phase; capture `git status --short` to a file
at baseline so attribution is possible next time.

---

### R-09 — No rendered-UI verification exists for any M0.2 surface

**Severity: Low · Status: Accepted limitation**

**Evidence.** No React Testing Library in the repository, no component render test, and the
M0.2 browser attempt failed (`chrome-error://chromewebdata/` on loopback). All copy is verified
through the pure builders and by typechecking the JSX that prints them.

**Impact.** A JSX wiring regression (a prop not passed, a branch removed) would not be caught by
any current test. F-02's claims are builder-level, not visual.

**Recommendation.** A short human pass over Home hero, meal-detail delivery math, completion
screen and the Discover review notice; or add a rendering test when a library is approved.

---

### R-10 — No test covers the server savings path

**Severity: Medium · Status: Open**

**Evidence.** No test in `src/**` touches `insertCompletedMeals`' saving computation, the
`cooking_stats` view, `total_saved`, or `record_cooking_completion`. The existing server scripts
assert the *current* behaviour (`supabase/tests/e2e-sim.mjs:285-295, 317-319, 344`), i.e. they
would pass with partial costs contributing.

**Impact.** The only failing behaviour in this review is the one with no coverage, and the
existing tests defend it.

**Recommendation.** After the R-01 migration, add a case asserting a `cost_complete = false` row
contributes 0 to `total_saved`, and amend the e2e expectations accordingly.

---

## Part 3 — Disposition summary

| ID | Severity | Status | Blocks closure | Blocks M1 |
|---|---|---|---|---|
| F-01 | High (latent) | RESOLVED | — | — |
| F-02 | Medium | PARTIAL | — (see R-03) | — |
| F-03 | **High** | **NOT RESOLVED** | **yes** | **yes** |
| F-05 | Medium | RESOLVED | — | — |
| F-06 | Medium | RESOLVED (client scope) | — | — |
| R-01 | **High** | Open | **yes** | **yes** |
| R-02 | Medium | Open | yes (same root) | yes |
| R-03 | Low | Open | no | no |
| R-04 | Low | Open | no | no |
| R-05 | Info | Accepted | no | no |
| R-06 | Info | Open | no | no |
| R-07 | Low | Open | no | no |
| R-08 | Low | Open | no | no |
| R-09 | Low | Accepted | no | no |
| R-10 | Medium | Open | no | yes (test gate) |

**Closure requires:** R-01 (and with it R-02), plus R-10's test, plus a decision on R-03 and
R-07. R-04, R-05, R-06, R-08 and R-09 are follow-ups that do not block.
