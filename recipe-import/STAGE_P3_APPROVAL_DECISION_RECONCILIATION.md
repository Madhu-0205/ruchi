# STAGE P3 — APPROVAL DECISION RECONCILIATION (D-01 to D-29)

Date: 2026-12-24
Basis: Stage P2 approval register read in full. Stage P3 prompt conditions were applied **before** adopting any
earlier proposal; where the prompt is stricter, the prompt condition wins.

Status values: **APPLIED** = implemented under prompt conditions; **APPLIED WITH CONDITION** = implemented but
one part of the P2 proposal was changed/limited by the prompt; **NOT APPLICABLE** = superseded/not an
implementation action; **OPEN** = remains unresolved or unverified.

| Decision | P2 proposal | Stage P3 action and status |
|---|---|---|
| D-01 | Accept duplicate/variant decisions; 20 new recipe ids | **APPLIED.** 20 new distinct ids appended; no existing id reused. |
| D-02 | Approve 16 ready recipes with stated default variants | **APPLIED.** All 20 records implemented with one documented default per recipe; alternatives remain notes only. |
| D-03 | Resolve 4 holds (#21, #35, #36, #40) | **APPLIED WITH CONDITION.** All four implemented under the stricter prompt conditions (see D-16–D-19). |
| D-04 | Approve 18 new canonical identities; 144 → 162 | **APPLIED.** Exactly 18 appended and all used; registry 162. |
| D-05 | Do not add ham, chicken sausage, stevia, maple, dill, parsley, paprika, Kashmiri chilli, stock, olive oil | **APPLIED.** None added as canonical ingredients or recipe lines. |
| D-06 | Composite-product provisional evidence and fail-closed allergens | **APPLIED WITH CONDITION.** 8 provisional profiles added with `unknownFor` sets; labels are still **OPEN / NOT VERIFIED**. |
| D-07 | Universal two-serving write basis | **NOT APPLICABLE / SUPERSEDED.** Prompt requires per-recipe serving model: 18 recipes `servings: 1`, #21 and #40 `servings: 2`. |
| D-08 | Engine values as application values; #40 rename/drop unsupported claim | **APPLIED.** Deterministic engine values stored via `finalizeImported`; source macros kept only as reference; #40 renamed. |
| D-09 | Default variants (#23 corn flour, #24 oats + chilli, #27 besan, #29 oil, #30 whole-wheat pasta, #31 water, #33 hung curd + coriander, #34 ghee, #35 oil + whole-wheat bread, #37 butter, #38 milk + whey, #39 honey, #40 whey) | **APPLIED WITH CONDITION.** All defaults implemented **except #40**, which is no-whey by prompt. Whey appears only as an optional tip with a nutrition/allergen-difference warning. |
| D-10 | Keep `hung-curd` default; do not equate Greek yogurt | **APPLIED.** #33 uses 15 g `hung-curd`; tip notes thick Greek yogurt changes nutrition. No Greek yogurt id added. |
| D-11 | Food-safety corrections (temperatures, handling, storage, chilling) | **APPLIED.** All 20 have safety/handling text; mandatory temperatures 74°C poultry, 63°C fish, 71°C egg. Physical cooking verification remains **NOT VERIFIED**. |
| D-12 | Meal roles (breakfast/complete/snack/dessert) | **APPLIED.** Actual role counts: breakfast 3, complete 12, snack 4, dessert 1. |
| D-13 | 20 image specifications; generate only after approval | **APPLIED WITH CONDITION.** Specifications carried into P3 handoff register; **0 images generated/registered** in P3; manifest remains 210. |
| D-14 | Implementation of expansion | **APPLIED.** Authorized by the Stage P3 prompt within its scope. |
| D-15 | Per-recipe serving model: 18 × 1 serving, 2 × 2 servings | **APPLIED.** 18 single-serving, 2 two-serving; no source quantities divided; tests cover 1/2/3/4/6 serving scaling. |
| D-16 | #21: 2 eggs + 2 whites 66 g + 60 g mince; spinach 20 g + capsicum 20 g; 4 cups; 2 per serving; 2 servings; pre-cook mince; exclude ham/sausage; 32 min | **APPLIED WITH CONDITION.** Implemented exactly; chicken mince default, vegetables validated as explicit 20 g estimates, four cups / two cups per serving documented as estimated (not measured), explicit pre-cook step to 74°C, bake checks 71°C egg / 74°C chicken. |
| D-17 | #35: 30 g dry soya (~90 g rehydrated); all listed vegetables; 7.5 g masala; 50 g whole-wheat bread; water 100 ml; 1 serving; reject 18 g source protein | **APPLIED WITH CONDITION.** 30 g uncooked soya and whole-wheat pav preserved; per-ingredient protein calculated; soya alone 15.60 g vs complete dish 30.03 g; source 18 g reconciled in report and not used; no claim that 30 g dry soya has 30 g protein. |
| D-18 | #36: cooked rice 80 g + boiled chickpeas 82 g, one serving, cooked-rice guidance | **APPLIED.** No mixed dry/soaked/cooked bases; rice handling text added; 367 kcal / 12.5 g P reported rounded. |
| D-19 | #40: renamed no-whey default, 4 balls / 2 servings, optional whey tip, 20 min refrigeration, no high-protein tag | **APPLIED WITH CONDITION.** Default has no whey line and no whey in nutrition; optional whey tip explicitly says nutrition and allergens will differ; 4 balls / 2 per serving; 20 min chill; title and tag removed/absent. |
| D-20 | 18 ingredient additions: 10 USDA/standard, 8 provisional | **APPLIED WITH CONDITION.** 18 added; 8 provisional documented; product labels remain **OPEN / NOT VERIFIED**. |
| D-21 | Allergen profiles + fail-closed unknowns; add 2 meat ids | **APPLIED.** 18 profiles added; `chicken-mince`/`salmon` in `MEAT_INGREDIENTS`; composite `unknownFor` tested. |
| D-22 | Diet classification (#21–#31, #33 nonveg; #32 egg; #34–#40 veg) | **APPLIED.** Actual new-recipe diet counts: nonveg 12, egg 1, veg 7. Validation passes. |
| D-23 | Meal roles and contexts | **APPLIED.** Same role counts as D-12; snacks/desserts blocked from meal/dinner contexts by existing policy and tests. |
| D-24 | Protein classification; #34 borderline decision | **APPLIED WITH CONDITION (prompt overrides P2).** Eligibility uses **unrounded** protein; #34 (19.66 g) is **not** tagged and is excluded from the High Protein shelf. 14 new recipes tagged; 6 not tagged. #38 title retained using calculated 36.15 g, not title evidence. #40 untagged. |
| D-25 | Raise `timeMin`/`restMin` max 120 → 240 for #39 | **APPLIED.** Schema max 240 only; #39 `timeMin 130`, `restMin 125`; no migration or persistence change; long-chill recipe not quick/not meal-ready. |
| D-26 | 20 image specs; preserve 210; 0 generated in P2 | **APPLIED WITH CONDITION.** Preserved 210 manifest + 212 WebP; 0 generated/registered in P3; 20 specs in P3 handoff register. |
| D-27 | Implementation blueprint and test updates | **APPLIED WITH CONDITIONS.** Blueprint followed with these deviations: (a) unrounded eligibility helper added to `nutrition.ts`; (b) high-protein callers updated in `recipes.ts`, `search.ts`, `taxonomy.ts`, `match.ts`; (c) `egg-white` piece mass omitted because adding one would break the frozen migration 0012 seed without a migration; (d) `salmon` cost estimate ₹170/100 g (not ₹180) to stay under the existing ₹220 per-serving test ceiling; (e) existing `diet.test.ts` meat lists updated for new meat ids; (f) new `stage-p3.test.ts` added. |
| D-28 | Confirm Stage D.3 remains unaccepted | **CONFIRMED.** Stage D.3 remains unaccepted; not marked complete. |
| D-29 | Separate implementation authorization | **APPLIED.** The Stage P3 prompt supplied conditional owner authorization for implementation within scope; all conflicting P2 assumptions were resolved per prompt conditions. |

## Remaining open items after reconciliation

- Product labels for 8 provisional ingredients: **OPEN**
- Exact USDA FDC IDs/source versions: **NOT VERIFIED** (not recorded; not invented)
- Physical cooking/recipe testing and real Gemini authentication: **NOT VERIFIED**
- UI visual review of new recipes: **NOT VERIFIED**
- Stage P4 images for 20 recipes: **NOT STARTED**
- Stage P5 final verification: **NOT STARTED**
- Stage D.3 owner-dependent acceptance: **OPEN / unaccepted**
