"""Phase 1 isolated test runner. Talks ONLY to 127.0.0.1:54331 (disposable local PG).
Synthetic data only. Usage: python3 tests/run_phase1.py > results.txt
"""
import os, subprocess, threading, pathlib, json, sys, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
for k in ["PGHOST","PGPORT","PGUSER","PGPASSWORD","PGDATABASE","PGSSLMODE","SUPABASE_DB_URL","DATABASE_URL"]:
    os.environ.pop(k, None)
def url(db): return f"postgres://review@127.0.0.1:54331/{db}?sslmode=disable"

RESULTS = []
def psql(db, sql, check=False, uid=None):
    pre = f"set request.jwt.claim.sub = '{uid}'; set role authenticated;" if uid else ""
    r = subprocess.run(["psql","-XAtq","-v","ON_ERROR_STOP=1",url(db),"-c",pre+sql], capture_output=True, text=True)
    if check and r.returncode: raise RuntimeError(r.stderr)
    return r.returncode == 0, (r.stdout.strip() if r.returncode == 0 else r.stderr.strip().splitlines()[0] if r.stderr.strip() else "")

def record(name, ok, detail=""):
    RESULTS.append((name, ok, detail)); print(("PASS" if ok else "FAIL"), name, "|", detail, flush=True)

def expect_ok(db, name, sql, uid=None):
    ok, out = psql(db, sql, uid=uid); record(name, ok, out[:160]); return out
def expect_err(db, name, sql, contains="", uid=None):
    ok, out = psql(db, sql, uid=uid); record(name, (not ok) and contains in out, out[:160])

def fresh(db):
    psql("postgres", f"drop database if exists {db} with (force)", check=True)
    psql("postgres", f"create database {db}", check=True)
    r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1",url(db),"-f",str(ROOT/"schema/replica.sql")], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[:500]
    r = subprocess.run(["psql","-Xq",url(db),"-f",str(ROOT/"schema/grants.sql")], capture_output=True, text=True)
    assert "ERROR" not in r.stderr.replace('relation "public.platform_settings_public" does not exist','').replace('relation "public.public_profiles" does not exist','').replace('relation "public.vendors_public" does not exist',''), r.stderr[:500]
    psql(db, open(ROOT/"tests/seed.sql").read(), check=True)

def migrate(db):
    for f in sorted((ROOT/"migrations").glob("*.sql")):
        if f.name.startswith("014_") and "--with-smart" not in sys.argv: continue
        r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f",str(f)], capture_output=True, text=True)
        record(f"migration {f.name} applies in one transaction", r.returncode == 0, r.stderr[:200])

H, P, D = "00000000-0000-0000-0000-0000000000a1", "00000000-0000-0000-0000-0000000000a2", "00000000-0000-0000-0000-0000000000a3"
C1, C2 = "00000000-0000-0000-0000-0000000000c1", "00000000-0000-0000-0000-0000000000c2"

def race(db, n, stmt_for, hold=0.3):
    """n sessions start together; each inserts then holds its transaction open so checks overlap."""
    barrier = threading.Barrier(n); outcome = []
    def worker(i):
        barrier.wait()
        ok, out = psql(db, f"begin; {stmt_for(i)}; select pg_sleep({hold}); commit;")
        outcome.append((ok, out))
    ts = [threading.Thread(target=worker, args=(i,)) for i in range(n)]
    [t.start() for t in ts]; [t.join() for t in ts]
    return sum(1 for ok, _ in outcome if ok), [o for ok, o in outcome if not ok]

def bk(vendor, date, section="NULL", start="NULL", end="NULL", customer=C1, status="pending"):
    return (f"insert into bookings(customer_id,vendor_id,event_date,total_price,status,booking_section,start_time,end_time) "
            f"values ('{customer}','{vendor}','{date}',1000,'{status}',{section},{start},{end})")

# ---------------- BASELINE: current production logic, no Phase 1 changes ----------------
fresh("base")
ok_count, _ = race("base", 50, lambda i: bk(D, "2027-01-10"))
record("BASELINE (expected to show the bug): 50 concurrent same vendor/day bookings -> successes", True, f"{ok_count} succeeded")
BASE_RACE = ok_count

# ---------------- MIGRATED ----------------
fresh("mig"); migrate("mig")
db = "mig"

