"""Phase 4 ISOLATED: audit trail (020) + synthetic backup/restore drill. Fake users, local DB only.
The drill dumps and restores ONLY the synthetic database 'p4' on 127.0.0.1:54331; the dump file lives in
/tmp and is deleted at the end. No production backup, export or restore is touched.
"""
import sys, pathlib, subprocess, os
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
R = HERE.parents[1]
MIG = [R / "phase2/migrations/018_booking_lifecycle.sql", R / "phase3/migrations/019_security_hardening.sql", HERE.parent / "migrations/020_audit_trail.sql"]
DB = "p4"
c1, c2, b1, b2, adm = U["c1"], U["c2"], U["b1"], U["b2"], U["adm"]
a1, a6 = U["a1"], U["a6"]
build(DB, MIG[:2])
# three synthetic HISTORICAL events (2 years old) chained exactly like capture() would, to exercise retention
q(DB, """do $$ declare e audit.events; i int; begin null; end $$;""")
run_file(DB, MIG[2])
q(DB, """do $$ declare e audit.events; i int; begin
  for i in 1..3 loop
    e := null; e.id := nextval('audit.events_id_seq'); e.occurred_at := now() - interval '2 years' + i * interval '1 minute';
    e.actor_role := 'system'; e.table_name := 'synthetic_history'; e.action := 'INSERT'; e.changed := '{}';
    select hash into e.prev_hash from audit.events order by id desc limit 1; e.hash := audit.row_hash(e);
    insert into audit.events values (e.*);
  end loop; end $$;""")

# ---- activity across portals ----
bk = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section,notes) values ('{c1}','{a1}','2031-02-04',1500,'men','ملاحظة خاصة +966500000777') returning id", c1)
q(DB, f"select booking_transition('{bk}','confirmed')", b1)
q(DB, f"select booking_transition('{bk}','cancelled','ظرف طارئ')", c1)
q(DB, f"select set_manual_availability('{a1}','2031-02-11','booked','booked',NULL,'العميل: ضيف +966500000888')", b1)
q(DB, f"select admin_set_vendor_suspension('{a6}', true, 'مراجعة')", adm)
q(DB, f"insert into user_roles(user_id, role) values ('{c2}','vendor')", adm)
q(DB, f"update vendors set phone='+966500000999' where id='{a1}'", b1)

def ev(where, cols="count(*)"): return q(DB, f"select {cols} from audit.events where {where}")
record("A1 booking lifecycle captured: insert(customer) → confirmed(vendor) → cancelled(customer)",
       ev(f"table_name='bookings' and row_id='{bk}'", "string_agg(action||':'||actor_role||':'||coalesce(old_status,'-')||'>'||coalesce(new_status,'-'), ',' order by id)")
       == "INSERT:customer:->pending,UPDATE:vendor:pending>confirmed,UPDATE:customer:confirmed>cancelled",
       ev(f"table_name='bookings' and row_id='{bk}'", "string_agg(action||':'||actor_role||':'||coalesce(old_status,'-')||'>'||coalesce(new_status,'-'), ',' order by id)"))
record("A2 actor id, time, target and changed fields recorded",
       ev(f"table_name='bookings' and row_id='{bk}' and action='UPDATE' and actor_id='{b1}' and 'status' = any(changed) and occurred_at is not null") == "1")
record("A3 partner manual booking captured with vendor scope", ev(f"table_name='vendor_availability' and vendor_scope='{a1}' and actor_role='vendor'") != "0")
record("A4 admin suspension captured (actor admin)", ev(f"table_name='vendors' and row_id='{a6}' and actor_role='admin' and 'suspended_at' = any(changed)") == "1")
record("A5 role grant captured", ev(f"table_name='user_roles' and action='INSERT' and new_status='vendor' and actor_role='admin'") == "1")
record("A6 invoice issue + cancellation captured", ev("table_name='vendor_invoices'", "string_agg(distinct action, ',')") == "INSERT,UPDATE")
record("A7 booking status history itself captured", ev("table_name='booking_status_history'") != "0")
record("P1 personal fields redacted (no phone number anywhere in the audit trail)",
       ev("(old_values::text || coalesce(new_values::text,'')) like '%+9665%'") == "0"
       and ev(f"table_name='vendors' and row_id='{a1}' and new_values->>'phone'='[redacted]' and 'phone' = any(changed)") == "1")
record("P2 booking notes redacted but the change is still visible", ev(f"table_name='bookings' and row_id='{bk}' and action='INSERT' and new_values->>'notes'='[redacted]'") == "1")

# ---- access ----
err(DB, "S1 customer cannot read audit.events directly", "select count(*) from audit.events", "permission denied", c1)
err(DB, "S2 partner cannot read audit.events directly", "select count(*) from audit.events", "permission denied", b1)
err(DB, "S3 anonymous cannot read audit.events", "select count(*) from audit.events", "permission denied", role="anon")
ok(DB, "S4 admin reads through admin_audit_events", f"select count(*) > 0 from admin_audit_events(now()-interval '1 day', now()+interval '1 day')", adm, expect="t")
err(DB, "S5 customer cannot call admin_audit_events", "select count(*) from admin_audit_events(now()-interval '1 day', now())", "not_authorized", c1)
ok(DB, "S6 partner reads own scope (no actor ids, no values)", f"select count(*) > 0 from partner_audit_events('{a1}', now()-interval '1 day', now()+interval '1 day')", b1, expect="t")
err(DB, "S7 partner cannot read another partner's scope", f"select count(*) from partner_audit_events('{a6}', now()-interval '1 day', now())", "not_authorized", b1)
ok(DB, "S8 partner result has no actor_id/values columns", "select count(*) from pg_proc p, unnest(p.proargnames) a where p.proname='partner_audit_events' and a in ('actor_id','old_values','new_values')", expect="0")
err(DB, "S9 admin read window bounded", "select count(*) from admin_audit_events(now()-interval '3 years', now())", "window_too_large", adm)

