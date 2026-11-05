-- Phase 1 / 013 — hourly services need a known, checked time before confirmation (depends on 012).
--  * An online request for an hourly trade may stay WITHOUT time while pending (early planning).
--  * It can only become 'confirmed' with start_time < end_time; the existing triggers then check that
--    interval against online bookings (prevent_double_booking) and manual slots (booking_respects_manual_holds).
--  * Manual slots without an end time are stored with "to": null (no invented value) and still block
--    from their start to the end of the day; the partner/admin can add the missing end time.
--  Existing rows are never rewritten except the derived manual_slots column.

CREATE OR REPLACE FUNCTION public.manual_slots_from_note(_note text) RETURNS jsonb
 LANGUAGE sql IMMUTABLE AS $$
  WITH j AS (SELECT public.try_jsonb(_note) AS m),
  raw AS (
    SELECT s->>'from' AS f, NULLIF(s->>'to','') AS t FROM j, jsonb_array_elements(
      CASE WHEN jsonb_typeof(j.m->'slots') = 'array' AND jsonb_array_length(j.m->'slots') > 0 THEN j.m->'slots'
           WHEN j.m->>'kind' = 'manual' AND COALESCE(j.m->>'event_time','') <> '' AND COALESCE(j.m->>'end_time','') <> ''
             THEN jsonb_build_array(jsonb_build_object('from', j.m->>'event_time', 'to', j.m->>'end_time'))
           ELSE '[]'::jsonb END) s
  )
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE
    jsonb_agg(jsonb_build_object('from', to_char(f::time,'HH24:MI'),
                                 'to', CASE WHEN t ~ '^\d{1,2}:\d{2}' THEN to_char(t::time,'HH24:MI') END) ORDER BY f) END
  FROM raw WHERE f ~ '^\d{1,2}:\d{2}'
$$;

-- open-ended slot ("to": null) blocks until the end of the day
CREATE OR REPLACE FUNCTION public.slots_overlap(_slots jsonb, _s time, _e time) RETURNS boolean
 LANGUAGE sql IMMUTABLE AS $$
  SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(_slots,'[]'::jsonb)) x
                  WHERE _s < COALESCE((x->>'to')::time, '24:00'::time) AND (x->>'from')::time < _e)
$$;

-- re-derive slots so earlier "23:59" defaults become explicit "to": null
UPDATE public.vendor_availability va SET manual_slots = public.manual_slots_from_note(va.manual_note)
  FROM public.vendors v
 WHERE v.id = va.vendor_id AND public.is_hourly_category(v.category::text)
   AND va.manual_status IS NOT NULL AND va.manual_status <> 'blocked';

-- Confirmation rule
CREATE OR REPLACE FUNCTION public.hourly_confirm_requires_time()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _cat text;
BEGIN
  IF NEW.status <> 'confirmed' OR (TG_OP = 'UPDATE' AND OLD.status = 'confirmed'
       AND NEW.start_time IS NOT DISTINCT FROM OLD.start_time AND NEW.end_time IS NOT DISTINCT FROM OLD.end_time) THEN
    RETURN NEW;
  END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  IF NOT public.is_hourly_category(_cat) THEN RETURN NEW; END IF;
  IF NEW.start_time IS NULL OR NEW.end_time IS NULL THEN
    RAISE EXCEPTION 'hourly_time_required: set the start and end time before confirming this booking';
  END IF;
  IF NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'hourly_time_invalid: end time must be after start time';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_hourly_confirm_requires_time ON public.bookings;
CREATE TRIGGER trg_hourly_confirm_requires_time
  BEFORE INSERT OR UPDATE OF status, start_time, end_time ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.hourly_confirm_requires_time();

-- Partner/admin: set the agreed time and confirm in one step (all conflict triggers run on this update).
CREATE OR REPLACE FUNCTION public.confirm_hourly_booking(_booking_id uuid, _start time, _end time)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_found'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id AND v.user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF b.status NOT IN ('pending','confirmed') THEN RAISE EXCEPTION 'booking_not_active'; END IF;
  UPDATE public.bookings SET start_time = _start, end_time = _end, status = 'confirmed', updated_at = now()
   WHERE id = _booking_id;
END $$;
REVOKE ALL ON FUNCTION public.confirm_hourly_booking(uuid, time, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_hourly_booking(uuid, time, time) TO authenticated, service_role;

-- Partner/admin: add the missing end time to a legacy manual appointment. Never touches invoices.
CREATE OR REPLACE FUNCTION public.set_manual_slot_end_time(_vendor_id uuid, _date date, _from time, _to time)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.vendor_availability%ROWTYPE; _cat text; _meta jsonb; _slots jsonb; _found boolean := false;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors WHERE id = _vendor_id AND user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF _to IS NULL OR _to <= _from THEN RAISE EXCEPTION 'hourly_time_invalid: end time must be after start time'; END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = _vendor_id;
  IF NOT public.is_hourly_category(_cat) THEN RAISE EXCEPTION 'not_hourly_service'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_vendor_id::text), (_date - DATE '2000-01-01'));
  SELECT * INTO r FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date = _date FOR UPDATE;
  IF r.id IS NULL OR r.manual_status IS NULL OR r.manual_status = 'blocked' THEN RAISE EXCEPTION 'manual_booking_not_found'; END IF;
  _meta := COALESCE(public.try_jsonb(r.manual_note), '{}'::jsonb);
  IF jsonb_typeof(_meta->'slots') = 'array' AND jsonb_array_length(_meta->'slots') > 0 THEN
    SELECT jsonb_agg(CASE WHEN (x->>'from')::time = _from AND NULLIF(x->>'to','') IS NULL
                          THEN x || jsonb_build_object('to', to_char(_to,'HH24:MI')) ELSE x END),
           bool_or((x->>'from')::time = _from AND NULLIF(x->>'to','') IS NULL)
      INTO _slots, _found FROM jsonb_array_elements(_meta->'slots') x;
    _meta := jsonb_set(_meta, '{slots}', _slots);
  ELSIF NULLIF(_meta->>'event_time','') IS NOT NULL AND (_meta->>'event_time')::time = _from
        AND NULLIF(_meta->>'end_time','') IS NULL THEN
    _meta := _meta || jsonb_build_object('end_time', to_char(_to,'HH24:MI'));
    _found := true;
  END IF;
  IF NOT COALESCE(_found, false) THEN RAISE EXCEPTION 'manual_slot_without_end_not_found'; END IF;
  _slots := public.manual_slots_from_note(_meta::text);
  IF public.manual_hold_conflicts_booking_v2(_vendor_id, _date, r.manual_status, NULL, NULL, _slots) > 0 THEN
    RAISE EXCEPTION 'availability_has_booking: the completed time overlaps an online booking';
  END IF;
  PERFORM set_config('tklh.availability_sync', 'on', true);
  UPDATE public.vendor_availability
     SET manual_note = _meta::text, manual_slots = _slots,
         note = CASE WHEN booking_id IS NULL THEN _meta::text ELSE note END
   WHERE id = r.id;
  PERFORM set_config('tklh.availability_sync', 'off', true);
  INSERT INTO public.partner_activity_log(vendor_id, actor_id, action, details)
  VALUES (_vendor_id, auth.uid(), 'manual_slot_end_time_set', jsonb_build_object('date', _date, 'from', _from, 'to', _to));
  RETURN _slots;
END $$;
REVOKE ALL ON FUNCTION public.set_manual_slot_end_time(uuid, date, time, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_manual_slot_end_time(uuid, date, time, time) TO authenticated, service_role;
