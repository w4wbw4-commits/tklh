-- CONTAINMENT C2 — PROPOSAL ONLY. Requires separate, explicit written approval before any production use.
-- Stops new admin/vendor grants that are derived from an email string on auth.users (SEC-02).
-- Existing role rows are NOT changed (the current admins keep admin). Reversible (see bottom).
-- Pre-check (read-only, counts only):
--   select count(*) from pg_trigger where tgrelid = 'auth.users'::regclass and tgfoid = 'public.auto_grant_primary_admin'::regproc;
--   select role, count(*) from public.user_roles group by role;
BEGIN;
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tgname FROM pg_trigger
            WHERE tgrelid = 'auth.users'::regclass AND NOT tgisinternal
              AND tgfoid = 'public.auto_grant_primary_admin'::regproc LOOP
    EXECUTE format('DROP TRIGGER %I ON auth.users', t.tgname);
  END LOOP;
END $$;
-- keep the function (no callers) but make it inert and not executable
CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ BEGIN RETURN NEW; END; $$;
REVOKE ALL ON FUNCTION public.auto_grant_primary_admin() FROM PUBLIC, anon, authenticated;
COMMIT;
-- Post-check: trigger count = 0; role counts identical to the pre-check.
-- Undo: restore the previous function body from supabase/migrations (20260820150337_*.sql) and recreate
--       the trigger as defined in 20260421232500_*.sql. Undo is NOT recommended while SEC-01 is open.
