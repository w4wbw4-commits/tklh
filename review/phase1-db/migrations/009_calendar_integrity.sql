-- Phase 1 / 009 — calendar integrity with independently bookable venue sections.
--
-- Existing model (kept): one vendor_availability row per vendor/day; for halls men_status /
-- women_status carry per-section state, both NULL = the whole day. The row a partner writes is
-- "manual"; the row the booking sync writes carries booking_id.
--
-- New (additive): the partner's own layer is remembered in manual_* columns, so a booking and a
-- partner closure/manual booking on DIFFERENT sections share the row without erasing each other.
-- The visible columns (status, men_status, women_status, note, booking_id) are always the merge:
-- booking state where a booking holds the section, the partner's state elsewhere.
-- Rules:
--   * whole-day manual hold (closure or manual booking) blocks every section;
--   * a men-only hold blocks men + whole-venue bookings, never an independent women booking (and vice-versa);
--   * a whole-venue booking conflicts with any section hold;
--   * non-hall vendors stay one indivisible day (unchanged); hourly vendors unchanged.

ALTER TABLE public.vendor_availability ADD COLUMN IF NOT EXISTS manual_status public.availability_status;
ALTER TABLE public.vendor_availability ADD COLUMN IF NOT EXISTS manual_men_status public.availability_status;
ALTER TABLE public.vendor_availability ADD COLUMN IF NOT EXISTS manual_women_status public.availability_status;
ALTER TABLE public.vendor_availability ADD COLUMN IF NOT EXISTS manual_note text;
-- backfill: every existing partner row becomes its own manual layer
UPDATE public.vendor_availability
   SET manual_status = status, manual_men_status = men_status, manual_women_status = women_status, manual_note = note
 WHERE booking_id IS NULL AND manual_status IS NULL;

-- Which sections a hold covers. Sectioned only for halls (the only dual category in prevent_double_booking).
CREATE OR REPLACE FUNCTION public.availability_covers(_cat text, _status public.availability_status,
  _men public.availability_status, _women public.availability_status, _section text)
 RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT _status IS NOT NULL AND (
    _cat IS DISTINCT FROM 'hall' OR (_men IS NULL AND _women IS NULL) OR _section = 'both'
    OR (_section = 'men' AND _men IS NOT NULL) OR (_section = 'women' AND _women IS NOT NULL))
$$;

-- Does a live booking hold any section the given hold would cover?
CREATE OR REPLACE FUNCTION public.manual_hold_conflicts_booking(_vendor_id uuid, _day date,
  _status public.availability_status, _men public.availability_status, _women public.availability_status)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT count(*)::int FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
   WHERE b.vendor_id = _vendor_id AND b.event_date = _day AND b.status IN ('pending','confirmed')
     AND ( v.category::text <> 'hall'
        OR public.availability_covers('hall', _status, _men, _women, COALESCE(b.booking_section::text,'both'))
        OR COALESCE(b.booking_section::text,'both') = 'both' AND _status IS NOT NULL )
$$;

