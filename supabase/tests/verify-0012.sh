#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
# RUCHI migration 0012 verification (ingredient conversions)
# ═════════════════════════════════════════════════════════════
# Applies 0001→0012 to a throwaway local Postgres with the Supabase
# emulation and asserts that purchases and deductions in a different
# dimension now update stock when the catalog has evidence, and still
# keep the stored balance when it does not.
#
#   • 0012 applies after 0011 and is idempotent
#   • the evidence table is readable by authenticated users, not by anon
#   • same-dimension, mass↔volume, mass↔count and mass↔packet convert
#   • a purchase of eggs in dozen adds grams to a g pantry
#   • a purchase of oil in tbsp adds grams to a g pantry
#   • a purchase of noodles in packet adds grams to a g pantry
#   • a first purchase into an unknown balance converts to the stored unit
#   • a purchase with no evidence (rice in pieces) keeps the stored balance
#   • a cooking deduction of eggs in pieces subtracts from a g pantry
#
# Local socket only. Never reads a remote connection string.
# Usage: bash supabase/tests/verify-0012.sh
# ═════════════════════════════════════════════════════════════
set -u
cd "$(dirname "$0")/../.."

DB="ruchi_verify_0012_$$"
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
         0011_household_concurrent_stock 0012_ingredient_conversions; do
  qf "supabase/migrations/$m.sql" >/dev/null 2>&1 || { say "FAIL: $m apply failed"; exit 1; }
done
pass "migrations 0001→0012 apply cleanly"

if qf supabase/migrations/0012_ingredient_conversions.sql >/dev/null 2>&1; then
  pass "0012 is idempotent (second apply ok)"
else
  fail "0012 second apply failed"
fi

n=$(q "select count(*) from public.ingredient_conversions")
[ "$n" = "57" ] && pass "57 ingredient conversion rows are seeded" || fail "seed rows=$n"

# ── direct conversion checks ────────────────────────────────
conv() {
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
    -c "begin; set local role authenticated; select coalesce(trim_scale(round(public.ruchi_convert_ingredient_quantity('$1', $2, '$3', '$4'), 3))::text, 'null'); commit;" \
    | tail -1
}

v=$(conv egg 12 piece g); [ "$v" = "600" ] && pass "12 eggs = 600 g" || fail "12 eggs → $v g"
v=$(conv oil 1 tbsp g); [ "$v" = "13.65" ] && pass "1 tbsp oil = 13.65 g" || fail "1 tbsp oil → $v g"
v=$(conv oil 100 g tbsp); [ "$v" = "7.326" ] && pass "100 g oil ≈ 7.326 tbsp" || fail "100 g oil → $v tbsp"
v=$(conv noodles 1 packet g); [ "$v" = "70" ] && pass "1 noodle packet = 70 g" || fail "1 packet noodles → $v g"
v=$(conv water 100 g ml); [ "$v" = "100" ] && pass "100 g water = 100 ml" || fail "100 g water → $v ml"
v=$(conv rice 1 piece g); [ "$v" = "null" ] && pass "rice in pieces has no evidence (NULL)" || fail "rice piece → $v"

# ── purchase in a different dimension ───────────────────────
UA=aaaaaaaa-1111-1111-1111-111111111111
q "insert into auth.users (id, email) values ('$UA','a@test.dev')" >/dev/null
stock() { q "select trim_scale(quantity)::text from public.pantry_items where user_id='${2:-$UA}' and ingredient_id='$1'"; }

tx "$UA" "select public.apply_pantry_item('egg','Eggs',500,'g','eggs','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UA" "select public.apply_household_purchase('p-eggs',12000,'[{\"ingredientId\":\"egg\",\"name\":\"Eggs\",\"quantity\":1,\"unit\":\"dozen\"}]'::jsonb)" >/dev/null
[ "$(stock egg)" = "1100" ] && pass "1 dozen eggs adds 600 g to a 500 g pantry" || fail "egg stock=$(stock egg)"

tx "$UA" "select public.apply_pantry_item('oil','Oil',100,'g','oils','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UA" "select public.apply_household_purchase('p-oil',6000,'[{\"ingredientId\":\"oil\",\"name\":\"Oil\",\"quantity\":2,\"unit\":\"tbsp\"}]'::jsonb)" >/dev/null
v=$(stock oil)
[ "$v" = "127.3" ] && pass "2 tbsp oil adds 27.3 g to a 100 g pantry" || fail "oil stock=$v"

