# RUCHI — Stage D.2 Regression Report

Date: 2026-12-23
Status: **PASS for all automated checks executed. One live smoke test skipped as before. Evidence-only checks (nutrition verification, live authenticated journey) are reported separately.**

## 1. Commands and results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **PASS** (exit 0, no errors) |
| ESLint | `npm run lint` (`next lint`) | **PASS** (exit 0, `✔ No ESLint warnings or errors`) |
| Focused Stage D / recipe / nutrition / measurement / allergy / diet / recommendation / serving / grocery / manifest tests | `npx vitest run <33 named files>` | **PASS** — 33 files passed, **618 tests passed**, 0 failed |
| Full automated regression suite | `npx vitest run` | **PASS** — **117 test files passed, 1 skipped (118)**; **1,712 tests passed, 1 skipped (1,713)**; exit 0 |
| Production build | `npm run build` (Next.js 15.5.28) | **PASS** — compiled, static pages generated 11/11, exit 0 |
| Dev server readiness | `npm run dev -- -p 3100`, `curl http://127.0.0.1:3100/` | **PASS** — `Ready in 1599ms`, `GET / 200` |
| New image HTTP serving | curl all 37 `/food/<id>.webp` | **PASS** — 37/37 `200 image/webp` |
| Browser image rendering | Chromium evaluate on http://127.0.0.1:3100 | **PASS** — 37/37 loaded, `naturalWidth=1184`, `naturalHeight=880`, 0 failed |
| Image manifest/file verification | production `RECIPES_L` + `RECIPE_IMAGE_MANIFEST` + PIL decode | **PASS** — 210 manifest, 37/37 new files, 0 missing, 0 duplicate hashes, 0 bad dims |

Full suite summary lines:

```
Test Files  117 passed | 1 skipped (118)
     Tests  1712 passed | 1 skipped (1713)
```

