-- Phase 1 / 001 — amount sanity checks. Refunds are a status ('refunded'), never a negative amount.
-- Zero-value invoices stay allowed (free/compensation). 0.5 tolerance matches existing rounding logic.
ALTER TABLE public.payments ADD CONSTRAINT chk_payments_amount_pos CHECK (amount > 0) NOT VALID;
ALTER TABLE public.payments ADD CONSTRAINT chk_payments_parts_nonneg CHECK (vat_amount >= 0 AND platform_fee >= 0 AND vendor_net >= 0 AND total_charged >= 0) NOT VALID;
ALTER TABLE public.vendor_invoices ADD CONSTRAINT chk_invoices_nonneg CHECK (subtotal >= 0 AND vat_amount >= 0 AND total >= 0 AND paid_amount >= 0) NOT VALID;
ALTER TABLE public.vendor_invoices ADD CONSTRAINT chk_invoices_paid_le_total CHECK (paid_amount <= total + 0.5) NOT VALID;
ALTER TABLE public.payout_requests ADD CONSTRAINT chk_payouts_amount_pos CHECK (amount > 0) NOT VALID;
ALTER TABLE public.payments VALIDATE CONSTRAINT chk_payments_amount_pos;
ALTER TABLE public.payments VALIDATE CONSTRAINT chk_payments_parts_nonneg;
ALTER TABLE public.vendor_invoices VALIDATE CONSTRAINT chk_invoices_nonneg;
ALTER TABLE public.vendor_invoices VALIDATE CONSTRAINT chk_invoices_paid_le_total;
ALTER TABLE public.payout_requests VALIDATE CONSTRAINT chk_payouts_amount_pos;