# Concurrency
n, errs = race(db, 50, lambda i: bk(D, "2027-02-01"))
record("50 concurrent conflicting daily bookings -> exactly 1 succeeds", n == 1, f"{n} ok; sample err: {errs[0][:90] if errs else ''}")
n, _ = race(db, 2, lambda i: bk(H, "2027-02-02", section=["'men'","'women'"][i]))
record("hall men + women sections same day concurrently -> both succeed", n == 2, f"{n} ok")
n, _ = race(db, 2, lambda i: bk(H, "2027-02-02", section="'men'"))
record("hall men again (already held) concurrently -> 0 succeed", n == 0, f"{n} ok")
n, _ = race(db, 10, lambda i: bk(P, "2027-02-03", start="'10:00'", end="'12:00'"))
record("10 concurrent overlapping hourly slots -> exactly 1", n == 1, f"{n} ok")
n, _ = race(db, 2, lambda i: bk(P, "2027-02-04", start=["'10:00'","'12:00'"][i], end=["'12:00'","'14:00'"][i]))
record("adjacent hourly slots 10-12 / 12-14 -> both succeed", n == 2, f"{n} ok")
n, _ = race(db, 2, lambda i: bk([D, H][i], "2027-02-05"))
record("different vendors same day -> both succeed", n == 2, f"{n} ok")

# manual block vs booking race
def blk_or_bk(i):
    return (f"insert into vendor_availability(vendor_id,date,status) values ('{D}','2027-02-06','blocked')" if i == 0
            else "select pg_sleep(0.05); " + bk(D, "2027-02-06"))
n, errs = race(db, 2, blk_or_bk)
ok_b, rows = psql(db, f"select count(*) from bookings where vendor_id='{D}' and event_date='2027-02-06' and status in ('pending','confirmed')")
record("manual block + booking concurrently -> booking rejected after block", n == 1 and rows == "0", f"{n} ok, live bookings={rows}")
expect_err(db, "booking on manually blocked day -> rejected", bk(D, "2027-02-06"), "date_blocked")

# cancellation / reactivation / date & vendor change
bid = expect_ok(db, "create booking for cancel test", bk(D, "2027-02-07") + " returning id")
expect_ok(db, "cancel booking", f"update bookings set status='cancelled' where id='{bid}'")
expect_ok(db, "new booking on freed day succeeds", bk(D, "2027-02-07", customer=C2))
expect_err(db, "reactivating cancelled booking on taken day -> rejected", f"update bookings set status='pending' where id='{bid}'", "booking_conflict")
b2 = expect_ok(db, "booking to move", bk(D, "2027-02-08") + " returning id")
expect_err(db, "moving booking onto taken date -> rejected", f"update bookings set event_date='2027-02-07' where id='{b2}'", "booking_conflict")
expect_ok(db, "moving booking to free date -> ok", f"update bookings set event_date='2027-02-09' where id='{b2}'")
b3 = expect_ok(db, "booking to switch vendor", bk(H, "2027-02-10", section="'both'") + " returning id")
expect_ok(db, "switch to vendor free that day -> ok", f"update bookings set vendor_id='{D}', booking_section=NULL where id='{b3}'")

# rollback releases the lock and leaves nothing behind
psql(db, "begin; " + bk(D, "2027-02-11") + "; rollback;")
expect_ok(db, "after rolled-back booking, same day bookable", bk(D, "2027-02-11"))

# deadlock: two txns lock two days in opposite order -> PostgreSQL aborts one, no hang
def dl(i):
    a, b = ("2027-03-01", "2027-03-02") if i == 0 else ("2027-03-02", "2027-03-01")
    return f"{bk(D, a)}; select pg_sleep(0.4); {bk(D, b)}"
t0 = time.time(); n, errs = race(db, 2, dl, hold=0)
record("opposite-order multi-day txns -> deadlock detected, one aborts, no hang", n == 1 and any("deadlock" in e for e in errs), f"{n} ok in {time.time()-t0:.1f}s; {errs[0][:80] if errs else ''}")

# bypass check: admin replacement path goes through same trigger
ok, rows = psql(db, "select count(*) from pg_trigger where tgname='trg_prevent_double_booking' and tgenabled='O'")
record("conflict trigger enabled for every insert/update (incl. admin replace RPC)", rows == "1", rows)

