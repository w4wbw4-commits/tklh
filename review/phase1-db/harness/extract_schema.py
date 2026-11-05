"""Build an isolated replica of the public schema from READ-ONLY catalog queries.
Reads production catalog only (no row data). Writes review/phase1-db/schema/replica.sql.
"""
import subprocess, json, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "schema" / "replica.sql"

def q(sql):
    r = subprocess.run(["psql", "-XAt", "-c", sql], capture_output=True, text=True, check=True)
    return r.stdout.strip()

def qj(sql):
    s = q(f"select coalesce(json_agg(t),'[]') from ({sql}) t")
    return json.loads(s)

parts = ["""
-- ISOLATED REPLICA (catalog-derived). Never point at production.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
DO $$BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
DO $$BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$f$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $f$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
"""]

for e in qj("select t.typname, array_agg(e.enumlabel order by e.enumsortorder) labels from pg_type t join pg_enum e on e.enumtypid=t.oid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' group by 1"):
    labels = ",".join("'" + l.replace("'", "''") + "'" for l in e["labels"])
    parts.append(f"CREATE TYPE public.{e['typname']} AS ENUM ({labels});")

for s in qj("select sequencename from pg_sequences where schemaname='public'"):
    parts.append(f"CREATE SEQUENCE public.{s['sequencename']};")

# functions first (definitions reference tables lazily in plpgsql; sql functions need tables -> created after)
funcs = qj("select p.proname, pg_get_functiondef(p.oid) def, l.lanname from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang where n.nspname='public' and p.prokind='f'")

tables = [r["relname"] for r in qj("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r' order by 1")]
for t in tables:
    cols = qj(f"""select a.attname, format_type(a.atttypid,a.atttypmod) typ, a.attnotnull nn, pg_get_expr(d.adbin,d.adrelid) def
      from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where a.attrelid='public.{t}'::regclass and a.attnum>0 and not a.attisdropped order by a.attnum""")
    lines = []
    for c in cols:
        l = f'  "{c["attname"]}" {c["typ"]}'
        if c["def"]: l += f" DEFAULT {c['def']}"
        if c["nn"]: l += " NOT NULL"
        lines.append(l)
    parts.append(f"CREATE TABLE public.{t} (\n" + ",\n".join(lines) + "\n);")

cons = qj("select conrelid::regclass::text rel, conname, pg_get_constraintdef(oid) def, contype from pg_constraint where connamespace='public'::regnamespace and contype in ('p','u','c','f','x') order by case contype when 'p' then 0 when 'u' then 1 when 'c' then 2 else 3 end")
for c in cons:
    parts.append(f'ALTER TABLE {c["rel"] if "." in c["rel"] else "public."+c["rel"]} ADD CONSTRAINT "{c["conname"]}" {c["def"]};')

for i in qj("select indexdef from pg_indexes i where schemaname='public' and not exists (select 1 from pg_constraint c where c.conname=i.indexname)"):
    parts.append(i["indexdef"] + ";")

for f in sorted(funcs, key=lambda f: f["lanname"] != "plpgsql"):
    parts.append(f["def"] + ";")

for tr in qj("select pg_get_triggerdef(oid) def from pg_trigger where not tgisinternal and tgrelid::regclass::text not like '%.%' and tgrelid in (select oid from pg_class where relnamespace='public'::regnamespace)"):
    parts.append(tr["def"] + ";")

for t in tables:
    rls = q(f"select relrowsecurity from pg_class where oid='public.{t}'::regclass")
    if rls == "t": parts.append(f"ALTER TABLE public.{t} ENABLE ROW LEVEL SECURITY;")

for p in qj("select tablename, policyname, permissive, roles, cmd, qual, with_check from pg_policies where schemaname='public'"):
    s = f'CREATE POLICY "{p["policyname"]}" ON public.{p["tablename"]} AS {p["permissive"]} FOR {p["cmd"]} TO {", ".join(p["roles"])}'
    if p["qual"]: s += f" USING ({p['qual']})"
    if p["with_check"]: s += f" WITH CHECK ({p['with_check']})"
    parts.append(s + ";")

for g in qj("select table_name, grantee, string_agg(privilege_type, ', ') privs from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','service_role') group by 1,2"):
    parts.append(f"GRANT {g['privs']} ON public.{g['table_name']} TO {g['grantee']};")

OUT.write_text("\n".join(parts) + "\n")
print(f"wrote {OUT} tables={len(tables)} funcs={len(funcs)} constraints={len(cons)}")
