-- Rollback 016: drops the two explicit-action functions only. No table, row, invoice or log is touched;
-- partner_activity_log entries written by 016 ('manual_closure_removed') stay as history.
DROP FUNCTION IF EXISTS public.cancel_manual_booking_entry(uuid, date, text, text, text, text);
DROP FUNCTION IF EXISTS public.remove_manual_closure(uuid, date, text);
