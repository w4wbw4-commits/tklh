"""Phase 6 SYNTHETIC load/latency measurements on the disposable local PostgreSQL ONLY.
Machine: sandbox container (see report). Numbers describe THIS synthetic setup, not production capacity.
Builds 'p6' = replica + 001–020, bulk-loads synthetic rows (triggers off for the bulk load only), then:
  * EXPLAIN ANALYZE of the hot read paths
  * booking insert latency/throughput through all triggers, sequential and concurrent, with and without
    the 020 audit capture
  * foreign keys without a supporting index
Run: python3 review/phase6/tests/phase6_perf.py
"""
import sys, pathlib, subprocess, time, json, statistics, os
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
R = HERE.parents[1]
MIG = [R/"phase2/migrations/018_booking_lifecycle.sql", R/"phase3/migrations/019_security_hardening.sql", R/"phase4/migrations/020_audit_trail.sql"]
DB = "p6"; OUT = {}
NV, DAYS, NB = 400, 120, 30000
build(DB, MIG)
t0 = time.time()
good, out = psql(DB, f"""
set session_replication_role = replica;
insert into auth.users(id, email) select ('00000000-0000-0000-0001-'||lpad(g::text,12,'0'))::uuid, 'load'||g||'@test.invalid' from generate_series(1,{NV}+2000) g;
insert into user_roles(user_id, role) select ('00000000-0000-0000-0001-'||lpad(g::text,12,'0'))::uuid, case when g<={NV} then 'vendor' else 'customer' end::app_role from generate_series(1,{NV}+2000) g;
insert into vendors(id,user_id,business_name,category,weekday_price,weekend_price,men_weekday_price,women_weekday_price,men_weekend_price,women_weekend_price,approval_status,verified,active,city)
  select ('00000000-0000-0000-0002-'||lpad(g::text,12,'0'))::uuid, ('00000000-0000-0000-0001-'||lpad(g::text,12,'0'))::uuid, 'مزود '||g,
         (array['hall','photography','decor','catering','dj','beauty'])[1+g%6]::vendor_category, 1000,1200,1000,1000,1200,1200,'approved',true,true,'Riyadh'
  from generate_series(1,{NV}) g;
insert into vendor_availability(vendor_id,date,status,men_status,women_status)
  select v.id, current_date + d, (array['booked','blocked','pending'])[1+(d+abs(hashtext(v.id::text)))%3]::availability_status, null, null
  from vendors v, generate_series(1,{DAYS}) d where (d + abs(hashtext(v.id::text))) % 4 = 0;
insert into bookings(customer_id,vendor_id,event_date,total_price,status,booking_section,created_at)
  select ('00000000-0000-0000-0001-'||lpad(({NV}+1+g%2000)::text,12,'0'))::uuid,
         ('00000000-0000-0000-0002-'||lpad((1+g%{NV})::text,12,'0'))::uuid,
         current_date + 200 + (g/{NV}), 1500,
         (array['pending','confirmed','cancelled','completed','rejected'])[1+g%5]::booking_status,
         case when g%6=0 then (array['men','women'])[1+g%2]::booking_section end, now() - (g||' minutes')::interval
  from generate_series(1,{NB}) g;
set session_replication_role = origin;
analyze;
select (select count(*) from vendors)||'|'||(select count(*) from vendor_availability)||'|'||(select count(*) from bookings);
""")
OUT["bulk_load_s"] = round(time.time() - t0, 1)
record("synthetic data loaded (vendors|availability rows|bookings)", good, out.splitlines()[-1] if good else out)

def explain(name, sql, uid=None):
    good, out = psql(DB, "explain (analyze, buffers, format json) " + sql, uid)
    if not good: record(f"EXPLAIN {name}", False, out); return None
    plan = json.loads(out)[0]
    ms = round(plan["Execution Time"], 2)
    OUT.setdefault("explain", {})[name] = {"exec_ms": ms, "plan_ms": round(plan["Planning Time"], 2), "top": plan["Plan"]["Node Type"]}
    record(f"EXPLAIN {name}: {ms} ms", True, plan["Plan"]["Node Type"]); return ms

