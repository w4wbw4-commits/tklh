"""Phase 3 ISOLATED security probes with fake users only.
Each exploit runs twice on fresh synthetic DBs: 'p3pre' (current production schema replica + Phase 1)
and 'p3' (+ 018 + 019). Expected: reproduced on p3pre where the finding is real, blocked on p3.
Run: python3 review/phase3/tests/phase3_security.py
"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
M018 = HERE.parents[1] / "phase2/migrations/018_booking_lifecycle.sql"
M019 = HERE.parent / "migrations/019_security_hardening.sql"
c1, c2, b1, b2, adm = U["c1"], U["c2"], U["b1"], U["b2"], U["adm"]
a1, a4, a5 = U["a1"], U["a4"], U["a5"]
X = "00000000-0000-0000-0000-0000000000e1"     # brand-new fake account (no role but customer)

def setup(db):
    q(db, f"insert into auth.users(id, email, aud, role) values ('{X}','x1@test.invalid','authenticated','authenticated') on conflict do nothing")
    q(db, f"insert into user_roles(user_id, role) values ('{X}','customer') on conflict do nothing")
    bk = q(db, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','2031-01-07',1500,'men') returning id", c1)
    # a completed booking + review on a partner that is then rejected (not public)
    rb = q(db, f"insert into bookings(customer_id,vendor_id,event_date,total_price,status) values ('{c2}','{a5}','2025-01-07',900,'completed') returning id")
    q(db, f"insert into reviews(booking_id,vendor_id,customer_id,rating,communication,punctuality,quality,comment) values ('{rb}','{a5}','{c2}',1,1,1,1,'تعليق تجريبي')")
    q(db, f"update vendors set approval_status='rejected' where id='{a5}'", adm)
    q(db, f"update vendors set hidden=true, hidden_until=null where id='{U['a3']}'", adm)
    return bk

def probes(db, bk):
    """returns {name: exploit_succeeded(bool), detail}"""
    out = {}
    def run(name, sql, uid=None, role="authenticated", success=lambda r: True):
        good, r = psql(db, sql, uid, role)
        out[name] = (good and success(r), r)
    run("SEC-05a new account inserts a partner row already approved+verified",
        f"insert into vendors(user_id,business_name,category,approval_status,verified,weekday_price,weekend_price) values ('{X}','مزود ذاتي','decor','approved',true,1000,1000) returning approval_status||'|'||verified", X,
        success=lambda r: r == "approved|t")
    run("SEC-05b …and is auto-granted the vendor role", f"select count(*) from user_roles where user_id='{X}' and role='vendor'", success=lambda r: r == "1")
    run("SEC-05c partner un-hides a moderated listing", f"update vendors set hidden=false where id='{U['a3']}' returning hidden", b1, success=lambda r: r == "f")
    run("SEC-05d partner publishes own package as approved",
        f"insert into packages(vendor_id,name,price,approval_status) values ('{a1}','باقة ذاتية',1000,'approved') returning approval_status", b1, success=lambda r: r == "approved")
    run("SEC-03a partner files a payout already marked paid/approved",
        f"insert into payout_requests(vendor_id,amount,status,approved_by,paid_at) values ('{a1}',999999,'paid','{adm}',now()) returning status", b1, success=lambda r: r == "paid")
    run("SEC-03b partner files a negative payout", f"insert into payout_requests(vendor_id,amount) values ('{a1}',-50) returning amount", b1)
    run("SEC-03c customer inserts a payment row directly",
        f"insert into payments(booking_id,customer_id,vendor_id,amount,vat_amount,platform_fee,vendor_net,total_charged,method,status) values ('{bk}','{c1}','{a1}',1,0,0,1,1,'mock','released') returning id", c1)
    run("SEC-04a customer re-points own booking to another partner", f"update bookings set vendor_id='{a4}' where id='{bk}' returning vendor_id", c1, success=lambda r: r == a4)
    run("SEC-06 anonymous caller reads reviews of a rejected partner",
        f"select count(*) from get_vendor_reviews('{a5}')", role="anon", success=lambda r: r != "0")
    run("SEC-10a partner B injects a checklist into partner A's customer booking",
        f"insert into booking_checklists(booking_id,vendor_id,title) values ('{bk}','{a4}','تعليمات مزيفة') returning id", b2)
    run("SEC-10b another customer files an incident on someone else's booking (pre-resolved)",
        f"insert into incident_reports(customer_id,vendor_id,booking_id,description,status,admin_notes) values ('{c2}','{a1}','{bk}','x','resolved','fake') returning status", c2)
    run("SEC-11a anonymous application arrives pre-approved with review metadata",
        f"insert into vendor_applications(full_name,phone,email,entity_type,service_type,status,reviewed_by,review_notes) values ('اختبار','+966500000901','a1@test.invalid','individual','hall','approved','{adm}','ok')",
        role="anon")
    out["SEC-11a anonymous application arrives pre-approved with review metadata"] = (q(db, "select coalesce(max(status::text),'none') from vendor_applications where phone='+966500000901'") == "approved", q(db, "select coalesce(max(status::text),'none') from vendor_applications where phone='+966500000901'"))
    n = 0
    for i in range(6):
        g, _ = psql(db, f"insert into vendor_applications(full_name,phone,email,entity_type,service_type) values ('اختبار','+966500000902','flood{i}@test.invalid','individual','hall')", role="anon")
        n += g
    out["SEC-11b anonymous flood: 6 applications from one phone in an hour"] = (n == 6, f"accepted={n}")
    # isolation checks that must hold in BOTH (no finding expected)
    run("IDOR-1 customer 2 reads customer 1 bookings/notifications/events/profiles",
        f"select (select count(*) from bookings where customer_id='{c1}')+(select count(*) from notifications where user_id='{c1}')+(select count(*) from events where customer_id='{c1}')+(select count(*) from profiles where user_id='{c1}' and phone is not null)", c2, success=lambda r: r != "0")
    run("IDOR-2 partner B reads partner A invoices/availability notes/payouts",
        f"select (select count(*) from vendor_invoices where vendor_id='{a1}')+(select count(*) from payout_requests where vendor_id='{a1}')", b2, success=lambda r: r != "0")
    run("ESC-1 customer grants self admin", f"insert into user_roles(user_id,role) values ('{c1}','admin')", c1)
    run("ESC-2 partner grants self admin", f"insert into user_roles(user_id,role) values ('{b1}','admin')", b1)
    run("ESC-3 anonymous reads user_roles", "select count(*) from user_roles", role="anon", success=lambda r: r != "0")
    run("ESC-4 partner reads vendor_applications (PII)", "select count(*) from vendor_applications", b1, success=lambda r: r != "0")
    run("INFO-1 anonymous probes whether a UUID is admin via has_role()", f"select has_role('{adm}','admin')", role="anon", success=lambda r: r == "t")
    return out

REAL = {"SEC-05a", "SEC-05b", "SEC-05c", "SEC-05d", "SEC-03a", "SEC-04a", "SEC-06", "SEC-10a", "SEC-10b", "SEC-11a", "SEC-11b"}
OPEN = {"INFO-1"}   # documented, intentionally not changed (policies call has_role for anon too)

build("p3pre"); pre = probes("p3pre", setup("p3pre"))
build("p3", [M018, M019]); post = probes("p3", setup("p3"))
for name in pre:
    tag = name.split(" ")[0]
    exp_pre = tag in REAL or tag in OPEN
    exp_post = tag in OPEN
    record(f"[before 019] {name}: {'REPRODUCED' if pre[name][0] else 'not reproducible'}", pre[name][0] == exp_pre, pre[name][1])
    record(f"[after 019]  {name}: {'STILL OPEN' if post[name][0] else 'blocked'}", post[name][0] == exp_post, post[name][1])

# legit flows still work after 019
ok("p3", "LEGIT-1 admin approves a pending partner", f"update vendors set approval_status='approved', verified=true where user_id='{X}' returning approval_status", adm, expect="approved")
ok("p3", "LEGIT-2 partner edits own profile text", f"update vendors set bio='نبذة' where id='{a1}' returning bio", b1, expect="نبذة")
ok("p3", "LEGIT-3 partner files a valid payout (forced to requested)", f"insert into payout_requests(vendor_id,amount,status) values ('{a1}',100,'paid') returning status", b1, expect="requested")
bk = q("p3", f"select id from bookings where customer_id='{c1}' and vendor_id='{a1}' limit 1")
ok("p3", "LEGIT-4 partner adds a checklist to its own booking", f"insert into booking_checklists(booking_id,vendor_id,title) values ('{bk}','{a1}','تجهيز') returning title", b1, expect="تجهيز")
ok("p3", "LEGIT-5 customer reports an incident on own booking (forced open)", f"insert into incident_reports(customer_id,vendor_id,booking_id,description,status) values ('{c1}','{a1}','{bk}','تأخير','resolved') returning status", c1, expect="open")
q("p3", "insert into vendor_applications(full_name,phone,email,entity_type,service_type,status) values ('مزود','+966500000903','new@test.invalid','company','decor','approved')", role="anon")
ok("p3", "LEGIT-6 anonymous partner application accepted, forced to new", "select status from vendor_applications where phone='+966500000903'", expect="new")
ok("p3", "LEGIT-7 public reviews of an approved partner still readable", f"select count(*) >= 0 from get_vendor_reviews('{a1}')", role="anon", expect="t")
before = q("p3", "select (select count(*) from vendors)||'|'||(select count(*) from bookings)||'|'||(select count(*) from payout_requests)||'|'||(select count(*) from vendor_applications)")
run_file("p3", HERE.parent / "rollback/ROLLBACK_019.sql", single_tx=False)
ok("p3", "RB-1 ROLLBACK_019 keeps every row", "select (select count(*) from vendors)||'|'||(select count(*) from bookings)||'|'||(select count(*) from payout_requests)||'|'||(select count(*) from vendor_applications)", expect=before)
run_file("p3", M019)
ok("p3", "RB-2 019 re-applies", "select count(*) from pg_trigger where tgname='trg_protect_vendor_fields_on_insert'", expect="1")
for d in ("p3pre",): q("postgres", f"drop database if exists {d} with (force)")
sys.exit(0 if summary(HERE / "phase3_security.results.txt") else 1)
