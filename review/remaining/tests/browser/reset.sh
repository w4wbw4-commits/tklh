#!/usr/bin/env bash
# Rebuilds the synthetic browser DB with every candidate (018–026, 028; 027 needs storage). Loopback only.
set -euo pipefail
R="$(cd "$(dirname "$0")/../../.." && pwd)"
bash "$R/harness/reset_browser.sh" \
  "$R/phase2/migrations/018_booking_lifecycle.sql" "$R/phase3/migrations/019_security_hardening.sql" \
  "$R/phase4/migrations/020_audit_trail.sql" "$R/phase6/migrations/021_rls_read_performance.sql" \
  $(ls "$R"/remaining/migrations/02*.sql | grep -v "/027_") 2>&1 | grep -E "^applied|ready|ERROR" || true
