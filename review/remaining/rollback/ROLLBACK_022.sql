-- Rollback candidate. Keeps every business row: new tables move to an archive schema, nothing is deleted.
-- The derived columns stay (additive, harmless) and are marked deprecated; bookings.paid_amount keeps the
-- last derived NET value. Payments resume the original additive trigger from that value onward.
CREATE SCHEMA IF NOT EXISTS archive_022;
DROP TRIGGER IF EXISTS trg_refund_recompute ON public.payment_refunds;
DROP TRIGGER IF EXISTS trg_payment_refund_guard ON public.payment_refunds;
DROP TRIGGER IF EXISTS trg_payment_status_recompute ON public.payments;
DROP TRIGGER IF EXISTS trg_track_offline_paid ON public.bookings;
ALTER TABLE IF EXISTS public.payment_refunds SET SCHEMA archive_022;
ALTER TABLE IF EXISTS public.payment_provider_events SET SCHEMA archive_022;
DROP INDEX IF EXISTS public.uq_payments_booking_reference;
CREATE OR REPLACE FUNCTION public.apply_payment_to_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_paid numeric;
BEGIN
  IF NEW.status NOT IN ('held','released') THEN RETURN NEW; END IF;
  UPDATE public.bookings SET paid_amount = COALESCE(paid_amount,0) + NEW.amount, updated_at = now()
   WHERE id = NEW.booking_id RETURNING paid_amount INTO new_paid;
  UPDATE public.vendor_invoices
     SET paid_amount = LEAST(COALESCE(new_paid,0), total),
         status = CASE WHEN COALESCE(new_paid,0) >= total - 0.5 THEN 'paid' ELSE 'deposit' END,
         paid_in_full_at = CASE WHEN COALESCE(new_paid,0) >= total - 0.5 THEN now() ELSE paid_in_full_at END,
         updated_at = now()
   WHERE booking_id = NEW.booking_id AND status <> 'cancelled';
  RETURN NEW;
END; $function$
;
CREATE OR REPLACE FUNCTION public.record_booking_payment(_booking_id uuid, _amount numeric, _method payment_method, _reference text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.bookings%ROWTYPE; s RECORD; pid uuid;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحجز غير موجود'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id AND v.user_id = auth.uid())) THEN
    RAISE EXCEPTION 'غير مصرح بتسجيل الدفعات';
  END IF;
  IF b.status <> 'confirmed' AND b.status <> 'completed' THEN
    RAISE EXCEPTION 'لا تُسجّل دفعة إلا على حجز مؤكد';
  END IF;
  IF _method = 'mock' THEN RAISE EXCEPTION 'طريقة الدفع غير مقبولة'; END IF;
  SELECT * INTO s FROM public.compute_payment_split(_amount);
  INSERT INTO public.payments (booking_id, customer_id, vendor_id, amount, vat_amount, platform_fee, vendor_net, total_charged, method, status, reference)
  VALUES (b.id, b.customer_id, b.vendor_id, _amount, s.vat, s.platform_fee, s.vendor_net, _amount, _method, 'held', _reference)
  RETURNING id INTO pid;
  RETURN pid;
END; $function$
;
CREATE OR REPLACE FUNCTION public.booking_lifecycle_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r text := public.booking_actor_role(OLD.vendor_id, OLD.customer_id);
BEGIN
  IF r = 'system' THEN RETURN NEW; END IF;
  IF r = 'none' THEN RAISE EXCEPTION 'booking_forbidden'; END IF;

  IF NOT public.booking_transition_allowed(r, OLD.status, NEW.status) THEN
    RAISE EXCEPTION 'booking_transition_denied: % cannot move % -> %', r, OLD.status, NEW.status;
  END IF;

  IF r <> 'admin' THEN
    -- ownership is never re-pointed by a customer or partner (admin replacement creates a NEW booking)
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.package_id IS DISTINCT FROM OLD.package_id
       OR NEW.platform_package_id IS DISTINCT FROM OLD.platform_package_id
       OR NEW.replaced_by_booking_id IS DISTINCT FROM OLD.replaced_by_booking_id THEN
      RAISE EXCEPTION 'booking_ownership_frozen';
    END IF;
    IF OLD.status IN ('rejected','cancelled','completed') AND NEW IS DISTINCT FROM OLD
       AND (NEW.event_date, NEW.start_time, NEW.end_time, NEW.booking_section, NEW.total_price, NEW.paid_amount)
           IS DISTINCT FROM (OLD.event_date, OLD.start_time, OLD.end_time, OLD.booking_section, OLD.total_price, OLD.paid_amount) THEN
      RAISE EXCEPTION 'booking_closed: a % booking cannot be edited', OLD.status;
    END IF;
  END IF;

  IF r = 'customer' AND (NEW.event_date, NEW.start_time, NEW.end_time, NEW.booking_section)
       IS DISTINCT FROM (OLD.event_date, OLD.start_time, OLD.end_time, OLD.booking_section) THEN
    RAISE EXCEPTION 'booking_schedule_partner_only';
  END IF;

  IF r = 'vendor' THEN
    IF NEW.total_price IS DISTINCT FROM OLD.total_price AND OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'booking_price_locked_after_confirmation';
    END IF;
    IF NEW.paid_amount < 0 OR (NEW.total_price IS NOT NULL AND NEW.paid_amount > NEW.total_price) THEN
      RAISE EXCEPTION 'booking_paid_amount_out_of_range';
    END IF;
  END IF;

  -- server-stamped closing metadata (client values are ignored)
  IF NEW.status IN ('cancelled','rejected') AND NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.cancelled_at := now(); NEW.cancelled_by := auth.uid(); NEW.cancelled_by_role := r;
  ELSIF NEW.status = OLD.status AND r <> 'admin' THEN
    NEW.cancelled_at := OLD.cancelled_at; NEW.cancelled_by := OLD.cancelled_by; NEW.cancelled_by_role := OLD.cancelled_by_role;
    IF OLD.status IN ('cancelled','rejected') THEN NEW.cancellation_reason := OLD.cancellation_reason; END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP FUNCTION IF EXISTS public.admin_booking_money(uuid);
DROP FUNCTION IF EXISTS public.ingest_payment_event(text, text, text, uuid, numeric);
DROP FUNCTION IF EXISTS public.decide_refund(uuid, public.refund_status, text, text);
DROP FUNCTION IF EXISTS public.request_refund(uuid, numeric, text, text);
DROP FUNCTION IF EXISTS public.refund_actor_ok();
DROP FUNCTION IF EXISTS public.refund_recompute();
DROP FUNCTION IF EXISTS public.payment_refund_guard();
DROP FUNCTION IF EXISTS public.recompute_booking_money(uuid);
DROP FUNCTION IF EXISTS public.track_offline_paid();
DROP FUNCTION IF EXISTS public.booking_money(uuid);
COMMENT ON COLUMN public.bookings.refunded_amount IS 'DEPRECATED (ROLLBACK_022): no longer maintained';
COMMENT ON COLUMN public.bookings.refund_pending_amount IS 'DEPRECATED (ROLLBACK_022): no longer maintained';
COMMENT ON COLUMN public.bookings.offline_paid_amount IS 'DEPRECATED (ROLLBACK_022): no longer maintained';
COMMENT ON COLUMN public.vendor_invoices.refunded_amount IS 'DEPRECATED (ROLLBACK_022): no longer maintained';
