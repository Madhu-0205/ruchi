#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════
# RUCHI migration 0007 verification (cooking_stats dedupe)
# ═════════════════════════════════════════════════════════════
# Runs migrations 0001→0007 against a throwaway local Postgres with
# the Supabase emulation (auth.users, auth.uid() from
# request.jwt.claim.sub, client sessions as the non-owner role) and
# asserts the double-count correction:
#   • 0001→0007 apply cleanly in order; 0007 is idempotent
#   • one RPC completion + its legacy mirror counts ONCE
#   • legacy-only (migrated) history keeps counting
#   • duplicate legacy rows for one dish-day collapse to one
#   • two distinct sessions of the same dish on one day count twice
#   • the KNOWN EDGE CASE (partial RPC + legacy-only second cook of the
#     same dish-day) reports 1, not 2 — asserted explicitly, with both
#     physical rows still present (nothing is deleted)
#   • the view keeps its six columns, names, types and ordinals,
#     including last_completed_at
#   • security_invoker stays enabled and the view is granted to
#     authenticated, revoked from anon
#   • user A's view row never contains user B's rows; an anonymous
#     session cannot read the view at all
#   • rollback to the 0003 view body restores the pre-0007 numbers, and
#     re-applying 0007 returns to the corrected numbers
#
# Seeded data is deterministic (fixed uuids, fixed dates, fixed
# savings) so every expected number below is arithmetic, not a guess.
#
# Results print as PASS/FAIL lines; exit 1 if any FAIL.
# Usage: bash supabase/tests/verify-0007.sh
# ═════════════════════════════════════════════════════════════
set -u
cd "$(dirname "$0")/../.."   # repo root

DB="ruchi_verify_0007_$$"
FAILS=0
TMP="$(mktemp -d)"
ROLLBACK_SQL="$TMP/0003_view.sql"

say()  { printf '%s\n' "$*"; }
pass() { say "PASS: $*"; }
fail() { say "FAIL: $*"; FAILS=$((FAILS+1)); }

