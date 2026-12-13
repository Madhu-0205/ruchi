# RUCHI M0.3.1 — Permission review

Date: 8 December 2026

## Identity and ownership model

- Supabase Auth owns identity. Every durable user-owned row carries `user_id` and RLS compares it to `auth.uid()`.
- The browser holds only the Supabase publishable key. No service-role key, Gemini key or server secret is present in client code.
- Guest mode is the default. Kitchen, recipes, planner, grocery calculator and cooking work without an account. Photo scanning and the live Ask RUCHI model call are account-gated because they spend server-held quota.
- `authenticateRequest` guards `POST /api/analyze-ingredients` and returns 401 with “Sign in to analyze ingredients.” when there is no verified caller.
- `POST /api/ask-ruchi` returns 401 “Sign in to ask RUCHI.” and applies `checkAskQuota` before calling Gemini. Model output is schema-validated; all nutrition/cost/savings numbers still come from app tables.

## Migration 0009 posture (verified)

`bash supabase/tests/verify-0009.sh` applied `0001`→`0009` to a throwaway local Postgres with `auth.users` and `auth.uid()` emulated, then ran as `authenticated` with a JWT subject.

Verified, per table (`pantry_items`, `inventory_transactions`, `ingredient_prices`, `meal_plan_entries`, `grocery_lists`, `grocery_purchases`, `household_budgets`, `expense_records`, `user_preferences`, `cooking_sessions`):

- `relrowsecurity = true`;
- four policies: SELECT/UPDATE/DELETE `using (auth.uid() = user_id)`, INSERT `with check (auth.uid() = user_id)`;
- zero table grants for `anon`; `anon` receives `permission denied` on read.

Cross-tenant checks:

- User B reads 0 of user A’s pantry rows.
- User B cannot insert a row owned by user A (RLS violation).
- Anonymous sessions cannot read the household layer.

Write-once checks:

- `(user_id, ingredient_id)` is unique, so a pantry line cannot be duplicated.
- Purchase and expense idempotency keys are unique per user; a repeated key fails with a duplicate-key error. This is the database-side guarantee behind the client’s `appliedKeys`, so a retried checkout cannot charge or add stock twice.
- `(user_id, plan_date, slot)` is unique, so one slot cannot hold two meals after a sync retry.
- `inventory_transactions` also has a partial unique index on `(user_id, idempotency_key)` when the key is present.

Data-shape protections:

- `quantity` is nullable; the verification confirms an omitted quantity stays `NULL` and is never coerced to 0.
- `price_paise >= 0`, `pack price`/`amount_paise > 0`, servings and household size bounded by CHECK constraints.
- `kind`/`slot`/`category`/`language`/`spice` are constrained to known values.

## Local / guest data

- Household state is a separate persisted Zustand store with `skipHydration`; `SafeArea` hydrates it and waits before migrating the legacy kitchen list.
- Guest data stays on the device. Account adoption remains owner-partitioned, so one account’s local copy is never handed to another account.
- Pantry migration preserves ingredients without quantities as `quantity: null` (unknown), so discovery is never blocked by a missing number.

## Residual risks / unverified

1. Hosted Supabase RLS was not exercised; only the local emulation was.
2. No signed-in account was available to test account switching, cloud sync, or 401→sign-in recovery end to end.
3. The Gemini endpoints were inspected and unit-tested through gates, but not called with a real key in this pass.
4. Multi-device concurrent writes are protected by unique keys and RLS, but no concurrent two-device test was run.
5. Notification and push subscriptions were not exercised on a real device.

No credential, token or customer data was read, printed or committed during this review.
