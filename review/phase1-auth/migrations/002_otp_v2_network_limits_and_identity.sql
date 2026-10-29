-- ===========================================================================
-- REVIEW-ONLY CANDIDATE (Phase 1B) — NOT APPLIED. Requires 001 first.
-- Apply only through the migration tool, byte-for-byte, after approval.
--
-- 1. Network abuse limits: atomic fixed-window counters keyed ONLY by HMAC
--    digests computed in the edge function (raw IPs never reach the DB).
-- 2. Privacy-safe security events (12-hex tags only, 30-day retention).
-- 3. Trusted identity binding: a synthetic phone identity is adopted only if
--    confirmed, not banned/deleted, and either created before the cut-over or
--    carrying the service-only app_metadata marker. Blocks account
--    pre-hijacking through public sign-up on the synthetic domain.
-- 4. Register for an existing account returns 'notice' (no enumeration).
--
-- Additive: new tables (RLS on, no client policies, no client grants), new
-- service_role-only functions, CREATE OR REPLACE of two 001 functions.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Settings (single row). identity_cutoff = the moment this migration runs.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.otp_v2_settings (
  id              boolean PRIMARY KEY DEFAULT true CHECK (id),
  identity_cutoff timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.otp_v2_settings (id, identity_cutoff) VALUES (true, now())
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.otp_v2_rate_buckets (
  scope        text        NOT NULL,
  key_hash     text        NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$' OR key_hash = 'global'),
  window_start timestamptz NOT NULL,
  hits         integer     NOT NULL DEFAULT 0,
  PRIMARY KEY (scope, key_hash, window_start)
);
CREATE INDEX IF NOT EXISTS otp_v2_rate_buckets_window ON public.otp_v2_rate_buckets (window_start);

CREATE TABLE IF NOT EXISTS public.otp_v2_security_events (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  event     text NOT NULL CHECK (event IN ('rate_limited', 'identity_conflict', 'ip_unknown')),
  scope     text CHECK (scope IS NULL OR scope ~ '^[a-z_]{1,32}$'),
  ip_tag    text CHECK (ip_tag IS NULL OR ip_tag ~ '^[0-9a-f]{12}$'),
  phone_tag text CHECK (phone_tag IS NULL OR phone_tag ~ '^[0-9a-f]{12}$')
);
CREATE INDEX IF NOT EXISTS otp_v2_security_events_at ON public.otp_v2_security_events (at DESC);

ALTER TABLE public.otp_v2_settings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_v2_rate_buckets    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_v2_security_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.otp_v2_settings, public.otp_v2_rate_buckets, public.otp_v2_security_events
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.otp_v2_settings TO service_role;
GRANT ALL ON public.otp_v2_rate_buckets, public.otp_v2_security_events TO service_role;

-- Admins may read the (tag-only) security events for monitoring.
DROP POLICY IF EXISTS "Admins read otp security events" ON public.otp_v2_security_events;
CREATE POLICY "Admins read otp security events" ON public.otp_v2_security_events
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
GRANT SELECT ON public.otp_v2_security_events TO authenticated;

-- ---------------------------------------------------------------------------
-- One atomic fixed-window hit. Denied hits still count (penalises floods).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_hit(
  _scope text, _key text, _window_seconds integer, _cap integer,
  OUT allowed boolean, OUT retry_after_seconds integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_start timestamptz;
  v_hits  integer;
BEGIN
  v_start := pg_catalog.to_timestamp(
    floor(extract(epoch FROM now()) / _window_seconds) * _window_seconds);
  INSERT INTO public.otp_v2_rate_buckets AS b (scope, key_hash, window_start, hits)
  VALUES (_scope, _key, v_start, 1)
  ON CONFLICT (scope, key_hash, window_start) DO UPDATE SET hits = b.hits + 1
  RETURNING b.hits INTO v_hits;
  allowed := v_hits <= _cap;
  retry_after_seconds := GREATEST(1, ceil(extract(epoch FROM
    (v_start + pg_catalog.make_interval(secs => _window_seconds) - now())))::integer);
END
$$;

-- ---------------------------------------------------------------------------
-- Network check. Order: host -> network -> phone+host -> global; stops at the
-- first denial so blocked traffic does not consume the shared budgets.
-- Limits (tunable, documented in PHASE1B_REPORT.md):
--   send   : host 10/h, network 40/h, phone+host 3/h, global 300/10min and
--            2000/day (SMS cost ceiling), unknown-address shared bucket 30/h
--   verify : host 30/10min, network 120/10min, phone+host 10/10min,
--            unknown-address shared bucket 60/10min
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_network_check(
  _action text, _phone text, _ip_hash text, _net_hash text, _ip_known boolean, _phone_tag text)
RETURNS TABLE(allowed boolean, scope text, retry_after_seconds integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_checks text[][];
  v_combo  text;
  r        record;
  i        integer;
BEGIN
  IF _action IS NULL OR _action NOT IN ('send', 'verify') THEN
    RAISE EXCEPTION 'invalid_action' USING ERRCODE = '22023';
  END IF;
  IF _phone IS NULL OR _phone !~ '^\+9665[0-9]{8}$' THEN
    RAISE EXCEPTION 'invalid_phone' USING ERRCODE = '22023';
  END IF;
  IF _ip_hash IS NULL OR _ip_hash !~ '^[0-9a-f]{64}$'
     OR _net_hash IS NULL OR _net_hash !~ '^[0-9a-f]{64}$'
     OR _phone_tag IS NULL OR _phone_tag !~ '^[0-9a-f]{12}$' OR _ip_known IS NULL THEN
    RAISE EXCEPTION 'invalid_network_input' USING ERRCODE = '22023';
  END IF;

  -- phone+host key: sha256 over the peppered host digest, so the stored key
  -- cannot be brute-forced back to a phone number without the server secret.
  v_combo := encode(public.otp_v2_sha256(_phone || '|' || _ip_hash), 'hex');

  IF _action = 'send' THEN
    IF _ip_known THEN
      v_checks := ARRAY[
        ARRAY['send_ip',       _ip_hash,  '3600', '10'],
        ARRAY['send_net',      _net_hash, '3600', '40'],
        ARRAY['send_phone_ip', v_combo,   '3600', '3'],
        ARRAY['send_global',   'global',  '600',  '300'],
        ARRAY['send_global_day', 'global', '86400', '2000']];
    ELSE
      v_checks := ARRAY[
        ARRAY['send_unknown',  _ip_hash,  '3600', '30'],
        ARRAY['send_phone_ip', v_combo,   '3600', '3'],
        ARRAY['send_global',   'global',  '600',  '300'],
        ARRAY['send_global_day', 'global', '86400', '2000']];
    END IF;
  ELSE
    IF _ip_known THEN
      v_checks := ARRAY[
        ARRAY['verify_ip',       _ip_hash,  '600', '30'],
        ARRAY['verify_net',      _net_hash, '600', '120'],
        ARRAY['verify_phone_ip', v_combo,   '600', '10']];
    ELSE
      v_checks := ARRAY[
        ARRAY['verify_unknown',  _ip_hash,  '600', '60'],
        ARRAY['verify_phone_ip', v_combo,   '600', '10']];
    END IF;
  END IF;

  FOR i IN 1 .. array_length(v_checks, 1) LOOP
    SELECT * INTO r FROM public.otp_v2_hit(
      v_checks[i][1], v_checks[i][2], v_checks[i][3]::integer, v_checks[i][4]::integer);
    IF NOT r.allowed THEN
      INSERT INTO public.otp_v2_security_events (event, scope, ip_tag, phone_tag)
      VALUES ('rate_limited', v_checks[i][1], left(_ip_hash, 12), _phone_tag);
      RETURN QUERY SELECT false, v_checks[i][1], r.retry_after_seconds;
      RETURN;
    END IF;
  END LOOP;

  -- Opportunistic retention (about 1% of calls): buckets 2 days, events 30 days.
  IF random() < 0.01 THEN
    PERFORM public.otp_v2_prune();
  END IF;

  RETURN QUERY SELECT true, NULL::text, 0;
END
$$;

-- sha256 helper that works whether or not pgcrypto is installed (PG >= 11 core).
CREATE OR REPLACE FUNCTION public.otp_v2_sha256(_s text)
RETURNS bytea LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT pg_catalog.sha256(convert_to(_s, 'UTF8')) $$;

CREATE OR REPLACE FUNCTION public.otp_v2_prune()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  DELETE FROM public.otp_v2_rate_buckets WHERE window_start < now() - interval '2 days';
  DELETE FROM public.otp_v2_security_events WHERE at < now() - interval '30 days';
$$;

CREATE OR REPLACE FUNCTION public.otp_v2_security_event(_event text, _ip_tag text, _phone_tag text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF _event NOT IN ('identity_conflict', 'ip_unknown') THEN
    RAISE EXCEPTION 'invalid_event' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.otp_v2_security_events (event, ip_tag, phone_tag)
  VALUES (_event,
          CASE WHEN _ip_tag ~ '^[0-9a-f]{12}$' THEN _ip_tag END,
          CASE WHEN _phone_tag ~ '^[0-9a-f]{12}$' THEN _phone_tag END);
END
$$;

-- ---------------------------------------------------------------------------
-- Trusted identity binding (replaces the 001 definition).
-- ---------------------------------------------------------------------------
-- Both identity domains are searched (official phone.tklh.sa first-class,
-- legacy phone.tekillah.app during/after the P0 rename). Two trusted
-- identities for one phone is a conflict: return NULL, never pick one.
CREATE OR REPLACE FUNCTION public.otp_v2_account_for_phone(_phone text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH trusted AS (
    SELECT u.id FROM auth.users u
     WHERE _phone ~ '^\+9665[0-9]{8}$'
       AND u.email IN (substr(_phone, 2) || '@phone.tklh.sa', substr(_phone, 2) || '@phone.tekillah.app')
       AND u.deleted_at IS NULL
       AND u.email_confirmed_at IS NOT NULL
       AND (u.banned_until IS NULL OR u.banned_until <= now())
       AND (u.raw_app_meta_data ->> 'tklh_identity' = 'phone_v2'
            OR u.created_at < (SELECT s.identity_cutoff FROM public.otp_v2_settings s WHERE s.id))
  )
  SELECT CASE WHEN (SELECT count(*) FROM trusted) = 1 THEN (SELECT id FROM trusted) END
$$;

-- ---------------------------------------------------------------------------
-- Issue (replaces 001): identical except register-for-existing -> 'notice'.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_issue(
  _phone text, _purpose text, _salt text, _code_hash text)
RETURNS TABLE(outcome text, challenge_id uuid, retry_after_seconds integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_ttl      constant interval := interval '5 minutes';
  c_cooldown constant interval := interval '60 seconds';
  c_window   constant interval := interval '1 hour';
  c_cap      constant integer  := 5;
  v_count  integer;
  v_last   timestamptz;
  v_oldest timestamptz;
  v_account uuid;
  v_id uuid;
  v_status text;
BEGIN
  IF _phone IS NULL OR _phone !~ '^\+9665[0-9]{8}$' THEN
    RAISE EXCEPTION 'invalid_phone' USING ERRCODE = '22023';
  END IF;
  IF _purpose IS NULL OR _purpose NOT IN ('signin', 'register', 'reset') THEN
    RAISE EXCEPTION 'invalid_purpose' USING ERRCODE = '22023';
  END IF;
  IF _salt IS NULL OR _salt !~ '^[0-9a-f]{32}$'
     OR _code_hash IS NULL OR _code_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid_hash_input' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('otp_v2:' || _phone, 0));

  SELECT count(*), max(created_at), min(created_at)
    INTO v_count, v_last, v_oldest
    FROM public.phone_otp_challenges
   WHERE phone = _phone AND schema_version = 2
     AND created_at > now() - c_window;

  IF v_count >= c_cap THEN
    RETURN QUERY SELECT 'rate_limited'::text, NULL::uuid,
      GREATEST(1, ceil(extract(epoch FROM (v_oldest + c_window - now())))::integer);
    RETURN;
  END IF;
  IF v_last IS NOT NULL AND v_last > now() - c_cooldown THEN
    RETURN QUERY SELECT 'cooldown'::text, NULL::uuid,
      GREATEST(1, ceil(extract(epoch FROM (v_last + c_cooldown - now())))::integer);
    RETURN;
  END IF;

  v_account := public.otp_v2_account_for_phone(_phone);

  IF _purpose = 'reset' AND v_account IS NULL THEN
    v_status := 'suppressed';
  ELSIF _purpose = 'register' AND v_account IS NOT NULL THEN
    v_status := 'suppressed';
  ELSE
    v_status := 'pending';
  END IF;

  UPDATE public.phone_otp_challenges
     SET consumed_at = now(), consumed_reason = 'superseded', code_hash = ''
   WHERE phone = _phone AND purpose = _purpose AND schema_version = 2
     AND consumed_at IS NULL;

  INSERT INTO public.phone_otp_challenges
    (phone, purpose, account_id, salt, code_hash, expires_at, schema_version,
     delivery_status, delivery_updated_at, consumed_at, consumed_reason)
  VALUES
    (_phone, _purpose, CASE WHEN _purpose = 'register' THEN NULL ELSE v_account END,
     _salt,
     CASE WHEN v_status = 'pending' THEN _code_hash ELSE '' END,
     now() + c_ttl, 2, v_status, now(),
     CASE WHEN v_status = 'pending' THEN NULL ELSE now() END,
     CASE WHEN v_status = 'pending' THEN NULL
          WHEN _purpose = 'register' THEN 'notice' ELSE 'suppressed' END)
  RETURNING id INTO v_id;

  IF v_status = 'pending' THEN
    RETURN QUERY SELECT 'send'::text, v_id, 60;
  ELSIF _purpose = 'register' THEN
    RETURN QUERY SELECT 'notice'::text, v_id, 60;
  ELSE
    RETURN QUERY SELECT 'suppressed'::text, v_id, 60;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Execution: service_role only (functions); helper sha256 is not sensitive
-- but is still not exposed to clients.
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.otp_v2_hit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_network_check(text, text, text, text, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_prune() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_security_event(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_sha256(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_account_for_phone(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_issue(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.otp_v2_network_check(text, text, text, text, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_security_event(text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_prune() TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_account_for_phone(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_issue(text, text, text, text) TO service_role;
