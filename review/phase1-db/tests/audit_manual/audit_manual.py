"""Manual partner bookings vs customer search — isolated audit. 127.0.0.1:54331 only, fake data."""
import sys, json, subprocess, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
HERE = pathlib.Path(__file__).resolve().parent
src = (HERE.parent/"run_phase1.py").read_text().split("# ---------------- BASELINE")[0]
exec(src.replace("pathlib.Path(__file__).resolve().parent.parent", "pathlib.Path(\"/dev-server/review/phase1-db\")"))
CAT = "00000000-0000-0000-0000-0000000000a4"; V1U = "00000000-0000-0000-0000-0000000000b1"; V2U="00000000-0000-0000-0000-0000000000b2"
CATS = {H:"hall", P:"photography", D:"decor", "00000000-0000-0000-0000-0000000000a4":"catering"}
def search(db, vendor, day, section, start=None, end=None):
    v2 = db != "abase"
    fn = "availability_for_dates_v2" if v2 else "availability_for_dates"
    ok, out = psql(db, f"set role anon; select coalesce(json_agg(t),'[]') from {fn}('{day}','{day}') t")
    if not ok: return "rpc-error:"+out
    payload = {"rows": json.loads(out), "vendor": vendor, "section": section, "category": CATS[vendor], "start": start, "end": end}
    r = subprocess.run(["bun", str(HERE/("search_eval_v2.ts" if v2 else "search_eval.ts"))], input=json.dumps(payload), capture_output=True, text=True, cwd="/dev-server")
    return r.stdout.strip() or r.stderr[:120]
def manual(vendor, day, section="both", status="booked", slots=None, who=V1U):
    meta = {"kind":"manual","label":"manual booking","section":section, "slots":slots}
    men = f"'{status}'" if section=="men" else "NULL"; women = f"'{status}'" if section=="women" else "NULL"
    return (f"set local request.jwt.claim.sub='{who}'; set local role authenticated; insert into vendor_availability(vendor_id,date,status,note,men_status,women_status) "
            f"values ('{vendor}','{day}','{status}','{json.dumps(meta)}',{men},{women}) on conflict (vendor_id,date) do update set status=excluded.status,note=excluded.note,men_status=excluded.men_status,women_status=excluded.women_status")
def unblock(vendor, day, who=V1U):
    return f"set local request.jwt.claim.sub='{who}'; set local role authenticated; delete from vendor_availability where vendor_id='{vendor}' and date='{day}'"
def book(vendor, day, section="NULL", start="NULL", end="NULL", price=1000):
    return (f"set local request.jwt.claim.sub='{C1}'; set local role authenticated; insert into bookings(customer_id,vendor_id,event_date,total_price,status,booking_section,start_time,end_time) "
            f"values ('{C1}','{vendor}','{day}',{price},'pending',{section},{start},{end})")
def tx(db, sql): return psql(db, f"begin; {sql}; commit;")
def chk(db, name, cond, detail=""): record(f"[{db}] {name}", cond, detail)
def booking_result(db, sql):
    ok, out = tx(db, sql); return ("accepted" if ok else "rejected"), out[:110]

