-- Rollback 015: read-only function only; no data touched.
DROP FUNCTION IF EXISTS public.admin_operational_bookings(date, date);
