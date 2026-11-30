CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  ) AND (
    _user_id = auth.uid()
    OR current_user NOT IN ('anon','authenticated')
    OR EXISTS (SELECT 1 FROM public.user_roles a WHERE a.user_id = auth.uid() AND a.role = 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_booking_actor_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
  END IF;
  RETURN NEW;
END; $$;

DROP POLICY IF EXISTS "Anyone can submit a package request" ON public.package_requests;
CREATE POLICY "Anyone can submit a valid package request" ON public.package_requests
FOR INSERT TO anon, authenticated
WITH CHECK (
  length(btrim(name)) BETWEEN 1 AND 120
  AND phone ~ '^\+?[0-9]{8,15}$'
  AND length(ticket) BETWEEN 1 AND 64
  AND length(tier) BETWEEN 1 AND 40
  AND men >= 0 AND women >= 0 AND men + women <= 100000
  AND total >= 0
  AND event_date >= current_date - 1
);

DROP POLICY IF EXISTS "Anyone can register interest" ON public.planner_interest;
CREATE POLICY "Anyone can register valid interest" ON public.planner_interest
FOR INSERT TO anon, authenticated
WITH CHECK (
  length(btrim(full_name)) BETWEEN 1 AND 120
  AND phone ~ '^\+?[0-9]{8,15}$'
  AND status = 'new'
  AND admin_notes IS NULL
  AND contacted_at IS NULL
  AND pg_column_size(details) < 20000
);

DROP POLICY IF EXISTS "Anyone can upload vision refs" ON storage.objects;
CREATE POLICY "Anyone can upload new vision refs" ON storage.objects
FOR INSERT TO anon, authenticated
WITH CHECK (
  bucket_id = 'vision-refs'
  AND name ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-fA-F-]{36}\.[A-Za-z0-9]{1,5}$'
  AND (owner_id IS NULL OR owner_id = (select auth.uid()::text))
);