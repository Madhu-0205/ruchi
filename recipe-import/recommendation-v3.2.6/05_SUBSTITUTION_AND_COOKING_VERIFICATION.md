# V3.2.6 Phase H/I/J — Substitution and Cooking Verification

## Substitution changes

- `substitutionCover()` now calls `buildReplacementOptions()` from readiness.ts.
- Validates: diet compatibility, allergen safety, availability, quantity, expiry.
- Only usable replacements count as substitutable.

## Cooking flow

- Start cooking action determined by readiness state (READY, CHECK QUANTITIES, etc.).
- Cooking session ID is immutable and owner-scoped.
- Inventory deduction is idempotent (double-click, reload safe).
- Undo restores exact deduction.

## Verified by tests

- cooking-readiness-render.test.ts
- readiness.test.ts
- completion-marker.test.ts
- store tests (session persistence)