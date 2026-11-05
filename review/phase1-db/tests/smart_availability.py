"""Synthetic loopback-only actual SQL query + booking tests. Run after run_phase1.py."""
import os, subprocess, pathlib, json, threading, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
for k in list(os.environ):
    if k.startswith("PG") or k in ("DATABASE_URL", "SUPABASE_DB_URL"): os.environ.pop(k, None)
URL = "postgres://review@127.0.0.1:54331/mig?sslmode=disable"
H, P, D, CAT = [f"00000000-0000-0000-0000-0000000000a{i}" for i in range(1,5)]
U, C, ADMIN = [f"00000000-0000-0000-0000-0000000000{x}" for x in ("b1","c1","ad")]
results = []
def sql(s, uid=None):
    pre = f"set request.jwt.claim.sub='{uid}';set role authenticated;" if uid else ""
    r = subprocess.run(["psql","-XAtq","-v","ON_ERROR_STOP=1",URL,"-c",pre+s],capture_output=True,text=True)
    return r.returncode == 0, r.stdout.strip() if r.returncode == 0 else r.stderr.strip()
def check(name, condition):
    results.append(bool(condition)); print(("PASS " if condition else "FAIL ")+name, flush=True)
def apply(file):
    r = subprocess.run(["psql","-Xq","-v","ON_ERROR_STOP=1","-1",URL,"-f",str(ROOT/file)],capture_output=True,text=True)
    if r.returncode: raise RuntimeError(r.stderr)
apply("migrations/013_hourly_time_required.sql")
apply("migrations/014_scoped_availability.sql")
def query(v, day, sec="both", start=None, end=None, pkg=None):
    arg = lambda x: "NULL" if x is None else "'"+x+"'"
    ok, out = sql(f"set role anon;select state||'|'||reason from service_availability('{v}',{arg(pkg)},{arg(day)},{arg(start)},{arg(end)},'{sec}')")
    if not ok: raise RuntimeError(out)
    return out
def manual(v,day,sec="both",slots=None):
    note = json.dumps({"kind":"manual","section":sec, **({"slots":slots} if slots else {})})
    men, women = ("'booked'" if sec=="men" else "NULL"), ("'booked'" if sec=="women" else "NULL")
    return f"insert into vendor_availability(vendor_id,date,status,men_status,women_status,note) values ('{v}','{day}','booked',{men},{women},'{note}')"
def book(v,day,sec="both",start=None,end=None,status="pending"):
    arg = lambda x: "NULL" if x is None else "'"+x+"'"
    return f"insert into bookings(customer_id,vendor_id,event_date,total_price,status,booking_section,start_time,end_time) values ('{C}','{v}','{day}',1200,'{status}','{sec}',{arg(start)},{arg(end)}) returning id"
for sec,day in [("men","2031-12-20"),("women","2031-12-21"),("both","2031-12-22")]:
    check("setup manual "+sec, sql(manual(H,day,sec),U)[0])
    for req in ("men","women","both"):
        blocked = sec=="both" or req=="both" or sec==req
        check(f"ABC query {sec} reservation / {req} search", query(H,day,req).startswith("unavailable" if blocked else "available"))
        ok,_ = sql(book(H,day,req),C)
        check(f"ABC actual booking {sec} / {req}", ok != blocked)
day="2032-01-01"
check("D hourly manual 18-20 saved",sql(manual(P,day,slots=[{"from":"18:00","to":"20:00"}]),U)[0])
check("D overlap query excluded",query(P,day,start="18:30",end="19:30")=="unavailable|conflict")
check("D overlap actual insert rejected",not sql(book(P,day,start="18:30",end="19:30"),C)[0])
check("E adjacent query kept",query(P,day,start="20:00",end="22:00")=="available|scope_free")
check("E adjacent actual insert allowed",sql(book(P,day,start="20:00",end="22:00"),C)[0])
check("O no time query pending",query(P,day)=="pending_confirmation|valid_time_required")
ok,bid=sql(book(P,day),C); check("O no time inserts pending",ok)
check("O partner confirm without time rejected",not sql(f"update bookings set status='confirmed' where id='{bid}'",U)[0])
check("O valid nonoverlap confirm RPC",sql(f"select confirm_hourly_booking('{bid}','14:00','16:00')",U)[0])
check("H cancel manual restores queried slot",sql(f"select cancel_manual_booking('{P}','{day}',NULL,NULL,NULL,'synthetic')",U)[0] and query(P,day,start="18:30",end="19:30").startswith("available"))
check("I cancel online restores queried slot",sql(f"update bookings set status='cancelled' where id='{bid}'",U)[0] and query(P,day,start="14:00",end="16:00").startswith("available"))
# Same partner account has hall/photo/decor records; resources remain scoped by vendor_id.
day="2032-01-02"
sql(manual(D,day),U)
check("F same account different vendor service unaffected",query(H,day,"men").startswith("available") and query(D,day).startswith("unavailable"))
for v in (D,CAT):
    check("G day service ignores venue split "+v[-2:],query(v,day,"women").startswith("unavailable") if v==D else sql(manual(v,day,"men"))[0] and query(v,day,"women").startswith("unavailable"))
