-- Phase 2 (ISOLATED CANDIDATE — not applied to production) : server-authoritative booking lifecycle.
-- Depends on Phase 1 001–017. Additive: one new table, one RPC, guard/history/notification triggers.
--  * Role-specific status transitions enforced in the database (not the UI).
--  * Ownership fields (customer, vendor, event, package) frozen for non-admin actors (closes tenant reassignment).
--  * Cancellation/rejection metadata stamped by the server from the real actor (cannot be forged).
--  * Every status change is written to an append-only history readable only by the booking's stakeholders/admin.
--  * Booking-path notifications never abort a booking: failures are recorded for retry instead.

-- 1. append-only status history -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_status_history (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  from_status public.booking_status,
  to_status   public.booking_status NOT NULL,
  actor_id    uuid,
  actor_role  text NOT NULL CHECK (actor_role IN ('customer','vendor','admin','system')),
  reason      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_status_history_booking_idx ON public.booking_status_history (booking_id, created_at);
GRANT SELECT ON public.booking_status_history TO authenticated;
GRANT ALL ON public.booking_status_history TO service_role;
ALTER TABLE public.booking_status_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "stakeholders read booking history" ON public.booking_status_history;
CREATE POLICY "stakeholders read booking history" ON public.booking_status_history
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND b.customer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
                WHERE b.id = booking_id AND v.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.booking_history_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN RAISE EXCEPTION 'booking_status_history is append-only'; END; $$;
DROP TRIGGER IF EXISTS trg_booking_history_immutable ON public.booking_status_history;
CREATE TRIGGER trg_booking_history_immutable BEFORE UPDATE OR DELETE ON public.booking_status_history
  FOR EACH ROW EXECUTE FUNCTION public.booking_history_immutable();

-- 2. who is acting on this booking -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.booking_actor_role(_vendor_id uuid, _customer_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN 'system'
    WHEN public.has_role(auth.uid(), 'admin') THEN 'admin'
    WHEN EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = _vendor_id AND v.user_id = auth.uid()) THEN 'vendor'
    WHEN auth.uid() = _customer_id THEN 'customer'
    ELSE 'none' END;
$$;
REVOKE ALL ON FUNCTION public.booking_actor_role(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_actor_role(uuid, uuid) TO authenticated, service_role;

-- 3. transition matrix (single source of truth, also used by the RPC and the UI tests) ------
CREATE OR REPLACE FUNCTION public.booking_transition_allowed(_role text, _from public.booking_status, _to public.booking_status)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _from = _to THEN true
    WHEN _role = 'system' THEN true
    WHEN _role = 'admin'    THEN (_from, _to) IN (('pending','confirmed'),('pending','rejected'),('pending','cancelled'),
                                                  ('confirmed','completed'),('confirmed','cancelled'))
    WHEN _role = 'vendor'   THEN (_from, _to) IN (('pending','confirmed'),('pending','rejected'),
                                                  ('confirmed','completed'),('confirmed','cancelled'))
    WHEN _role = 'customer' THEN (_from, _to) IN (('pending','cancelled'),('confirmed','cancelled'))
    ELSE false END;
$$;
GRANT EXECUTE ON FUNCTION public.booking_transition_allowed(text, public.booking_status, public.booking_status) TO anon, authenticated, service_role;

-- 4. lifecycle guard (BEFORE UPDATE) -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.booking_lifecycle_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r text := public.booking_actor_role(OLD.vendor_id, OLD.customer_id);
BEGIN
  IF r = 'system' THEN RETURN NEW; END IF;
  IF r = 'none' THEN RAISE EXCEPTION 'booking_forbidden'; END IF;

  IF NOT public.booking_transition_allowed(r, OLD.status, NEW.status) THEN
    RAISE EXCEPTION 'booking_transition_denied: % cannot move % -> %', r, OLD.status, NEW.status;
  END IF;

  IF r <> 'admin' THEN
    -- ownership is never re-pointed by a customer or partner (admin replacement creates a NEW booking)
    IF NEW.customer_id IS DISTINCT FROM OLD.customer_id OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.package_id IS DISTINCT FROM OLD.package_id
       OR NEW.platform_package_id IS DISTINCT FROM OLD.platform_package_id
       OR NEW.replaced_by_booking_id IS DISTINCT FROM OLD.replaced_by_booking_id THEN
      RAISE EXCEPTION 'booking_ownership_frozen';
    END IF;
    IF OLD.status IN ('rejected','cancelled','completed') AND NEW IS DISTINCT FROM OLD
       AND (NEW.event_date, NEW.start_time, NEW.end_time, NEW.booking_section, NEW.total_price, NEW.paid_amount)
           IS DISTINCT FROM (OLD.event_date, OLD.start_time, OLD.end_time, OLD.booking_section, OLD.total_price, OLD.paid_amount) THEN
      RAISE EXCEPTION 'booking_closed: a % booking cannot be edited', OLD.status;
    END IF;
  END IF;

  IF r = 'customer' AND (NEW.event_date, NEW.start_time, NEW.end_time, NEW.booking_section)
       IS DISTINCT FROM (OLD.event_date, OLD.start_time, OLD.end_time, OLD.booking_section) THEN
    RAISE EXCEPTION 'booking_schedule_partner_only';
  END IF;

  IF r = 'vendor' THEN
    IF NEW.total_price IS DISTINCT FROM OLD.total_price AND OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'booking_price_locked_after_confirmation';
    END IF;
    IF NEW.paid_amount < 0 OR (NEW.total_price IS NOT NULL AND NEW.paid_amount > NEW.total_price) THEN
      RAISE EXCEPTION 'booking_paid_amount_out_of_range';
    END IF;
  END IF;

  -- server-stamped closing metadata (client values are ignored)
  IF NEW.status IN ('cancelled','rejected') AND NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.cancelled_at := now(); NEW.cancelled_by := auth.uid(); NEW.cancelled_by_role := r;
  ELSIF NEW.status = OLD.status AND r <> 'admin' THEN
    NEW.cancelled_at := OLD.cancelled_at; NEW.cancelled_by := OLD.cancelled_by; NEW.cancelled_by_role := OLD.cancelled_by_role;
    IF OLD.status IN ('cancelled','rejected') THEN NEW.cancellation_reason := OLD.cancellation_reason; END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_booking_lifecycle_guard ON public.bookings;
CREATE TRIGGER trg_booking_lifecycle_guard BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.booking_lifecycle_guard();

-- 5. history writer (AFTER INSERT / status change) ------------------------------------------
CREATE OR REPLACE FUNCTION public.record_booking_status_history() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r text := public.booking_actor_role(NEW.vendor_id, NEW.customer_id);
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  INSERT INTO public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, reason)
  VALUES (NEW.id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END, NEW.status, auth.uid(),
          CASE WHEN r = 'none' THEN 'system' ELSE r END,
          CASE WHEN NEW.status IN ('cancelled','rejected') THEN NEW.cancellation_reason END);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_record_booking_status_history ON public.bookings;
CREATE TRIGGER trg_record_booking_status_history AFTER INSERT OR UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.record_booking_status_history();

-- 6. resilient notifications ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_delivery_failures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid, type text NOT NULL, title text NOT NULL, body text,
  error text NOT NULL, source text NOT NULL, retried_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.notification_delivery_failures TO authenticated;
GRANT ALL ON public.notification_delivery_failures TO service_role;
ALTER TABLE public.notification_delivery_failures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read notification failures" ON public.notification_delivery_failures;
CREATE POLICY "admins read notification failures" ON public.notification_delivery_failures
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.notify_safe(_user uuid, _type public.notification_type, _title text, _body text, _source text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _user IS NULL THEN RETURN; END IF;
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body) VALUES (_user, _type, _title, _body);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.notification_delivery_failures (user_id, type, title, body, error, source)
    VALUES (_user, _type::text, _title, _body, left(SQLERRM, 300), _source);
  END;
END; $$;
REVOKE ALL ON FUNCTION public.notify_safe(uuid, public.notification_type, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_safe(uuid, public.notification_type, text, text, text) TO service_role;

-- booking-path notifiers rewritten to use notify_safe (same texts as before)
CREATE OR REPLACE FUNCTION public.handle_new_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE vendor_user uuid;
BEGIN
  PERFORM public.refresh_booking_availability(NEW.vendor_id, NEW.event_date);
  SELECT user_id INTO vendor_user FROM public.vendors WHERE id = NEW.vendor_id;
  PERFORM public.notify_safe(vendor_user, 'booking_request', 'طلب حجز جديد',
                             'لديك طلب حجز جديد بتاريخ ' || NEW.event_date::text, 'handle_new_booking');
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.notify_customer_on_booking_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE vendor_name text; vendor_user uuid; t public.notification_type; ti text; bo text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  SELECT business_name, user_id INTO vendor_name, vendor_user FROM public.vendors WHERE id = NEW.vendor_id;
  IF NEW.status = 'confirmed' THEN
    t := 'booking_confirmed'; ti := '🎉 تم تأكيد حجزك مع ' || COALESCE(vendor_name, 'المزوّد');
    bo := 'تم تأكيد الحجز بتاريخ ' || NEW.event_date::text || '. كل التفاصيل محفوظة في تكلّة — استمتع بالتخطيط لليلة لا تُنسى.';
  ELSIF NEW.status = 'rejected' THEN
    t := 'general'; ti := 'اعتذر المزوّد عن الحجز';
    bo := COALESCE(vendor_name, 'المزوّد') || ' لم يستطع تأكيد الحجز هذه المرة. يمكنك تصفّح خيارات أخرى من تكلّة دون أي رسوم.';
  ELSIF NEW.status = 'completed' THEN
    t := 'general'; ti := 'شكراً لاختياركم تكلّة 💚';
    bo := 'اكتملت خدمة ' || COALESCE(vendor_name, 'المزوّد') || '. شاركنا تقييمك ليساعد بقية الضيوف على اختيار الأفضل.';
  ELSIF NEW.status = 'cancelled' THEN
    -- new in 018: the other party is told about a cancellation
    IF NEW.cancelled_by_role = 'customer' THEN
      PERFORM public.notify_safe(vendor_user, 'general', 'ألغى العميل الحجز',
        'أُلغي حجز ' || NEW.event_date::text || ' وأصبح التاريخ متاحاً.', 'booking_cancelled');
      RETURN NEW;
    END IF;
    t := 'general'; ti := 'أُلغي حجزك';
    bo := 'أُلغي حجزك مع ' || COALESCE(vendor_name, 'المزوّد') || ' بتاريخ ' || NEW.event_date::text || '. فريق تكلّة يساعدك في البديل.';
  ELSE RETURN NEW; END IF;
  PERFORM public.notify_safe(NEW.customer_id, t, ti, bo, 'booking_status');
  RETURN NEW;
END; $$;

-- 7. one server entry point for transitions (SECURITY INVOKER: RLS + the guard above apply) ---
CREATE OR REPLACE FUNCTION public.booking_transition(_booking_id uuid, _to public.booking_status, _reason text DEFAULT NULL)
RETURNS public.booking_status LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public' AS $$
DECLARE cur public.booking_status; out_status public.booking_status;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT status INTO cur FROM public.bookings WHERE id = _booking_id;      -- RLS: invisible = not found
  IF NOT FOUND THEN RAISE EXCEPTION 'booking_not_found'; END IF;
  IF _to IN ('cancelled','rejected') AND length(btrim(coalesce(_reason,''))) < 3 THEN
    RAISE EXCEPTION 'reason_required';
  END IF;
  UPDATE public.bookings
     SET status = _to,
         cancellation_reason = CASE WHEN _to IN ('cancelled','rejected') THEN left(btrim(_reason), 500) ELSE cancellation_reason END
   WHERE id = _booking_id
  RETURNING status INTO out_status;
  IF out_status IS NULL THEN RAISE EXCEPTION 'booking_forbidden'; END IF;   -- RLS UPDATE denied
  RETURN out_status;
END; $$;
REVOKE ALL ON FUNCTION public.booking_transition(uuid, public.booking_status, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_transition(uuid, public.booking_status, text) TO authenticated, service_role;
