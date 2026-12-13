# RUCHI — Master Transformation Roadmap

Phase A deliverable · read-only · 27 November 2026
Derived from the seven area audits. No phase below is authorised by this document.

---

## 1. Sequencing principle

Fix what is untrue before adding what is new. The order is dictated by three dependencies:

1. **Safety before surfaces.** A new recommendation shelf on top of an open allergy gate
   multiplies the defect.
2. **Identity before quantity.** Grocery and inventory depend on one canonical ingredient
   identity, not three.
3. **Measurement before nutrition claims.** Spoon-to-gram factors must be settled before any
   "verified nutrition" badge or macro-based goal.
4. **Evidence before regional content.** Region/provenance schema before 100 new recipes,
   otherwise the new content inherits the same unverifiable labels.

---

## 2. Phases

### M0 — Trust closure (small, urgent)

Scope:

- Close the allergy review gate by construction: `MatchFilters` takes a required preference
  slice; `matchRecipes` delegates to `evaluateRecipe`; Kitchen, Home and every notification
  opportunity builder pass the review state. (MPQ-01 / RGI-03)
- One ingredient identity implementation; delete the duplicate resolvers; parser delegates.
  (RFA-05)
- Correct `dosakaya`: new canonical food, alias removed from `cucumber`, Telugu alias added,
  downstream audit. (RFA-02 / ICA-03)
- Add tests: `needs_review` returns zero recommendations on every surface; identity fixture
  across all entry points; `dosakaya` ≠ `cucumber`; declared-vs-computed nutrition drift
  guard; token contrast test.

Acceptance criteria:

- A new user (default `needs_review`) sees no personalised picks on Home, Kitchen, Discover
  or notifications until they confirm preferences.
- `resolveCanonicalTerm("dosakaya")` → `dosakaya`; no alias maps to two foods.
- Typecheck and full suite green, with the new tests failing before the fix.

Dependencies: none. **Do this first.**

Risk: the gate change will visibly empty Home for every existing unreviewed user. That is the
correct behaviour and needs a product-approved empty state, not a silent fallback.

---

### M1 — Measurement and nutrition truth

Scope:

- Route `resolveGrams` through `resolveMeasurement` with a sourced density/gram table
  (oils, ghee, water, milk, curd, flours, spices, salt, sugar, rice, dals). (NCA-01)
- Add sourced piece masses for `curry-leaves`, `brinjal`, `chaat-papdi`, `pani-puri-shells`,
  `drumstick`, eliminating the 37 incomplete recipes. (RFA-03)
- Adopt one citable nutrition dataset with per-row source/version/verification; keep every
  unsourced value `estimated` + `unreviewed`. (NCA-04)
- Sodium/sugar/saturated-fat: keep `unavailable` unless sourced; salt→sodium only from salt.
  (NCA-02)
- Add price date/metro to `costPer100` and surface it wherever budget is claimed. (NCA-07)
- Remove or fixture the declared `nutritionPerServing`. (RFA-06 / NCA-05)

Acceptance:

- No spoon/cup/packet line reports `verified` without a density record.
- Incomplete-recipe count is 0 (or an explicit, shrinking allow-list).
- Every displayed nutrient can be traced to a source id and a dataset version.
- Displayed quantity === quantity used for nutrition and cost, at servings 1–4.

Dependencies: M0 (identity stable before composing nutrition per food).

Risk: a density table is research, not code. Wrong densities are worse than labelled
estimates — ship the table only for values with a citation.

---

### M2 — Kitchen quantity, then grocery

Scope (strict order):

1. **Quantity model.** Replace presence-only `KitchenItem` with explicit
   `unknown | approximate | confirmed` quantities (value, unit, confidence, source,
   updatedAt). Envelope `SCHEMA_VERSION` bump with migration, defaults and rollback;
   owner partitioning preserved. (RGI-04)
2. **Carry scan evidence.** Vision/manual quantity flows into `approximate`; confirmation
   required before `confirmed`. (RGI-06)
3. **Expiry intelligence.** `expiringIds` as a ranking input; expired items treated as
   absent. (RGI-01)
