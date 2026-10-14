-- P0: customers can no longer write payment records directly
DROP POLICY IF EXISTS "Customers can create own payments" ON public.payments;
REVOKE INSERT ON public.payments FROM anon, authenticated;

-- Only real (held/released) payments move money onto a booking/invoice
CREATE OR REPLACE FUNCTION public.apply_payment_to_booking()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
END; $function$;

-- Trusted server path: admin or the booking's own vendor records a received payment.
-- Amounts and split are computed on the server, never taken from the browser.
CREATE OR REPLACE FUNCTION public.record_booking_payment(_booking_id uuid, _amount numeric, _method payment_method, _reference text DEFAULT NULL)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
END; $function$;
REVOKE ALL ON FUNCTION public.record_booking_payment(uuid, numeric, payment_method, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_booking_payment(uuid, numeric, payment_method, text) TO authenticated;

-- P0: customer-created bookings always start pending with a sane server-checked price
CREATE OR REPLACE FUNCTION public.enforce_booking_insert_rules()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE floor_price numeric; pkg_price numeric;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(),'admin')
     OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.user_id = auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF auth.uid() <> NEW.customer_id THEN RAISE EXCEPTION 'غير مصرح'; END IF;

  NEW.status := 'pending';
  NEW.paid_amount := 0;
  NEW.attendance_confirmed_at := NULL; NEW.attendance_confirmed_by := NULL;
  NEW.cancelled_at := NULL; NEW.cancelled_by := NULL; NEW.cancelled_by_role := NULL; NEW.cancellation_reason := NULL;
  NEW.replaced_by_booking_id := NULL;

  IF NOT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.active AND v.approval_status='approved') THEN
    RAISE EXCEPTION 'المزود غير متاح للحجز';
  END IF;

  IF NEW.package_id IS NOT NULL THEN
    SELECT price INTO pkg_price FROM public.packages
     WHERE id = NEW.package_id AND vendor_id = NEW.vendor_id AND active AND approval_status='approved';
    IF pkg_price IS NULL THEN RAISE EXCEPTION 'الباقة غير متاحة'; END IF;
  END IF;

  SELECT LEAST(
      NULLIF(v.weekday_price,0), NULLIF(v.weekend_price,0),
      NULLIF(v.men_weekday_price,0), NULLIF(v.women_weekday_price,0),
      (SELECT min(p.price) FROM public.packages p WHERE p.vendor_id=v.id AND p.active AND p.approval_status='approved' AND p.price>0),
      (SELECT min(r.offer_price) FROM public.vendor_pricing_rules r WHERE r.vendor_id=v.id AND r.active AND r.offer_price>0))
    INTO floor_price FROM public.vendors v WHERE v.id = NEW.vendor_id;

  IF NEW.platform_package_id IS NOT NULL THEN
    -- package slots are shares of the published platform package price
    IF NEW.total_price IS NULL OR NEW.total_price <= 0 OR NEW.total_price >
       (SELECT price FROM public.platform_packages WHERE id = NEW.platform_package_id AND published) THEN
      RAISE EXCEPTION 'سعر الحجز غير صحيح';
    END IF;
  ELSIF NEW.total_price IS NULL OR NEW.total_price <= 0
     OR (floor_price IS NOT NULL AND NEW.total_price < floor_price - 0.5) THEN
    RAISE EXCEPTION 'سعر الحجز غير صحيح';
  END IF;
  RETURN NEW;
END; $function$;

DROP TRIGGER IF EXISTS trg_enforce_booking_insert_rules ON public.bookings;
CREATE TRIGGER trg_enforce_booking_insert_rules BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_insert_rules();