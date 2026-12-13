# Phase 1B.6 — Dry-Run Report

**Mode:** non-persistent. `appliedWrites: 0`. No catalog, database or file was
mutated.

**Plan fingerprint:** `ff3e96e9d8c37e8c81a2b1aed633d461fee8af923ff8091014b9213d3def44b8`

> **Superseded by Phase 1B.6.1:** the plan now carries 3 dated measurement
> evidence records, so the fingerprint is
> `93724b911896fdc5777cec00951e0f2f1488e2555966457f49a3afef09c86980`.
> See `PHASE_1B_6_1_MEASUREMENT_EVIDENCE_REPORT.md`.

---

## 1. Method

```ts
const plan = buildCatalogMigration();          // deterministic mapping
const report = runMigrationDryRun(plan);       // pure validation, no writes
```

`runMigrationDryRun` compares the plan against the catalog it was built from. It
never mutates the plan (verified by a test that serializes the plan before and
after).

## 2. Checks and results

| # | Check | Result | Detail |
| --- | --- | --- | --- |
| 1 | `references_resolve` | **PASS** | every one of the 1493 recipe ingredient lines resolves to a planned food |
| 2 | `no_unintended_duplicates` | **PASS** | 0 alias collisions, 0 duplicate canonical ids; any collision would be surfaced, not merged |
| 3 | `no_fabricated_values` | **PASS** | every record count and piece mass traces to the source catalog; no synthesised mass |
| 4 | `no_unknown_as_zero` | **PASS** | all 93 × 5 availability states explicit; fibre is `unavailable` exactly when no datum exists; an all-unknown recipe reports `unavailable`, never `0` |
| 5 | `availability_preserved` | **PASS** | every recipe's per-nutrient availability equals the unchanged engine output |
| 6 | `quantities_unchanged` | **PASS** | line counts and optional-line counts unchanged; 163/163 recipes scale consistently |
| 7 | `deterministic` | **PASS** | rebuilding yields the identical fingerprint |
| 8 | `no_writes` | **PASS** | performed purely in memory |

Overall: **`ok: true`** (8/8).

## 3. Brief → evidence

| Requirement | Evidence |
| --- | --- |
| Every recipe ingredient reference resolves | check 1; catalog audit §4 (0 unknown ids) |
| No unintended duplicate identities | check 2; 0 duplicate candidates, 0 alias collisions |
| No fabricated measurement or nutrition data | check 3; piece masses match `pieceMass`/`avgPieceG`; record counts match the adapter |
| No unknown value becomes zero | check 4; fibre absent ⇒ `unavailable`; all-unknown recipe ⇒ all `unavailable` |
| No availability metadata is lost | checks 4–5; 5 explicit states per food and per recipe |
| No recipe quantity or serving calculation changes | check 6; 1493 lines, 163 consistent scalings |
| Migration is deterministic and repeatable | check 7 + repeatability test |
| Rollback strategy | `rollbackPlan()` — no-op now, snapshot+restore for a future apply |

## 4. Repeatability

Two consecutive `runMigrationDryRun` calls returned identical `checks` arrays,
identical fingerprints and `appliedWrites: 0`. Two independent
`buildCatalogMigration` calls produced deeply equal entries, alias data, recipe
audits and summary.

A catalog change (renaming a food) changes the fingerprint, proving the
fingerprint is content-derived rather than constant.

## 5. Rollback

```
appliedWrites: 0
requiresRestore: false
1. no-op            — nothing was written, so there is nothing to undo
2. restore-snapshot — a future apply must snapshot first, keyed by fingerprint
3. verify-fingerprint — re-run must reproduce the same fingerprint
```

Verification list embeds the plan fingerprint and the id/line-count invariants.

## 6. Tests executed

`src/lib/food/__tests__/catalog-migration.test.ts` — **25 tests**, all passing:
identity preservation (2), alias collisions (1), duplicate candidates (3),
missing references (1), recipe integrity (2), measurement provenance (3),
nutrition provenance (2), per-nutrient availability (2), unresolved measurements
(2), unavailable nutrition (1), determinism (2), dry-run repeatability (2),
rollback (2).

Targeted suites for this phase: 1B.1–1B.3 **167 passed**; 1B.4/1B.5/1B.5.1/1B.6
**98 passed**. Typecheck exit 0; ESLint exit 0 on both new files.

## 7. Limitations

1. **5 review items** (brinjal, chaat-papdi, curry-leaves, drumstick,
   pani-puri-shells) have no documented mass; the plan leaves them unresolved.
2. **37 recipes** remain nutrition-incomplete for that reason — unchanged from
   today, and reported rather than hidden.
3. Densities and edible-portion records remain empty (no approved evidence).
4. The plan is an in-memory design; applying it would still require a reviewed,
   versioned write step in a later phase.
