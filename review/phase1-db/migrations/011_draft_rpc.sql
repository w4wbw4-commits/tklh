-- Phase 1 / 011 — conflict-safe draft save. The client sends the version it last saw;
-- a stale save (another device saved meanwhile) returns the server copy instead of overwriting it.
CREATE OR REPLACE FUNCTION public.save_customer_draft(_payload jsonb, _base_version integer, _client_updated_at timestamptz DEFAULT now())
 RETURNS TABLE(status text, version integer, payload jsonb, client_updated_at timestamptz)
 LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public'
AS $function$
DECLARE _uid uuid := auth.uid(); d public.customer_drafts%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO d FROM public.customer_drafts WHERE user_id = _uid FOR UPDATE;
  IF NOT FOUND THEN
    BEGIN
      INSERT INTO public.customer_drafts(user_id, payload, client_updated_at)
      VALUES (_uid, _payload, _client_updated_at) RETURNING * INTO d;
      RETURN QUERY SELECT 'saved'::text, d.version, d.payload, d.client_updated_at; RETURN;
    EXCEPTION WHEN unique_violation THEN
      SELECT * INTO d FROM public.customer_drafts WHERE user_id = _uid FOR UPDATE;  -- lost a create race
    END;
  END IF;
  IF _base_version IS DISTINCT FROM d.version THEN
    RETURN QUERY SELECT 'conflict'::text, d.version, d.payload, d.client_updated_at; RETURN;
  END IF;
  UPDATE public.customer_drafts SET payload = _payload, client_updated_at = _client_updated_at
   WHERE id = d.id RETURNING * INTO d;
  RETURN QUERY SELECT 'saved'::text, d.version, d.payload, d.client_updated_at;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_customer_draft(jsonb, integer, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_customer_draft(jsonb, integer, timestamptz) TO authenticated;
