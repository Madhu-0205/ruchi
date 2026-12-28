# RUCHI — STAGE UX-1.1: Authenticated Journey

Date: 2026-12-26. Owner participation was not available for real sign-in, so owner-dependent checks are marked NOT VERIFIED. No credentials were requested, no session was faked, and no authentication architecture was changed.

## Journey results (PASS / FAIL / NOT VERIFIED)

| # | Journey | Status | Evidence / note |
|---|---------|--------|-----------------|
| 1 | Recipe detail → sign-in → same recipe | NOT VERIFIED | Requires real owner sign-in; not observed |
| 2 | Recipe detail → allergy review → same recipe | PASS (guest data) | Verified in an isolated incognito guest tab: review → Profile allergies → confirm → Return to recipe with servings preserved |
| 3 | Authentication cancellation | NOT VERIFIED | Requires real owner sign-in flow |
| 4 | Session expiration | NOT VERIFIED | Requires real owner session |
| 5 | Preference-save failure | NOT VERIFIED | Requires real owner account and a forced failure |
| 6 | Logout and account switching | NOT VERIFIED | Requires real owner account |
| 7 | Navigation memory does not leak private user-specific state between accounts | NOT VERIFIED (source) | Source: `onOwnerChange()` keeps the current safe screen, drops owner-specific stack, and retires Cooking/Scan to Home; not exercised with two real accounts |
| 8 | Owner sign-in preserves intended destination | NOT VERIFIED | Source change keeps current safe screen instead of resetting to Home; not observed with a real account |
| 9 | Owner allergy review return after sign-in | NOT VERIFIED | Requires real owner account; guest review return verified separately |

## Source-level safeguards present

- `src/lib/store/index.ts`: `resetScreenToHome()` now calls `useScreen.getState().onOwnerChange()`.
- `src/lib/store/screens.ts`: `onOwnerChange()` keeps Profile/recipe destinations, drops the previous owner's stack, and retires Cooking/Scan to Home.
- Screen context and scroll live in in-memory `useScreenMemory`, which is not persisted to disk and holds no account data.

## Conclusion

Authenticated journeys remain NOT VERIFIED because owner participation was unavailable. Guest allergy-review return was verified with guest test data in an isolated incognito tab. Stage P5 remains paused until UX-1 is accepted.