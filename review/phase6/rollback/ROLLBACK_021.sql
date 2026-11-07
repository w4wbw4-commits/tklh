-- Restores the original bookings SELECT policy text and drops the 021 indexes. No data is touched.
DROP POLICY IF EXISTS "Customer can view own bookings" ON public.bookings;
CREATE POLICY "Customer can view own bookings" ON public.bookings AS PERMISSIVE FOR SELECT TO public
USING (((auth.uid() = customer_id) OR (EXISTS ( SELECT 1 FROM vendors v
  WHERE ((v.id = bookings.vendor_id) AND (v.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role)));
DROP INDEX IF EXISTS public.idx_bookings_replaced_by;
DROP INDEX IF EXISTS public.idx_bookings_status_created;
DROP INDEX IF EXISTS public.idx_schedule_items_booking;
DROP INDEX IF EXISTS public.idx_decor_calls_request;
DROP INDEX IF EXISTS public.idx_catalog_map_package;
DROP INDEX IF EXISTS public.idx_catalog_map_replaced;
