# RUCHI — Stage D.2 Live User Journey

Date: 2026-12-23
Status: **NOT VERIFIED — waiting for owner sign-in, allergy preference review and real ingredient photographs. No authentication bypass, no programmatic allergy change and no mock relay was used.**

## 1. Running local application

| Item | Value |
|---|---|
| Local URL | **http://127.0.0.1:3100/** (also shown by Next.js as `http://localhost:3100`) |
| Start command | `npm run dev -- -p 3100` (background PID 67282) |
| Log file | `/tmp/d2-dev.log` |
| Readiness | `✓ Ready in 1599ms`; `GET / 200 in 2711ms` |
| Environment | `.env.local` loaded by Next.js; values were not read or changed |
| Browser tab | Open in the Local browser preview at http://127.0.0.1:3100/ |

The server is running and the local URL answers HTTP 200. The homepage renders (`RUCHI — రుచి · Let's cook`) and public navigation is available. The browser was left on the homepage; no sign-in, profile edit or allergy selection was performed by the agent.

## 2. What is prepared for the owner

- Application starts normally with its existing production code path.
- 37 new recipe images are present and browser-renderable (see `STAGE_D2_IMAGE_COMPLETION_REGISTER.md`).
- Contact sheet for visual review: `recipe-import/STAGE_D2_CONTACT_SHEET.jpg`.
- Existing Gemini vision integration and existing authentication are untouched. No environment variables were added or modified.
- Recipe recommendations, meal roles, allergy/diet fail-closed logic, serving scaling and grocery logic are unchanged except the D.2 data/test corrections.

## 3. Exact owner steps required (manual)

1. Open **http://127.0.0.1:3100/** in the Local browser (or your normal browser).
2. Sign in through the normal authentication flow (Profile / auth UI). Do not ask the agent to bypass it.
3. Review allergy preferences in Profile. The existing policy fails closed when `allergyStatus` is not a confirmed state (`needs_review` or `unrecognized`): recipes with unclassified or conflicting ingredients are excluded or blocked. Confirm allergies normally in the UI.
4. Use **Scan** to upload real ingredient photographs supplied by the owner. These must be actual photos, not synthetic fixtures or mocked relays.
5. Let the existing **Gemini analysis** run: photo upload → Gemini analysis → ingredient identification → canonical mapping.
6. Confirm identified ingredients in the normal UI, including keeping uncertain or low-confidence detections unconfirmed.
7. View recommendations, open a recipe detail, check nutrition (availability is labelled estimated for the 37 imported recipes), adjust servings, enter cooking mode and complete cooking.
8. Record any failure with screen/step details.

## 4. Production-code path to verify (not yet exercised end-to-end)

`Photo upload → Gemini analysis → ingredient identification → canonical mapping → user confirmation → recipe recommendations → recipe detail → nutrition → serving adjustment → cooking mode → cooking completion`

| Step | Current status | Evidence / gap |
|---|---|---|
| Photo upload → Gemini analysis → canonical mapping | **NOT VERIFIED** | No owner photographs supplied in this session; no authenticated owner session used |
| User confirmation of mapped ingredients | **NOT VERIFIED** | Requires normal in-app confirmation after analysis |
| Recipe recommendations | **NOT VERIFIED** end-to-end live | Recommendation logic and 8 combinations were verified separately via production-code engine calls; see `STAGE_D2_REGRESSION_REPORT.md` |
| Recipe detail + nutrition | **NOT VERIFIED** live by owner | Public homepage and image assets verified; detail path requires navigation/sign-in |
| Serving adjustment | **NOT VERIFIED** live | Engine scaling/grocery tests pass; not exercised in the live UI |
| Cooking mode → completion | **NOT VERIFIED** live | No owner session; existing tests only |
| Allergy preferences remain hard exclusions | Verified in production code and unit/integration tests | `evaluateRecipe` / `assessRecipeAllergens` checks and correction of the earlier invalid test status; see regression report |

## 5. Honest blockers and cautions

- **Mandatory blocker:** Stage D.2 authenticated user journey cannot be verified without the owner completing normal sign-in, allergy review and real photo upload. The agent must not bypass authentication or change allergy settings programmatically.
- **Nutrition display caveat:** all 37 imported recipes currently carry availability `estimated`. Do not interpret the live nutrition screen as independently verified accuracy; legacy ingredient values remain untraceable and FDC spot checks found discrepancies. See `STAGE_D2_NUTRITION_EVIDENCE_AUDIT.md`.
- **Image caveat:** images are AI-generated illustrative editorial assets, not proof the recipe was cooked. Real dish photos are a separate owner-supplied step if desired.
- **Gemini availability:** success of live analysis depends on the existing `.env.local` Gemini credentials and external service availability. This was not probed or modified by the agent.
- **No claim of success:** the live UI journey is **NOT VERIFIED** until the owner completes it and reports results. A later session can observe failures or successes using the owner's real inputs.

## 6. Stop point

The application is left running at http://127.0.0.1:3100/ for manual acceptance. Stage D.2 is not declared complete while this mandatory journey remains unverified.
