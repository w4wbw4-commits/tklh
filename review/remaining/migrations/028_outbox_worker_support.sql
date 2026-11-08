-- 028 — Outbox worker support (CANDIDATE ONLY — never applied to production). Depends on 024.
-- The queue payload never carries personal data. At send time the worker (service_role only) asks for
-- the recipient's delivery address and language; nothing is cached in the queue.
CREATE OR REPLACE FUNCTION public.outbox_recipient(_user_id uuid)
RETURNS TABLE(email text, display_name text, lang text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NULLIF(btrim(p.contact_email), ''), p.display_name, 'ar'::text
    FROM public.profiles p WHERE p.user_id = _user_id
$$;
REVOKE ALL ON FUNCTION public.outbox_recipient(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.outbox_recipient(uuid) TO service_role;
