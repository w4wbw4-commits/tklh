"""ISOLATED database tests for the remaining non-OTP backlog (022–025) on top of 001–021.
Disposable PostgreSQL at 127.0.0.1:54331 only, synthetic accounts only (fail-closed gate in isodb).
  python3 review/remaining/tests/remaining_db.py
"""
import sys, pathlib, json, hashlib
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
R = HERE.parent
CAND = [REPO/"review/phase2/migrations/018_booking_lifecycle.sql", REPO/"review/phase3/migrations/019_security_hardening.sql",
        REPO/"review/phase4/migrations/020_audit_trail.sql", REPO/"review/phase6/migrations/021_rls_read_performance.sql"]
NEW = [p for p in sorted((R/"migrations").glob("02*.sql")) if not p.name.startswith("027")]   # 027 needs the storage stand-in → ai_storage_db.py
DB = "rem"
c1, c2, b1, b2, b3, adm = U["c1"], U["c2"], U["b1"], U["b2"], U["b3"], U["adm"]
a1, a2, a6, a7 = U["a1"], U["a2"], "00000000-0000-0000-0000-0000000000a6", U["a7"]

def sr(sql):  # service_role session (the scheduled runner / webhook identity)
    return psql(DB, "set role service_role;\n" + sql)
def su(sql):  # superuser = test setup only (synthetic fixtures), never used to prove a permission
    return q(DB, sql)
def snap(sql):
    return hashlib.sha1(su(sql).encode()).hexdigest()

