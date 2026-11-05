CREATE OR REPLACE FUNCTION public.cancel_invoice_with_manual_hold()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.vendor_invoices
     SET status = 'cancelled', updated_at = now()
   WHERE availability_id = OLD.id AND status <> 'cancelled';
  RETURN OLD;
END;
$function$;
