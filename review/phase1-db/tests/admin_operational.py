"""Phase 1 / 015 admin operational view + full-chain rollback. Loopback-only, synthetic data.
Own database "opsview" on 127.0.0.1:54331. Run: python3 tests/admin_operational.py"""
import os, subprocess, pathlib, json
ROOT = pathlib.Path(__file__).resolve().parent.parent
for k in list(os.environ):
    if k.startswith("PG") or k in ("DATABASE_URL", "SUPABASE_DB_URL"): os.environ.pop(k, None)
BASE = "postgres://review@127.0.0.1:54331"; URL = BASE + "/opsview?sslmode=disable"
H, P, D, CAT = [f"00000000-0000-0000-0000-0000000000a{i}" for i in range(1, 5)]
U, C, ADMIN = [f"00000000-0000-0000-0000-0000000000{x}" for x in ("b1", "c1", "ad")]
results = []
def run(args, url=URL): return subprocess.run(["psql", "-Xq", "-v", "ON_ERROR_STOP=1", url] + args, capture_output=True, text=True, cwd=str(ROOT))
def sql(s, uid=None, role="authenticated"):
    pre = f"set request.jwt.claim.sub='{uid}';set role {role};" if uid else (f"set role {role};" if role == "anon" else "")
    r = subprocess.run(["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", URL, "-c", pre + s], capture_output=True, text=True)
    return r.returncode == 0, r.stdout.strip() if r.returncode == 0 else r.stderr.strip()
def check(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (" | " + str(detail)[:160] if detail else ""), flush=True)

subprocess.run(["psql", "-XAtq", BASE + "/postgres", "-c", "drop database if exists opsview with (force)", "-c",
                "create database opsview encoding 'UTF8' template template0 lc_collate 'C' lc_ctype 'C'"], check=True, capture_output=True)
assert run(["-f", "schema/replica.sql"]).returncode == 0
run(["-f", "schema/grants.sql"]); assert run(["-f", "tests/seed.sql"]).returncode == 0
for f in sorted((ROOT / "migrations").glob("0*.sql")):
    r = run(["-1", "-f", str(f)]); check(f"apply {f.name}", r.returncode == 0, r.stderr[:120])
run(["-c", "insert into profiles(user_id,display_name,phone) values ('%s','عميل وهمي','+966500000101')" % C])

day = "2033-05-10"
meta = lambda **k: json.dumps({"kind": "manual", **k}, ensure_ascii=False).replace("'", "''")
# hall: men manual booking + women closure on the SAME day (one calendar row)
check("setup hall men booking + women closure same day", sql(f"select set_manual_availability('{H}','{day}','booked','booked','blocked','{meta(customer_name='ضيف وهمي', customer_phone='+966500000999', amount=4000, section='men')}')", U)[0])
# photo: two manual slots on one day
check("setup photo two slots", sql(f"insert into vendor_availability(vendor_id,date,status,note) values ('{P}','{day}','booked','{meta(slots=[{'from':'10:00','to':'12:00','customer_name':'أ','amount':300},{'from':'18:00','to':'20:00','customer_name':'ب','amount':500}])}')", U)[0])
# decor: whole-day closure
check("setup decor whole-day closure", sql(f"insert into vendor_availability(vendor_id,date,status,note) values ('{D}','{day}','blocked','{meta(label='صيانة')}')", U)[0])
# platform: catering booking, then a cancelled one
ok, bid = sql(f"insert into bookings(customer_id,vendor_id,event_date,total_price,status) values ('{C}','{CAT}','{day}',700,'pending') returning id", C)
check("setup platform booking", ok, bid)
ok, bid2 = sql(f"insert into bookings(customer_id,vendor_id,event_date,total_price,status) values ('{C}','{CAT}','2033-05-11',700,'pending') returning id", C)
sql(f"update bookings set status='cancelled', cancellation_reason='اختبار' where id='{bid2.splitlines()[0]}'")
pay_before = sql("select coalesce(sum(amount),0)||'|'||count(*) from payments")[1]

