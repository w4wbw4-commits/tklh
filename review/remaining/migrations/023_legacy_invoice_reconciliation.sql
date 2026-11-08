-- 023 — Legacy shared-invoice DETECTION + human reconciliation record. CANDIDATE ONLY.
-- Read-only towards invoices: nothing here splits, cancels, edits or re-numbers any invoice.
-- Background: before 016, a second hourly slot or a second venue section on the same day reused the
-- first booking's invoice number. Those rows still exist in production data and must be reviewed by a
-- person; 016 already stops new ones.

CREATE OR REPLACE FUNCTION public.try_jsonb(_t text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $$ BEGIN RETURN _t::jsonb; EXCEPTION WHEN others THEN RETURN NULL; END $$;

-- One row per booked ENTRY of a manual day (slot / section / whole day) with the invoice it points at.
CREATE OR REPLACE FUNCTION public.manual_invoice_entries()
RETURNS TABLE(availability_id uuid, vendor_id uuid, day date, entry text, invoice_number text, amount numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH m AS (
    SELECT va.id, va.vendor_id, va.date, va.status, va.men_status, va.women_status, public.try_jsonb(va.note) AS meta
      FROM public.vendor_availability va
     WHERE va.booking_id IS NULL AND va.status <> 'blocked')
  -- hourly slots: a slot without its own number falls back to the day's number (the legacy sharing)
  SELECT m.id, m.vendor_id, m.date, 'slot ' || (s->>'from') || COALESCE('-' || (s->>'to'), ''),
         COALESCE(NULLIF(s->>'invoice_number',''), m.meta->>'invoice_number'),
         NULLIF(s->>'amount','')::numeric
    FROM m, jsonb_array_elements(CASE WHEN jsonb_typeof(m.meta->'slots') = 'array' THEN m.meta->'slots' ELSE '[]'::jsonb END) s
   WHERE m.meta IS NOT NULL
  UNION ALL
  -- venue sections booked separately on one day
  SELECT m.id, m.vendor_id, m.date, 'section ' || sec,
         COALESCE(NULLIF(m.meta->'section_invoices'->>sec,''), m.meta->>'invoice_number'), NULL
    FROM m, unnest(ARRAY['men','women']) sec
   WHERE m.meta IS NOT NULL AND jsonb_typeof(m.meta->'slots') IS DISTINCT FROM 'array'
     AND ((sec = 'men' AND m.men_status = 'booked') OR (sec = 'women' AND m.women_status = 'booked'))
     AND m.men_status = 'booked' AND m.women_status = 'booked'
  UNION ALL
  -- a plain whole-day booking
  SELECT m.id, m.vendor_id, m.date, 'day', m.meta->>'invoice_number', NULLIF(m.meta->>'amount','')::numeric
    FROM m
   WHERE m.meta IS NOT NULL AND jsonb_typeof(m.meta->'slots') IS DISTINCT FROM 'array'
     AND NOT (COALESCE(m.men_status::text,'') = 'booked' AND COALESCE(m.women_status::text,'') = 'booked')
$$;
REVOKE ALL ON FUNCTION public.manual_invoice_entries() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manual_invoice_entries() TO service_role;

DO $$ BEGIN CREATE TYPE public.invoice_reconciliation_decision AS ENUM ('acknowledged_shared','needs_split_offline','false_positive');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.invoice_reconciliation_decisions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id  uuid NOT NULL REFERENCES public.vendor_invoices(id) ON DELETE RESTRICT,
  decision    public.invoice_reconciliation_decision NOT NULL,
  note        text NOT NULL CHECK (length(btrim(note)) BETWEEN 3 AND 500),
  snapshot    jsonb NOT NULL,          -- invoice + entries exactly as reviewed (dry-run evidence)
  decided_by  uuid NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.invoice_reconciliation_decisions TO authenticated;
GRANT ALL ON public.invoice_reconciliation_decisions TO service_role;
ALTER TABLE public.invoice_reconciliation_decisions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read reconciliation decisions" ON public.invoice_reconciliation_decisions;
CREATE POLICY "admins read reconciliation decisions" ON public.invoice_reconciliation_decisions
  FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.reconciliation_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'reconciliation_decisions_append_only'; END $$;
DROP TRIGGER IF EXISTS trg_reconciliation_append_only ON public.invoice_reconciliation_decisions;
CREATE TRIGGER trg_reconciliation_append_only BEFORE UPDATE OR DELETE ON public.invoice_reconciliation_decisions
  FOR EACH ROW EXECUTE FUNCTION public.reconciliation_append_only();

-- Detection report (admin only). proposal = per-entry split only when every entry has an amount and
-- they add up to the invoice total (±0.5); otherwise the person must decide offline.
CREATE OR REPLACE FUNCTION public.admin_legacy_shared_invoices()
RETURNS TABLE(invoice_id uuid, invoice_number text, vendor_id uuid, vendor_name text, day date, invoice_total numeric,
              invoice_status text, entries jsonb, entry_count int, proposal jsonb, proposal_balanced boolean,
              latest_decision text, decided_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY
  WITH e AS (SELECT me.* FROM public.manual_invoice_entries() me WHERE me.invoice_number IS NOT NULL),
       g AS (SELECT e.vendor_id, e.invoice_number, min(e.day) AS day, count(*)::int AS n,
                    jsonb_agg(jsonb_build_object('entry', e.entry, 'day', e.day, 'amount', e.amount) ORDER BY e.day, e.entry) AS entries,
                    bool_and(e.amount IS NOT NULL) AS all_amounts, sum(e.amount) AS amt_sum
               FROM e GROUP BY e.vendor_id, e.invoice_number HAVING count(*) > 1)
  SELECT i.id, i.invoice_number, i.vendor_id, v.business_name, g.day, i.total, i.status, g.entries, g.n,
         CASE WHEN g.all_amounts AND abs(g.amt_sum - i.total) <= 0.5 THEN g.entries ELSE NULL END,
         (g.all_amounts AND abs(g.amt_sum - i.total) <= 0.5),
         d.decision::text, d.created_at
    FROM g JOIN public.vendor_invoices i ON i.vendor_id = g.vendor_id AND i.invoice_number = g.invoice_number
    JOIN public.vendors v ON v.id = i.vendor_id
    LEFT JOIN LATERAL (SELECT x.decision, x.created_at FROM public.invoice_reconciliation_decisions x
                        WHERE x.invoice_id = i.id ORDER BY x.created_at DESC LIMIT 1) d ON true
   ORDER BY g.day, i.invoice_number;
END $$;

-- Dry run: shows exactly what a split would look like and proves nothing changes.
CREATE OR REPLACE FUNCTION public.admin_reconciliation_dry_run(_invoice_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT * INTO r FROM public.admin_legacy_shared_invoices() x WHERE x.invoice_id = _invoice_id;
  IF r.invoice_id IS NULL THEN RAISE EXCEPTION 'not_a_shared_invoice'; END IF;
  RETURN jsonb_build_object(
    'invoice_number', r.invoice_number, 'invoice_total', r.invoice_total, 'entries', r.entries,
    'proposal', r.proposal, 'proposal_balanced', r.proposal_balanced,
    'revenue_effect', 0, 'commission_effect', 0,   -- manual invoices never enter platform revenue
    'applied', false,
    'note', CASE WHEN r.proposal_balanced THEN 'split would keep the same total; apply offline after review'
                 ELSE 'amounts missing or do not add up — decide with the partner offline' END);
END $$;

CREATE OR REPLACE FUNCTION public.admin_record_invoice_reconciliation(_invoice_id uuid, _decision public.invoice_reconciliation_decision, _note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE snap jsonb; rid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  snap := public.admin_reconciliation_dry_run(_invoice_id)
          || jsonb_build_object('invoice', (SELECT to_jsonb(i) - 'customer_phone' - 'customer_vat_number' FROM public.vendor_invoices i WHERE i.id = _invoice_id));
  INSERT INTO public.invoice_reconciliation_decisions (invoice_id, decision, note, snapshot, decided_by)
  VALUES (_invoice_id, _decision, btrim(_note), snap, auth.uid()) RETURNING id INTO rid;
  RETURN rid;
END $$;

REVOKE ALL ON FUNCTION public.admin_legacy_shared_invoices() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reconciliation_dry_run(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_record_invoice_reconciliation(uuid, public.invoice_reconciliation_decision, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_legacy_shared_invoices() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reconciliation_dry_run(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_record_invoice_reconciliation(uuid, public.invoice_reconciliation_decision, text) TO authenticated;
