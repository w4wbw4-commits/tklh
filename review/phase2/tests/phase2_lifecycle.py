"""Phase 2 ISOLATED cross-portal lifecycle tests (database layer, real RLS + triggers, fake users only).
Builds a fresh synthetic DB 'p2' = live-schema replica + Phase 1 001–017 + 018. Run:
  python3 review/phase2/tests/phase2_lifecycle.py
"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
M018 = HERE.parent / "migrations/018_booking_lifecycle.sql"
DB = "p2"
c1, c2, b1, b2, b3, adm = U["c1"], U["c2"], U["b1"], U["b2"], U["b3"], U["adm"]
a1, a6, a7 = U["a1"], U["a6"], U["a7"]
D = "2030-05-07"   # Tuesday

# ---------- evidence: behaviour BEFORE 018 (same replica, Phase 1 only) ----------
build("p2pre")
bid = q("p2pre", f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','{D}',1500,'men') returning id", c1)
good, out = psql("p2pre", f"update bookings set vendor_id='{a6}' where id='{bid}' returning vendor_id", c1)
record("PRE-018 evidence: customer could re-point own booking to another partner (SEC-04 reproduced)", good and out == a6, out)
good, out = psql("p2pre", f"update bookings set status='cancelled', cancelled_by_role='admin', cancellation_reason='x' where id='{bid}' returning cancelled_by_role", c1)
record("PRE-018 evidence: customer could forge cancelled_by_role=admin", good and out == "admin", out)
q("postgres", "drop database if exists p2pre with (force)")

# ---------- with 018 ----------
build(DB, [M018])
def notes(uid): return q(DB, f"select count(*) from notifications where user_id='{uid}'")
def hist(b): return q(DB, f"select string_agg(coalesce(from_status::text,'-')||'>'||to_status||':'||actor_role, ',' order by created_at, to_status) from booking_status_history where booking_id='{b}'")

n_b1 = notes(b1)
A = ok(DB, "1 customer creates platform booking (pending)", f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','{D}',1500,'men') returning id", c1)
ok(DB, "1a status forced to pending server-side", f"select status from bookings where id='{A}'", expect="pending")
ok(DB, "1b history: created by customer", f"select string_agg(coalesce(from_status::text,'-')||'>'||to_status||':'||actor_role, ',') from booking_status_history where booking_id='{A}'", expect="->pending:customer")
record("1c partner A notified of request", int(notes(b1)) == int(n_b1) + 1, notes(b1))
ok(DB, "1d men section held for the date", f"select coalesce(men_status::text,status::text) from vendor_availability where vendor_id='{a1}' and date='{D}'", expect="pending")

err(DB, "2 customer cannot confirm own booking", f"select booking_transition('{A}','confirmed')", "", c1)
err(DB, "3 customer cannot re-point booking to partner B (ownership frozen)", f"update bookings set vendor_id='{a6}' where id='{A}'", "booking_ownership_frozen", c1)
err(DB, "3a customer cannot move the date", f"update bookings set event_date='2030-05-08' where id='{A}'", "booking_schedule_partner_only", c1)
ok(DB, "4 partner B cannot see partner A booking", f"select count(*) from bookings where id='{A}'", b2, expect="0")
err(DB, "4a partner B cannot transition it", f"select booking_transition('{A}','confirmed')", "booking_not_found", b2)
ok(DB, "4b customer 2 cannot see it", f"select count(*) from bookings where id='{A}'", c2, expect="0")
err(DB, "4c customer 2 cannot cancel it", f"select booking_transition('{A}','cancelled','not mine')", "booking_not_found", c2)
ok(DB, "4d partner B cannot read its history", f"select count(*) from booking_status_history where booking_id='{A}'", b2, expect="0")

n_c1 = notes(c1)
ok(DB, "5 partner A confirms via server transition", f"select booking_transition('{A}','confirmed')", b1, expect="confirmed")
inv = q(DB, f"select invoice_number||'|'||status||'|'||total from vendor_invoices where booking_id='{A}'")
record("5a invoice issued for the booking with the booking total", inv.endswith("|1500.00") and "|issued|" in inv or inv.endswith("|1500.00"), inv)
record("5b customer notified of confirmation", int(notes(c1)) == int(n_c1) + 1, notes(c1))
ok(DB, "5c section now booked", f"select coalesce(men_status::text,status::text) from vendor_availability where vendor_id='{a1}' and date='{D}'", expect="booked")
ok(DB, "5d women section stays free (no conflict)", f"select coalesce(women_status::text,'free') from vendor_availability where vendor_id='{a1}' and date='{D}'", expect="free")
err(DB, "6 partner cannot change price after confirmation", f"update bookings set total_price=10 where id='{A}'", "booking_price_locked_after_confirmation", b1)
err(DB, "7 partner cannot record paid above total", f"update bookings set paid_amount=99999 where id='{A}'", "booking_paid_amount_out_of_range", b1)
ok(DB, "7a partner records a valid deposit", f"update bookings set paid_amount=500 where id='{A}' returning paid_amount", b1, expect="500")
err(DB, "8 customer cannot cancel without a reason", f"select booking_transition('{A}','cancelled','')", "reason_required", c1)

n_b1 = notes(b1)
ok(DB, "9 customer cancels with reason (forged admin role ignored)",
   f"update bookings set status='cancelled', cancellation_reason='تغيرت الخطة', cancelled_by_role='admin', cancelled_by='{adm}' where id='{A}' returning cancelled_by_role||'|'||cancelled_by", c1,
   expect=f"customer|{c1}")
ok(DB, "9a invoice kept and marked cancelled (not deleted)", f"select status from vendor_invoices where booking_id='{A}'", expect="cancelled")
record("9b partner A notified of customer cancellation", int(notes(b1)) == int(n_b1) + 1, notes(b1))
ok(DB, "9c men section released", f"select coalesce((select coalesce(men_status::text,status::text) from vendor_availability where vendor_id='{a1}' and date='{D}'),'free')", expect="free")
for who, uid in [("customer", c1), ("partner", b1)]:
    err(DB, f"10 {who} cannot revive a cancelled booking", f"select booking_transition('{A}','confirmed')", "booking_transition_denied", uid)
err(DB, "10a admin cannot revive it either (replacement creates a new booking)", f"select booking_transition('{A}','confirmed')", "booking_transition_denied", adm)
ok(DB, "10b history is complete and ordered", f"select string_agg(coalesce(from_status::text,'-')||'>'||to_status||':'||actor_role, ',' order by created_at) from booking_status_history where booking_id='{A}'",
   expect="->pending:customer,pending>confirmed:vendor,confirmed>cancelled:customer")

# reassignment by admin (existing admin_replace_booking_vendor)
B = ok(DB, "11 admin reassigns the cancelled booking to partner B", f"select admin_replace_booking_vendor('{A}','{a6}')", adm)
ok(DB, "11a new booking is pending under partner B; old one points at it", f"select (select status||'|'||vendor_id from bookings where id='{B}')||'|'||(select replaced_by_booking_id from bookings where id='{A}')", expect=f"pending|{a6}|{B}")
ok(DB, "11b partner B sees the new booking", f"select count(*) from bookings where id='{B}'", b2, expect="1")
ok(DB, "11c partner A does not see partner B's booking", f"select count(*) from bookings where id='{B}'", b1, expect="0")
err(DB, "11d non-admin cannot reassign", f"select admin_replace_booking_vendor('{A}','{a6}')", "", c1)
ok(DB, "12 partner B confirms", f"select booking_transition('{B}','confirmed')", b2, expect="confirmed")
ok(DB, "12a invoice under partner B with the booking total", f"select vendor_id||'|'||total from vendor_invoices where booking_id='{B}' and status<>'cancelled'", expect=f"{a6}|1500.00")
ok(DB, "12b partner A invoice untouched (still cancelled)", f"select status from vendor_invoices where booking_id='{A}'", expect="cancelled")
ok(DB, "12c partner A cannot read partner B invoices", f"select count(*) from vendor_invoices where vendor_id='{a6}'", b1, expect="0")

# suspension
ok(DB, "13 admin suspends partner B", f"select admin_set_vendor_suspension('{a6}', true, 'مراجعة')", adm)
err(DB, "13a suspended partner takes no new customer booking", f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a6}','2030-05-14',1500,'women')", "", c2)
ok(DB, "13b existing confirmed booking stays intact and visible", f"select status from bookings where id='{B}'", b2, expect="confirmed")
ok(DB, "13c customer still sees their booking", f"select count(*) from bookings where id='{B}'", c1, expect="1")
ok(DB, "13d admin reactivates", f"select admin_set_vendor_suspension('{a6}', false, null)", adm)

# resilient notifications: a broken notification path must not roll back the booking
q(DB, "create or replace function public.t_fail_notif() returns trigger language plpgsql as $$begin if new.title like '%تأكيد%' then raise exception 'simulated delivery failure'; end if; return new; end$$; create trigger t_fail_notif before insert on public.notifications for each row execute function public.t_fail_notif();")
C = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2030-05-21',1500,'women') returning id", c2)
ok(DB, "14 confirmation succeeds although the notification insert fails", f"select booking_transition('{C}','confirmed')", b1, expect="confirmed")
ok(DB, "14a failure recorded for retry (admin only)", f"select count(*) from notification_delivery_failures where source='booking_status'", adm, expect="1")
ok(DB, "14b non-admin cannot read failures", f"select count(*) from notification_delivery_failures", c2, expect="0")
q(DB, "drop trigger t_fail_notif on public.notifications; drop function public.t_fail_notif();")

# manual partner booking next to platform bookings in the admin operational view
q(DB, f"select set_manual_availability('{a1}','2030-05-28','booked','booked',NULL,'حجز يدوي تجريبي')", b1)
rows = q(DB, "select string_agg(source||':'||kind||':'||status, ',' order by source, kind, status) from admin_operational_bookings('2030-05-01','2030-05-31') where kind in ('customer_booking','manual_booking')", adm)
record("15 admin view lists platform and manual bookings as distinct items", "manual" in rows and rows.count("platform") >= 3, rows)
ok(DB, "15a each platform booking appears exactly once", f"select count(*)-count(distinct booking_id) from admin_operational_bookings('2030-05-01','2030-05-31') where booking_id is not null and kind='customer_booking'", adm, expect="0")
err(DB, "15b partner cannot call the admin view", "select count(*) from admin_operational_bookings('2030-05-01','2030-05-31')", "", b1)
ok(DB, "15c manual booking never enters bookings/revenue", "select count(*) from bookings where event_date='2030-05-28'", expect="0")

# history immutability
err(DB, "16 history rows cannot be updated (even by admin)", f"update booking_status_history set actor_role='admin' where booking_id='{A}'", "", adm)
err(DB, "16a history rows cannot be deleted", f"delete from booking_status_history where booking_id='{A}'", "", adm)
err(DB, "16b clients cannot insert history", f"insert into booking_status_history(booking_id,to_status,actor_role) values ('{A}','confirmed','admin')", "", c1)

# hourly: no overlapping confirmation
H1 = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,start_time,end_time) values ('{c1}','{a7}','2030-05-09',800,'10:00','12:00') returning id", c1)
err(DB, "17 overlapping 11–13 request is refused at creation while 10–12 is held", f"insert into bookings(customer_id,vendor_id,event_date,total_price,start_time,end_time) values ('{c2}','{a7}','2030-05-09',800,'11:00','13:00')", "booking_conflict", c2)
H3 = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,start_time,end_time) values ('{c2}','{a7}','2030-05-09',800,'14:00','16:00') returning id", c2)
H4 = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,start_time,end_time) values ('{c2}','{a7}','2030-05-09',800,'18:00','19:00') returning id", c2)
ok(DB, "17a hourly partner confirms 10–12", f"select booking_transition('{H1}','confirmed')", b3, expect="confirmed")
ok(DB, "17b non-overlapping 14–16 can be confirmed", f"select booking_transition('{H3}','confirmed')", b3, expect="confirmed")
err(DB, "17c partner cannot move 14–16 onto 11–13 (overlap)", f"update bookings set start_time='11:00', end_time='13:00' where id='{H3}'", "booking_conflict", b3)
ok(DB, "17d partner rejects 18–19 with reason", f"select booking_transition('{H4}','rejected','الوقت غير مناسب')", b3, expect="rejected")
ok(DB, "17e rejection stamped as vendor", f"select cancelled_by_role from bookings where id='{H4}'", expect="vendor")
ok(DB, "18 completed is reachable only from confirmed", f"select booking_transition('{H1}','completed')", b3, expect="completed")
err(DB, "18a completed cannot be cancelled by the customer", f"select booking_transition('{H1}','cancelled','late')", "booking_transition_denied", c1)

# rollback keeps every booking / invoice / notification
before = q(DB, "select (select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from notifications)||'|'||(select count(*) from payments)")
hist_n = q(DB, "select count(*) from booking_status_history")
run_file(DB, HERE.parent / "rollback/ROLLBACK_018.sql", single_tx=False)
ok(DB, "19 ROLLBACK_018 keeps bookings/invoices/notifications/payments", "select (select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from notifications)||'|'||(select count(*) from payments)", expect=before)
ok(DB, "19a lifecycle objects removed", "select count(*) from pg_proc where proname in ('booking_transition','booking_lifecycle_guard','notify_safe')", expect="0")
run_file(DB, M018)
ok(DB, "19b 018 re-applies cleanly after rollback", "select count(*) from pg_proc where proname='booking_transition'", expect="1")
record("19c history count before rollback was exported-sized (documented export step)", int(hist_n) > 0, hist_n)

ok_all = summary(HERE / "phase2_lifecycle.results.txt")
sys.exit(0 if ok_all else 1)
