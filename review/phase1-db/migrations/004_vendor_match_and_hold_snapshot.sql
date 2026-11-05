-- Phase 1 / 004 — (a) vendor ownership consistency for money rows, (b) keep the manual-hold date
-- on its invoice after the hold row is deleted (AFTER DELETE trigger reads OLD.*).
ALTER TABLE public.vendor_invoices ADD COLUMN IF NOT EXISTS availability_date date;
COMMENT ON COLUMN public.vendor_invoices.availability_date IS 'Snapshot of vendor_availability.date; survives deletion of the manual hold';
UPDATE public.vendor_invoices i SET availability_date = a.date
  FROM public.vendor_availability a WHERE a.id = i.availability_id AND i.availability_date IS NULL;

CREATE OR REPLACE FUNCTION public.cancel_invoice_with_manual_hold()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.vendor_invoices
     SET availability_date = COALESCE(availability_date, OLD.date), updated_at = now()
   WHERE availability_id = OLD.id;
  UPDATE public.vendor_invoices
     SET status = 'cancelled', updated_at = now()
   WHERE availability_id = OLD.id AND status <> 'cancelled';
  RETURN OLD;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_financial_vendor_match()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b_vendor uuid; b_customer uuid; a_vendor uuid;
BEGIN
  -- Branch per table: PL/pgSQL fails on NEW.<col> that the other table lacks.
  IF NEW.booking_id IS NOT NULL THEN
    SELECT vendor_id, customer_id INTO b_vendor, b_customer FROM public.bookings WHERE id = NEW.booking_id;
    IF b_vendor IS NOT NULL AND b_vendor <> NEW.vendor_id THEN
      RAISE EXCEPTION 'financial_vendor_mismatch: record vendor differs from booking vendor';
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'payments' THEN
    IF b_customer IS NOT NULL AND b_customer <> (to_jsonb(NEW)->>'customer_id')::uuid THEN
      RAISE EXCEPTION 'financial_customer_mismatch: payment customer differs from booking customer';
    END IF;
  ELSIF (to_jsonb(NEW)->>'availability_id') IS NOT NULL
     AND (TG_OP = 'INSERT' OR (to_jsonb(NEW)->>'availability_id') IS DISTINCT FROM (to_jsonb(OLD)->>'availability_id')) THEN
    SELECT vendor_id INTO a_vendor FROM public.vendor_availability WHERE id = (to_jsonb(NEW)->>'availability_id')::uuid;
    IF a_vendor IS NOT NULL AND a_vendor <> NEW.vendor_id THEN
      RAISE EXCEPTION 'financial_vendor_mismatch: invoice vendor differs from availability vendor';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_payments_vendor_match BEFORE INSERT OR UPDATE OF booking_id, vendor_id, customer_id
  ON public.payments FOR EACH ROW EXECUTE FUNCTION public.enforce_financial_vendor_match();
CREATE TRIGGER trg_invoices_vendor_match BEFORE INSERT OR UPDATE OF booking_id, vendor_id, availability_id
  ON public.vendor_invoices FOR EACH ROW EXECUTE FUNCTION public.enforce_financial_vendor_match();
