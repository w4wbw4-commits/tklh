-- ===========================================================================
-- REVIEW-ONLY CANDIDATE — NOT APPLIED. Apply only through the migration tool,
-- byte-for-byte, after explicit approval (see ../MANIFEST.md step 2).
--
-- Phone OTP v2: purpose/account/delivery-bound challenges with atomic
-- issuance (rate limit + resend cooldown + supersede) and atomic verification
-- (single successful consumption, durable failed-attempt counting).
--
-- Additive only: new nullable columns, CHECKs that legacy rows satisfy, new
-- indexes, new service_role-only functions. Legacy rows (schema_version IS
-- NULL) are never accepted by any v2 function and are retired below.
-- ===========================================================================

ALTER TABLE public.phone_otp_challenges
  ADD COLUMN IF NOT EXISTS schema_version      smallint,
  ADD COLUMN IF NOT EXISTS purpose             text,
  ADD COLUMN IF NOT EXISTS account_id          uuid,
  ADD COLUMN IF NOT EXISTS salt                text,
  ADD COLUMN IF NOT EXISTS delivery_status     text,
  ADD COLUMN IF NOT EXISTS provider_ref        text,
  ADD COLUMN IF NOT EXISTS delivery_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_at         timestamptz,
  ADD COLUMN IF NOT EXISTS consumed_reason     text;

ALTER TABLE public.phone_otp_challenges
  ADD CONSTRAINT phone_otp_v2_purpose_chk
    CHECK (purpose IS NULL OR purpose IN ('signin', 'register', 'reset')),
  ADD CONSTRAINT phone_otp_v2_delivery_chk
    CHECK (delivery_status IS NULL OR delivery_status IN
      ('pending', 'accepted', 'rejected', 'unknown', 'suppressed')),
  ADD CONSTRAINT phone_otp_v2_shape_chk
    CHECK (schema_version IS NULL OR (
      schema_version = 2 AND purpose IS NOT NULL AND salt IS NOT NULL
      AND delivery_status IS NOT NULL)),
  ADD CONSTRAINT phone_otp_v2_provider_ref_chk
    CHECK (provider_ref IS NULL OR length(provider_ref) <= 128);

-- At most ONE live v2 challenge per phone + purpose (DB-enforced, so two
-- concurrent resends can never leave two usable codes).
CREATE UNIQUE INDEX IF NOT EXISTS phone_otp_v2_one_live
  ON public.phone_otp_challenges (phone, purpose)
  WHERE schema_version = 2 AND consumed_at IS NULL;

CREATE INDEX IF NOT EXISTS phone_otp_v2_rate
  ON public.phone_otp_challenges (phone, created_at DESC)
  WHERE schema_version = 2;

-- Retire every legacy challenge: it is NOT given a default purpose and can
-- never be verified by v2. (Backfill belonging to this schema change.)
UPDATE public.phone_otp_challenges
   SET consumed_at = COALESCE(consumed_at, now()),
       consumed_reason = COALESCE(consumed_reason, 'legacy_retired')
 WHERE schema_version IS NULL AND consumed_at IS NULL;

COMMENT ON COLUMN public.phone_otp_challenges.schema_version IS
  'NULL = legacy (unusable by v2). 2 = purpose/account/delivery-bound challenge.';

-- ---------------------------------------------------------------------------
-- Trusted account mapping: phone -> auth user via the synthetic identity
-- email (<digits>@phone.tekillah.app). Never uses mutable profiles.phone.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_account_for_phone(_phone text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id FROM auth.users u
   WHERE _phone ~ '^\+9665[0-9]{8}$'
     AND u.email = substr(_phone, 2) || '@phone.tekillah.app'
     AND u.deleted_at IS NULL
   LIMIT 1
$$;

-- ---------------------------------------------------------------------------
-- Issue: serialised per phone; rate limit, cooldown, supersede, insert.
-- outcome: 'send' | 'suppressed' | 'account_exists' | 'cooldown' | 'rate_limited'
--   send            caller must send the SMS, then call otp_v2_mark_delivery
--   suppressed      reset for unknown account: no SMS, generic response
--   account_exists  register for an existing account (row kept for rate limit)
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

  -- One issuer per phone at a time (all purposes share the hourly budget).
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

  -- Supersede any live challenge for this phone + purpose.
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
     CASE WHEN v_status = 'pending' THEN NULL ELSE 'suppressed' END)
  RETURNING id INTO v_id;

  IF v_status = 'pending' THEN
    RETURN QUERY SELECT 'send'::text, v_id, 60;
  ELSIF _purpose = 'register' THEN
    RETURN QUERY SELECT 'account_exists'::text, v_id, 60;
  ELSE
    RETURN QUERY SELECT 'suppressed'::text, v_id, 60;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Delivery result. Only 'pending' rows transition. Anything but 'accepted'
