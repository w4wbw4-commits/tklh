-- 024 — Durable notification outbox (retry, backoff, dead-letter) + safe auto-release runner.
-- CANDIDATE ONLY. No cron is created here; the runner is a function only service_role can execute.
-- Payloads carry ids, dates, statuses and amounts only — never names, phones or e-mails. The worker
-- resolves the recipient's address server-side at send time.

DO $$ BEGIN CREATE TYPE public.outbox_channel AS ENUM ('in_app','email');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.outbox_status AS ENUM ('pending','sending','sent','failed','dead');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key       text NOT NULL,
  channel         public.outbox_channel NOT NULL,
  recipient_user  uuid NOT NULL,
  recipient_role  text NOT NULL CHECK (recipient_role IN ('customer','vendor','admin')),
  template        text NOT NULL,
  locale          text NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar','en')),
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          public.outbox_status NOT NULL DEFAULT 'pending',
  attempts        int NOT NULL DEFAULT 0,
  max_attempts    int NOT NULL DEFAULT 6,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until    timestamptz,
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz,
  UNIQUE (event_key, channel, recipient_user)
);
CREATE INDEX IF NOT EXISTS notification_outbox_due_idx ON public.notification_outbox (next_attempt_at) WHERE status IN ('pending','failed','sending');
GRANT ALL ON public.notification_outbox TO service_role;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;   -- clients never read the queue directly

-- refuse personal data in payloads (defence in depth)
CREATE OR REPLACE FUNCTION public.outbox_payload_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payload ?| ARRAY['phone','email','customer_phone','customer_name','iban','display_name','name']
     OR NEW.payload::text ~ '\+?9665[0-9]{8}' OR NEW.payload::text ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' THEN
    RAISE EXCEPTION 'outbox_payload_contains_personal_data';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_outbox_payload_guard ON public.notification_outbox;
CREATE TRIGGER trg_outbox_payload_guard BEFORE INSERT OR UPDATE OF payload ON public.notification_outbox
  FOR EACH ROW EXECUTE FUNCTION public.outbox_payload_guard();

CREATE OR REPLACE FUNCTION public.outbox_enqueue(_key text, _user uuid, _role text, _template text, _payload jsonb,
  _channels public.outbox_channel[] DEFAULT ARRAY['in_app','email']::public.outbox_channel[])
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.outbox_channel; n int := 0; k int;
BEGIN
  IF _user IS NULL THEN RETURN 0; END IF;
  FOREACH c IN ARRAY _channels LOOP
    INSERT INTO public.notification_outbox (event_key, channel, recipient_user, recipient_role, template, payload)
    VALUES (_key, c, _user, _role, _template, COALESCE(_payload, '{}'::jsonb))
    ON CONFLICT (event_key, channel, recipient_user) DO NOTHING;
    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  END LOOP;
  RETURN n;
EXCEPTION WHEN others THEN
  -- the business action must never fail because a notice could not be queued
  INSERT INTO public.notification_delivery_failures (user_id, type, title, body, error, source)
  VALUES (_user, 'general', _template, NULL, left(SQLERRM, 300), 'outbox_enqueue');
  RETURN 0;
