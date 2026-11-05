-- Phase 1 / 003 — one non-cancelled invoice per booking. NOT VALID does not exist for indexes:
-- precondition = duplicate query returns 0. status is NOT NULL, so no NULL-status hole.
-- Table is tiny (6 rows): plain CREATE inside the migration transaction locks for milliseconds.
-- For a large table use CREATE UNIQUE INDEX CONCURRENTLY outside a transaction, then check indisvalid.
CREATE UNIQUE INDEX uq_invoice_active_booking ON public.vendor_invoices (booking_id)
  WHERE booking_id IS NOT NULL AND status <> 'cancelled';
