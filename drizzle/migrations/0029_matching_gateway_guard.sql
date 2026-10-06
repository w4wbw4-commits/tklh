CREATE TABLE public.matching_gateway_guard (id text PRIMARY KEY, blocked_status integer, blocked_message text, calls integer NOT NULL DEFAULT 0, window_start timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.matching_gateway_guard TO service_role;
ALTER TABLE public.matching_gateway_guard ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.claim_matching_request(_id text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.matching_gateway_guard(id,calls) VALUES (_id,1) ON CONFLICT(id) DO UPDATE SET calls=CASE WHEN matching_gateway_guard.window_start < now()-interval '1 hour' THEN 1 ELSE matching_gateway_guard.calls+1 END, window_start=CASE WHEN matching_gateway_guard.window_start < now()-interval '1 hour' THEN now() ELSE matching_gateway_guard.window_start END RETURNING calls INTO n;
 RETURN n<=12;
END; $$;
REVOKE ALL ON FUNCTION public.claim_matching_request(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_matching_request(text) TO service_role;