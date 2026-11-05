-- Phase 1 / 010 — partner suspension replaces permanent deletion. History is never removed.
-- "active = false" is already honoured by every public catalog read and RLS policy, so a
-- suspension reuses it; the new columns record who/why/when.
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS suspended_by uuid;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS suspension_reason text;

-- 1) Only admins change active / suspension fields (partners could otherwise self-reactivate).
CREATE OR REPLACE FUNCTION public.protect_vendor_suspension_fields()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') AND auth.uid() IS NOT NULL THEN
    -- a partner may switch themselves OFF, never back ON, and never edit suspension metadata
    IF NEW.active AND NOT OLD.active THEN NEW.active := OLD.active; END IF;
    NEW.suspended_at := OLD.suspended_at;
    NEW.suspended_by := OLD.suspended_by;
    NEW.suspension_reason := OLD.suspension_reason;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER trg_protect_vendor_suspension_fields BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_suspension_fields();

-- 2) Admin RPC: suspend / reactivate, with an audit entry in partner_activity_log.
CREATE OR REPLACE FUNCTION public.admin_set_vendor_suspension(_vendor_id uuid, _suspend boolean, _reason text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v public.vendors%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT * INTO v FROM public.vendors WHERE id = _vendor_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'vendor_not_found'; END IF;
  IF _suspend THEN
    UPDATE public.vendors SET active = false, suspended_at = now(), suspended_by = auth.uid(),
           suspension_reason = NULLIF(btrim(_reason), '') WHERE id = _vendor_id;
  ELSE
    IF v.approval_status <> 'approved' THEN
      RAISE EXCEPTION 'vendor_not_eligible: only approved partners can be reactivated';
    END IF;
    UPDATE public.vendors SET active = true, suspended_at = NULL, suspended_by = NULL,
           suspension_reason = NULL WHERE id = _vendor_id;
  END IF;
  INSERT INTO public.partner_activity_log (vendor_id, actor_id, action, details)
  VALUES (_vendor_id, auth.uid(), CASE WHEN _suspend THEN 'vendor_suspended' ELSE 'vendor_reactivated' END,
          jsonb_build_object('reason', _reason));
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_set_vendor_suspension(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_vendor_suspension(uuid, boolean, text) TO authenticated, service_role;

-- 3) A suspended partner takes no NEW bookings (insert, reactivation, confirmation, move-in) from anyone.
--    Existing bookings stay exactly as they are and remain readable.
CREATE OR REPLACE FUNCTION public.booking_requires_active_vendor()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status NOT IN ('pending','confirmed') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.vendor_id = OLD.vendor_id AND NEW.status = OLD.status
     AND NEW.event_date = OLD.event_date THEN
    RETURN NEW;                               -- edits to an existing live booking (notes etc.)
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendors WHERE id = NEW.vendor_id AND active) THEN
    RAISE EXCEPTION 'vendor_suspended: this partner is not accepting bookings';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER trg_booking_requires_active_vendor
  BEFORE INSERT OR UPDATE OF vendor_id, event_date, status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.booking_requires_active_vendor();

-- 4) Permanent deletion of a partner with any history is refused (bookings would otherwise CASCADE).
CREATE OR REPLACE FUNCTION public.prevent_vendor_history_delete()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.bookings        WHERE vendor_id = OLD.id)
  OR EXISTS (SELECT 1 FROM public.vendor_invoices WHERE vendor_id = OLD.id)
  OR EXISTS (SELECT 1 FROM public.payments        WHERE vendor_id = OLD.id)
  OR EXISTS (SELECT 1 FROM public.payout_requests WHERE vendor_id = OLD.id)
  OR EXISTS (SELECT 1 FROM public.reviews         WHERE vendor_id = OLD.id) THEN
    RAISE EXCEPTION 'vendor_has_history: suspend the partner instead of deleting';
  END IF;
  RETURN OLD;
END;
$function$;
CREATE TRIGGER trg_prevent_vendor_history_delete BEFORE DELETE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.prevent_vendor_history_delete();

-- 5) vendors uses column-level SELECT grants; expose suspension status (RLS still limits rows).
GRANT SELECT (suspended_at, suspension_reason) ON public.vendors TO authenticated;

-- 6) Admin attention list: live bookings of suspended partners. Nothing is auto-cancelled or
--    reassigned; admins act explicitly with the existing cancel / admin_replace_booking_vendor rules.
CREATE OR REPLACE FUNCTION public.admin_suspended_vendor_bookings()
 RETURNS TABLE(booking_id uuid, vendor_id uuid, business_name text, suspended_at timestamptz,
               customer_id uuid, event_date date, status public.booking_status, booking_section public.booking_section, total_price numeric, paid_amount numeric)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY
  SELECT b.id, v.id, v.business_name, v.suspended_at, b.customer_id, b.event_date, b.status, b.booking_section, b.total_price, b.paid_amount
    FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
   WHERE NOT v.active AND v.suspended_at IS NOT NULL AND b.status IN ('pending','confirmed')
   ORDER BY b.event_date;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_suspended_vendor_bookings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_suspended_vendor_bookings() TO authenticated, service_role;
