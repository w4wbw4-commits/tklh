-- Undo 012 only (run from review/phase1-db). Restores the 009 functions; keeps manual_slots (additive data).
DROP FUNCTION IF EXISTS public.availability_for_dates_v2(date, date);
DROP FUNCTION IF EXISTS public.cancel_manual_booking(uuid, date, text, text, text, text);
\i migrations/009_calendar_integrity.sql
DROP FUNCTION IF EXISTS public.manual_hold_conflicts_booking_v2(uuid, date, public.availability_status, public.availability_status, public.availability_status, jsonb);
DROP FUNCTION IF EXISTS public.slots_overlap(jsonb, time, time);
DROP FUNCTION IF EXISTS public.manual_slots_from_note(text);
DROP FUNCTION IF EXISTS public.is_hourly_category(text);
DROP FUNCTION IF EXISTS public.try_jsonb(text);
REVOKE SELECT (manual_slots) ON public.vendor_availability FROM authenticated;
