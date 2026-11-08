-- 022 — Refund ledger (closes F6a in isolation). CANDIDATE ONLY — never applied to production.
-- Depends on: 001–021 (payments, vendor_invoices, 018 booking lifecycle, 020 audit).
-- Principles:
--  * Captured payments are never rewritten: a refund is its own append-only ledger row.
--  * Money figures on bookings/invoices are DERIVED from payments + completed refunds, recomputed by
--    one function, so paid / refunded / net can never drift.
--  * Nothing here moves money. "completed" only records that the refund was executed outside the app.
--  * Idempotency: every refund carries a unique key; payments may carry a unique (booking, reference).

-- PRECONDITION before production (must return 0 rows, otherwise the unique index below fails):
--   select booking_id, reference, count(*) from public.payments where reference is not null
--   group by 1,2 having count(*) > 1;

DO $$ BEGIN CREATE TYPE public.refund_status AS ENUM ('requested','approved','completed','failed','voided');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.refund_kind AS ENUM ('refund','chargeback');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.bookings        ADD COLUMN IF NOT EXISTS refunded_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.bookings        ADD COLUMN IF NOT EXISTS refund_pending_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.vendor_invoices ADD COLUMN IF NOT EXISTS refunded_amount numeric NOT NULL DEFAULT 0;
-- Partners may record an off-platform deposit by editing paid_amount directly (018 allows it within the
-- total). That part is kept separately so a later payment/refund recompute never erases it.
ALTER TABLE public.bookings        ADD COLUMN IF NOT EXISTS offline_paid_amount numeric NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.bookings.offline_paid_amount IS 'Deposits the partner recorded by hand (not a platform payment, never refunded by the ledger).';
COMMENT ON COLUMN public.bookings.paid_amount IS 'NET received = captured platform payments − completed refunds + offline_paid_amount (derived, 022).';
COMMENT ON COLUMN public.bookings.refunded_amount IS 'Completed refunds/chargebacks (derived, 022).';
COMMENT ON COLUMN public.bookings.refund_pending_amount IS 'Requested/approved refunds not yet executed (derived, 022).';

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id       uuid NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  booking_id       uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  kind             public.refund_kind NOT NULL DEFAULT 'refund',
  amount           numeric(12,2) NOT NULL CHECK (amount > 0),
  currency         text NOT NULL DEFAULT 'SAR' CHECK (currency = 'SAR'),
  status           public.refund_status NOT NULL DEFAULT 'requested',
  reason           text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  idempotency_key  text NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 8 AND 120),
  provider_reference text,
  failure_reason   text,
  requested_by     uuid,
  decided_by       uuid,
  completed_by     uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  decided_at       timestamptz,
  completed_at     timestamptz
);
CREATE INDEX IF NOT EXISTS payment_refunds_payment_idx ON public.payment_refunds (payment_id);
CREATE INDEX IF NOT EXISTS payment_refunds_booking_idx ON public.payment_refunds (booking_id);
GRANT SELECT ON public.payment_refunds TO authenticated;
GRANT ALL ON public.payment_refunds TO service_role;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "refunds readable by stakeholders" ON public.payment_refunds;
CREATE POLICY "refunds readable by stakeholders" ON public.payment_refunds FOR SELECT TO authenticated USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND b.customer_id = (SELECT auth.uid()))
  OR EXISTS (SELECT 1 FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
              WHERE b.id = booking_id AND v.user_id = (SELECT auth.uid())));
-- No INSERT/UPDATE/DELETE policy: writes only through the functions below.

-- Provider webhook events (mock provider in isolation): one row per provider event id.
CREATE TABLE IF NOT EXISTS public.payment_provider_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider    text NOT NULL,
  event_id    text NOT NULL,
  event_type  text NOT NULL,
  payment_id  uuid REFERENCES public.payments(id) ON DELETE RESTRICT,
  amount      numeric(12,2),
  outcome     text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);
GRANT ALL ON public.payment_provider_events TO service_role;
ALTER TABLE public.payment_provider_events ENABLE ROW LEVEL SECURITY;  -- no policy = clients locked out

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_booking_reference
  ON public.payments (booking_id, reference) WHERE reference IS NOT NULL;

