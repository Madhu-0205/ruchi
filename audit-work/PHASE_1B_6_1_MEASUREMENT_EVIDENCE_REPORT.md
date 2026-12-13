# Phase 1B.6.1 — Measurement Evidence Resolution

**Date:** 2026-11-12
**Scope:** the five count-required foods left open by Phase 1B.6.
**Outcome:** 3 sourced, size-specific masses accepted; 3 candidate sources rejected;
**0 of 5 count conversions changed** — every recipe still refuses to guess.

---

## 1. Actual usage in the catalog

Every usage is the legacy `count` unit, mapped to the measurement layer's
`piece`. None of the recipes states a size or a preparation state, and that is
the crux of the problem.

| Food | Count usages | Recipes | Quantity seen | Size stated | Preparation stated |
| --- | --- | --- | --- | --- | --- |
| `brinjal` | 2 | `baingan-bharta` (1), `avial` (1, optional) | 1 | no | no |
| `chaat-papdi` | 2 | `sev-puri` (16), `dahi-puri` (12) | 12–16 | no | no |
| `curry-leaves` | 33 | `masala-dosa`, `lemon-rice`, `sambar-rice`, `aloo-curry`, +29 | 8 | no | no |
| `drumstick` | 1 | `avial` (optional) | 1 | no | no |
| `pani-puri-shells` | 1 | `pani-puri` | 24 | no | no |

`curry-leaves` has a second, worse ambiguity: `count` does not say whether one
unit is a leaf or a sprig, and the two differ by roughly an order of magnitude.

## 2. Accepted evidence (3 records)

| Food | Form | Grams/piece | Method | Source | Confidence | Recorded |
| --- | --- | --- | --- | --- | --- | --- |
| `brinjal` | small, unpeeled | 21 | published cultivar average | Rama University, Production Technology of Warm Season Vegetable Crops, Lecture 3 — Pusa Purple Cluster “each fruit weigh about 21 g” | estimated | 2026-11-12 |
| `brinjal` | large, unpeeled | 548 | household measure | USDA FoodData Central, Eggplant raw, SR Legacy FDC 169228 — “1 eggplant, unpeeled (approx 1.25 lbs)” | estimated | 2026-11-12 |
| `drumstick` | medium pod, raw | 120 | published cultivar average | Tamil Nadu Agricultural University, Advances in Production of Moringa — Moolanur moringa “weigh about 120 grams each” | estimated | 2026-11-12 |

None is marked `verified`: no value was re-weighed on RUCHI's own produce, and
each is an average for a named cultivar or a US household measure.

The 21 g and 548 g brinjal values are **26× apart**. That spread is the reason
no single brinjal mass is offered: applying 548 g to `avial`'s single small
brinjal, or 21 g to a bharta eggplant, would misstate the dish. Sizes are
therefore explicit and separate (requirement 7).

## 3. Rejected candidates (3)

| Food | Candidate | Why it was rejected |
| --- | --- | --- |
| `curry-leaves` | 3 g / 4 g / 5 g per sprig (Food Nutrify, Ecobite, mealPlan.fit) | Three sites disagree by ~70 % on the same portion, none reports a primary measurement, and `count` is ambiguous between leaf and sprig. |
| `chaat-papdi` | 4 g per piece (eatbetter.app portion table: 6 medium pieces = 24 g) | One non-primary source, and the per-piece value is identical for mini through extra-large, indicating a derived average rather than weighed pieces. |
| `pani-puri-shells` | 4.9 g per shell (CrispyJustBaked label: 11 pieces = 54 g) | A genuine manufacturer label, but for one brand; treating it as the mass of generic shells would be a brand assumption. |

Rejections are stored in `REJECTED_EVIDENCE` with the reason and review date, so
the decision is auditable rather than invisible.

## 4. What physical measurement closes each gap

Recorded in `UNRESOLVED_MEASUREMENT_REQUESTS` and surfaced in the plan as
`measurement.evidenceGap`:

