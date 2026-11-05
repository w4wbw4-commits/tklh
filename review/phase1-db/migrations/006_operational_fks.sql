-- Phase 1 / 006 — operational references. Disputes and reviews are evidence: RESTRICT.
-- Pure child data of a vendor or booking: CASCADE (same as today's manual cleanup order).
ALTER TABLE public.reviews              ADD CONSTRAINT fk_reviews_booking    FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.emergency_requests   ADD CONSTRAINT fk_emergency_booking  FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.incident_reports     ADD CONSTRAINT fk_incident_booking   FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.booking_checklists   ADD CONSTRAINT fk_checklist_booking  FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.vendor_portfolio_items ADD CONSTRAINT fk_portfolio_vendor FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.vendor_pricing_rules ADD CONSTRAINT fk_pricing_vendor     FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.reviews              VALIDATE CONSTRAINT fk_reviews_booking;
ALTER TABLE public.emergency_requests   VALIDATE CONSTRAINT fk_emergency_booking;
ALTER TABLE public.incident_reports     VALIDATE CONSTRAINT fk_incident_booking;
ALTER TABLE public.booking_checklists   VALIDATE CONSTRAINT fk_checklist_booking;
ALTER TABLE public.vendor_portfolio_items VALIDATE CONSTRAINT fk_portfolio_vendor;
ALTER TABLE public.vendor_pricing_rules VALIDATE CONSTRAINT fk_pricing_vendor;
