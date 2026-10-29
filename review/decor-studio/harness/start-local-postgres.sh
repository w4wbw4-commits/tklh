#!/usr/bin/env bash
# Starts a DISPOSABLE PostgreSQL on loopback for the integration tests.
# Free, local, no hosted service. Data lives under $DIR and is throwaway.
# Usage: harness/start-local-postgres.sh [16|17] [port]
# Then:  REVIEW_DB_URL=postgres://review@127.0.0.1:<port>/postgres \
#        bunx vitest run --config review/decor-studio/vitest.integration.config.ts
set -euo pipefail
VER="${1:-17}"; PORT="${2:-54330}"; DIR="/tmp/review-pg$VER"
# Never inherit the managed project DB connection variables.
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLCERT PGSSLKEY PGOPTIONS

PGBIN=$(nix shell "nixpkgs#postgresql_$VER" -c bash -c 'dirname "$(command -v initdb)"')
# initdb refuses root; run as an unprivileged uid (sandbox: add a passwd entry if missing).
UIDN=65534
grep -q "^pgreview:" /etc/passwd || { echo "pgreview:x:$UIDN:$UIDN::$DIR:/bin/false" >> /etc/passwd; echo "pgreview:x:$UIDN:" >> /etc/group; }
rm -rf "$DIR"; mkdir -p "$DIR/sock"; chown -R $UIDN:$UIDN "$DIR"
cat > "$DIR/asuser.py" <<'EOF'
import os, sys
os.setgid(65534); os.setuid(65534)
os.environ.clear(); os.environ["PATH"] = sys.argv[1] + ":/usr/bin:/bin"
os.execvp(sys.argv[2], sys.argv[2:])
EOF
python3 "$DIR/asuser.py" "$PGBIN" initdb -D "$DIR/data" -U review --auth=trust > "$DIR/init.log"
python3 "$DIR/asuser.py" "$PGBIN" pg_ctl -D "$DIR/data" -l "$DIR/server.log" \
  -o "-p $PORT -k $DIR/sock -c listen_addresses=127.0.0.1" start > /dev/null
for _ in $(seq 1 30); do "$PGBIN/pg_isready" -h 127.0.0.1 -p "$PORT" -q && break; sleep 0.5; done
"$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U review -d postgres -tAc "select version()"
echo "REVIEW_DB_URL=postgres://review@127.0.0.1:$PORT/postgres"
