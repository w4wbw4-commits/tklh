"""Shared ISOLATED test helpers for phases 2–7.
Talks ONLY to the disposable PostgreSQL at 127.0.0.1:54331 (synthetic data). Fails closed before any test
if the target is not loopback, if hosted-backend variables would leak into psql, or if a non-synthetic
account exists in the target database.
"""
import os, subprocess, sys, pathlib, re

REPO = pathlib.Path(__file__).resolve().parents[2]
P1 = REPO / "review/phase1-db"
HOST, PORT = "127.0.0.1", 54331
PROD_MARKERS = ["tircyaekosvrhzzegrbf", "supabase.co", "supabase.com", "pooler", "tklh.sa", "lovable.app"]
for k in ["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE", "PGSSLMODE", "PGSERVICE", "PGOPTIONS",
          "SUPABASE_DB_URL", "DATABASE_URL"]:
    os.environ.pop(k, None)

def url(db):
    u = f"postgres://review@{HOST}:{PORT}/{db}?sslmode=disable"
    if any(m in u for m in PROD_MARKERS) or not u.startswith("postgres://review@127.0.0.1:54331/"):
        raise SystemExit("ABORT: non-isolated database URL")
    return u

RESULTS = []
def record(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)[:200]))
    print("PASS" if ok else "FAIL", name, "|", str(detail)[:200], flush=True)

def psql(db, sql, uid=None, role="authenticated"):
    pre = ""
    if uid:
        pre = f"select set_config('request.jwt.claim.sub','{uid}',false), set_config('request.jwt.claims','{{\"sub\":\"{uid}\",\"role\":\"authenticated\"}}',false) \\g /dev/null\nset role {role};\n"
    elif role == "anon":
        pre = "set role anon;\n"
    r = subprocess.run(["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", url(db)], input=pre + sql, capture_output=True, text=True)
    err = r.stderr.strip()
    return r.returncode == 0, (r.stdout.strip() if r.returncode == 0 else (err.splitlines()[0] if err else "error"))

def q(db, sql, uid=None, role="authenticated"):
    ok, out = psql(db, sql, uid, role)
    return out if ok else "ERR " + out

def ok(db, name, sql, uid=None, expect=None, role="authenticated"):
    good, out = psql(db, sql, uid, role)
    passed = good and (expect is None or out == expect)
    record(name, passed, out if expect is None else f"got={out!r} want={expect!r}"); return out

def err(db, name, sql, contains="", uid=None, role="authenticated"):
    good, out = psql(db, sql, uid, role)
    record(name, (not good) and contains in out, out)

def run_file(db, path, single_tx=True):
    args = ["psql", "-Xq", "-v", "ON_ERROR_STOP=1"] + (["-1"] if single_tx else []) + [url(db), "-f", str(path)]
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode: raise RuntimeError(f"{path.name}: {r.stderr[:400]}")

def build(db, extra=(), fixture=True):
    """Fresh synthetic DB = live schema replica + Phase 1 001–017 (+ extra candidate migrations)."""
    q("postgres", f"drop database if exists {db} with (force)")
    good, out = psql("postgres", f"create database {db} encoding 'UTF8' template template0 lc_collate 'C' lc_ctype 'C'")
    if not good: raise RuntimeError(out)
    run_file(db, P1 / "schema/replica.sql", single_tx=False)
    run_file(db, P1 / "harness/browser/views.sql", single_tx=False)
    subprocess.run(["psql", "-Xq", url(db), "-f", str(P1 / "schema/grants.sql")], capture_output=True)
    run_file(db, P1 / "tests/seed.sql", single_tx=False)
    for f in sorted((P1 / "migrations").glob("0*.sql")): run_file(db, f)
    if fixture: run_file(db, P1 / "harness/browser/fixture.sql", single_tx=False)
    for f in extra: run_file(db, pathlib.Path(f))
    gate(db)

def gate(db):
    bad = q(db, "select count(*) from auth.users where email not like '%@test.invalid'")
    if bad != "0": raise SystemExit(f"ABORT: non-synthetic accounts in {db}: {bad}")

def summary(path=None):
    passed = sum(1 for r in RESULTS if r[1])
    line = f"SUMMARY {passed}/{len(RESULTS)} passed"
    print(line)
    if path:
        pathlib.Path(path).write_text("\n".join(("PASS " if r[1] else "FAIL ") + r[0] + " | " + r[2] for r in RESULTS) + "\n" + line + "\n")
    return passed == len(RESULTS)

U = {k: f"00000000-0000-0000-0000-0000000000{v}" for k, v in
     dict(c1="c1", c2="c2", b1="b1", b2="b2", b3="b3", adm="ad", a1="a1", a2="a2", a3="a3", a4="a4", a5="a5", a6="a6", a7="a7").items()}