END $$;
REVOKE ALL ON FUNCTION public.outbox_enqueue(text, uuid, text, text, jsonb, public.outbox_channel[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.outbox_enqueue(text, uuid, text, text, jsonb, public.outbox_channel[]) TO service_role;

-- booking status changes (018 history = one row per real transition → natural idempotency key)
CREATE OR REPLACE FUNCTION public.outbox_on_booking_history() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.bookings%ROWTYPE; vu uuid; p jsonb;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = NEW.booking_id;
  SELECT user_id INTO vu FROM public.vendors WHERE id = b.vendor_id;
  p := jsonb_build_object('booking_id', b.id, 'event_date', b.event_date, 'from', NEW.from_status, 'to', NEW.to_status,
                          'section', b.booking_section, 'start_time', b.start_time, 'end_time', b.end_time);
  IF NEW.from_status IS NULL THEN
    PERFORM public.outbox_enqueue('bsh:' || NEW.id, vu, 'vendor', 'booking_request', p);
  ELSE
    PERFORM public.outbox_enqueue('bsh:' || NEW.id, b.customer_id, 'customer', 'booking_' || NEW.to_status, p);
    IF NEW.actor_role <> 'vendor' THEN
      PERFORM public.outbox_enqueue('bsh:' || NEW.id, vu, 'vendor', 'booking_' || NEW.to_status, p);
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_outbox_on_booking_history ON public.booking_status_history;
CREATE TRIGGER trg_outbox_on_booking_history AFTER INSERT ON public.booking_status_history
  FOR EACH ROW EXECUTE FUNCTION public.outbox_on_booking_history();

CREATE OR REPLACE FUNCTION public.outbox_on_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE vu uuid; p jsonb;
BEGIN
  SELECT user_id INTO vu FROM public.vendors WHERE id = NEW.vendor_id;
  p := jsonb_build_object('booking_id', NEW.booking_id, 'payment_id', NEW.id, 'amount', NEW.amount, 'status', NEW.status);
  IF TG_OP = 'INSERT' THEN
    PERFORM public.outbox_enqueue('pay:' || NEW.id || ':received', NEW.customer_id, 'customer', 'payment_received', p);
    PERFORM public.outbox_enqueue('pay:' || NEW.id || ':received', vu, 'vendor', 'payment_received', p);
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'released' THEN
    PERFORM public.outbox_enqueue('pay:' || NEW.id || ':released', vu, 'vendor', 'payment_released',
      p || jsonb_build_object('vendor_net', NEW.vendor_net));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_outbox_on_payment ON public.payments;
CREATE TRIGGER trg_outbox_on_payment AFTER INSERT OR UPDATE OF status ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.outbox_on_payment();

CREATE OR REPLACE FUNCTION public.outbox_on_refund() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.bookings%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN RETURN NEW; END IF;
  SELECT * INTO b FROM public.bookings WHERE id = NEW.booking_id;
  PERFORM public.outbox_enqueue('refund:' || NEW.id || ':' || NEW.status, b.customer_id, 'customer', 'refund_' || NEW.status,
    jsonb_build_object('booking_id', b.id, 'refund_id', NEW.id, 'amount', NEW.amount, 'kind', NEW.kind, 'status', NEW.status));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_outbox_on_refund ON public.payment_refunds;
CREATE TRIGGER trg_outbox_on_refund AFTER INSERT OR UPDATE OF status ON public.payment_refunds
  FOR EACH ROW EXECUTE FUNCTION public.outbox_on_refund();

-- in-app notices that failed in notify_safe (018) are retried through the outbox as well
CREATE OR REPLACE FUNCTION public.notify_safe(_user uuid, _type public.notification_type, _title text, _body text, _source text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE fid uuid;
BEGIN
  IF _user IS NULL THEN RETURN; END IF;
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body) VALUES (_user, _type, _title, _body);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.notification_delivery_failures (user_id, type, title, body, error, source)
    VALUES (_user, _type::text, _title, _body, left(SQLERRM, 300), _source) RETURNING id INTO fid;
    PERFORM public.outbox_enqueue('ndf:' || fid, _user, 'customer', 'in_app_retry',
      jsonb_build_object('failure_id', fid, 'type', _type::text), ARRAY['in_app']::public.outbox_channel[]);
  END;
END; $$;

-- ---------- worker API (service_role only) ----------
CREATE OR REPLACE FUNCTION public.outbox_claim(_limit int DEFAULT 20, _lease_seconds int DEFAULT 120)
RETURNS SETOF public.notification_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  RETURN QUERY
  UPDATE public.notification_outbox o SET status = 'sending', attempts = o.attempts + 1,
         locked_until = now() + make_interval(secs => GREATEST(_lease_seconds, 10))
   WHERE o.id IN (SELECT x.id FROM public.notification_outbox x
                   WHERE (x.status IN ('pending','failed') AND x.next_attempt_at <= now())
                      OR (x.status = 'sending' AND x.locked_until < now())          -- crashed worker: lease expired
                   ORDER BY x.next_attempt_at LIMIT LEAST(GREATEST(_limit,1), 100)
                   FOR UPDATE SKIP LOCKED)
  RETURNING o.*;
END $$;

CREATE OR REPLACE FUNCTION public.outbox_complete(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o public.notification_outbox%ROWTYPE;
BEGIN
  SELECT * INTO o FROM public.notification_outbox WHERE id = _id FOR UPDATE;
  IF o.id IS NULL OR o.status = 'sent' THEN RETURN; END IF;     -- idempotent
  IF o.channel = 'in_app' AND o.template = 'in_app_retry' THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    SELECT f.user_id, f.type::public.notification_type, f.title, f.body FROM public.notification_delivery_failures f
     WHERE f.id = (o.payload->>'failure_id')::uuid AND f.retried_at IS NULL;
    UPDATE public.notification_delivery_failures SET retried_at = now() WHERE id = (o.payload->>'failure_id')::uuid;
  END IF;
  UPDATE public.notification_outbox SET status = 'sent', sent_at = now(), locked_until = NULL, last_error = NULL WHERE id = _id;
END $$;

CREATE OR REPLACE FUNCTION public.outbox_fail(_id uuid, _error text) RETURNS public.outbox_status
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o public.notification_outbox%ROWTYPE; st public.outbox_status;
BEGIN
  SELECT * INTO o FROM public.notification_outbox WHERE id = _id FOR UPDATE;
  IF o.id IS NULL OR o.status IN ('sent','dead') THEN RETURN o.status; END IF;
  st := CASE WHEN o.attempts >= o.max_attempts THEN 'dead' ELSE 'failed' END;
  UPDATE public.notification_outbox
     SET status = st, locked_until = NULL,
         -- exponential backoff: 1, 2, 4, 8 … minutes, capped at 6 hours
         next_attempt_at = now() + LEAST(make_interval(mins => power(2, GREATEST(o.attempts - 1, 0))::int), interval '6 hours'),
         -- error text is scrubbed of digit runs and addresses before storage
         last_error = left(regexp_replace(regexp_replace(COALESCE(_error,'error'), '[0-9]{4,}', '#', 'g'), '[^ ]+@[^ ]+', '<addr>', 'g'), 300)
   WHERE id = _id;
  RETURN st;
END $$;

CREATE OR REPLACE FUNCTION public.admin_outbox_requeue(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  UPDATE public.notification_outbox SET status = 'pending', attempts = 0, next_attempt_at = now(), last_error = NULL
   WHERE id = _id AND status = 'dead';
END $$;

CREATE OR REPLACE FUNCTION public.admin_outbox_overview(_limit int DEFAULT 50)
RETURNS TABLE(id uuid, template text, channel text, recipient_role text, status text, attempts int,
              next_attempt_at timestamptz, last_error text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY SELECT o.id, o.template, o.channel::text, o.recipient_role, o.status::text, o.attempts, o.next_attempt_at, o.last_error, o.created_at
    FROM public.notification_outbox o
   ORDER BY (o.status = 'dead') DESC, o.created_at DESC LIMIT LEAST(GREATEST(_limit,1), 200);
END $$;

REVOKE ALL ON FUNCTION public.outbox_claim(int, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.outbox_complete(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.outbox_fail(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.outbox_claim(int, int) TO service_role;
GRANT EXECUTE ON FUNCTION public.outbox_complete(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.outbox_fail(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_outbox_requeue(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_outbox_overview(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_outbox_requeue(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_outbox_overview(int) TO authenticated;

-- ---------- auto release of HELD PAYMENTS (escrow → partner) ----------
-- Source meaning: platform_settings.auto_release_days is the number of days after a COMPLETED event
-- before a held payment may be released to the partner (the admin "release" button does this by hand
-- today). It never touches bookings, calendar holds, invoices or manual entries.
CREATE TABLE IF NOT EXISTS public.payment_release_runs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dry_run     boolean NOT NULL,
  run_date    date NOT NULL,
  days_setting int,
  considered  int NOT NULL DEFAULT 0,
  released    int NOT NULL DEFAULT 0,
  outcome     text NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.payment_release_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id     uuid NOT NULL REFERENCES public.payment_release_runs(id) ON DELETE RESTRICT,
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  booking_id uuid NOT NULL,
  decision   text NOT NULL CHECK (decision IN ('released','would_release','skipped')),
  reason     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payment_release_runs, public.payment_release_log TO authenticated;
GRANT ALL ON public.payment_release_runs, public.payment_release_log TO service_role;
ALTER TABLE public.payment_release_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_release_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read release runs" ON public.payment_release_runs;
CREATE POLICY "admins read release runs" ON public.payment_release_runs FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
DROP POLICY IF EXISTS "admins read release log" ON public.payment_release_log;
CREATE POLICY "admins read release log" ON public.payment_release_log FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.release_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'release_log_append_only'; END $$;
DROP TRIGGER IF EXISTS trg_release_log_append_only ON public.payment_release_log;
CREATE TRIGGER trg_release_log_append_only BEFORE UPDATE OR DELETE ON public.payment_release_log
  FOR EACH ROW EXECUTE FUNCTION public.release_log_append_only();

CREATE OR REPLACE FUNCTION public.auto_release_candidates(_today date)
RETURNS TABLE(payment_id uuid, booking_id uuid, eligible boolean, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH s AS (SELECT auto_release_days AS d FROM public.platform_settings ORDER BY updated_at DESC LIMIT 1)
  SELECT p.id, p.booking_id,
         (r.reason = 'eligible'), r.reason
    FROM public.payments p JOIN public.bookings b ON b.id = p.booking_id
    JOIN public.vendors v ON v.id = p.vendor_id CROSS JOIN s
    CROSS JOIN LATERAL (SELECT CASE
      WHEN s.d IS NULL OR s.d <= 0 THEN 'disabled_by_setting'
      WHEN b.status <> 'completed' THEN 'booking_not_completed'
      WHEN b.event_date + s.d > _today THEN 'waiting_period'
      WHEN EXISTS (SELECT 1 FROM public.payment_refunds x WHERE x.payment_id = p.id AND x.status IN ('requested','approved','completed')) THEN 'refund_or_chargeback_on_payment'
      WHEN EXISTS (SELECT 1 FROM public.incident_reports x WHERE x.booking_id = b.id AND x.status IN ('open','in_review')) THEN 'open_incident'
      WHEN EXISTS (SELECT 1 FROM public.emergency_requests x WHERE x.booking_id = b.id AND x.status IN ('open','in_progress')) THEN 'open_emergency'
      WHEN NOT v.active OR v.suspended_at IS NOT NULL OR v.approval_status <> 'approved' THEN 'partner_not_active'
      WHEN COALESCE(btrim(v.iban), '') = '' THEN 'missing_payout_details'
      ELSE 'eligible' END AS reason) r
   WHERE p.status = 'held' $$;
REVOKE ALL ON FUNCTION public.auto_release_candidates(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_release_candidates(date) TO service_role;

CREATE OR REPLACE FUNCTION public.run_auto_release(_dry_run boolean DEFAULT true, _today date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE run uuid; c record; today date := COALESCE(_today, (now() AT TIME ZONE 'Asia/Riyadh')::date);
        dset int; n int := 0; rel int := 0; still text;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('tklh_auto_release')) THEN
    INSERT INTO public.payment_release_runs (dry_run, run_date, outcome, finished_at) VALUES (_dry_run, today, 'already_running', now()) RETURNING id INTO run;
    RETURN run;
  END IF;
  SELECT auto_release_days INTO dset FROM public.platform_settings ORDER BY updated_at DESC LIMIT 1;
  INSERT INTO public.payment_release_runs (dry_run, run_date, days_setting, outcome) VALUES (_dry_run, today, dset, 'running') RETURNING id INTO run;
  FOR c IN SELECT * FROM public.auto_release_candidates(today) LOOP
    n := n + 1;
    IF NOT c.eligible THEN
      INSERT INTO public.payment_release_log (run_id, payment_id, booking_id, decision, reason) VALUES (run, c.payment_id, c.booking_id, 'skipped', c.reason);
      CONTINUE;
    END IF;
    IF _dry_run THEN
      INSERT INTO public.payment_release_log (run_id, payment_id, booking_id, decision, reason) VALUES (run, c.payment_id, c.booking_id, 'would_release', 'eligible');
      CONTINUE;
    END IF;
    -- re-check under a row lock: a refund or incident may have arrived since the scan
    PERFORM 1 FROM public.payments WHERE id = c.payment_id AND status = 'held' FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN
      INSERT INTO public.payment_release_log (run_id, payment_id, booking_id, decision, reason) VALUES (run, c.payment_id, c.booking_id, 'skipped', 'locked_or_changed');
      CONTINUE;
    END IF;
    SELECT x.reason INTO still FROM public.auto_release_candidates(today) x WHERE x.payment_id = c.payment_id;
    IF still IS DISTINCT FROM 'eligible' THEN
      INSERT INTO public.payment_release_log (run_id, payment_id, booking_id, decision, reason) VALUES (run, c.payment_id, c.booking_id, 'skipped', COALESCE(still, 'changed'));
      CONTINUE;
    END IF;
    UPDATE public.payments SET status = 'released', released_at = now(), released_by = NULL WHERE id = c.payment_id AND status = 'held';
    INSERT INTO public.payment_release_log (run_id, payment_id, booking_id, decision, reason) VALUES (run, c.payment_id, c.booking_id, 'released', 'eligible');
    rel := rel + 1;
  END LOOP;
  UPDATE public.payment_release_runs SET considered = n, released = rel, finished_at = now(),
         outcome = CASE WHEN dset IS NULL OR dset <= 0 THEN 'disabled_by_setting' WHEN _dry_run THEN 'dry_run' ELSE 'completed' END
   WHERE id = run;
  RETURN run;
END $$;
REVOKE ALL ON FUNCTION public.run_auto_release(boolean, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_auto_release(boolean, date) TO service_role;

-- admins may PREVIEW (dry run) only — the real run is the scheduled service_role job
CREATE OR REPLACE FUNCTION public.admin_preview_auto_release()
RETURNS TABLE(payment_id uuid, booking_id uuid, eligible boolean, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY SELECT * FROM public.auto_release_candidates((now() AT TIME ZONE 'Asia/Riyadh')::date);
END $$;
REVOKE ALL ON FUNCTION public.admin_preview_auto_release() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_preview_auto_release() TO authenticated;
