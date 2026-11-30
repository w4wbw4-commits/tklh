-- 1) Packages: approval fields are admin-only
CREATE OR REPLACE FUNCTION public.protect_package_approval_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.approval_status := 'pending_approval';
    NEW.rejection_reason := NULL;
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
  ELSE
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
       AND NOT (OLD.approval_status = 'rejected' AND NEW.approval_status = 'pending_approval') THEN
      NEW.approval_status := OLD.approval_status;
    END IF;
    NEW.reviewed_at := OLD.reviewed_at;
    NEW.reviewed_by := OLD.reviewed_by;
    IF NEW.approval_status <> 'pending_approval' THEN
      NEW.rejection_reason := OLD.rejection_reason;
    END IF;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_00_protect_package_approval ON public.packages;
CREATE TRIGGER trg_00_protect_package_approval
  BEFORE INSERT OR UPDATE ON public.packages
  FOR EACH ROW EXECUTE FUNCTION public.protect_package_approval_fields();

-- 2) Vendors: self-created profiles always start pending and unverified
CREATE OR REPLACE FUNCTION public.protect_vendor_insert_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  NEW.approval_status := 'pending_approval';
  NEW.verified := false;
  NEW.reviewed_at := NULL;
  NEW.reviewed_by := NULL;
  NEW.rejection_reason := NULL;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_00_protect_vendor_insert ON public.vendors;
CREATE TRIGGER trg_00_protect_vendor_insert
  BEFORE INSERT ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_insert_fields();

-- 3) Bookings insert: no vendor bypass; a partner cannot book their own service
CREATE OR REPLACE FUNCTION public.enforce_booking_insert_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE floor_price numeric; pkg_price numeric;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(),'admin') THEN
    RETURN NEW;
  END IF;
  IF auth.uid() <> NEW.customer_id THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  IF EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'لا يمكن للمزود حجز خدمته بنفسه';
  END IF;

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

-- 4) Bookings update: partners cannot change customer/price; paid amount bounded
CREATE OR REPLACE FUNCTION public.enforce_booking_actor_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  is_vendor boolean;
  is_admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT public.has_role(auth.uid(), 'admin') INTO is_admin;
  IF is_admin THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = OLD.vendor_id AND v.user_id = auth.uid())
    INTO is_vendor;

  IF is_vendor THEN
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id THEN
      RAISE EXCEPTION 'لا يمكن للمزود تغيير العميل أو المزود في الحجز';
    END IF;
    IF NEW.total_price IS DISTINCT FROM OLD.total_price THEN
      RAISE EXCEPTION 'لا يمكن للمزود تعديل قيمة الحجز';
    END IF;
    IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount
       AND (NEW.paid_amount < 0 OR NEW.paid_amount > COALESCE(NEW.total_price, 0)) THEN
      RAISE EXCEPTION 'المبلغ المدفوع يجب أن يكون بين صفر وقيمة الحجز';
    END IF;
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.customer_id THEN
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id THEN
      RAISE EXCEPTION 'غير مصرح';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status NOT IN ('cancelled') THEN
      RAISE EXCEPTION 'لا يمكن للعميل تغيير حالة الحجز — التأكيد من المزود أو الإدارة فقط';
    END IF;
    IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
      RAISE EXCEPTION 'المبلغ المدفوع يُسجَّل من خطوة الدفع فقط';
    END IF;
    IF NEW.total_price IS DISTINCT FROM OLD.total_price THEN
      RAISE EXCEPTION 'لا يمكن للعميل تعديل قيمة الحجز';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5) Recorded payments: positive and never above remaining balance
