# ---------------- 013: hourly time required before confirmation (exec'd in run_phase1.py) ----------------
def _bid(day, extra=""): return psql(db, f"select id from bookings where vendor_id='{P}' and event_date='{day}' {extra} order by created_at desc limit 1")[1]
def _st(i): return psql(db, f"select status||'|'||coalesce(start_time::text,'-')||'|'||coalesce(end_time::text,'-') from bookings where id='{i}'")[1]
def confirm(i, s, e, uid=V1U): return _tx(f"select confirm_hourly_booking('{i}','{s}','{e}')", uid)
d = "2030-05-01"
ok, o = obk(P, d, price=600); record("T1 wizard request without time accepted as pending", ok, o[:100]); b1 = _bid(d)
record("T1 it is a request (status pending), not a booking", _st(b1).startswith("pending|-|-"), _st(b1))
ok, o = _tx(f"update bookings set status='confirmed' where id='{b1}'", V1U); record("T1 partner confirm without time -> rejected", not ok and "hourly_time_required" in o, o[:100])
ok, o = confirm(b1, "10:00", "09:00"); record("T1 end before start -> rejected", not ok and "hourly_time_invalid" in o, o[:100])
ok, o = confirm(b1, "10:00", "12:00"); record("T2 partner sets 10-12 and confirms", ok and _st(b1) == "confirmed|10:00:00|12:00:00", _st(b1))
ok, o = obk(P, d, start="'11:00'", end="'11:30'", price=600); record("T2 online 11:00-11:30 now rejected", not ok, o[:100])
d = "2030-05-02"
_tx(mrow(P, d, slots=[{"from": "18:00", "to": "20:00"}]), V1U)
ok, o = obk(P, d, price=600); b2 = _bid(d); record("T3 untimed request beside manual 18-20 accepted (pending)", ok, o[:100])
ok, o = confirm(b2, "18:30", "19:30"); record("T3 confirming into manual slot -> rejected", not ok and "time_held_manually" in o, o[:100])
record("T3 request stays pending and untimed after failed confirm", _st(b2) == "pending|-|-", _st(b2))
ok, o = confirm(b2, "14:00", "15:00"); record("T3 non-overlapping confirm accepted", ok, o[:100])
d = "2030-05-03"
obk(P, d, price=600); obk(P, d, price=600)
ids = psql(db, f"select string_agg(id::text, ',' order by created_at) from bookings where vendor_id='{P}' and event_date='{d}'")[1].split(",")
ok1, _ = confirm(ids[0], "16:00", "18:00"); ok2, o = confirm(ids[1], "17:00", "19:00")
record("T4 two untimed requests confirmed into overlapping times -> second rejected", ok1 and not ok2 and "booking_conflict" in o, o[:100])
ok, o = confirm(ids[1], "18:00", "19:00"); record("T4 second confirmed at adjacent time", ok, o[:100])
ok, o = confirm(ids[1], "09:00", "10:00", uid=C1); record("T5 customer cannot confirm", not ok and "not_authorized" in o, o[:100])
ok, o = confirm(ids[1], "09:00", "10:00", uid=V2U); record("T5 other partner cannot confirm", not ok and "not_authorized" in o, o[:100])
d = "2030-05-04"
ok, o = _tx(f"insert into bookings(customer_id,vendor_id,event_date,total_price,status) values ('{C1}','{P}','{d}',600,'confirmed') returning status", C1)
record("T6 direct URL posting status=confirmed is forced to pending", ok and "pending" in o, o[:100])
_tx(mrow(P, d, slots=[{"from": "12:00", "to": "13:00"}]), V1U)
ok, o = obk(P, d, start="'12:30'", end="'13:30'", price=600); record("T7 stale draft with overlapping time rejected", not ok and "time_held_manually" in o, o[:100])
d = "2030-05-05"
inv0 = psql(db, "select count(*)||'|'||coalesce(sum(total),0) from vendor_invoices")[1]
_tx(mrow(P, d, slots=[{"from": "18:00"}]), V1U)
record("T8 legacy slot without end stored with no invented time", psql(db, f"select manual_slots::text from vendor_availability where vendor_id='{P}' and date='{d}'")[1] == '[{"to": null, "from": "18:00"}]', psql(db, f"select manual_slots::text from vendor_availability where vendor_id='{P}' and date='{d}'")[1])
ok, o = obk(P, d, start="'22:00'", end="'23:00'", price=600); record("T8 open-ended slot blocks later hours", not ok, o[:100])
ok, o = obk(P, d, start="'15:00'", end="'17:00'", price=600); record("T8 earlier hours bookable", ok, o[:100])
ok, o = _tx(f"select set_manual_slot_end_time('{P}','{d}','18:00','17:00')", V1U); record("T8 end time before start rejected", not ok, o[:100])
ok, o = _tx(f"select set_manual_slot_end_time('{P}','{d}','18:00','20:00')", C1); record("T8 customer cannot set end time", not ok and "not_authorized" in o, o[:100])
ok, o = _tx(f"select set_manual_slot_end_time('{P}','{d}','18:00','20:00')", V1U); record("T8 partner adds missing end time", ok, o[:100])
ok, o = obk(P, d, start="'22:00'", end="'23:00'", price=600); record("T8 22-23 bookable after end time set", ok, o[:100])
ok, o = obk(P, d, start="'19:00'", end="'19:30'", price=600); record("T8 19:00 still blocked", not ok, o[:100])
ok, o = _tx(f"select set_manual_slot_end_time('{P}','{d}','18:00','21:00')", V1U); record("T8 cannot overwrite an existing end time", not ok and "not_found" in o, o[:100])
record("T8 invoices unchanged by time edits", psql(db, "select count(*)||'|'||coalesce(sum(total),0) from vendor_invoices")[1] == inv0, inv0)
d = "2030-05-06"
_tx(mrow(P, d, extra={"event_time": "20:00"}), V1U)
ok, o = obk(P, d, start="'10:00'", end="'11:00'", price=600); record("T9 legacy event_time without end blocks whole day", not ok, o[:100])
ok, o = _tx(f"select set_manual_slot_end_time('{P}','{d}','19:00','21:00')", V1U); record("T9 wrong start time -> not found (no guessing)", not ok, o[:100])
ok, o = _tx(f"select set_manual_slot_end_time('{P}','{d}','20:00','22:00')", V1U); record("T9 partner completes 20-22", ok, o[:100])
ok, o = obk(P, d, start="'10:00'", end="'11:00'", price=600); record("T9 morning now bookable", ok, o[:100])
ok, o = obk(H, "2030-05-07", "'men'"); hb = psql(db, f"select id from bookings where vendor_id='{H}' and event_date='2030-05-07'")[1]
ok, o = _tx(f"update bookings set status='confirmed' where id='{hb}'", V1U); record("T10 venue confirmation unchanged (no time needed)", ok, o[:100])
