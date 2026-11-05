-- Undo 013 only (run from review/phase1-db). Restores 012 behaviour; no business rows touched.
DROP TRIGGER IF EXISTS trg_hourly_confirm_requires_time ON public.bookings;
DROP FUNCTION IF EXISTS public.hourly_confirm_requires_time();
DROP FUNCTION IF EXISTS public.confirm_hourly_booking(uuid, time, time);
DROP FUNCTION IF EXISTS public.set_manual_slot_end_time(uuid, date, time, time);
\i migrations/012_manual_booking_integrity.sql
-- 012 parser fills missing end times with 23:59; re-derive so no open-ended slot is silently ignored
UPDATE public.vendor_availability va SET manual_slots = public.manual_slots_from_note(va.manual_note)
  FROM public.vendors v WHERE v.id = va.vendor_id AND public.is_hourly_category(v.category::text)
   AND va.manual_status IS NOT NULL AND va.manual_status <> 'blocked';