ADM = U["adm"]; V = "00000000-0000-0000-0002-000000000007"; C = "00000000-0000-0000-0001-000000000401"
explain("availability_for_dates_v2 (30 days, all vendors)", "select * from availability_for_dates_v2(current_date, current_date+30)")
explain("availability_for_dates_v2 (1 day)", "select * from availability_for_dates_v2(current_date+8, current_date+8)")
explain("service_availability (1 vendor/day)", f"select * from service_availability('{V}', null, current_date+8, null, null, 'both')")
explain("admin_operational_bookings (1 month)", "select * from admin_operational_bookings(current_date+200, current_date+230)", ADM)
explain("customer: own bookings (RLS)", "select * from bookings where customer_id = auth.uid() order by event_date", C)
explain("partner: pending requests with joins (RLS, app query shape)",
        "select b.*, v.business_name, p.name from bookings b join vendors v on v.id=b.vendor_id left join packages p on p.id=b.package_id where b.status='pending' order by b.created_at desc", "00000000-0000-0000-0001-000000000007")
explain("public vendor listing (anon policy)", "select id,business_name,category,city from vendors where active and approval_status='approved' order by business_name limit 50")
explain("admin_audit_events (1 day)", "select * from admin_audit_events(now()-interval '1 day', now())", ADM)

