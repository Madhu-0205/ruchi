#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
# RUCHI migration 0010 verification (household sync)
# ═════════════════════════════════════════════════════════════
# Applies 0001→0010 to a throwaway local Postgres with the Supabase
# emulation and asserts:
#   • 0010 applies and is idempotent
#   • one purchase call writes the purchase, its expense and the stock
#     increase exactly once; a retry returns 'duplicate' and changes nothing
#   • a second purchase of the same ingredient adds to stock
#   • an older pantry write cannot overwrite a newer one
#   • a meal-plan snapshot replaces the covered date
#   • a grocery-list delete is a tombstone that a stale save cannot revive
#   • user B sees none of user A's rows; anon cannot call the functions
#
# Local socket only. Never reads a remote connection string.
# Usage: bash supabase/tests/verify-0010.sh
# ═════════════════════════════════════════════════════════════
set -u
cd "$(dirname "$0")/../.."

DB="ruchi_verify_0010_$$"
FAILS=0

say()  { printf '%s\n' "$*"; }
pass() { say "PASS: $*"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }

q()  { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
qf() { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
tx() {
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
    -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$1'; $2; commit;"
}

cleanup() { psql -q -d postgres -c "drop database if exists \"$DB\"" >/dev/null 2>&1; }
trap cleanup EXIT

psql -q -d postgres -c "create database \"$DB\"" >/dev/null || { say "FAIL: cannot create test db"; exit 1; }
qf supabase/tests/local_emulation.sql >/dev/null || { say "FAIL: emulation scaffold failed"; exit 1; }

for m in 0001_ruchi_init 0002_beta_feedback 0003_cooking_stats 0004_notification_prefs \
         0005_notification_send_log 0006_notification_ledger 0007_cooking_stats_dedupe \
         0008_cost_completeness 0009_household 0010_household_sync; do
  qf "supabase/migrations/$m.sql" >/dev/null 2>&1 || { say "FAIL: $m apply failed"; exit 1; }
done
pass "migrations 0001→0010 apply cleanly"

if qf supabase/migrations/0010_household_sync.sql >/dev/null 2>&1; then
  pass "0010 is idempotent (second apply ok)"
else
  fail "0010 second apply failed"
fi

UA=aaaaaaaa-1111-1111-1111-111111111111
UB=bbbbbbbb-2222-2222-2222-222222222222
q "insert into auth.users (id, email) values ('$UA','a@test.dev'), ('$UB','b@test.dev')" >/dev/null

ITEMS='[{"ingredientId":"rice","name":"Rice","quantity":2000,"unit":"g"}]'

first=$(tx "$UA" "select public.apply_household_purchase('purchase-rice-1', 12000, '$ITEMS'::jsonb, 'Rice 2 kg')")
[ "$first" = "applied" ] && pass "purchase applied" || fail "purchase returned '$first'"

again=$(tx "$UA" "select public.apply_household_purchase('purchase-rice-1', 12000, '$ITEMS'::jsonb, 'Rice 2 kg')")
[ "$again" = "duplicate" ] && pass "retry returns duplicate" || fail "retry returned '$again'"

purchases=$(q "select count(*) from public.grocery_purchases where user_id='$UA'")
expenses=$(q "select count(*) from public.expense_records where user_id='$UA'")
expense_amount=$(q "select amount_paise from public.expense_records where user_id='$UA'")
stock=$(q "select quantity from public.pantry_items where user_id='$UA' and ingredient_id='rice'")
txns=$(q "select count(*) from public.inventory_transactions where user_id='$UA' and kind='purchase'")
[ "$purchases" = "1" ] && pass "one purchase row" || fail "purchases=$purchases"
[ "$expenses" = "1" ] && pass "one expense row" || fail "expenses=$expenses"
[ "$expense_amount" = "12000" ] && pass "expense is ₹120" || fail "expense=$expense_amount"
[ "$stock" = "2000" ] && pass "stock is 2000 g" || fail "stock=$stock"
[ "$txns" = "1" ] && pass "one stock transaction" || fail "transactions=$txns"

ITEMS2='[{"ingredientId":"rice","name":"Rice","quantity":1000,"unit":"g"}]'
tx "$UA" "select public.apply_household_purchase('purchase-rice-2', 6000, '$ITEMS2'::jsonb)" >/dev/null
stock2=$(q "select quantity from public.pantry_items where user_id='$UA' and ingredient_id='rice'")
[ "$stock2" = "3000" ] && pass "second purchase adds to stock" || fail "stock after 2nd=$stock2"

tx "$UA" "select public.apply_pantry_item('rice','Rice',5000,'g','rice-grains','pantry',null,null,null,now(),null)" >/dev/null
tx "$UA" "select public.apply_pantry_item('rice','Rice',999,'g','rice-grains','pantry',null,null,null,now() - interval '1 hour',null)" >/dev/null
guard=$(q "select quantity from public.pantry_items where user_id='$UA' and ingredient_id='rice'")
[ "$guard" = "5000" ] && pass "older pantry write is rejected" || fail "stale write set $guard"

tx "$UA" "select public.replace_household_meal_plans('[{\"id\":\"p1\",\"date\":\"2026-12-10\",\"slot\":\"dinner\",\"label\":\"Pappu\",\"servings\":2,\"guests\":0,\"createdAt\":1},{\"id\":\"p2\",\"date\":\"2026-12-10\",\"slot\":\"lunch\",\"label\":\"Dosa\",\"servings\":1,\"guests\":0,\"createdAt\":2}]'::jsonb)" >/dev/null
tx "$UA" "select public.replace_household_meal_plans('[{\"id\":\"p1\",\"date\":\"2026-12-10\",\"slot\":\"dinner\",\"label\":\"Pappu\",\"servings\":2,\"guests\":0,\"createdAt\":1}]'::jsonb, array['2026-12-10'::date])" >/dev/null
plans=$(q "select count(*) from public.meal_plan_entries where user_id='$UA' and plan_date='2026-12-10'")
[ "$plans" = "1" ] && pass "meal-plan snapshot removes the dropped slot" || fail "plans=$plans"

tx "$UA" "select public.apply_household_grocery_list('list-1','Sunday','quick',100,null,null,'[]'::jsonb, now(), false)" >/dev/null
tx "$UA" "select public.apply_household_grocery_list('list-1','Deleted','quick',100,null,null,'[]'::jsonb, now(), true)" >/dev/null
tx "$UA" "select public.apply_household_grocery_list('list-1','Sunday','quick',100,null,null,'[]'::jsonb, now() - interval '1 hour', false)" >/dev/null
deleted=$(q "select deleted from public.grocery_lists where user_id='$UA' and client_id='list-1'")
[ "$deleted" = "t" ] && pass "stale save cannot revive a deleted list" || fail "deleted=$deleted"

seen=$(tx "$UB" "select count(*) from public.pantry_items")
[ "$seen" = "0" ] && pass "user B cannot read user A's pantry" || fail "user B saw $seen rows"

anon=$(psql -qAt -d "$DB" -c "begin; set local role anon; select public.apply_household_purchase('x',1,'[]'::jsonb); commit;" 2>&1)
case "$anon" in
  *"permission denied"*) pass "anon cannot call the purchase function" ;;
  *) fail "anon call was allowed: $anon" ;;
esac

say ""
if [ "$FAILS" -eq 0 ]; then
  say "ALL 0010 CHECKS PASSED"
  exit 0
fi
say "$FAILS CHECK(S) FAILED"
exit 1
