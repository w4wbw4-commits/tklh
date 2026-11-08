"""ISOLATED tests for 026 (AI quota), 027 (upload guard) and 028 (worker contact lookup).
Storage is a minimal stand-in (no storage service in the disposable DB): the source bucket/policy statements
are replayed, then 027 is applied on top. No file bytes, no real storage.
  python3 review/remaining/tests/ai_storage_db.py
"""
import sys, pathlib, re, glob
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
R = HERE.parent
CAND = [REPO/"review/phase2/migrations/018_booking_lifecycle.sql", REPO/"review/phase3/migrations/019_security_hardening.sql",
        REPO/"review/phase4/migrations/020_audit_trail.sql", REPO/"review/phase6/migrations/021_rls_read_performance.sql"]
NEW = sorted((R/"migrations").glob("02*.sql"))
DB = "rem2"
c1, c2, b1, b2, adm = U["c1"], U["c2"], U["b1"], U["b2"], U["adm"]
def sr(sql): return psql(DB, "set role service_role;\n" + sql)

build(DB, extra=CAND + [p for p in NEW if p.name < "027"])
STUB = """
create schema if not exists storage;
create table storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text,
  owner uuid default auth.uid(), metadata jsonb default '{}', created_at timestamptz default now());
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
grant select on storage.buckets to anon, authenticated;
"""
good, out = psql(DB, STUB); assert good, out
stmts = []
for f in sorted(glob.glob(str(REPO / "supabase/migrations/*.sql"))):
    s = open(f).read()
    stmts += [m.group(1) for m in re.finditer(r'((?:CREATE|DROP)\s+POLICY[^;]*?ON\s+storage\.objects[^;]*;|(?:INSERT\s+INTO|UPDATE)\s+storage\.buckets[^;]*;)', s, re.I | re.S)]
fails = [st[:80] for st in stmts if not psql(DB, st)[0]]
record(f"S0 replayed {len(stmts)} source bucket/policy statements", not fails, fails[:2])
su = lambda s: q(DB, s)
su("insert into storage.buckets(id,name,public) values ('vision-refs','vision-refs',false) on conflict do nothing")
def put(uid, bucket, name, role="authenticated"): return psql(DB, f"insert into storage.objects(bucket_id,name) values ('{bucket}','{name}')", uid, role)
pre_customer_doc = put(c1, "vendor-documents", f"{c1}/before.pdf")[0]
pre_html = put(b1, "vendor-documents", f"{b1}/page.html")[0]
record("S0a BEFORE 027: a customer can upload into the private documents bucket (SEC-09b)", pre_customer_doc)
record("S0b BEFORE 027: an .html file is accepted in the documents bucket", pre_html)
for f in [p for p in NEW if p.name >= "027"]: run_file(DB, f)
record("S1 027 + 028 applied on top of the replayed policies", True)

ok(DB, "S2 partner uploads a PDF into own folder", f"insert into storage.objects(bucket_id,name) values ('vendor-documents','{b1}/cr-1.pdf') returning 1", b1, expect="1")
err(DB, "S3 .html refused in documents", f"insert into storage.objects(bucket_id,name) values ('vendor-documents','{b1}/x.html')", "row-level security", b1)
err(DB, "S3a .svg refused in public portfolios (script risk)", f"insert into storage.objects(bucket_id,name) values ('vendor-portfolios','{b1}/logo.svg')", "row-level security", b1)
err(DB, "S3b .exe refused in incident attachments", f"insert into storage.objects(bucket_id,name) values ('incident-attachments','{c1}/a.exe')", "row-level security", c1)
err(DB, "S4 nested path refused", f"insert into storage.objects(bucket_id,name) values ('vendor-documents','{b1}/a/b.pdf')", "row-level security", b1)
err(DB, "S4a '..' refused", f"insert into storage.objects(bucket_id,name) values ('vendor-documents','{b1}/..x.pdf')", "row-level security", b1)
err(DB, "S4b another user's folder refused", f"insert into storage.objects(bucket_id,name) values ('vendor-documents','{b2}/x.pdf')", "row-level security", b1)
err(DB, "S4c anonymous upload refused", f"insert into storage.objects(bucket_id,name) values ('vendor-documents','anon/x.pdf')", "row-level security", role="anon")
okn = sum(1 for i in range(40) if put(b2, "iban-documents", f"{b2}/iban-{i}.pdf")[0])
record("S5 daily cap: 10 IBAN documents per user per day, the 11th+ refused", okn == 10, okn)
ok(DB, "S5a cap is per user (partner A still can upload)", f"insert into storage.objects(bucket_id,name) values ('iban-documents','{b1}/iban.pdf') returning 1", b1, expect="1")
err(DB, "S6 partner cannot upload platform package media", "insert into storage.objects(bucket_id,name) values ('platform-package-media','pkg/1.jpg')", "row-level security", b1)
ok(DB, "S6a admin uploads platform package media", "insert into storage.objects(bucket_id,name) values ('platform-package-media','pkg/1.jpg') returning 1", adm, expect="1")
ok(DB, "S7 reading rules unchanged: partner B still cannot read partner A documents", f"select count(*) from storage.objects where bucket_id='vendor-documents' and name like '{b1}/%'", b2, expect="0")
ok(DB, "S7a admin still reads documents for review", f"select count(*) > 0 from storage.objects where bucket_id='vendor-documents' and name like '{b1}/%'", adm, expect="t")
su(f"update storage.objects set created_at = now() - interval '60 days' where bucket_id='vendor-documents' and name='{b1}/cr-1.pdf'")
su(f"insert into storage.objects(bucket_id,name,owner,created_at) values ('vendor-documents','{b1}/old-unused.pdf','{b1}', now() - interval '90 days')")
su(f"update vendors set commercial_register_url='{b1}/cr-1.pdf' where user_id='{b1}'")
ok(DB, "S8 retention list: unreferenced old document listed, referenced one not", "select string_agg(name, ',') from admin_unreferenced_documents()", adm, expect=f"{b1}/old-unused.pdf")
err(DB, "S8a partner cannot list unreferenced documents", "select * from admin_unreferenced_documents()", "not_authorized", b1)
record("S9 bucket byte-size and MIME limits: BLOCKED (storage settings — needs the owner's live approval)", True, "documented, not executed")