The skipped test is the existing `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 skipped), matching the Stage D.1 baseline count (1,712 passed, 1 skipped live smoke). Test counts were not reduced and no existing assertion was weakened; `src/lib/data/__tests__/stage-d.test.ts` now has additional restored-ingredient and absence assertions (still 8 tests).

Focused suite file list (33 files):

- Stage D / recipe data: `stage-d.test.ts`, `recipe-consistency.test.ts`, `dataset.test.ts`, `one-pan-kitchen.test.ts`, `real-data.test.ts`
- Canonical/recipe source: `canonical-food.test.ts`
- Nutrition/measurement: `measurement.test.ts`, `measurement-evidence.test.ts`, `units.test.ts`, `nutrition-availability.test.ts`, `nutrition-legacy-boundary.test.ts`, `nutrition-reference.test.ts`, `nutrition.test.ts`, `phase1a-nutrition.test.ts`, `nutrition-records.test.ts`, `nutrition-integration.test.ts`, `nutrition-display.test.ts`, `nutrition-versioning.test.ts`
- Allergy/diet: `allergen-policy.test.ts`, `allergy-confirmation.test.ts`, `allergy-preferences.test.ts`, `diet.test.ts`, `m0-safety.test.ts`
- Recommendation/meal-role/product: `match.test.ts`, `match-product-flow.test.ts`, `match-grounding.test.ts`, `match-substitutions.test.ts`, `core-experience.test.ts`
- Serving/grocery: `serving-text-visible.test.ts`, `household.test.ts`, `conversion-evidence.test.ts`, `confirmed-total.test.ts`, `planner.test.ts`

## 2. Production build route summary

Build succeeded with static/dynamic routes including `/`, `/cookbook`, `/privacy`, `/sso-callback` and API routes. Middleware 55.8 kB. No build warnings other than the standard Node experimental warning seen during dev startup.

## 3. Data and logic verification executed in D.2

### 3.1 Recipe authenticity and tests
- Expanded `stage-d.test.ts` required pairs (source-restored items and method assertions); 8 tests passed.
- `recipe-consistency.test.ts` 6 tests passed; full suite passed.
- No pre-expansion recipe file was edited; only `recipes-l.ts` (37-recipe expansion), `stage-d.test.ts`, `image-manifest.ts` and `public/food/` assets changed in D.2.

### 3.2 Recommendation quality (production engine calls)

Full-inventory results (all 8 representative combinations; first line = missing primary ingredient removed, second = complete set):

| Representative combo | Result |
|---|---|
| Potato, onion, tomato, green chilli | `aloo-curry` CAN_COOK_NOW; with cream/corn-flour/coriander added, `aloo-tikka-masala` CAN_COOK_NOW at #2 and recommended; without potato it drops to ONE_OR_FEW_AWAY and is not recommended |
| Paneer, onion, capsicum | No ready recipe with only these (kadai paneer needs tomato). With tomato, besan, curd, green chilli, coriander added, `amritsari-paneer-bhurji` CAN_COOK_NOW at **#1** and recommended; without paneer → ONE_OR_FEW_AWAY, not recommended |
| Moong dal, paneer, vegetables | `matar-paneer`, `pesarattu`, `paneer-masala` ready; `paneer-stuffed-moong-dal-chilla` ONE_OR_FEW_AWAY missing only coriander leaves in the tested set (so not claimed ready); without moong dal it is not ready |
| Rice, soya chunks, onion, tomato | `soya-chunks-curry` CAN_COOK_NOW; with peas, bay leaf, cloves, coriander added, `soya-chunk-pulao` CAN_COOK_NOW at #2 and recommended; without rice → ONE_OR_FEW_AWAY, not recommended |
| Brinjal, peanuts, spices | `bharli-vangi` CAN_COOK_NOW at **#1** and recommended (with `baingan-bharta`); without brinjal → ONE_OR_FEW_AWAY, not recommended |
| Banana, oats, milk | `banana-oats-smoothie` ready; `banana-oat-pancakes` ONE_OR_FEW_AWAY missing baking powder + cinnamon (not claimed ready); with both added → CAN_COOK_NOW #2 and recommended; without banana → not ready |
| Sweet corn, potato, paneer | No matches in default meal context (snack role excluded; many recipe cores missing). With full corn-tikki ingredients in snack context, `corn-cheese-tikki` CAN_COOK_NOW #2 and recommended; without sweet corn → ONE_OR_FEW_AWAY, not recommended |
| Green chilli, garlic, peanuts | In meal context thecha excluded; no ready meal. In condiment context with hing, dry red chilli, coriander, lemon → `maharashtrian-thecha` CAN_COOK_NOW #1 and recommended; without green chilli → not ready |

Role/context checks (production `mealRoleAllowsContext`):

- `maharashtrian-thecha`: meal false, condiment true.
- `instant-sambhar-premix`: meal false, premix true.
- `instant-amla-candy`: meal false, snack true.
- `shahi-tukda-rolls`: meal false, dessert true.
- `badam-milk`: meal false, beverage true.
- `dahi-tadka`: meal false, side true; `quick-homemade-kimchi` side true; side is not a primary meal role.
- Context small-role scan: meal/breakfast/lunch/dinner include no small-role-only recipes; snack includes corn tikki, energy balls, crispy corn chaat, matki usal, poha cutlets, masala peanuts, poha chivda, kala chana chaat; beverage includes badam milk; side includes dahi tadka; condiment includes thecha and both chutneys.

Allergy and diet hard exclusions (with full ingredient inventory, `confirmed_selection` / `confirmed_none`):

- Milk allergy: new recipes containing paneer/curd/ghee/milk excluded (`amritsari-paneer-bhurji`, `dahi-tadka`, `badam-milk`, dhokla, masala-makhana); allowed 64.
- Peanut allergy: `choco-nut-energy-balls`, `masala-peanuts`, `bharli-vangi`, poha cutlets etc. excluded; peanut-containing and generic-oil recipes fail closed; allowed 41.
- Tree nut allergy: `badam-milk`, `choco-nut-energy-balls`, `bharli-vangi` (coconut) excluded; allowed 116.
- Wheat allergy: hing-containing recipes fail closed (`dahi-tadka`, dhokla), gode masala in `bharli-vangi`, breadcrumbs in poha cutlets; allowed 93.
- Sesame allergy: `bharli-vangi`, dhokla, flaxseed chutney (sesame), etc. excluded; allowed 45.
- Soy allergy: `soya-chunk-pulao` excluded; allowed 120.
- `needs_review` status: all sampled recipes denied (`allowed:false`) — fail-closed intact.
- Diet: vegetarian allows no non-veg/egg; eggetarian allows egg fried rice and not meat; non-vegetarian allows all sampled. Production policy and tests pass.

Note: earlier D.1/D.2 draft script used an invalid status value (`"confirmed"`) and returned zero allowed recipes; corrected to `confirmed_none` / `confirmed_selection` per `AllergyPreferenceStatus` for the results above. No production code was changed by that script.

### 3.3 Image verification

See `STAGE_D2_IMAGE_COMPLETION_REGISTER.md` for the full 37-row register. Summary: 210 manifest entries, 210 registered files present, 0 missing, 37/37 new images 1184×880 WebP, 0 duplicate hashes, 37/37 browser-loaded, contact sheet created.

### 3.4 Checks not run / limits

- Authenticated live journey (sign-in + allergy review + real photos + Gemini) **NOT VERIFIED** — requires owner interaction; see `STAGE_D2_LIVE_USER_JOURNEY.md`.
- USDA FDC DEMO_KEY queries hit rate limit after ~10 queries; only unambiguous matches were compared and no ambiguous matches were cited; no paid source or repeated retry was used.
- No deploy, commit, push, migration, dependency install or environment change was performed.
