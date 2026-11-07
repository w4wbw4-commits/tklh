-- Phase 3 (ISOLATED CANDIDATE — not applied to production): data-layer authorization hardening.
-- Depends on 001–018. Additive: BEFORE triggers that pin server-owned fields + narrowed public RPCs.
-- Does NOT touch auth.users, OTP functions, storage buckets or secrets (those are separate containment items).

-- SEC-05: partner rows — approval, verification and moderation fields are server-owned on INSERT and UPDATE
CREATE OR REPLACE FUNCTION public.protect_vendor_fields_on_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.approval_status := 'pending_approval'; NEW.verified := false;
    NEW.reviewed_by := NULL; NEW.reviewed_at := NULL; NEW.rejection_reason := NULL;
    NEW.hidden := false; NEW.hidden_until := NULL;
    NEW.suspended_at := NULL; NEW.suspended_by := NULL; NEW.suspension_reason := NULL;
    NEW.user_id := auth.uid();
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_protect_vendor_fields_on_insert ON public.vendors;
CREATE TRIGGER trg_protect_vendor_fields_on_insert BEFORE INSERT ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_fields_on_insert();

CREATE OR REPLACE FUNCTION public.protect_vendor_moderation_fields() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.hidden := OLD.hidden; NEW.hidden_until := OLD.hidden_until; NEW.user_id := OLD.user_id;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_protect_vendor_moderation_fields ON public.vendors;
CREATE TRIGGER trg_protect_vendor_moderation_fields BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_moderation_fields();

-- SEC-05 (packages): a partner cannot publish its own package as approved
CREATE OR REPLACE FUNCTION public.protect_package_approval_on_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.approval_status := 'pending_approval'; NEW.reviewed_by := NULL; NEW.reviewed_at := NULL; NEW.rejection_reason := NULL;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_protect_package_approval_on_insert ON public.packages;
CREATE TRIGGER trg_protect_package_approval_on_insert BEFORE INSERT ON public.packages
  FOR EACH ROW EXECUTE FUNCTION public.protect_package_approval_on_insert();

-- SEC-03: payout requests start as 'requested' with no approval metadata and a positive amount
CREATE OR REPLACE FUNCTION public.protect_payout_request_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF NEW.amount IS NULL OR NEW.amount <= 0 OR NEW.amount > 10000000 THEN RAISE EXCEPTION 'payout_amount_invalid'; END IF;
    NEW.status := 'requested'; NEW.approved_by := NULL; NEW.approved_at := NULL; NEW.paid_at := NULL;
    NEW.notes := left(NEW.notes, 1000); NEW.bank_info := left(NEW.bank_info, 300);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_protect_payout_request_insert ON public.payout_requests;
CREATE TRIGGER trg_protect_payout_request_insert BEFORE INSERT ON public.payout_requests
  FOR EACH ROW EXECUTE FUNCTION public.protect_payout_request_insert();

-- SEC-10: checklists and incident reports must refer to a booking of the same vendor/customer
CREATE OR REPLACE FUNCTION public.checklist_booking_matches_vendor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = NEW.booking_id AND b.vendor_id = NEW.vendor_id) THEN
    RAISE EXCEPTION 'checklist_booking_mismatch';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_checklist_booking_matches_vendor ON public.booking_checklists;
CREATE TRIGGER trg_checklist_booking_matches_vendor BEFORE INSERT OR UPDATE OF booking_id, vendor_id ON public.booking_checklists
  FOR EACH ROW EXECUTE FUNCTION public.checklist_booking_matches_vendor();

CREATE OR REPLACE FUNCTION public.incident_report_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = NEW.booking_id
                  AND b.customer_id = NEW.customer_id AND b.vendor_id = NEW.vendor_id) THEN
    RAISE EXCEPTION 'incident_booking_mismatch';
  END IF;
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.status := 'open'; NEW.admin_notes := NULL; NEW.resolved_at := NULL; NEW.resolved_by := NULL;
    NEW.description := left(NEW.description, 4000);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_incident_report_integrity ON public.incident_reports;
CREATE TRIGGER trg_incident_report_integrity BEFORE INSERT OR UPDATE OF booking_id, customer_id, vendor_id ON public.incident_reports
  FOR EACH ROW EXECUTE FUNCTION public.incident_report_integrity();

-- SEC-11: public partner applications cannot carry review state; bounded text; per-phone/email rate limit
CREATE OR REPLACE FUNCTION public.protect_vendor_application_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.status := 'new'; NEW.review_notes := NULL; NEW.reviewed_by := NULL; NEW.reviewed_at := NULL; NEW.vendor_id := NULL;
    IF length(NEW.full_name) > 120 OR length(NEW.email) > 254 OR length(NEW.phone) > 20
       OR length(coalesce(NEW.notes,'')) > 2000 OR length(coalesce(NEW.description,'')) > 4000 THEN
      RAISE EXCEPTION 'application_field_too_long';
    END IF;
    IF (SELECT count(*) FROM public.vendor_applications a
         WHERE (a.phone = NEW.phone OR lower(a.email) = lower(NEW.email))
           AND a.created_at > now() - interval '1 hour') >= 3 THEN
      RAISE EXCEPTION 'application_rate_limited';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_protect_vendor_application_insert ON public.vendor_applications;
CREATE TRIGGER trg_protect_vendor_application_insert BEFORE INSERT ON public.vendor_applications
  FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_application_insert();

-- SEC-06: public review RPCs only for publicly visible partners
CREATE OR REPLACE FUNCTION public.get_vendor_reviews(_vendor_id uuid)
 RETURNS TABLE(id uuid, vendor_id uuid, rating integer, communication integer, punctuality integer, quality integer, comment text, created_at timestamp with time zone, reviewer_name text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT r.id, r.vendor_id, r.rating, r.communication, r.punctuality, r.quality,
         CASE WHEN r.flagged THEN NULL ELSE r.comment END, r.created_at,
         COALESCE(split_part(p.display_name, ' ', 1), '—') AS reviewer_name
  FROM public.reviews r
  JOIN public.vendors v ON v.id = r.vendor_id
  LEFT JOIN public.profiles p ON p.user_id = r.customer_id
  WHERE r.vendor_id = _vendor_id
    AND v.active AND v.approval_status = 'approved'
    AND (v.hidden = false OR (v.hidden_until IS NOT NULL AND v.hidden_until <= now()))
  ORDER BY r.created_at DESC;
$function$;
CREATE OR REPLACE FUNCTION public.get_vendor_review_replies(_vendor_id uuid)
 RETURNS TABLE(id uuid, review_id uuid, vendor_id uuid, body text, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT rr.id, rr.review_id, rr.vendor_id, rr.body, rr.created_at, rr.updated_at
  FROM public.review_replies rr
  JOIN public.vendors v ON v.id = rr.vendor_id
  WHERE rr.vendor_id = _vendor_id AND NOT rr.flagged
    AND v.active AND v.approval_status = 'approved'
    AND (v.hidden = false OR (v.hidden_until IS NOT NULL AND v.hidden_until <= now()));
$function$;

-- SEC-13: trigger-only definer functions are not callable through the API by anyone
REVOKE ALL ON FUNCTION public.protect_vendor_fields_on_insert(), public.protect_vendor_moderation_fields(),
  public.protect_package_approval_on_insert(), public.protect_payout_request_insert(),
  public.checklist_booking_matches_vendor(), public.incident_report_integrity(),
  public.protect_vendor_application_insert() FROM PUBLIC, anon, authenticated;
