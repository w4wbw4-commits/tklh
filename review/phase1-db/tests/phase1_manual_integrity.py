# ---------------- 012: manual booking integrity (exec'd in run_phase1.py, db = "mig") ----------------
import json as _json
def _as(uid, sql): return f"set local request.jwt.claim.sub='{uid}'; set local role authenticated; {sql}"
def _tx(sql, uid=None): return psql(db, "begin; " + (_as(uid, sql) if uid else sql) + "; commit;")
def mrow(vendor, day, section="both", status="booked", slots=None, extra=None):
    meta = {"kind": "manual", "label": "manual", "section": section}
    if slots: meta["slots"] = slots
    if extra: meta.update(extra)
    men = f"'{status}'" if section == "men" else "NULL"; women = f"'{status}'" if section == "women" else "NULL"
    return (f"insert into vendor_availability(vendor_id,date,status,note,men_status,women_status) values ('{vendor}','{day}','{status}','{_json.dumps(meta)}',{men},{women}) "
            f"on conflict (vendor_id,date) do update set status=excluded.status,note=excluded.note,men_status=excluded.men_status,women_status=excluded.women_status")
def second_section(day, section, status="booked"):  # existing calendar flow: second section keeps the first
    col = "men_status" if section == "men" else "women_status"
    return f"update vendor_availability set status='booked', {col}='{status}' where vendor_id='{H}' and date='{day}'"
def cancel(vendor, day, section="NULL", slot="NULL", inv="NULL", uid=V1U):
    return _tx(f"select cancel_manual_booking('{vendor}','{day}',{section},{slot},{inv},'test')", uid)
def vrow(vendor, day):
    return psql(db, f"select coalesce(status::text,'-')||'|'||coalesce(men_status::text,'-')||'|'||coalesce(women_status::text,'-')||'|'||(booking_id is not null) from vendor_availability where vendor_id='{vendor}' and date='{day}'")[1] or "none"
def inv_for(day, num):
    hid = psql(db, f"select id from vendor_availability where vendor_id='{H}' and date='{day}'")[1]
    psql(db, f"insert into vendor_invoices(vendor_id,invoice_number,subtotal,vat_amount,total,status,source,availability_id) values ('{H}','{num}',100,15,115,'unpaid','manual','{hid}')", check=True)
def inv_status(num): return psql(db, f"select status from vendor_invoices where invoice_number='{num}'")[1] or "missing"
def obk(vendor, day, section="NULL", start="NULL", end="NULL", price=1000):
    return _tx(f"insert into bookings(customer_id,vendor_id,event_date,total_price,status,booking_section,start_time,end_time) values ('{C1}','{vendor}','{day}',{price},'pending',{section},{start},{end})", C1)
def v2(vendor, day):
    ok, out = psql(db, f"set role anon; select coalesce(json_agg(t),'[]') from availability_for_dates_v2('{day}','{day}') t where vendor_id='{vendor}'")
    return _json.loads(out)[0] if ok and out != "[]" else None

# 1) partial venue deletion keeps the other section + its invoice
d = "2030-02-01"
_tx(mrow(H, d, "men"), V1U); inv_for(d, "M-INV-1"); _tx(second_section(d, "women"), V1U); inv_for(d, "M-INV-2")
record("M1 two manual sections on one day", vrow(H, d) == "booked|booked|booked|false", vrow(H, d))
ok, o = cancel(H, d, "'men'", inv="'M-INV-1'"); record("M1 cancel men manual booking only", ok, o[:120])
record("M1 women manual booking still held", vrow(H, d) == "booked|-|booked|false", vrow(H, d))
record("M1 men invoice cancelled (kept), women invoice untouched", inv_status("M-INV-1") + "|" + inv_status("M-INV-2") == "cancelled|unpaid", inv_status("M-INV-1") + "|" + inv_status("M-INV-2"))
ok, o = obk(H, d, "'men'"); record("M1 men section bookable online again", ok, o[:120])
ok, o = obk(H, d, "'women'"); record("M1 women still rejected", not ok and "date_held_manually" in o, o[:120])

# 2) closure preserved when the manual booking beside it is cancelled
d = "2030-02-02"
_tx(f"insert into vendor_availability(vendor_id,date,status,note,men_status) values ('{H}','{d}','blocked','closure','blocked')", V1U)
_tx(second_section(d, "women"), V1U)
ok, o = cancel(H, d, "'women'"); record("M2 cancel women manual beside men closure", ok, o[:120])
record("M2 men closure kept", vrow(H, d) == "blocked|blocked|-|false", vrow(H, d))
ok, o = obk(H, d, "'men'"); record("M2 men still closed to customers", not ok, o[:120])
ok, o = obk(H, d, "'women'"); record("M2 women bookable after cancel", ok, o[:120])