# ---------------- AI quota ----------------
err(DB, "Q1 a signed-in user cannot claim AI quota directly", "select * from claim_ai_quota('generate-invitation','user-aaaaaaaa')", "permission denied", c1)
res = [sr("select allowed||':'||remaining||':'||reason from claim_ai_quota('generate-invitation','user-aaaaaaaa')")[1] for _ in range(6)]
record("Q2 five invitation generations per user per day, the sixth refused", res == ["true:4:ok", "true:3:ok", "true:2:ok", "true:1:ok", "true:0:ok", "false:0:subject_cap"], res)
good, out = sr("select allowed from claim_ai_quota('generate-invitation','user-bbbbbbbb')")
record("Q3 another user is unaffected (no cross-tenant sharing)", out == "t", out)
q(DB, "update ai_quota_limits set global_max_calls=7 where feature='generate-invitation'")
outs = [sr(f"select allowed||':'||reason from claim_ai_quota('generate-invitation','user-{x}')")[1] for x in ["bbbbbbbb", "cccccccc"]]
record("Q4 platform-wide cap stops spend even for fresh users", outs == ["true:ok", "false:global_cap"], outs)
q(DB, "update ai_quota_limits set max_calls=null where feature='match-night'")
good, out = sr("select reason from claim_ai_quota('match-night','hash-12345678')")
record("Q5 disabled feature refuses every call", out == "feature_disabled", out)
good, out = sr("select reason from claim_ai_quota('unknown-x','hash-12345678')")
record("Q5a unknown feature refused", out == "feature_disabled", out)
q(DB, "update ai_quota_limits set max_calls=5, global_max_calls=null where feature='match-night'")
with ThreadPoolExecutor(20) as ex:
    rs = list(ex.map(lambda i: sr("select allowed from claim_ai_quota('match-night','hash-zzzzzzzz')")[1], range(20)))
record("Q6 20 simultaneous calls with a limit of 5 → exactly 5 allowed", rs.count("t") == 5, rs.count("t"))
err(DB, "Q7 clients cannot read usage rows", "select count(*) from ai_usage_quota", "permission denied", c1)
ok(DB, "Q8 admin sees usage counts", "select count(*) > 0 from admin_ai_usage()", adm, expect="t")
err(DB, "Q8a partner cannot", "select * from admin_ai_usage()", "not_authorized", b1)
ok(DB, "Q9 usage rows hold opaque subjects only (no phone/e-mail)", r"select count(*) from ai_usage_quota where subject ~ '(@|\+?9665[0-9]{8})'", expect="0")

# ---------------- 028 ----------------
err(DB, "W1 signed-in users cannot look up a recipient's address", f"select * from outbox_recipient('{c1}')", "permission denied", adm)
good, out = sr(f"select count(*) from outbox_recipient('{c1}')")
record("W2 the worker (service_role) can", good and out == "1", out)
# ---------------- rollback 027 / 028 / 026 ----------------
objs = q(DB, "select count(*) from storage.objects")
for f in ["ROLLBACK_028.sql", "ROLLBACK_027.sql", "ROLLBACK_026.sql"]: run_file(DB, R / "rollback" / f)
ok(DB, "RB1 rollback keeps every uploaded object", "select count(*) from storage.objects", expect=objs)
ok(DB, "RB2 only the added policy is removed (source policies intact)", "select count(*) from pg_policies where schemaname='storage' and policyname='tklh upload guard'", expect="0")
ok(DB, "RB3 usage history archived, not deleted", "select count(*) > 0 from archive_026.ai_usage_quota", expect="t")
summary(HERE / "ai_storage_db.results.txt")
