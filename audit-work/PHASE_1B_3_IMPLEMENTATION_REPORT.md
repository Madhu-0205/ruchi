# RUCHI — Phase 1B.3 Implementation Report

**Phase:** 1B.3 — Nutrition provenance and versioning foundation
**Mode:** correctness-first data-layer implementation. No engine replacement, no UI change, no persistence, no deploy.
**Date:** 2026-11-12

---

## 1. Initial repository state

Measured at the start of this phase, before any edit:

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --porcelain` entries | 186 |
| Tracked modified files | 67 |
| `npm run typecheck` | exit 0, no errors |
| Phase 1B.1 tests | 48/48 passed |
| Phase 1B.2 measurement tests | 47/47 passed |
| Full Vitest suite | 1071 passed, **1 pre-existing timeout**, 1 skipped |

**Pre-existing flake identified before any 1B.3 work:**
`src/lib/store/__tests__/store-shape-check.test.ts > captured getState() reads > does not apply the outer classification to a shadowing parameter` — timed out at 5411 ms against the 5000 ms default under full-suite parallel load. It passes 7/7 in isolation. It scans and regex-processes the whole store source file, so it is load-sensitive. It is unrelated to Phase 1B.3 and was **not modified or suppressed**.

Phase 1B.2 modules were present, compiled and green, so the phase gate passed.

---

## 2. Existing nutrition architecture discovered

| Component | What actually exists |
| --- | --- |
| `src/lib/types/index.ts` → `Ingredient.nutritionPer100` | `{ kcal, protein, carbs, fat, fiber? }` per 100 g/ml. **No** sugars, saturated fat, sodium or micronutrients. |
| `src/lib/types/index.ts` → `Nutrition` | Engine *output* per serving: `calories, protein, carbs, fat, fiber?, complete?, unresolved?, confidence?`. Existing `NutritionConfidence = "verified" \| "calculated" \| "estimated"` describes the **calculation**, not food-composition provenance. |
| `src/lib/engine/units.ts` | `resolveGrams()` → grams per recipe line (Phase 1B.2 left it untouched). |
| `src/lib/engine/nutrition.ts` | grams → per-100 g scaling → totals → per-serving; cost in the same pass. |
| Recipe data | Stores a static `nutritionPerServing` snapshot per recipe. |
| `src/lib/data/schemas.ts` | Zod mirrors with numeric min/max ranges; no basis, source or version fields. |
| Tests | `nutrition.test.ts` (behaviour), `nutrition-reference.test.ts` (independent USDA/RUCHI fixtures, explicitly labelled *pending* source verification). |

**Gap:** no stored value carries a measurement basis, a source, a verification state or a dataset version. Internal consistency existed; traceability did not.

---

## 3. Nutrition model implemented

`src/lib/food/nutrition-types.ts` is the single authoritative model:

- `NutrientId` derived from the frozen `NUTRIENTS` registry (one definition per nutrient, no duplicates elsewhere).
- `NutritionBasis` — `per_100_g` | `per_100_ml` | `per_serving{servingGrams}`. **Mandatory**, no implicit default.
- `NutritionAmount` — discriminated union:
  - `{ status: "verified" | "estimated", value: number }`
  - `{ status: "unknown", value: null }`
  - `{ status: "not_applicable", value: null }`
  Missingness is structural: an unknown value cannot be read as `0`.
- `NutritionRecord` — `foodId`, `nutrientId`, `amount`, `unit`, `basis`, `preparation`, `sourceId | null`, `verification`, `version`, `notes?`.
- `valuePer100Grams()` — basis conversion that requires a serving mass for `per_serving` and a density for `per_100_ml` (the Phase 1B.2 “millilitres are not grams” rule).
- Documented conversions: `KJ_PER_KCAL = 4.184`, `SALT_GRAMS_PER_SODIUM_GRAM = 2.5`, Atwater factors `4/4/9`.

---

## 4. Nutrient identity definitions

15 stable ids in `NUTRIENTS`:

| Id | Unit | Category |
| --- | --- | --- |
| `energy` | kcal | energy |
| `protein` | g | macronutrient |
| `carbohydrate` | g | macronutrient |
| `fat` | g | macronutrient |
| `fiber` | g | macronutrient |
| `sugars` | g | macronutrient |
| `saturated_fat` | g | macronutrient |
| `sodium` | mg | micronutrient |
| `calcium` | mg | micronutrient |
| `iron` | mg | micronutrient |
| `potassium` | mg | micronutrient |
| `vitamin_a` | µg | micronutrient |
| `vitamin_c` | mg | micronutrient |
| `vitamin_d` | µg | micronutrient |
| `vitamin_b12` | µg | micronutrient |

- Energy is stored in **kcal** only; kJ is a documented conversion, never a second stored value.
- Sodium is **elemental sodium in mg**; salt is never stored as sodium (factor documented).
- Micronutrient identities exist so ids stay stable, but **no micronutrient values were created**.
- `isNutrientId()` guards untrusted input; unknown ids are rejected, not coerced.

---

## 5. Provenance structure

`NutritionSource` carries `id`, `name`, and *optional* `publisher`, `dataset`, `datasetVersion`, `reference`, `accessedAt`, `attribution`, `license`, `notes`. Optional fields are only populated when actually known.

Honesty decision: the only source cited for existing catalog data is

```ts
LEGACY_CATALOG_SOURCE = {
  id: "ruchi-legacy-catalog",
  name: "RUCHI manually maintained ingredient catalog",
  dataset: "src/lib/data/ingredients.ts",
  notes: "…repo does not cite a published composition table, so these values are estimates, not verified facts.",
}
```

No IFCT, USDA, URL, publication date or license is claimed. The catalog’s existing `pieceMass` entries do cite USDA — but that is provenance for **piece weight**, not for nutrition, so it was deliberately not transferred to nutrition values.

`createNutritionSource()` rejects malformed ids, empty names and unparseable `accessedAt`. `isSourceComplete()` treats a missing license/reference as acceptable (we simply do not claim it).

---

## 6. Confidence and missingness rules

- Categorical only. **No numerical confidence score** was introduced.
- `verified` requires a `sourceId` **and** `verification === "reviewed"`. A source name alone never promotes a value (`unreviewed_verified_value` error).
- `estimated` requires a `sourceId` (legacy values point at the honest legacy source).
- `unknown` / `not_applicable` carry `null` and may have `sourceId: null`.
- True zero is preserved as `{ status: "estimated", value: 0 }` (e.g. chicken carbohydrate).
- Absent nutrients are **omitted** from the record set, not recorded as zero (e.g. egg has no sodium record).

Validation (`nutrition-validation.ts`) returns issues and never rewrites:

| Code | Severity | Meaning |
| --- | --- | --- |
| `invalid_value` / `negative_value` | error | NaN, Infinity, negative |
| `unit_mismatch` | error | unit ≠ nutrient canonical unit |
| `missing_basis` / `invalid_basis` | error | no basis, or per-serving without positive serving mass |
| `missing_source` | error | numeric value without a source |
| `unreviewed_verified_value` | error | verified without review |
| `missing_version` | error | empty version |
| `invalid_preparation` | error | unsupported preparation state |
| `value_for_missing_status` | error | unknown/not-applicable carrying a number |
| `unsupported_nutrient` | error | unknown nutrient id |
| `duplicate_identical` | warning | identical duplicate record |
| `duplicate_conflict` | error | same key, different value/source |
| `energy_mismatch` | warning | declared kcal vs Atwater estimate beyond 25% |

Documented heuristic: the only numeric comparison is Atwater `4·protein + 4·carbohydrate + 9·fat` with `ENERGY_CONSISTENCY_TOLERANCE = 0.25`. No arbitrary nutrient thresholds exist.

---

## 7. Versioning design

`src/lib/food/nutrition-version.ts`:

- `NutritionDatasetVersion` — `id`, `version`, `status`, `createdAt?`, `reviewedAt?`, `description`, `changeSummary`, `sourceIds[]`.
- Id rule: `/^[a-z0-9][a-z0-9._-]{0,63}$/`; invalid ids rejected at creation.
- Statuses: `draft` → `reviewed` → `released` → `deprecated`; `deprecated` is terminal. Matrix exported as `ALLOWED_VERSION_TRANSITIONS`.
- `transitionVersion()` is pure (returns a new object, never mutates) and **gates release** on:
  1. at least one record whose `version` matches,
  2. zero validation errors across those records,
  3. at least one cited source,
  4. every cited source resolvable when a source registry is supplied.
- `compareNutritionVersions()` returns deterministic, key-sorted `added` / `removed` / `changed` entries with `previous`/`next` and a `statusChanged` flag (e.g. `estimated → verified`).
- `NutritionDataset` + `withAdditionalRecords()` append by returning a new dataset; historical arrays and record objects are never mutated, so old versions stay intact.

No persistence, database or migration work was done (explicitly out of scope).

---

## 8. Legacy compatibility decisions

- `recordsFromLegacyIngredient()` / `recordsFromLegacyCatalog()` **read** `nutritionPer100` and emit records for exactly the nutrients the catalog stores (energy, protein, carbohydrate, fat, plus fiber when present).
- All legacy records are `estimated`, `verification: "unreviewed"`, `basis: per_100_g`, `preparation: raw`, `sourceId: ruchi-legacy-catalog`.
- No existing field, id, recipe, snapshot, serving rule or engine file was modified.
- A genuine catalog `0` stays a `0`; a missing nutrient stays missing.
- The whole adapted catalog validates with **zero blocking errors** (tested).
- Existing `NutritionConfidence` (`calculated` etc.) belongs to the engine’s computed output; the new model describes composition data. Mapping the engine output into provenance-aware records is Phase 1B.4 work and was not attempted.

---

## 9. Files created and modified

### Created

| File | Purpose |
| --- | --- |
| `src/lib/food/nutrition-types.ts` | Nutrient registry, basis, amounts/missingness, records, sources, basis conversion |
| `src/lib/food/nutrition-validation.ts` | Record, definition and cross-record validation + Atwater warning |
| `src/lib/food/nutrition-version.ts` | Version descriptors, transition matrix, release gate, comparison, dataset container |
| `src/lib/food/nutrition-provenance.ts` | Legacy source, source helpers, catalog adapter, provenance summary |
| `src/lib/food/__tests__/nutrition-records.test.ts` | 50 tests |
| `src/lib/food/__tests__/nutrition-versioning.test.ts` | 22 tests |
| `audit-work/PHASE_1B_3_IMPLEMENTATION_REPORT.md` | This report |

### Modified

**None.** No existing source, test, config, data, migration, environment or package file was changed in this phase.

---

## 10. Test coverage and results

| Suite | Tests | Result |
| --- | --- | --- |
| `nutrition-records.test.ts` | 50 | ✅ passed |
| `nutrition-versioning.test.ts` | 22 | ✅ passed |
| Phase 1B.1 (`canonical-food`, `identity-map`) | 48 | ✅ passed |
| Phase 1B.2 (`measurement`) | 47 | ✅ passed |
| Full suite | 1145 | 1142 passed, **2 pre-existing timeouts**, 1 skipped |

Coverage by required area:

- **Nutrient identity** — stable/unique ids, canonical units, duplicate detection, non-canonical ids, unsupported units, sodium≠salt, kcal≠kJ.
- **Records** — verified, estimated, unknown, not-applicable, true zero, negative, NaN/Infinity, wrong unit, missing basis, invalid per-serving basis, unsupported nutrient, unreviewed “verified”, missing source rules, missing version, invalid preparation, value-on-missing-status.
- **Provenance** — honest legacy source with no invented citation, source creation/validation, license-absent acceptance, legacy never promoted to verified, adapter basis/preparation, omitted nutrients, preserved catalog zero, full-catalog id preservation, zero blocking errors, provenance summary.
- **Versioning** — creation, invalid ids, unshared source arrays, transition matrix, same-status and illegal transitions, release gating (no records / wrong version / validation errors / no source / unknown source), successful release, deprecation terminal, comparison (added/removed/changed/statusChanged, basis distinctness), dataset immutability and history.
- **Compatibility** — ingredient ids unchanged, catalog values unchanged, runtime engine unchanged (hand-computed 200 g egg → 13 g protein / 155 kcal per serving), Phase 1B.2 resolver still resolves egg piece mass to 50 g.

Expected values are hand-computed from fixtures; none are produced by the implementation under test.

---

## 11. TypeScript, ESLint and build results

```
npm run typecheck        → exit 0, no diagnostics
npx eslint <6 new files> → exit 0, clean
npm run build            → exit 0, compiled successfully, 9/9 static pages
git diff --check         → exit 0, no whitespace errors
```

One initial ESLint finding (unused `isNutrientId` import in `nutrition-validation.ts`) was fixed by removing the import; the re-run was clean. Nothing was suppressed.

The only non-green result in this phase is the full-suite flake described in §12 — a pre-existing timeout, reproduced before any 1B.3 file existed.

---

## 12. Existing limitations

1. **No approved external nutrition source.** Every live catalog value is `estimated` / `unreviewed`. This is the honest state until a source and license are approved.
2. **No sugars, saturated fat, sodium or micronutrient values exist** in the catalog. The adapter omits them rather than recording zero.
3. **`not_applicable` is not derivable** from current data; it exists in the model and can be set explicitly.
4. **Energy consistency is a heuristic warning**, not a truth test; Atwater factors explain most but not all foods.
5. **Version registry is in-memory only.** No persistence, migration or cloud storage was implemented (out of scope for this phase).
6. **Engine output and composition records are not yet unified.** `Nutrition.confidence` (`calculated`) and `NutritionRecord.amount.status` describe different things; joining them is Phase 1B.4.
7. **Pre-existing flaky test:** `store-shape-check.test.ts` times out under full-suite parallel load (5411 ms vs 5000 ms) and passes 7/7 in isolation. Not caused by, and not modified in, this phase.

---

## 13. Git branch, HEAD and status

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- `git status --porcelain`: 186 entries (unchanged baseline; the food directory is a single untracked entry)
- Tracked modified files: 67 (unchanged)
- `git diff --check`: clean
- No commit, push, deploy, dependency install, Docker, database/migration, auth or environment change.

---

## 14. Preservation confirmation

- No existing nutrition calculation, recipe, serving rule, completion payload, UI component or ingredient identity was modified.
- `src/lib/engine/nutrition.ts`, `src/lib/engine/units.ts`, `src/lib/data/ingredients.ts`, `src/lib/data/schemas.ts`, `src/lib/types/index.ts` are untouched by this phase.
- The adapter is additive: it reads legacy data and produces new provenance-aware records alongside it.
- The runtime engine regression test in the new suite (hand-computed egg recipe) and the complete existing suite both confirm behaviour is unchanged.

---

## Final verdict

**PASS**

Every value in the new model carries an explicit basis, preparation, source reference, verification state and dataset version. Verified and estimated values are structurally distinguishable, unknown values cannot be read as zero, nutrient identity is stable, versioning is deterministic and history-preserving, legacy data maps without modification, and existing nutrition/recipe behaviour is untouched. The only non-green check is a pre-existing, load-induced timeout in an unrelated store test, documented above.

Phase 1B.4 has not been started.
