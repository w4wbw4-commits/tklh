CREATE TABLE public.decor_call_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slot text NOT NULL CHECK (slot IN ('اليوم بعد العصر','اليوم بعد المغرب','بكرة الصبح','بكرة بعد المغرب')),
 phone text NOT NULL CHECK (phone ~ '^05[0-9]{8}$'),
 package_request_id uuid REFERENCES public.package_requests(id),
 link_token uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.decor_call_requests TO anon, authenticated;
GRANT SELECT ON public.decor_call_requests TO authenticated;
GRANT ALL ON public.decor_call_requests TO service_role;
ALTER TABLE public.decor_call_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Guests submit unlinked coordinator calls" ON public.decor_call_requests FOR INSERT TO anon, authenticated WITH CHECK (package_request_id IS NULL);
CREATE POLICY "Administrators read coordinator calls" ON public.decor_call_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.link_package_decor_call() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE call_id uuid; token uuid;
BEGIN
 IF NEW.selections->'decorCall'->>'id' IS NOT NULL THEN
  call_id := (NEW.selections->'decorCall'->>'id')::uuid;
  token := (NEW.selections->'decorCall'->>'token')::uuid;
  UPDATE public.decor_call_requests SET package_request_id = NEW.id WHERE id = call_id AND link_token = token AND package_request_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or already linked coordinator call'; END IF;
  NEW.selections := jsonb_set(NEW.selections, '{decorCall}', (NEW.selections->'decorCall') - 'token');
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.link_package_decor_call() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER link_package_decor_call BEFORE INSERT ON public.package_requests FOR EACH ROW EXECUTE FUNCTION public.link_package_decor_call();