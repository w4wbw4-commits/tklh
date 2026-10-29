#!/usr/bin/env bash
# REVIEW-ONLY. Full isolated e2e run: local PostgreSQL 17 + two local auth
# servers (strict / open), then the e2e suite. Loopback only; throwaway data.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLCERT PGSSLKEY PGOPTIONS
PGP="${PGP:-54331}"
pg_isready -h 127.0.0.1 -p "$PGP" -q 2>/dev/null || bash "$ROOT/review/phase1-auth/harness/start-local-postgres.sh" 17 "$PGP" >/dev/null
bash "$HERE/harness/start-local-gotrue.sh" "$PGP" 9998 gotrue_e2e false true > /tmp/review-e2e-strict.env
bash "$HERE/harness/start-local-gotrue.sh" "$PGP" 9997 gotrue_e2e_open true false > /tmp/review-e2e-open.env
set -a
. /tmp/review-e2e-strict.env; STRICT_URL=$GOTRUE_URL; STRICT_SECRET=$GOTRUE_JWT_SECRET; STRICT_DB=$GOTRUE_DB_URL
. /tmp/review-e2e-open.env;   OPEN_URL=$GOTRUE_URL;   OPEN_SECRET=$GOTRUE_JWT_SECRET;   OPEN_DB=$GOTRUE_DB_URL
set +a
cd "$ROOT" && bunx vitest run --config review/phase1b/vitest.e2e.config.ts "$@"
