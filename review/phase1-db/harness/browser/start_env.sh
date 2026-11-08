#!/usr/bin/env bash
# Starts the ISOLATED app copy: PostgREST (local DB only) + gateway + a COPY of the frontend with the
# review overlay applied, on http://127.0.0.1:8091. The live project src/ is never modified.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE SUPABASE_DB_URL DATABASE_URL
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; PROJECT="$(cd "$ROOT/../.." && pwd)"
ISO=/tmp/tklh-isolated; mkdir -p "$ISO/logs"
# stop previous isolated processes (matched by /proc cmdline; never by shell text)
for p in $(ls /proc | grep -E '^[0-9]+$'); do
  [ "$p" = "$$" ] && continue
  c=$(tr '\0' ' ' < /proc/$p/cmdline 2>/dev/null) || continue
  case "$c" in *"bin/postgrest $ISO/postgrest.conf"*|"bun "*"harness/browser/gateway.ts"*|*"vite --host 127.0.0.1 --port 8091"*) kill "$p" 2>/dev/null || true;; esac
done; sleep 1
SECRET=$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 48); echo "$SECRET" > "$ISO/jwt.secret"
cat > "$ISO/postgrest.conf" <<EOF
db-uri = "postgres://authenticator@127.0.0.1:54331/browser"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$SECRET"
server-host = "127.0.0.1"
server-port = 54410
EOF
PGRST=$(nix build --no-link --print-out-paths nixpkgs#postgrest 2>/dev/null | head -1)/bin/postgrest
setsid env -i PATH="$PATH" HOME=/tmp nohup "$PGRST" "$ISO/postgrest.conf" > "$ISO/logs/postgrest.log" 2>&1 < /dev/null &
setsid env -i PATH="$PATH" HOME=/tmp ISO_JWT_SECRET="$SECRET" nohup bun "$ROOT/harness/browser/gateway.ts" > "$ISO/logs/gateway.log" 2>&1 < /dev/null &

# frontend copy + overlay (review/phase1-db/app-overlay mirrors src/ paths)
rm -rf "$ISO/app"; mkdir -p "$ISO/app"
(cd "$PROJECT" && tar --exclude=./node_modules --exclude=./.git --exclude=./review --exclude=./dist -cf - .) | tar -xf - -C "$ISO/app"
ln -s "$PROJECT/node_modules" "$ISO/app/node_modules"
cp -r "$ROOT/app-overlay/." "$ISO/app/"
# optional later candidate overlay (review/ only), applied on top of the Phase 1 overlay
if [ -n "${EXTRA_OVERLAY:-}" ]; then case "$EXTRA_OVERLAY" in "$PROJECT"/review/*) cp -r "$EXTRA_OVERLAY/." "$ISO/app/"; echo "extra overlay: ${EXTRA_OVERLAY#$PROJECT/}";; *) echo "EXTRA_OVERLAY must live under review/"; exit 1;; esac; fi
ANON=$(ISO_JWT_SECRET="$SECRET" bun -e 'import {createHmac} from "node:crypto";const b=o=>Buffer.from(JSON.stringify(o)).toString("base64url");const h=b({alg:"HS256",typ:"JWT"}),p=b({role:"anon",iss:"isolated",exp:2000000000});console.log(h+"."+p+"."+createHmac("sha256",process.env.ISO_JWT_SECRET).update(h+"."+p).digest("base64url"))')
rm -f "$ISO/app/.env"
cat > "$ISO/app/.env" <<EOF
VITE_SUPABASE_URL=http://127.0.0.1:54400
VITE_SUPABASE_PUBLISHABLE_KEY=$ANON
VITE_SUPABASE_PROJECT_ID=isolated
EOF
# Clean environment: the sandbox exports the hosted backend's VITE_* variables, which Vite would
# otherwise prefer over .env. Only the local gateway values are passed.
cd "$ISO/app" && setsid env -i PATH="$PATH" HOME=/tmp VITE_SUPABASE_URL=http://127.0.0.1:54400 \
  VITE_SUPABASE_PUBLISHABLE_KEY="$ANON" VITE_SUPABASE_PROJECT_ID=isolated nohup npx vite --host 127.0.0.1 --port 8091 --strictPort --force > "$ISO/logs/vite.log" 2>&1 < /dev/null &
for _ in $(seq 1 60); do curl -sf http://127.0.0.1:8091 >/dev/null && curl -sf http://127.0.0.1:54400/__iso/health >/dev/null && break; sleep 1; done
curl -s http://127.0.0.1:54400/__iso/health; echo
# isolation gate: the served client must not mention the hosted backend
if curl -s http://127.0.0.1:8091/src/integrations/supabase/client.ts | grep -q "supabase.co"; then echo "ISOLATION FAILED: hosted backend URL in app copy"; exit 1; fi
echo "isolation gate OK"