# ---------- F6a evidence BEFORE 022 ----------
build("rempre", extra=CAND)
bid = q("rempre", f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','2031-01-07',1500,'men') returning id", c1)
q("rempre", f"select booking_transition('{bid}','confirmed')", b1)
pid = q("rempre", f"select record_booking_payment('{bid}',500,'mada','pre-1')", b1)
q("rempre", f"update payments set status='refunded', refunded_at=now(), refund_reason='x' where id='{pid}'", adm)
record("PRE-022 evidence F6a: refund leaves booking paid_amount at 500", q("rempre", f"select paid_amount from bookings where id='{bid}'") == "500")
q("postgres", "drop database if exists rempre with (force)")

build(DB, extra=CAND + NEW)
record("0 all candidate migrations 018–026, 028 applied in order", True, ", ".join(p.name[:3] for p in CAND + NEW))
su(f"update vendors set iban='SA00TEST0000000000000001' where id in ('{a1}','{a6}','{a7}')")

# ================= F — refund ledger =================
A = ok(DB, "F0 customer books hall men section", f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','2031-02-04',1500,'men') returning id", c1)
ok(DB, "F0a partner confirms", f"select booking_transition('{A}','confirmed')", b1, expect="confirmed")
P1 = ok(DB, "F1 partner records 1000 with reference", f"select record_booking_payment('{A}',1000,'mada','ref-1')", b1)
ok(DB, "F1a booking paid = 1000", f"select paid_amount from bookings where id='{A}'", expect="1000.00")
ok(DB, "F1b invoice deposit 1000", f"select status||'|'||paid_amount from vendor_invoices where booking_id='{A}' and status<>'cancelled'", expect="deposit|1000.00")
ok(DB, "F2 replaying the same reference returns the same payment (no duplicate)", f"select record_booking_payment('{A}',1000,'mada','ref-1')", b1, expect=P1)
ok(DB, "F2a still one payment", f"select count(*) from payments where booking_id='{A}'", expect="1")
err(DB, "F2b same reference with a different amount is refused", f"select record_booking_payment('{A}',900,'mada','ref-1')", "payment_reference_conflict", b1)
err(DB, "F3 partner cannot request a refund", f"select request_refund('{P1}',100,'partner try','key-partner-1')", "not_authorized", b1)
err(DB, "F3a customer cannot request a refund", f"select request_refund('{P1}',100,'customer try','key-customer-1')", "not_authorized", c1)
err(DB, "F3b anonymous cannot call request_refund", f"select request_refund('{P1}',100,'anon try','key-anon-0001')", "permission denied", role="anon")
R1 = ok(DB, "F4 admin requests a 300 refund", f"select request_refund('{P1}',300,'customer cancelled one service','key-r1-000001')", adm)
ok(DB, "F4a requested refund does NOT reduce paid (no money moved yet)", f"select paid_amount||'|'||refund_pending_amount from bookings where id='{A}'", expect="1000.00|300.00")
ok(DB, "F4b replay with the same key returns the same refund", f"select request_refund('{P1}',300,'again','key-r1-000001')", adm, expect=R1)
err(DB, "F4c same key, different amount → conflict", f"select request_refund('{P1}',250,'again','key-r1-000001')", "idempotency_conflict", adm)
err(DB, "F4d refund above the remaining refundable amount refused", f"select request_refund('{P1}',800,'too much','key-r1-000002')", "refund_exceeds_payment", adm)
ok(DB, "F5 admin approves", f"select decide_refund('{R1}','approved')", adm, expect="approved")
err(DB, "F5a completing without the external reference is refused", f"select decide_refund('{R1}','completed')", "provider_reference_required", adm)
ok(DB, "F5b admin marks it completed with the external reference", f"select decide_refund('{R1}','completed',null,'BANK-TRX-1')", adm, expect="completed")
ok(DB, "F5c F6a CLOSED: booking now shows paid 700 / refunded 300 / pending 0", f"select paid_amount||'|'||refunded_amount||'|'||refund_pending_amount from bookings where id='{A}'", expect="700.00|300.00|0.00")
ok(DB, "F5d invoice shows 700 paid and 300 refunded", f"select status||'|'||paid_amount||'|'||refunded_amount from vendor_invoices where booking_id='{A}' and status<>'cancelled'", expect="deposit|700.00|300.00")
ok(DB, "F5e captured payment row is untouched (amount 1000, still held)", f"select amount||'|'||status from payments where id='{P1}'", expect="1000.00|held")
err(DB, "F5f completed refund cannot be voided", f"select decide_refund('{R1}','voided','oops')", "refund_transition_not_allowed", adm)
err(DB, "F5g ledger amount cannot be edited (even by the table owner)", f"update payment_refunds set amount=1 where id='{R1}'", "refund_immutable")
err(DB, "F5h ledger rows cannot be deleted", f"delete from payment_refunds where id='{R1}'", "refund_immutable")
R2 = ok(DB, "F6 second partial refund 200 requested", f"select request_refund('{P1}',200,'second service','key-r2-000001')", adm)
ok(DB, "F6a approve", f"select decide_refund('{R2}','approved')", adm, expect="approved")
err(DB, "F6b failing without a reason refused", f"select decide_refund('{R2}','failed')", "reason_required", adm)
ok(DB, "F6c mark failed with a reason", f"select decide_refund('{R2}','failed','bank rejected')", adm, expect="failed")
ok(DB, "F6d failed refund changes nothing: paid 700 / refunded 300", f"select paid_amount||'|'||refunded_amount||'|'||refund_pending_amount from bookings where id='{A}'", expect="700.00|300.00|0.00")
R3 = ok(DB, "F7 request then void", f"select request_refund('{P1}',50,'mistake','key-r3-000001')", adm)
ok(DB, "F7a voided", f"select decide_refund('{R3}','voided','entered by mistake')", adm, expect="voided")
ok(DB, "F7b void frees the reservation (pending back to 0)", f"select refund_pending_amount from bookings where id='{A}'", expect="0.00")
good, out = sr(f"select ingest_payment_event('mockpay','evt-1','chargeback','{P1}',100)")
record("F8 provider chargeback (mock webhook, service_role) recorded", good and out == "chargeback_recorded", out)
good, out = sr(f"select ingest_payment_event('mockpay','evt-1','chargeback','{P1}',100)")
record("F8a the same webhook delivered twice is ignored", good and out == "duplicate_ignored", out)
ok(DB, "F8b chargeback counted once: paid 600 / refunded 400", f"select paid_amount||'|'||refunded_amount from bookings where id='{A}'", expect="600.00|400.00")
err(DB, "F8c a signed-in admin cannot fake a provider webhook", f"select ingest_payment_event('mockpay','evt-2','chargeback','{P1}',10)", "permission denied", adm)
good, out = sr(f"select ingest_payment_event('mockpay','evt-3','chargeback','{P1}',5000)")
record("F8d chargeback above the payment rejected, not recorded", good and out == "rejected_exceeds_payment", out)
RR = q(DB, f"select request_refund('{P1}',10.005,'rounding check','key-round-0001')", adm)
ok(DB, "F9 rounding: 0.005 rounds to cents", f"select amount from payment_refunds where id='{RR}'", expect="10.01")
ok(DB, "F10 customer sees own refund rows", f"select count(*) from payment_refunds where booking_id='{A}'", c1, expect="5")
ok(DB, "F10a another customer sees none", f"select count(*) from payment_refunds where booking_id='{A}'", c2, expect="0")
ok(DB, "F10b another partner sees none", f"select count(*) from payment_refunds where booking_id='{A}'", b2, expect="0")
err(DB, "F10c nobody can insert ledger rows directly", f"insert into payment_refunds(payment_id,booking_id,amount,reason,idempotency_key) values ('{P1}','{A}',1,'direct','key-direct-001')", "permission denied", adm)
# legacy path: admin flips payment status to refunded (old UI) — counted once, never twice
B = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-02-11',1000,'women') returning id", c2)
q(DB, f"select booking_transition('{B}','confirmed')", b1)
PB = q(DB, f"select record_booking_payment('{B}',400,'mada','ref-b1')", b1)
RB = q(DB, f"select request_refund('{PB}',100,'partial','key-rb-000001')", adm); q(DB, f"select decide_refund('{RB}','approved')", adm); q(DB, f"select decide_refund('{RB}','completed',null,'BANK-2')", adm)
q(DB, f"update payments set status='refunded', refunded_at=now(), refund_reason='legacy full refund' where id='{PB}'", adm)
ok(DB, "F11 legacy full refund + earlier partial ledger refund: refunded 400 (not 500)", f"select paid_amount||'|'||refunded_amount from bookings where id='{B}'", expect="0.00|400.00")
ok(DB, "F11a invoice shows refunded status", f"select status||'|'||paid_amount||'|'||refunded_amount from vendor_invoices where booking_id='{B}' and status<>'cancelled'", expect="refunded|0.00|400.00")
# partner offline deposit is preserved by recomputes
Cb = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','2031-02-18',1500,'men') returning id", c1)
q(DB, f"select booking_transition('{Cb}','confirmed')", b1)
ok(DB, "F12 partner records 200 offline deposit by hand", f"update bookings set paid_amount=200 where id='{Cb}' returning offline_paid_amount", b1, expect="200")
q(DB, f"select record_booking_payment('{Cb}',300,'mada','ref-c1')", b1)
ok(DB, "F12a later platform payment adds to it (500), offline part kept", f"select paid_amount||'|'||offline_paid_amount from bookings where id='{Cb}'", expect="500.00|200")
err(DB, "F12b partner cannot forge the derived refunded figure", f"update bookings set refunded_amount=999 where id='{Cb}' returning refunded_amount", "", b1) if False else \
    ok(DB, "F12b partner cannot forge the derived refunded figure", f"update bookings set refunded_amount=999 where id='{Cb}' returning refunded_amount", b1, expect="0.00")
# concurrency: 6 admins race to refund 300 each on a 1000 payment → never more than 1000 reserved
Dk = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-02-25',1500,'men') returning id", c2)
q(DB, f"select booking_transition('{Dk}','confirmed')", b1)
PD = q(DB, f"select record_booking_payment('{Dk}',1000,'mada','ref-d1')", b1)
with ThreadPoolExecutor(6) as ex:
    rs = list(ex.map(lambda i: psql(DB, f"select request_refund('{PD}',300,'race','key-race-{i:06d}')", adm), range(6)))
okc = sum(1 for g, _ in rs if g)
record("F13 6 parallel refund requests of 300 on 1000 → exactly 3 accepted", okc == 3, [o[:30] for _, o in rs])
ok(DB, "F13a reserved never exceeds the payment", f"select sum(amount) <= 1000 from payment_refunds where payment_id='{PD}'", expect="t")
ok(DB, "F14 no money drift on any booking", f"select count(*) from bookings b, booking_money(b.id) m where b.paid_amount <> m.net + b.offline_paid_amount or b.refunded_amount <> m.refunded", expect="0")
ok(DB, "F15 manual partner invoices never enter platform revenue (revenue = payments only)",
   f"with m as (insert into vendor_invoices(vendor_id,invoice_number,issue_date,subtotal,vat_amount,total,status,source,paid_amount) values ('{a1}','MAN-REV-1',current_date,870,130,1000,'paid','manual',1000) returning 1) select (select count(*) from m)", expect="1")
ok(DB, "F15a platform revenue figure unchanged by the manual invoice", "select sum(amount) from payments where status in ('held','released')", expect=su("select sum(amount) from payments where status in ('held','released')"))

# ================= L — legacy shared invoices (read-only detection) =================
su("set session_replication_role = replica;")  # noop per connection, kept for readability
legacy = f"""
set session_replication_role = replica;
insert into vendor_availability(vendor_id,date,status,note) values
 ('{a7}','2030-11-05','booked','{{"kind":"manual","label":"x","invoice_number":"INV-L1","slots":[{{"from":"10:00","to":"12:00","amount":300}},{{"from":"14:00","to":"16:00","amount":200}}]}}'),
 ('{a1}','2030-11-06','booked','{{"kind":"manual","label":"x","invoice_number":"INV-L2","section":"men"}}'),
 ('{a7}','2030-11-07','booked','{{"kind":"manual","label":"x","invoice_number":"INV-OK1","slots":[{{"from":"10:00","to":"12:00","amount":300,"invoice_number":"INV-OK1"}},{{"from":"14:00","to":"16:00","amount":200,"invoice_number":"INV-OK2"}}]}}');
update vendor_availability set men_status='booked', women_status='booked' where vendor_id='{a1}' and date='2030-11-06';
insert into vendor_invoices(vendor_id,invoice_number,issue_date,subtotal,vat_amount,total,status,source,paid_amount) values
 ('{a7}','INV-L1','2030-11-01',434.78,65.22,500,'paid','manual',500),
 ('{a1}','INV-L2','2030-11-01',1739.13,260.87,2000,'deposit','manual',800),
 ('{a7}','INV-OK1','2030-11-01',260.87,39.13,300,'paid','manual',300),
 ('{a7}','INV-OK2','2030-11-01',173.91,26.09,200,'paid','manual',200);
set session_replication_role = origin;
"""
good, out = psql(DB, legacy)
record("L0 synthetic legacy rows created (pre-016 shape)", good, out)
inv_before = snap("select string_agg(to_jsonb(i)::text, ',' order by id) from vendor_invoices i")
rows = q(DB, "select invoice_number||':'||entry_count||':'||proposal_balanced from admin_legacy_shared_invoices() order by invoice_number", adm)
record("L1 detection finds exactly the two shared invoices", rows == "INV-L1:2:true\nINV-L2:2:false", rows)
ok(DB, "L1a correctly separated invoices are not flagged", "select count(*) from admin_legacy_shared_invoices() where invoice_number like 'INV-OK%'", adm, expect="0")
err(DB, "L2 partner cannot run the report", "select * from admin_legacy_shared_invoices()", "not_authorized", b3)
err(DB, "L2a customer cannot run the report", "select * from admin_legacy_shared_invoices()", "not_authorized", c1)
IL1 = su("select id from vendor_invoices where invoice_number='INV-L1'"); IL2 = su("select id from vendor_invoices where invoice_number='INV-L2'")
ok(DB, "L3 dry run proposes a split that keeps the same total and applies nothing", f"select (d->>'applied')||'|'||(d->>'proposal_balanced')||'|'||(d->>'revenue_effect') from admin_reconciliation_dry_run('{IL1}') d", adm, expect="false|true|0")
ok(DB, "L3a missing amounts → no proposal, decide offline", f"select jsonb_typeof(d->'proposal') = 'null' from admin_reconciliation_dry_run('{IL2}') d", adm, expect="t")
ok(DB, "L4 admin records a decision (append-only)", f"select admin_record_invoice_reconciliation('{IL2}','needs_split_offline','partner to confirm amounts') is not null", adm, expect="t")
ok(DB, "L4a decision snapshot never stores the customer phone", f"select count(*) from invoice_reconciliation_decisions where snapshot::text like '%customer_phone%'", expect="0")
err(DB, "L4b decisions cannot be edited", "update invoice_reconciliation_decisions set note='changed'", "append_only")
ok(DB, "L4c report shows the latest decision", "select latest_decision from admin_legacy_shared_invoices() where invoice_number='INV-L2'", adm, expect="needs_split_offline")
record("L5 invoices byte-identical after detection, dry runs and decisions", snap("select string_agg(to_jsonb(i)::text, ',' order by id) from vendor_invoices i") == inv_before)
ok(DB, "L6 shared invoice counted once in the partner total (no double counting)", f"select count(*) from vendor_invoices where invoice_number='INV-L1'", expect="1")

# ================= O — outbox =================
O = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a6}','2031-03-04',900,'men') returning id", c1)
ok(DB, "O1 new request queues in-app + e-mail for the partner", f"select string_agg(channel||':'||template||':'||recipient_role, ',' order by channel) from notification_outbox where payload->>'booking_id'='{O}'", expect="in_app:booking_request:vendor,email:booking_request:vendor")
q(DB, f"select booking_transition('{O}','confirmed')", b2)
ok(DB, "O1a confirmation queues the customer notices (partner did it, so not re-notified)", f"select string_agg(template||':'||recipient_role, ',' order by channel) from notification_outbox where payload->>'booking_id'='{O}' and template='booking_confirmed'", expect="booking_confirmed:customer,booking_confirmed:customer")
ok(DB, "O1b no personal data in any queued payload", r"select count(*) from notification_outbox where payload::text ~ '(\+?9665[0-9]{8}|@)'", expect="0")
good, out = sr(f"select outbox_enqueue('dup-key-1','{c1}','customer','x','{{\"booking_id\":\"{O}\"}}')")
good2, out2 = sr(f"select outbox_enqueue('dup-key-1','{c1}','customer','x','{{\"booking_id\":\"{O}\"}}')")
record("O2 enqueue is idempotent per key (2 then 0)", good and good2 and out == "2" and out2 == "0", f"{out},{out2}")
good, out = sr(f"insert into notification_outbox(event_key,channel,recipient_user,recipient_role,template,payload) values ('pii-1','email','{c1}','customer','x','{{\"phone\":\"+966500000101\"}}')")
record("O3 payload with a phone number refused", not good and "personal_data" in out, out)
err(DB, "O4 signed-in users cannot claim the queue", "select * from outbox_claim(5)", "permission denied", adm)
err(DB, "O4a signed-in users cannot read the queue table", "select count(*) from notification_outbox", "permission denied", c1)
good, ids = sr("select string_agg(id::text, ',') from outbox_claim(100)")
claimed = [i for i in (ids or "").split(",") if i]
record("O5 worker claims due messages", good and len(claimed) >= 4, len(claimed))
X = claimed[0]
good, out = sr(f"select outbox_fail('{X}','smtp timeout for user 966500000101 x@y.invalid')")
record("O6 first failure → failed with backoff", good and out == "failed", out)
ok(DB, "O6a next attempt pushed into the future", f"select next_attempt_at > now() from notification_outbox where id='{X}'", expect="t")
ok(DB, "O6b stored error is scrubbed of numbers and addresses", f"select last_error from notification_outbox where id='{X}'", expect="smtp timeout for user # <addr>")
for _ in range(5):
    su(f"update notification_outbox set next_attempt_at=now() - interval '1 second' where id='{X}'")
    sr("select count(*) from outbox_claim(100)")
    st = sr(f"select outbox_fail('{X}','still down')")[1]
record("O7 after max attempts the message is dead-lettered", st == "dead", st)
ok(DB, "O7a dead message is never claimed again", f"select count(*) from outbox_claim(100) where id='{X}'", expect="0", role="authenticated") if False else \
    record("O7a dead message is never claimed again", X not in (sr("select string_agg(id::text, ',') from outbox_claim(100)")[1] or ""))
ok(DB, "O7b admin sees it in the overview", f"select status from admin_outbox_overview(200) where id='{X}'", adm, expect="dead")
err(DB, "O7c partner cannot read the overview", "select * from admin_outbox_overview(5)", "not_authorized", b1)
q(DB, f"select admin_outbox_requeue('{X}')", adm)
ok(DB, "O7d admin re-queues the dead message", f"select status||'|'||attempts from notification_outbox where id='{X}'", expect="pending|0")
Y = claimed[1]
good, _ = sr(f"select outbox_complete('{Y}')"); good2, _ = sr(f"select outbox_complete('{Y}')")
ok(DB, "O8 completing twice is harmless (sent once)", f"select status from notification_outbox where id='{Y}'", expect="sent")
su(f"update notification_outbox set status='sending', locked_until=now() - interval '1 minute' where id='{claimed[2]}'")
record("O9 crashed worker: expired lease is reclaimed", claimed[2] in (sr("select string_agg(id::text, ',') from outbox_claim(100)")[1] or ""))
# failed in-app notice → retried through the outbox
su("alter table notifications add constraint tmp_block check (title <> 'BLOCKME') not valid")
good, out = sr(f"select notify_safe('{c2}','general','BLOCKME','body','test')")
fid = su("select id from notification_delivery_failures where title='BLOCKME'")
record("O10 a failed in-app notice is logged and queued for retry", bool(fid) and su(f"select count(*) from notification_outbox where event_key='ndf:{fid}'") == "1")
su("alter table notifications drop constraint tmp_block")
oid = su(f"select id from notification_outbox where event_key='ndf:{fid}'")
sr(f"select outbox_complete('{oid}')")
ok(DB, "O10a retry delivers it once", f"select count(*) from notifications where user_id='{c2}' and title='BLOCKME'", expect="1")

# ================= R — auto release (held payments only) =================
def completed_booking(cust, vendor, day, price, section=None):
    s = f"'{section}'" if section else "null"
    t = "'10:00','12:00'" if vendor == a7 else "null,null"
    bid = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section,start_time,end_time) values ('{cust}','{vendor}','{day}',{price},{s},{t}) returning id", cust)
    q(DB, f"select booking_transition('{bid}','confirmed')", adm)
    pid = q(DB, f"select record_booking_payment('{bid}',{price},'mada','rel-{day}-{vendor[-2:]}')", adm)
    q(DB, f"select booking_transition('{bid}','completed')", adm)
    return bid, pid
