#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
# RUCHI migration 0008 verification (cost completeness)
# ═════════════════════════════════════════════════════════════
# Runs migrations 0001→0008 against a throwaway local Postgres with the
# Supabase emulation (auth.users, auth.uid() from request.jwt.claim.sub,
# client sessions as the non-owner role) and asserts the verified-savings
# contract:
#   • 0001→0008 apply cleanly in order; 0008 is idempotent
#   • history seeded BEFORE the migration keeps every stored value
#     byte-identical, and its completeness is NULL afterwards (no backfill)
#   • cooking counts and streaks are numerically identical to the 0007 view
#   • only cost_complete = TRUE rows reach total_saved; FALSE and NULL rows
#     land in unverified_saved
#   • verified_meals counts TRUE rows, so "no verified data" and "₹0 verified"
#     are distinguishable
#   • exactly ONE record_cooking_completion function exists, and a 10-argument
#     call (what a deployed pre-0008 client sends) still records a cook as
#     unknown
#   • 11-argument calls persist TRUE / FALSE verbatim; a duplicate session
#     token returns 'duplicate' and writes nothing
#   • both writers obey the same rule (RPC and direct completed_meals insert)
#   • view shape keeps ordinals 1-6 and appends 7-8; security_invoker stays on
#   • user isolation, anonymous refusal, unchanged base-table grants/policies
#   • rollback to the 0007 view + the 0003 function restores the old numbers
#     with no data loss, and re-applying 0008 restores the verified numbers
#
# 0008 drops and recreates the write path, so it is applied with `psql -1`
# (one transaction) exactly as a migration runner must.
#
# Results print as PASS/FAIL lines; exit 1 if any FAIL.
# Uses ONLY a local socket connection. Never reads a connection string from
# the environment and never contacts a remote project.
#
# Usage: bash supabase/tests/verify-0008.sh
# ═════════════════════════════════════════════════════════════
set -u
cd "$(dirname "$0")/../.."   # repo root

DB="ruchi_verify_0008_$$"
FAILS=0
TMP="$(mktemp -d)"
ROLLBACK_VIEW="$TMP/0007_view.sql"
ROLLBACK_FN="$TMP/0003_fn.sql"

say()  { printf '%s\n' "$*"; }
pass() { say "PASS: $*"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }

