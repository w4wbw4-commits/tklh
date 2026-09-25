ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS payment_methods text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS cancellation_policy text,
  ADD COLUMN IF NOT EXISTS cancellation_policy_status public.approval_status,
  ADD COLUMN IF NOT EXISTS cancellation_policy_notes text,
  ADD COLUMN IF NOT EXISTS cancellation_policy_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_policy_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_policy_reviewed_by uuid;

-- The refund/penalty policy a partner writes is customer-facing, so it needs an
-- admin review pass before it is printed on invoices. Partners may write the
-- text; only admins may change its review verdict.
CREATE OR REPLACE FUNCTION public.protect_vendor_policy_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN
    IF NEW.cancellation_policy_status IS DISTINCT FROM OLD.cancellation_policy_status THEN
      NEW.cancellation_policy_reviewed_at := now();
      NEW.cancellation_policy_reviewed_by := auth.uid();
    END IF;
    RETURN NEW;
  END IF;

  NEW.cancellation_policy_status      := OLD.cancellation_policy_status;
  NEW.cancellation_policy_notes       := OLD.cancellation_policy_notes;
  NEW.cancellation_policy_reviewed_at := OLD.cancellation_policy_reviewed_at;
  NEW.cancellation_policy_reviewed_by := OLD.cancellation_policy_reviewed_by;

  IF COALESCE(NEW.cancellation_policy, '') IS DISTINCT FROM COALESCE(OLD.cancellation_policy, '') THEN
    IF COALESCE(btrim(NEW.cancellation_policy), '') = '' THEN
      NEW.cancellation_policy_status := NULL;
      NEW.cancellation_policy_submitted_at := NULL;
    ELSE
      NEW.cancellation_policy_status := 'pending_approval';
      NEW.cancellation_policy_notes := NULL;
      NEW.cancellation_policy_submitted_at := now();
      NEW.cancellation_policy_reviewed_at := NULL;
      NEW.cancellation_policy_reviewed_by := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_vendor_policy_review ON public.vendors;
CREATE TRIGGER protect_vendor_policy_review
BEFORE UPDATE ON public.vendors
FOR EACH ROW EXECUTE FUNCTION public.protect_vendor_policy_review();

CREATE OR REPLACE FUNCTION public.set_vendor_policy_pending_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF COALESCE(btrim(NEW.cancellation_policy), '') <> '' THEN
    NEW.cancellation_policy_status := 'pending_approval';
    NEW.cancellation_policy_submitted_at := now();
  ELSE
    NEW.cancellation_policy_status := NULL;
  END IF;
  NEW.cancellation_policy_notes := NULL;
  NEW.cancellation_policy_reviewed_at := NULL;
  NEW.cancellation_policy_reviewed_by := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_vendor_policy_pending_on_insert ON public.vendors;
CREATE TRIGGER set_vendor_policy_pending_on_insert
BEFORE INSERT ON public.vendors
FOR EACH ROW EXECUTE FUNCTION public.set_vendor_policy_pending_on_insert();