-- 1) Guard direct writes. Sync/RPC paths run nested (trigger depth > 1) or with the local flag.
CREATE OR REPLACE FUNCTION public.guard_manual_availability()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _vid uuid; _day date; _live integer;
BEGIN
  IF pg_trigger_depth() > 1 OR current_setting('tklh.availability_sync', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  _vid := COALESCE(NEW.vendor_id, OLD.vendor_id);
  _day := COALESCE(NEW.date, OLD.date);
  PERFORM pg_advisory_xact_lock(hashtext(_vid::text), (_day - DATE '2000-01-01'));
  IF TG_OP = 'UPDATE' AND (OLD.vendor_id, OLD.date) IS DISTINCT FROM (NEW.vendor_id, NEW.date) THEN
    PERFORM pg_advisory_xact_lock(hashtext(OLD.vendor_id::text), (OLD.date - DATE '2000-01-01'));
  END IF;
  IF TG_OP IN ('UPDATE','DELETE') AND OLD.booking_id IS NOT NULL THEN
    RAISE EXCEPTION 'availability_has_booking: this day carries a booking; change sections with set_manual_availability or cancel/move the booking';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.booking_id IS NOT NULL THEN
    RAISE EXCEPTION 'availability_booking_link_forbidden: booking links are set by the system only';
  END IF;
  _live := public.manual_hold_conflicts_booking(NEW.vendor_id, NEW.date, NEW.status, NEW.men_status, NEW.women_status);
  IF _live > 0 THEN
    RAISE EXCEPTION 'availability_has_booking: % active booking(s) hold this day/section', _live;
  END IF;
  NEW.manual_status := NEW.status; NEW.manual_men_status := NEW.men_status;
  NEW.manual_women_status := NEW.women_status; NEW.manual_note := NEW.note;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_guard_manual_availability ON public.vendor_availability;
CREATE TRIGGER trg_guard_manual_availability
  BEFORE INSERT OR UPDATE OR DELETE ON public.vendor_availability
  FOR EACH ROW EXECUTE FUNCTION public.guard_manual_availability();

-- 2) Bookings respect the partner's manual layer, section-aware. Runs after
--    trg_prevent_double_booking (alphabetical), so the vendor/day lock is already held.
CREATE OR REPLACE FUNCTION public.booking_respects_manual_holds()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _cat text; _sec text;
BEGIN
  IF NEW.status NOT IN ('pending','confirmed') THEN RETURN NEW; END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  IF _cat IN ('photography','cars','dj','beauty') THEN RETURN NEW; END IF;  -- hourly: unchanged rules
  _sec := CASE WHEN _cat = 'hall' THEN COALESCE(NEW.booking_section::text,'both') ELSE 'both' END;
  IF EXISTS (SELECT 1 FROM public.vendor_availability va
              WHERE va.vendor_id = NEW.vendor_id AND va.date = NEW.event_date
                AND public.availability_covers(_cat, va.manual_status, va.manual_men_status, va.manual_women_status, _sec)) THEN
    RAISE EXCEPTION 'date_held_manually: the partner holds this date/section';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_prevent_double_booking_zz_manual_holds ON public.bookings;
CREATE TRIGGER trg_prevent_double_booking_zz_manual_holds
  BEFORE INSERT OR UPDATE OF vendor_id, event_date, booking_section, status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.booking_respects_manual_holds();

-- 3) Booking sync merges with the manual layer instead of overwriting or deleting it.
CREATE OR REPLACE FUNCTION public.refresh_booking_availability(_vendor_id uuid, _event_date date)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _cat text;
  _men public.availability_status; _women public.availability_status;
  _overall public.availability_status; _bid uuid;
  r public.vendor_availability%ROWTYPE;
  _sectioned boolean;
BEGIN
  PERFORM set_config('tklh.availability_sync', 'on', true);
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  SELECT * INTO r FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date = _event_date FOR UPDATE;

  IF _cat IN ('photography','cars','dj','beauty') OR NOT EXISTS (
    SELECT 1 FROM public.bookings WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed')
  ) THEN
    IF r.id IS NOT NULL AND r.booking_id IS NOT NULL THEN
      IF r.manual_status IS NULL THEN
        DELETE FROM public.vendor_availability WHERE id = r.id;
      ELSE   -- booking gone: the partner's own hold comes back exactly as it was
        UPDATE public.vendor_availability SET booking_id = NULL, status = r.manual_status,
               men_status = r.manual_men_status, women_status = r.manual_women_status, note = r.manual_note
         WHERE id = r.id;
      END IF;
    END IF;
    PERFORM set_config('tklh.availability_sync', 'off', true);
    RETURN;
  END IF;

  IF _cat IN ('hall','catering','decor') THEN
    SELECT
      CASE WHEN bool_or(status='pending' AND COALESCE(booking_section,'both') IN ('men','both')) THEN 'pending'::public.availability_status
           WHEN bool_or(status='confirmed' AND COALESCE(booking_section,'both') IN ('men','both')) THEN 'booked'::public.availability_status END,
      CASE WHEN bool_or(status='pending' AND COALESCE(booking_section,'both') IN ('women','both')) THEN 'pending'::public.availability_status
           WHEN bool_or(status='confirmed' AND COALESCE(booking_section,'both') IN ('women','both')) THEN 'booked'::public.availability_status END
    INTO _men, _women
    FROM public.bookings WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed');
    _overall := CASE WHEN _men='pending' OR _women='pending' THEN 'pending'::public.availability_status ELSE 'booked'::public.availability_status END;
    -- merge the partner's section holds into the free sections
    _sectioned := r.id IS NOT NULL AND r.manual_status IS NOT NULL AND (r.manual_men_status IS NOT NULL OR r.manual_women_status IS NOT NULL);
    IF _sectioned THEN
      _men := COALESCE(_men, r.manual_men_status);
      _women := COALESCE(_women, r.manual_women_status);
    END IF;
  ELSE
    SELECT CASE WHEN bool_or(status='pending') THEN 'pending'::public.availability_status ELSE 'booked'::public.availability_status END
    INTO _overall FROM public.bookings WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed');
  END IF;

  SELECT id INTO _bid FROM public.bookings
   WHERE vendor_id = _vendor_id AND event_date = _event_date AND status IN ('pending','confirmed')
   ORDER BY created_at DESC LIMIT 1;

  INSERT INTO public.vendor_availability (vendor_id, date, status, booking_id, note, men_status, women_status)
  VALUES (_vendor_id, _event_date, _overall, _bid,
          CASE WHEN _overall='pending' THEN 'حجز بانتظار دفع العربون' ELSE 'محجوز' END, _men, _women)
  ON CONFLICT (vendor_id, date) DO UPDATE
  SET status = EXCLUDED.status, booking_id = EXCLUDED.booking_id, note = EXCLUDED.note,
      men_status = EXCLUDED.men_status, women_status = EXCLUDED.women_status;   -- manual_* untouched
  PERFORM set_config('tklh.availability_sync', 'off', true);
