-- Rollback for 019 (isolated candidate). One transaction; no table or row is touched.
BEGIN;
DROP TRIGGER IF EXISTS trg_protect_vendor_fields_on_insert ON public.vendors;
DROP TRIGGER IF EXISTS trg_protect_vendor_moderation_fields ON public.vendors;
DROP TRIGGER IF EXISTS trg_protect_package_approval_on_insert ON public.packages;
DROP TRIGGER IF EXISTS trg_protect_payout_request_insert ON public.payout_requests;
DROP TRIGGER IF EXISTS trg_checklist_booking_matches_vendor ON public.booking_checklists;
DROP TRIGGER IF EXISTS trg_incident_report_integrity ON public.incident_reports;
DROP TRIGGER IF EXISTS trg_protect_vendor_application_insert ON public.vendor_applications;
DROP FUNCTION IF EXISTS public.protect_vendor_fields_on_insert(), public.protect_vendor_moderation_fields(),
  public.protect_package_approval_on_insert(), public.protect_payout_request_insert(),
  public.checklist_booking_matches_vendor(), public.incident_report_integrity(), public.protect_vendor_application_insert();
-- original (pre-019) public review RPCs
CREATE OR REPLACE FUNCTION public.get_vendor_reviews(_vendor_id uuid)
 RETURNS TABLE(id uuid, vendor_id uuid, rating integer, communication integer, punctuality integer, quality integer, comment text, created_at timestamp with time zone, reviewer_name text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT r.id, r.vendor_id, r.rating, r.communication, r.punctuality, r.quality,
         r.comment, r.created_at, COALESCE(p.display_name, '—') AS reviewer_name
  FROM public.reviews r LEFT JOIN public.profiles p ON p.user_id = r.customer_id
  WHERE r.vendor_id = _vendor_id ORDER BY r.created_at DESC;
$function$;
CREATE OR REPLACE FUNCTION public.get_vendor_review_replies(_vendor_id uuid)
 RETURNS TABLE(id uuid, review_id uuid, vendor_id uuid, body text, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT rr.id, rr.review_id, rr.vendor_id, rr.body, rr.created_at, rr.updated_at
  FROM public.review_replies rr WHERE rr.vendor_id = _vendor_id;
$function$;
COMMIT;
