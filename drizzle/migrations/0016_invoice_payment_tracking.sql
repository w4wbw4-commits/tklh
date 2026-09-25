ALTER TABLE public.vendor_invoices
  ADD COLUMN IF NOT EXISTS paid_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_payment_due_date date,
  ADD COLUMN IF NOT EXISTS paid_in_full_at timestamptz;
UPDATE public.vendor_invoices SET paid_amount = total WHERE status IN ('paid','fully_paid') AND paid_amount = 0;