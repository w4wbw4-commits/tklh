CREATE OR REPLACE FUNCTION public.protect_vendor_invoice_amounts()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.paid_amount,0) < 0 OR COALESCE(NEW.paid_amount,0) > COALESCE(NEW.total,0) + 0.01 THEN
    RAISE EXCEPTION 'المبلغ المدفوع يجب أن يكون بين صفر وإجمالي الفاتورة';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.source IS DISTINCT FROM 'manual' THEN
      RAISE EXCEPTION 'لا يمكن إنشاء فاتورة منصة يدويًا';
    END IF;
  ELSE
    IF NEW.vendor_id IS DISTINCT FROM OLD.vendor_id OR NEW.booking_id IS DISTINCT FROM OLD.booking_id
       OR NEW.source IS DISTINCT FROM OLD.source THEN
      RAISE EXCEPTION 'لا يمكن تغيير ارتباط الفاتورة';
    END IF;
    IF OLD.booking_id IS NOT NULL AND NEW.total IS DISTINCT FROM OLD.total THEN
      RAISE EXCEPTION 'لا يمكن تعديل إجمالي فاتورة حجز المنصة';
    END IF;
    IF OLD.source IS DISTINCT FROM 'manual' AND (
         NEW.status IS DISTINCT FROM OLD.status
         OR NEW.paid_amount IS DISTINCT FROM OLD.paid_amount
         OR NEW.paid_in_full_at IS DISTINCT FROM OLD.paid_in_full_at) THEN
      RAISE EXCEPTION 'حالة دفع فاتورة المنصة تُحدَّث من المدفوعات المؤكدة فقط';
    END IF;
  END IF;
  RETURN NEW;
END; $function$;