CREATE TABLE public.partner_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_activity_log_vendor_idx ON public.partner_activity_log(vendor_id, created_at DESC);

GRANT SELECT, INSERT ON public.partner_activity_log TO authenticated;
GRANT ALL ON public.partner_activity_log TO service_role;
ALTER TABLE public.partner_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Vendor owner reads own log" ON public.partner_activity_log
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid())
       OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Vendor owner logs own sign-in" ON public.partner_activity_log
FOR INSERT TO authenticated
WITH CHECK (action = 'login' AND actor_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.log_booking_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO partner_activity_log(vendor_id, actor_id, action, details)
    VALUES (NEW.vendor_id, auth.uid(), 'booking_created', jsonb_build_object('booking_id', NEW.id, 'date', NEW.event_date, 'status', NEW.status));
  ELSIF TG_OP = 'UPDATE' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.event_date IS DISTINCT FROM OLD.event_date) THEN
    INSERT INTO partner_activity_log(vendor_id, actor_id, action, details)
    VALUES (NEW.vendor_id, auth.uid(), 'booking_' || NEW.status::text,
      jsonb_build_object('booking_id', NEW.id, 'date', NEW.event_date, 'from', OLD.status, 'to', NEW.status, 'reason', NEW.cancellation_reason));
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_log_booking_activity AFTER INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.log_booking_activity();

CREATE OR REPLACE FUNCTION public.log_manual_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  IF r.booking_id IS NOT NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status AND NEW.note IS NOT DISTINCT FROM OLD.note THEN RETURN NULL; END IF;
  INSERT INTO partner_activity_log(vendor_id, actor_id, action, details)
  VALUES (r.vendor_id, auth.uid(),
    CASE TG_OP WHEN 'INSERT' THEN 'manual_created' WHEN 'UPDATE' THEN 'manual_updated' ELSE 'manual_deleted' END,
    jsonb_build_object('date', r.date, 'status', r.status));
  RETURN NULL;
END $$;

CREATE TRIGGER trg_log_manual_activity AFTER INSERT OR UPDATE OR DELETE ON public.vendor_availability
FOR EACH ROW EXECUTE FUNCTION public.log_manual_activity();