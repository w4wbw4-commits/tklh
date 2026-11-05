-- STAGED ONLY. Depends on 001–013. No writes to inventory and no new capacity assumptions.
-- Clearing a manual layer is not a new competing hold (including hourly/day services).
CREATE OR REPLACE FUNCTION public.manual_hold_conflicts_booking(_vendor_id uuid, _day date,
  _status public.availability_status, _men public.availability_status, _women public.availability_status)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT count(*)::int FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
   WHERE _status IS NOT NULL AND b.vendor_id = _vendor_id AND b.event_date = _day AND b.status IN ('pending','confirmed')
     AND (v.category::text <> 'hall'
       OR public.availability_covers('hall', _status, _men, _women, COALESCE(b.booking_section::text,'both'))
       OR COALESCE(b.booking_section::text,'both') = 'both')
$$;

-- Exact persisted package metadata + the shared v2 vendor/day resource calculation.
CREATE OR REPLACE FUNCTION public.service_availability(
  _vendor_id uuid, _package_id uuid DEFAULT NULL, _date date DEFAULT NULL,
  _start time DEFAULT NULL, _end time DEFAULT NULL, _section text DEFAULT 'both')
RETURNS TABLE(state text, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v public.vendors%ROWTYPE; p public.packages%ROWTYPE; d record; sec text;
BEGIN
  SELECT * INTO v FROM public.vendors WHERE id = _vendor_id;
  IF v.id IS NULL OR NOT v.active OR v.approval_status <> 'approved' OR v.hidden
     OR (v.hidden_until IS NOT NULL AND v.hidden_until > now()) THEN
    RETURN QUERY SELECT 'unavailable'::text, 'inactive'::text; RETURN;
  END IF;
  sec := COALESCE(_section, 'both');
  IF sec NOT IN ('men','women','both') THEN
    RETURN QUERY SELECT 'pending_confirmation'::text, 'invalid_section'::text; RETURN;
  END IF;
  IF _package_id IS NOT NULL THEN
    SELECT * INTO p FROM public.packages WHERE id = _package_id AND vendor_id = _vendor_id;
    IF p.id IS NULL OR NOT p.active OR p.archived OR p.approval_status <> 'approved' THEN
      RETURN QUERY SELECT 'unavailable'::text, 'inactive_service'::text; RETURN;
    END IF;
    IF v.category = 'hall' AND p.section::text <> 'both' AND p.section::text <> sec THEN
      RETURN QUERY SELECT 'unavailable'::text, 'service_section'::text; RETURN;
    END IF;
  END IF;
  IF _date IS NULL THEN
    RETURN QUERY SELECT 'pending_confirmation'::text, 'date_required'::text; RETURN;
  END IF;
  IF p.id IS NOT NULL AND cardinality(p.available_days) > 0 AND NOT
     ((ARRAY['sun','mon','tue','wed','thu','fri','sat'])[extract(dow from _date)::int + 1] = ANY(p.available_days)) THEN
    RETURN QUERY SELECT 'unavailable'::text, 'service_day'::text; RETURN;
  END IF;
  SELECT * INTO d FROM public.availability_for_dates_v2(_date, _date) WHERE vendor_id = _vendor_id;
  IF public.is_hourly_category(v.category::text) THEN
    IF COALESCE(d.whole_day, false) THEN
      RETURN QUERY SELECT 'unavailable'::text, 'conflict'::text; RETURN;
    END IF;
    IF _start IS NULL OR _end IS NULL OR _end <= _start THEN
      RETURN QUERY SELECT 'pending_confirmation'::text, 'valid_time_required'::text; RETURN;
    END IF;
    IF p.duration_hours IS NOT NULL AND extract(epoch from (_end - _start))/3600 <> p.duration_hours THEN
      RETURN QUERY SELECT 'pending_confirmation'::text, 'duration_confirmation'::text; RETURN;
    END IF;
    IF public.slots_overlap(d.busy, _start, _end) THEN
      RETURN QUERY SELECT 'unavailable'::text, 'conflict'::text; RETURN;
    END IF;
  ELSIF public.availability_covers(v.category::text, d.status, d.men_status, d.women_status, sec) THEN
    RETURN QUERY SELECT 'unavailable'::text, 'conflict'::text; RETURN;
  END IF;
  RETURN QUERY SELECT 'available'::text, 'scope_free'::text;
END $$;
REVOKE ALL ON FUNCTION public.service_availability(uuid,uuid,date,time,time,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.service_availability(uuid,uuid,date,time,time,text) TO anon,authenticated,service_role;

-- Close 013 update-path gap: a confirmed row moved to an hourly vendor must also supply time.
CREATE OR REPLACE FUNCTION public.hourly_confirm_requires_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _cat text;
BEGIN
  IF NEW.status <> 'confirmed' THEN RETURN NEW; END IF;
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
BEFORE INSERT OR UPDATE OF vendor_id,event_date,status,start_time,end_time ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.hourly_confirm_requires_time();