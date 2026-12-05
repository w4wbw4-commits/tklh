CREATE OR REPLACE FUNCTION public.get_vendor_reviews(_vendor_id uuid)
 RETURNS TABLE(id uuid, vendor_id uuid, rating integer, communication integer, punctuality integer, quality integer, comment text, created_at timestamp with time zone, reviewer_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.id, r.vendor_id, r.rating, r.communication, r.punctuality, r.quality,
         r.comment, r.created_at,
         COALESCE(p.display_name, '—') AS reviewer_name
  FROM public.reviews r
  LEFT JOIN public.profiles p ON p.user_id = r.customer_id
  WHERE r.vendor_id = _vendor_id
    AND (
      (NOT r.flagged AND EXISTS (
        SELECT 1 FROM public.vendors v
        WHERE v.id = r.vendor_id AND v.active AND v.approval_status = 'approved'
          AND (v.hidden = false OR (v.hidden_until IS NOT NULL AND v.hidden_until <= now()))))
      OR r.customer_id = (SELECT auth.uid())
      OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = r.vendor_id AND v.user_id = (SELECT auth.uid()))
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    )
  ORDER BY r.created_at DESC;
$function$;

CREATE OR REPLACE FUNCTION public.get_vendor_review_replies(_vendor_id uuid)
 RETURNS TABLE(id uuid, review_id uuid, vendor_id uuid, body text, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT rr.id, rr.review_id, rr.vendor_id, rr.body, rr.created_at, rr.updated_at
  FROM public.review_replies rr
  JOIN public.reviews r ON r.id = rr.review_id
  WHERE rr.vendor_id = _vendor_id
    AND (
      (NOT rr.flagged AND NOT r.flagged AND EXISTS (
        SELECT 1 FROM public.vendors v
        WHERE v.id = rr.vendor_id AND v.active AND v.approval_status = 'approved'
          AND (v.hidden = false OR (v.hidden_until IS NOT NULL AND v.hidden_until <= now()))))
      OR rr.vendor_user_id = (SELECT auth.uid())
      OR r.customer_id = (SELECT auth.uid())
      OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = rr.vendor_id AND v.user_id = (SELECT auth.uid()))
      OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    );
$function$;

CREATE OR REPLACE FUNCTION public.enforce_booking_insert_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    -- A vendor package is booked at its listed price, never below it.
    IF NEW.total_price IS NULL OR NEW.total_price < pkg_price - 0.5 THEN
      RAISE EXCEPTION 'سعر الحجز غير صحيح';
    END IF;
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

CREATE OR REPLACE FUNCTION public.enforce_booking_actor_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE is_vendor boolean; is_admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  SELECT public.has_role(auth.uid(), 'admin') INTO is_admin;
  IF is_admin THEN RETURN NEW; END IF;
  -- paid_amount only changes through confirmed payments (trigger runs as owner, depth > 1)
  IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount AND pg_trigger_depth() <= 1 THEN
    RAISE EXCEPTION 'المبلغ المدفوع يُسجَّل من المدفوعات المؤكدة فقط';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = OLD.vendor_id AND v.user_id = auth.uid()) INTO is_vendor;
  IF is_vendor THEN
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id THEN
      RAISE EXCEPTION 'لا يمكن للمزود تغيير العميل أو المزود في الحجز';
    END IF;
    IF NEW.total_price IS DISTINCT FROM OLD.total_price THEN
      RAISE EXCEPTION 'لا يمكن للمزود تعديل قيمة الحجز';
    END IF;
    RETURN NEW;
  END IF;
  IF auth.uid() = OLD.customer_id THEN
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id THEN
      RAISE EXCEPTION 'غير مصرح';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('cancelled') THEN
      RAISE EXCEPTION 'لا يمكن للعميل تغيير حالة الحجز — التأكيد من المزود أو الإدارة فقط';
    END IF;
    IF NEW.total_price IS DISTINCT FROM OLD.total_price THEN
      RAISE EXCEPTION 'لا يمكن للعميل تعديل قيمة الحجز';
    END IF;
    -- The package a booking was priced against cannot be swapped afterwards.
    IF NEW.package_id IS DISTINCT FROM OLD.package_id
       OR NEW.platform_package_id IS DISTINCT FROM OLD.platform_package_id THEN
      RAISE EXCEPTION 'لا يمكن للعميل تغيير باقة الحجز';
    END IF;
  END IF;
  RETURN NEW;
END; $function$;