def insert_run(n_threads, per_thread, tag, off):
    def worker(t):
        lines = []
        cust = f"00000000-0000-0000-0001-{(NV+1+t):012d}"
        lines.append(f"select set_config('request.jwt.claim.sub','{cust}',false), set_config('request.jwt.claims','{{\"sub\":\"{cust}\",\"role\":\"authenticated\"}}',false) \\g /dev/null")
        lines.append("set role authenticated;")
        for i in range(per_thread):
            vid = f"00000000-0000-0000-0002-{(1 + (t*per_thread+i) % NV):012d}"
            lines.append(f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{cust}','{vid}', current_date+{off}+{t*per_thread+i}, 1500, 'men');")
        t1 = time.time()
        r = subprocess.run(["psql", "-XAtq", url(DB)], input="\n".join(lines), capture_output=True, text=True)
        return time.time() - t1, r.stderr.count("ERROR")
    t1 = time.time()
    with ThreadPoolExecutor(n_threads) as ex: res = list(ex.map(worker, range(n_threads)))
    wall = time.time() - t1; total = n_threads * per_thread; errors = sum(e for _, e in res)
    per = [d / per_thread * 1000 for d, _ in res]
    OUT.setdefault("inserts", {})[tag] = {"threads": n_threads, "inserts": total, "errors": errors, "wall_s": round(wall, 2),
                                         "throughput_per_s": round(total / wall, 1), "avg_ms_per_insert_in_session": round(statistics.mean(per), 2)}
    record(f"INSERT {tag}: {total} bookings, {errors} errors, {round(total/wall,1)}/s", errors == 0, OUT["inserts"][tag])

insert_run(1, 300, "sequential, audit ON", 1000)
insert_run(16, 100, "16 concurrent sessions, audit ON", 3000)
run_file(DB, R/"phase4/rollback/ROLLBACK_020.sql", single_tx=False)
insert_run(1, 300, "sequential, audit OFF", 5000)
insert_run(16, 100, "16 concurrent sessions, audit OFF", 7000)
run_file(DB, MIG[2])

# same-resource contention: 16 sessions all hitting ONE vendor/date (advisory lock + conflict path)
def same(t):
    cust = f"00000000-0000-0000-0001-{(NV+1+t):012d}"
    sqlx = (f"select set_config('request.jwt.claim.sub','{cust}',false) \\g /dev/null\nset role authenticated;\n"
            f"insert into bookings(customer_id,vendor_id,event_date,total_price,booking_section) values ('{cust}','00000000-0000-0000-0002-000000000012', current_date+900, 1500, 'men');")
    t1 = time.time(); r = subprocess.run(["psql", "-XAtq", url(DB)], input=sqlx, capture_output=True, text=True)
    return time.time() - t1, r.returncode == 0 and "ERROR" not in r.stderr
with ThreadPoolExecutor(16) as ex: rs = list(ex.map(same, range(16)))
OUT["same_resource"] = {"sessions": 16, "accepted": sum(1 for _, o in rs if o), "max_s": round(max(d for d, _ in rs), 3)}
record("16 sessions on ONE hall/day/section: exactly one accepted", OUT["same_resource"]["accepted"] == 1, OUT["same_resource"])

# ---- 021: same visibility, cheaper evaluation ----
USERS = [U["c1"], U["c2"], U["b1"], U["b2"], U["adm"], C] + [f"00000000-0000-0000-0001-{g:012d}" for g in (1, 7, 12, 399, 401, 999, 2399)]
def visible():
    out = {u: q(DB, "select count(*)||':'||coalesce(md5(string_agg(id::text, ',' order by id)),'') from bookings", u) for u in USERS}
    out["anon"] = q(DB, "select count(*) from bookings", role="anon"); return out
before = visible()
cust_before = OUT["explain"]["customer: own bookings (RLS)"]["exec_ms"]
part_before = OUT["explain"]["partner: pending requests with joins (RLS, app query shape)"]["exec_ms"]
run_file(DB, R/"phase6/migrations/021_rls_read_performance.sql")
q(DB, "analyze")
after = visible()
record("021 every synthetic user (customers, partners, admin, anon) sees EXACTLY the same bookings", before == after,
       {k[-4:]: v.split(':')[0] for k, v in after.items()})
explain("customer: own bookings (RLS) — after 021", "select * from bookings where customer_id = auth.uid() order by event_date", C)
explain("partner: pending requests with joins (RLS, app query shape) — after 021",
        "select b.*, v.business_name, p.name from bookings b join vendors v on v.id=b.vendor_id left join packages p on p.id=b.package_id where b.status='pending' order by b.created_at desc", "00000000-0000-0000-0001-000000000007")
explain("admin: all bookings count — after 021", "select count(*) from bookings", ADM)
OUT["rls_speedup"] = {"customer_ms": [cust_before, OUT["explain"]["customer: own bookings (RLS) — after 021"]["exec_ms"]],
                      "partner_ms": [part_before, OUT["explain"]["partner: pending requests with joins (RLS, app query shape) — after 021"]["exec_ms"]]}
ok(DB, "021 customer still cannot insert a booking for someone else",
   f"do $$ begin insert into bookings(customer_id,vendor_id,event_date,total_price) values ('{U['c2']}','00000000-0000-0000-0002-000000000012',current_date+1500,1); raise exception 'leak'; exception when insufficient_privilege or check_violation then null; when others then if sqlerrm like '%row-level%' then null; else raise; end if; end $$; select 'blocked'", U["c1"], expect="blocked")
run_file(DB, R/"phase6/rollback/ROLLBACK_021.sql")
record("ROLLBACK_021 restores identical visibility", visible() == before)
run_file(DB, R/"phase6/migrations/021_rls_read_performance.sql")
record("021 re-apply after rollback is clean and still equivalent", visible() == before)

fk = q(DB, """select count(*) || '|' || coalesce(string_agg(c.conrelid::regclass||'('||a.attname||')', ', '), '') from pg_constraint c
  join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
  where c.contype='f' and c.connamespace='public'::regnamespace and array_length(c.conkey,1)=1
    and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1])""")
OUT["fk_without_index"] = fk
record("foreign keys without a leading index (listed for review)", True, fk[:200])
OUT["db_size_mb"] = q(DB, "select round(pg_database_size(current_database())/1024.0/1024, 1)")
OUT["audit_rows"] = q(DB, "select count(*) from audit.events")
OUT["audit_size_mb"] = q(DB, "select round(pg_total_relation_size('audit.events')/1024.0/1024, 2)")
(HERE / "phase6_perf.json").write_text(json.dumps(OUT, ensure_ascii=False, indent=1))
q("postgres", f"drop database if exists {DB} with (force)")
sys.exit(0 if summary(HERE / "phase6_perf.results.txt") else 1)
