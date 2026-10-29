-- CANDIDATE ONLY — review/decor-studio. Not applied anywhere. Requires a separate approval.
-- Partner decor inventory, design-to-request link, partner availability check.
-- Server-side quotes are written only by the quote-decor-design function (service role).

-- 1. Partner inventory --------------------------------------------------------
CREATE TABLE public.decor_inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  -- 'base' = a full catalog kosha (variant = catalog id, e.g. K-H20) with `includes`
  kind text NOT NULL CHECK (kind IN ('base','stage','floor','backdrop','arch','sofa','prop','flower','lighting')),
  variant text NOT NULL CHECK (char_length(variant) BETWEEN 1 AND 40),
  material text CHECK (material IS NULL OR char_length(material) <= 40),
  colors text[] NOT NULL DEFAULT '{}',
  min_width_cm int CHECK (min_width_cm IS NULL OR min_width_cm > 0),
  max_width_cm int CHECK (max_width_cm IS NULL OR max_width_cm > 0),
  max_depth_cm int CHECK (max_depth_cm IS NULL OR max_depth_cm > 0),
  max_height_cm int CHECK (max_height_cm IS NULL OR max_height_cm > 0),
  quantity int NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit text NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece','stem','set','meter')),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  -- for kind='base': what the base price already covers, e.g.
  -- {"stage":{"variant":"royal","max_width_cm":800},"sofa":{"variant":"royal","material":"velvet"},"flower":{"variant":"mixed","stems":120}}
  includes jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(includes) = 'object'),
  active boolean NOT NULL DEFAULT true,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (min_width_cm IS NULL OR max_width_cm IS NULL OR min_width_cm <= max_width_cm)
);
CREATE INDEX decor_inventory_vendor_kind ON public.decor_inventory_items (vendor_id, kind, variant) WHERE active;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.decor_inventory_items TO authenticated;
GRANT ALL ON public.decor_inventory_items TO service_role;
ALTER TABLE public.decor_inventory_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Partners manage their own decor inventory" ON public.decor_inventory_items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));
CREATE POLICY "Admins manage all decor inventory" ON public.decor_inventory_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2. Designs attached to package requests -------------------------------------
CREATE TABLE public.decor_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_request_id uuid NOT NULL UNIQUE REFERENCES public.package_requests(id) ON DELETE CASCADE,
  design_ref text NOT NULL CHECK (design_ref ~ '^[A-Za-z0-9_-]{1,40}$'),
  base_kosha text NOT NULL CHECK (char_length(base_kosha) BETWEEN 1 AND 40),
  design jsonb NOT NULL CHECK (jsonb_typeof(design) = 'object' AND design->>'version' = '2'),
  spec jsonb CHECK (spec IS NULL OR jsonb_typeof(spec) = 'object'),
  assigned_vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','assigned','quoted','confirmed','declined')),
  server_quote jsonb CHECK (server_quote IS NULL OR jsonb_typeof(server_quote) = 'object'),
  quoted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decor_designs_vendor ON public.decor_designs (assigned_vendor_id);

GRANT SELECT ON public.decor_designs TO authenticated;
GRANT ALL ON public.decor_designs TO service_role;
ALTER TABLE public.decor_designs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read all decor designs" ON public.decor_designs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Assigned partner reads its decor designs" ON public.decor_designs
  FOR SELECT TO authenticated
  USING (assigned_vendor_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = assigned_vendor_id AND v.user_id = auth.uid()));
-- No client INSERT/UPDATE/DELETE: rows come from the trigger below; assignment and quotes use the service role.

-- 3. Copy a submitted V2 design out of the guest request atomically ------------
CREATE OR REPLACE FUNCTION public.capture_decor_design()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d jsonb := NEW.selections -> 'studioV2';
BEGIN
  IF d IS NULL OR jsonb_typeof(d) <> 'object' OR d->>'version' <> '2' THEN RETURN NEW; END IF;
  IF octet_length(d::text) > 200000 THEN RETURN NEW; END IF; -- oversized payloads are ignored, request still saved
  IF coalesce(d->>'id', '') !~ '^[A-Za-z0-9_-]{1,40}$' OR char_length(coalesce(d->>'baseKosha', '')) NOT BETWEEN 1 AND 40 THEN RETURN NEW; END IF;
  INSERT INTO public.decor_designs (package_request_id, design_ref, base_kosha, design, spec)
  VALUES (NEW.id, d->>'id', d->>'baseKosha', d,
          CASE WHEN jsonb_typeof(NEW.selections -> 'studio_spec') = 'object' THEN NEW.selections -> 'studio_spec' END);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.capture_decor_design() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER capture_decor_design AFTER INSERT ON public.package_requests
  FOR EACH ROW EXECUTE FUNCTION public.capture_decor_design();

-- 4. Partner availability for a date (booked/blocked = unavailable) ------------
CREATE OR REPLACE FUNCTION public.decor_vendor_available(_vendor_id uuid, _date date)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = _vendor_id AND v.active)
     AND NOT EXISTS (SELECT 1 FROM public.vendor_availability a WHERE a.vendor_id = _vendor_id AND a.date = _date AND a.status IN ('booked','blocked'));
$$;
REVOKE ALL ON FUNCTION public.decor_vendor_available(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decor_vendor_available(uuid, date) TO service_role;