ok, out = sql("select kind||'|'||vendor_id||'|'||coalesce(section,'-')||'|'||coalesce(start_time,'-')||'|'||status||'|'||coalesce(customer_name,'-')||'|'||coalesce(amount::text,'-') from admin_operational_bookings('2033-05-01','2033-05-31') where kind<>'manual_history' order by 1", ADMIN)
rows = out.splitlines() if ok else []
check("admin can read the operational view", ok, out[:160])
kinds = [r.split("|")[0] for r in rows]
check("one row per item: 2 platform (1 cancelled), 1+2 manual bookings, 2 closures", kinds.count("customer_booking") == 2 and kinds.count("manual_booking") == 3 and kinds.count("manual_closure") == 2, kinds)
check("hall men row is a manual booking with admin-visible customer", any(r.startswith(f"manual_booking|{H}|men|") and "ضيف وهمي" in r and r.endswith("|4000") for r in rows), [r for r in rows if H in r])
check("hall women row on same day is a closure without customer data", any(r.startswith(f"manual_closure|{H}|women|") and r.endswith("|-|-") for r in rows))
check("photo slots listed separately with their own amounts", any(f"|{P}|-|10:00|" in r and r.endswith("|300") for r in rows) and any(f"|{P}|-|18:00|" in r and r.endswith("|500") for r in rows))
check("decor whole-day closure is a closure, not a booking", any(r.startswith(f"manual_closure|{D}|") for r in rows))
check("cancelled platform booking stays visible as cancelled", any(r.startswith(f"customer_booking|{CAT}") and "|cancelled|" in r for r in rows))
ok, hist = sql("select count(*) from admin_operational_bookings('2033-05-01','2033-05-31') where kind='manual_history'", ADMIN)
check("manual history rows recorded", ok and int(hist) >= 3, hist)
for who, uid, role in [("anon", None, "anon"), ("customer", C, "authenticated"), ("partner", U, "authenticated")]:
    ok, out = sql("select count(*) from admin_operational_bookings()", uid, role)
    check(f"{who} refused", not ok and ("not_authorized" in out or "permission denied" in out), out[:100])
ok, pub = sql(f"select row_to_json(t)::text from availability_for_dates_v2('{day}','{day}') t", None, "anon")
check("public availability exposes no names/phones/amounts", ok and "ضيف" not in pub and "+9665" not in pub and "amount" not in pub, pub[:120])
check("revenue source (payments) unchanged by manual rows", sql("select coalesce(sum(amount),0)||'|'||count(*) from payments")[1] == pay_before, pay_before)
check("view is read-only: bookings table has no manual rows", sql("select count(*) from bookings")[1] == "2")

# ---------- rollback: 015, then full chain, preserving bookings / invoices / drafts ----------
counts = lambda: sql("select (select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from vendor_availability)||'|'||(select count(*) from payments)")[1]
sql(f"select save_customer_draft('{{\"step\":2}}'::jsonb, 0)", C)
drafts = sql("select count(*) from customer_drafts")[1]
before = counts()
r = run(["-1", "-f", "rollback/ROLLBACK_015.sql"])
check("ROLLBACK_015 runs and keeps all rows", r.returncode == 0 and counts() == before and sql("select count(*) from customer_drafts")[1] == drafts, r.stderr[:120])
r = run(["-1", "-f", "migrations/015_admin_operational_view.sql"]); check("015 re-applies", r.returncode == 0, r.stderr[:120])
# full chain: drafts must be exported first (the full rollback drops the drafts table, as documented)
dump = "/tmp/opsview_drafts.copy"
r = subprocess.run(["psql", "-XAtq", URL, "-c", f"\\copy customer_drafts to '{dump}'"], capture_output=True, text=True)
check("drafts exported before full rollback", r.returncode == 0, r.stderr[:100])
r = run(["-f", "rollback/ROLLBACK.sql"])
check("full rollback 015..001 runs", r.returncode == 0, r.stderr[:160])
check("full rollback keeps bookings / invoices / availability / payments", counts() == before, (before, counts()))
for f in sorted((ROOT / "migrations").glob("0*.sql")):
    r = run(["-1", "-f", str(f)])
    if r.returncode: check(f"re-apply {f.name}", False, r.stderr[:120])
r = subprocess.run(["psql", "-XAtq", URL, "-c", f"\\copy customer_drafts from '{dump}'"], capture_output=True, text=True)
check("re-apply 001..015 and restore drafts: no record lost", r.returncode == 0 and counts() == before and sql("select count(*) from customer_drafts")[1] == drafts, (r.stderr[:100], counts(), drafts))
print(f"SUMMARY {sum(results)}/{len(results)} passed")