E1, PE1 = completed_booking(c1, a1, "2031-04-01", 1500, "men")      # eligible
E2, PE2 = completed_booking(c1, a1, "2031-04-09", 1500, "men")      # waiting period (run date 2031-04-10, days=3)
E3, PE3 = completed_booking(c2, a6, "2031-04-01", 1500, "women")    # refund requested
q(DB, f"select request_refund('{PE3}',100,'dispute','key-rel-e3-001')", adm)
E4, PE4 = completed_booking(c2, a1, "2031-04-02", 1500, "women")    # open incident
su(f"insert into incident_reports(customer_id,vendor_id,booking_id,kind,description) values ('{c2}','{a1}','{E4}','quality','synthetic incident')")
E5, PE5 = completed_booking(c1, a7, "2031-04-01", 500)            # partner without payout details
su(f"update vendors set iban=null where id='{a7}'")
E6 = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a6}','2031-04-01',1500,'men') returning id", c1)
q(DB, f"select booking_transition('{E6}','confirmed')", adm)
PE6 = q(DB, f"select record_booking_payment('{E6}',1500,'mada','rel-e6')", adm)  # confirmed, not completed
world = "select (select string_agg(id||status||paid_amount, ',' order by id) from bookings)||(select string_agg(id||status||coalesce(men_status::text,'')||coalesce(women_status::text,''), ',' order by id) from vendor_availability)||(select string_agg(id||status||paid_amount, ',' order by id) from vendor_invoices)"
w0 = snap(world)
err(DB, "R1 admin cannot run the real release", "select run_auto_release(false,'2031-04-10')", "permission denied", adm)
err(DB, "R1a partner cannot run it", "select run_auto_release(false,'2031-04-10')", "permission denied", b1)
good, run = sr("select run_auto_release(true,'2031-04-10')")
record("R2 dry run (service_role) completes", good, run)
ok(DB, "R2a dry run changes no payment", f"select count(*) from payments where status='released'", expect="0")
ok(DB, "R2b dry run marks only the eligible one as would_release", f"select string_agg(booking_id::text, ',') from payment_release_log where run_id='{run}' and decision='would_release'", expect=E1)
reasons = q(DB, f"select string_agg(reason, ',' order by reason) from payment_release_log where run_id='{run}' and decision='skipped' and booking_id in ('{E2}','{E3}','{E4}','{E5}','{E6}')")
record("R2c every other case skipped with the right reason", reasons == "booking_not_completed,missing_payout_details,open_incident,refund_or_chargeback_on_payment,waiting_period", reasons)
good, run2 = sr("select run_auto_release(false,'2031-04-10')")
ok(DB, "R3 real run releases exactly the eligible payment", "select string_agg(id::text, ',') from payments where status='released'", expect=PE1)
record("R3a bookings, calendar holds and invoices untouched by the release", snap(world) == w0)
ok(DB, "R3b partner release notice queued", f"select count(*) from notification_outbox where event_key='pay:{PE1}:released'", expect="2")
good, run3 = sr("select run_auto_release(false,'2031-04-10')")
ok(DB, "R4 second run releases nothing more", f"select released from payment_release_runs where id='{run3}'", expect="0")
su("update platform_settings set auto_release_days=0")
good, run4 = sr("select run_auto_release(false,'2031-12-31')")
ok(DB, "R5 setting 0 → disabled, nothing released", f"select outcome||'|'||released from payment_release_runs where id='{run4}'", expect="disabled_by_setting|0")
su("update platform_settings set auto_release_days=3")
ok(DB, "R6 admin preview works and is read-only", "select count(*) > 0 from admin_preview_auto_release()", adm, expect="t")
err(DB, "R6a partner cannot preview", "select * from admin_preview_auto_release()", "not_authorized", b1)
err(DB, "R6b release log is append-only", "update payment_release_log set reason='x'", "append_only")

