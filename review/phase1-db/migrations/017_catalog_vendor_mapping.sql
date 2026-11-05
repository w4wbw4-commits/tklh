-- 017 — Admin catalog-to-vendor mapping (ISOLATED; not applied to production).
-- An authorised admin explicitly links one catalog item (src/data/tklhCatalog.ts id) to one verified,
-- approved, active, non-suspended vendor (and optionally one of its approved packages).
--  * no automatic mapping: this migration inserts NO rows
--  * append-only history: unlinking/reassigning closes the active row and (for reassign) opens a new one;
--    rows are never deleted or re-pointed, so any booking/request that recorded a mapping id keeps it
--  * one active mapping per catalog item; unmapped items stay "pending confirmation" in the app
--  * managed_by marks platform-managed catalog items vs partner-managed inventory

CREATE TABLE IF NOT EXISTS public.catalog_vendor_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_item_id text NOT NULL CHECK (catalog_item_id ~ '^(venue|decor):[A-Za-z0-9_-]{1,40}$'),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  package_id uuid REFERENCES public.packages(id) ON DELETE RESTRICT,
  managed_by text NOT NULL CHECK (managed_by IN ('platform','partner')),
  linked_by uuid NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  link_reason text,
  unlinked_at timestamptz,
  unlinked_by uuid,
  unlink_reason text,
  replaced_by uuid REFERENCES public.catalog_vendor_mappings(id) ON DELETE RESTRICT,
  CHECK ((unlinked_at IS NULL) = (unlinked_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS catalog_vendor_mappings_one_active
  ON public.catalog_vendor_mappings(catalog_item_id) WHERE unlinked_at IS NULL;
CREATE INDEX IF NOT EXISTS catalog_vendor_mappings_vendor ON public.catalog_vendor_mappings(vendor_id);

ALTER TABLE public.catalog_vendor_mappings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.catalog_vendor_mappings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.catalog_vendor_mappings TO authenticated;
GRANT ALL ON public.catalog_vendor_mappings TO service_role;
DROP POLICY IF EXISTS "admins read catalog mappings" ON public.catalog_vendor_mappings;
CREATE POLICY "admins read catalog mappings" ON public.catalog_vendor_mappings
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- history guard: only closing an active row is allowed; nothing is ever deleted or re-pointed
CREATE OR REPLACE FUNCTION public.catalog_mapping_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $f$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'catalog_mapping_history_is_append_only'; END IF;
  IF OLD.unlinked_at IS NOT NULL THEN
    -- a closed row may only receive its replaced_by pointer once; everything else is frozen
    IF OLD.replaced_by IS NULL AND NEW.replaced_by IS NOT NULL
       AND (to_jsonb(NEW) - 'replaced_by') = (to_jsonb(OLD) - 'replaced_by') THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'catalog_mapping_history_is_append_only';
  END IF;
  IF NEW.replaced_by IS DISTINCT FROM OLD.replaced_by OR NEW.catalog_item_id <> OLD.catalog_item_id OR NEW.vendor_id <> OLD.vendor_id
     OR NEW.package_id IS DISTINCT FROM OLD.package_id OR NEW.managed_by <> OLD.managed_by
     OR NEW.linked_by <> OLD.linked_by OR NEW.linked_at <> OLD.linked_at THEN
    RAISE EXCEPTION 'catalog_mapping_history_is_append_only';
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS catalog_mapping_guard ON public.catalog_vendor_mappings;
CREATE TRIGGER catalog_mapping_guard BEFORE UPDATE OR DELETE ON public.catalog_vendor_mappings
  FOR EACH ROW EXECUTE FUNCTION public.catalog_mapping_guard();

-- link or reassign (closes the previous active mapping and records which row replaced it)
CREATE OR REPLACE FUNCTION public.admin_link_catalog_item(_catalog_item_id text, _vendor_id uuid,
  _package_id uuid DEFAULT NULL, _managed_by text DEFAULT 'partner', _reason text DEFAULT NULL)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v public.vendors%ROWTYPE; _old uuid; _new uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT * INTO v FROM public.vendors WHERE id = _vendor_id;
  IF v.id IS NULL OR v.approval_status::text <> 'approved' OR NOT COALESCE(v.verified,false)
     OR NOT COALESCE(v.active,false) OR v.suspended_at IS NOT NULL THEN
    RAISE EXCEPTION 'vendor_not_verified: only approved, verified, active, non-suspended vendors can be linked';
  END IF;
  IF _package_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.packages p WHERE p.id = _package_id
       AND p.vendor_id = _vendor_id AND p.approval_status::text = 'approved' AND COALESCE(p.active,false)) THEN
    RAISE EXCEPTION 'package_not_verified: the package must be an approved, active package of this vendor';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('catalog:' || _catalog_item_id));
  SELECT id INTO _old FROM public.catalog_vendor_mappings WHERE catalog_item_id = _catalog_item_id AND unlinked_at IS NULL;
  IF _old IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.catalog_vendor_mappings WHERE id = _old AND vendor_id = _vendor_id
               AND package_id IS NOT DISTINCT FROM _package_id AND managed_by = _managed_by) THEN
      RETURN _old; -- already linked exactly like this
    END IF;
    UPDATE public.catalog_vendor_mappings SET unlinked_at = now(), unlinked_by = auth.uid(),
           unlink_reason = COALESCE(_reason, 'reassigned') WHERE id = _old;
  END IF;
  INSERT INTO public.catalog_vendor_mappings(catalog_item_id, vendor_id, package_id, managed_by, linked_by, link_reason)
  VALUES (_catalog_item_id, _vendor_id, _package_id, _managed_by, auth.uid(), _reason) RETURNING id INTO _new;
  IF _old IS NOT NULL THEN
    UPDATE public.catalog_vendor_mappings SET replaced_by = _new WHERE id = _old; -- guard allows this once
  END IF;
  RETURN _new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_unlink_catalog_item(_catalog_item_id text, _reason text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _old uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF COALESCE(btrim(_reason), '') = '' THEN RAISE EXCEPTION 'reason_required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('catalog:' || _catalog_item_id));
  UPDATE public.catalog_vendor_mappings SET unlinked_at = now(), unlinked_by = auth.uid(), unlink_reason = _reason
   WHERE catalog_item_id = _catalog_item_id AND unlinked_at IS NULL RETURNING id INTO _old;
  IF _old IS NULL THEN RAISE EXCEPTION 'catalog_mapping_not_found'; END IF;
  RETURN _old;
END;
$function$;

-- Public read used by the customer app: only ACTIVE mappings whose vendor is still eligible.
-- Exposes ids and the managed_by flag only (no admin identities, reasons or history).
-- A mapping never means "available": the app still runs the scoped availability check per vendor/date,
-- and the final confirmation is always the server.
CREATE OR REPLACE FUNCTION public.catalog_mappings_public()
 RETURNS TABLE(catalog_item_id text, mapping_id uuid, vendor_id uuid, package_id uuid, managed_by text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT m.catalog_item_id, m.id, m.vendor_id, m.package_id, m.managed_by
    FROM public.catalog_vendor_mappings m JOIN public.vendors v ON v.id = m.vendor_id
   WHERE m.unlinked_at IS NULL AND v.approval_status::text = 'approved' AND COALESCE(v.verified,false)
     AND COALESCE(v.active,false) AND v.suspended_at IS NULL;
$function$;

REVOKE ALL ON FUNCTION public.admin_link_catalog_item(text, uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_link_catalog_item(text, uuid, uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_unlink_catalog_item(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_unlink_catalog_item(text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.catalog_mappings_public() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.catalog_mappings_public() TO anon, authenticated, service_role;
