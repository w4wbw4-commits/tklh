-- 021 (ISOLATED CANDIDATE — NOT APPLIED TO PRODUCTION)
-- Same visibility rules for bookings, evaluated once per query instead of once per row.
-- The original SELECT policy calls auth.uid() and has_role() and runs a vendors lookup for EVERY row.
-- Rewriting the identical predicate with initplans ((select auth.uid())) and a hashed IN-subquery keeps
-- the rule byte-for-byte equivalent in meaning (tested by comparing every synthetic user's visible set).
-- Also adds indexes for foreign keys that had none (only affects speed of joins/deletes).
-- Depends on: replica + 001–020.  Rollback: review/phase6/rollback/ROLLBACK_021.sql

DROP POLICY IF EXISTS "Customer can view own bookings" ON public.bookings;
CREATE POLICY "Customer can view own bookings" ON public.bookings AS PERMISSIVE FOR SELECT TO public
USING (
  customer_id = (SELECT auth.uid())
  OR vendor_id IN (SELECT v.id FROM public.vendors v WHERE v.user_id = (SELECT auth.uid()))
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::app_role))
);

CREATE INDEX IF NOT EXISTS idx_bookings_replaced_by ON public.bookings (replaced_by_booking_id) WHERE replaced_by_booking_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_status_created ON public.bookings (vendor_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_schedule_items_booking ON public.event_schedule_items (booking_id);
CREATE INDEX IF NOT EXISTS idx_decor_calls_request ON public.decor_call_requests (package_request_id);
DO $$ BEGIN
  IF to_regclass('public.catalog_vendor_mappings') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_catalog_map_package ON public.catalog_vendor_mappings (package_id);
    CREATE INDEX IF NOT EXISTS idx_catalog_map_replaced ON public.catalog_vendor_mappings (replaced_by);
  END IF;
END $$;
