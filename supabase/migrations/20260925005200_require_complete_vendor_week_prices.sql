CREATE OR REPLACE FUNCTION public.validate_vendor_week_prices()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.weekday_price IS NULL OR NEW.weekday_price <= 0 OR NEW.weekday_price::text = 'NaN' THEN
    RAISE EXCEPTION 'سعر وسط الأسبوع مطلوب ويجب أن يكون أكبر من صفر';
  END IF;

  IF NEW.weekend_price IS NULL OR NEW.weekend_price <= 0 OR NEW.weekend_price::text = 'NaN' THEN
    RAISE EXCEPTION 'سعر نهاية الأسبوع مطلوب ويجب أن يكون أكبر من صفر';
  END IF;

  IF NEW.category = 'hall' THEN
    IF NEW.men_weekday_price IS NULL OR NEW.men_weekday_price <= 0 OR NEW.men_weekday_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر وسط الأسبوع لقسم الرجال مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.men_weekend_price IS NULL OR NEW.men_weekend_price <= 0 OR NEW.men_weekend_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر نهاية الأسبوع لقسم الرجال مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.women_weekday_price IS NULL OR NEW.women_weekday_price <= 0 OR NEW.women_weekday_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر وسط الأسبوع لقسم النساء مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
    IF NEW.women_weekend_price IS NULL OR NEW.women_weekend_price <= 0 OR NEW.women_weekend_price::text = 'NaN' THEN
      RAISE EXCEPTION 'سعر نهاية الأسبوع لقسم النساء مطلوب ويجب أن يكون أكبر من صفر';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_vendor_week_prices_trigger ON public.vendors;
CREATE TRIGGER validate_vendor_week_prices_trigger
BEFORE INSERT OR UPDATE ON public.vendors
FOR EACH ROW
EXECUTE FUNCTION public.validate_vendor_week_prices();
