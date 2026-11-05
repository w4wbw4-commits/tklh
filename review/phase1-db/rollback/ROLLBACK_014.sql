-- Apply BEFORE ROLLBACK_013 / the complete Phase 1 rollback. No records deleted.
DROP FUNCTION IF EXISTS public.service_availability(uuid,uuid,date,time,time,text);
CREATE OR REPLACE FUNCTION public.manual_hold_conflicts_booking(_vendor_id uuid, _day date,
  _status public.availability_status, _men public.availability_status, _women public.availability_status)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT count(*)::int FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
   WHERE b.vendor_id = _vendor_id AND b.event_date = _day AND b.status IN ('pending','confirmed')
     AND (v.category::text <> 'hall'
       OR public.availability_covers('hall', _status, _men, _women, COALESCE(b.booking_section::text,'both'))
       OR COALESCE(b.booking_section::text,'both') = 'both' AND _status IS NOT NULL)
$$;
CREATE OR REPLACE FUNCTION public.hourly_confirm_requires_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _cat text;
BEGIN
  IF NEW.status <> 'confirmed' OR (TG_OP = 'UPDATE' AND OLD.status = 'confirmed'
       AND NEW.start_time IS NOT DISTINCT FROM OLD.start_time AND NEW.end_time IS NOT DISTINCT FROM OLD.end_time) THEN RETURN NEW; END IF;
  SELECT category::text INTO _cat FROM public.vendors WHERE id = NEW.vendor_id;
  IF NOT public.is_hourly_category(_cat) THEN RETURN NEW; END IF;
  IF NEW.start_time IS NULL OR NEW.end_time IS NULL THEN RAISE EXCEPTION 'hourly_time_required'; END IF;
  IF NEW.end_time <= NEW.start_time THEN RAISE EXCEPTION 'hourly_time_invalid'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_hourly_confirm_requires_time ON public.bookings;
CREATE TRIGGER trg_hourly_confirm_requires_time
BEFORE INSERT OR UPDATE OF status,start_time,end_time ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.hourly_confirm_requires_time();