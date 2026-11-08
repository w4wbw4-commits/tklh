-- Rollback candidate. Keeps every business row: new tables move to an archive schema, nothing is deleted.
CREATE SCHEMA IF NOT EXISTS archive_024;
DROP TRIGGER IF EXISTS trg_outbox_on_booking_history ON public.booking_status_history;
DROP TRIGGER IF EXISTS trg_outbox_on_payment ON public.payments;
DROP TRIGGER IF EXISTS trg_outbox_on_refund ON public.payment_refunds;
DROP TRIGGER IF EXISTS trg_outbox_payload_guard ON public.notification_outbox;
DROP TRIGGER IF EXISTS trg_release_log_append_only ON public.payment_release_log;
ALTER TABLE IF EXISTS public.notification_outbox SET SCHEMA archive_024;
ALTER TABLE IF EXISTS public.payment_release_log SET SCHEMA archive_024;
ALTER TABLE IF EXISTS public.payment_release_runs SET SCHEMA archive_024;
DROP FUNCTION IF EXISTS public.outbox_on_booking_history();
DROP FUNCTION IF EXISTS public.outbox_on_payment();
DROP FUNCTION IF EXISTS public.outbox_on_refund();
DROP FUNCTION IF EXISTS public.outbox_payload_guard();
DROP FUNCTION IF EXISTS public.release_log_append_only();
DROP FUNCTION IF EXISTS public.outbox_claim(int, int);
DROP FUNCTION IF EXISTS public.outbox_complete(uuid);
DROP FUNCTION IF EXISTS public.outbox_fail(uuid, text);
DROP FUNCTION IF EXISTS public.admin_outbox_requeue(uuid);
DROP FUNCTION IF EXISTS public.admin_outbox_overview(int);
DROP FUNCTION IF EXISTS public.run_auto_release(boolean, date);
DROP FUNCTION IF EXISTS public.admin_preview_auto_release();
DROP FUNCTION IF EXISTS public.auto_release_candidates(date);
-- notify_safe back to the 018 version (no outbox retry)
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
DROP FUNCTION IF EXISTS public.outbox_enqueue(text, uuid, text, text, jsonb, public.outbox_channel[]);
