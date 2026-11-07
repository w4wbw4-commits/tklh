"""Isolated rehearsal of containment C2 (no real identities: the listed emails in the replica function are
never used; a synthetic copy of the trigger logic proves the grant path, then C2 is applied)."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "harness"))
from isodb import *
HERE = pathlib.Path(__file__).resolve().parent
DB = "p3c"
build(DB)
# synthetic stand-in with the SAME shape as production's function, but a synthetic address
q(DB, """create or replace function public.auto_grant_primary_admin() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin if NEW.email in ('listed@test.invalid') then insert into public.user_roles(user_id, role) values (NEW.id,'admin'),(NEW.id,'vendor') on conflict do nothing; end if; return NEW; end $$;
create trigger on_auth_user_primary_admin after insert or update of email on auth.users for each row execute function public.auto_grant_primary_admin();""")
q(DB, "insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e2','listed@test.invalid')")
ok(DB, "C2-pre: an account created with a listed email is granted admin+vendor automatically",
   "select string_agg(role::text, ',' order by role) from user_roles where user_id='00000000-0000-0000-0000-0000000000e2'", expect="vendor,admin")
roles_before = q(DB, "select string_agg(role||':'||n, ',' order by role) from (select role, count(*) n from user_roles group by role) s")
run_file(DB, HERE.parent / "containment/C2_disable_email_auto_admin.sql", single_tx=False)
ok(DB, "C2: trigger removed", "select count(*) from pg_trigger where tgrelid='auth.users'::regclass and tgfoid='public.auto_grant_primary_admin'::regproc", expect="0")
ok(DB, "C2: existing role rows unchanged", "select string_agg(role||':'||n, ',' order by role) from (select role, count(*) n from user_roles group by role) s", expect=roles_before)
q(DB, "update auth.users set email='other@test.invalid' where id='00000000-0000-0000-0000-0000000000a0'")
q(DB, "insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e3','listed@test.invalid')")
ok(DB, "C2-post: a new account with a listed email gets no admin role", "select count(*) from user_roles where user_id='00000000-0000-0000-0000-0000000000e3' and role='admin'", expect="0")
err(DB, "C2-post: the function is not callable by API roles", "select public.auto_grant_primary_admin()", "", U["c1"])
q("postgres", f"drop database if exists {DB} with (force)")
sys.exit(0 if summary(HERE / "phase3_containment.results.txt") else 1)
