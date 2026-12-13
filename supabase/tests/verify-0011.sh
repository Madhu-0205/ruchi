#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
# RUCHI migration 0011 verification (concurrent household stock)
# ═════════════════════════════════════════════════════════════
# Applies 0001→0011 to a throwaway local Postgres with the Supabase
# emulation and asserts the two-device acceptance case at the database
# boundary. Each device is one caller; "reconnecting" is the order in
# which the queued calls arrive.
#
#   • start at 1 kg; A buys 2 kg, B buys 3 kg → 6 kg, 2 purchases, ₹300
#   • reverse reconnect order → the same result
#   • replaying both purchases changes nothing
#   • a purchase in kg adds to a pantry stored in g
#   • a purchase in an incompatible dimension keeps the stored balance
#   • one offline purchase + one confirmed cooking deduction
#   • a replay of the deduction changes nothing
#   • a delayed measured set cannot overwrite a newer purchase
#   • an older write cannot overwrite a newer measured set
#
# Local socket only. Never reads a remote connection string.
# Usage: bash supabase/tests/verify-0011.sh
# ═════════════════════════════════════════════════════════════
set -u
cd "$(dirname "$0")/../.."

DB="ruchi_verify_0011_$$"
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
         0008_cost_completeness 0009_household 0010_household_sync \
         0011_household_concurrent_stock; do
  qf "supabase/migrations/$m.sql" >/dev/null 2>&1 || { say "FAIL: $m apply failed"; exit 1; }
done
pass "migrations 0001→0011 apply cleanly"

if qf supabase/migrations/0011_household_concurrent_stock.sql >/dev/null 2>&1; then
  pass "0011 is idempotent (second apply ok)"
else
  fail "0011 second apply failed"
fi

UA=aaaaaaaa-1111-1111-1111-111111111111
UB=bbbbbbbb-2222-2222-2222-222222222222
UC=cccccccc-3333-3333-3333-333333333333
q "insert into auth.users (id, email) values ('$UA','a@test.dev'), ('$UB','b@test.dev'), ('$UC','c@test.dev')" >/dev/null

stock() { q "select trim_scale(quantity)::text from public.pantry_items where user_id='${2:-$UA}' and ingredient_id='$1'"; }
purchases() { q "select count(*) from public.grocery_purchases where user_id='${1:-$UA}'"; }
spend() { q "select coalesce(sum(amount_paise),0) from public.expense_records where user_id='${1:-$UA}'"; }

A2='[{"ingredientId":"rice","name":"Rice","quantity":2000,"unit":"g"}]'
B3='[{"ingredientId":"rice","name":"Rice","quantity":3000,"unit":"g"}]'

# ── scenario 1: 1 kg start, A buys 2 kg, B buys 3 kg ────────
tx "$UA" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
[ "$(stock rice)" = "1000" ] && pass "starts at 1 kg of rice" || fail "start stock=$(stock rice)"

r1=$(tx "$UA" "select public.apply_household_purchase('purchase-a',12000,'$A2'::jsonb,'A rice',now() - interval '20 minutes')")
r2=$(tx "$UA" "select public.apply_household_purchase('purchase-b',18000,'$B3'::jsonb,'B rice',now() - interval '10 minutes')")
[ "$r1" = "applied" ] && [ "$r2" = "applied" ] && pass "both offline purchases apply" || fail "r1='$r1' r2='$r2'"

[ "$(stock rice)" = "6000" ] && pass "reconnect A then B converges to 6 kg" || fail "stock=$(stock rice)"
[ "$(purchases)" = "2" ] && pass "two purchase rows" || fail "purchases=$(purchases)"
[ "$(spend)" = "30000" ] && pass "spending is ₹300" || fail "spend=$(spend)"

replay1=$(tx "$UA" "select public.apply_household_purchase('purchase-a',12000,'$A2'::jsonb,'A rice',now() - interval '20 minutes')")
replay2=$(tx "$UA" "select public.apply_household_purchase('purchase-b',18000,'$B3'::jsonb,'B rice',now() - interval '10 minutes')")
[ "$replay1" = "duplicate" ] && [ "$replay2" = "duplicate" ] && pass "replayed purchases return duplicate" || fail "replay1='$replay1' replay2='$replay2'"
[ "$(stock rice)" = "6000" ] && pass "replay keeps 6 kg" || fail "stock after replay=$(stock rice)"
[ "$(spend)" = "30000" ] && pass "replay keeps ₹300 spent" || fail "spend after replay=$(spend)"

# ── scenario 2: reverse reconnect order on a fresh user ─────
tx "$UB" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UB" "select public.apply_household_purchase('purchase-b',18000,'$B3'::jsonb,'B rice',now() - interval '10 minutes')" >/dev/null
tx "$UB" "select public.apply_household_purchase('purchase-a',12000,'$A2'::jsonb,'A rice',now() - interval '20 minutes')" >/dev/null
[ "$(stock rice "$UB")" = "6000" ] && pass "reverse order also converges to 6 kg" || fail "reverse stock=$(stock rice "$UB")"
[ "$(purchases "$UB")" = "2" ] && pass "reverse order has two purchases" || fail "reverse purchases=$(purchases "$UB")"
[ "$(spend "$UB")" = "30000" ] && pass "reverse order spends ₹300" || fail "reverse spend=$(spend "$UB")"

