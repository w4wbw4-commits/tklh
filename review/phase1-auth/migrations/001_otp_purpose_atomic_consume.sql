-- REVIEW-ONLY candidate. NOT applied. Apply only via the migration tool after approval.
ALTER TABLE public.phone_otp_challenges
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'signin',
  ADD COLUMN IF NOT EXISTS user_id uuid;

CREATE INDEX IF NOT EXISTS phone_otp_challenges_lookup
  ON public.phone_otp_challenges (phone, purpose, created_at DESC);

-- Atomic consume: one statement decides success, failure counting, lockout.
CREATE OR REPLACE FUNCTION public.consume_phone_otp(_phone text, _purpose text, _code_hash text)
RETURNS TABLE(ok boolean, reason text, user_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.phone_otp_challenges%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.phone_otp_challenges
   WHERE phone = _phone AND purpose = _purpose AND consumed_at IS NULL
   ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT false, 'invalid', NULL::uuid; RETURN; END IF;
  IF c.expires_at < now() THEN
    UPDATE public.phone_otp_challenges SET consumed_at = now() WHERE id = c.id;
    RETURN QUERY SELECT false, 'expired', NULL::uuid; RETURN;
  END IF;
  IF c.attempts >= 5 THEN RETURN QUERY SELECT false, 'locked', NULL::uuid; RETURN; END IF;
  IF c.code_hash <> _code_hash THEN
    UPDATE public.phone_otp_challenges SET attempts = attempts + 1 WHERE id = c.id;
    RETURN QUERY SELECT false, 'invalid', NULL::uuid; RETURN;
  END IF;
  UPDATE public.phone_otp_challenges SET consumed_at = now() WHERE id = c.id;
  RETURN QUERY SELECT true, NULL::text, c.user_id;
END $$;

REVOKE ALL ON FUNCTION public.consume_phone_otp(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_phone_otp(text, text, text) TO service_role;