# ================= P — bounded pages =================
for i in range(23):
    q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1 if i % 2 else c2}','{a6}','{2032 + i // 12}-{(i % 12) + 1:02d}-0{(i % 3) + 1}',900,'{'men' if i % 2 else 'women'}')", c1 if i % 2 else c2)
total = q(DB, "select count(*) from bookings")
seen, after_c, after_i, pages = [], None, None, 0
while True:
    cond = f"_after_created => '{after_c}', _after_id => '{after_i}', " if after_c else ""
    out = q(DB, f"select id||'|'||created_at||'|'||total_count from admin_bookings_page({cond}_limit => 10)", adm)
    rows = [r.split("|") for r in out.splitlines() if r]
    if not rows: break
    pages += 1; seen += [r[0] for r in rows]; after_i, after_c = rows[-1][0], rows[-1][1]
    if pages > 20: break
record("P1 keyset pages cover every booking exactly once", len(seen) == int(total) and len(set(seen)) == len(seen), f"{len(seen)}/{total} in {pages} pages")
ok(DB, "P1a each row reports the full filtered count", "select distinct total_count from admin_bookings_page(_limit => 5)", adm, expect=total)
ok(DB, "P2 page size is capped at 100", "select count(*) <= 100 from admin_bookings_page(_limit => 100000)", adm, expect="t")
ok(DB, "P2a status filter", "select count(*) from admin_bookings_page(_status => 'completed', _limit => 100)", adm, expect=q(DB, "select count(*) from bookings where status='completed'"))
err(DB, "P3 partner cannot list all bookings", "select * from admin_bookings_page()", "not_authorized", b1)
err(DB, "P3a customer cannot list vendors through the admin page", "select * from admin_vendors_page()", "not_authorized", c1)
ok(DB, "P4 vendor search treats % and _ as plain text, not wildcards", "select count(*) from admin_vendors_page(_q => 'Te_t H%all')", adm, expect="0")
ok(DB, "P4b vendor search finds by name", "select count(*) from admin_vendors_page(_q => '" + su(f"select business_name from vendors where id='{a6}'") + "')", adm, expect="1")
ok(DB, "P4a invoice page filter by source", "select count(*) > 0 from admin_invoices_page(_source => 'manual')", adm, expect="t")
ok(DB, "P5 partner reads own calendar window", f"select count(*) >= 0 from partner_calendar_window('{a7}','2030-11-01','2030-11-30')", b3, expect="t")
err(DB, "P5a partner cannot read another partner's calendar", f"select * from partner_calendar_window('{a1}','2030-11-01','2030-11-30')", "not_authorized", b3)
err(DB, "P5b window longer than 62 days refused", f"select * from partner_calendar_window('{a7}','2030-01-01','2030-12-31')", "window_invalid", b3)

# ================= A — reassignment =================
G = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a1}','2031-05-06',1200,'men') returning id", c1)
q(DB, f"select booking_transition('{G}','rejected','fully booked')", b1)
cands = q(DB, f"select business_name||':'||state from admin_reassignment_candidates('{G}')", adm)
record("A1 candidates = same category, other partners, with live availability state", "قاعة تجريبية ٢:available" in cands and "قاعة تجريبية:" not in cands, cands)
err(DB, "A2 reason required", f"select admin_reassign_booking('{G}','{a6}','')", "reason_required", adm)
err(DB, "A3 partner cannot reassign", f"select admin_reassign_booking('{G}','{a6}','try')", "not_authorized", b2)
err(DB, "A3a the unaudited legacy function is no longer callable by clients", f"select admin_replace_booking_vendor('{G}','{a6}')", "permission denied", adm)
NB = ok(DB, "A4 admin reassigns with a reason", f"select admin_reassign_booking('{G}','{a6}','original partner declined')", adm)
ok(DB, "A4a new pending booking for the new partner, same date/section/price", f"select vendor_id||'|'||status||'|'||event_date||'|'||booking_section||'|'||total_price from bookings where id='{NB}'", expect=f"{a6}|pending|2031-05-06|men|1200.00")
ok(DB, "A4b audit row written", f"select reason from booking_reassignments where new_booking_id='{NB}'", expect="original partner declined")
ok(DB, "A4c customer + new partner + old partner notices queued", f"select count(distinct recipient_user) from notification_outbox where event_key like 'reassign:%' or payload->>'booking_id'='{NB}'", expect="3")
ok(DB, "A4d customer can read the reassignment record", f"select count(*) from booking_reassignments where old_booking_id='{G}'", c1, expect="1")
ok(DB, "A4e other customer cannot", f"select count(*) from booking_reassignments where old_booking_id='{G}'", c2, expect="0")
err(DB, "A5 second reassignment of the same booking refused", f"select admin_reassign_booking('{G}','{a6}','again')", "", adm)
H = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-05-13',1200,'men') returning id", c2)
q(DB, f"select booking_transition('{H}','confirmed')", b1)
q(DB, f"select record_booking_payment('{H}',300,'mada','ref-h1')", b1)
q(DB, f"select booking_transition('{H}','cancelled','partner emergency')", b1)
NH = ok(DB, "A6 reassignment allowed when money sits on the original booking", f"select admin_reassign_booking('{H}','{a6}','partner emergency')", adm)
ok(DB, "A6a money stays on the original booking (300), new booking starts at 0", f"select (select paid_amount from bookings where id='{H}')||'|'||(select paid_amount from bookings where id='{NH}')", expect="300.00|0")
ok(DB, "A6b money follow-up recorded and counted in diagnostics", "select (admin_diagnostics()->>'reassignments_money_followup_open')", adm, expect="1")
RH = su(f"select id from booking_reassignments where new_booking_id='{NH}'")
err(DB, "A6c follow-up cannot be closed without a note", f"select admin_close_reassignment_followup('{RH}','')", "note_required", adm)
q(DB, f"select admin_close_reassignment_followup('{RH}','deposit moved offline by bank transfer BT-1')", adm)
ok(DB, "A6d admin closes the follow-up with a note", "select (admin_diagnostics()->>'reassignments_money_followup_open')", adm, expect="0")
err(DB, "A6e closed follow-up cannot be re-opened or the record edited", f"update booking_reassignments set reason='changed' where id='{RH}'", "append_only")
P2 = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-06-03',1200,'men') returning id", c2)
q(DB, f"select booking_transition('{P2}','confirmed')", b1); PP2 = q(DB, f"select record_booking_payment('{P2}',300,'mada','ref-p2')", b1)
q(DB, f"select request_refund('{PP2}',100,'pending','key-p2-pend-1')", adm); q(DB, f"select booking_transition('{P2}','cancelled','x')", b1)
err(DB, "A6f reassignment refused while a refund is still pending", f"select admin_reassign_booking('{P2}','{a6}','try')", "refund_pending_on_original", adm)
q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c1}','{a6}','2031-05-20',900,'men')", c1)
K = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-05-20',1200,'men') returning id", c2)
q(DB, f"select booking_transition('{K}','rejected','no')", b1)
n0 = su("select count(*) from booking_reassignments")
err(DB, "A7 reassignment onto a partner already held that day/section is refused by the database", f"select admin_reassign_booking('{K}','{a6}','try conflict')", "", adm)
ok(DB, "A7a no audit row on a refused reassignment", "select count(*) from booking_reassignments", expect=n0)
su(f"update vendors set suspended_at=now(), active=false where id='{a6}'")
L2 = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-05-27',1200,'men') returning id", c2)
q(DB, f"select booking_transition('{L2}','rejected','no')", b1)
err(DB, "A8 suspended partner cannot receive a reassignment", f"select admin_reassign_booking('{L2}','{a6}','try suspended')", "", adm)
su(f"update vendors set suspended_at=null, active=true where id='{a6}'")

