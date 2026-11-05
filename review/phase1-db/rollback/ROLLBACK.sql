-- Reverse order. No step deletes business data.
\i rollback/ROLLBACK_017.sql
\i rollback/ROLLBACK_016.sql
\i rollback/ROLLBACK_015.sql
\i rollback/ROLLBACK_014.sql
\i rollback/ROLLBACK_013.sql
\i rollback/ROLLBACK_012.sql
DROP FUNCTION IF EXISTS public.save_customer_draft(jsonb, integer, timestamptz);       -- 011
DROP FUNCTION IF EXISTS public.admin_suspended_vendor_bookings();
REVOKE SELECT (suspended_at, suspension_reason) ON public.vendors FROM authenticated;  -- 010
DROP TRIGGER IF EXISTS trg_prevent_vendor_history_delete ON public.vendors;
DROP FUNCTION IF EXISTS public.prevent_vendor_history_delete();
DROP TRIGGER IF EXISTS trg_booking_requires_active_vendor ON public.bookings;
DROP FUNCTION IF EXISTS public.booking_requires_active_vendor();
DROP FUNCTION IF EXISTS public.admin_set_vendor_suspension(uuid, boolean, text);
DROP TRIGGER IF EXISTS trg_protect_vendor_suspension_fields ON public.vendors;
DROP FUNCTION IF EXISTS public.protect_vendor_suspension_fields();
-- vendors.suspended_at/suspended_by/suspension_reason: keep (additive history columns); active stays as set
\i rollback/refresh_booking_availability.original.sql
DROP TRIGGER IF EXISTS trg_prevent_double_booking_zz_manual_holds ON public.bookings;  -- 009
DROP FUNCTION IF EXISTS public.booking_respects_manual_holds();
DROP TRIGGER IF EXISTS trg_guard_manual_availability ON public.vendor_availability;
DROP FUNCTION IF EXISTS public.guard_manual_availability();
DROP FUNCTION IF EXISTS public.set_manual_availability(uuid, date, public.availability_status, public.availability_status, public.availability_status, text);
DROP FUNCTION IF EXISTS public.manual_hold_conflicts_booking(uuid, date, public.availability_status, public.availability_status, public.availability_status);
DROP FUNCTION IF EXISTS public.availability_covers(text, public.availability_status, public.availability_status, public.availability_status, text);
-- vendor_availability.manual_*: keep (additive); before rollback, rows that merged a booking with a
-- partner section hold keep showing both sections; the restored sync will rewrite them on the next booking change.
DROP INDEX IF EXISTS uq_package_requests_client_request;          -- 008
-- package_requests.client_request_id: keep column (additive), or DROP after approval
DROP TABLE IF EXISTS public.customer_drafts;                       -- 008 (only drafts, never orders)
DROP FUNCTION IF EXISTS public.customer_drafts_guard();
DROP INDEX IF EXISTS idx_vendor_invoices_booking, idx_notifications_user_unread, idx_booking_checklists_booking, idx_emergency_booking, idx_incident_booking; -- 007
ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS fk_reviews_booking;             -- 006
ALTER TABLE public.emergency_requests DROP CONSTRAINT IF EXISTS fk_emergency_booking;
ALTER TABLE public.incident_reports DROP CONSTRAINT IF EXISTS fk_incident_booking;
ALTER TABLE public.booking_checklists DROP CONSTRAINT IF EXISTS fk_checklist_booking;
ALTER TABLE public.vendor_portfolio_items DROP CONSTRAINT IF EXISTS fk_portfolio_vendor;
ALTER TABLE public.vendor_pricing_rules DROP CONSTRAINT IF EXISTS fk_pricing_vendor;
DROP TRIGGER IF EXISTS trg_lock_vendor_day_on_availability ON public.vendor_availability;  -- 005
DROP FUNCTION IF EXISTS public.lock_vendor_day_on_availability();
\i rollback/prevent_double_booking.original.sql
DROP TRIGGER IF EXISTS trg_payments_vendor_match ON public.payments;                  -- 004
DROP TRIGGER IF EXISTS trg_invoices_vendor_match ON public.vendor_invoices;
DROP FUNCTION IF EXISTS public.enforce_financial_vendor_match();
\i rollback/cancel_invoice_with_manual_hold.original.sql
-- vendor_invoices.availability_date: keep (additive history column)
DROP INDEX IF EXISTS uq_invoice_active_booking;                                        -- 003
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS fk_payments_booking;              -- 002
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS fk_payments_vendor;
ALTER TABLE public.vendor_invoices DROP CONSTRAINT IF EXISTS fk_invoices_vendor;
ALTER TABLE public.vendor_invoices DROP CONSTRAINT IF EXISTS fk_invoices_booking;
ALTER TABLE public.payout_requests DROP CONSTRAINT IF EXISTS fk_payouts_vendor;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS chk_payments_amount_pos;          -- 001
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS chk_payments_parts_nonneg;
ALTER TABLE public.vendor_invoices DROP CONSTRAINT IF EXISTS chk_invoices_nonneg;
ALTER TABLE public.vendor_invoices DROP CONSTRAINT IF EXISTS chk_invoices_paid_le_total;
ALTER TABLE public.payout_requests DROP CONSTRAINT IF EXISTS chk_payouts_amount_pos;
