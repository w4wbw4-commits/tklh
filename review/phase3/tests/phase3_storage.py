"""Phase 3 ISOLATED storage-policy evaluation.
The disposable DB has no storage service, so this builds a minimal stand-in of storage.buckets/objects
(+ storage.foldername) and replays, in migration order, every bucket and storage.objects policy statement
found in supabase/migrations/*.sql (read-only source). Then fake users try reads/writes as the storage API
would (role anon/authenticated + JWT sub). No file bytes, no real storage, no production access.
Limits: platform-level bucket size/MIME settings, the 'package-media' bucket (not created by any migration)
and public-URL serving are NOT represented here.
"""
import sys, pathlib, re, glob
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *

HERE = pathlib.Path(__file__).resolve().parent
DB = "p3s"
c1, c2, b1, b2, adm = U["c1"], U["c2"], U["b1"], U["b2"], U["adm"]
build(DB)
STUB = """
create schema if not exists storage;
create table storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid default auth.uid(), metadata jsonb default '{}');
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
record(f"replayed {len(stmts)} bucket/policy statements from source migrations", not fails, fails[:2])
record("bucket flags from source: documents/iban/incidents private; portfolios/platform media public",
       q(DB, "select string_agg(id||'='||public, ',' order by id) from storage.buckets") ==
       "iban-documents=false,incident-attachments=false,platform-package-media=true,vendor-documents=false,vendor-portfolios=true",
       q(DB, "select string_agg(id||'='||public, ',' order by id) from storage.buckets"))
record("no bucket defines a size limit or MIME allow-list in source (SEC-09)",
       q(DB, "select count(*) from storage.buckets where file_size_limit is not null or allowed_mime_types is not null") == "0")

def put(uid, bucket, name, role="authenticated"):
    return psql(DB, f"insert into storage.objects(bucket_id,name) values ('{bucket}','{name}')", uid, role)[0]
def can_read(uid, bucket, name, role="authenticated"):
    return q(DB, f"select count(*) from storage.objects where bucket_id='{bucket}' and name='{name}'", uid, role) == "1"

# seed objects as their owners
for uid, b in [(b1, "vendor-documents"), (b1, "iban-documents"), (b1, "vendor-portfolios"), (c1, "incident-attachments")]:
    record(f"owner {uid[-2:]} uploads into own folder of {b}", put(uid, b, f"{uid}/doc.pdf"))
record("admin uploads platform package media", put(adm, "platform-package-media", "pkg/1.jpg"))
for b in ["vendor-documents", "iban-documents"]:
    record(f"{b}: partner B cannot read partner A file", not can_read(b2, b, f"{b1}/doc.pdf"))
    record(f"{b}: customer cannot read partner file", not can_read(c1, b, f"{b1}/doc.pdf"))
    record(f"{b}: anonymous cannot read", not can_read(None, b, f"{b1}/doc.pdf", role="anon"))
    record(f"{b}: admin can read for review", can_read(adm, b, f"{b1}/doc.pdf"))
    record(f"{b}: partner B cannot write into partner A folder", not put(b2, b, f"{b1}/evil.pdf"))
    record(f"{b}: partner B cannot overwrite partner A file",
           q(DB, f"update storage.objects set metadata='{{\"x\":1}}' where bucket_id='{b}' and name='{b1}/doc.pdf' returning id", b2) == "")
    record(f"{b}: partner B cannot delete partner A file",
           q(DB, f"delete from storage.objects where bucket_id='{b}' and name='{b1}/doc.pdf' returning id", b2) == "")
record("incident-attachments: other customer cannot read", not can_read(c2, "incident-attachments", f"{c1}/doc.pdf"))
record("incident-attachments: the partner of the booking cannot read the customer's attachment (finding: admin-only)",
       not can_read(b1, "incident-attachments", f"{c1}/doc.pdf"))
record("platform-package-media: non-admin cannot upload", not put(b1, "platform-package-media", "pkg/x.jpg"))
record("vendor-portfolios: other partner cannot write into a partner folder", not put(b2, "vendor-portfolios", f"{b1}/x.jpg"))
record("vendor-portfolios: anonymous can list/read any portfolio object (public by design; listing is broad — LOW)",
       can_read(None, "vendor-portfolios", f"{b1}/doc.pdf", role="anon"))
# finding: any signed-in user (even a customer) may store files in private document buckets under their own uid
record("FINDING SEC-09b: a CUSTOMER can upload into vendor-documents / iban-documents (own uid folder)",
       put(c1, "vendor-documents", f"{c1}/anything.exe") and put(c1, "iban-documents", f"{c1}/anything.exe"))
record("anonymous cannot upload anywhere", not any(put(None, b, "anon/x", role="anon") for b in
       ["vendor-documents", "iban-documents", "vendor-portfolios", "incident-attachments", "platform-package-media"]))
q("postgres", f"drop database if exists {DB} with (force)")
sys.exit(0 if summary(HERE / "phase3_storage.results.txt") else 1)
