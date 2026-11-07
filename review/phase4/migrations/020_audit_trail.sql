-- Phase 4 (ISOLATED CANDIDATE — not applied to production): tamper-evident audit trail.
-- Depends on 001–019. Additive: private schema `audit` (not exposed through the API), one generic
-- capture trigger on business tables, admin/partner read functions, chain verification, retention.
--  * actor (id + role), time, table, row, action, old/new status, changed fields, redacted old/new values
--  * append-only: UPDATE/DELETE/TRUNCATE refused; every row hash-chained to the previous one
--  * privacy: personal fields are stored as '[redacted]' (only the fact that they changed is kept)
--  * retention: only the database owner/service role can purge before a cutoff; a checkpoint keeps the chain verifiable

CREATE SCHEMA IF NOT EXISTS audit;
REVOKE ALL ON SCHEMA audit FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS audit.events (
  id           bigint PRIMARY KEY,
  occurred_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id     uuid,
  actor_role   text NOT NULL,
  table_name   text NOT NULL,
  action       text NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  row_id       uuid,
  vendor_scope uuid,
  old_status   text,
  new_status   text,
  changed      text[] NOT NULL DEFAULT '{}',
  old_values   jsonb,
  new_values   jsonb,
  prev_hash    text,
  hash         text NOT NULL
);
CREATE SEQUENCE IF NOT EXISTS audit.events_id_seq OWNED BY audit.events.id;
CREATE INDEX IF NOT EXISTS audit_events_time_idx   ON audit.events (occurred_at);
CREATE INDEX IF NOT EXISTS audit_events_row_idx    ON audit.events (table_name, row_id);
CREATE INDEX IF NOT EXISTS audit_events_vendor_idx ON audit.events (vendor_scope, occurred_at);
CREATE TABLE IF NOT EXISTS audit.checkpoints (
  id bigserial PRIMARY KEY, purged_before timestamptz NOT NULL, last_purged_id bigint, last_purged_hash text,
  rows_purged bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), created_by text NOT NULL DEFAULT current_user
);
REVOKE ALL ON ALL TABLES IN SCHEMA audit FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA audit FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA audit TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA audit TO service_role;

CREATE OR REPLACE FUNCTION audit.row_hash(e audit.events) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', e.id, to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    e.actor_id, e.actor_role, e.table_name, e.action, e.row_id, e.vendor_scope, e.old_status, e.new_status,
    array_to_string(e.changed, ','), e.old_values::text, e.new_values::text, coalesce(e.prev_hash, 'GENESIS')), 'UTF8')), 'hex');
$$;

CREATE OR REPLACE FUNCTION audit.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('audit.purge', true) = 'on' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'audit.events is append-only';
END; $$;
DROP TRIGGER IF EXISTS audit_events_immutable ON audit.events;
CREATE TRIGGER audit_events_immutable BEFORE UPDATE OR DELETE ON audit.events FOR EACH ROW EXECUTE FUNCTION audit.refuse_change();
DROP TRIGGER IF EXISTS audit_events_no_truncate ON audit.events;
CREATE TRIGGER audit_events_no_truncate BEFORE TRUNCATE ON audit.events FOR EACH STATEMENT EXECUTE FUNCTION audit.refuse_change();