| Food | Required measurement |
| --- | --- |
| `brinjal` | Name the size each recipe means, or weigh ≥10 market brinjals of that size on a 1 g scale (calyx removed), reporting mean and range. |
| `drumstick` | Weigh ≥10 tender pods of sambar length (30–40 cm); published pod weights span 80–280 g by variety. |
| `curry-leaves` | Define leaf versus sprig, then weigh 20 counted units on a 0.1 g scale. |
| `chaat-papdi` | Weigh 10 pieces from a named brand packet on a 1 g scale; record brand and count. |
| `pani-puri-shells` | Weigh 10 shells from each of ≥2 named brands on a 0.1 g scale; keep brand-specific values. |

## 5. Code changes

| File | Change |
| --- | --- |
| `src/lib/food/measurement-evidence.ts` (new) | `MeasurementEvidence`, `RejectedEvidence`, `UnresolvedMeasurementRequest`; 3 accepted, 3 rejected, 5 open requests; `evidenceFor`, `unresolvedEvidenceRequest`, `evidenceToPieceMass`, `allEvidencePieceMasses`. |
| `src/lib/food/measurement-resolver.ts` | `createMeasurementCatalog` appends accepted evidence for foods present in the argument, skipping exact duplicates. Size-specific entries cannot answer an unspecified count (`pickPieceMass` ignores them). |
| `src/lib/food/catalog-migration.ts` | `MeasurementPlan` gains `evidence[]` and `evidenceGap`; entry reasons name the evidence; summary gains `measurementsWithSizedEvidence` and `measurementEvidenceEntries`; dry-run check 3 also validates that evidence is positive, sourced and dated. |

**Provenance separation (requirement 5):** evidence records carry no nutrient
fields, are never passed to `recordsFromLegacyCatalog`, and every plan entry
still reports `nutrition-v1` / `ruchi-legacy-catalog` / `unreviewed`.

## 6. Effect on measurements and nutrition

| Item | Before | After |
| --- | --- | --- |
| Plan fingerprint | `ff3e96e9d8c37e8c…44b8` | **`93724b911896fdc5777cec00951e0f2f1488e2555966457f49a3afef09c86980`** |
| Evidence records in plan | 0 | 3 (2 foods) |
| Count-resolvable foods | 19 | 19 (unchanged) |
| Unresolved required measurements | 5 | 5 |
| Actions | 88 keep / 5 review / 0 blocked | unchanged |
| Nutrition-complete recipes | 126 | 126 |
| Recipes with unresolved lines | 37 | 37 |
| Serving scaling consistent | 163/163 | 163/163 |

Engine traces are unchanged by design: `resolveGrams` does not consume the
1B.2 catalog, and the new entries are size-specific, so nothing converts
silently. `avial` still reports `brinjal`, `curry-leaves`, `drumstick` as
unresolved; `baingan-bharta`, `sev-puri`, `dahi-puri` and `pani-puri` are
unchanged.

Dry run: **8/8 checks pass**, `appliedWrites: 0`.

## 7. Verification

```
npm run typecheck                          exit 0
new suite (measurement-evidence)           24 passed
measurement + catalog-migration suites     96 passed total (3 files)
full repository suite                      1266 passed | 1 skipped — exit 0
ESLint (4 touched files)                   exit 0
npm run build                              exit 0 — "Compiled successfully in 12.2s"
git diff --check                           exit 0
```

Skipped: `live-inference.smoke.test.ts` (1, pre-existing environment-gated).
Flaky: none observed in this run.

## 8. Honest limitation

This phase did **not** make any of the five count lines convertible. It
established that no reliable evidence supports a universal conversion for
them, recorded the evidence that does exist for defined forms, documented the
rejected sources, and specified the physical measurements needed. Closing the
five open items requires either weighed produce/packet data or recipe edits
that name a size or use grams — both outside this phase's read-only boundary.
