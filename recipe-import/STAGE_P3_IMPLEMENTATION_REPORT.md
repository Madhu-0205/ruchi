# STAGE P3 — IMPLEMENTATION REPORT

Date: 2026-12-24
Branch: `main`
HEAD: `1e49ff3` (baseline reported as `1e49ff36`; short hash from `git rev-parse --short HEAD` is `1e49ff3`)
Status: **Stage P3 implementation complete; awaiting owner review. Not accepted as a complete expansion.
Stage P4 images and Stage P5 final verification are NOT done. Stage D.3 remains unaccepted.**

## 1. Baseline verification and preservation

Baseline verified before editing: 210 recipes, 144 canonical ingredients, 210 registered recipe images,
212 WebP files in `public/food/` (including two pre-existing unreferenced files), 1,712 passing tests and
1 skipped live smoke test.

Actual state after Stage P3:

| Check | Actual |
|---|---|
| Recipes (`RECIPE_COUNT` / `RECIPES.length`) | **230** |
| Canonical ingredients (`INGREDIENTS.length`) | **162** |
| New recipes | **20** (`RECIPES_M`) |
| New canonical ingredients | **18**, all used |
| Recipe image manifest entries | **210** (unchanged) |
| WebP files in `public/food/` | **212** (unchanged) |
| New image assets generated or registered | **0** |
| Stage D.3 | **unaccepted / unchanged** |
| Legacy 57-record nutrition correction register | **unchanged** |
| Resets / stashes / cleans / commits / pushes / deploys / dependency installs / migrations / env changes | **none** |

All pre-existing modified/untracked files were preserved. `git status --short` after work shows only the
expected Stage P3 source/test changes plus the existing untracked `recipe-import/` documents.

## 2. Files changed

