#!/usr/bin/env bash
# Rebuilds the disposable synthetic DB and waits until PostgREST has reloaded its schema cache.
set -euo pipefail
cd "$(dirname "$0")/../.."
bash harness/browser/setup_db.sh > /tmp/setup.txt 2>&1
for p in $(pgrep -x postgrest); do kill -USR1 "$p"; done
ANON=$(grep VITE_SUPABASE_PUBLISHABLE_KEY /tmp/tklh-isolated/app/.env | cut -d= -f2-)
for i in $(seq 1 60); do
  out=$(curl -s -H "apikey: $ANON" "http://127.0.0.1:54400/rest/v1/vendors_public?select=id" || true)
  case "$out" in *0000000000a1*) echo "db ready after ${i}s"; exit 0;; esac
  sleep 1
done
echo "PostgREST did not become ready" >&2; exit 1
