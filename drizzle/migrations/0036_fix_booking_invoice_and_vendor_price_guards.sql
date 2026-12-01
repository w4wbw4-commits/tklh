CREATE OR REPLACE FUNCTION public.protect_vendor_invoice_amounts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  -- Writes made by the system's own triggers (a booking being confirmed or
  -- cancelled issues or cancels its invoice) are not direct user edits.
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.paid_amount,0) < 0 OR COALESCE(NEW.paid_amount,0) > COALESCE(NEW.total,0) + 0.01 THEN
    RAISE EXCEPTION 'المبلغ المدفوع يجب أن يكون بين صفر وإجمالي الفاتورة';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.source IS DISTINCT FROM 'manual' THEN
      RAISE EXCEPTION 'لا يمكن إنشاء فاتورة منصة يدويًا';
    END IF;
  ELSE
    IF NEW.vendor_id IS DISTINCT FROM OLD.vendor_id OR NEW.booking_id IS DISTINCT FROM OLD.booking_id
       OR NEW.source IS DISTINCT FROM OLD.source THEN
      RAISE EXCEPTION 'لا يمكن تغيير ارتباط الفاتورة';
    END IF;
    IF OLD.booking_id IS NOT NULL AND NEW.total IS DISTINCT FROM OLD.total THEN
      RAISE EXCEPTION 'لا يمكن تعديل إجمالي فاتورة حجز المنصة';
    END IF;
    IF OLD.source IS DISTINCT FROM 'manual' AND (
         NEW.status IS DISTINCT FROM OLD.status
         OR NEW.paid_amount IS DISTINCT FROM OLD.paid_amount
         OR NEW.paid_in_full_at IS DISTINCT FROM OLD.paid_in_full_at) THEN
      RAISE EXCEPTION 'حالة دفع فاتورة المنصة تُحدَّث من المدفوعات المؤكدة فقط';
    END IF;
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.validate_vendor_week_prices()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Only a change to the prices (or the category they depend on) is checked,
  -- so approving, rejecting or hiding a partner never fails on old prices.
  IF TG_OP = 'UPDATE'
     AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.weekday_price IS NOT DISTINCT FROM OLD.weekday_price
     AND NEW.weekend_price IS NOT DISTINCT FROM OLD.weekend_price
     AND NEW.men_weekday_price IS NOT DISTINCT FROM OLD.men_weekday_price
     AND NEW.men_weekend_price IS NOT DISTINCT FROM OLD.men_weekend_price
     AND NEW.women_weekday_price IS NOT DISTINCT FROM OLD.women_weekday_price
     AND NEW.women_weekend_price IS NOT DISTINCT FROM OLD.women_weekend_price THEN
    RETURN NEW;
  END IF;
  -- An admin creating the partner record (approval or manual add) may leave
  -- prices for the partner to complete from the pricing page.
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN NEW;
  END IF;

  IF NEW.weekday_price IS NULL OR NEW.weekday_price <= 0 OR NEW.weekday_price::text = 'NaN' THEN
    RAISE EXCEPTION 'سعر وسط الأسبوع مطلوب ويجب أن يكون أكبر من صفر';
  END IF;

  IF NEW.weekend_price IS NULL OR NEW.weekend_price <= 0 OR NEW.weekend_price::text = 'NaN' THEN
    RAISE EXCEPTION 'سعر نهاية الأسبوع مطلوب ويجب أن يكون أكبر من صفر';
  END IF;

  IF NEW.category = 'hall' THEN
    IF NEW.men_weekday_price IS NULL OR NEW.men_weekday_price <= 0 OR NEW.men_weekday_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر وسط الأسبوع لقسم الرجال مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.men_weekend_price IS NULL OR NEW.men_weekend_price <= 0 OR NEW.men_weekend_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر نهاية الأسبوع لقسم الرجال مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.women_weekday_price IS NULL OR NEW.women_weekday_price <= 0 OR NEW.women_weekday_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر وسط الأسبوع لقسم النساء مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.women_weekend_price IS NULL OR NEW.women_weekend_price <= 0 OR NEW.women_weekend_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر نهاية الأسبوع لقسم النساء مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_double_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _cat text;
  _hourly boolean;
  _is_dual boolean;
  _new_sec text;
  _conflict integer;
  _blocked integer;
BEGIN
  IF NEW.status NOT IN ('pending', 'confirmed') THEN
    RETURN NEW;
  END IF;

  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  _hourly := _cat IN ('photography', 'cars', 'dj', 'beauty');

  IF _hourly THEN
    -- A booking without a set time holds the whole day; timed bookings only
    -- clash when their ranges overlap.
    SELECT count(*) INTO _conflict
    FROM public.bookings b
    WHERE b.vendor_id = NEW.vendor_id
      AND b.event_date = NEW.event_date
      AND b.id IS DISTINCT FROM NEW.id
      AND b.status IN ('pending', 'confirmed')
      AND (
        NEW.start_time IS NULL OR NEW.end_time IS NULL
        OR b.start_time IS NULL OR b.end_time IS NULL
        OR (NEW.start_time < b.end_time AND b.start_time < NEW.end_time)
      );
    IF _conflict > 0 THEN
      RAISE EXCEPTION 'booking_conflict: this time range overlaps another booking for this vendor';
    END IF;

    SELECT count(*) INTO _blocked
    FROM public.vendor_availability va
    WHERE va.vendor_id = NEW.vendor_id
      AND va.date = NEW.event_date
      AND va.booking_id IS NULL
      AND va.status = 'blocked'
      AND va.men_status IS NULL
      AND va.women_status IS NULL;
    IF _blocked > 0 THEN
      RAISE EXCEPTION 'date_blocked: the vendor blocked this date';
    END IF;
    RETURN NEW;
  END IF;

  _is_dual := _cat = 'hall';
  IF COALESCE(_is_dual, false) THEN
    _new_sec := COALESCE(NEW.booking_section::text, 'both');
  ELSE
    _new_sec := 'both';
  END IF;

  SELECT count(*) INTO _conflict
  FROM public.bookings b
  WHERE b.vendor_id = NEW.vendor_id
    AND b.event_date = NEW.event_date
    AND b.id IS DISTINCT FROM NEW.id
    AND b.status IN ('pending', 'confirmed')
    AND (
      NOT COALESCE(_is_dual, false)
      OR _new_sec = 'both'
      OR COALESCE(b.booking_section::text, 'both') = 'both'
      OR COALESCE(b.booking_section::text, 'both') = _new_sec
    );
  IF _conflict > 0 THEN
    RAISE EXCEPTION 'booking_conflict: this date/section is already held for this vendor';
  END IF;

  SELECT count(*) INTO _blocked
  FROM public.vendor_availability va
  WHERE va.vendor_id = NEW.vendor_id
    AND va.date = NEW.event_date
    AND va.booking_id IS NULL
    AND (
      (va.men_status IS NULL AND va.women_status IS NULL AND va.status = 'blocked')
      OR (_new_sec IN ('men', 'both') AND va.men_status = 'blocked')
      OR (_new_sec IN ('women', 'both') AND va.women_status = 'blocked')
    );
  IF _blocked > 0 THEN
    RAISE EXCEPTION 'date_blocked: the vendor blocked this date/section';
  END IF;
  RETURN NEW;
END;
$function$;