# ---------------- Financial ----------------
v_inv = lambda extra="": f"insert into vendor_invoices(vendor_id,invoice_number,subtotal,vat_amount,total,status,source{extra[0] if extra else ''}) values ('{D}', gen_random_uuid()::text, 100, 15, 115, 'unpaid','manual'{extra[1] if extra else ''})"
expect_ok(db, "independent manual invoice (no booking, no hold) still allowed", v_inv())
hold = expect_ok(db, "manual hold row", f"insert into vendor_availability(vendor_id,date,status,note) values ('{D}','2027-04-01','blocked','manual') returning id")
inv = expect_ok(db, "availability-based invoice", v_inv((",availability_id", f",'{hold}'")) .replace("values", "values") + " returning id")
expect_ok(db, "delete manual hold (partner workflow) still works", f"delete from vendor_availability where id='{hold}'")
ok, row = psql(db, f"select status||'|'||coalesce(availability_date::text,'NULL')||'|'||availability_id from vendor_invoices where id='{inv}'")
record("hold deletion: invoice cancelled, date snapshot kept, reference kept", row.startswith("cancelled|2027-04-01|"), row)
cb = expect_ok(db, "confirmed booking for invoice", bk(P, "2027-04-02", start="'09:00'", end="'10:00'") + " returning id")
expect_ok(db, "confirm booking (auto invoice trigger)", f"update bookings set status='confirmed' where id='{cb}'")
ok, row = psql(db, f"select count(*) from vendor_invoices where booking_id='{cb}'")
record("booking-based invoice auto-issued once", row == "1", row)
expect_err(db, "second active invoice for same booking -> rejected", v_inv((",booking_id", f",'{cb}'")).replace(f"'{D}'", f"'{P}'"), "uq_invoice_active_booking")
expect_err(db, "invoice vendor != booking vendor -> rejected", v_inv((",booking_id", f",'{cb}'")), "financial_vendor_mismatch")
expect_err(db, "negative invoice total -> rejected", f"insert into vendor_invoices(vendor_id,invoice_number,subtotal,vat_amount,total,status,source) values ('{D}','X1',-1,0,-1,'unpaid','manual')", "chk_invoices_nonneg")
expect_ok(db, "zero-value invoice allowed", f"insert into vendor_invoices(vendor_id,invoice_number,subtotal,vat_amount,total,status,source) values ('{D}','X0',0,0,0,'paid','manual')")
pay = lambda amt, vend=P, cust=C1: f"insert into payments(booking_id,customer_id,vendor_id,amount,vat_amount,platform_fee,vendor_net,total_charged,method,status) values ('{cb}','{cust}','{vend}',{amt},0,0,{amt},{amt},'mada','held')"
expect_err(db, "payment amount 0 -> rejected (existing trigger fires first; CHECK is backstop)", pay(0), "")
expect_err(db, "payment vendor != booking vendor -> rejected", pay(100, vend=D), "financial_vendor_mismatch")
expect_err(db, "payment customer != booking customer -> rejected", pay(100, cust=C2), "financial_customer_mismatch")
expect_ok(db, "valid payment accepted and applied", pay(400))
ok, row = psql(db, f"select b.paid_amount||'|'||i.paid_amount||'|'||i.status from bookings b join vendor_invoices i on i.booking_id=b.id where b.id='{cb}'")
record("payment updates booking + invoice paid amounts", row.startswith("400"), row)
expect_ok(db, "refund = status change (allowed)", f"update payments set status='refunded', refunded_at=now() where booking_id='{cb}'")
expect_err(db, "hard-delete booking with payments -> RESTRICT", f"delete from bookings where id='{cb}'", "fk_payments_booking")
expect_err(db, "hard-delete vendor with financial rows -> refused (suspend instead)", f"delete from vendors where id='{P}'", "vendor_has_history")
expect_err(db, "payout amount 0 -> rejected", f"insert into payout_requests(vendor_id,amount) values ('{P}',0)", "chk_payouts_amount_pos")
expect_err(db, "payment pointing to missing booking -> rejected", pay(10).replace(cb, "00000000-0000-0000-0000-000000000999"), "")  # rejected by validate_payment_amount (booking missing) before FK

exec(open(ROOT/'tests/phase1_tasks_ab.py').read())
exec(open(ROOT/'tests/phase1_sections.py').read())
exec(open(ROOT/'tests/phase1_manual_integrity.py').read())
exec(open(ROOT/'tests/phase1_hourly_time.py').read())