q()  { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
qf() { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
# Single transaction, for the migration that replaces a function.
qf1() { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -1 -f "$1"; }

# A committed client transaction as `authenticated` with an identity.
tx() { # $1 = user uuid, $2 = SQL
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
    -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$1'; $2; commit;"
}
tx_anon() {
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
    -c "begin; set local role authenticated; reset request.jwt.claim.sub; $1; commit;"
}

cleanup() {
  psql -q -d postgres -c "drop database if exists \"$DB\"" >/dev/null 2>&1
  rm -rf "$TMP"
}
trap cleanup EXIT

# ── 0. throwaway DB + emulation + migrations 0001→0007 ───────
psql -q -d postgres -c "create database \"$DB\"" >/dev/null || { say "FAIL: cannot create test db"; exit 1; }
qf supabase/tests/local_emulation.sql >/dev/null || { say "FAIL: emulation scaffold failed"; exit 1; }

for m in 0001_ruchi_init 0002_beta_feedback 0003_cooking_stats 0004_notification_prefs \
         0005_notification_send_log 0006_notification_ledger 0007_cooking_stats_dedupe; do
  qf "supabase/migrations/$m.sql" >/dev/null 2>&1 || { say "FAIL: $m apply failed"; exit 1; }
done
pass "migrations 0001→0007 apply cleanly (pre-0008 baseline)"

pre_shape=$(q "select string_agg(ordinal_position || ':' || column_name || ':' || data_type, ',' order by ordinal_position)
                 from information_schema.columns
                where table_schema='public' and table_name='cooking_stats'")
[ "$pre_shape" = "1:user_id:uuid,2:meals_cooked:integer,3:total_saved:integer,4:last_completed_at:timestamp with time zone,5:longest_streak:integer,6:current_streak:integer" ] \
  && pass "baseline view has the 0007 six-column shape" \
  || fail "baseline view shape unexpected: $pre_shape"

# Object counts that 0008 must not disturb.
pol_before=$(q "select count(*) from pg_policies
                 where schemaname='public' and tablename in ('completed_meals','cooking_completions')")
grants_before=$(q "select count(*) from information_schema.role_table_grants
                    where table_schema='public'
                      and table_name in ('completed_meals','cooking_completions')")

# ── 1. seed history BEFORE 0008 (pre-migration state) ────────
UH=11111111-1111-1111-1111-111111111111   # RPC (10-arg) + its legacy mirror
UI=22222222-2222-2222-2222-222222222222   # legacy-only migrated history

q "insert into auth.users (id, email) values ('$UH','h@test.dev'), ('$UI','i@test.dev')" >/dev/null

# The pre-0008 RPC is the only way a completion row is written (client posture).
rpc() { # $1 user, $2 token, $3 recipe, $4 completed_at, $5 local_date, $6 cost, $7 delivery
  tx "$1" "select public.record_cooking_completion(
    '$2','$3','$3','$4','$5',1,20,400,$6,$7)"
}
# Post-0008 RPC with an explicit completeness state ($8 = true|false).
rpc_c() { # $1..$7 as above, $8 completeness
  tx "$1" "select public.record_cooking_completion(
    '$2','$3','$3','$4','$5',1,20,400,$6,$7,$8)"
}
# Direct table insert, exactly what insertCompletedMeals() does.
legacy() { # $1 user, $2 recipe, $3 completed_at, $4 local_date, $5 cost, $6 savings, [$7 cost_complete]
  local cols="user_id, recipe_id, recipe_name, completed_at, local_date, servings, protein_g, calories, cost_inr, savings_inr"
  local vals="'$1','$2','$2','$3','$4',1,20,400,$5,$6"
  if [ "$#" -ge 7 ]; then cols="$cols, cost_complete"; vals="$vals, $7"; fi
  tx "$1" "insert into public.completed_meals ($cols) values ($vals)" >/dev/null
}

r=$(rpc "$UH" "tok-uh-1" "paneer-egg-bhurji" "2026-09-16 12:00:00+00" "2026-09-16" 82 303)
[ "$r" = "recorded" ] && pass "UH: pre-0008 RPC records the completion" || fail "UH: RPC returned '$r'"
legacy "$UH" "paneer-egg-bhurji" "2026-09-16 12:00:00+00" "2026-09-16" 82 221
legacy "$UI" "dal-tadka" "2026-09-10 13:00:00+00" "2026-09-10" 60 100
legacy "$UI" "poha"      "2026-09-11 09:00:00+00" "2026-09-11" 25 50

# Pre-migration aggregates, and a byte-level snapshot of every stored value.
stats6() { q "select meals_cooked || '|' || total_saved || '|' ||
                    coalesce(to_char(last_completed_at at time zone 'UTC','YYYY-MM-DD'),'-') || '|' ||
                    longest_streak || '|' || current_streak
               from public.cooking_stats where user_id='$1'"; }
pre_uh=$(stats6 "$UH")
pre_ui=$(stats6 "$UI")
[ "$pre_uh" = "1|221|2026-09-16|1|0" ] && pass "UH pre-0008 aggregate is $pre_uh" \
  || fail "UH pre-0008 aggregate unexpected: $pre_uh"
[ "$pre_ui" = "2|150|2026-09-11|2|0" ] && pass "UI pre-0008 aggregate is $pre_ui" \
  || fail "UI pre-0008 aggregate unexpected: $pre_ui"

snapshot() { # $1 table, $2 extra column expression handled by caller
  q "select coalesce(string_agg(
         id::text || '|' || recipe_id || '|' || cost_inr || '|' || savings_inr || '|' ||
         to_char(completed_at at time zone 'UTC','YYYY-MM-DD HH24:MI:SS') || '|' ||
         local_date || '|' || servings || '|' || protein_g || '|' || calories,
         ',' order by id), '')
       from public.$1 where user_id in ('$UH','$UI')"
}
snap_completions=$(snapshot cooking_completions)
snap_legacy=$(snapshot completed_meals)
[ -n "$snap_completions" ] && [ -n "$snap_legacy" ] \
  && pass "pre-migration rows snapshotted (1 session, 3 legacy)" \
  || fail "pre-migration snapshot empty"

# ── 2. apply 0008 (single transaction, as a runner must) ─────
if qf1 supabase/migrations/0008_cost_completeness.sql >/dev/null 2>&1; then
  pass "0008 applies as one transaction"
else
  say "FAIL: 0008 apply failed — aborting"
  exit 1
fi

if qf1 supabase/migrations/0008_cost_completeness.sql >/dev/null 2>&1; then
  pass "0008 is idempotent (second apply ok)"
else
  fail "0008 second apply failed"
fi

# ── 3. schema contract ──────────────────────────────────────
for t in cooking_completions completed_meals; do
  meta=$(q "select data_type || '|' || is_nullable || '|' || coalesce(column_default,'<none>')
              from information_schema.columns
             where table_schema='public' and table_name='$t' and column_name='cost_complete'")
  case "$meta" in
    "boolean|YES|<none>") pass "$t.cost_complete is boolean, nullable, NO default" ;;
    "") fail "$t.cost_complete missing" ;;
    *) fail "$t.cost_complete wrong shape: $meta" ;;
  esac