4. **Grocery list.** `planned | purchased | rejected` entries derived from "missing"
   ingredients, editable, never auto-confirmed.
5. **Purchase → inventory.** Explicit user-confirmed reconciliation; no silent deduction.
6. **Receipt and paper-list scanning.** Separate flows, separate confidence rules; OCR output
   never becomes confirmed inventory.

Acceptance:

- Two onions and six onions are different states; using half is representable.
- Scan-confirmed quantity survives reload and is labelled approximate.
- A purchased item does not enter inventory without confirmation.
- Unpurchased planned items never count as owned in matching.

Dependencies: M1 (units), M0 (identity).

Risk: migration of existing users' presence-only kitchens must be lossless (presence →
`unknown` quantity), with a tested rollback.

---

### M3 — Regional and language foundation

Scope:

- Structured location model: `state` (+ optional sub-region/city/community/context) from an
  explicit list; `cuisine` becomes display text. All shelves/predicates derive from the
  structured field. (ICA-01)
- Provenance + claim state per recipe, with reviewer and source. (ICA-02)
- Sourced Telugu alias table (script + romanised + variants), deterministic transliteration,
  user-confirmed suggestions only for ambiguity. (ICA-04)
- Telugu webfont in display and body with `lang="te"` and script-appropriate line height.
  (IVI-01)
- Retire the "Indian" catch-all by attributing the 70 recipes, or explicitly relabel them
  "Pan-Indian home cooking" — a product decision.

Acceptance:

- Every recipe has a region from the allowed set; no shelf is chosen by regex.
- Hyderabadi, Kashmiri, Bengali and Gujarati recipes appear on correct regional shelves.
- Telugu titles render in the loaded Telugu face; a screen reader is told the language.
- `karivepaku` and `karvepaku` both resolve; ambiguity is surfaced, never guessed.

Dependencies: M0. Content attribution needs research capacity.

Risk: retrospective attribution of existing recipes can become guesswork. Where the source is
unknown, the honest value is "unverified", not a plausible state.

---

### M4 — Evidence-led catalogue expansion

Scope: add recipes, ingredients and techniques per state, prioritising the measured gaps —
Northeast (8 states, zero recipes), Odisha/Bihar/Jharkhand, Goa, Telangana, Punjab, Rajasthan,
UP, Himachal, Haryana, Uttarakhand, Delhi — plus the missing native ingredients (gongura,
sorakaya, raw banana, yam, colocasia, bamboo shoot, fermented soy, sarson, panch phoron,
kokum, ridge gourd, cluster/field beans).

Rules: every addition carries a source and a claim state; no invented cultural history; no
exclusive-ownership claims for shared dishes; household variation is stated, not flattened.

Acceptance: representation matrix published; no recipe `verified` without a source id; each
new region has at least ingredients + one taught technique, not just a dish name.

Dependencies: M3 (schema), research capacity (culinary reviewer).

---

### M5 — Recommendation inputs and honest groups

Scope:

- Equipment as a **hard gate**; skill and fitness goal as rankers. (RGI-02)
- Expiry ranker (from M2), regional shelves (from M3), seasonal/festival groups **only where
  sourced tags exist**. (ICA-05)
- "Cook again" re-validated through the same eligibility gate. (RGI-08)
- Publish only the groups that are truly supported; keep the other five invisible until they
  are. (RGI §1.1)

Acceptance: no group can appear with an empty or fabricated shelf; an oven dish never appears
for a stove-only kitchen; a seasonal shelf exists only in a season with sourced dishes.

Dependencies: M0, M2, M3.

---

### M6 — Visual craft, photography, accessibility

Scope:

- Licensed, dish-specific photography for a bounded top set, with source/licence stored and a
  rule that an image is never reused for another dish; illustrated plate remains the fallback.
  (IVI-03)
- One deep indigo semantic token; one functional block-print motif; material treatment inside
  the plate visual only. (IVI-02)
- Automated contrast test; axe pass on the seven screens; mobile screen-reader pass.
  (IVI-05)
- Motion budget measured on a mid-range Android. (IVI-04)

