#!/usr/bin/env bash
# Builds the SYNTHETIC "browser" database on the disposable local PostgreSQL (127.0.0.1:54331 only).
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE SUPABASE_DB_URL DATABASE_URL
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
U="postgres://review@127.0.0.1:54331"
psql -XAtq "$U/postgres" -c "drop database if exists browser with (force)" -c "create database browser encoding 'UTF8' template template0 lc_collate 'C' lc_ctype 'C'"
q() { psql -Xq -v ON_ERROR_STOP=1 "$U/browser" "$@"; }
q -f "$ROOT/schema/replica.sql" >/dev/null
q -f "$ROOT/harness/browser/views.sql" >/dev/null
psql -Xq "$U/browser" -f "$ROOT/schema/grants.sql" >/dev/null 2>&1 || true
q -f "$ROOT/tests/seed.sql" >/dev/null
for f in "$ROOT"/migrations/0*.sql; do q -1 -f "$f" >/dev/null; echo "applied $(basename "$f")"; done
q -f "$ROOT/harness/browser/fixture.sql" >/dev/null
psql -XAtq "$U/browser" -c "select 'vendors='||count(*) from vendors" -c "select 'packages='||count(*) from packages"