q()  { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
qf() { psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }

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
pass "migrations 0001→0007 apply cleanly in order"

if qf supabase/migrations/0007_cooking_stats_dedupe.sql >/dev/null 2>&1; then
  pass "0007 is idempotent (second apply ok)"
else
  fail "0007 second apply failed"
fi

# ── 1. view contract (names, types, ordinals) ────────────────
shape=$(q "select string_agg(ordinal_position || ':' || column_name || ':' || data_type, ',' order by ordinal_position)
             from information_schema.columns
            where table_schema = 'public' and table_name = 'cooking_stats'")
EXPECTED_SHAPE="1:user_id:uuid,2:meals_cooked:integer,3:total_saved:integer,4:last_completed_at:timestamp with time zone,5:longest_streak:integer,6:current_streak:integer"
[ "$shape" = "$EXPECTED_SHAPE" ] \
  && pass "view keeps all six columns with names, types and ordinals" \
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

# ── 2. seed deterministic users and records ──────────────────
UA=11111111-1111-1111-1111-111111111111   # one RPC completion + its legacy mirror
UB=22222222-2222-2222-2222-222222222222   # legacy-only (migrated) history
UC=33333333-3333-3333-3333-333333333333   # duplicate legacy rows, one dish-day
UD=44444444-4444-4444-4444-444444444444   # two genuine sessions, one dish-day
UE=55555555-5555-5555-5555-555555555555   # known edge case: partial RPC

q "insert into auth.users (id, email) values
     ('$UA','a@test.dev'), ('$UB','b@test.dev'), ('$UC','c@test.dev'),
     ('$UD','d@test.dev'), ('$UE','e@test.dev')" >/dev/null

# The RPC is the only way a completion row is written (client posture).
rpc() { # $1 user, $2 token, $3 recipe, $4 completed_at, $5 local_date, $6 cost, $7 delivery
  tx "$1" "select public.record_cooking_completion(
    '$2','$3','$3','$4','$5',1,20,400,$6,$7)"
}

# `insert into completed_meals` as the same authenticated client: this is
# exactly what insertCompletedMeals() does.
legacy() { # $1 user, $2 recipe, $3 completed_at, $4 local_date, $5 cost, $6 savings
  tx "$1" "insert into public.completed_meals
    (user_id, recipe_id, recipe_name, completed_at, local_date, servings, protein_g, calories, cost_inr, savings_inr)
    values ('$1','$2','$2','$3','$4',1,20,400,$5,$6)" >/dev/null
}

# UA — the guaranteed double write: cook via RPC, then the client mirror.
r=$(rpc "$UA" "tok-ua-1" "paneer-egg-bhurji" "2026-09-16 12:00:00+00" "2026-09-16" 82 303)
[ "$r" = "recorded" ] && pass "UA: RPC records the completion" || fail "UA: RPC returned '$r'"
legacy "$UA" "paneer-egg-bhurji" "2026-09-16 12:00:00+00" "2026-09-16" 82 221
n=$(q "select count(*) from public.completed_meals where user_id='$UA'")
[ "$n" = "1" ] && pass "UA: legacy mirror row exists (both stores populated)" || fail "UA: legacy mirror missing"

# UB — history uploaded before the session log existed (legacy only).
legacy "$UB" "dal-tadka" "2026-09-10 13:00:00+00" "2026-09-10" 60 100
legacy "$UB" "poha"      "2026-09-11 09:00:00+00" "2026-09-11" 25 50

# UC — two legacy rows for one dish-day (two devices uploading concurrently).
legacy "$UC" "aloo-paratha" "2026-09-12 08:00:00+00" "2026-09-12" 35 40
legacy "$UC" "aloo-paratha" "2026-09-12 09:00:00+00" "2026-09-12" 35 40

# UD — two genuine sessions, same dish, same day, different tokens.
r=$(rpc "$UD" "tok-ud-1" "khichdi" "2026-09-13 12:00:00+00" "2026-09-13" 40 100)
r2=$(rpc "$UD" "tok-ud-2" "khichdi" "2026-09-13 19:00:00+00" "2026-09-13" 45 100)
[ "$r" = "recorded" ] && [ "$r2" = "recorded" ] \
  && pass "UD: two distinct sessions recorded" || fail "UD: sessions not recorded ($r/$r2)"

# UE — the documented edge case: one session reached the server, the second
# cook of the same dish that day exists only as a legacy row (its RPC failed
# or it came from a client that predates the session log).
r=$(rpc "$UE" "tok-ue-1" "upma" "2026-09-14 12:00:00+00" "2026-09-14" 30 45)
legacy "$UE" "upma" "2026-09-14 19:00:00+00" "2026-09-14" 30 15
[ "$r" = "recorded" ] && pass "UE: edge case seeded (1 session + 1 legacy-only cook)" \
  || fail "UE: RPC returned '$r'"

# ── 3. statistics per scenario ───────────────────────────────
stats() { # $1 user → "meals|saved|last|longest|current"
  q "select meals_cooked || '|' || total_saved || '|' ||
            coalesce(to_char(last_completed_at at time zone 'UTC','YYYY-MM-DD'),'-') || '|' ||
            longest_streak || '|' || current_streak
       from public.cooking_stats where user_id = '$1'"
}
expect_stats() { # $1 label, $2 user, $3 expected "meals|saved|last|longest|current"
  got=$(stats "$2")
  [ "$got" = "$3" ] && pass "$1 → $got" || fail "$1: expected $3, got ${got:-<no row>}"
}

# Scenario 4 — a completion and its mirror are ONE meal (the bug 0007 fixes).
expect_stats "UA completion + legacy mirror counts once" "$UA" "1|221|2026-09-16|1|0"

# Scenario 5 — legacy-only history stays visible (migrated devices keep counting).
expect_stats "UB legacy-only history stays visible" "$UB" "2|150|2026-09-11|2|0"

# Scenario 6 — duplicate legacy rows for one dish-day collapse.
expect_stats "UC duplicate legacy rows collapse to one" "$UC" "1|40|2026-09-12|1|0"

# Scenario 7 — two real sessions of one dish on one day still count twice.
expect_stats "UD two sessions, same dish and day count separately" "$UD" "2|115|2026-09-13|1|0"

# Scenario 8 — KNOWN EDGE CASE, asserted rather than hidden: the legacy row
# is read as the mirror of the recorded session, so the day counts once even
# though it was cooked twice. The truth is 2 / ₹30; the view reports 1 / ₹15.
expect_stats "UE KNOWN EDGE CASE undercounts 2→1 (documented)" "$UE" "1|15|2026-09-14|1|0"
rows=$(q "select count(*) from public.completed_meals where user_id='$UE'")
sessions=$(q "select count(*) from public.cooking_completions where user_id='$UE'")
[ "$rows" = "1" ] && [ "$sessions" = "1" ] \
  && pass "UE edge case deletes nothing (legacy row and session row both retained)" \
  || fail "UE edge case lost a physical row (legacy=$rows, sessions=$sessions)"

# ── 4. isolation ─────────────────────────────────────────────
own=$(tx "$UA" "select user_id || ':' || meals_cooked from public.cooking_stats")
[ "$own" = "$UA:1" ] && pass "user A reads only its own aggregate" || fail "user A view row wrong: $own"

rows=$(tx "$UA" "select count(*) from public.cooking_stats")
[ "$rows" = "1" ] && pass "user A sees exactly one view row" || fail "user A sees $rows rows"

own=$(tx "$UB" "select user_id || ':' || meals_cooked from public.cooking_stats")
[ "$own" = "$UB:2" ] && pass "user B reads only its own aggregate" || fail "user B view row wrong: $own"

n=$(tx_anon "select count(*) from public.cooking_stats")
[ "$n" = "0" ] && pass "identityless session reads no aggregate rows" || fail "identityless session saw $n rows"

err=$(psql -qAt -d "$DB" -c "begin; set local role anon; select count(*) from public.cooking_stats; commit;" 2>&1)
case "$err" in
  *"permission denied"*) pass "anonymous role cannot read the view (permission denied)" ;;
  *) fail "anon read not blocked: $err" ;;
