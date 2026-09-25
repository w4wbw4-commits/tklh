-- 1. Link manual invoices to the availability row that produced them
ALTER TABLE public.vendor_invoices ADD COLUMN IF NOT EXISTS availability_id uuid;
CREATE INDEX IF NOT EXISTS idx_vendor_invoices_availability ON public.vendor_invoices(availability_id);

-- 2. Only the vendor owner or an admin may confirm/complete a booking, and a
--    customer may never write money fields directly.
CREATE OR REPLACE FUNCTION public.enforce_booking_actor_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_vendor boolean;
  is_admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.user_id = auth.uid())
    INTO is_vendor;
  SELECT public.has_role(auth.uid(), 'admin') INTO is_admin;

  IF is_vendor OR is_admin THEN
    RETURN NEW;
  END IF;

  IF auth.uid() = NEW.customer_id THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status NOT IN ('cancelled') THEN
      RAISE EXCEPTION 'لا يمكن للعميل تغيير حالة الحجز — التأكيد من المزود أو الإدارة فقط';
    END IF;
    IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
      RAISE EXCEPTION 'المبلغ المدفوع يُسجَّل من خطوة الدفع فقط';
    END IF;
    IF NEW.total_price IS DISTINCT FROM OLD.total_price THEN
      RAISE EXCEPTION 'لا يمكن للعميل تعديل قيمة الحجز';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_booking_actor_rules ON public.bookings;
CREATE TRIGGER trg_enforce_booking_actor_rules
BEFORE UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_actor_rules();

-- 3. A payment may never exceed what is still owed on its booking.
CREATE OR REPLACE FUNCTION public.validate_payment_amount()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b RECORD;
BEGIN
  SELECT total_price, paid_amount INTO b FROM public.bookings WHERE id = NEW.booking_id;
  IF b IS NULL THEN
    RAISE EXCEPTION 'الحجز غير موجود';
  END IF;
  IF NEW.amount <= 0 THEN
    RAISE EXCEPTION 'مبلغ الدفعة غير صحيح';
  END IF;
  IF b.total_price IS NOT NULL
     AND NEW.amount > (COALESCE(b.total_price, 0) - COALESCE(b.paid_amount, 0)) + 0.5 THEN
    RAISE EXCEPTION 'مبلغ الدفعة يتجاوز المتبقي على الحجز';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_payment_amount ON public.payments;
CREATE TRIGGER trg_validate_payment_amount
BEFORE INSERT ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.validate_payment_amount();

-- 4. Every payment updates the booking's collected amount and its invoice.
CREATE OR REPLACE FUNCTION public.apply_payment_to_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_paid numeric;
  b_total numeric;
BEGIN
  UPDATE public.bookings
     SET paid_amount = COALESCE(paid_amount, 0) + NEW.amount,
         updated_at = now()
   WHERE id = NEW.booking_id
  RETURNING paid_amount, total_price INTO new_paid, b_total;

  UPDATE public.vendor_invoices
     SET paid_amount = LEAST(COALESCE(new_paid, 0), total),
         status = CASE WHEN COALESCE(new_paid, 0) >= total - 0.5 THEN 'paid' ELSE 'deposit' END,
         paid_in_full_at = CASE WHEN COALESCE(new_paid, 0) >= total - 0.5 THEN now() ELSE paid_in_full_at END,
         updated_at = now()
   WHERE booking_id = NEW.booking_id
     AND status <> 'cancelled';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_payment_to_booking ON public.payments;
CREATE TRIGGER trg_apply_payment_to_booking
AFTER INSERT ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.apply_payment_to_booking();

-- 5. A confirmed platform booking issues its own tax invoice automatically.
CREATE OR REPLACE FUNCTION public.issue_invoice_on_booking_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v RECORD;
  total numeric;
  sub numeric;
  cust RECORD;
BEGIN
  IF NEW.status <> 'confirmed' OR (OLD IS NOT NULL AND OLD.status = 'confirmed') THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.vendor_invoices WHERE booking_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  total := COALESCE(NEW.total_price, 0);
  IF total <= 0 THEN
    RETURN NEW;
  END IF;
  sub := ROUND(total / 1.15, 2);

  SELECT vat_number INTO v FROM public.vendors WHERE id = NEW.vendor_id;
  SELECT display_name, phone INTO cust FROM public.profiles WHERE user_id = NEW.customer_id;

  INSERT INTO public.vendor_invoices (
    vendor_id, booking_id, invoice_number, customer_name, customer_phone,
    issue_date, subtotal, vat_amount, total, status, source,
    vendor_vat_number, paid_amount
  ) VALUES (
    NEW.vendor_id, NEW.id, public.generate_vendor_invoice_number(),
    cust.display_name, cust.phone,
    CURRENT_DATE, sub, ROUND(total - sub, 2), total,
    CASE
      WHEN COALESCE(NEW.paid_amount, 0) >= total - 0.5 THEN 'paid'
      WHEN COALESCE(NEW.paid_amount, 0) > 0 THEN 'deposit'
      ELSE 'unpaid'
    END,
    'auto', v.vat_number, COALESCE(NEW.paid_amount, 0)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_issue_invoice_on_booking_confirmed ON public.bookings;
CREATE TRIGGER trg_issue_invoice_on_booking_confirmed
AFTER UPDATE OF status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.issue_invoice_on_booking_confirmed();

-- 6. Cancelling a booking cancels its invoice so the outstanding widget clears.
CREATE OR REPLACE FUNCTION public.cancel_invoice_with_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('cancelled', 'rejected') AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.vendor_invoices
       SET status = 'cancelled', updated_at = now()
     WHERE booking_id = NEW.id AND status <> 'cancelled';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cancel_invoice_with_booking ON public.bookings;
CREATE TRIGGER trg_cancel_invoice_with_booking
AFTER UPDATE OF status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.cancel_invoice_with_booking();

-- 7. Deleting a manual hold cancels the invoice it produced.
CREATE OR REPLACE FUNCTION public.cancel_invoice_with_manual_hold()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.vendor_invoices
     SET status = 'cancelled', updated_at = now()
   WHERE availability_id = OLD.id AND status <> 'cancelled';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cancel_invoice_with_manual_hold ON public.vendor_availability;
CREATE TRIGGER trg_cancel_invoice_with_manual_hold
AFTER DELETE ON public.vendor_availability
FOR EACH ROW EXECUTE FUNCTION public.cancel_invoice_with_manual_hold();

-- 8. A booking made without an event still shows up on the customer's page:
--    give it an auto-created event container.
CREATE OR REPLACE FUNCTION public.ensure_booking_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_event uuid;
BEGIN
  IF NEW.event_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO new_event
    FROM public.events
   WHERE customer_id = NEW.customer_id AND event_date = NEW.event_date
   ORDER BY created_at
   LIMIT 1;

  IF new_event IS NULL THEN
    INSERT INTO public.events (customer_id, title, event_date)
    VALUES (NEW.customer_id, 'مناسبتي', NEW.event_date)
    RETURNING id INTO new_event;
  END IF;

  NEW.event_id := new_event;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_booking_event ON public.bookings;
CREATE TRIGGER trg_ensure_booking_event
BEFORE INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.ensure_booking_event();