done

shape=$(q "select string_agg(ordinal_position || ':' || column_name || ':' || data_type, ',' order by ordinal_position)
             from information_schema.columns
            where table_schema = 'public' and table_name = 'cooking_stats'")
EXPECTED_SHAPE="1:user_id:uuid,2:meals_cooked:integer,3:total_saved:integer,4:last_completed_at:timestamp with time zone,5:longest_streak:integer,6:current_streak:integer,7:unverified_saved:integer,8:verified_meals:integer"
[ "$shape" = "$EXPECTED_SHAPE" ] \
  && pass "view has 8 columns; ordinals 1-6 unchanged in name and type" \
  || fail "view shape changed: $shape"

invoker=$(q "select reloptions::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname = 'cooking_stats'")
case "$invoker" in
  *security_invoker=true*) pass "security_invoker remains enabled" ;;
  *) fail "security_invoker missing (reloptions=$invoker)" ;;
esac

g=$(q "select count(*) from information_schema.role_table_grants
        where table_schema='public' and table_name='cooking_stats'
          and grantee='authenticated' and privilege_type='SELECT'")
[ "$g" = "1" ] && pass "authenticated retains SELECT on the view" || fail "authenticated SELECT grant missing ($g)"
g=$(q "select count(*) from information_schema.role_table_grants
        where table_schema='public' and table_name='cooking_stats'
          and grantee='anon' and privilege_type='SELECT'")
[ "$g" = "0" ] && pass "anon has no grant on the view" || fail "anon still granted SELECT on the view"

# ── 3b. write-path privileges ───────────────────────────────
# The function is SECURITY DEFINER, so EXECUTE is the only privilege gate before the
# `auth.uid() is null` guard inside it. 0003's `revoke … from anon` left the default PUBLIC
# grant in force; 0008 removes it. These assertions pin the whole posture, and fail if any of
# the three grants regresses.
fn_oid=$(q "select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'record_cooking_completion'")
fn_acl=$(q "select coalesce(proacl::text, '<null>') from pg_proc where oid = $fn_oid")
[ "$(q "select has_function_privilege('authenticated', $fn_oid, 'EXECUTE')")" = "t" ] \
  && pass "authenticated holds EXECUTE on the write path" \
  || fail "authenticated cannot execute the write path (acl=$fn_acl)"
[ "$(q "select has_function_privilege('anon', $fn_oid, 'EXECUTE')")" = "f" ] \
  && pass "anon does not hold EXECUTE on the write path" \
  || fail "anon holds EXECUTE on the write path (acl=$fn_acl)"
pub=$(q "select count(*) from unnest(coalesce((select proacl from pg_proc where oid = $fn_oid), '{}'::aclitem[])) a
          where a::text like '=%'")
[ "$pub" = "0" ] && pass "PUBLIC holds no EXECUTE on the write path (acl=$fn_acl)" \
  || fail "PUBLIC still holds EXECUTE on the write path (acl=$fn_acl)"
err=$(psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
  -c "begin; set local role anon; select public.record_cooking_completion('tok-anon','x','x',now(),current_date,1,0,0,0,0); commit;" 2>&1)
case "$err" in
  *"permission denied"*) pass "a real anon session is refused at the privilege layer, not only by auth.uid()" ;;
  *) fail "anon session was not refused at the privilege layer: $err" ;;
esac

# ── 4. history survives untouched and unverified ────────────
snap_completions_after=$(snapshot cooking_completions)
snap_legacy_after=$(snapshot completed_meals)
[ "$snap_completions_after" = "$snap_completions" ] \
  && pass "pre-existing completion rows are byte-identical (no value rewritten)" \
  || fail "a pre-existing completion value changed"
[ "$snap_legacy_after" = "$snap_legacy" ] \
  && pass "pre-existing legacy rows are byte-identical (savings_inr preserved)" \
  || fail "a pre-existing legacy value changed"

nulls=$(q "select count(*) from (
             select cost_complete from public.cooking_completions where user_id in ('$UH','$UI')
             union all
             select cost_complete from public.completed_meals where user_id in ('$UH','$UI')
           ) r where cost_complete is null")
total=$(q "select (select count(*) from public.cooking_completions where user_id in ('$UH','$UI'))
                + (select count(*) from public.completed_meals where user_id in ('$UH','$UI'))")
[ "$nulls" = "$total" ] && [ "$total" = "4" ] \
  && pass "all 4 historical rows are NULL completeness (no backfill, no inference)" \
  || fail "historical completeness not NULL ($nulls of $total)"

core5() { q "select meals_cooked || '|' ||
                    coalesce(to_char(last_completed_at at time zone 'UTC','YYYY-MM-DD'),'-') || '|' ||
                    longest_streak || '|' || current_streak
               from public.cooking_stats where user_id='$1'"; }
[ "$(core5 "$UH")" = "1|2026-09-16|1|0" ] \
  && pass "UH meals/streaks identical to the 0007 view" || fail "UH meals/streaks changed: $(core5 "$UH")"
[ "$(core5 "$UI")" = "2|2026-09-11|2|0" ] \
  && pass "UI meals/streaks identical to the 0007 view" || fail "UI meals/streaks changed: $(core5 "$UI")"

old_uh_saved=$(printf '%s' "$pre_uh" | cut -d'|' -f2)
old_ui_saved=$(printf '%s' "$pre_ui" | cut -d'|' -f2)

stats8() { # → "meals|saved|last|longest|current|unverified|verified"
  q "select meals_cooked || '|' || total_saved || '|' ||
            coalesce(to_char(last_completed_at at time zone 'UTC','YYYY-MM-DD'),'-') || '|' ||
            longest_streak || '|' || current_streak || '|' ||
            unverified_saved || '|' || verified_meals
       from public.cooking_stats where user_id = '$1'"
}
expect8() { # $1 label, $2 user, $3 expected
  got=$(stats8 "$2")
  [ "$got" = "$3" ] && pass "$1 → $got" || fail "$1: expected $3, got ${got:-<no row>}"
}

expect8 "UH historical savings are unverified, not counted" "$UH" "1|0|2026-09-16|1|0|$old_uh_saved|0"
expect8 "UI legacy-only history stays counted, savings unverified" "$UI" "2|0|2026-09-11|2|0|$old_ui_saved|0"

# ── 5. the write path: one function, old and new call shapes ──
n=$(q "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname='public' and p.proname='record_cooking_completion'")
[ "$n" = "1" ] && pass "exactly one record_cooking_completion exists (no ambiguous overload)" \
  || fail "$n record_cooking_completion functions exist — 10-arg calls would be ambiguous"

UA=33333333-3333-3333-3333-333333333333   # explicit TRUE
UB=44444444-4444-4444-4444-444444444444   # explicit FALSE
UC=55555555-5555-5555-5555-555555555555   # old client: 10 args, no completeness
UD=66666666-6666-6666-6666-666666666666   # two verified days → streak
UE=77777777-7777-7777-7777-777777777777   # verified session + its legacy mirror
UF=88888888-8888-8888-8888-888888888888   # legacy-only row that states TRUE
UG=99999999-9999-9999-9999-999999999999   # partial session + a TRUE legacy mirror
UH2=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa  # verified row whose saving clamps to 0
UR=bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb   # written during the rollback window

q "insert into auth.users (id, email) values
     ('$UA','a@test.dev'), ('$UB','b@test.dev'), ('$UC','c@test.dev'),
     ('$UD','d@test.dev'), ('$UE','e@test.dev'), ('$UF','f@test.dev'),
     ('$UG','g@test.dev'), ('$UH2','j@test.dev'), ('$UR','r@test.dev')" >/dev/null

# A6 — what a deployed pre-0008 client sends: TEN arguments, no completeness.
r=$(rpc "$UC" "tok-uc-1" "egg-fried-rice" "2026-10-09 20:00:00+00" "2026-10-09" 82 303)
[ "$r" = "recorded" ] && pass "old-client 10-argument call still records the cook" \
  || fail "old-client call returned '$r'"
cc=$(q "select coalesce(cost_complete::text,'NULL') from public.cooking_completions where user_id='$UC'")
[ "$cc" = "NULL" ] && pass "old-client row is NULL completeness (unknown, never complete)" \
  || fail "old-client row completeness is $cc"
sc=$(q "select count(*) from public.cooking_streaks where user_id='$UC' and current_streak=1")
[ "$sc" = "1" ] && pass "old-client cook still advances the streak" || fail "old-client streak not advanced"

# A7 — explicit TRUE / FALSE, and duplicate idempotency.
r=$(rpc_c "$UA" "tok-ua-1" "paneer-egg-bhurji" "2026-10-01 12:00:00+00" "2026-10-01" 82 303 true)
[ "$r" = "recorded" ] && pass "11-argument call with TRUE records" || fail "TRUE call returned '$r'"
cc=$(q "select cost_complete::text from public.cooking_completions where user_id='$UA'")
[ "$cc" = "true" ] && pass "TRUE is persisted verbatim" || fail "TRUE persisted as $cc"

r=$(rpc_c "$UB" "tok-ub-1" "paneer-egg-bhurji" "2026-10-01 12:00:00+00" "2026-10-01" 82 303 false)
cc=$(q "select cost_complete::text from public.cooking_completions where user_id='$UB'")
[ "$r" = "recorded" ] && [ "$cc" = "false" ] && pass "FALSE is persisted verbatim" \
  || fail "FALSE call returned '$r' / stored $cc"

before=$(q "select count(*) from public.cooking_completions where user_id='$UA'")
r=$(rpc_c "$UA" "tok-ua-1" "paneer-egg-bhurji" "2026-10-01 12:00:00+00" "2026-10-01" 82 303 true)
after=$(q "select count(*) from public.cooking_completions where user_id='$UA'")
[ "$r" = "duplicate" ] && [ "$before" = "$after" ] \
  && pass "duplicate session token returns 'duplicate' and writes nothing" \
  || fail "duplicate handling wrong (reply=$r rows=$before→$after)"

# ── 6. the aggregate rule ───────────────────────────────────
expect8 "UA complete cost → verified saving" "$UA" "1|221|2026-10-01|1|0|0|1"
expect8 "UB partial cost → nothing verified, full amount unverified" "$UB" "1|0|2026-10-01|1|0|221|0"
expect8 "UC unknown cost → nothing verified" "$UC" "1|0|2026-10-09|1|0|221|0"

rpc_c "$UD" "tok-ud-1" "khichdi" "2026-10-02 12:00:00+00" "2026-10-02" 40 100 true >/dev/null
rpc_c "$UD" "tok-ud-2" "khichdi" "2026-10-03 19:00:00+00" "2026-10-03" 40 100 true >/dev/null
expect8 "UD verified rows accumulate and keep the streak" "$UD" "2|120|2026-10-03|2|0|0|2"

rpc_c "$UE" "tok-ue-1" "khichdi" "2026-10-06 12:00:00+00" "2026-10-06" 82 303 true >/dev/null
legacy "$UE" "khichdi" "2026-10-06 12:00:00+00" "2026-10-06" 82 221 true
expect8 "UE session + legacy mirror still count once (0007 dedupe kept)" "$UE" "1|221|2026-10-06|1|0|0|1"

legacy "$UF" "poha" "2026-10-05 09:00:00+00" "2026-10-05" 82 221 true
expect8 "UF legacy-only row that states TRUE is verified" "$UF" "1|221|2026-10-05|1|0|0|1"

rpc_c "$UG" "tok-ug-1" "upma" "2026-10-07 12:00:00+00" "2026-10-07" 82 303 false >/dev/null
legacy "$UG" "upma" "2026-10-07 19:00:00+00" "2026-10-07" 82 221 true
expect8 "UG the session row wins the dish-day, so its partial cost governs" "$UG" "1|0|2026-10-07|1|0|221|0"

rpc_c "$UH2" "tok-uh2-1" "masala-omelette" "2026-10-08 09:00:00+00" "2026-10-08" 200 100 true >/dev/null
expect8 "UH2 verified meal with a clamped (0) saving is not ₹0 claimed" "$UH2" "1|0|2026-10-08|1|0|0|1"

# "no verified data" vs "verified zero" must be distinguishable.
none_row=$(q "select count(*) from public.cooking_stats where user_id='$UF' and verified_meals=0")
[ "$none_row" = "0" ] && pass "verified_meals separates 'no verified data' from '₹0 verified'" \
  || fail "verified_meals collapsed the two zero states"

# ── 7. isolation and refusal ────────────────────────────────
own=$(tx "$UA" "select user_id || ':' || meals_cooked from public.cooking_stats")
[ "$own" = "$UA:1" ] && pass "user A reads only its own aggregate" || fail "user A view row wrong: $own"
rows=$(tx "$UA" "select count(*) from public.cooking_stats")
[ "$rows" = "1" ] && pass "user A sees exactly one view row" || fail "user A sees $rows rows"
n=$(tx_anon "select count(*) from public.cooking_stats")
[ "$n" = "0" ] && pass "identityless session reads no aggregate rows" || fail "identityless session saw $n rows"
err=$(psql -qAt -d "$DB" -c "begin; set local role anon; select count(*) from public.cooking_stats; commit;" 2>&1)
case "$err" in
  *"permission denied"*) pass "anonymous role cannot read the view (permission denied)" ;;
  *) fail "anon read not blocked: $err" ;;
esac

# ── 8. unrelated objects unchanged ──────────────────────────
pol_after=$(q "select count(*) from pg_policies
                where schemaname='public' and tablename in ('completed_meals','cooking_completions')")
[ "$pol_before" = "$pol_after" ] && pass "RLS policies on both base tables unchanged ($pol_after)" \
  || fail "policy count changed ($pol_before → $pol_after)"
grants_after=$(q "select count(*) from information_schema.role_table_grants
                   where table_schema='public'
                     and table_name in ('completed_meals','cooking_completions')")
[ "$grants_before" = "$grants_after" ] && pass "table grants on both base tables unchanged ($grants_after)" \
  || fail "grant count changed ($grants_before → $grants_after)"

# ── 9. rollback: 0007 view + 0003 function, then re-apply ────
awk '/^create or replace view public\.cooking_stats as$/{on=1}
     on{print}
     on && /^alter view public\.cooking_stats set \(security_invoker = true\);$/{exit}' \
  supabase/migrations/0007_cooking_stats_dedupe.sql > "$ROLLBACK_VIEW"
# CREATE OR REPLACE VIEW cannot REMOVE columns, so rolling all the way back to
# the six-column 0007 shape requires dropping the view first. It is a terminal
# read surface (nothing selects from it), the only thing lost is its grants,
# and they are re-issued immediately below.
if [ -s "$ROLLBACK_VIEW" ]; then
  q "drop view if exists public.cooking_stats" >/dev/null 2>&1
  if qf "$ROLLBACK_VIEW" >/dev/null 2>&1; then
    q "grant select on public.cooking_stats to authenticated" >/dev/null 2>&1
    q "revoke all on public.cooking_stats from anon" >/dev/null 2>&1
    pass "rollback: 0007 six-column view body re-applies after dropping the view"
  else
    fail "rollback: could not re-apply the 0007 view body"
  fi
else
  fail "rollback: could not extract the 0007 view body"
fi

awk '/^create or replace function public\.record_cooking_completion\(/{on=1}
     on{print}
     on && /^\$\$;$/{exit}' \
  supabase/migrations/0003_cooking_stats.sql > "$ROLLBACK_FN"
q "drop function if exists public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int,boolean)" >/dev/null 2>&1
if [ -s "$ROLLBACK_FN" ] && qf "$ROLLBACK_FN" >/dev/null 2>&1; then
  q "grant execute on function public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int) to authenticated" >/dev/null
  q "revoke execute on function public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int) from anon" >/dev/null
  # Restore the post-0008 posture, not the pre-0008 one: `create function` grants EXECUTE to
  # PUBLIC by default, so a rollback that stopped at the anon revoke would reopen the path.
  q "revoke execute on function public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int) from public" >/dev/null
  pass "rollback: 0003 ten-argument function restored"
  [ "$(q "select has_function_privilege('anon', 'public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int)'::regprocedure, 'EXECUTE')")" = "f" ] \
    && pass "rollback: anon still cannot execute the restored write path" \
    || fail "rollback: anon can execute the restored write path"
else
  fail "rollback: could not restore the 0003 function"
fi

shape=$(q "select count(*) from information_schema.columns
            where table_schema='public' and table_name='cooking_stats'")
[ "$shape" = "6" ] && pass "rollback restores the six-column view" || fail "rollback view has $shape columns"

[ "$(stats6 "$UA")" = "1|221|2026-10-01|1|0" ] \
  && pass "rollback restores the pre-0008 (unqualified) total" || fail "rollback total wrong: $(stats6 "$UA")"
[ "$(stats6 "$UI")" = "2|150|2026-09-11|2|0" ] \
  && pass "rollback leaves historical rows and their savings intact" || fail "rollback history wrong: $(stats6 "$UI")"

# The one dangerous window: a NEW client sending p_cost_complete must fail.
r=$(rpc "$UR" "tok-ur-1" "poha" "2026-10-10 09:00:00+00" "2026-10-10" 82 303)
[ "$r" = "recorded" ] && pass "rollback: an old client keeps recording cooks" \
  || fail "rollback: old-client call returned '$r'"
err=$(psql -qAt -v ON_ERROR_STOP=1 -d "$DB" \
  -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$UR'; select public.record_cooking_completion('tok-ur-2','poha','poha','2026-10-11 09:00:00+00','2026-10-11',1,20,400,82,303,true); commit;" 2>&1)
case "$err" in
  *"does not exist"*|*"Could not choose"*) pass "rollback: an 11-argument call fails (documented rollback window)" ;;
  *) fail "rollback: 11-arg call unexpectedly succeeded: $err" ;;
esac

# No data lost by the round trip.
cc=$(q "select cost_complete::text from public.cooking_completions where user_id='$UA'")
[ "$cc" = "true" ] && pass "rollback retains the completeness values already recorded" \
  || fail "rollback lost a completeness value ($cc)"
ncols=$(q "select count(*) from information_schema.columns
            where table_schema='public' and table_name='cooking_completions' and column_name='cost_complete'")
[ "$ncols" = "1" ] && pass "rollback keeps the cost_complete column (reusable forward)" \
  || fail "rollback dropped the cost_complete column"

if qf1 supabase/migrations/0008_cost_completeness.sql >/dev/null 2>&1; then
  pass "re-applying 0008 after rollback succeeds"
else
  fail "re-applying 0008 after rollback failed"
fi
expect8 "re-applied 0008 restores verified-only savings" "$UA" "1|221|2026-10-01|1|0|0|1"
expect8 "re-applied 0008 keeps the partial row unverified" "$UB" "1|0|2026-10-01|1|0|221|0"
expect8 "rollback-window cook stays unverified" "$UR" "1|0|2026-10-10|1|0|221|0"

n=$(q "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname='public' and p.proname='record_cooking_completion'")
[ "$n" = "1" ] && pass "re-apply leaves exactly one function signature" || fail "$n function signatures remain"

# ── 10. nothing was deleted along the way ──────────────────
n=$(q "select count(*) from public.completed_meals")
s=$(q "select count(*) from public.cooking_completions")
[ "$n" = "6" ] && [ "$s" = "10" ] \
  && pass "every row written during the run still exists (6 legacy, 10 sessions)" \
  || fail "row counts unexpected (legacy=$n, sessions=$s)"

say ""
if [ "$FAILS" -eq 0 ]; then
  say "ALL 0008 CHECKS PASSED"
  exit 0
fi
say "$FAILS CHECK(S) FAILED"
exit 1
