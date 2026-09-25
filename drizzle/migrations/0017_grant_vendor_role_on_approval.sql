CREATE OR REPLACE FUNCTION public.grant_vendor_role_on_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.approval_status = 'approved' AND NEW.user_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.user_id, 'vendor') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_grant_vendor_role_on_approval ON public.vendors;
CREATE TRIGGER trg_grant_vendor_role_on_approval AFTER INSERT OR UPDATE OF approval_status ON public.vendors
FOR EACH ROW EXECUTE FUNCTION public.grant_vendor_role_on_approval();
INSERT INTO public.user_roles (user_id, role)
SELECT DISTINCT user_id, 'vendor'::app_role FROM public.vendors WHERE approval_status = 'approved'
ON CONFLICT DO NOTHING;