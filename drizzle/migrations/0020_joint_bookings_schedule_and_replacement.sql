ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS replaced_by_booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL;

CREATE TABLE public.event_schedule_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE CASCADE,
  title text NOT NULL,
  start_time time NOT NULL,
  end_time time,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_schedule_event ON public.event_schedule_items(event_id);
CREATE INDEX idx_event_schedule_vendor ON public.event_schedule_items(vendor_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_schedule_items TO authenticated;
GRANT ALL ON public.event_schedule_items TO service_role;

ALTER TABLE public.event_schedule_items ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_view_event_schedule(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id AND e.customer_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
      WHERE b.event_id = _event_id AND v.user_id = auth.uid()
        AND b.status IN ('pending','confirmed','completed')
    )
$$;

CREATE OR REPLACE FUNCTION public.can_edit_schedule_for_vendor(_event_id uuid, _vendor_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id
      WHERE b.event_id = _event_id AND b.vendor_id = _vendor_id AND v.user_id = auth.uid()
        AND b.status IN ('pending','confirmed','completed')
    )
$$;

CREATE POLICY "View event schedule" ON public.event_schedule_items
FOR SELECT TO authenticated USING (public.can_view_event_schedule(event_id));
CREATE POLICY "Vendors add own schedule items" ON public.event_schedule_items
FOR INSERT TO authenticated WITH CHECK (public.can_edit_schedule_for_vendor(event_id, vendor_id));
CREATE POLICY "Vendors update own schedule items" ON public.event_schedule_items
FOR UPDATE TO authenticated USING (public.can_edit_schedule_for_vendor(event_id, vendor_id))
WITH CHECK (public.can_edit_schedule_for_vendor(event_id, vendor_id));
CREATE POLICY "Vendors delete own schedule items" ON public.event_schedule_items
FOR DELETE TO authenticated USING (public.can_edit_schedule_for_vendor(event_id, vendor_id));

CREATE TRIGGER trg_event_schedule_updated_at BEFORE UPDATE ON public.event_schedule_items
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Admin picks a replacement provider for a rejected part of a joint booking.
CREATE OR REPLACE FUNCTION public.admin_replace_booking_vendor(_booking_id uuid, _new_vendor_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  old_b public.bookings%ROWTYPE;
  new_id uuid;
  old_cat vendor_category;
  new_cat vendor_category;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'غير مصرح';
  END IF;
  SELECT * INTO old_b FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحجز غير موجود'; END IF;
  IF old_b.status NOT IN ('rejected','cancelled') THEN
    RAISE EXCEPTION 'يمكن الاستبدال فقط لخدمة مرفوضة أو ملغاة';
  END IF;
  IF old_b.replaced_by_booking_id IS NOT NULL THEN
    RAISE EXCEPTION 'تم استبدال هذه الخدمة مسبقاً';
  END IF;
  IF _new_vendor_id = old_b.vendor_id THEN
    RAISE EXCEPTION 'اختر مزوداً مختلفاً';
  END IF;
  SELECT category INTO old_cat FROM public.vendors WHERE id = old_b.vendor_id;
  SELECT category INTO new_cat FROM public.vendors WHERE id = _new_vendor_id AND active AND approval_status = 'approved';
  IF new_cat IS NULL THEN RAISE EXCEPTION 'المزود البديل غير متاح'; END IF;
  IF new_cat <> old_cat THEN RAISE EXCEPTION 'المزود البديل يجب أن يكون من نفس نوع الخدمة'; END IF;

  INSERT INTO public.bookings (customer_id, vendor_id, platform_package_id, event_id, event_date,
    guest_count, total_price, status, notes, booking_section)
  VALUES (old_b.customer_id, _new_vendor_id, old_b.platform_package_id, old_b.event_id, old_b.event_date,
    old_b.guest_count, old_b.total_price, 'pending', old_b.notes,
    CASE WHEN new_cat = 'hall' THEN old_b.booking_section ELSE NULL END)
  RETURNING id INTO new_id;

  UPDATE public.bookings SET replaced_by_booking_id = new_id WHERE id = _booking_id;

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (old_b.customer_id, 'general', 'تم اختيار مزود بديل',
    'اعتذر أحد المزودين عن مناسبتك، واخترنا لك مزوداً بديلاً بنفس السعر بانتظار تأكيده.');
  RETURN new_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_replace_booking_vendor(uuid, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.admin_replace_booking_vendor(uuid, uuid) TO authenticated;

-- Tell admins when one provider in a multi-provider event declines.
CREATE OR REPLACE FUNCTION public.notify_admins_on_joint_rejection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE siblings int; vname text;
BEGIN
  IF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' AND NEW.event_id IS NOT NULL THEN
    SELECT count(*) INTO siblings FROM public.bookings
      WHERE event_id = NEW.event_id AND id <> NEW.id AND status IN ('pending','confirmed');
    IF siblings > 0 OR NEW.platform_package_id IS NOT NULL THEN
      SELECT business_name INTO vname FROM public.vendors WHERE id = NEW.vendor_id;
      INSERT INTO public.notifications (user_id, type, title, body)
      SELECT ur.user_id, 'general', 'مزود رفض جزءاً من حجز مشترك',
        coalesce(vname,'مزود') || ' رفض حجز يوم ' || NEW.event_date || ' — اختر مزوداً بديلاً من الطلبات المعلّقة.'
      FROM public.user_roles ur WHERE ur.role = 'admin';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_notify_admins_on_joint_rejection AFTER UPDATE OF status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_on_joint_rejection();