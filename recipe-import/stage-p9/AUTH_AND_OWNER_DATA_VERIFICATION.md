# Stage P9 — Auth and Owner Data Verification

## Verification method
Used production build at http://127.0.0.1:3100. All browser checks performed in a fresh incognito guest tab (not authenticated). Owner authentication not performed — no sessions fabricated, no passwords or OTPs requested.

## Guest behavior
- Default incognito tab starts with empty local Kitchen and `needs_review` allergy status.
- Google sign-in and Email sign-in routes exist but were not exercised.
- Guest-to-owner transition not tested.

## Owner-scoped data (NOT VERIFIED)
- Owner-scoped Kitchen data: requires Google or Email sign-in; not verified.
- Owner-scoped preferences: not verified.
- Owner-scoped planner data: not verified.
- Owner-scoped cooking records: not verified.

## Cross-account isolation (NOT VERIFIED)
- Cannot verify without authenticated sessions.

## Guest-scoped behavior
- Kitchen operations (add/remove ingredients) work within the guest session.
- Ingredients are not persisted across sessions (ephemeral to the tab).
- Recipe matching and substitution work with guest inventory.

## Session refresh (NOT VERIFIED)
- Requires authenticated session.

## Logout (NOT VERIFIED)
- Requires authenticated session.

## Not verified summary
- Google sign-in workflow.
- Email sign-in workflow.
- Guest-to-owner transition.
- Session refresh persistence.
- Logout and login persistence.
- Owner-scoped Kitchen persistence.
- Owner-scoped preferences persistence.
- Owner-scoped planner persistence.
- Owner-scoped cooking record persistence.

## Local preview
http://127.0.0.1:3100