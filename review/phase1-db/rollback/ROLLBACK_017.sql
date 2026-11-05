-- Rollback 017. Exports the mapping history first (run the \copy line from psql), then drops 017 objects.
-- Bookings/requests are not touched: they keep their own vendor_id/package_id columns.
-- \copy (select * from public.catalog_vendor_mappings order by linked_at) to 'catalog_vendor_mappings_backup.csv' csv header
DROP FUNCTION IF EXISTS public.catalog_mappings_public();
DROP FUNCTION IF EXISTS public.admin_unlink_catalog_item(text, text);
DROP FUNCTION IF EXISTS public.admin_link_catalog_item(text, uuid, uuid, text, text);
DROP TABLE IF EXISTS public.catalog_vendor_mappings;
DROP FUNCTION IF EXISTS public.catalog_mapping_guard();
