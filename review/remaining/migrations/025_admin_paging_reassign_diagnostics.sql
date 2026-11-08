-- 025 — Bounded admin/partner listing (keyset pagination), audited reassignment, diagnostics,
-- explicit admin grants (replaces the e-mail string auto-grant). CANDIDATE ONLY.

-- ---------- keyset pages (max 100 rows; stable order created_at DESC, id DESC) ----------
CREATE OR REPLACE FUNCTION public.admin_bookings_page(
  _status public.booking_status DEFAULT NULL, _vendor_id uuid DEFAULT NULL, _from date DEFAULT NULL, _to date DEFAULT NULL,
  _after_created timestamptz DEFAULT NULL, _after_id uuid DEFAULT NULL, _limit int DEFAULT 25)
RETURNS TABLE(id uuid, created_at timestamptz, event_date date, status text, vendor_id uuid, vendor_name text, category text,
              customer_label text, booking_section text, start_time time, end_time time, total_price numeric,
              paid_amount numeric, refunded_amount numeric, replaced_by_booking_id uuid, total_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY
  WITH f AS (SELECT b.* FROM public.bookings b
              WHERE (_status IS NULL OR b.status = _status) AND (_vendor_id IS NULL OR b.vendor_id = _vendor_id)
                AND (_from IS NULL OR b.event_date >= _from) AND (_to IS NULL OR b.event_date <= _to))
  SELECT f.id, f.created_at, f.event_date, f.status::text, f.vendor_id, v.business_name, v.category::text,
         COALESCE(p.display_name, 'عميل'), f.booking_section::text, f.start_time, f.end_time, f.total_price,
         f.paid_amount, f.refunded_amount, f.replaced_by_booking_id, (SELECT count(*) FROM f)
    FROM f JOIN public.vendors v ON v.id = f.vendor_id
    LEFT JOIN public.profiles p ON p.user_id = f.customer_id
   WHERE _after_created IS NULL OR (f.created_at, f.id) < (_after_created, _after_id)
   ORDER BY f.created_at DESC, f.id DESC
   LIMIT LEAST(GREATEST(COALESCE(_limit, 25), 1), 100);
END $$;

CREATE OR REPLACE FUNCTION public.admin_invoices_page(_vendor_id uuid DEFAULT NULL, _source text DEFAULT NULL,
  _after_created timestamptz DEFAULT NULL, _after_id uuid DEFAULT NULL, _limit int DEFAULT 25)
RETURNS TABLE(id uuid, created_at timestamptz, invoice_number text, vendor_id uuid, vendor_name text, booking_id uuid,
              source text, status text, total numeric, paid_amount numeric, refunded_amount numeric, total_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY
  WITH f AS (SELECT i.* FROM public.vendor_invoices i
              WHERE (_vendor_id IS NULL OR i.vendor_id = _vendor_id) AND (_source IS NULL OR i.source = _source))
  SELECT f.id, f.created_at, f.invoice_number, f.vendor_id, v.business_name, f.booking_id, f.source, f.status,
         f.total, f.paid_amount, f.refunded_amount, (SELECT count(*) FROM f)
    FROM f JOIN public.vendors v ON v.id = f.vendor_id
   WHERE _after_created IS NULL OR (f.created_at, f.id) < (_after_created, _after_id)
   ORDER BY f.created_at DESC, f.id DESC
   LIMIT LEAST(GREATEST(COALESCE(_limit, 25), 1), 100);
END $$;

CREATE OR REPLACE FUNCTION public.admin_vendors_page(_q text DEFAULT NULL, _category public.vendor_category DEFAULT NULL,
  _after_name text DEFAULT NULL, _after_id uuid DEFAULT NULL, _limit int DEFAULT 25)
RETURNS TABLE(id uuid, business_name text, category text, city text, approval_status text, active boolean,
              suspended boolean, created_at timestamptz, total_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY
  WITH f AS (SELECT v.* FROM public.vendors v
              WHERE (_category IS NULL OR v.category = _category)
                AND (_q IS NULL OR v.business_name ILIKE '%' || replace(replace(left(_q, 60), '%', ''), '_', '') || '%'))
  SELECT f.id, f.business_name, f.category::text, f.city, f.approval_status::text, f.active, f.suspended_at IS NOT NULL, f.created_at,
         (SELECT count(*) FROM f)
    FROM f
   WHERE _after_name IS NULL OR (f.business_name, f.id) > (_after_name, _after_id)
   ORDER BY f.business_name, f.id
   LIMIT LEAST(GREATEST(COALESCE(_limit, 25), 1), 100);
END $$;

-- Partner calendar: one bounded window (max 62 days) instead of every row ever written.
CREATE OR REPLACE FUNCTION public.partner_calendar_window(_vendor_id uuid, _from date, _to date)
RETURNS SETOF public.vendor_availability
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = _vendor_id AND v.user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _to < _from OR _to - _from > 62 THEN RAISE EXCEPTION 'window_invalid: at most 62 days'; END IF;
  RETURN QUERY SELECT * FROM public.vendor_availability WHERE vendor_id = _vendor_id AND date BETWEEN _from AND _to ORDER BY date;
END $$;

REVOKE ALL ON FUNCTION public.admin_bookings_page(public.booking_status, uuid, date, date, timestamptz, uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_invoices_page(uuid, text, timestamptz, uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_vendors_page(text, public.vendor_category, text, uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.partner_calendar_window(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_bookings_page(public.booking_status, uuid, date, date, timestamptz, uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_invoices_page(uuid, text, timestamptz, uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_vendors_page(text, public.vendor_category, text, uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.partner_calendar_window(uuid, date, date) TO authenticated;
CREATE INDEX IF NOT EXISTS bookings_created_id_idx ON public.bookings (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS vendor_invoices_created_id_idx ON public.vendor_invoices (created_at DESC, id DESC);

-- ---------- audited reassignment ----------
CREATE TABLE IF NOT EXISTS public.booking_reassignments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  old_booking_id  uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  new_booking_id  uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  old_vendor_id   uuid NOT NULL,
  new_vendor_id   uuid NOT NULL,
  reason          text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  actor_id        uuid NOT NULL,
  -- money captured on the original booking stays there (never moved between partners); a non-zero value
  -- is an open follow-up for the admin (refund it, or settle it offline) until finance_followup_closed_at
  money_on_original numeric(12,2) NOT NULL DEFAULT 0,
  finance_followup_closed_at timestamptz,
  finance_followup_note text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_reassignments TO authenticated;
GRANT ALL ON public.booking_reassignments TO service_role;
ALTER TABLE public.booking_reassignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins and customer read reassignments" ON public.booking_reassignments;
CREATE POLICY "admins and customer read reassignments" ON public.booking_reassignments FOR SELECT TO authenticated USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = old_booking_id AND b.customer_id = (SELECT auth.uid())));
CREATE OR REPLACE FUNCTION public.reassignment_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- the only permitted change: closing the money follow-up once (with a note)
  IF TG_OP = 'UPDATE' AND OLD.finance_followup_closed_at IS NULL AND NEW.finance_followup_closed_at IS NOT NULL
     AND (to_jsonb(NEW) - ARRAY['finance_followup_closed_at','finance_followup_note'])
       = (to_jsonb(OLD) - ARRAY['finance_followup_closed_at','finance_followup_note']) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'reassignments_append_only';
END $$;
DROP TRIGGER IF EXISTS trg_reassignment_append_only ON public.booking_reassignments;
CREATE TRIGGER trg_reassignment_append_only BEFORE UPDATE OR DELETE ON public.booking_reassignments
  FOR EACH ROW EXECUTE FUNCTION public.reassignment_append_only();

CREATE OR REPLACE FUNCTION public.admin_reassignment_candidates(_booking_id uuid)
RETURNS TABLE(vendor_id uuid, business_name text, state text, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.bookings%ROWTYPE; cat public.vendor_category;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'booking_not_found'; END IF;
  SELECT category INTO cat FROM public.vendors WHERE id = b.vendor_id;
  RETURN QUERY SELECT v.id, v.business_name, a.state, a.reason
    FROM public.vendors v
    CROSS JOIN LATERAL public.service_availability(v.id, NULL, b.event_date, b.start_time, b.end_time, COALESCE(b.booking_section::text, 'both')) a
   WHERE v.category = cat AND v.id <> b.vendor_id AND v.active AND v.approval_status = 'approved' AND v.suspended_at IS NULL
   ORDER BY (a.state = 'available') DESC, v.business_name;
END $$;

CREATE OR REPLACE FUNCTION public.admin_reassign_booking(_booking_id uuid, _new_vendor_id uuid, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE b public.bookings%ROWTYPE; m record; new_id uuid; ov uuid; nv uuid; rid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF COALESCE(length(btrim(_reason)), 0) < 3 THEN RAISE EXCEPTION 'reason_required'; END IF;
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF b.id IS NULL THEN RAISE EXCEPTION 'booking_not_found'; END IF;
  SELECT * INTO m FROM public.booking_money(_booking_id);
  -- money stays where it was captured: a reassignment never moves payments between partners.
  -- A pending refund must be decided first so the figures cannot change mid-reassignment.
  IF m.refund_pending > 0 THEN
    RAISE EXCEPTION 'refund_pending_on_original: decide the pending refund first (%)', m.refund_pending;
  END IF;
  new_id := public.admin_replace_booking_vendor(_booking_id, _new_vendor_id);   -- existing checks + insert triggers (conflicts, suspension)
  IF b.start_time IS NOT NULL THEN
    UPDATE public.bookings SET start_time = b.start_time, end_time = b.end_time WHERE id = new_id;
  END IF;
  INSERT INTO public.booking_reassignments (old_booking_id, new_booking_id, old_vendor_id, new_vendor_id, reason, actor_id, money_on_original)
  VALUES (_booking_id, new_id, b.vendor_id, _new_vendor_id, btrim(_reason), auth.uid(), COALESCE(b.paid_amount, 0)) RETURNING id INTO rid;
  SELECT user_id INTO ov FROM public.vendors WHERE id = b.vendor_id;
  SELECT user_id INTO nv FROM public.vendors WHERE id = _new_vendor_id;
  PERFORM public.outbox_enqueue('reassign:' || rid, b.customer_id, 'customer', 'booking_reassigned',
    jsonb_build_object('old_booking_id', _booking_id, 'new_booking_id', new_id, 'event_date', b.event_date));
  PERFORM public.outbox_enqueue('reassign:' || rid, ov, 'vendor', 'booking_reassigned_away',
    jsonb_build_object('old_booking_id', _booking_id, 'event_date', b.event_date));
  RETURN new_id;
END $$;
CREATE OR REPLACE FUNCTION public.admin_close_reassignment_followup(_id uuid, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF COALESCE(length(btrim(_note)), 0) < 3 THEN RAISE EXCEPTION 'note_required'; END IF;
  UPDATE public.booking_reassignments SET finance_followup_closed_at = now(), finance_followup_note = btrim(_note)
   WHERE id = _id AND finance_followup_closed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'followup_not_open'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_close_reassignment_followup(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_close_reassignment_followup(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_reassignment_candidates(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reassign_booking(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reassignment_candidates(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reassign_booking(uuid, uuid, text) TO authenticated;
-- the legacy entry point stays callable only through the audited wrapper
REVOKE EXECUTE ON FUNCTION public.admin_replace_booking_vendor(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ---------- diagnostics (counts only, no personal data) ----------
CREATE OR REPLACE FUNCTION public.admin_diagnostics()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN jsonb_build_object(
    'generated_at', now(),
    'bookings_by_status', (SELECT COALESCE(jsonb_object_agg(s, n), '{}') FROM (SELECT status::text s, count(*) n FROM public.bookings GROUP BY 1) x),
    'outbox_by_status', (SELECT COALESCE(jsonb_object_agg(s, n), '{}') FROM (SELECT status::text s, count(*) n FROM public.notification_outbox GROUP BY 1) x),
    'notification_failures_open', (SELECT count(*) FROM public.notification_delivery_failures WHERE retried_at IS NULL),
    'refunds_by_status', (SELECT COALESCE(jsonb_object_agg(s, n), '{}') FROM (SELECT status::text s, count(*) n FROM public.payment_refunds GROUP BY 1) x),
    'held_payments', (SELECT count(*) FROM public.payments WHERE status = 'held'),
    'last_auto_release', (SELECT to_jsonb(r) - 'id' FROM public.payment_release_runs r ORDER BY started_at DESC LIMIT 1),
    'legacy_shared_invoices', (SELECT count(*) FROM public.admin_legacy_shared_invoices()),
    'legacy_shared_invoices_undecided', (SELECT count(*) FROM public.admin_legacy_shared_invoices() WHERE latest_decision IS NULL),
    'money_drift_bookings', (SELECT count(*) FROM public.bookings b, public.booking_money(b.id) m
                               WHERE b.paid_amount <> m.net + b.offline_paid_amount OR b.refunded_amount <> m.refunded),
    'reassignments_money_followup_open', (SELECT count(*) FROM public.booking_reassignments
                                            WHERE money_on_original > 0 AND finance_followup_closed_at IS NULL),
    'suspended_partners', (SELECT count(*) FROM public.vendors WHERE suspended_at IS NOT NULL),
    'audit_chain', CASE WHEN to_regprocedure('public.admin_verify_audit_chain()') IS NULL THEN NULL
                        ELSE (SELECT to_jsonb(x) FROM public.admin_verify_audit_chain() x LIMIT 1) END);
END $$;
REVOKE ALL ON FUNCTION public.admin_diagnostics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_diagnostics() TO authenticated;

-- ---------- admin role only by explicit grant (containment C2 folded in) ----------
-- The live trigger grants admin+vendor to anyone created with one of four e-mail strings on a domain
-- TKLH does not own. Candidate: the trigger function becomes a no-op; existing admins keep their role.
CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN RETURN NEW; END $$;
COMMENT ON FUNCTION public.auto_grant_primary_admin() IS 'DEPRECATED (025): roles are never derived from e-mail text. Use admin_grant_role.';

CREATE TABLE IF NOT EXISTS public.role_grants_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, role public.app_role NOT NULL,
  action text NOT NULL CHECK (action IN ('grant','revoke')), reason text NOT NULL, actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.role_grants_log TO authenticated;
GRANT ALL ON public.role_grants_log TO service_role;
ALTER TABLE public.role_grants_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read role log" ON public.role_grants_log;
CREATE POLICY "admins read role log" ON public.role_grants_log FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.admin_grant_role(_user_id uuid, _role public.app_role, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF COALESCE(length(btrim(_reason)), 0) < 3 THEN RAISE EXCEPTION 'reason_required'; END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, _role) ON CONFLICT DO NOTHING;
  INSERT INTO public.role_grants_log (user_id, role, action, reason, actor_id) VALUES (_user_id, _role, 'grant', btrim(_reason), auth.uid());
END $$;
CREATE OR REPLACE FUNCTION public.admin_revoke_role(_user_id uuid, _role public.app_role, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF COALESCE(length(btrim(_reason)), 0) < 3 THEN RAISE EXCEPTION 'reason_required'; END IF;
  IF _role = 'admin' AND _user_id = auth.uid() THEN RAISE EXCEPTION 'cannot_revoke_own_admin'; END IF;
  IF _role = 'admin' AND (SELECT count(*) FROM public.user_roles WHERE role = 'admin') <= 1 THEN RAISE EXCEPTION 'last_admin'; END IF;
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = _role;
  INSERT INTO public.role_grants_log (user_id, role, action, reason, actor_id) VALUES (_user_id, _role, 'revoke', btrim(_reason), auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.admin_grant_role(uuid, public.app_role, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_revoke_role(uuid, public.app_role, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_role(uuid, public.app_role, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_role(uuid, public.app_role, text) TO authenticated;
