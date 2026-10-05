CREATE OR REPLACE FUNCTION public.refresh_booking_availability(_vendor_id uuid, _event_date date)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _cat text;
  _men_status public.availability_status;
  _women_status public.availability_status;
  _overall_status public.availability_status;
  _single_booking_id uuid;
BEGIN
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  IF _cat IN ('photography', 'cars', 'dj', 'beauty') OR NOT EXISTS (
    SELECT 1 FROM public.bookings
    WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed')
  ) THEN
    DELETE FROM public.vendor_availability
    WHERE vendor_id = _vendor_id AND date = _event_date AND booking_id IS NOT NULL;
    RETURN;
  END IF;

  IF _cat IN ('hall', 'catering', 'decor') THEN
    SELECT
      CASE WHEN bool_or(status='pending' AND COALESCE(booking_section,'both') IN ('men','both')) THEN 'pending'::public.availability_status
           WHEN bool_or(status='confirmed' AND COALESCE(booking_section,'both') IN ('men','both')) THEN 'booked'::public.availability_status END,
      CASE WHEN bool_or(status='pending' AND COALESCE(booking_section,'both') IN ('women','both')) THEN 'pending'::public.availability_status
           WHEN bool_or(status='confirmed' AND COALESCE(booking_section,'both') IN ('women','both')) THEN 'booked'::public.availability_status END
    INTO _men_status, _women_status
    FROM public.bookings
    WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed');
    _overall_status := CASE WHEN _men_status='pending' OR _women_status='pending' THEN 'pending'::public.availability_status ELSE 'booked'::public.availability_status END;
  ELSE
    SELECT CASE WHEN bool_or(status='pending') THEN 'pending'::public.availability_status ELSE 'booked'::public.availability_status END
    INTO _overall_status
    FROM public.bookings
    WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed');
  END IF;

  SELECT id INTO _single_booking_id FROM public.bookings
  WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed')
  ORDER BY created_at DESC LIMIT 1;

  INSERT INTO public.vendor_availability (vendor_id, date, status, booking_id, note, men_status, women_status)
  VALUES (_vendor_id, _event_date, _overall_status, _single_booking_id,
    CASE WHEN _overall_status='pending' THEN 'حجز بانتظار دفع العربون' ELSE 'محجوز' END,
    _men_status, _women_status)
  ON CONFLICT (vendor_id, date) DO UPDATE
  SET status = EXCLUDED.status, booking_id = EXCLUDED.booking_id, note = EXCLUDED.note,
      men_status = EXCLUDED.men_status, women_status = EXCLUDED.women_status;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_double_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
    IF NEW.start_time IS NOT NULL AND NEW.end_time IS NOT NULL THEN
      SELECT count(*) INTO _conflict
      FROM public.bookings b
      WHERE b.vendor_id = NEW.vendor_id
        AND b.event_date = NEW.event_date
        AND b.id IS DISTINCT FROM NEW.id
        AND b.status IN ('pending', 'confirmed')
        AND b.start_time IS NOT NULL AND b.end_time IS NOT NULL
        AND NEW.start_time < b.end_time
        AND b.start_time < NEW.end_time;
      IF _conflict > 0 THEN
        RAISE EXCEPTION 'booking_conflict: this time range overlaps another booking for this vendor';
      END IF;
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