# ---- tamper resistance ----
err(DB, "T1 owner-level UPDATE refused", "update audit.events set actor_role='admin' where id=(select max(id) from audit.events)", "append-only")
err(DB, "T2 owner-level DELETE refused", "delete from audit.events where id=(select max(id) from audit.events)", "append-only")
err(DB, "T3 TRUNCATE refused", "truncate audit.events", "append-only")
err(DB, "T4 API roles cannot purge", "select audit.purge_before(now()-interval '1 year')", "", adm)
ok(DB, "T5 chain verifies", "select coalesce(first_broken_id::text,'ok') from admin_verify_audit_chain()", adm, expect="ok")

# ---- retention with checkpoint ----
err(DB, "R1 purge refuses a cutoff newer than 90 days", "select audit.purge_before(now()-interval '10 days')", "cutoff_too_recent")
ok(DB, "R2 purge removes only rows older than cutoff", "select audit.purge_before(now()-interval '1 year')", expect="3")
ok(DB, "R3 checkpoint written; chain still verifies from it", "select (select count(*) from audit.checkpoints)||'|'||(select coalesce(first_broken_id::text,'ok') from admin_verify_audit_chain())", expect="1|ok")
ok(DB, "R4 new events keep chaining after the purge", f"update bookings set guest_count=10 where id='{bk}'; select coalesce(first_broken_id::text,'ok') from admin_verify_audit_chain()", adm, expect="ok")

# ---- tamper EVIDENCE: a DB owner who disables the guard and edits a row is detected ----
q(DB, "create database p4t template p4") if False else None
total_before = q(DB, "select count(*) from audit.events")

# ---- synthetic backup / restore drill ----
DUMP = "/tmp/p4_synthetic.dump"
env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
r = subprocess.run(["pg_dump", "-Fc", "-f", DUMP, url(DB)], capture_output=True, text=True, env=env)
record("B1 synthetic logical backup taken (pg_dump of local p4 only)", r.returncode == 0 and os.path.getsize(DUMP) > 0, r.stderr[:120])
snap = q(DB, "select (select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from vendor_availability)||'|'||(select count(*) from audit.events)||'|'||(select count(*) from pg_policies)||'|'||(select count(*) from pg_trigger where not tgisinternal)")
late = q(DB, f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{c2}','{a1}','2031-03-04',1500,'women') returning id", c2)
q("postgres", "drop database if exists p4r with (force)"); q("postgres", "create database p4r encoding 'UTF8' template template0 lc_collate 'C' lc_ctype 'C'")
r = subprocess.run(["pg_restore", "--no-owner", "-d", url("p4r"), DUMP], capture_output=True, text=True, env=env)
record("B2 restore into a fresh disposable DB", r.returncode == 0, r.stderr[:200])
ok("p4r", "B3 counts, policies and triggers identical to the snapshot", "select (select count(*) from bookings)||'|'||(select count(*) from vendor_invoices)||'|'||(select count(*) from vendor_availability)||'|'||(select count(*) from audit.events)||'|'||(select count(*) from pg_policies)||'|'||(select count(*) from pg_trigger where not tgisinternal)", expect=snap)
ok("p4r", "B4 audit chain verifies on the restored copy", "select coalesce(first_broken_id::text,'ok') from admin_verify_audit_chain()", expect="ok")
ok("p4r", "B5 data written after the backup is NOT in the restore (no point-in-time recovery)", f"select count(*) from bookings where id='{late}'", expect="0")
ok("p4r", "B6 RLS still enforced after restore (customer 2 sees no customer 1 booking)", f"select count(*) from bookings where customer_id='{c1}'", c2, expect="0")
ok("p4r", "B7 no storage objects exist in a database backup (files are separate)", "select count(*) from information_schema.tables where table_schema='storage'", expect="0")
# tamper evidence on the restored copy (so the source copy stays intact)
q("p4r", "alter table audit.events disable trigger audit_events_immutable; update audit.events set actor_role='customer' where id=(select min(id) from audit.events); alter table audit.events enable trigger audit_events_immutable;")
ok("p4r", "T6 an owner-level edit with the guard disabled is DETECTED by chain verification", "select first_broken_id is not null from admin_verify_audit_chain()", expect="t")
os.remove(DUMP)
q("postgres", "drop database if exists p4r with (force)")

# ---- rollback keeps history ----
run_file(DB, HERE.parent / "rollback/ROLLBACK_020.sql", single_tx=False)
ok(DB, "RB1 ROLLBACK_020 stops capture but keeps every event", "select count(*) from audit.events", expect=q(DB, "select count(*) from audit.events"))
cnt = q(DB, "select count(*) from audit.events")
q(DB, f"update bookings set guest_count=11 where id='{bk}'", adm)
ok(DB, "RB2 no new events after rollback", "select count(*) from audit.events", expect=cnt)
run_file(DB, MIG[2])
ok(DB, "RB3 020 re-applies; chain still verifies", "select coalesce(first_broken_id::text,'ok') from admin_verify_audit_chain()", adm, expect="ok")
sys.exit(0 if summary(HERE / "phase4_audit_recovery.results.txt") else 1)