tx "$UA" "select public.apply_pantry_item('noodles','Instant noodles',100,'g','packaged','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UA" "select public.apply_household_purchase('p-noodles',14000,'[{\"ingredientId\":\"noodles\",\"name\":\"Instant noodles\",\"quantity\":1,\"unit\":\"packet\"}]'::jsonb)" >/dev/null
[ "$(stock noodles)" = "170" ] && pass "1 noodle packet adds 70 g to a 100 g pantry" || fail "noodles stock=$(stock noodles)"

# First purchase into an unknown balance converts to the stored unit.
tx "$UA" "select public.apply_pantry_item('onion','Onions',null,'g','vegetables','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UA" "select public.apply_household_purchase('p-onion',3000,'[{\"ingredientId\":\"onion\",\"name\":\"Onions\",\"quantity\":2,\"unit\":\"piece\"}]'::jsonb)" >/dev/null
[ "$(stock onion)" = "240" ] && pass "a first purchase of 2 onions sets 240 g from an unknown g balance" || fail "onion stock=$(stock onion)"

# Still no evidence: rice in pieces keeps the stored balance.
tx "$UA" "select public.apply_pantry_item('rice','Rice',1000,'g','rice-grains','pantry',null,null,null,now() - interval '30 minutes',null)" >/dev/null
tx "$UA" "select public.apply_household_purchase('p-rice-piece',3000,'[{\"ingredientId\":\"rice\",\"name\":\"Rice\",\"quantity\":2,\"unit\":\"piece\"}]'::jsonb)" >/dev/null
[ "$(stock rice)" = "1000" ] && pass "rice in pieces keeps the stored 1000 g balance" || fail "rice stock=$(stock rice)"
pc=$(q "select count(*) from public.grocery_purchases where user_id='$UA' and idempotency_key='p-rice-piece'")
[ "$pc" = "1" ] && pass "the inconvertible purchase is still recorded" || fail "purchase rows=$pc"

# ── cooking deduction in a different dimension ──────────────
tx "$UA" "select public.apply_pantry_item('butter','Butter',100,'g','dairy','fridge',null,null,null,now() - interval '30 minutes',null)" >/dev/null
c1=$(tx "$UA" "select public.apply_household_consumption('cook-butter','[{\"ingredientId\":\"butter\",\"quantity\":2,\"unit\":\"tbsp\"}]'::jsonb,'Toast')")
[ "$c1" = "applied" ] && pass "a deduction in tbsp applies to a g pantry" || fail "consumption returned '$c1'"
v=$(stock butter)
# 2 tbsp = 30 ml × 0.95 = 28.5 g; 100 − 28.5 = 71.5 g
[ "$v" = "71.5" ] && pass "2 tbsp butter subtracts 28.5 g from 100 g" || fail "butter stock=$v"

c2=$(tx "$UA" "select public.apply_household_consumption('cook-butter','[{\"ingredientId\":\"butter\",\"quantity\":2,\"unit\":\"tbsp\"}]'::jsonb,'Toast')")
[ "$c2" = "duplicate" ] && pass "a replayed deduction returns duplicate" || fail "replay returned '$c2'"
[ "$(stock butter)" = "71.5" ] && pass "a replayed deduction changes nothing" || fail "butter after replay=$(stock butter)"

# ── access control ──────────────────────────────────────────
anon=$(psql -qAt -d "$DB" -c "begin; set local role anon; select count(*) from public.ingredient_conversions; commit;" 2>&1)
case "$anon" in
  *"permission denied"*) pass "anon cannot read the conversion table" ;;
  *) fail "anon read was allowed: $anon" ;;
esac

anonf=$(psql -qAt -d "$DB" -c "begin; set local role anon; select public.ruchi_convert_ingredient_quantity('oil',1,'tbsp','g'); commit;" 2>&1)
case "$anonf" in
  *"permission denied"*) pass "anon cannot call the conversion function" ;;
  *) fail "anon call was allowed: $anonf" ;;
esac

say ""
if [ "$FAILS" -eq 0 ]; then
  say "ALL 0012 CHECKS PASSED"
  exit 0
fi
say "$FAILS CHECK(S) FAILED"
exit 1