# ── unit handling ───────────────────────────────────────────
tx "$UC" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UC" "select public.apply_household_purchase('purchase-kg',6000,'[{\"ingredientId\":\"rice\",\"quantity\":2,\"unit\":\"kg\"}]'::jsonb)" >/dev/null
[ "$(stock rice "$UC")" = "3000" ] && pass "a 2 kg purchase adds 2000 g to a g pantry" || fail "kg purchase stock=$(stock rice "$UC")"

tx "$UC" "select public.apply_household_purchase('purchase-pieces',3000,'[{\"ingredientId\":\"rice\",\"quantity\":2,\"unit\":\"piece\"}]'::jsonb)" >/dev/null
[ "$(stock rice "$UC")" = "3000" ] && pass "an incomparable unit keeps the stored balance" || fail "piece purchase stock=$(stock rice "$UC")"
[ "$(purchases "$UC")" = "2" ] && pass "an incomparable unit still records the purchase" || fail "purchases=$(purchases "$UC")"

# ── offline purchase + confirmed cooking deduction ──────────
D=dddddddd-4444-4444-4444-444444444444
q "insert into auth.users (id, email) values ('$D','d@test.dev')" >/dev/null
tx "$D" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$D" "select public.apply_household_purchase('purchase-d',6000,'$A2'::jsonb)" >/dev/null
c1=$(tx "$D" "select public.apply_household_consumption('cook-1','[{\"ingredientId\":\"rice\",\"quantity\":500,\"unit\":\"g\"}]'::jsonb,'Pappu')")
[ "$c1" = "applied" ] && pass "confirmed cooking deduction applies" || fail "consumption returned '$c1'"
[ "$(stock rice "$D")" = "2500" ] && pass "3 kg minus 500 g leaves 2.5 kg" || fail "after cook stock=$(stock rice "$D")"

c2=$(tx "$D" "select public.apply_household_consumption('cook-1','[{\"ingredientId\":\"rice\",\"quantity\":500,\"unit\":\"g\"}]'::jsonb,'Pappu')")
[ "$c2" = "duplicate" ] && pass "a replayed deduction returns duplicate" || fail "replay returned '$c2'"
[ "$(stock rice "$D")" = "2500" ] && pass "a replayed deduction does not deduct twice" || fail "after replay stock=$(stock rice "$D")"

tx "$D" "select public.apply_household_consumption('cook-2','[{\"ingredientId\":\"rice\",\"quantity\":4,\"unit\":\"kg\"}]'::jsonb,'Big pot')" >/dev/null
[ "$(stock rice "$D")" = "0" ] && pass "over-consumption clamps at 0, never negative" || fail "clamped stock=$(stock rice "$D")"

# ── delayed measured set vs a newer purchase ────────────────
E=eeeeeeee-5555-5555-5555-555555555555
q "insert into auth.users (id, email) values ('$E','e@test.dev')" >/dev/null
tx "$E" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$E" "select public.apply_household_purchase('purchase-late',12000,'$A2'::jsonb,'late',now() - interval '5 minutes')" >/dev/null
tx "$E" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '20 minutes',null)" >/dev/null
stock_e=$(q "select trim_scale(quantity)::text from public.pantry_items where user_id='$E' and ingredient_id='rice'")
[ "$stock_e" = "3000" ] && pass "a delayed measured set cannot overwrite a newer purchase" || fail "delayed set left $stock_e"

tx "$E" "select public.apply_pantry_item('rice','Rice',4000,'g','rice-grains','pantry',null,null,null,now(),null)" >/dev/null
stock_e=$(q "select trim_scale(quantity)::text from public.pantry_items where user_id='$E' and ingredient_id='rice'")
[ "$stock_e" = "4000" ] && pass "a newer measured set is applied" || fail "measured set left $stock_e"

# an edit right after another edit is accepted (trigger no longer bumps
# the stored timestamp past the client's clock)
ts1=$(q "select updated_at from public.pantry_items where user_id='$E' and ingredient_id='rice'")
tx "$E" "select public.apply_pantry_item('rice','Rice',4500,'g','rice-grains','pantry',null,null,null,now() + interval '2 seconds',null)" >/dev/null
stock_e=$(q "select trim_scale(quantity)::text from public.pantry_items where user_id='$E' and ingredient_id='rice'")
[ "$stock_e" = "4500" ] && pass "a quick follow-up edit is not rejected" || fail "follow-up edit left $stock_e"

# ── isolation + anon ────────────────────────────────────────
seen=$(tx "$D" "select count(*) from public.pantry_items where user_id = '$UA'")
[ "$seen" = "0" ] && pass "user D cannot read user A's pantry" || fail "user D saw $seen of A's rows"
[ "$(spend "$D")" = "6000" ] && pass "a deduction is not recorded as spending" || fail "user D spend=$(spend "$D")"

anon=$(psql -qAt -d "$DB" -c "begin; set local role anon; select public.apply_household_consumption('x','[]'::jsonb); commit;" 2>&1)
case "$anon" in
  *"permission denied"*) pass "anon cannot call the consumption function" ;;
  *) fail "anon call was allowed: $anon" ;;
esac

say ""
if [ "$FAILS" -eq 0 ]; then
  say "ALL 0011 CHECKS PASSED"
  exit 0
fi
say "$FAILS CHECK(S) FAILED"
exit 1
