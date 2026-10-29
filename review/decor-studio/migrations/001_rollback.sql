-- Rollback for candidate 001_decor_studio.sql. Removes only objects created by 001.
-- package_requests rows are untouched (designs remain inside selections.studioV2).
DROP TRIGGER IF EXISTS capture_decor_design ON public.package_requests;
DROP FUNCTION IF EXISTS public.capture_decor_design();
DROP FUNCTION IF EXISTS public.decor_vendor_available(uuid, date);
DROP TABLE IF EXISTS public.decor_designs;
DROP TABLE IF EXISTS public.decor_inventory_items;
