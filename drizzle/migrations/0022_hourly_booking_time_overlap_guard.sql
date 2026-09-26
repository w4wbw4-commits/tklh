-- Hourly trades (photography, cars, DJ) take several sessions per day. The
-- day-level / section-level guard only applies to hall, catering and decor.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS start_time time without time zone,
  ADD COLUMN IF NOT EXISTS end_time time without time zone;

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
  _hourly := _cat IN ('photography', 'cars', 'dj');

  IF _hourly THEN
    -- Several sessions a day are allowed; only overlapping time ranges clash.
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

    -- Only a full-day manual block stops an hourly booking.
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

REVOKE ALL ON FUNCTION public.prevent_double_booking() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_double_booking ON public.bookings;
CREATE TRIGGER trg_prevent_double_booking
BEFORE INSERT OR UPDATE OF vendor_id, event_date, booking_section, status, start_time, end_time ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.prevent_double_booking();