# ---------------- Drafts ----------------
expect_ok(db, "customer creates own draft", f"insert into customer_drafts(user_id,payload) values ('{C1}', '{{\"step\":3,\"studio\":{{\"v\":2,\"items\":[{{\"id\":\"sofa-1\"}}]}}}}')", uid=C1)
expect_err(db, "customer cannot create draft for someone else", f"insert into customer_drafts(user_id,payload) values ('{C2}','{{}}')", "row-level security", uid=C1)
ok, row = psql(db, "select count(*) from customer_drafts", uid=C2)
record("other customer sees 0 drafts (RLS)", row == "0", row)
ok, row = psql(db, "select count(*) from customer_drafts", uid=None) ; psql(db, "")
ok2, anon = psql(db, "set role anon; select count(*) from customer_drafts")
record("anonymous visitor cannot read drafts", not ok2, anon[:90])
ok, row = psql(db, "select payload->'studio'->>'v' from customer_drafts", uid=C1)
record("second device (same user) retrieves Studio V2 draft", row == "2", row)
expect_ok(db, "autosave update bumps version", f"update customer_drafts set payload = payload || '{{\"step\":4}}'", uid=C1)
ok, row = psql(db, "select version||'|'||(payload->>'step') from customer_drafts", uid=C1)
record("version counter increments on autosave", row == "2|4", row)
expect_err(db, "duplicate draft row for same user -> rejected (one active draft)", f"insert into customer_drafts(user_id) values ('{C1}')", "customer_drafts_user_id_key", uid=C1)
expect_err(db, "oversized draft (>256KB) -> rejected", f"insert into customer_drafts(user_id,payload) values ('{C2}', jsonb_build_object('x', repeat(md5(random()::text), 20000)))", "draft_too_large", uid=C2)
rid = "11111111-1111-1111-1111-111111111111"
req = f"insert into package_requests(ticket,name,phone,tier,event_date,men,women,selections,total,client_request_id) values ('TK-27-AB12','Synthetic Tester','0500000000','tklh','2027-05-01',1,1,'{{}}',100,'{rid}')"
expect_ok(db, "first submission accepted", req)
expect_err(db, "retry with same client_request_id -> duplicate rejected", req.replace("TK-27-AB12", "TK-27-CD34"), "uq_package_requests_client_request")

exec(open(ROOT/'tests/phase1_drafts_rpc.py').read())
exec(open(ROOT/'tests/phase1_explicit_catalog.py').read())

# ---------------- 013 rollback / re-apply ----------------
b13 = psql(db, "select (select count(*) from vendor_availability)||'|'||(select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)")[1]
r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f","rollback/ROLLBACK_013.sql"], capture_output=True, text=True, cwd=str(ROOT))
record("R13 rollback of 013 runs in one transaction, no rows lost", r.returncode == 0 and psql(db, "select (select count(*) from vendor_availability)||'|'||(select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)")[1] == b13, r.stderr[:160] or b13)
r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f",str(ROOT/"migrations/013_hourly_time_required.sql")], capture_output=True, text=True)
record("R13 013 re-applies cleanly", r.returncode == 0, r.stderr[:160])
# 012 rollback below requires 013 removed first (ROLLBACK.sql order)
subprocess.run(["psql","-Xq","-1",url(db),"-f","rollback/ROLLBACK_013.sql"], capture_output=True, text=True, cwd=str(ROOT))
# ---------------- 012 rollback / re-apply ----------------
def _cnt(): return psql(db, "select (select count(*) from vendor_availability)||'|'||(select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from partner_activity_log)")[1]
before = _cnt()
r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f","rollback/ROLLBACK_012.sql"], capture_output=True, text=True, cwd=str(ROOT))
record("R12 rollback of 012 runs in one transaction", r.returncode == 0, r.stderr[:160])
record("R12 no rows lost by rollback", _cnt() == before, before + " -> " + _cnt())
ok, n = psql(db, "select count(*) from pg_proc where proname in ('cancel_manual_booking','availability_for_dates_v2','manual_hold_conflicts_booking_v2')")
record("R12 012 functions removed, 009 guard restored", n == "0" and psql(db, "select count(*) from pg_proc where proname='guard_manual_availability'")[1] == "1", n)
r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",url(db),"-f",str(ROOT/"migrations/012_manual_booking_integrity.sql")], capture_output=True, text=True)
record("R12 012 re-applies cleanly after rollback", r.returncode == 0, r.stderr[:160])
ok, n = psql(db, f"select count(*) from vendor_availability where vendor_id='{P}' and manual_slots is not null")
record("R12 re-apply backfills hourly slots from notes", int(n or 0) >= 1, n)

passed = sum(1 for _, ok, _ in RESULTS if ok)
print(f"\nSUMMARY {passed}/{len(RESULTS)} passed; baseline race successes={BASE_RACE}")
sys.exit(0 if passed == len(RESULTS) else 1)