CREATE OR REPLACE FUNCTION public.record_booking_payment(_booking_id uuid, _amount numeric, _method payment_method, _reference text DEFAULT NULL::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE b public.bookings%ROWTYPE; s RECORD; pid uuid; already numeric;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحجز غير موجود'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id AND v.user_id = auth.uid())) THEN
    RAISE EXCEPTION 'غير مصرح بتسجيل الدفعات';
  END IF;
  IF b.status <> 'confirmed' AND b.status <> 'completed' THEN
    RAISE EXCEPTION 'لا تُسجّل دفعة إلا على حجز مؤكد';
  END IF;
  IF _method = 'mock' THEN RAISE EXCEPTION 'طريقة الدفع غير مقبولة'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'المبلغ غير صحيح'; END IF;
  SELECT COALESCE(sum(amount),0) INTO already FROM public.payments
   WHERE booking_id = b.id AND status IN ('held','released');
  IF already + _amount > COALESCE(b.total_price,0) + 0.01 THEN
    RAISE EXCEPTION 'المبلغ يتجاوز المتبقي على الحجز';
  END IF;
  IF _reference IS NOT NULL THEN _reference := left(_reference, 200); END IF;
  SELECT * INTO s FROM public.compute_payment_split(_amount);
  INSERT INTO public.payments (booking_id, customer_id, vendor_id, amount, vat_amount, platform_fee, vendor_net, total_charged, method, status, reference)
  VALUES (b.id, b.customer_id, b.vendor_id, _amount, s.vat, s.platform_fee, s.vendor_net, _amount, _method, 'held', _reference)
  RETURNING id INTO pid;
  RETURN pid;
END; $function$;

-- 6) Partner invoices: bounded paid amount; platform-booking invoices cannot exceed booking's paid total
CREATE OR REPLACE FUNCTION public.protect_vendor_invoice_amounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE booking_paid numeric;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.paid_amount,0) < 0 OR COALESCE(NEW.paid_amount,0) > COALESCE(NEW.total,0) + 0.01 THEN
    RAISE EXCEPTION 'المبلغ المدفوع يجب أن يكون بين صفر وإجمالي الفاتورة';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.vendor_id IS DISTINCT FROM OLD.vendor_id OR NEW.booking_id IS DISTINCT FROM OLD.booking_id THEN
      RAISE EXCEPTION 'لا يمكن تغيير ارتباط الفاتورة';
    END IF;
    IF OLD.booking_id IS NOT NULL AND NEW.total IS DISTINCT FROM OLD.total THEN
      RAISE EXCEPTION 'لا يمكن تعديل إجمالي فاتورة حجز المنصة';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_00_protect_vendor_invoice_amounts ON public.vendor_invoices;
CREATE TRIGGER trg_00_protect_vendor_invoice_amounts
  BEFORE INSERT OR UPDATE ON public.vendor_invoices
  FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_invoice_amounts();

-- 7) Reports: no instant hiding; admins moderate
CREATE OR REPLACE FUNCTION public.handle_new_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body)
  SELECT ur.user_id, 'general', 'بلاغ جديد بانتظار المراجعة',
         'تم تقديم بلاغ جديد على ' || (CASE WHEN NEW.target_type = 'review' THEN 'تقييم' ELSE 'رد' END)
  FROM public.user_roles ur
  WHERE ur.role = 'admin';
  RETURN NEW;
END;
$function$;

-- Report must name an existing target, and only once per reporter
CREATE OR REPLACE FUNCTION public.validate_content_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  NEW.status := 'pending'; NEW.resolved_by := NULL; NEW.resolved_at := NULL;
  IF NEW.details IS NOT NULL THEN NEW.details := left(NEW.details, 1000); END IF;
  IF NEW.target_type = 'review' AND NOT EXISTS (SELECT 1 FROM public.reviews WHERE id = NEW.target_id) THEN
    RAISE EXCEPTION 'العنصر غير موجود';
  ELSIF NEW.target_type = 'reply' AND NOT EXISTS (SELECT 1 FROM public.review_replies WHERE id = NEW.target_id) THEN
    RAISE EXCEPTION 'العنصر غير موجود';
  END IF;
  IF EXISTS (SELECT 1 FROM public.content_reports WHERE reporter_id = NEW.reporter_id AND target_id = NEW.target_id AND status = 'pending') THEN
    RAISE EXCEPTION 'تم الإبلاغ عن هذا العنصر مسبقًا';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_00_validate_content_report ON public.content_reports;
CREATE TRIGGER trg_00_validate_content_report
  BEFORE INSERT ON public.content_reports
  FOR EACH ROW EXECUTE FUNCTION public.validate_content_report();

REVOKE EXECUTE ON FUNCTION public.protect_package_approval_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_vendor_insert_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_vendor_invoice_amounts() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_content_report() FROM PUBLIC, anon, authenticated;