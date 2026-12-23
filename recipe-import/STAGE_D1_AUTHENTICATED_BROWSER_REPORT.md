# RUCHI — Stage D.1 Authenticated Browser Report

Date: 2026-12-22  
Status: **NOT VERIFIED**

## 1. What was run

| Check | Result |
|---|---|
| Local dev server (`npm run dev -- -p 3100` on `127.0.0.1`) | Started; ready in 1.5 s; `/` returned HTTP 200 |
| New image assets over HTTP | All 14 accepted new images returned HTTP 200 |
| Full production build | PASS |
| Normal authenticated sign-in | Not performed — no owner session interaction was available in D1 |
| Allergy preference review in normal UI | Not performed — prior Stage D browser state was `needs_review`, which blocks recommendations/cooking by design |
| Real ingredient photograph upload + Gemini analysis | Not performed — no owner-supplied real ingredient photographs were available in D1 |
| Logout/login, Scan, detected ingredients, corrections, confirmation, recommended recipes, detail, nutrition, serving change, missing/available ingredients, start cooking, complete cooking | **NOT VERIFIED end to end** |

## 2. Why the authenticated journey is not verified

The Stage D browser verification already recorded that the browser profile reached the expected fail-closed allergy review state (`needs_review`). Cooking was disabled by the safety gate. Stage D.1 instructions prohibit bypassing authentication and prohibit changing allergy settings programmatically to get past safety gates.

To complete this journey, the owner must do the normal flow manually:

1. Sign in with the normal authentication flow.
2. Open the allergy preference review and complete it normally.
3. Supply at least three real Indian ingredient photographs (for representative combinations such as tomato/onion/paneer; potato/rice/curd; and sprouted pulses/vegetables).
4. Run Scan, inspect detected ingredients, correct uncertain detections, confirm, and inspect recommended recipes.
5. Open a recommended recipe with an available image, verify calories/protein/carbohydrates, change serving size, inspect available and missing ingredients, start cooking, and finish cooking.

## 3. Honest conclusion

The unauthenticated server and static image checks pass. They are not evidence of the authenticated image-to-recommendation or cooking-completion journey. No mocked response, test relay or programmatic allergy override was used as evidence. The mandatory authenticated browser acceptance criteria remain **NOT VERIFIED**.
