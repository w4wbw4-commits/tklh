-- Rollback for 020 (isolated candidate). Stops capturing and removes the API read functions.
-- The audit schema and every captured event are KEPT (no history is lost); drop it only after an
-- explicit decision and an export:  \copy audit.events to 'audit_events.csv' csv header
BEGIN;
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
            WHERE g.tgname = 'zz_audit_capture' LOOP
    EXECUTE format('DROP TRIGGER zz_audit_capture ON public.%I', t);
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS public.admin_audit_events(timestamptz, timestamptz, text, uuid, int);
DROP FUNCTION IF EXISTS public.partner_audit_events(uuid, timestamptz, timestamptz);
DROP FUNCTION IF EXISTS public.admin_verify_audit_chain();
COMMIT;
