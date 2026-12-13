#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
# RUCHI migration 0009 verification (household layer)
# ═════════════════════════════════════════════════════════════
# Applies 0001→0009 to a throwaway local Postgres with the Supabase
# emulation and asserts:
#   • 0009 applies and is idempotent
#   • every household table has RLS enabled and four owner policies
#   • two users cannot see or write each other's rows
#   • anonymous role has no grants at all
#   • a duplicate purchase / expense idempotency key is rejected
#   • one pantry line per (user, ingredient)
#   • nullable quantity stays NULL (unknown, never coerced to 0)
#   • meal-plan slots are unique per user/day/slot
#   • existing 0001 tables are untouched
#
# Local socket only. Never reads a remote connection string.
# Usage: bash supabase/tests/verify-0009.sh
# ═════════════════════════════════════════════════════════════
set -u
cd "$(dirname "$0")/../.."

DB="ruchi_verify_0009_$$"
FAILS=0

say()  { printf '%s\n' "$*"; }
pass() { say "PASS: $*"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }

q()  { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
qf() { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }

tx() { # $1 user uuid, $2 SQL
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
    -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$1'; $2; commit;"
}

cleanup() {
  psql -q -d postgres -c "drop database if exists \"$DB\"" >/dev/null 2>&1
}
trap cleanup EXIT

psql -q -d postgres -c "create database \"$DB\"" >/dev/null || { say "FAIL: cannot create test db"; exit 1; }
qf supabase/tests/local_emulation.sql >/dev/null || { say "FAIL: emulation scaffold failed"; exit 1; }

for m in 0001_ruchi_init 0002_beta_feedback 0003_cooking_stats 0004_notification_prefs \
         0005_notification_send_log 0006_notification_ledger 0007_cooking_stats_dedupe \
         0008_cost_completeness 0009_household; do
  qf "supabase/migrations/$m.sql" >/dev/null 2>&1 || { say "FAIL: $m apply failed"; exit 1; }
done
pass "migrations 0001→0009 apply cleanly"

if qf supabase/migrations/0009_household.sql >/dev/null 2>&1; then
  pass "0009 is idempotent (second apply ok)"
else
  fail "0009 second apply failed"
fi

TABLES="pantry_items inventory_transactions ingredient_prices meal_plan_entries grocery_lists grocery_purchases household_budgets expense_records user_preferences cooking_sessions"

for t in $TABLES; do
  rls=$(q "select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
            where n.nspname='public' and c.relname='$t'")
  [ "$rls" = "t" ] && pass "$t has RLS enabled" || fail "$t RLS is '$rls'"
  pol=$(q "select count(*) from pg_policies where schemaname='public' and tablename='$t'")
  [ "$pol" = "4" ] && pass "$t has 4 owner policies" || fail "$t has $pol policies"
  grant=$(q "select count(*) from information_schema.role_table_grants
              where table_schema='public' and table_name='$t' and grantee='anon'")
  [ "$grant" = "0" ] && pass "$t has no anon grant" || fail "$t grants anon ($grant)"
done

UA=aaaaaaaa-1111-1111-1111-111111111111
UB=bbbbbbbb-2222-2222-2222-222222222222
q "insert into auth.users (id, email) values ('$UA','a@test.dev'), ('$UB','b@test.dev')" >/dev/null

tx "$UA" "insert into public.pantry_items (user_id, ingredient_id, name, quantity, unit)
          values ('$UA','rice','Rice',null,'g')" >/dev/null
qty=$(q "select coalesce(quantity::text,'NULL') from public.pantry_items where user_id='$UA'")
[ "$qty" = "NULL" ] && pass "unknown quantity stays NULL" || fail "quantity was coerced to $qty"

dup=$(psql -qAt -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$UA';
  insert into public.pantry_items (user_id, ingredient_id, name) values ('$UA','rice','Rice'); commit;" 2>&1)
case "$dup" in
  *"duplicate key"*) pass "one pantry line per (user, ingredient)" ;;
  *) fail "duplicate pantry line was allowed: $dup" ;;
esac

tx "$UA" "insert into public.grocery_purchases (user_id, total_paise, item_count, idempotency_key)
          values ('$UA', 60000, 2, 'purchase-1')" >/dev/null
dup=$(psql -qAt -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$UA';
  insert into public.grocery_purchases (user_id, total_paise, item_count, idempotency_key)
  values ('$UA', 60000, 2, 'purchase-1'); commit;" 2>&1)
case "$dup" in
  *"duplicate key"*) pass "duplicate purchase key is rejected" ;;
  *) fail "duplicate purchase key was allowed: $dup" ;;
esac

tx "$UA" "insert into public.expense_records (user_id, amount_paise, category, idempotency_key)
          values ('$UA', 60000, 'groceries', 'exp-1')" >/dev/null
dup=$(psql -qAt -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$UA';
  insert into public.expense_records (user_id, amount_paise, category, idempotency_key)
  values ('$UA', 60000, 'groceries', 'exp-1'); commit;" 2>&1)
case "$dup" in
  *"duplicate key"*) pass "duplicate expense key is rejected" ;;
  *) fail "duplicate expense key was allowed: $dup" ;;
esac

tx "$UA" "insert into public.meal_plan_entries (user_id, plan_date, slot, label, servings)
          values ('$UA','2026-12-08','dinner','Tomato Pappu',4)" >/dev/null
dup=$(psql -qAt -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$UA';
  insert into public.meal_plan_entries (user_id, plan_date, slot, label, servings)
  values ('$UA','2026-12-08','dinner','Dosa',2); commit;" 2>&1)
case "$dup" in
  *"duplicate key"*) pass "one meal per slot per day" ;;
  *) fail "duplicate slot was allowed: $dup" ;;
esac

seen=$(tx "$UB" "select count(*) from public.pantry_items")
[ "$seen" = "0" ] && pass "user B cannot read user A's pantry" || fail "user B saw $seen pantry rows"

blocked=$(psql -qAt -d "$DB" -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$UB';
  insert into public.pantry_items (user_id, ingredient_id, name) values ('$UA','dal','Dal'); commit;" 2>&1)
case "$blocked" in
  *"row-level security"*|*"violates"*) pass "user B cannot write a row owned by user A" ;;
  *) fail "cross-owner insert was allowed: $blocked" ;;
esac

anon=$(psql -qAt -d "$DB" -c "begin; set local role anon; select count(*) from public.pantry_items; commit;" 2>&1)
case "$anon" in
  *"permission denied"*) pass "anon cannot read the household layer" ;;
  *) fail "anon read was allowed: $anon" ;;
esac

legacy=$(q "select count(*) from information_schema.tables
              where table_schema='public' and table_name in ('profiles','completed_meals','cooking_streaks')")
[ "$legacy" = "3" ] && pass "0001 identity tables are untouched" || fail "0001 tables missing ($legacy/3)"

say ""
if [ "$FAILS" -eq 0 ]; then
  say "ALL 0009 CHECKS PASSED"
  exit 0
fi
say "$FAILS CHECK(S) FAILED"
exit 1
