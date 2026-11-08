-- 026 — AI usage quota (CANDIDATE ONLY — never applied to production). Depends on 001–025.
-- Findings (read-only source review):
--  * generate-invitation: signed-in + owner check, but NO per-user limit → one customer can trigger
--    unlimited billed image generations.
--  * match-night: 12 calls/hour per SHA-256 of the FIRST x-forwarded-for value. The first value is
--    client-supplied, so a caller can rotate it and bypass the limit.
-- Candidate: one generic, atomic quota counter keyed by (feature, subject) with a fixed window, callable
-- only by the server (service_role). Subjects are opaque (user id or a hash), never raw IPs or phones.

CREATE TABLE IF NOT EXISTS public.ai_usage_quota (
  feature      text NOT NULL CHECK (feature ~ '^[a-z][a-z0-9_-]{1,40}$'),
  subject      text NOT NULL CHECK (length(subject) BETWEEN 8 AND 128),
  window_start timestamptz NOT NULL,
  calls        int NOT NULL DEFAULT 0 CHECK (calls >= 0),
  PRIMARY KEY (feature, subject, window_start)
);
GRANT ALL ON public.ai_usage_quota TO service_role;
ALTER TABLE public.ai_usage_quota ENABLE ROW LEVEL SECURITY;   -- no policies: clients cannot read or write

-- Limits live in data so the owner can change them without code. NULL limit = feature disabled.
CREATE TABLE IF NOT EXISTS public.ai_quota_limits (
  feature        text PRIMARY KEY,
  max_calls      int CHECK (max_calls IS NULL OR max_calls >= 0),
  window_seconds int NOT NULL CHECK (window_seconds BETWEEN 60 AND 2592000),
  global_max_calls int CHECK (global_max_calls IS NULL OR global_max_calls >= 0),  -- whole-platform cap per window
  updated_at     timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ai_quota_limits TO service_role;
GRANT ALL ON public.ai_quota_limits TO service_role;
ALTER TABLE public.ai_quota_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read ai limits" ON public.ai_quota_limits;
CREATE POLICY "admins read ai limits" ON public.ai_quota_limits FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
GRANT SELECT ON public.ai_quota_limits TO authenticated;
-- Placeholder defaults (owner decision pending): conservative per-user and per-platform caps.
INSERT INTO public.ai_quota_limits(feature, max_calls, window_seconds, global_max_calls) VALUES
  ('generate-invitation', 5, 86400, 300),
  ('match-night', 12, 3600, 2000)
ON CONFLICT (feature) DO NOTHING;

-- Atomic claim: returns allowed + remaining; a refused claim does not consume quota.
CREATE OR REPLACE FUNCTION public.claim_ai_quota(_feature text, _subject text)
RETURNS TABLE(allowed boolean, remaining int, reason text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE l public.ai_quota_limits%ROWTYPE; w timestamptz; n int; g int;
BEGIN
  SELECT * INTO l FROM public.ai_quota_limits WHERE feature = _feature;
  IF l.feature IS NULL OR l.max_calls IS NULL THEN RETURN QUERY SELECT false, 0, 'feature_disabled'; RETURN; END IF;
  IF _subject IS NULL OR length(_subject) < 8 THEN RETURN QUERY SELECT false, 0, 'subject_invalid'; RETURN; END IF;
  w := to_timestamp(floor(extract(epoch FROM now()) / l.window_seconds) * l.window_seconds);
  PERFORM pg_advisory_xact_lock(hashtext('ai_quota:' || _feature));          -- serialises the global cap
  IF l.global_max_calls IS NOT NULL THEN
    SELECT COALESCE(sum(calls), 0) INTO g FROM public.ai_usage_quota WHERE feature = _feature AND window_start = w;
    IF g >= l.global_max_calls THEN RETURN QUERY SELECT false, 0, 'global_cap'; RETURN; END IF;
  END IF;
  INSERT INTO public.ai_usage_quota(feature, subject, window_start, calls) VALUES (_feature, _subject, w, 1)
  ON CONFLICT (feature, subject, window_start) DO UPDATE SET calls = ai_usage_quota.calls + 1
    WHERE ai_usage_quota.calls < l.max_calls
  RETURNING calls INTO n;
  IF n IS NULL THEN RETURN QUERY SELECT false, 0, 'subject_cap'; RETURN; END IF;
  RETURN QUERY SELECT true, l.max_calls - n, 'ok';
END $$;
REVOKE ALL ON FUNCTION public.claim_ai_quota(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ai_quota(text, text) TO service_role;

-- Admin usage view (counts only)
CREATE OR REPLACE FUNCTION public.admin_ai_usage()
RETURNS TABLE(feature text, window_start timestamptz, subjects bigint, calls bigint, max_calls int, global_max_calls int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY SELECT u.feature, u.window_start, count(*), sum(u.calls)::bigint, l.max_calls, l.global_max_calls
    FROM public.ai_usage_quota u LEFT JOIN public.ai_quota_limits l USING (feature)
   GROUP BY u.feature, u.window_start, l.max_calls, l.global_max_calls ORDER BY u.window_start DESC LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION public.admin_ai_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_ai_usage() TO authenticated;
