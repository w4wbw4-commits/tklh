-- Phase 1 / 012 — manual booking integrity (depends on 009). Additive; no row is deleted.
--  * hourly trades (photography, cars, dj, beauty): the partner's manual time slots are stored in
--    vendor_availability.manual_slots and enforced against online bookings in both directions;
--    a partial-day manual booking no longer hides the whole day.
--  * cancel_manual_booking(): removes ONE manual reservation (one venue section or one hourly slot)
--    and keeps the other section, closures, online bookings and invoice history.
--  * availability_for_dates_v2(): what customer search reads — adds category, whole-day flag and
--    busy time windows (no ids, no names, no prices).
-- Existing behaviour kept: untimed hourly bookings are not compared with time slots (same rule the
-- platform already applies between two online hourly bookings); whole-day holds still block them.

ALTER TABLE public.vendor_availability ADD COLUMN IF NOT EXISTS manual_slots jsonb;
COMMENT ON COLUMN public.vendor_availability.manual_slots IS
  'Hourly trades only: [{"from":"HH:MM","to":"HH:MM"}] of the partner''s manual bookings. NULL/empty with a manual_status = whole day.';

CREATE OR REPLACE FUNCTION public.try_jsonb(_t text) RETURNS jsonb
 LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN RETURN _t::jsonb; EXCEPTION WHEN others THEN RETURN NULL; END $$;

-- Normalised slots from the partner calendar's JSON note (slots[], or a single event_time/end_time).
-- A slot without an end time runs to the end of the day (same rule the partner calendar uses).
CREATE OR REPLACE FUNCTION public.manual_slots_from_note(_note text) RETURNS jsonb
 LANGUAGE sql IMMUTABLE AS $$
  WITH j AS (SELECT public.try_jsonb(_note) AS m),
  raw AS (
    SELECT s->>'from' AS f, NULLIF(s->>'to','') AS t FROM j, jsonb_array_elements(
      CASE WHEN jsonb_typeof(j.m->'slots') = 'array' AND jsonb_array_length(j.m->'slots') > 0 THEN j.m->'slots'
           WHEN j.m->>'kind' = 'manual' AND COALESCE(j.m->>'event_time','') <> '' AND COALESCE(j.m->>'end_time','') <> '' THEN jsonb_build_array(jsonb_build_object('from', j.m->>'event_time', 'to', j.m->>'end_time'))
           ELSE '[]'::jsonb END) s
  )
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE
    jsonb_agg(jsonb_build_object('from', to_char(f::time,'HH24:MI'), 'to', to_char(COALESCE(t::time, '23:59'::time),'HH24:MI')) ORDER BY f) END
  FROM raw WHERE f ~ '^\d{1,2}:\d{2}'
$$;

CREATE OR REPLACE FUNCTION public.is_hourly_category(_cat text) RETURNS boolean
 LANGUAGE sql IMMUTABLE AS $$ SELECT _cat IN ('photography','cars','dj','beauty') $$;

-- Do any of the given slots overlap [_s,_e)?
CREATE OR REPLACE FUNCTION public.slots_overlap(_slots jsonb, _s time, _e time) RETURNS boolean
 LANGUAGE sql IMMUTABLE AS $$
  SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(_slots,'[]'::jsonb)) x
                  WHERE _s < (x->>'to')::time AND (x->>'from')::time < _e)
$$;

-- backfill hourly manual rows (rows without a booking link; 009 already copied manual_status)
UPDATE public.vendor_availability va SET manual_slots = public.manual_slots_from_note(va.manual_note)
  FROM public.vendors v
 WHERE v.id = va.vendor_id AND public.is_hourly_category(v.category::text)
   AND va.manual_status IS NOT NULL AND va.manual_status <> 'blocked' AND va.manual_slots IS NULL;

-- Hourly-aware conflict count for a manual hold (venues/day trades: unchanged 009 rule).
CREATE OR REPLACE FUNCTION public.manual_hold_conflicts_booking_v2(_vendor_id uuid, _day date,
  _status public.availability_status, _men public.availability_status, _women public.availability_status, _slots jsonb)
 RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _cat text;
BEGIN
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  IF NOT public.is_hourly_category(_cat) OR _status IS NULL OR _status = 'blocked'
     OR jsonb_array_length(COALESCE(_slots,'[]'::jsonb)) = 0 THEN
    RETURN public.manual_hold_conflicts_booking(_vendor_id, _day, _status, _men, _women);
  END IF;
  -- time slots conflict only with timed online bookings that overlap them
  RETURN (SELECT count(*)::int FROM public.bookings b
           WHERE b.vendor_id = _vendor_id AND b.event_date = _day AND b.status IN ('pending','confirmed')
             AND b.start_time IS NOT NULL AND b.end_time IS NOT NULL
             AND public.slots_overlap(_slots, b.start_time, b.end_time));
END $$;

