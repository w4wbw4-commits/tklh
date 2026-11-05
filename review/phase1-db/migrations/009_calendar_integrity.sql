-- Phase 1 / 009 — calendar integrity. A manual calendar action can never hide, overwrite or
-- cancel a booking, and booking-driven sync can never overwrite a manual hold.
-- Rows written by the booking sync run inside a bookings trigger (pg_trigger_depth() > 1);
-- rows written directly by a partner/admin run at depth 1 and are "manual".

-- 1) Guard every direct write to vendor_availability.
CREATE OR REPLACE FUNCTION public.guard_manual_availability()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _vid uuid; _day date; _cat text; _live integer;
BEGIN
  IF pg_trigger_depth() > 1 THEN            -- booking sync path (refresh_booking_availability)
    RETURN COALESCE(NEW, OLD);
  END IF;

  _vid := COALESCE(NEW.vendor_id, OLD.vendor_id);
  _day := COALESCE(NEW.date, OLD.date);
  -- Same lock as prevent_double_booking: manual actions and bookings on one vendor/day serialize.
  PERFORM pg_advisory_xact_lock(hashtext(_vid::text), (_day - DATE '2000-01-01'));
  IF TG_OP = 'UPDATE' AND (OLD.vendor_id, OLD.date) IS DISTINCT FROM (NEW.vendor_id, NEW.date) THEN
    PERFORM pg_advisory_xact_lock(hashtext(OLD.vendor_id::text), (OLD.date - DATE '2000-01-01'));
  END IF;

  -- A booking-linked row is owned by the booking: never edited or deleted by hand.
  IF TG_OP IN ('UPDATE','DELETE') AND OLD.booking_id IS NOT NULL THEN
    RAISE EXCEPTION 'availability_has_booking: this day carries a booking; cancel or move the booking instead';
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    IF NEW.booking_id IS NOT NULL THEN
      RAISE EXCEPTION 'availability_booking_link_forbidden: booking links are set by the system only';
    END IF;
    SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
    SELECT count(*) INTO _live FROM public.bookings b
     WHERE b.vendor_id = NEW.vendor_id AND b.event_date = NEW.date AND b.status IN ('pending','confirmed');
    IF _live > 0 THEN
      RAISE EXCEPTION 'availability_has_booking: % active booking(s) on this day; it cannot be blocked', _live;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;
CREATE TRIGGER trg_guard_manual_availability
  BEFORE INSERT OR UPDATE OR DELETE ON public.vendor_availability
  FOR EACH ROW EXECUTE FUNCTION public.guard_manual_availability();

-- 2) Bookings must also respect manual holds of any status (not only 'blocked'), section-aware.
--    Fires after trg_prevent_double_booking (alphabetical), so the vendor/day lock is already held.
CREATE OR REPLACE FUNCTION public.booking_respects_manual_holds()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _cat text; _sec text; _held integer;
BEGIN
  IF NEW.status NOT IN ('pending','confirmed') THEN RETURN NEW; END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  IF _cat IN ('photography','cars','dj','beauty') THEN RETURN NEW; END IF;  -- hourly: only full-day 'blocked' (already enforced)
  _sec := CASE WHEN _cat = 'hall' THEN COALESCE(NEW.booking_section::text,'both') ELSE 'both' END;
  SELECT count(*) INTO _held FROM public.vendor_availability va
   WHERE va.vendor_id = NEW.vendor_id AND va.date = NEW.event_date AND va.booking_id IS NULL
     AND ( (va.men_status IS NULL AND va.women_status IS NULL)
        OR (_sec IN ('men','both')   AND va.men_status   IS NOT NULL)
        OR (_sec IN ('women','both') AND va.women_status IS NOT NULL) );
  IF _held > 0 THEN
    RAISE EXCEPTION 'date_held_manually: the partner holds this date/section manually';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER trg_prevent_double_booking_zz_manual_holds
  BEFORE INSERT OR UPDATE OF vendor_id, event_date, booking_section, status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.booking_respects_manual_holds();

-- 3) Defense in depth: the booking sync never overwrites a manual row.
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
      men_status = EXCLUDED.men_status, women_status = EXCLUDED.women_status
  WHERE public.vendor_availability.booking_id IS NOT NULL;   -- Phase 1: manual rows are never overwritten
END;
$function$;
