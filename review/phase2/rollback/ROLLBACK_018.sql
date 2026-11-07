-- Rollback for 018 (isolated candidate). Run in ONE transaction. Export history first:
--   \copy (select * from public.booking_status_history) to 'booking_status_history.csv' csv header
--   \copy (select * from public.notification_delivery_failures) to 'notification_failures.csv' csv header
-- Bookings, invoices, payments and notifications are not touched.
BEGIN;
DROP FUNCTION IF EXISTS public.booking_transition(uuid, public.booking_status, text);
DROP TRIGGER IF EXISTS trg_booking_lifecycle_guard ON public.bookings;
DROP TRIGGER IF EXISTS trg_record_booking_status_history ON public.bookings;
DROP FUNCTION IF EXISTS public.booking_lifecycle_guard();
DROP FUNCTION IF EXISTS public.record_booking_status_history();
DROP FUNCTION IF EXISTS public.booking_transition_allowed(text, public.booking_status, public.booking_status);
-- restore the pre-018 notifiers (bodies identical to production before 018)
CREATE OR REPLACE FUNCTION public.handle_new_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE vendor_user uuid; vendor_name text;
BEGIN
  PERFORM public.refresh_booking_availability(NEW.vendor_id, NEW.event_date);
  SELECT user_id, business_name INTO vendor_user, vendor_name FROM public.vendors WHERE id = NEW.vendor_id;
  IF vendor_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (vendor_user, 'booking_request', 'طلب حجز جديد', 'لديك طلب حجز جديد بتاريخ ' || NEW.event_date::text);
  END IF;
  RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.notify_customer_on_booking_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE vendor_name TEXT; notif_title TEXT; notif_body TEXT; notif_type notification_type;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  SELECT business_name INTO vendor_name FROM public.vendors WHERE id = NEW.vendor_id;
  IF NEW.status = 'confirmed' THEN
    notif_type := 'booking_confirmed'; notif_title := '🎉 تم تأكيد حجزك مع ' || COALESCE(vendor_name, 'المزوّد');
    notif_body := 'تم تأكيد الحجز بتاريخ ' || NEW.event_date::TEXT || '. كل التفاصيل محفوظة في تكلّة — استمتع بالتخطيط لليلة لا تُنسى.';
  ELSIF NEW.status = 'rejected' THEN
    notif_type := 'general'; notif_title := 'اعتذر المزوّد عن الحجز';
    notif_body := COALESCE(vendor_name, 'المزوّد') || ' لم يستطع تأكيد الحجز هذه المرة. يمكنك تصفّح خيارات أخرى من تكلّة دون أي رسوم.';
  ELSIF NEW.status = 'completed' THEN
    notif_type := 'general'; notif_title := 'شكراً لاختياركم تكلّة 💚';
    notif_body := 'اكتملت خدمة ' || COALESCE(vendor_name, 'المزوّد') || '. شاركنا تقييمك ليساعد بقية الضيوف على اختيار الأفضل.';
  ELSE RETURN NEW; END IF;
  INSERT INTO public.notifications (user_id, type, title, body) VALUES (NEW.customer_id, notif_type, notif_title, notif_body);
  RETURN NEW;
END; $$;
DROP FUNCTION IF EXISTS public.notify_safe(uuid, public.notification_type, text, text, text);
DROP FUNCTION IF EXISTS public.booking_actor_role(uuid, uuid);
DROP TABLE IF EXISTS public.notification_delivery_failures;
DROP TABLE IF EXISTS public.booking_status_history;
COMMIT;
