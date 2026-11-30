CREATE OR REPLACE FUNCTION public.auto_grant_primary_admin()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
  -- Admin roles are no longer granted automatically from sign-up emails.
  RETURN NEW;
END; $$;

DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_functiondef('public.record_booking_payment(uuid,numeric,public.payment_method,text)'::regprocedure) INTO def;
  def := replace(def,
    'IF NOT (public.has_role(auth.uid(),''admin'')
          OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id AND v.user_id = auth.uid())) THEN',
    'IF NOT public.has_role(auth.uid(),''admin'') THEN');
  IF position('OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = b.vendor_id' in def) > 0 THEN
    RAISE EXCEPTION 'record_booking_payment check not replaced';
  END IF;
  EXECUTE def;
END $$;