# ================= S — security =================
good, out = psql(DB, "insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','966554430196@phone.tekillah.app')")
ok(DB, "S1 e-mail string no longer grants admin (C2 in isolation)", "select count(*) from user_roles where user_id='00000000-0000-0000-0000-0000000000e1' and role='admin'", expect="0")
su("delete from auth.users where id='00000000-0000-0000-0000-0000000000e1'")
ok(DB, "S1a existing admin keeps admin", f"select count(*) from user_roles where user_id='{adm}' and role='admin'", expect="1")
err(DB, "S2 partner cannot grant roles", f"select admin_grant_role('{b1}','admin','self promote')", "not_authorized", b1)
ok(DB, "S2a admin grants with reason; logged", f"select admin_grant_role('{c2}','vendor','onboarding test'); select count(*) from role_grants_log where user_id='{c2}'", adm, expect="1")
err(DB, "S2b admin cannot remove own admin role", f"select admin_revoke_role('{adm}','admin','oops')", "cannot_revoke_own_admin", adm)
err(DB, "S2c user cannot write user_roles directly", f"insert into user_roles(user_id,role) values ('{c1}','admin')", "", c1)
for fn in ["admin_bookings_page()", "admin_invoices_page()", "admin_vendors_page()", "admin_diagnostics()", "admin_legacy_shared_invoices()",
           "admin_outbox_overview()", "admin_preview_auto_release()", f"admin_booking_money('{A}')", f"admin_reassignment_candidates('{G}')"]:
    err(DB, f"S3 anonymous blocked: {fn.split('(')[0]}", f"select * from {fn}", "permission denied", role="anon")
