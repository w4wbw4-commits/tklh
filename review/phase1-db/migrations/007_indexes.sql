-- Phase 1 / 007 — supporting indexes (FK lookups + unread notifications).
CREATE INDEX IF NOT EXISTS idx_vendor_invoices_booking ON public.vendor_invoices (booking_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_booking_checklists_booking ON public.booking_checklists (booking_id);
CREATE INDEX IF NOT EXISTS idx_emergency_booking ON public.emergency_requests (booking_id);
CREATE INDEX IF NOT EXISTS idx_incident_booking ON public.incident_reports (booking_id);