-- generic capture; TG_ARGV = personal columns to redact
CREATE OR REPLACE FUNCTION audit.capture() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'audit' AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  k text; ch text[] := '{}'; e audit.events; uid uuid := auth.uid();
BEGIN
  IF TG_OP = 'UPDATE' THEN
    SELECT coalesce(array_agg(key ORDER BY key), '{}') INTO ch FROM jsonb_each(n) x
     WHERE x.key NOT IN ('updated_at') AND (o -> x.key) IS DISTINCT FROM x.value;
    IF cardinality(ch) = 0 THEN RETURN NEW; END IF;
  END IF;
  FOREACH k IN ARRAY coalesce(TG_ARGV, '{}'::text[]) LOOP
    IF o ? k AND o ->> k IS NOT NULL THEN o := jsonb_set(o, ARRAY[k], '"[redacted]"'); END IF;
    IF n ? k AND n ->> k IS NOT NULL THEN n := jsonb_set(n, ARRAY[k], '"[redacted]"'); END IF;
  END LOOP;
  PERFORM pg_advisory_xact_lock(7243001);                     -- one ordered chain
  e.id := nextval('audit.events_id_seq');
  e.occurred_at := clock_timestamp();
  e.actor_id := uid;
  e.actor_role := CASE WHEN uid IS NULL THEN 'system'
                       WHEN public.has_role(uid, 'admin') THEN 'admin'
                       WHEN public.has_role(uid, 'vendor') THEN 'vendor' ELSE 'customer' END;
  e.table_name := TG_TABLE_NAME; e.action := TG_OP;
  e.row_id := coalesce(n ->> 'id', o ->> 'id')::uuid;
  e.vendor_scope := CASE WHEN TG_TABLE_NAME = 'vendors' THEN e.row_id
                         ELSE nullif(coalesce(n ->> 'vendor_id', o ->> 'vendor_id'), '')::uuid END;
  e.old_status := coalesce(o ->> 'status', o ->> 'approval_status', o ->> 'role');
  e.new_status := coalesce(n ->> 'status', n ->> 'approval_status', n ->> 'role');
  e.changed := ch; e.old_values := o; e.new_values := n;
  SELECT hash INTO e.prev_hash FROM audit.events ORDER BY id DESC LIMIT 1;
  IF e.prev_hash IS NULL THEN SELECT last_purged_hash INTO e.prev_hash FROM audit.checkpoints ORDER BY id DESC LIMIT 1; END IF;
  e.hash := audit.row_hash(e);
  INSERT INTO audit.events VALUES (e.*);
  RETURN coalesce(NEW, OLD);
END; $$;
REVOKE ALL ON FUNCTION audit.capture() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE spec text[] := ARRAY[
  'bookings:notes',
  'vendors:phone,iban,iban_certificate_url,commercial_register_url,vat_number',
  'vendor_availability:note,manual_note',
  'vendor_invoices:customer_name,customer_phone,customer_vat_number,notes',
  'payments:reference',
  'payout_requests:bank_info,notes',
  'user_roles:',
  'packages:',
  'catalog_vendor_mappings:',
  'platform_settings:',
  'vendor_applications:full_name,phone,email,address,contact_whatsapp,identity_document_url,commercial_register_url,notes,review_notes',
  'booking_status_history:'];
  s text; t text; cols text;
BEGIN
  FOREACH s IN ARRAY spec LOOP
    t := split_part(s, ':', 1); cols := split_part(s, ':', 2);
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('DROP TRIGGER IF EXISTS zz_audit_capture ON public.%I', t);
    EXECUTE format('CREATE TRIGGER zz_audit_capture AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION audit.capture(%s)',
                   t, CASE WHEN cols = '' THEN '' ELSE (SELECT string_agg(quote_literal(c), ',') FROM unnest(string_to_array(cols, ',')) c) END);
  END LOOP;
END $$;