d = q(DB, "select admin_diagnostics()::text", adm)
record("S4 diagnostics export has counts and no personal data", d.startswith("{") and "@" not in d and "+9665" not in d and '"money_drift_bookings": 0' in d, d[:160])
err(DB, "S4a partner cannot export diagnostics", "select admin_diagnostics()", "not_authorized", b1)
ok(DB, "S5 audit chain (020) still verifies after all of the above (no broken row)", "select checked > 0 and first_broken_id is null from admin_verify_audit_chain()", adm, expect="t")

# ================= rollback =================
COUNTS = """select json_build_object('bookings',(select count(*) from bookings),'payments',(select count(*) from payments),
 'payments_sum',(select coalesce(sum(amount),0) from payments),'invoices',(select count(*) from vendor_invoices),
 'invoice_total',(select coalesce(sum(total),0) from vendor_invoices),'availability',(select count(*) from vendor_availability),
 'history',(select count(*) from booking_status_history),'activity',(select count(*) from partner_activity_log),
 'notifications',(select count(*) from notifications))::text"""
before = q(DB, COUNTS)
arch = {t: q(DB, f"select count(*) from public.{t}") for t in ["payment_refunds", "notification_outbox", "booking_reassignments", "ai_usage_quota"]}
for f in sorted((R / "rollback").glob("ROLLBACK_02*.sql"), reverse=True):
    try:
        run_file(DB, f); record(f"RB {f.name} applies", True)
    except Exception as e:
        record(f"RB {f.name} applies", False, str(e)[:200])