def scenarios(db):
    # A full-venue manual booking
    d="2029-01-08"; tx(db, manual(H,d))
    for s in ("both","men","women"): r=search(db,H,d,s); chk(db,f"A search {s} after full manual -> hidden", r=="hidden", r)
    r,o=booking_result(db, book(H,d,"'both'")); chk(db,"A final booking full venue rejected", r=="rejected", o)
    # B men manual
    d="2029-01-09"; tx(db, manual(H,d,"men"))
    r=search(db,H,d,"women"); chk(db,"B women search stays available", r=="available", r)
    r=search(db,H,d,"men"); chk(db,"B men search hidden", r=="hidden", r)
    r=search(db,H,d,"both"); chk(db,"B full-venue search hidden", r=="hidden", r)
    r,o=booking_result(db, book(H,d,"'men'")); chk(db,"B men booking rejected", r=="rejected", o)
    r,o=booking_result(db, book(H,d,"'both'")); chk(db,"B full-venue booking rejected", r=="rejected", o)
    r,o=booking_result(db, book(H,d,"'women'")); chk(db,"B women booking accepted", r=="accepted", o)
    # C women manual
    d="2029-01-10"; tx(db, manual(H,d,"women"))
    r=search(db,H,d,"men"); chk(db,"C men search stays available", r=="available", r)
    r,o=booking_result(db, book(H,d,"'women'")); chk(db,"C women booking rejected", r=="rejected", o)
    r,o=booking_result(db, book(H,d,"'men'")); chk(db,"C men booking accepted", r=="accepted", o)
    # D cancel / reschedule
    d="2029-01-14"; d2="2029-01-15"; tx(db, manual(H,d))
    ok,o=tx(db, unblock(H,d)); chk(db,"D partner cancels manual booking", ok, o)
    r=search(db,H,d,"both"); chk(db,"D cancelled date available again", r=="available", r)
    tx(db, manual(H,d2)); tx(db, unblock(H,d2)); tx(db, manual(H,"2029-01-16"))
    r=search(db,H,d2,"both"); chk(db,"D reschedule: old date available", r=="available", r)
    r=search(db,H,"2029-01-16","both"); chk(db,"D reschedule: new date hidden", r=="hidden", r)
    r,o=booking_result(db, book(H,d,"'both'")); chk(db,"D booking on freed date accepted", r=="accepted", o)
    # E stale results
    d="2029-01-21"; before=search(db,H,d,"both"); tx(db, manual(H,d))
    r,o=booking_result(db, book(H,d,"'both'")); chk(db,f"E stale view (was {before}) -> server rejects confirm", before=="available" and r=="rejected", o)
    # F old URL / restored draft: same server insert path with stale payload
    d="2029-01-22"; tx(db, manual(H,d,"men"))
    r,o=booking_result(db, book(H,d,"'men'")); chk(db,"F restored draft / old URL rejected", r=="rejected", o)
    # G categories
    d="2029-01-23"; tx(db, manual(D,d))
    r=search(db,D,d,"both"); chk(db,"G decor manual -> search hidden", r=="hidden", r)
    r,o=booking_result(db, book(D,d,price=900)); chk(db,"G decor booking rejected", r=="rejected", o)
    d="2029-01-24"; ok0,o0=tx(db, manual(CAT,d,"men",who=V2U)); chk(db,'G catering partner saves men manual booking',ok0,o0)
    r=search(db,CAT,d,"women"); r2,o=booking_result(db, book(CAT,d,"'women'",price=800))
    chk(db,f"G catering men manual: search({r}) agrees with server({r2})", (r=="available")==(r2=="accepted"), o)
    d="2029-01-25"; tx(db, manual(P,d,slots=[{"from":"18:00","to":"20:00"}]))
    r=search(db,P,d,"both"); chk(db,"G photography 18-20 manual: free 14-16 still offered in search", r=="available", r)
    r=search(db,P,d,"both","18:30","19:30"); chk(db,"G photography search for 18:30-19:30 hidden", r=="hidden", r)
    r,o=booking_result(db, book(P,d,start="'14:00'",end="'16:00'",price=600)); chk(db,"G photography non-overlapping 14-16 accepted", r=="accepted", o)
    r,o=booking_result(db, book(P,d,start="'18:30'",end="'19:30'",price=600)); chk(db,"G photography overlapping 18:30-19:30 rejected by server", r=="rejected", o)
    # H closure vs manual booking distinct
    d="2029-01-28"
    tx(db, f"set local request.jwt.claim.sub='{V1U}'; set local role authenticated; insert into vendor_availability(vendor_id,date,status,note,men_status) values ('{H}','{d}','blocked','closure','blocked')")
    # app second-section upsert (VendorCalendar keeps prev men status)
    tx(db, f"set local request.jwt.claim.sub='{V1U}'; set local role authenticated; update vendor_availability set status='booked', women_status='booked', note='{json.dumps({'kind':'manual','section':'women'})}' where vendor_id='{H}' and date='{d}'")
    ok,row=psql(db, f"select coalesce(men_status::text,'-')||'|'||coalesce(women_status::text,'-') from vendor_availability where vendor_id='{H}' and date='{d}'")
    chk(db,"H men closure + women manual booking coexist", row=="blocked|booked", row)
    tx(db, unblock(H,d) if db=="abase" else f"set local request.jwt.claim.sub='{V1U}'; set local role authenticated; select cancel_manual_booking('{H}','{d}','women')")  # partner deletes the manual booking with the app's unblock (by vendor+date)
    ok,row=psql(db, f"select coalesce(men_status::text,'-') from vendor_availability where vendor_id='{H}' and date='{d}'")
    chk(db,"H deleting manual booking keeps men closure", row=="blocked", row or "row gone")

for db in ("abase","amig"):
    fresh(db)
    if db=="amig": migrate(db)
    scenarios(db)
p=sum(1 for _,o,_ in RESULTS if o); print(f"TOTAL {p}/{len(RESULTS)}")