# 3) online booking preserved when a manual section beside it is cancelled
d = "2030-02-03"
_tx(mrow(H, d, "men"), V1U); ok, o = obk(H, d, "'women'"); record("M3 online women beside manual men", ok, o[:120])
ok, o = cancel(H, d, "'men'"); record("M3 cancel manual men", ok, o[:120])
record("M3 online women booking intact + visible", live(d, "women") == "1" and vrow(H, d).split("|")[2] == "pending", vrow(H, d))
ok, o = obk(H, d, "'men'"); record("M3 men bookable online", ok, o[:120])

# 4) whole-venue manual cancel: day opens, invoice history kept
d = "2030-02-04"
_tx(mrow(H, d), V1U); inv_for(d, "M-INV-4")
ok, o = cancel(H, d); record("M4 cancel whole-venue manual booking", ok, o[:120])
record("M4 day free and invoice kept as cancelled", vrow(H, d) == "none" and inv_status("M-INV-4") == "cancelled", vrow(H, d) + "|" + inv_status("M-INV-4"))
ok, o = cancel(H, d); record("M4 cancelling twice -> not found (no side effects)", not ok and "manual_booking_not_found" in o, o[:120])
_tx(mrow(H, "2030-02-05"), V1U)
ok, o = cancel(H, "2030-02-05", uid=V2U); record("M4 other partner cannot cancel", not ok and "not_authorized" in o, o[:120])
ok, o = cancel(H, "2030-02-05", uid=C1); record("M4 customer cannot cancel", not ok and "not_authorized" in o, o[:120])

# 5) hourly manual vs online
d = "2030-03-01"
ok, o = _tx(mrow(P, d, slots=[{"from": "18:00", "to": "20:00", "customer_name": "x"}]), V1U); record("H1 partner records 18:00-20:00", ok, o[:120])
s = v2(P, d); record("H1 search: day not whole-day hidden, busy 18-20", s and s["whole_day"] is False and s["busy"] == [{"from": "18:00", "to": "20:00"}], str(s)[:140])
ok, o = obk(P, d, start="'18:30'", end="'19:30'", price=600); record("H1 online overlapping 18:30-19:30 rejected", not ok and "time_held_manually" in o, o[:120])
ok, o = obk(P, d, start="'17:00'", end="'18:01'", price=600); record("H1 online 17:00-18:01 (1 min overlap) rejected", not ok, o[:120])
ok, o = obk(P, d, start="'14:00'", end="'16:00'", price=600); record("H1 online 14:00-16:00 accepted", ok, o[:120])
ok, o = obk(P, d, start="'20:00'", end="'21:00'", price=600); record("H1 online 20:00-21:00 (touching) accepted", ok, o[:120])
ok, o = obk(P, d, price=600); record("H1 untimed online booking accepted (existing hourly rule)", ok, o[:120])
s = v2(P, d); record("H1 search busy now lists manual + online windows", s and len(s["busy"]) == 3, str(s["busy"] if s else None)[:160])
ok, o = _tx(mrow(P, d, slots=[{"from": "18:00", "to": "20:00"}, {"from": "15:00", "to": "17:00"}]), V1U)
record("H2 partner manual 15-17 over online 14-16 rejected", not ok and "availability_has_booking" in o, o[:120])
ok, o = _tx(mrow(P, d, slots=[{"from": "18:00", "to": "20:00"}, {"from": "22:00", "to": "23:00"}]), V1U)
record("H2 partner manual 22-23 (free) accepted", ok, o[:120])
ok, o = cancel(P, d, slot="'18:00'"); record("H3 cancel the 18:00 appointment only", ok and "slot_cancelled" in o, o[:120])
s = v2(P, d); record("H3 22-23 appointment kept", s and {"from": "22:00", "to": "23:00"} in s["busy"] and {"from": "18:00", "to": "20:00"} not in s["busy"], str(s["busy"] if s else None)[:160])
ok, o = obk(P, d, start="'18:30'", end="'19:30'", price=600); record("H3 freed 18:30-19:30 now bookable", ok, o[:120])
ok, o = obk(P, d, start="'22:15'", end="'22:45'", price=600); record("H3 22:15 still rejected", not ok, o[:120])
bid = psql(db, f"select id from bookings where vendor_id='{P}' and event_date='{d}' and start_time='14:00'")[1]
ok, o = psql(db, f"update bookings set start_time='22:00', end_time='22:30' where id='{bid}'"); record("H4 reschedule online booking into manual window rejected", not ok, o[:120])
ok, o = psql(db, f"update bookings set start_time='10:00', end_time='11:00' where id='{bid}'"); record("H4 reschedule to free time accepted", ok, o[:120])
d = "2030-03-02"
_tx(f"insert into vendor_availability(vendor_id,date,status,note) values ('{P}','{d}','blocked','closed')", V1U)
s = v2(P, d); record("H5 hourly whole-day closure -> search whole_day", s and s["whole_day"] is True, str(s)[:120])
ok, o = obk(P, d, start="'10:00'", end="'11:00'", price=600); record("H5 timed booking on closed day rejected", not ok, o[:120])
d = "2030-03-03"
_tx(mrow(P, d, extra={"event_time": "20:00"}), V1U)  # legacy: no end time, no slots -> whole day
s = v2(P, d); record("H6 manual booking without times stays whole-day (conservative)", s and s["whole_day"] is True, str(s)[:120])
record("H7 note parser: slots[] / event+end / garbage",
       psql(db, """select manual_slots_from_note('{"kind":"manual","slots":[{"from":"9:00"}]}')::text||'|'||manual_slots_from_note('{"kind":"manual","event_time":"10:00","end_time":"12:00"}')::text||'|'||coalesce(manual_slots_from_note('not json')::text,'null')""")[1]
       == '[{"to": "23:59", "from": "09:00"}]|[{"to": "12:00", "from": "10:00"}]|null',
       psql(db, """select manual_slots_from_note('{"kind":"manual","slots":[{"from":"9:00"}]}')::text""")[1])

