-- Rollback candidate for 028 (one read-only lookup function; no data).
DROP FUNCTION IF EXISTS public.outbox_recipient(uuid);