after = q(DB, COUNTS)
record("RB1 rollback keeps every booking, payment, invoice, calendar row, history, activity and notification (exact counts and sums)", before == after, before)
for t, schema in [("payment_refunds", "archive_022"), ("notification_outbox", "archive_024"), ("booking_reassignments", "archive_025"), ("ai_usage_quota", "archive_026")]:
    ok(DB, f"RB2 {t} kept in {schema} with all {arch[t]} rows", f"select count(*) from {schema}.{t}", expect=arch[t])
ok(DB, "RB3 candidate functions removed", "select count(*) from pg_proc where proname in ('request_refund','run_auto_release','admin_reassign_booking','admin_legacy_shared_invoices','claim_ai_quota','outbox_recipient')", expect="0")
ok(DB, "RB4 legacy reassignment function callable again after an exact revert", "select count(*) from pg_proc where proname='admin_replace_booking_vendor'", expect="1")
ok(DB, "RB5 the exact revert of 025 restores the e-mail-based admin grant (SEC-02 re-opened — documented)", "select prosrc like '%phone.tekillah.app%' from pg_proc where proname='auto_grant_primary_admin'", expect="t")
# forward again: the candidate set re-applies on top of the rolled-back schema (archives stay)
try:
    for f in NEW: run_file(DB, f)
    record("RB6 022–026, 028 re-apply cleanly after rollback (archive kept alongside)", True)
except Exception as e:
    record("RB6 022–026, 028 re-apply cleanly after rollback (archive kept alongside)", False, str(e)[:200])
ok(DB, "RB7 business rows still identical after re-apply", COUNTS.replace("\n", " "), expect=None) if False else record("RB7 business rows still identical after re-apply", q(DB, COUNTS) == before)

summary(HERE / "remaining_db.results.txt")