# 6) concurrency: 10 online + 1 manual on the same hour at the same time
d = "2030-03-10"
def _w(i):
    if i == 0:
        return _as(V1U, mrow(P, d, slots=[{"from": "18:00", "to": "19:00"}]))
    return _as(C1, f"insert into bookings(customer_id,vendor_id,event_date,total_price,status,start_time,end_time) values ('{C1}','{P}','{d}',600,'pending','18:00','19:00')")
n, errs = race(db, 11, _w)
ok, nb = psql(db, f"select count(*) from bookings where vendor_id='{P}' and event_date='{d}' and status in ('pending','confirmed')")
ok, nm = psql(db, f"select count(*) from vendor_availability where vendor_id='{P}' and date='{d}' and manual_status is not null")
record("C1 11 concurrent manual/online attempts on 18-19 -> exactly one holds the hour", n == 1 and int(nb) + int(nm) == 1, f"{n} ok; online={nb} manual={nm}")
d = "2030-03-11"
def _w2(i):
    return _as(C1, f"insert into bookings(customer_id,vendor_id,event_date,total_price,status,start_time,end_time) values ('{C1}','{P}','{d}',600,'pending','{8+i:02d}:00','{9+i:02d}:00')")
n, errs = race(db, 6, _w2); record("C2 6 concurrent non-overlapping hourly bookings all accepted", n == 6, f"{n} ok")
d = "2030-03-12"
def _w3(i):
    sec = "men" if i % 2 else "women"
    if i == 0: return _as(V1U, mrow(H, d, "men"))
    return _as(C1, f"insert into bookings(customer_id,vendor_id,event_date,total_price,status,booking_section) values ('{C1}','{H}','{d}',1000,'pending','{sec}')")
n, errs = race(db, 9, _w3)
ok, men_n = psql(db, f"select count(*) from bookings where vendor_id='{H}' and event_date='{d}' and booking_section='men' and status='pending'")
ok, wom_n = psql(db, f"select count(*) from bookings where vendor_id='{H}' and event_date='{d}' and booking_section='women' and status='pending'")
ok, man_n = psql(db, f"select count(*) from vendor_availability where vendor_id='{H}' and date='{d}' and manual_men_status is not null")
record("C3 concurrent manual men + online men/women -> one men holder, one women", int(men_n) + int(man_n) == 1 and wom_n == "1", f"online men={men_n} manual men={man_n} women={wom_n}")

# 7) catering / decor: one indivisible day, search and server agree
d = "2030-04-01"
_tx(mrow("00000000-0000-0000-0000-0000000000a4", d, "men"), "00000000-0000-0000-0000-0000000000b2")
s = v2("00000000-0000-0000-0000-0000000000a4", d)
ok, o = obk("00000000-0000-0000-0000-0000000000a4", d, "'women'", price=800)
record("K1 catering men-section row: search marks day held, server rejects women", s and s["whole_day"] is True and not ok, f"{s and s['whole_day']} / {o[:80]}")
_tx(mrow(D, d), V1U); s = v2(D, d); ok, o = obk(D, d, price=900)
record("K2 decor manual day: search held, server rejects", s and s["whole_day"] is True and not ok, o[:100])
ok, o = obk(D, "2030-04-02", price=900); record("K3 decor free day accepted", ok, o[:100])
record("K4 hall men row still offers women (v2 keeps sections)", (lambda s: s and s["men_status"] == "booked" and s["women_status"] is None)(v2(H, "2030-02-03") if False else (_tx(mrow(H, "2030-04-03", "men"), V1U), v2(H, "2030-04-03"))[1]), "")

# 8) history: nothing deleted
ok, n = psql(db, "select count(*) from vendor_invoices where invoice_number like 'M-INV-%'")
record("F1 all manual invoices still exist after cancellations", n == "3", n)
ok, n = psql(db, "select count(*) from partner_activity_log where action='manual_booking_cancelled'")
record("F2 every cancellation logged with reason", int(n) >= 5, n)
ok, n = psql(db, "select count(*) from pg_proc where proname in ('cancel_manual_booking','availability_for_dates_v2') and has_function_privilege('anon', oid, 'execute')")
record("F3 anon may search (v2) but not cancel", n == "1", n)
