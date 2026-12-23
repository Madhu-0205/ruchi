# RUCHI — Stage D.3 Recipe Corrections

Date: 2026-12-23
Recipes changed: `bharli-vangi`, `flaxseed-garlic-chutney` only
File changed: `src/lib/data/recipes-l.ts` (plus targeted assertions in `src/lib/data/__tests__/stage-d.test.ts`)

## 1. Source verification limitation

The raw original recipe documents for Stage AB #27 (`bharli-vangi`) and #33 (`flaxseed-garlic-chutney`) were **not found in the repository or the imported conversation attachments**. This phase therefore verified the corrections against:

- the Stage A/B validation extract (ingredient additions for #27 and #33),
- the Stage C image specifications and nutrition/yield register (including #33's dry-powder title, 12 × 10 g = 120 g yield note, and ingredient list),
- the existing RUCHI recipe and canonical ingredient data, and
- the explicit owner-approved Stage D.3 directions in the task brief.

**Status: original source-document verification NOT VERIFIED (raw files unavailable).** In the 2026-12-23 owner acceptance session the owner was asked to paste the exact original Flaxseed Garlic Chutney source text to resolve the quantity/yield discrepancy. No text was provided. The owner-approved directions and the Stage A/B/C extracts are recorded here so the limitation is explicit. No source was fabricated and no quantity or yield was guessed.

## 2. Bharli Vangi (`bharli-vangi`)

### Owner direction applied

Use tamarind pulp as specified in the original recipe. Do not substitute tamarind powder using an unsupported conversion. Preserve uncertainty when quantity cannot be established.

### Before → after

| Item | Before (Stage D.2) | After (Stage D.3) |
|---|---|---|
| Tamarind ingredient | `tamarind-powder` 8 g | existing `tamarind` (canonical name “Tamarind paste”) 15 g |
| Method | generic tamarind powder addition | “tamarind pulp (about 15 g)” in step s3 |
| Uncertainty | not stated | beginner tip: “Tamarind pulp strength varies: the 15 g quantity is an estimate, so taste the gravy and adjust with a little more pulp or jaggery if needed.” |
| Ingredient line count | 15 | 15 (only tamarind line replaced) |

- No `tamarind-powder` remains in `bharli-vangi`.
- No powder-to-pulp conversion was performed. 15 g is an explicit **estimate** because the original quantity could not be established from the available documents; it is not claimed as a source-verified quantity. No new canonical ingredient was required: the existing legacy `tamarind` record is used.
- The original source extracts note tamarind as part of the recipe's direction; they do not supply a gram quantity. The 15 g estimate is preserved in both the step text and beginner tip.

### Ingredient identity and allergens

| Ingredient | Canonical identity | Allergen profile |
|---|---|---|
| `tamarind` | Tamarind paste (legacy record; distinct from `tamarind-powder`) | none (`[]`) |
| `sesame-seeds` | Sesame seeds | `sesame` |
| `peanut` | Peanuts | `peanut` |
| `dry-coconut` | Dry coconut | `tree_nut` |
| `goda-masala` | Goda masala | `sesame`, `wheat` |
| remaining lines | brinjal, onion, tomato, turmeric, chili-powder, jaggery, oil, salt, water, coriander leaves | none |

The correction does not introduce a new allergen. Sesame, peanut, tree nut and wheat exclusions still apply through the existing allergen policy. Evaluation check: `evaluateRecipe(bharli-vangi, { vegetarian, allergies:["sesame"], confirmed_selection })` → **excluded (`allergen`, “Contains sesame.”)**; same for peanut → **excluded (`allergen`, “Contains peanut.”)**.

### Recalculated nutrition

Engine calculation at the recipe's default 4 servings, after the tamarind change:

| Basis | kcal | Protein | Carbs | Fat | Fiber |
|---|---:|---:|---:|---:|---:|
| Per serving | 241 | 5 g | 24 g | 16 g | 8.9 g |
| Whole recipe (4 servings) | 962 | 22 g | 96 g | 63 g | 35.6 g |

- Stage D.2 reported 238 kcal / 5 g protein / 23 g carbs / 16 g fat / 8.9 g fiber per serving. The change is +3 kcal and +1 g carbs per serving after replacing tamarind powder with the existing tamarind paste record.
- The engine marks all nutrients `estimated` and the calculation `complete` for available lines. The recipe's stored `nutritionPerServing` was regenerated to match the engine output (241 / 5 / 24 / 16 / 8.9).
- No legacy ingredient record was edited to achieve this result.

### Method check

- Step s3 now reads “Add remaining onion and tomato to the pot with turmeric, chili powder, tamarind pulp (about 15 g), jaggery, salt and 180 g water…”. The rest of the method is unchanged.
- `stage-d.test.ts` now requires `tamarind` in `bharli-vangi`, forbids `tamarind-powder`, and checks that a step mentions tamarind pulp.

**Status: correction applied PASS; tamarind quantity remains an explicit estimate.**

## 3. Roasted Flaxseed & Garlic Chutney (`flaxseed-garlic-chutney`)

### Owner direction applied

Use the original dry, coarsely ground chutney preparation. The original recipe does not specify tamarind; remove undocumented tamarind. Verify flaxseed, garlic, sesame, cumin, chilli powder and salt against the source. Verify the image matches the dry preparation.

### Before → after

| Item | Before (Stage D.2) | After (Stage D.3) |
|---|---|---|
| Preparation style | wet chutney | dry, coarsely ground chutney powder |
| Flaxseeds | present | `flaxseeds` 60 g |
| Garlic | present | `garlic` 30 g |
| Sesame | present | `sesame-seeds` 10 g |
| Cumin | absent | `cumin` 2 g (estimated quantity) |
| Chilli | `dry-red-chilli` | `chili-powder` 2 g (estimated quantity) |
| Salt | present | `salt` 4 g |
| Tamarind | `tamarind-powder` 12 g | **removed** |
| Oil | present | **removed** (step says do not add oil) |
| Water | present | **removed** (step says do not add water) |
| Descriptive details | wet chutney wording | “A dry, coarsely ground garlicky chutney powder of roasted flaxseeds, sesame, cumin and chilli. Serve a small spoon with dal, rice or roti; keep it airtight.” |
| Yield label | old wet yield | “About 105 g dry chutney powder (estimated)”; 8 servings |
| Method | grind/blend wet chutney | roast flaxseeds; toast sesame, cumin and garlic; cool fully; dry-grind to a coarse meal; store airtight, dry and cool/refrigerated |
| Tips | generic grinding tip | short-pulse grinding tip; “This is a dry chutney powder: do not add water, oil or tamarind.”; “Cumin, chilli powder and salt quantities are estimates; adjust them to taste.” |

- No `tamarind-powder`, `tamarind`, `oil`, `water` or `dry-red-chilli` ingredient line remains in the recipe. The only “water/oil/tamarind” text is the explicit prohibition in the tip and the “Do not add water or oil” instruction in step s2.
- No new canonical ingredient was required: `flaxseeds`, `garlic`, `sesame-seeds`, `cumin`, `chili-powder` and `salt` all already exist in `ingredients.ts`.
- No unsupported measurement conversion was used. Ingredient quantities are directly listed; cumin, chilli powder and salt quantities are marked as estimates because the raw source quantities were not available. Stage C's extract lists “Roasted flaxseeds, sesame seeds, garlic, red chilli, salt” and records a 12 × 10 g = 120 g basis, while the owner direction specifies cumin and chilli powder; the current recipe is an 8-serving, ~105 g dry-powder formulation from 108 g input. That source quantity/serving-basis mismatch is **NOT VERIFIED** pending the original document or explicit owner confirmation.

### Ingredient identity and allergens

| Ingredient | Canonical identity | Allergen profile |
|---|---|---|
| `flaxseeds` | Flaxseeds | none (`[]`) |
| `garlic` | Garlic | none (`[]`) |
| `sesame-seeds` | Sesame seeds | `sesame` |
| `cumin` | Cumin seeds | none (`[]`) |
| `chili-powder` | Chilli powder | none (`[]`) |
| `salt` | Salt | none (`[]`) |

Only sesame is flagged as an allergen. Evaluation check: `evaluateRecipe(flaxseed-garlic-chutney, { vegetarian, allergies:["sesame"], confirmed_selection })` → **excluded (`allergen`, “Contains sesame.”)**; with no allergies and confirmed-none → **allowed**. Removed tamarind/oil/water/dry red chilli do not leave hidden allergen conflicts.

### Recalculated nutrition

Engine calculation at the recipe's default 8 servings after the dry-powder change:

| Basis | kcal | Protein | Carbs | Fat | Fiber |
|---|---:|---:|---:|---:|---:|
| Per serving | 54 | 2 g | 4 g | 4 g | 2.4 g |
| Whole recipe (8 servings) | 436 | 15 g | 31 g | 31 g | 19.1 g |

- Stage D.2 reported 72 kcal / 2 g protein / 6 g carbs / 5 g fat / 2.8 g fiber per serving for the wet version. The dry-powder correction reduces the per-serving totals to 54 kcal / 2 g / 4 g / 4 g / 2.4 g at 8 servings.
- The engine marks all nutrients `estimated` and the calculation `complete` for available lines. The stored `nutritionPerServing` matches the engine output (54 / 2 / 4 / 4 / 2.4).
- No legacy ingredient values were edited.

### Image match

`public/food/flaxseed-garlic-chutney.webp` was reviewed at full resolution: it shows a mound of dry, coarse brown powder with visible whole flaxseeds, white sesame seeds, red chilli flakes, and garlic bulbs/seeds beside it, with no liquid or gravy. Manifest alt text: “Coarse dry brown roasted flaxseed, sesame and garlic chutney powder in a ceramic bowl with flaxseeds, sesame and garlic beside it.” It matches the corrected dry, coarse powder preparation. No image regeneration was needed.

### Verification tests

`src/lib/data/__tests__/stage-d.test.ts` was extended (not weakened) to require, for the affected recipes:

- `flaxseed-garlic-chutney`: `flaxseeds`, `garlic`, `sesame-seeds`, `cumin`, `chili-powder`, `salt`; rejects `tamarind-powder`, `dry-red-chilli`, `oil`, `water`; steps must mention `coarse`; steps must not mention tamarind; description must mention `dry`.
- `bharli-vangi`: `tamarind` required, `tamarind-powder` forbidden, step must mention `tamarind pulp`.

## 4. Status summary

| Criterion | Status | Evidence |
|---|---|---|
| Bharli Vangi uses tamarind pulp; no powder substitution/conversion | **PASS** | Recipe line is existing `tamarind` 15 g; method says tamarind pulp; no `tamarind-powder`; no conversion performed. |
| Bharli Vangi quantity uncertainty preserved | **PASS** | 15 g labelled an estimate in step and beginner tip; quantity not established from original source. |
| Flaxseed Garlic Chutney uses original dry, coarse preparation | **PASS** | Dry powder description, roast/cool/dry-grind method, dry storage, 105 g estimated yield. |
| Undocumented tamarind removed from Flaxseed Garlic Chutney | **PASS** | No tamarind ingredient remains; tip explicitly says not to add tamarind. |
| Flaxseed, garlic, sesame, cumin, chilli powder, salt present and canonical | **PASS** | All six are existing canonical ingredients; the recipe lists all six; cumin/chilli/salt quantities marked estimated. |
| Corrected recipe images match | **PASS (agent review)** | Full-res review of both images; owner visual approval remains **NOT VERIFIED**. |
| Ingredient identity, method, allergen compatibility | **PASS** | Canonical IDs/allergen profiles checked; evaluateRecipe exclusion/allowed checks pass; tests pass. |
| No unrelated recipes changed; no new canonical ingredient; no unsupported conversion | **PASS** | Only the two recipe objects were edited; existing ingredients only. |
| Raw original source-document verification | **NOT VERIFIED** | Raw originals not in repository/history; Stage A/B/C extracts + explicit owner directions used. |
| Flax exact source quantities/yield/serving count (Stage C 12 × 10 g = 120 g) | **NOT VERIFIED** | Raw source quantity/yield not available; current 8-serving 105 g estimated dry powder and cumin/chilli/salt quantities documented as estimates. |
