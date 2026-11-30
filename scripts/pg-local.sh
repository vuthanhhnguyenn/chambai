#!/usr/bin/env bash
# Throwaway local Postgres for SQL verification. Usage: pg-local.sh start|stop|psql [args]
set -euo pipefail
BIN=/usr/lib/postgresql/16/bin
DIR=/tmp/pg-cham-bai
PORT=54329
DB=cham_bai
run_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }

case "${1:-}" in
  start)
    if [ ! -d "$DIR/data" ]; then
      mkdir -p "$DIR"; chown postgres "$DIR" 2>/dev/null || true
      run_pg "$BIN/initdb -D $DIR/data --auth=trust -U postgres >/dev/null"
    fi
    if ! run_pg "$BIN/pg_ctl -D $DIR/data status" >/dev/null 2>&1; then
      run_pg "$BIN/pg_ctl -D $DIR/data -l $DIR/log -o '-p $PORT -k $DIR -c listen_addresses=localhost -c max_connections=200' -w start" >/dev/null
    fi
    "$BIN/psql" -h localhost -p $PORT -U postgres -d postgres -tAc "select 1 from pg_database where datname='$DB'" | grep -q 1 \
      || "$BIN/createdb" -h localhost -p $PORT -U postgres $DB
    echo "pg ready on localhost:$PORT db=$DB"
    ;;
  stop)
    [ -d "$DIR/data" ] && run_pg "$BIN/pg_ctl -D $DIR/data -m fast stop" >/dev/null 2>&1 || true
    echo "pg stopped"
    ;;
  psql)
    shift
    exec "$BIN/psql" -h localhost -p $PORT -U postgres -d "${PGDATABASE_OVERRIDE:-$DB}" "$@"
    ;;
  *) echo "usage: $0 start|stop|psql" >&2; exit 2 ;;
esac