-- retires the challenge (code hash wiped) but KEEPS the row so it still counts
-- toward the hourly limit.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_mark_delivery(
  _challenge_id uuid, _status text, _provider_ref text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_row public.phone_otp_challenges%ROWTYPE;
BEGIN
  IF _status IS NULL OR _status NOT IN ('accepted', 'rejected', 'unknown') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;
  IF _provider_ref IS NOT NULL AND _provider_ref !~ '^[A-Za-z0-9._:-]{1,128}$' THEN
    RAISE EXCEPTION 'invalid_provider_ref' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_row FROM public.phone_otp_challenges
   WHERE id = _challenge_id AND schema_version = 2
   FOR UPDATE;
  IF NOT FOUND OR v_row.delivery_status <> 'pending' OR v_row.consumed_at IS NOT NULL THEN
    RETURN false;
  END IF;

  IF _status = 'accepted' THEN
    UPDATE public.phone_otp_challenges
       SET delivery_status = 'accepted', provider_ref = _provider_ref,
           delivery_updated_at = now()
     WHERE id = _challenge_id;
  ELSE
    UPDATE public.phone_otp_challenges
       SET delivery_status = _status, provider_ref = _provider_ref,
           delivery_updated_at = now(), consumed_at = now(),
           consumed_reason = 'delivery_' || _status, code_hash = ''
     WHERE id = _challenge_id;
  END IF;
  RETURN true;
END
$$;

-- ---------------------------------------------------------------------------
-- Salt for a live, delivered challenge bound to this phone + purpose.
-- The salt is not secret; the code hash uses a server-side pepper.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_salt(
  _challenge_id uuid, _phone text, _purpose text)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.salt FROM public.phone_otp_challenges c
   WHERE c.id = _challenge_id AND c.schema_version = 2
     AND c.phone = _phone AND c.purpose = _purpose
     AND c.consumed_at IS NULL AND c.delivery_status = 'accepted'
$$;

-- ---------------------------------------------------------------------------
-- Verify. Row-locked; never raises after recording a failure, so the attempt
-- increment always commits. outcome: 'verified' | 'invalid' | 'expired' | 'locked'
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.otp_v2_verify(
  _challenge_id uuid, _phone text, _purpose text, _code_hash text)
RETURNS TABLE(outcome text, account_id uuid, attempts_remaining integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_max constant integer := 5;
  v_row public.phone_otp_challenges%ROWTYPE;
  v_current uuid;
  v_attempts integer;
BEGIN
  SELECT * INTO v_row FROM public.phone_otp_challenges
   WHERE id = _challenge_id AND schema_version = 2
   FOR UPDATE;

  IF NOT FOUND OR v_row.consumed_at IS NOT NULL
     OR v_row.delivery_status <> 'accepted' THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, 0; RETURN;
  END IF;

  -- Wrong phone / purpose against a real challenge counts as a failed attempt.
  IF v_row.phone IS DISTINCT FROM _phone OR v_row.purpose IS DISTINCT FROM _purpose
     OR _code_hash IS NULL OR _code_hash !~ '^[0-9a-f]{64}$' THEN
    v_attempts := v_row.attempts + 1;
    UPDATE public.phone_otp_challenges
       SET attempts = v_attempts,
           consumed_at = CASE WHEN v_attempts >= c_max THEN now() END,
           consumed_reason = CASE WHEN v_attempts >= c_max THEN 'locked' END,
           code_hash = CASE WHEN v_attempts >= c_max THEN '' ELSE code_hash END
     WHERE id = v_row.id;
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, GREATEST(0, c_max - v_attempts); RETURN;
  END IF;

  IF v_row.expires_at <= now() THEN
    UPDATE public.phone_otp_challenges
       SET consumed_at = now(), consumed_reason = 'expired', code_hash = ''
     WHERE id = v_row.id;
    RETURN QUERY SELECT 'expired'::text, NULL::uuid, 0; RETURN;
  END IF;

  IF v_row.attempts >= c_max THEN
    UPDATE public.phone_otp_challenges
       SET consumed_at = now(), consumed_reason = 'locked', code_hash = ''
     WHERE id = v_row.id;
    RETURN QUERY SELECT 'locked'::text, NULL::uuid, 0; RETURN;
  END IF;

  IF v_row.code_hash = '' OR v_row.code_hash <> _code_hash THEN
    v_attempts := v_row.attempts + 1;
    UPDATE public.phone_otp_challenges
       SET attempts = v_attempts,
           consumed_at = CASE WHEN v_attempts >= c_max THEN now() END,
           consumed_reason = CASE WHEN v_attempts >= c_max THEN 'locked' END,
           code_hash = CASE WHEN v_attempts >= c_max THEN '' ELSE code_hash END
     WHERE id = v_row.id;
    IF v_attempts >= c_max THEN
      RETURN QUERY SELECT 'locked'::text, NULL::uuid, 0;
    ELSE
      RETURN QUERY SELECT 'invalid'::text, NULL::uuid, c_max - v_attempts;
    END IF;
    RETURN;
  END IF;

  -- Account binding: the account captured at issuance must still own this
  -- phone identity. Pre-account challenges (NULL) resolve at use time.
  v_current := public.otp_v2_account_for_phone(_phone);
  IF v_row.account_id IS NOT NULL AND v_row.account_id IS DISTINCT FROM v_current THEN
    UPDATE public.phone_otp_challenges
       SET consumed_at = now(), consumed_reason = 'account_changed', code_hash = ''
     WHERE id = v_row.id;
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, 0; RETURN;
  END IF;
  IF v_row.purpose = 'reset' AND v_current IS NULL THEN
    UPDATE public.phone_otp_challenges
       SET consumed_at = now(), consumed_reason = 'account_changed', code_hash = ''
     WHERE id = v_row.id;
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, 0; RETURN;
  END IF;

  UPDATE public.phone_otp_challenges
     SET consumed_at = now(), verified_at = now(), consumed_reason = 'verified',
         code_hash = ''
   WHERE id = v_row.id;
  RETURN QUERY SELECT 'verified'::text, v_current, c_max - v_row.attempts;
END
$$;

-- ---------------------------------------------------------------------------
-- Execution: service_role only.
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.otp_v2_account_for_phone(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_issue(text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_mark_delivery(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_salt(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.otp_v2_verify(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.otp_v2_account_for_phone(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_issue(text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_mark_delivery(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_salt(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.otp_v2_verify(uuid, text, text, text) TO service_role;