esac

# ── 5. rollback to the 0003 view, then re-apply 0007 ─────────
# Extract the pre-0007 view body from the committed migration instead of
# duplicating it here, so rollback always restores what 0003 actually shipped.
awk '/^create or replace view public\.cooking_stats as$/{on=1}
     on{print}
     on && /^alter view public\.cooking_stats set \(security_invoker = true\);$/{exit}' \
  supabase/migrations/0003_cooking_stats.sql > "$ROLLBACK_SQL"
if [ -s "$ROLLBACK_SQL" ] && qf "$ROLLBACK_SQL" >/dev/null 2>&1; then
  pass "rollback: 0003 view body re-applies"
else
  fail "rollback: could not re-apply the 0003 view body"
fi

# Pre-0007 numbers come back exactly: the double write counts twice again.
expect_stats "rollback restores the double count (UA)" "$UA" "2|442|2026-09-16|1|0"
expect_stats "rollback restores duplicate legacy counting (UC)" "$UC" "2|80|2026-09-12|1|0"
expect_stats "rollback leaves legacy-only history intact (UB)" "$UB" "2|150|2026-09-11|2|0"
expect_stats "rollback counts the edge case twice (UE)" "$UE" "2|30|2026-09-14|1|0"

if qf supabase/migrations/0007_cooking_stats_dedupe.sql >/dev/null 2>&1; then
  pass "re-applying 0007 after rollback succeeds"
else
  fail "re-applying 0007 after rollback failed"
fi
expect_stats "re-applied 0007 corrects UA again" "$UA" "1|221|2026-09-16|1|0"
expect_stats "re-applied 0007 corrects UC again" "$UC" "1|40|2026-09-12|1|0"
expect_stats "re-applied 0007 keeps legacy-only history (UB)" "$UB" "2|150|2026-09-11|2|0"

invoker=$(q "select reloptions::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname = 'cooking_stats'")
case "$invoker" in
  *security_invoker=true*) pass "security_invoker survives rollback + re-apply" ;;
  *) fail "security_invoker lost after rollback + re-apply ($invoker)" ;;
esac

# ── 6. no data was rewritten by any of it ────────────────────
n=$(q "select count(*) from public.completed_meals")
s=$(q "select count(*) from public.cooking_completions")
[ "$n" = "6" ] && [ "$s" = "4" ] \
  && pass "base tables unchanged by the view swap (6 legacy, 4 sessions)" \
  || fail "base table row counts changed (legacy=$n, sessions=$s)"

say ""
if [ "$FAILS" -eq 0 ]; then
  say "ALL 0007 CHECKS PASSED"
  exit 0
fi
say "$FAILS CHECK(S) FAILED"
exit 1