END;
$function$;

-- 4) Partner/admin RPC to change the manual layer on any day, including a day that already
--    carries a booking in the other section. _status NULL clears the partner's hold.
CREATE OR REPLACE FUNCTION public.set_manual_availability(_vendor_id uuid, _date date,
  _status public.availability_status, _men public.availability_status DEFAULT NULL,
  _women public.availability_status DEFAULT NULL, _note text DEFAULT NULL)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.vendor_availability%ROWTYPE; _live integer; _id uuid; _cat text;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors WHERE id = _vendor_id AND user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  IF _cat IS DISTINCT FROM 'hall' AND (_men IS NOT NULL OR _women IS NOT NULL) THEN
    RAISE EXCEPTION 'sections_not_supported: only venues have men/women sections';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_vendor_id::text), (_date - DATE '2000-01-01'));
  _live := public.manual_hold_conflicts_booking(_vendor_id, _date, _status, _men, _women);
  IF _live > 0 THEN
    RAISE EXCEPTION 'availability_has_booking: % active booking(s) hold this day/section', _live;
  END IF;
  PERFORM set_config('tklh.availability_sync', 'on', true);
  SELECT * INTO r FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date = _date FOR UPDATE;
  IF r.id IS NULL THEN
    IF _status IS NOT NULL THEN
      INSERT INTO public.vendor_availability(vendor_id, date, status, men_status, women_status, note,
             manual_status, manual_men_status, manual_women_status, manual_note)
      VALUES (_vendor_id, _date, _status, _men, _women, _note, _status, _men, _women, _note) RETURNING id INTO _id;
    END IF;
  ELSIF r.booking_id IS NULL AND _status IS NULL THEN
    DELETE FROM public.vendor_availability WHERE id = r.id;
  ELSE
    UPDATE public.vendor_availability SET manual_status = _status, manual_men_status = _men,
           manual_women_status = _women, manual_note = _note,
           status = CASE WHEN booking_id IS NULL THEN _status ELSE status END,
           men_status = CASE WHEN booking_id IS NULL THEN _men ELSE men_status END,
           women_status = CASE WHEN booking_id IS NULL THEN _women ELSE women_status END,
           note = CASE WHEN booking_id IS NULL THEN _note ELSE note END
     WHERE id = r.id RETURNING id INTO _id;
    IF r.booking_id IS NOT NULL THEN
      PERFORM public.refresh_booking_availability(_vendor_id, _date);  -- re-merge visible state
    END IF;
  END IF;
  PERFORM set_config('tklh.availability_sync', 'off', true);
  INSERT INTO public.partner_activity_log(vendor_id, actor_id, action, details)
  VALUES (_vendor_id, auth.uid(), 'manual_availability_set',
          jsonb_build_object('date', _date, 'status', _status, 'men', _men, 'women', _women));
  RETURN _id;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_manual_availability(uuid, date, public.availability_status, public.availability_status, public.availability_status, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_manual_availability(uuid, date, public.availability_status, public.availability_status, public.availability_status, text) TO authenticated, service_role;
GRANT SELECT (manual_status, manual_men_status, manual_women_status, manual_note) ON public.vendor_availability TO authenticated;