-- Direct partner writes (existing calendar UI): same as 009 plus hourly slots taken from the note.
CREATE OR REPLACE FUNCTION public.guard_manual_availability()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _vid uuid; _day date; _live integer; _cat text;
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
  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  NEW.manual_slots := CASE WHEN public.is_hourly_category(_cat) AND NEW.status <> 'blocked'
                           THEN public.manual_slots_from_note(NEW.note) END;
  _live := public.manual_hold_conflicts_booking_v2(NEW.vendor_id, NEW.date, NEW.status, NEW.men_status, NEW.women_status, NEW.manual_slots);
  IF _live > 0 THEN
    RAISE EXCEPTION 'availability_has_booking: % active booking(s) hold this day/section/time', _live;
  END IF;
  NEW.manual_status := NEW.status; NEW.manual_men_status := NEW.men_status;
  NEW.manual_women_status := NEW.women_status; NEW.manual_note := NEW.note;
  RETURN NEW;
END;
$function$;

-- Online bookings respect the manual layer; hourly trades by time overlap.
CREATE OR REPLACE FUNCTION public.booking_respects_manual_holds()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _cat text; _sec text; va public.vendor_availability%ROWTYPE;
BEGIN
  IF NEW.status NOT IN ('pending','confirmed') THEN RETURN NEW; END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  IF public.is_hourly_category(_cat) THEN
    -- same vendor/day lock as prevent_double_booking + manual writes (re-entrant)
    PERFORM pg_advisory_xact_lock(hashtext(NEW.vendor_id::text), (NEW.event_date - DATE '2000-01-01'));
    SELECT * INTO va FROM public.vendor_availability WHERE vendor_id = NEW.vendor_id AND date = NEW.event_date;
    IF va.id IS NULL OR va.manual_status IS NULL THEN RETURN NEW; END IF;
    IF va.manual_status = 'blocked' OR jsonb_array_length(COALESCE(va.manual_slots,'[]'::jsonb)) = 0 THEN
      RAISE EXCEPTION 'date_held_manually: the partner holds this whole day';
    END IF;
    IF NEW.start_time IS NOT NULL AND NEW.end_time IS NOT NULL
       AND public.slots_overlap(va.manual_slots, NEW.start_time, NEW.end_time) THEN
      RAISE EXCEPTION 'time_held_manually: the partner has a manual booking in this time range';
    END IF;
    RETURN NEW;
  END IF;
  _sec := CASE WHEN _cat = 'hall' THEN COALESCE(NEW.booking_section::text,'both') ELSE 'both' END;
  IF EXISTS (SELECT 1 FROM public.vendor_availability v
              WHERE v.vendor_id = NEW.vendor_id AND v.date = NEW.event_date
                AND public.availability_covers(_cat, v.manual_status, v.manual_men_status, v.manual_women_status, _sec)) THEN
    RAISE EXCEPTION 'date_held_manually: the partner holds this date/section';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_prevent_double_booking_zz_manual_holds ON public.bookings;
CREATE TRIGGER trg_prevent_double_booking_zz_manual_holds
  BEFORE INSERT OR UPDATE OF vendor_id, event_date, booking_section, status, start_time, end_time ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.booking_respects_manual_holds();

