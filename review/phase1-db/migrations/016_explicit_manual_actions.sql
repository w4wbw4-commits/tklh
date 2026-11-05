-- 016 — Explicit partner calendar actions (ISOLATED; not applied to production).
-- "Cancel manual booking" and "Remove manual closure" are separate server calls that each verify the
-- record type they target, so the server never infers the intended action from click order.
-- Invoices are never touched by closure removal; every action is logged in partner_activity_log.
-- Requires 009 (manual_* columns, set_manual_availability) and 012 (cancel_manual_booking).

CREATE OR REPLACE FUNCTION public.remove_manual_closure(_vendor_id uuid, _date date, _section text DEFAULT NULL)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.vendor_availability%ROWTYPE; _men public.availability_status; _women public.availability_status;
        _status public.availability_status;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors WHERE id = _vendor_id AND user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF _section IS NOT NULL AND _section NOT IN ('men','women') THEN RAISE EXCEPTION 'invalid_section'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_vendor_id::text), (_date - DATE '2000-01-01'));
  SELECT * INTO r FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date = _date FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'manual_closure_not_found'; END IF;

  IF _section IS NULL THEN
    -- whole-day closure only: nothing on this day may be a booking
    IF r.manual_status IS DISTINCT FROM 'blocked'
       OR COALESCE(r.manual_men_status::text,'blocked') <> 'blocked'
       OR COALESCE(r.manual_women_status::text,'blocked') <> 'blocked' THEN
      RAISE EXCEPTION 'manual_closure_not_found: the day is not a whole-day closure';
    END IF;
    PERFORM public.set_manual_availability(_vendor_id, _date, NULL, NULL, NULL, NULL);
  ELSE
    IF (CASE WHEN _section = 'men' THEN r.manual_men_status ELSE r.manual_women_status END) IS DISTINCT FROM 'blocked' THEN
      RAISE EXCEPTION 'manual_closure_not_found: this section is not closed';
    END IF;
    _men := CASE WHEN _section = 'men' THEN NULL ELSE r.manual_men_status END;
    _women := CASE WHEN _section = 'women' THEN NULL ELSE r.manual_women_status END;
    _status := CASE WHEN _men IS NULL AND _women IS NULL THEN NULL
                    WHEN 'booked' IN (_men, _women) THEN 'booked'
                    WHEN 'pending' IN (_men, _women) THEN 'pending' ELSE 'blocked' END;
    -- the other section (booking or closure) and its note/invoice reference stay exactly as they are
    PERFORM public.set_manual_availability(_vendor_id, _date, _status, _men, _women,
                                           CASE WHEN _status IS NULL THEN NULL ELSE r.manual_note END);
  END IF;
  INSERT INTO public.partner_activity_log(vendor_id, actor_id, action, details)
  VALUES (_vendor_id, auth.uid(), 'manual_closure_removed', jsonb_build_object('date', _date, 'section', _section));
  RETURN 'closure_removed';
END;
$function$;

-- Strict wrapper: cancels only a manual BOOKING (booked/pending), never a closure.
CREATE OR REPLACE FUNCTION public.cancel_manual_booking_entry(_vendor_id uuid, _date date,
  _section text DEFAULT NULL, _slot_from text DEFAULT NULL, _invoice_number text DEFAULT NULL, _reason text DEFAULT NULL)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.vendor_availability%ROWTYPE; _target public.availability_status;
BEGIN
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors WHERE id = _vendor_id AND user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  SELECT * INTO r FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date = _date;
  IF r.id IS NULL THEN RAISE EXCEPTION 'manual_booking_not_found'; END IF;
  _target := CASE WHEN _section = 'men' THEN r.manual_men_status WHEN _section = 'women' THEN r.manual_women_status
                  ELSE r.manual_status END;
  IF _target IS NULL OR _target NOT IN ('booked','pending') THEN
    RAISE EXCEPTION 'not_a_manual_booking: use remove_manual_closure for a closure';
  END IF;
  -- a whole-day cancel must not silently lift a closed section next to the booking
  IF _section IS NULL AND 'blocked' IN (COALESCE(r.manual_men_status::text,''), COALESCE(r.manual_women_status::text,'')) THEN
    RAISE EXCEPTION 'section_required: this day also has a closed section';
  END IF;
  RETURN public.cancel_manual_booking(_vendor_id, _date, _section, _slot_from, _invoice_number, _reason);
END;
$function$;

REVOKE ALL ON FUNCTION public.remove_manual_closure(uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_manual_closure(uuid, date, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.cancel_manual_booking_entry(uuid, date, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_manual_booking_entry(uuid, date, text, text, text, text) TO authenticated, service_role;
