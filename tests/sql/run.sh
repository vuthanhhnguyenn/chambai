#!/usr/bin/env bash
# Rebuilds the throwaway DB (auth shim + migrations + seed) and runs the SQL assertions.
# Exits non-zero if anything fails.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PG="bash $ROOT/scripts/pg-local.sh"
BIN=/usr/lib/postgresql/16/bin
PSQL="$BIN/psql -h localhost -p 54329 -U postgres -v ON_ERROR_STOP=1 -X -q"
fail=0

$PG start >/dev/null || { echo "cannot start local postgres"; exit 1; }
$BIN/psql -h localhost -p 54329 -U postgres -d postgres -X -q -c "drop database if exists cham_bai with (force)" -c "create database cham_bai" || exit 1
DBURL="-d cham_bai"

apply() { echo ">> apply $1"; $PSQL $DBURL -f "$1" || { echo "FAILED applying $1"; exit 1; }; }

apply "$ROOT/supabase/tests/auth_shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do [ -e "$f" ] && apply "$f"; done
[ -e "$ROOT/supabase/seed.sql" ] && apply "$ROOT/supabase/seed.sql"
apply "$ROOT/tests/sql/00_fixtures.sql"

for f in "$ROOT"/tests/sql/[1-9]*.sql; do
  echo ">> run $(basename "$f")"
  if ! $PSQL $DBURL -f "$f"; then echo "FAIL: $(basename "$f")"; fail=1; fi
done

# Concurrency: 20 parallel sessions reserving 3 of 50 as service_role.
echo ">> concurrency"
$PSQL $DBURL -c "delete from judge_usage" || fail=1
tmp=$(mktemp -d)
for i in $(seq 1 20); do
  ( $PSQL $DBURL -tA -c "set role service_role" -c "select public.try_reserve_quota(3, 50)" 2>"$tmp/err$i" | grep -E '^(t|f)$' > "$tmp/out$i" ) &
done
wait
trues=$(cat "$tmp"/out* 2>/dev/null | grep -c '^t$')
used=$($PSQL $DBURL -tA -c "select count from judge_usage")
echo "concurrent: true=$trues used=$used (expected 16 / 48)"
if [ "$trues" != 16 ] || [ "$used" != 48 ]; then echo "FAIL: concurrency"; fail=1; fi
rm -rf "$tmp"

# Concurrency: 20 parallel create_submission calls for the same key leave exactly one queued row.
echo ">> concurrency create_submission"
$PSQL $DBURL -c "delete from submissions where student_id = '00000000-0000-0000-0000-0000000000b1'" || fail=1
for i in $(seq 1 20); do
  ( $PSQL $DBURL -tA -c "set role service_role" -c "select public.create_submission('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000d1','cpp','s$i')" >/dev/null 2>&1 ) &
done
wait
queued=$($PSQL $DBURL -tA -c "select count(*) from submissions where student_id='00000000-0000-0000-0000-0000000000b1' and status='queued'")
total=$($PSQL $DBURL -tA -c "select count(*) from submissions where student_id='00000000-0000-0000-0000-0000000000b1'")
echo "concurrent submit: queued=$queued total=$total (expected 1 / 20)"
if [ "$queued" != 1 ] || [ "$total" != 20 ]; then echo "FAIL: create_submission concurrency"; fail=1; fi

if [ $fail -ne 0 ]; then echo "SQL TESTS FAILED"; exit 1; fi
echo "SQL TESTS PASSED"