-- admin read (API): bounded window, newest first
CREATE OR REPLACE FUNCTION public.admin_audit_events(_from timestamptz, _to timestamptz, _table text DEFAULT NULL, _row uuid DEFAULT NULL, _limit int DEFAULT 200)
RETURNS TABLE(id bigint, occurred_at timestamptz, actor_id uuid, actor_role text, table_name text, action text, row_id uuid,
              vendor_scope uuid, old_status text, new_status text, changed text[], old_values jsonb, new_values jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'audit' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _to - _from > interval '366 days' THEN RAISE EXCEPTION 'window_too_large'; END IF;
  RETURN QUERY SELECT e.id, e.occurred_at, e.actor_id, e.actor_role, e.table_name, e.action, e.row_id, e.vendor_scope,
                      e.old_status, e.new_status, e.changed, e.old_values, e.new_values
    FROM audit.events e WHERE e.occurred_at >= _from AND e.occurred_at < _to
     AND (_table IS NULL OR e.table_name = _table) AND (_row IS NULL OR e.row_id = _row)
   ORDER BY e.id DESC LIMIT least(greatest(_limit, 1), 1000);
END; $$;
REVOKE ALL ON FUNCTION public.admin_audit_events(timestamptz, timestamptz, text, uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_audit_events(timestamptz, timestamptz, text, uuid, int) TO authenticated;

-- partner read: only own vendor scope, no actor identities, no values (status + changed fields only)
CREATE OR REPLACE FUNCTION public.partner_audit_events(_vendor_id uuid, _from timestamptz, _to timestamptz)
RETURNS TABLE(id bigint, occurred_at timestamptz, actor_role text, table_name text, action text, row_id uuid,
              old_status text, new_status text, changed text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'audit' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = _vendor_id AND v.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF _to - _from > interval '366 days' THEN RAISE EXCEPTION 'window_too_large'; END IF;
  RETURN QUERY SELECT e.id, e.occurred_at, e.actor_role, e.table_name, e.action, e.row_id, e.old_status, e.new_status, e.changed
    FROM audit.events e WHERE e.vendor_scope = _vendor_id AND e.occurred_at >= _from AND e.occurred_at < _to
     AND e.table_name IN ('bookings','vendor_availability','vendor_invoices','payments','payout_requests','packages','vendors','booking_status_history')
   ORDER BY e.id DESC LIMIT 500;
END; $$;
REVOKE ALL ON FUNCTION public.partner_audit_events(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_audit_events(uuid, timestamptz, timestamptz) TO authenticated;

-- chain verification (admin)
CREATE OR REPLACE FUNCTION public.admin_verify_audit_chain()
RETURNS TABLE(checked bigint, first_broken_id bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'audit' AS $$
DECLARE r audit.events; prev text; n bigint := 0; broken bigint;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT last_purged_hash INTO prev FROM audit.checkpoints ORDER BY id DESC LIMIT 1;
  FOR r IN SELECT * FROM audit.events ORDER BY id LOOP
    n := n + 1;
    IF r.prev_hash IS DISTINCT FROM prev OR r.hash <> audit.row_hash(r) THEN broken := r.id; EXIT; END IF;
    prev := r.hash;
  END LOOP;
  RETURN QUERY SELECT n, broken;
END; $$;
REVOKE ALL ON FUNCTION public.admin_verify_audit_chain() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_audit_chain() TO authenticated, service_role;

-- retention: owner/service role only (never exposed to API users)
CREATE OR REPLACE FUNCTION audit.purge_before(_cutoff timestamptz) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'audit' AS $$
DECLARE last_row audit.events; cnt bigint;
BEGIN
  IF _cutoff > now() - interval '90 days' THEN RAISE EXCEPTION 'cutoff_too_recent'; END IF;
  PERFORM pg_advisory_xact_lock(7243001);
  SELECT * INTO last_row FROM audit.events WHERE occurred_at < _cutoff ORDER BY id DESC LIMIT 1;
  IF last_row.id IS NULL THEN RETURN 0; END IF;
  PERFORM set_config('audit.purge', 'on', true);
  DELETE FROM audit.events WHERE id <= last_row.id;
  GET DIAGNOSTICS cnt = ROW_COUNT;
  PERFORM set_config('audit.purge', 'off', true);
  INSERT INTO audit.checkpoints (purged_before, last_purged_id, last_purged_hash, rows_purged)
  VALUES (_cutoff, last_row.id, last_row.hash, cnt);
  RETURN cnt;
END; $$;
REVOKE ALL ON FUNCTION audit.purge_before(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION audit.purge_before(timestamptz) TO service_role;
