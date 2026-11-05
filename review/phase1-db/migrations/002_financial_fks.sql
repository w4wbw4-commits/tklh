-- Phase 1 / 002 — financial references. RESTRICT keeps the accounting trail: a booking or vendor
-- that owns money records can no longer be hard-deleted (deactivate/cancel instead).
-- vendor_invoices.booking_id stays NULLABLE (manual + availability invoices). availability_id gets NO FK
-- because manual holds are legitimately deleted; 004 snapshots their date instead.
ALTER TABLE public.payments        ADD CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.payments        ADD CONSTRAINT fk_payments_vendor  FOREIGN KEY (vendor_id)  REFERENCES public.vendors(id)  ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.vendor_invoices ADD CONSTRAINT fk_invoices_vendor  FOREIGN KEY (vendor_id)  REFERENCES public.vendors(id)  ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.vendor_invoices ADD CONSTRAINT fk_invoices_booking FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.payout_requests ADD CONSTRAINT fk_payouts_vendor   FOREIGN KEY (vendor_id)  REFERENCES public.vendors(id)  ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.payments        VALIDATE CONSTRAINT fk_payments_booking;
ALTER TABLE public.payments        VALIDATE CONSTRAINT fk_payments_vendor;
ALTER TABLE public.vendor_invoices VALIDATE CONSTRAINT fk_invoices_vendor;
ALTER TABLE public.vendor_invoices VALIDATE CONSTRAINT fk_invoices_booking;
ALTER TABLE public.payout_requests VALIDATE CONSTRAINT fk_payouts_vendor;
