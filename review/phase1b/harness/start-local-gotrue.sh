#!/usr/bin/env bash
# REVIEW-ONLY. Starts a DISPOSABLE auth server (Supabase Auth / GoTrue, from
# nixpkgs#gotrue-supabase) on loopback, backed by a throwaway database on the
# local review PostgreSQL started by ../../phase1-auth/harness/start-local-postgres.sh.
# Nothing here talks to the hosted project. The JWT secret is random per run.
#
# Usage: start-local-gotrue.sh <pg_port> <auth_port> <db_name> <autoconfirm:true|false> <disable_signup:true|false>
# Prints GOTRUE_URL / GOTRUE_JWT_SECRET / GOTRUE_DB_URL for the e2e tests.
set -euo pipefail
PGPORT_LOCAL="${1:-54331}"; AUTH_PORT="${2:-9998}"; DB="${3:-gotrue_e2e}"
AUTOCONFIRM="${4:-false}"; DISABLE_SIGNUP="${5:-false}"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLCERT PGSSLKEY PGOPTIONS
case "$DB" in *supabase*|*pooler*|*lovable*) echo "refusing non-review database name" >&2; exit 1;; esac

GOTRUE_BIN="${GOTRUE_BIN:-$(nix build --no-link --print-out-paths nixpkgs#gotrue-supabase)/bin/auth}"
PSQL="${PSQL:-$(nix shell nixpkgs#postgresql_17 -c bash -c 'command -v psql')}"
DIR="/tmp/review-gotrue-$AUTH_PORT"; mkdir -p "$DIR"
P() { "$PSQL" -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$PGPORT_LOCAL" -U review "$@"; }

# Guard: must be the isolated loopback review server (no platform ledgers).
if [ "$(P -d postgres -tAc "select count(*) from pg_namespace where nspname in ('supabase_migrations','drizzle')")" != "0" ]; then
  echo "target looks like a real project database — refusing" >&2; exit 1
fi
# Fresh every start: stop a previous server on this port, recreate its database.
if [ -f "$DIR/pid" ]; then kill "$(cat "$DIR/pid")" 2>/dev/null || true; sleep 0.5; fi
P -d postgres -c "drop database if exists $DB with (force)" >/dev/null
P -d postgres -c "create database $DB" >/dev/null
P -d "$DB" -f "$(dirname "$0")/gotrue-roles.sql" >/dev/null

SECRET="$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 48)"
export GOTRUE_API_HOST=127.0.0.1 PORT="$AUTH_PORT" API_EXTERNAL_URL="http://127.0.0.1:$AUTH_PORT"
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:$PGPORT_LOCAL/$DB?sslmode=disable"
export GOTRUE_DB_NAMESPACE=auth GOTRUE_SITE_URL=http://localhost:8080 GOTRUE_URI_ALLOW_LIST="http://localhost:8080/**"
export GOTRUE_JWT_SECRET="$SECRET" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated
export GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role
export GOTRUE_DISABLE_SIGNUP="$DISABLE_SIGNUP" GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_EXTERNAL_PHONE_ENABLED=false
export GOTRUE_MAILER_AUTOCONFIRM="$AUTOCONFIRM" GOTRUE_MAILER_OTP_EXP=3600 GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED=true
# SMTP points at a closed loopback port on purpose: no mail can leave the machine.
export GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT="${REVIEW_SMTP_PORT:-1}" GOTRUE_SMTP_ADMIN_EMAIL=noreply@example.invalid
# Optional REVIEW_SMTP_PORT: a local mail sink (../../p0-identity-domain/harness/smtp-sink.py). Loopback only.
export GOTRUE_SMTP_MAX_FREQUENCY=1s
export GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=10
export GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 GOTRUE_RATE_LIMIT_VERIFY=100000 GOTRUE_RATE_LIMIT_TOKEN_REFRESH=100000 GOTRUE_RATE_LIMIT_OTP=100000
export GOTRUE_LOG_LEVEL=warn

"$GOTRUE_BIN" migrate > "$DIR/migrate.log" 2>&1
nohup "$GOTRUE_BIN" serve > "$DIR/serve.log" 2>&1 &
echo $! > "$DIR/pid"
for _ in $(seq 1 40); do curl -fsS "http://127.0.0.1:$AUTH_PORT/health" >/dev/null 2>&1 && break; sleep 0.25; done
curl -fsS "http://127.0.0.1:$AUTH_PORT/health" >/dev/null
echo "GOTRUE_URL=http://127.0.0.1:$AUTH_PORT"
echo "GOTRUE_JWT_SECRET=$SECRET"
echo "GOTRUE_DB_URL=postgres://review@127.0.0.1:$PGPORT_LOCAL/$DB"
