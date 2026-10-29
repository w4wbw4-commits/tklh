#!/usr/bin/env bash
# REVIEW-ONLY. Isolated P0 e2e: local PostgreSQL 17 + local auth server with
# sign-up disabled / auto-confirm off, whose mail goes ONLY to a loopback sink.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLCERT PGSSLKEY PGOPTIONS
PGP="${PGP:-54331}"; SMTP="${SMTP:-2526}"; MAILDIR="/tmp/review-p0-mail"
(exec 3<>"/dev/tcp/127.0.0.1/$PGP") 2>/dev/null || bash "$ROOT/review/phase1-auth/harness/start-local-postgres.sh" 17 "$PGP" >/dev/null
rm -rf "$MAILDIR"; mkdir -p "$MAILDIR"
[ -f /tmp/review-p0-sink.pid ] && kill "$(cat /tmp/review-p0-sink.pid)" 2>/dev/null || true
nohup python3 "$HERE/harness/smtp-sink.py" "$SMTP" "$MAILDIR" > /tmp/review-p0-sink.log 2>&1 & echo $! > /tmp/review-p0-sink.pid
REVIEW_SMTP_PORT="$SMTP" bash "$ROOT/review/phase1b/harness/start-local-gotrue.sh" "$PGP" 9996 gotrue_p0 false true > /tmp/review-p0.env
set -a; . /tmp/review-p0.env; MAIL_URL=$GOTRUE_URL; MAIL_SECRET=$GOTRUE_JWT_SECRET; MAIL_DB=$GOTRUE_DB_URL; MAIL_DIR=$MAILDIR; set +a
cd "$ROOT" && bunx vitest run --config review/p0-identity-domain/vitest.e2e.config.ts "$@"