| File | Change |
|---|---|
| `src/lib/data/ingredients.ts` | Appended 18 canonical ingredients after the legacy 144; no existing record overwritten. `egg-white` stores g only (no piece-mass conversion); `salmon` cost estimate set to ₹170/100 g (P2 proposal was ₹180/100 g) to keep the 120 g serving within the existing per-serving cost ceiling (₹214 vs ₹226). |
| `src/lib/food/allergens.ts` | Appended 18 allergen profiles, including fail-closed `unknownFor` sets for label-dependent composites. Existing profiles unchanged. |
| `src/lib/data/diet.ts` | Added `chicken-mince` and `salmon` to `MEAT_INGREDIENTS`. |
| `src/lib/data/recipes-m.ts` | **New file:** 20 recipes (#21–#40) with approved defaults, lines, yields, meal roles, safety/timing text and `testStatus: "estimated"`. |
| `src/lib/data/recipes.ts` | Imports `RECIPES_M` and appends `finalizeImported(validate(RECIPES_M))` after `RECIPES_L`; high-protein tag now uses unrounded `proteinForEligibility`. |
| `src/lib/data/schemas.ts` | Raised `timeMin` and `restMin` maxima from 120 to 240 only. No other schema change, no migration. |
| `src/lib/engine/nutrition.ts` | Added exported `proteinForEligibility(recipe, servings, options?)` using unrounded line protein; `available` only when every line resolves. Existing engine calculations unchanged. |
| `src/lib/engine/search.ts` | Protein discovery credit now uses unrounded `proteinForEligibility` and the unchanged 15 g discovery threshold; removed now-unused import. Exported `proteinSearchCredit` retained for existing tests. |
| `src/lib/data/taxonomy.ts` | High Protein shelf membership now uses unrounded eligibility at the unchanged 20 g threshold. Sort/display helpers unchanged. |
| `src/lib/engine/match.ts` | “Why this one?” protein reason thresholds use unrounded eligibility; displayed gram value still comes from rounded engine output. |
| `src/lib/data/__tests__/stage-d.test.ts` | Updated hardcoded counts 210 → 230 and 144 → 162 (existing assertions preserved). |
| `src/lib/data/__tests__/dataset.test.ts` | High-protein tag assertion now uses unrounded eligibility (matches new owner condition). |
| `src/lib/data/__tests__/diet.test.ts` | Meat-id test sets now include `chicken-mince` and `salmon` (existing diet assertions preserved). |
| `src/lib/food/__tests__/measurement-evidence.test.ts` | Updated migration-plan recipe counts 210 → 230 (assertions preserved). |
| `src/lib/data/__tests__/stage-p3.test.ts` | **New file:** 20 focused Stage P3 tests. |

## 3. Implemented recipe conditions

- **18 single-serving recipes** (#22–#39) and **2 two-serving batches** (#21 four cups / two per serving;
  #40 four balls / two per serving). All lines use grams or ml; no cup/tbsp recipe lines.
- **#21 Meaty Egg Cups:** chicken mince is the default; ham/chicken sausage are absent. Spinach 20 g and
  capsicum 20 g are explicit estimates. Step 1 cooks the 60 g mince to **74°C** and cools it before filling the
  cups; bake checks egg **71°C** and chicken **74°C**. Four cups per batch / two per serving is documented as
  estimated, not measured.
- **#35 Soya Pav Bhaji:** keeps **30 g uncooked soya chunks** and **50 g whole-wheat bread** (two small pav).
  Total estimated protein is **30.03 g** per serving (soya alone 15.60 g). The source's 18 g is not used and
  no text claims 30 g dry soya has 30 g protein. Ingredient breakdown is in
  `STAGE_P3_NUTRITION_AND_SERVING_VERIFICATION.md`.
- **#36 Chickpea Masala Rice:** **80 g cooked rice + 82 g boiled chickpeas** (no dry/soaked rice mixed in),
  with cooked-rice cooling/refrigeration/reheating guidance (cool within 1 hour, refrigerate within 2 hours,
  never above 2 hours at room temperature, reheat to 74°C once).
- **#40 Peanut Butter & Chocolate Chip Energy Balls:** renamed, **no whey** in default recipe or nutrition,
  four balls / two per serving, **20 minutes refrigeration**, optional whey only in `beginnerTips` with the
  statement that nutrition and allergens will differ. No high-protein tag.
- **#39 Chocolate Chia Seed Pudding:** `timeMin: 130`, `prepMin: 5`, `cookMin: 0`, `restMin: 125`
  (at least 2 hours chilling). Not tagged quick; not eligible in meal/dinner context.
- **#34 Soya Potato Patties:** unrounded protein **19.66 g** (< 20 g), rounded display 20 g, **no high-protein
  tag** and excluded from the High Protein shelf.
- **#38 High-Protein Chocolate Porridge:** milk + 30 g whey default; unrounded protein 36.15 g; tag supported
  by calculated food composition, not by the title.
- **#28 Easy Garlic Chilli Chicken:** chicken is cooked to **74°C before sauces are added**;
  browning is explicitly not a doneness test.
- **#33 Fried Salmon With Potato Salad:** salmon centre **63°C**; potato salad is prepared before raw fish is
  handled and kept separate; mustard/fish/milk allergens covered.
- **#32 Peanut Dhaniya Anda Masala:** eggs boiled **10–12 minutes** (fully set, above 71°C), no soft-boiled eggs.

## 4. Protein policy reconciliation (summary)

Actual source thresholds found: `search.ts` `proteinSearchCredit` = **15 g** (protein discovery credit);
`recipes.ts` `finalizeImported` high-protein tag = **20 g**; `taxonomy.ts` High Protein shelf = **20 g**;
`match.ts` “why” reasons = **20 g**. Threshold values were **not changed**. Eligibility now uses unrounded
protein across tag, shelf, search credit and match reasons; values are rounded only for display. Unavailable or
partially resolved protein gets no credit/tag/shelf eligibility. Title text is never used.

New recipes qualifying for the internal high-protein tag: **14** (#22–#31, #33, #35, #37, #38).
Not qualifying: **6** (#21 15.75 g, #32 17.61 g, #34 19.66 g, #36 12.51 g, #39 10.13 g, #40 4.56 g).

## 5. Verification commands run

| Command | Result |
|---|---|
| `npm run -s typecheck` | exit 0 |
| `npm run -s lint` | exit 0 (`No ESLint warnings or errors`) |
| `npx vitest run` | exit 0; **118 test files passed, 1 skipped (119)**; **1,732 tests passed, 1 skipped (1,733)** |
| `npm run -s build` | exit 0; Next.js production build compiled successfully |

Existing assertions were preserved; the only edits to existing tests were count/list updates required by the
new approved records and the unrounded protein rule. Details are in `STAGE_P3_REGRESSION_REPORT.md`.

## 6. Remaining blockers, unresolved decisions and limitations

1. **Stage P4 images:** 0 of the 20 required WebP images are generated or registered. Manifest remains 210,
   WebP files remain 212. This is a temporary image-coverage gap; recipes use the existing text-led fallback.
2. **Product labels not supplied:** 8 provisional ingredient profiles (`italian-herb-mix`, `chilli-sauce`,
   `whole-wheat-noodles`, `mustard-sauce`, `pav-bhaji-masala`, `tandoori-masala`, `whey-protein`,
   `dark-chocolate-chips`) remain estimates with fail-closed allergen unknowns until labels are recorded.
3. **USDA FDC IDs/source versions:** the 10 USDA-backed records use named food descriptions and per-100 g
   values, but no FDC database ID or dataset version is recorded in the P1/P2 source registers. Exact FDC
   reference/version verification is **NOT VERIFIED** (no IDs invented).
4. **Physical cooking and real authenticated AI verification:** no physical cooking test, no real Gemini
   authenticated run and no image review was performed. All recipes remain `testStatus: "estimated"`.
5. **UI visual check:** existing screens were not redesigned; automated data/policy checks pass. Visual
   confirmation of recipe cards/detail/cooking screens for the 20 new recipes was **not performed**.
6. **Stage D.3:** still unaccepted; owner-dependent requirements remain open.
7. **Final acceptance:** full expansion is not accepted until Stage P4 images and Stage P5 final verification
   complete. No deploy was performed.

**STOP after Stage P3. Await owner review.**