Acceptance: contrast test in CI; no accessibility regression on the audited screens; photo
provenance complete for every shipped image; motion budget documented and measured.

Dependencies: M3 (typography), content licensing budget.

---

### M7 — Hardening and release readiness

Scope: end-to-end journey test (scan → quantity → recommend → cook → complete → reconcile),
offline/persistence checks, notification safety re-check under `needs_review`, performance on
low-end Android, and the independent B0.8.9 review (safety approval gate) — which remains a
separate prerequisite and is not advanced by this roadmap.

---

## 3. Dependency graph (summary)

```
M0 trust closure
 ├── M1 measurement + nutrition truth
 │     └── M2 quantity → grocery → reconciliation
 ├── M3 region + language + provenance
 │     ├── M4 catalogue expansion (needs research)
 │     └── M5 recommendation inputs
 └── M6 visual craft (typography depends on M3)

M7 release readiness needs M0–M6 as applicable.
```

---

## 4. Testing strategy (in addition to the existing 1406 tests)

| Layer | New coverage |
|---|---|
| Policy | `needs_review` returns zero personalised results at every caller, not just the policy unit |
| Identity | One fixture across canonical/parser/scan entry points; alias uniqueness; `dosakaya` |
| Measurement | Density table outcomes; no `verified` spoon claim without evidence |
| Nutrition | Declared-vs-computed drift; nutrient coverage reporting; no `0` for unavailable |
| Persistence | Quantity migration v2→v3 round-trip, rollback, owner isolation |
| Recommendation | Equipment gate; expiry ranker; repeat-dish re-validation |
| Content | Every recipe has region/claim state; every ingredient reachable; no orphan alias |
| Visual | Token contrast assertions; axe on screens |
| Journey | One integration test of the full inventory→cook→reconcile path |

---

## 5. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Gate closure empties Home for existing users | Trust/UX | Approved review-first empty state; do not weaken the gate |
| Density/provenance research stalls | Blocks M1 | Ship labelled estimates; never guess values |
| Regional attribution becomes invention | Cultural harm | `unverified` is a valid state; reviewer sign-off required |
| Quantity migration loses existing kitchens | Data loss | Presence → `unknown` mapping, tested rollback |
| Grocery scope creep into receipts | Complexity | Separate flows, separate confidence rules, later phase |
| Photography licensing cost | Budget | Bounded top-N set; illustration remains canonical fallback |
| Screening gate (B0.8.9) bypassed to "move faster" | Safety | Explicitly out of scope here; independent review remains a prerequisite |

---

## 6. Decisions required from the product owner

Recorded open; none is decided by this audit.

1. **D-A.** Confirm that an unreviewed allergy profile must suppress *all* personalised
   recommendations (including notifications), with general catalogue browsing intact.
2. **D-B.** Quantity authority: does a scanned quantity ever become `confirmed` without an
   explicit tap? (Recommendation: never.)
3. **D-C.** Which nutrition dataset is adopted, and who signs off ingredient rows?
4. **D-D.** Photography: license real photos for a bounded set, or keep illustration as the
   system of record and never ship photos? (Recommendation: bounded licensed set + illustration
   fallback.)
5. **D-E.** Region taxonomy depth: state-only, or state + sub-region where documented?
6. **D-F.** Grocery scope for the first release: list only, or list + purchase + reconciliation?
7. **D-G.** Telugu matching: deterministic variants only, or user-confirmed fuzzy suggestions?
8. **D-H.** Retire "Indian" as a cuisine label, or keep it as an explicit "Pan-Indian home
   cooking" category?
9. **D-I.** Do seasoning lines stay inside nutrition totals given the 1.5× batch cap? (NCA-06)
10. **D-J.** Is the declared `nutritionPerServing` deleted or converted into a CI fixture?

---

## 7. What this roadmap refuses to do

- Add recommendation groups before their data exists.
- Add a grocery screen before a quantity model.
- Add regional recipes before a region/provenance schema.
- Replace the palette, the type pairing or the plate visual for novelty.
- Bypass, re-interpret or pre-empt the B0.8.9 safety approval gate.
