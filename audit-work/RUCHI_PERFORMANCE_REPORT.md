# RUCHI — Performance Report

Date: 2026-12-09
Environment: Apple laptop, local dev server `127.0.0.1:3000`, production build measured by `next build`. No synthetic Lighthouse run is included because no Lighthouse binary is installed in this project; the numbers below are build output and observed timings, not a score.

## 1. Production build

Command: `npx next build` → exit 0, compiled in 9.6 s, 10 static pages generated.

| Route | Type | Route JS | First Load JS |
|---|---|---|---|
| `/` | static | 153 B | 103 kB |
| `/privacy` | static | 162 B | 106 kB |
| `/sso-callback` | static | 606 B | 146 kB |
| `/api/*` (8 routes) | dynamic | 153 B | 103 kB |
| `/_not-found` | static | 153 B | 103 kB |

Shared first-load JS: **103 kB**, split as `chunks/255` 46.6 kB, `chunks/4bd1b696` 54.2 kB, other shared chunks 1.92 kB. Middleware bundle: 55.8 kB.

Reading: the app is one client-heavy screen (`/`), so the main budget is the 103 kB shared chunk plus the screen code. There is no route-level splitting benefit while every tab lives on `/`.

## 2. Build and test timings (this pass)

| Step | Time |
|---|---|
| `tsc --noEmit` | ~10 s |
| `next lint` (whole project) | ~10 s |
| `vitest run` (101 files, 1553 tests) | 15.98 s wall, 101 workers |
| `next build` | 9.6 s compile, plus page data and static generation |
| Dev server first compile of `/` | 4.2 s, then 5.3 s for the first request |

Vitest itself reports that `isolate: false` would save about 7.2 s of worker startup. That is a test-runner change only; it does not affect users.

## 3. Runtime behaviour that matters for speed

- **Offline-first answers.** Ask RUCHI resolves common phrasings in `assistant-fallback.ts` with no network call. That path is synchronous and immediate.
- **Model calls are server-side only.** `/api/analyze-ingredients` and `/api/ask-ruchi` keep the Gemini key on the server; the browser never blocks on a key that is missing, because the UI shows a fallback instead of retrying.
- **Client store is local.** Pantry, expenses, grocery lists and meal plans read from `localStorage`, so tab switches do not hit the network. The trade-off is the sync gap in `RUCHI_STAGING_SETUP.md`.
- **Timer persistence is one `localStorage` write per second while a timer runs**, and one write per step change. Both are small JSON objects.

## 4. Risks and follow-ups

| Priority | Item | Why |
|---|---|---|
| Medium | Measure a real Lighthouse/WebPageTest run in staging | This report has no field or lab performance score. |
| Medium | Split `/` by tab | Every screen is in the shared bundle; a first visit downloads screens the user may never open. |
| Low | Cache recipe data on the server | Recipe JSON is static and could be edge-cached. |
| Low | Reduce timer write frequency to the second boundary only | Minor, but easy. |

## 5. What was not measured
- No Lighthouse, no Core Web Vitals field data, no bundle analyzer run, no cold-start timing on a real mobile device.
The build numbers above are exact; treat any speed claim beyond them as unverified.