-- ---------- immutability + forward-only transitions ----------
CREATE OR REPLACE FUNCTION public.payment_refund_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'refund_immutable: ledger rows are never deleted'; END IF;
  IF NEW.payment_id <> OLD.payment_id OR NEW.booking_id <> OLD.booking_id OR NEW.amount <> OLD.amount
     OR NEW.kind <> OLD.kind OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'refund_immutable: amount/payment/key cannot change';
  END IF;
  IF NEW.status <> OLD.status AND NOT (
       (OLD.status = 'requested' AND NEW.status IN ('approved','voided'))
    OR (OLD.status = 'approved'  AND NEW.status IN ('completed','failed','voided'))) THEN
    RAISE EXCEPTION 'refund_transition_not_allowed: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_payment_refund_guard ON public.payment_refunds;
CREATE TRIGGER trg_payment_refund_guard BEFORE UPDATE OR DELETE ON public.payment_refunds
  FOR EACH ROW EXECUTE FUNCTION public.payment_refund_guard();

-- ---------- derived money (single source of truth) ----------
-- Per payment: refunded = completed ledger rows; a legacy payment whose status was set to 'refunded'
-- directly (old admin path) counts as fully refunded. Never both: least(amount, greatest(...)).
CREATE OR REPLACE FUNCTION public.booking_money(_booking_id uuid)
RETURNS TABLE(paid numeric, refunded numeric, refund_pending numeric, net numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH p AS (
    SELECT py.id, py.amount, py.status,
           COALESCE((SELECT sum(r.amount) FROM public.payment_refunds r WHERE r.payment_id = py.id AND r.status = 'completed'), 0) AS done,
           COALESCE((SELECT sum(r.amount) FROM public.payment_refunds r WHERE r.payment_id = py.id AND r.status IN ('requested','approved')), 0) AS pend
      FROM public.payments py
     WHERE py.booking_id = _booking_id AND py.status IN ('held','released','refunded'))
  SELECT round(COALESCE(sum(amount),0), 2),
         round(COALESCE(sum(LEAST(amount, GREATEST(done, CASE WHEN status = 'refunded' THEN amount ELSE 0 END))),0), 2),
         round(COALESCE(sum(CASE WHEN status = 'refunded' THEN 0 ELSE pend END),0), 2),
         round(COALESCE(sum(amount),0) - COALESCE(sum(LEAST(amount, GREATEST(done, CASE WHEN status = 'refunded' THEN amount ELSE 0 END))),0), 2)
    FROM p $$;
REVOKE ALL ON FUNCTION public.booking_money(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_money(uuid) TO service_role;

-- direct edits of paid_amount (partner, legacy admin) are tracked as the offline part
CREATE OR REPLACE FUNCTION public.track_offline_paid() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF COALESCE(current_setting('tklh.money_recompute', true), '') = 'on' THEN RETURN NEW; END IF;
  IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
    NEW.offline_paid_amount := GREATEST(0, COALESCE(OLD.offline_paid_amount,0) + COALESCE(NEW.paid_amount,0) - COALESCE(OLD.paid_amount,0));
  END IF;
  NEW.refunded_amount := OLD.refunded_amount;                 -- derived only
  NEW.refund_pending_amount := OLD.refund_pending_amount;     -- derived only
  NEW.offline_paid_amount := CASE WHEN NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN NEW.offline_paid_amount ELSE OLD.offline_paid_amount END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_track_offline_paid ON public.bookings;
CREATE TRIGGER trg_track_offline_paid BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.track_offline_paid();

CREATE OR REPLACE FUNCTION public.recompute_booking_money(_booking_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m record; off numeric; tot numeric;
BEGIN
  SELECT * INTO m FROM public.booking_money(_booking_id);
  SELECT offline_paid_amount INTO off FROM public.bookings WHERE id = _booking_id;
  PERFORM set_config('tklh.money_recompute', 'on', true);
  UPDATE public.bookings
     SET paid_amount = m.net + COALESCE(off,0), refunded_amount = m.refunded, refund_pending_amount = m.refund_pending, updated_at = now()
   WHERE id = _booking_id
     AND (paid_amount, refunded_amount, refund_pending_amount) IS DISTINCT FROM (m.net + COALESCE(off,0), m.refunded, m.refund_pending);
  PERFORM set_config('tklh.money_recompute', '', true);
  m.net := m.net + COALESCE(off,0);
  -- cancelled invoices keep their status and paid figure (history); only the refund figure is shown
  UPDATE public.vendor_invoices SET refunded_amount = m.refunded, updated_at = now()
   WHERE booking_id = _booking_id AND status = 'cancelled' AND refunded_amount IS DISTINCT FROM m.refunded;
  UPDATE public.vendor_invoices
     SET paid_amount = LEAST(m.net, total),
         refunded_amount = m.refunded,
         status = CASE WHEN m.net >= total - 0.5 AND total > 0 THEN 'paid'
                       WHEN m.net > 0 THEN 'deposit'
                       WHEN m.refunded > 0 THEN 'refunded'
                       ELSE 'unpaid' END,
         paid_in_full_at = CASE WHEN m.net >= total - 0.5 AND total > 0 THEN COALESCE(paid_in_full_at, now()) ELSE NULL END,
         updated_at = now()
   WHERE booking_id = _booking_id AND status <> 'cancelled';
END $$;
REVOKE ALL ON FUNCTION public.recompute_booking_money(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_booking_money(uuid) TO service_role;

-- replaces the additive "+ amount" trigger: payments now recompute instead of incrementing
CREATE OR REPLACE FUNCTION public.apply_payment_to_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.recompute_booking_money(NEW.booking_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_payment_status_recompute ON public.payments;
CREATE TRIGGER trg_payment_status_recompute AFTER UPDATE OF status ON public.payments
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.apply_payment_to_booking();

CREATE OR REPLACE FUNCTION public.refund_recompute() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN PERFORM public.recompute_booking_money(NEW.booking_id); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_refund_recompute ON public.payment_refunds;
CREATE TRIGGER trg_refund_recompute AFTER INSERT OR UPDATE OF status ON public.payment_refunds
  FOR EACH ROW EXECUTE FUNCTION public.refund_recompute();

-- 018's lifecycle guard, unchanged except for the derived-money early return (copied verbatim otherwise)
CREATE OR REPLACE FUNCTION public.booking_lifecycle_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r text := public.booking_actor_role(OLD.vendor_id, OLD.customer_id);
BEGIN
  -- 022: the ledger recompute only rewrites derived money columns; nothing else may change with it
  IF COALESCE(current_setting('tklh.money_recompute', true), '') = 'on'
     AND (to_jsonb(NEW) - ARRAY['paid_amount','refunded_amount','refund_pending_amount','updated_at'])
       = (to_jsonb(OLD) - ARRAY['paid_amount','refunded_amount','refund_pending_amount','updated_at']) THEN
    RETURN NEW;
  END IF;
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

-- validate_payment_amount keeps reading bookings.paid_amount, which is now NET — so after a refund the
-- customer may pay again up to the total, never above it.

-- ---------- idempotent payment recording ----------
CREATE OR REPLACE FUNCTION public.record_booking_payment(_booking_id uuid, _amount numeric, _method payment_method, _reference text DEFAULT NULL::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b public.bookings%ROWTYPE; s RECORD; pid uuid; ex public.payments%ROWTYPE;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحجز غير موجود'; END IF;
  IF NOT (public.has_role(auth.uid(),'admin')
          OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id AND v.user_id = auth.uid())) THEN
    RAISE EXCEPTION 'غير مصرح بتسجيل الدفعات';
  END IF;
  IF _reference IS NOT NULL THEN
    SELECT * INTO ex FROM public.payments WHERE booking_id = _booking_id AND reference = _reference;
    IF FOUND THEN
      IF ex.amount = round(_amount, 2) AND ex.method = _method THEN RETURN ex.id; END IF;   -- replay
      RAISE EXCEPTION 'payment_reference_conflict: reference already used with different details';
    END IF;
  END IF;
  IF b.status <> 'confirmed' AND b.status <> 'completed' THEN
    RAISE EXCEPTION 'لا تُسجّل دفعة إلا على حجز مؤكد';
  END IF;
  IF _method = 'mock' THEN RAISE EXCEPTION 'طريقة الدفع غير مقبولة'; END IF;
  SELECT * INTO s FROM public.compute_payment_split(round(_amount, 2));
  INSERT INTO public.payments (booking_id, customer_id, vendor_id, amount, vat_amount, platform_fee, vendor_net, total_charged, method, status, reference)
  VALUES (b.id, b.customer_id, b.vendor_id, round(_amount, 2), s.vat, s.platform_fee, s.vendor_net, round(_amount, 2), _method, 'held', _reference)
  RETURNING id INTO pid;
  RETURN pid;
END; $function$;

-- ---------- refund lifecycle (admin only; service_role for the provider runner) ----------
CREATE OR REPLACE FUNCTION public.refund_actor_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(current_setting('role', true), '') = 'service_role' OR public.has_role(auth.uid(), 'admin') $$;
REVOKE ALL ON FUNCTION public.refund_actor_ok() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.request_refund(_payment_id uuid, _amount numeric, _reason text, _idempotency_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.payments%ROWTYPE; ex public.payment_refunds%ROWTYPE; used numeric; amt numeric := round(_amount, 2); rid uuid;
BEGIN
  IF NOT public.refund_actor_ok() THEN RAISE EXCEPTION 'not_authorized: only an administrator can request a refund'; END IF;
  SELECT * INTO ex FROM public.payment_refunds WHERE idempotency_key = _idempotency_key;
  IF FOUND THEN
    IF ex.payment_id = _payment_id AND ex.amount = amt AND ex.kind = 'refund' THEN RETURN ex.id; END IF;
    RAISE EXCEPTION 'idempotency_conflict: key already used for a different refund';
  END IF;
  SELECT * INTO p FROM public.payments WHERE id = _payment_id FOR UPDATE;   -- serialises concurrent requests
  IF NOT FOUND THEN RAISE EXCEPTION 'payment_not_found'; END IF;
  IF p.status NOT IN ('held','released') THEN RAISE EXCEPTION 'payment_not_refundable: status %', p.status; END IF;
  IF amt <= 0 THEN RAISE EXCEPTION 'refund_amount_invalid'; END IF;
  SELECT COALESCE(sum(amount), 0) INTO used FROM public.payment_refunds
   WHERE payment_id = _payment_id AND status IN ('requested','approved','completed');
  IF used + amt > p.amount THEN RAISE EXCEPTION 'refund_exceeds_payment: % already reserved of %', used, p.amount; END IF;
  INSERT INTO public.payment_refunds (payment_id, booking_id, amount, reason, idempotency_key, requested_by)
  VALUES (p.id, p.booking_id, amt, btrim(_reason), _idempotency_key, auth.uid()) RETURNING id INTO rid;
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.decide_refund(_refund_id uuid, _to public.refund_status, _note text DEFAULT NULL, _provider_reference text DEFAULT NULL)
RETURNS public.refund_status LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.payment_refunds%ROWTYPE;
BEGIN
  IF NOT public.refund_actor_ok() THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT * INTO r FROM public.payment_refunds WHERE id = _refund_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'refund_not_found'; END IF;
  IF r.status = _to THEN RETURN r.status; END IF;               -- idempotent replay
  IF _to = 'completed' AND COALESCE(btrim(_provider_reference), '') = '' THEN
    RAISE EXCEPTION 'provider_reference_required: record the external refund reference';
  END IF;
  IF _to IN ('failed','voided') AND COALESCE(btrim(_note), '') = '' THEN RAISE EXCEPTION 'reason_required'; END IF;
  UPDATE public.payment_refunds SET status = _to,
         decided_by = CASE WHEN _to IN ('approved','voided') THEN auth.uid() ELSE decided_by END,
         decided_at = CASE WHEN _to IN ('approved','voided') THEN now() ELSE decided_at END,
         completed_by = CASE WHEN _to IN ('completed','failed') THEN auth.uid() ELSE completed_by END,
         completed_at = CASE WHEN _to IN ('completed','failed') THEN now() ELSE completed_at END,
         provider_reference = COALESCE(_provider_reference, provider_reference),
         failure_reason = CASE WHEN _to IN ('failed','voided') THEN left(_note, 300) ELSE failure_reason END
   WHERE id = _refund_id;
  RETURN _to;
END $$;

-- Chargebacks arrive from the provider (webhook) — completed on arrival, idempotent per provider event.
CREATE OR REPLACE FUNCTION public.ingest_payment_event(_provider text, _event_id text, _type text, _payment_id uuid, _amount numeric)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.payments%ROWTYPE; used numeric; outcome text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.payment_provider_events WHERE provider = _provider AND event_id = _event_id) THEN
    RETURN 'duplicate_ignored';
  END IF;
  SELECT * INTO p FROM public.payments WHERE id = _payment_id FOR UPDATE;
  IF NOT FOUND THEN outcome := 'unknown_payment';
  ELSIF _type = 'chargeback' THEN
    SELECT COALESCE(sum(amount),0) INTO used FROM public.payment_refunds WHERE payment_id = p.id AND status IN ('requested','approved','completed');
    IF used + round(_amount,2) > p.amount THEN outcome := 'rejected_exceeds_payment';
    ELSE
      INSERT INTO public.payment_refunds (payment_id, booking_id, kind, amount, status, reason, idempotency_key, provider_reference, completed_at)
      VALUES (p.id, p.booking_id, 'chargeback', round(_amount,2), 'requested', 'chargeback from provider', _provider || ':' || _event_id, _event_id, NULL);
      UPDATE public.payment_refunds SET status = 'approved' WHERE idempotency_key = _provider || ':' || _event_id;
      UPDATE public.payment_refunds SET status = 'completed', completed_at = now() WHERE idempotency_key = _provider || ':' || _event_id;
      outcome := 'chargeback_recorded';
    END IF;
  ELSE outcome := 'ignored_type';
  END IF;
  INSERT INTO public.payment_provider_events (provider, event_id, event_type, payment_id, amount, outcome)
  VALUES (_provider, _event_id, _type, CASE WHEN p.id IS NULL THEN NULL ELSE p.id END, round(_amount,2), outcome);
  RETURN outcome;
END $$;

-- Admin view: figures for one booking, without personal data.
CREATE OR REPLACE FUNCTION public.admin_booking_money(_booking_id uuid)
RETURNS TABLE(paid numeric, refunded numeric, refund_pending numeric, net numeric, offline numeric, total numeric, refunds jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY SELECT m.paid, m.refunded, m.refund_pending, m.net + b.offline_paid_amount, b.offline_paid_amount, b.total_price,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'payment_id', r.payment_id, 'kind', r.kind, 'amount', r.amount,
             'status', r.status, 'reason', r.reason, 'created_at', r.created_at, 'provider_reference', r.provider_reference)
             ORDER BY r.created_at) FROM public.payment_refunds r WHERE r.booking_id = _booking_id), '[]'::jsonb)
    FROM public.booking_money(_booking_id) m, public.bookings b WHERE b.id = _booking_id;
END $$;

REVOKE ALL ON FUNCTION public.request_refund(uuid, numeric, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decide_refund(uuid, public.refund_status, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_booking_money(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ingest_payment_event(text, text, text, uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_refund(uuid, numeric, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decide_refund(uuid, public.refund_status, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_booking_money(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_payment_event(text, text, text, uuid, numeric) TO service_role;

-- Backfill: the part of today's paid_amount not explained by platform payments is the offline part;
-- then every booking's figures are derived once (legacy 'refunded' payments now subtract).
DO $$ BEGIN
  PERFORM set_config('tklh.money_recompute', 'on', true);
  UPDATE public.bookings b SET offline_paid_amount = GREATEST(0, COALESCE(b.paid_amount,0) - COALESCE((
    SELECT sum(p.amount) FROM public.payments p WHERE p.booking_id = b.id AND p.status IN ('held','released','refunded')), 0));
  PERFORM set_config('tklh.money_recompute', '', true);
END $$;
DO $$ DECLARE b uuid; BEGIN
  FOR b IN SELECT DISTINCT booking_id FROM public.payments LOOP PERFORM public.recompute_booking_money(b); END LOOP;
END $$;
