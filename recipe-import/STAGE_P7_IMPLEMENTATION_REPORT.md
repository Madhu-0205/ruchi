# STAGE P7 — IMPLEMENTATION REPORT

Date: 2026-12-29
Scope: conditional implementation of the protein collection using the existing RUCHI architecture. No image was generated or registered. No recipe was activated in the live catalog. No commit, push, deploy, dependency install, environment change or database migration was performed.

## 1. Baseline verified

| Item | Observed value |
|---|---|
| Branch / HEAD | `main` / `c9f0a0c` |
| Working tree before P7 | only untracked source, nine P6 reports and nine P6.1 reports |
| Active recipes | 230 (`RECIPES.length` = `RECIPE_COUNT`) |
| Canonical ingredients | 162 before change; preserved |
| Image manifest / WebP files | 230 entries / 232 files |
| Baseline tests | 1797 passed, 1 skipped (126 files passed, 1 skipped) |
| Baseline typecheck / lint | exit 0 / exit 0 |
| Source document | `recipe-import/protein-collection-35.md`, 18,403 bytes, sha256 `7aadb5b6318c3731ce29fafc219059492b223ec693d7935a541e8813425b5ca1`; unchanged |

Documents read: source collection, all nine P6 reports, all nine P6.1 reports, and the actual cooking-first, schema, nutrition, allergen, diet, matching and navigation code.

## 2. Changes made

| File | Change |
|---|---|
| `src/lib/data/ingredients.ts` | Appended 22 conditionally approved identities after the 162 existing entries (catalog now 184). Added `fennel powder` alias to `fennel-seeds`; added `korralu` alias to `foxtail-millet`; removed `mozzarella` from existing `cheese` aliases. No existing nutrition value changed. No pantry addition. |
| `src/lib/food/allergens.ts` | Added explicit profiles for all 22 new identities, including fail-closed `unknownFor` for composite blends and flatbreads. Existing rules unchanged. |
| `src/lib/data/diet.ts` | Added `tilapia` to `MEAT_INGREDIENTS`; existing meat/seafood set preserved. |
| `src/lib/types/index.ts` | Added `blender` to `Equipment`. |
| `src/lib/data/schemas.ts` | Raised `timeMin` and `restMin` maximum from 240 to 720; added `blender` to equipment enum. Quick threshold remains `timeMin <= 20`. |
| `src/lib/data/recipes.ts` | Exported `prepareImportedRecipes()` (same validate + finalize path) for staged data; active `RECIPES` unchanged at 230. |
| `src/lib/data/recipes-p7-staged.ts` | New staged data: 35 prepared recipes, validated/finalized with the existing engine. Not in `RECIPES`, no manifest entries, no WebP files. |
| `src/lib/engine/match.ts` | Added optional `recipes` pool to the existing matcher for staged verification. Default remains active `RECIPES`; no second matching engine. |
| `src/lib/cooking/readiness.ts` | Fixed instruction adapter word-boundary regex so ingredient names ending in punctuation (for example `Chicken mince (ground chicken)`) are replaced in full when a replacement is selected. |
| `src/components/ThaliHero.tsx` | Uses stored `prepMin`/`cookMin` when present instead of deriving from `timeMin`; removes wrong derived prep/cook for long-rest recipes. |
| `src/lib/data/__tests__/stage-p3.test.ts`, `stage-d.test.ts` | Updated ingredient count assertions from 162 to 184; kept P3 slice check as `slice(144, 162)`. No assertion weakened. |
| `src/lib/data/__tests__/stage-p7.test.ts` | New focused Stage P7 test file (24 tests). |

## 3. Prepared versus active counts

| Measure | Active now | Prepared / staged now | Potential after P8 activation |
|---|---|---|---|
| Recipes | **230** | **35** | **265** (230 + 35) |
| Canonical ingredients | **184** (162 preserved + 22 added) | used by staged recipes | 184 |
| Manifest entries | **230** (unchanged) | **0** staged entries | 265 after images |
| WebP files in `public/food/` | **232** (unchanged) | **0** new files | 267 after images |
| Quick-eligible staged recipes | — | 24 of 35 (derived, `timeMin <= 20`) | 24 |
| High-protein-eligible staged recipes | — | 29 of 35 (unrounded >= 20 g) | 29 |

No count was forced. All 35 prepared recipes pass the deterministic checks, including #8 under the owner-approved dry-soya implementation default.

## 4. Owner decision implementation summary

- **Decision A (#8):** implemented as **30 g dry soya granules, soaked and squeezed** before cooking. This is recorded as an owner-selected implementation default, not a verified reading of the author's intention. Source file remains verbatim. #8 recalculates to 362 kcal / 23.79 g protein / 49 g carbs / 8.1 g fat / 11.6 g fibre. It uses existing new dry `soya-granules`; no extra identity was needed and no hydration ratio was invented.
- **Decision B (timing):** schema accepts up to 720 minutes. #31 remains 5 prep + 0 cook + 480 refrigeration = **485 minutes**, not quick, no time scaling with servings, and no double count. No database migration is needed: recipe time is static TypeScript and no DB row or constraint stores it.
- **Decision C (equipment):** `blender` added to `Equipment` and schema. #32 has `equipment: ["blender"]`; equipment is not silently assumed and UI text renders it as "blender". Existing equipment values preserved.
- **Decision D (nutrition):** new profiles use documented references or provisional estimates only. Existing ingredient nutrition was not overwritten. No FDC ID, source version or label was invented. All nutrient availability remains estimated/complete for resolved lines. Label/reference gaps remain listed in the canonical evidence and final acceptance.
- **Decision E (substitutions):** **24 of 25** proposed swaps are implemented. One swap (`garam-masala` → `pav-bhaji-masala` in #1) is unsupported by the actual active cooking-plan model because `garam-masala` is an assumed-pantry item, and readiness never offers or accepts a replacement for assumed-pantry items. It was not forced. Details are in `STAGE_P7_SUBSTITUTION_VERIFICATION.md`.

## 5. Integration blockers and conditions

1. **P8 image and activation gate:** active recipes remain 230 because no images exist for the 35 staged recipes. `stage-p4` still requires a manifest entry and real WebP for every active recipe. Do not activate without the coordinated P8 image/manifest work.
2. **Unsupported swap:** #1 garam masala → pav bhaji masala is not implemented; the recipe keeps garam masala as its required/default spice.
3. **Label/reference gaps:** provisional profiles need labels/references before being called verified. Whey product label and actual scoop weight remain required; #9/#10/#18 composite labels matter for allergen safety.
4. **Display:** stored prep/cook is now used by `ThaliHero`. Other screens still show raw minutes (for example 485 min); this is honest but formatting to "8 h 5 min" remains a P8 UI consideration.
5. **Known existing limitation:** Kitchen tracks presence, not quantity. No quantity comparison was invented.
6. **No physical or external verification:** no physical cooking, authenticated session, Gemini call, image generation or deployment was performed.

## 6. Checks observed

| Check | Result |
|---|---|
| Focused P7 tests | 24 passed (exit 0) |
| Full test suite | 1821 passed, 1 skipped; 127 files passed, 1 skipped; exit 0 |
| TypeScript `npx tsc --noEmit` | exit 0 |
| ESLint `npm run lint` | exit 0, no warnings or errors |
| Production build `npm run build` | exit 0, compiled successfully |
| Active catalog / image integrity | active 230 recipes, 230 manifest entries, 232 WebP files preserved |

Full details are in `STAGE_P7_REGRESSION_REPORT.md` and `STAGE_P7_FINAL_ACCEPTANCE.md`.
