-- Phase 1 / 008 — server-side drafts for signed-in customers + idempotent package request submission.
CREATE TABLE public.customer_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  schema_version integer NOT NULL DEFAULT 1,
  version integer NOT NULL DEFAULT 1,
  client_updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '90 days',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_drafts TO authenticated;
GRANT ALL ON public.customer_drafts TO service_role;
ALTER TABLE public.customer_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads draft"   ON public.customer_drafts FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts draft" ON public.customer_drafts FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates draft" ON public.customer_drafts FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner deletes draft" ON public.customer_drafts FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.customer_drafts_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF pg_column_size(NEW.payload) > 262144 THEN
    RAISE EXCEPTION 'draft_too_large';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.user_id := OLD.user_id;              -- ownership never moves
    NEW.version := OLD.version + 1;          -- optimistic concurrency counter
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := now();
  NEW.expires_at := now() + interval '90 days';  -- sliding expiry on every save
  RETURN NEW;
END;
$function$;
CREATE TRIGGER trg_customer_drafts_guard BEFORE INSERT OR UPDATE ON public.customer_drafts
  FOR EACH ROW EXECUTE FUNCTION public.customer_drafts_guard();

-- Idempotent submit: the client generates one id per draft; a retry with the same id is rejected as duplicate.
ALTER TABLE public.package_requests ADD COLUMN IF NOT EXISTS client_request_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS uq_package_requests_client_request ON public.package_requests (client_request_id)
  WHERE client_request_id IS NOT NULL;
