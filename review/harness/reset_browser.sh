#!/usr/bin/env bash
# Rebuilds the synthetic "browser" DB (Phase 1 001–017 + fixture) and applies the later isolated
# candidates given as arguments, then reloads PostgREST. Local 127.0.0.1:54331 only.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE SUPABASE_DB_URL DATABASE_URL
HERE="$(cd "$(dirname "$0")" && pwd)"
bash "$HERE/../phase1-db/harness/browser/reset_db.sh"
for f in "$@"; do psql -Xq -v ON_ERROR_STOP=1 -1 "postgres://review@127.0.0.1:54331/browser?sslmode=disable" -f "$f" >/dev/null; echo "applied $(basename "$f")"; done
psql -XAtq "postgres://review@127.0.0.1:54331/browser?sslmode=disable" -c "notify pgrst, 'reload schema'"
sleep 2
for p in $(pgrep -x postgrest); do kill -USR1 "$p"; done
sleep 2; echo "browser db ready"