-- Cancel ONE manual reservation. _section: 'men' | 'women' (venues) ; _slot_from: hourly slot start.
-- Anything else (or the last remaining part) clears the partner's layer for the day.
-- Invoices are never deleted: the targeted invoice is marked cancelled; a fully cleared day cancels
-- the day's linked invoices through the existing cancel_invoice_with_manual_hold trigger.
CREATE OR REPLACE FUNCTION public.cancel_manual_booking(_vendor_id uuid, _date date,
  _section text DEFAULT NULL, _slot_from text DEFAULT NULL, _invoice_number text DEFAULT NULL, _reason text DEFAULT NULL)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.vendor_availability%ROWTYPE; _cat text; _men public.availability_status;
        _women public.availability_status; _status public.availability_status; _slots jsonb;
        _meta jsonb; _note text; _result text;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors WHERE id = _vendor_id AND user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_vendor_id::text), (_date - DATE '2000-01-01'));
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  SELECT * INTO r FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date = _date FOR UPDATE;
  IF r.id IS NULL OR r.manual_status IS NULL OR r.manual_status = 'blocked' AND _section IS NULL AND _slot_from IS NULL THEN
    RAISE EXCEPTION 'manual_booking_not_found';
  END IF;
  _meta := public.try_jsonb(r.manual_note);

  IF _cat = 'hall' AND _section IN ('men','women') AND r.manual_men_status IS NOT NULL AND r.manual_women_status IS NOT NULL THEN
    -- keep the other section exactly as it is (its booking or its closure)
    _men := CASE WHEN _section = 'men' THEN NULL ELSE r.manual_men_status END;
    _women := CASE WHEN _section = 'women' THEN NULL ELSE r.manual_women_status END;
    _status := COALESCE(_men, _women);
    _note := CASE WHEN _meta IS NOT NULL AND _meta->>'kind' = 'manual'
                  THEN jsonb_set(_meta, '{section}', to_jsonb(CASE WHEN _section='men' THEN 'women' ELSE 'men' END))::text
                  ELSE r.manual_note END;
    PERFORM public.set_manual_availability(_vendor_id, _date, _status, _men, _women, _note);
    _result := 'section_cancelled';
  ELSIF public.is_hourly_category(_cat) AND _slot_from IS NOT NULL
        AND jsonb_array_length(COALESCE(r.manual_slots,'[]'::jsonb)) > 1 THEN
    SELECT jsonb_agg(x) INTO _slots FROM jsonb_array_elements(r.manual_slots) x
     WHERE (x->>'from')::time <> _slot_from::time;
    IF jsonb_array_length(COALESCE(_slots,'[]')) = jsonb_array_length(r.manual_slots) THEN
      RAISE EXCEPTION 'manual_booking_not_found';
    END IF;
    _note := CASE WHEN _meta IS NOT NULL AND jsonb_typeof(_meta->'slots') = 'array' THEN
      jsonb_set(_meta, '{slots}', COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(_meta->'slots') x
                                             WHERE (x->>'from')::time <> _slot_from::time), '[]'))::text
      ELSE r.manual_note END;
    PERFORM set_config('tklh.availability_sync', 'on', true);
    UPDATE public.vendor_availability SET manual_slots = _slots, manual_note = _note, note = _note WHERE id = r.id;
    PERFORM set_config('tklh.availability_sync', 'off', true);
    _result := 'slot_cancelled';
  ELSE
    PERFORM public.set_manual_availability(_vendor_id, _date, NULL, NULL, NULL, NULL);
    PERFORM set_config('tklh.availability_sync', 'on', true);
    UPDATE public.vendor_availability SET manual_slots = NULL WHERE vendor_id = _vendor_id AND date = _date;
    PERFORM set_config('tklh.availability_sync', 'off', true);
    _result := 'day_cleared';
  END IF;

  IF _invoice_number IS NOT NULL THEN
    UPDATE public.vendor_invoices SET status = 'cancelled', updated_at = now(),
           notes = concat_ws(' · ', notes, 'إلغاء حجز يدوي' || COALESCE(': ' || _reason, ''))
     WHERE vendor_id = _vendor_id AND invoice_number = _invoice_number AND status <> 'cancelled';
  END IF;
  INSERT INTO public.partner_activity_log(vendor_id, actor_id, action, details)
  VALUES (_vendor_id, auth.uid(), 'manual_booking_cancelled',
          jsonb_build_object('date', _date, 'section', _section, 'slot_from', _slot_from,
                             'invoice_number', _invoice_number, 'reason', _reason, 'result', _result));
  RETURN _result;
END;
$function$;
REVOKE ALL ON FUNCTION public.cancel_manual_booking(uuid, date, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_manual_booking(uuid, date, text, text, text, text) TO authenticated, service_role;

-- set_manual_availability (009) keeps manual_slots consistent: whole-day changes clear slots.
-- (It never writes slots; hourly manual bookings are written by the calendar note path above.)

-- Customer search: one row per vendor/day that has anything; busy = manual slots + timed online bookings.
CREATE OR REPLACE FUNCTION public.availability_for_dates_v2(_from date, _to date)
 RETURNS TABLE(vendor_id uuid, date date, category text, status public.availability_status,
               men_status public.availability_status, women_status public.availability_status,
               whole_day boolean, busy jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH days AS (
    SELECT va.vendor_id, va.date FROM public.vendor_availability va WHERE va.date BETWEEN _from AND _to
    UNION
    SELECT b.vendor_id, b.event_date FROM public.bookings b
     WHERE b.event_date BETWEEN _from AND _to AND b.status IN ('pending','confirmed')
  )
  SELECT d.vendor_id, d.date, v.category::text, va.status, va.men_status, va.women_status,
    CASE WHEN public.is_hourly_category(v.category::text) THEN
           (va.manual_status IS NOT NULL AND (va.manual_status = 'blocked' OR jsonb_array_length(COALESCE(va.manual_slots,'[]')) = 0))
         ELSE va.status IS NOT NULL END,
    CASE WHEN public.is_hourly_category(v.category::text) THEN
      COALESCE(va.manual_slots, '[]'::jsonb) || COALESCE((
        SELECT jsonb_agg(jsonb_build_object('from', to_char(b.start_time,'HH24:MI'), 'to', to_char(b.end_time,'HH24:MI')))
          FROM public.bookings b WHERE b.vendor_id = d.vendor_id AND b.event_date = d.date
           AND b.status IN ('pending','confirmed') AND b.start_time IS NOT NULL AND b.end_time IS NOT NULL), '[]'::jsonb)
    ELSE '[]'::jsonb END
  FROM days d JOIN public.vendors v ON v.id = d.vendor_id
  LEFT JOIN public.vendor_availability va ON va.vendor_id = d.vendor_id AND va.date = d.date
  WHERE va.id IS NOT NULL OR public.is_hourly_category(v.category::text)
$$;
REVOKE ALL ON FUNCTION public.availability_for_dates_v2(date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.availability_for_dates_v2(date, date) TO anon, authenticated, service_role;
GRANT SELECT (manual_slots) ON public.vendor_availability TO authenticated;