# Exact package-day filtering, not invented independent capacity.
pkgA="11111111-1111-1111-1111-111111111101";pkgB="11111111-1111-1111-1111-111111111102"
for pkg,days in ((pkgA,"ARRAY['sun']"),(pkgB,"ARRAY[]::text[]")):
    check("F package setup",sql(f"insert into packages(id,vendor_id,name,tier,price,active,approval_status,available_days) values ('{pkg}','{H}','Synthetic','basic',1200,true,'approved',{days})")[0])
check("F booked scope blocks both packages sharing vendor resource",query(H,"2031-12-20","men",pkg=pkgA).startswith("unavailable") and query(H,"2031-12-20","men",pkg=pkgB).startswith("unavailable"))
check("F one package weekday unavailable, other available",query(H,"2032-01-05","women",pkg=pkgA)=="unavailable|service_day" and query(H,"2032-01-05","women",pkg=pkgB).startswith("available"))
check("no date discovery pending",query(H,None)=="pending_confirmation|date_required")
check("inactive service excluded",sql(f"update packages set active=false where id='{pkgB}'")[0] and query(H,"2032-01-05",pkg=pkgB)=="unavailable|inactive_service")
day="2032-01-06"
ok,bid=sql(book(H,day,"women"),C)
check("J closure beside existing reservation saved",ok and sql(f"select set_manual_availability('{H}','{day}','blocked','blocked',NULL,'closure')",U)[0])
check("J queries preserve booking and closure",query(H,day,"men").startswith("unavailable") and query(H,day,"women").startswith("unavailable"))
sql(f"update bookings set status='cancelled' where id='{bid}'",U)
check("J online cancellation preserves closure only",query(H,day,"men").startswith("unavailable") and query(H,day,"women").startswith("available"))
check("K suspend admin RPC",sql(f"select admin_set_vendor_suspension('{D}',true,'synthetic')",ADMIN)[0])
check("K query excluded and stale direct insert rejected",query(D,"2032-01-07")=="unavailable|inactive" and not sql(book(D,"2032-01-07"),C)[0])
sql(f"select admin_set_vendor_suspension('{D}',false)",ADMIN)
def race(stmts):
    barrier=threading.Barrier(len(stmts)); out=[]
    def worker(stmt,uid):
        barrier.wait();out.append(sql("begin;"+stmt+";select pg_sleep(0.1);commit;",uid)[0])
    ts=[threading.Thread(target=worker,args=x) for x in stmts]
    for t in ts:t.start()
    for t in ts:t.join()
    return sum(out)
check("L concurrent online exactly one succeeds",race([(book(D,"2032-01-08"),C)]*2)==1)
check("M concurrent manual and online exactly one succeeds",race([(manual(P,"2032-01-09",slots=[{"from":"18:00","to":"20:00"}]),U),(book(P,"2032-01-09",start="18:00",end="20:00"),C)])==1)
check("N stale query becomes blocked after manual reservation",query(H,"2032-01-10","men").startswith("available") and sql(manual(H,"2032-01-10","men"),U)[0] and not sql(book(H,"2032-01-10","men"),C)[0])
payload=json.dumps({"vendorId":H,"eventDate":"2032-01-10","section":"men"})
version=sql("select version from customer_drafts",C)[1]
check("Q restored draft saved/read without changing selection",sql(f"select save_customer_draft('{payload}',{version},now())",C)[0] and sql("select payload->>'vendorId' from customer_drafts",C)[1]==H)
check("Q restored selection query rejects held scope",query(H,"2032-01-10","men").startswith("unavailable"))
ok,bid=sql(book(H,"2032-01-11","men"),C)
confirmed=sql(f"update bookings set status='confirmed' where id='{bid}'",U)[0]
moved,err=sql(f"update bookings set vendor_id='{P}' where id='{bid}'",ADMIN)
check("013 confirmed hall move to hourly without time rejected",ok and confirmed and not moved and "hourly_time_required" in err)
# Redacted only counts in output; actual authenticated admin query exercises existing RLS.
check("P admin can read manual and online source tables",sql("select (select count(*) from vendor_availability where manual_status is not null)>0 and (select count(*) from bookings)>0",ADMIN)[1]=="t")
check("public query returns no customer identifiers",sql("set role anon;select json_agg(t)::text from service_availability('"+H+"',NULL,'2032-01-11',NULL,NULL,'men') t")[1]=='[{"state":"unavailable","reason":"conflict"}]')
def counts():return sql("select (select count(*) from bookings)||'|'||(select count(*) from vendor_availability)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from customer_drafts)")[1]
before=counts();apply("rollback/ROLLBACK_014.sql")
check("014 rollback preserves rows",before==counts())
check("014 rollback removes new query",sql("select count(*) from pg_proc where proname='service_availability'")[1]=="0")
apply("migrations/014_scoped_availability.sql")
check("014 reapply preserves rows and query",before==counts() and query(H,"2032-01-10","men").startswith("unavailable"))
print(f"SUMMARY {sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)