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

  -- Hourly trades (photography, cars, DJ) take several sessions a day; the
  -- overlap guard lives on bookings, so the day itself is never locked.
  IF _cat IN ('photography', 'cars', 'dj') OR NOT EXISTS (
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

CREATE OR REPLACE FUNCTION public.notify_vendor_on_payment_release()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _uid uuid;
BEGIN
  IF NEW.status = 'released' AND OLD.status IS DISTINCT FROM 'released' THEN
    SELECT user_id INTO _uid FROM public.vendors WHERE id = NEW.vendor_id;
    IF _uid IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, title, body)
      VALUES (_uid, 'payment_confirmed', '💳 تم تحرير مستحقاتك المالية',
        'تم فك حجز دفعة بقيمة ' || to_char(NEW.total_charged, 'FM999,999,990.00')
        || ' ر.س، وصافي مستحقاتك ' || to_char(NEW.vendor_net, 'FM999,999,990.00')
        || ' ر.س في طريقه إلى حسابك البنكي.');
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_notify_vendor_on_payment_release ON public.payments;
CREATE TRIGGER trg_notify_vendor_on_payment_release
AFTER UPDATE OF status ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.notify_vendor_on_payment_release();

ALTER TABLE public.bookings REPLICA IDENTITY FULL;