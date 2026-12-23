# RUCHI — Stage D.3 Owner Verification

Date: 2026-12-23
Application URL: **http://127.0.0.1:3100/** (port unchanged)
Server check: `HTTP 200` on `/` after restart on loopback (`127.0.0.1:3100`)

Owner acceptance session update (2026-12-23): the owner explicitly approved all 37 images. Sign-in and allergy review were attempted in the open Local browser tab but the app remained signed out and unreviewed; see section 2A.

## 1. Baseline and repository preservation

| Item | Expected | Actual | Status |
|---|---:|---:|---|
| Recipes | 210 | 210 | **PASS** |
| Canonical ingredients | 144 | 144 | **PASS** |
| Registered recipe images | 210 | 210 manifest entries | **PASS** |
| New recipes | 37 | 37 | **PASS** |
| New recipe images | 37 | 37 present and manifest-registered | **PASS** |
| Automated tests | 1,712 passing + 1 skipped | 1,712 passed + 1 skipped (117 files passed, 1 skipped) | **PASS** |
| Production build / typecheck / ESLint | pass | all exit 0 | **PASS** |

- No reset, stash, clean, commit, push, deployment, migration, dependency installation or environment change was performed.
- Existing modified and untracked files were preserved (76 entries in `git status --short` after D.3 work).
- New recipe lines after D.3: 405 ingredient lines, 95 sourced + 310 legacy, 57 distinct legacy ingredients (explained in the nutrition register: 56 from D.2 plus legacy `tamarind` added by the approved Bharli Vangi correction).

## 2. Real application preparation

| Check | Result | Details |
|---|---|---|
| Dev server running | **PASS** | `curl http://127.0.0.1:3100/` returns `HTTP 200`. After the production build replaced `.next`, the dev server was restarted on `127.0.0.1:3100`; log shows Ready, Compiled, GET `/` 200. |
| Browser access | **PASS (public Home)** | The Local preview browser opened `http://127.0.0.1:3100/` and showed the RUCHI Home page. |
| Estimated-value labels visible in browser | **PASS (Home cards)** | Home card snapshot showed `24g EST. PROTEIN`, `406 EST. KCAL`, `₹52 EST.`; thali panel and footer showed “Nutrition and cost are estimates.” / “Nutrition and cost are estimates, not medical or financial advice.” New recipes such as Besan Toast and Paneer Bhurji Rice & Cucumber Raita appeared with the same labels. |
| Authentication bypassed | **NO — PASS** | No credentials entered, no sign-in API called, no auth state fabricated, no dev bypass created. |
| Owner allergy settings changed programmatically | **NO — PASS** | No profile, allergy or preference storage was modified. |

**Note:** the preview browser opened a fresh chat browser profile and displayed the public Home page. This is **not** owner sign-in and is not treated as authenticated session evidence.

## 2A. Owner acceptance session observations (2026-12-23)

- The Profile screen was opened in the Local browser tab. Clicking “Sign in or create an account” opened the normal inline sign-in form with EMAIL and PASSWORD fields, “Sign in”, and “New here? Create an account”.
- The owner was asked to enter their own credentials and complete the allergy review. The owner reported completion, but direct checks after both reports showed: the sign-in form still present, `activeOwner: local:unowned`, no signed-in account UI, and “Tell us about allergies before personalized recommendations resume.” still displayed. The agent did not enter credentials or change any allergy option.
- No owner ingredient photos were supplied. No live Scan, Gemini response, recommendation, serving adjustment or cooking completion was observed.
- The owner explicitly approved all 37 new recipe images and reported no defects. Contact sheet `recipe-import/STAGE_D2_CONTACT_SHEET.jpg` was displayed in the panel.
- The owner was asked for the exact original Flaxseed Garlic Chutney source text; no text was provided. The discrepancy remains unresolved.

## 3. Owner actions and sign-in status

| Owner verification item | Status | Reason / evidence |
|---|---|---|
| Owner normal sign-in to the real app | **NOT VERIFIED** | Normal sign-in form opened, but app state remained signed out (`local:unowned`) after the owner's completion reports; no account shown; no credentials entered or bypassed. |
| Owner normal allergy preference review | **NOT VERIFIED** | App still showed “Tell us about allergies before personalized recommendations resume.” Allergy settings left untouched. |
| Scan submission with owner ingredient photographs | **NOT VERIFIED** | No real owner photos were supplied in the repository or conversation. |
| Full live Scan → recommendations → detail → cooking → completion journey | **NOT VERIFIED** | **0 of 4** journeys observed; blocked on unverified sign-in and missing owner photos; see `STAGE_D3_LIVE_RECOMMENDATION_REPORT.md`. |
| Owner visual approval of 37-image contact sheet | **PASS (explicit owner approval)** | Owner explicitly approved all 37 new images in the 2026-12-23 acceptance session; no defects reported. |
| Owner approval of recipe corrections / nutrition correction register | **NOT VERIFIED** | Only image approval was given; no separate approval for recipe corrections or register proposals. No shared legacy values were changed. |

## 4. How to finish owner verification

1. Open **http://127.0.0.1:3100/** in the Local browser tab (Profile screen shows the normal sign-in form). Enter your own email/password, click Sign in or create an account, and confirm the page shows the signed-in account.
2. Complete the normal allergy preference review by choosing your real allergies or “I have no allergies”; confirm the review prompt disappears.
3. Provide at least four real ingredient photographs/combinations and test the Scan → confirm → recommendations → recipe detail → servings → cooking → completion path. Record expected ingredients, detections, corrections, API errors, recommendations and missing ingredients.
4. Owner visual approval of the 37-image contact sheet is complete (approved in this session); no further image review is needed unless the owner wants to report a defect.
5. Provide the exact original Flaxseed Garlic Chutney source text if available. Confirm whether the D.3 recipe corrections and the 57-row nutrition register are approved; obtain sources for the 9 unresolved legacy ingredients if exact evidence is required.

Until these steps are completed, the owner verification status remains **NOT VERIFIED** and the expansion must not be declared fully accepted.
