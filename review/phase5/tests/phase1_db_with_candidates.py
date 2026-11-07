"""Runs the Phase 1 DB suites UNCHANGED, but with 018–020 appended to the migration list (regression).
Usage: python3 review/phase5/tests/phase1_db_with_candidates.py run_phase1.py [--with-smart]"""
import sys, pathlib
R = pathlib.Path(__file__).resolve().parents[2]
EXTRA = [R/"phase2/migrations/018_booking_lifecycle.sql", R/"phase3/migrations/019_security_hardening.sql", R/"phase4/migrations/020_audit_trail.sql"]
target = R/"phase1-db/tests"/sys.argv[1]
src = target.read_text()
needle = 'sorted((ROOT/"migrations").glob("*.sql"))'
assert needle in src, "migration loop not found"
src = src.replace(needle, 'sorted((ROOT/"migrations").glob("*.sql")) + __EXTRA__')
sys.argv = [str(target)] + sys.argv[2:]
g = {"__name__": "__main__", "__file__": str(target), "__EXTRA__": EXTRA}
exec(compile(src, str(target), "exec"), g)
