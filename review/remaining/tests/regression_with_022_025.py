"""Regression: re-run earlier ISOLATED suites UNCHANGED with candidates 022–025 appended after their own
018+ list (only where the suite already loads 018, because 022 builds on 018). Results go to
review/remaining/tests/regression/ so earlier phase evidence files are not overwritten.
  python3 review/remaining/tests/regression_with_022_025.py <suite.py> [args]
"""
import sys, pathlib, runpy
R = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / "harness"))
import isodb

NEW = [p for p in sorted((R / "remaining/migrations").glob("02*.sql")) if not p.name.startswith("027")]   # 027 needs storage; covered by ai_storage_db.py
OUT = R / "remaining/tests/regression"; OUT.mkdir(exist_ok=True)
suite = pathlib.Path(sys.argv[1]).resolve()

_build, _summary = isodb.build, isodb.summary
def build(db, extra=(), fixture=True):
    extra = list(extra)
    if any("018_" in str(p) for p in extra):
        chain = [R/"phase3/migrations/019_security_hardening.sql", R/"phase4/migrations/020_audit_trail.sql", R/"phase6/migrations/021_rls_read_performance.sql"]
        names = {pathlib.Path(p).name for p in extra}
        extra += [p for p in chain + NEW if p.name not in names]
        print("[regression] +", ", ".join(pathlib.Path(p).name[:3] for p in extra))
    return _build(db, extra, fixture)
def summary(path=None):
    return _summary(OUT / (suite.stem + ".results.txt"))
isodb.build, isodb.summary = build, summary

if suite.name == "run_phase1.py":  # Phase 1 runner has its own migration loop
    src = suite.read_text()
    needle = 'sorted((ROOT/"migrations").glob("*.sql"))'
    assert needle in src
    EXTRA = [R/"phase2/migrations/018_booking_lifecycle.sql", R/"phase3/migrations/019_security_hardening.sql",
             R/"phase4/migrations/020_audit_trail.sql", R/"phase6/migrations/021_rls_read_performance.sql"] + NEW
    src = src.replace(needle, needle + " + __EXTRA__")
    import re
    def RW(text):
        if not AUDITED: return text
        out, n = re.subn(r"admin_replace_booking_vendor\('([^']+)','([^']+)'\)", r"admin_reassign_booking('\1','\2','regression run')", text)
        if n: print(f"[regression] {n} reassignment call(s) routed through admin_reassign_booking", file=sys.stderr)
        return out
    AUDITED = "--audited-reassign" in sys.argv
    if AUDITED: sys.argv.remove("--audited-reassign")
    src = re.sub(r"exec\(open\((.+?)\)\.read\(\)\)", r"exec(__RW__(open(\1).read()))", RW(src))
    sys.argv = [str(suite)] + sys.argv[2:]
    exec(compile(src, str(suite), "exec"), {"__name__": "__main__", "__file__": str(suite), "__EXTRA__": EXTRA, "__RW__": RW})
else:
    import re
    src = suite.read_text()
    if "--audited-reassign" in sys.argv:
        # 025 retires direct client calls to admin_replace_booking_vendor; the same step goes through the
        # audited wrapper (reason required). Every other line of the suite is unchanged.
        src, n = re.subn(r"admin_replace_booking_vendor\('(\{[^}]+\})','(\{[^}]+\})'\)", r"admin_reassign_booking('\1','\2','regression run')", src)
        print(f"[regression] {n} reassignment call(s) routed through admin_reassign_booking")
        sys.argv.remove("--audited-reassign")
    sys.argv = [str(suite)] + sys.argv[2:]
    exec(compile(src, str(suite), "exec"), {"__name__": "__main__", "__file__": str(suite)})
