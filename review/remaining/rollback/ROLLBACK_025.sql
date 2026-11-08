-- Rollback candidate. Keeps every business row: new tables move to an archive schema, nothing is deleted.
-- 025 rollback. NOTE: restoring auto_grant_primary_admin re-opens SEC-02 (C2); only for an exact revert.
CREATE SCHEMA IF NOT EXISTS archive_025;
DROP TRIGGER IF EXISTS trg_reassignment_append_only ON public.booking_reassignments;
ALTER TABLE IF EXISTS public.booking_reassignments SET SCHEMA archive_025;
ALTER TABLE IF EXISTS public.role_grants_log SET SCHEMA archive_025;
DROP FUNCTION IF EXISTS public.reassignment_append_only();
DROP FUNCTION IF EXISTS public.admin_bookings_page(public.booking_status, uuid, date, date, timestamptz, uuid, int);
DROP FUNCTION IF EXISTS public.admin_invoices_page(uuid, text, timestamptz, uuid, int);
DROP FUNCTION IF EXISTS public.admin_vendors_page(text, public.vendor_category, text, uuid, int);
DROP FUNCTION IF EXISTS public.partner_calendar_window(uuid, date, date);
DROP FUNCTION IF EXISTS public.admin_reassignment_candidates(uuid);
DROP FUNCTION IF EXISTS public.admin_reassign_booking(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.admin_close_reassignment_followup(uuid, text);
DROP FUNCTION IF EXISTS public.admin_diagnostics();
DROP FUNCTION IF EXISTS public.admin_grant_role(uuid, public.app_role, text);
DROP FUNCTION IF EXISTS public.admin_revoke_role(uuid, public.app_role, text);
DROP INDEX IF EXISTS public.bookings_created_id_idx;
DROP INDEX IF EXISTS public.vendor_invoices_created_id_idx;
GRANT EXECUTE ON FUNCTION public.admin_replace_booking_vendor(uuid, uuid) TO PUBLIC;
CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email IN (
    '966554430196@phone.tekillah.app',
    '966544057854@phone.tekillah.app',
    '966530020087@phone.tekillah.app',
    '966557997215@phone.tekillah.app'
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin'), (NEW.id, 'vendor')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$
;
