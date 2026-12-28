# STAGE P5 — LIVE INGREDIENT RECOGNITION

Date: 2026-12-26
Route: the application's real Gemini inference path through the Scan screen and `/api/analyze-ingredients`.
Status: **NOT VERIFIED — no owner photographs were supplied and sign-in/allergy review is not complete.**

## 1. Why this is not verified

- No real owner ingredient photographs were supplied in the workspace or in this conversation.
- The app is still in the signed-out, unreviewed-allergy state (`activeOwner: local:unowned`; allergy review prompt present). Scan/cooking is blocked by design and was not bypassed.
- No synthetic or stock image was used to fake a real owner photograph.
- No live Gemini response was produced or claimed.

Therefore: **0 of the suggested 8 combinations** (and 0 of any owner-supplied combinations) were tested with real photographs.

## 2. Suggested test combinations (planned, not executed)

The owner may supply any of these (or others). Only combinations actually supplied by the owner will be tested.

| # | Suggested combination | Expected visible ingredients | Status |
|---|---|---|---|
| 1 | Potato, onion, tomato, green chilli | potato, onion, tomato, green-chili | Not supplied |
| 2 | Paneer, onion, capsicum | paneer, onion, capsicum | Not supplied |
| 3 | Banana, oats, milk | banana, oats, milk | Not supplied |
| 4 | Green chilli, garlic, peanuts | green-chili, garlic, peanut | Not supplied |
| 5 | Chicken breast, garlic, lemon | chicken-breast, garlic, lemon | Not supplied |
| 6 | Eggs, onion, coriander | egg, onion, coriander-leaves | Not supplied |
| 7 | Soya chunks and potatoes | soya-chunks, potato | Not supplied |
| 8 | Oats, peanut butter, chocolate chips | oats, peanut-butter, dark-chocolate-chips | Not supplied |

## 3. Per-photograph record template (to fill after owner supplies photos)

For each supplied photograph the report will record: expected visible ingredients; actual detected ingredients; correct detections; incorrect detections; missed ingredients; uncertain detections; canonical mapping results; owner corrections; confirmed ingredients; recommendation results; missing-ingredient accuracy. No values will be filled until real results exist.

## 4. Rules that will be applied when photos arrive

- Ingredient presence is not treated as a sufficient quantity.
- Uncertain detections are not auto-confirmed.
- Allergy safety is not inferred from image recognition; label checks and the existing fail-closed allergy policy remain.
- Controlled (mocked) AI tests are reported separately from live results.

## 5. Controlled (non-live) coverage already verified

The existing automated tests cover the scan/AI contracts without claiming live recognition: 17 focused failure-related test files / 294 tests passed (includes `vision-failures`, `vision-fallback`, `provider-errors`, `scan-auth-errors`, `data-url-to-file`, `analyze-ingredients` route, allergy confirmation/preferences/policy, auth flow/session). See `STAGE_P5_FAILURE_HANDLING_REPORT.md`.

## 6. Status

| Item | Status |
|---|---|
| Owner photographs supplied | None |
| Live Gemini analysis | Not run |
| Canonical mapping results from live photos | Not observed |
| Owner corrections / confirmations | Not observed |
| Recommendation results after real recognition | Not observed |
| **Overall live ingredient recognition** | **NOT VERIFIED** |
