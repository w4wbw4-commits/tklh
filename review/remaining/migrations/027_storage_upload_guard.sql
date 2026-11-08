-- 027 — Upload guard for storage.objects (CANDIDATE ONLY — never applied to production). Depends on 001–026.
-- Adds ONE restrictive INSERT policy (ANDed with the existing permissive policies, which stay unchanged):
--  * file-name extension allow-list per bucket (no .html/.svg/.js/.exe in any bucket),
--  * path must be "<own uid>/<file>" one level deep, no "..", no control characters, name ≤ 180 chars,
--  * per-user daily upload cap per bucket (abuse / storage cost),
--  * platform-package-media: admins only.
-- What this CANNOT do (needs the storage settings, i.e. the owner's approval of a live change):
--  byte-size limits and MIME allow-lists per bucket, and checking the real file bytes. Those stay BLOCKED;
--  the app-side check (validateUpload.ts) inspects the first bytes before upload as a second line.

CREATE OR REPLACE FUNCTION public.storage_upload_allowed(_bucket text, _name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'storage' AS $$
DECLARE uid uuid := auth.uid(); ext text; allowed text[]; cap int; n int; parts text[];
BEGIN
  IF uid IS NULL THEN RETURN false; END IF;
  IF _name IS NULL OR length(_name) > 180 OR _name ~ '[[:cntrl:]\\]' OR position('..' IN _name) > 0 THEN RETURN false; END IF;
  parts := string_to_array(_name, '/');
  ext := lower(substring(_name FROM '\.([A-Za-z0-9]{1,5})$'));
  CASE _bucket
    WHEN 'vendor-documents'       THEN allowed := ARRAY['pdf','jpg','jpeg','png','webp']; cap := 30;
    WHEN 'iban-documents'         THEN allowed := ARRAY['pdf','jpg','jpeg','png','webp']; cap := 10;
    WHEN 'incident-attachments'   THEN allowed := ARRAY['pdf','jpg','jpeg','png','webp','mp4','mov']; cap := 30;
    WHEN 'vendor-portfolios'      THEN allowed := ARRAY['jpg','jpeg','png','webp','mp4','mov','webm']; cap := 200;
    WHEN 'vision-refs'            THEN allowed := ARRAY['jpg','jpeg','png','webp','mp4','mov','webm']; cap := 50;
    WHEN 'platform-package-media' THEN RETURN public.has_role(uid, 'admin') AND ext = ANY (ARRAY['jpg','jpeg','png','webp','mp4','webm']);
    ELSE RETURN true;   -- buckets not listed keep their existing rules
  END CASE;
  IF ext IS NULL OR NOT ext = ANY (allowed) THEN RETURN false; END IF;
  -- own folder, exactly one level: "<uid>/<file>" (admins may upload anywhere for support)
  IF NOT public.has_role(uid, 'admin') AND (array_length(parts, 1) <> 2 OR parts[1] <> uid::text OR length(parts[2]) = 0) THEN RETURN false; END IF;
  SELECT count(*) INTO n FROM storage.objects o
   WHERE o.bucket_id = _bucket AND o.owner = uid AND o.created_at > now() - interval '1 day';
  RETURN n < cap;
END $$;
REVOKE ALL ON FUNCTION public.storage_upload_allowed(text, text) FROM PUBLIC;
-- anon needs EXECUTE so the policy evaluates (and returns false) instead of erroring
GRANT EXECUTE ON FUNCTION public.storage_upload_allowed(text, text) TO anon, authenticated;

DROP POLICY IF EXISTS "tklh upload guard" ON storage.objects;
CREATE POLICY "tklh upload guard" ON storage.objects AS RESTRICTIVE FOR INSERT TO anon, authenticated
  WITH CHECK (public.storage_upload_allowed(bucket_id, name));

-- Retention helper (read-only): private document objects no longer referenced by any partner or
-- application row. Deleting them stays a human decision (the list is the evidence).
CREATE OR REPLACE FUNCTION public.admin_unreferenced_documents(_older_than interval DEFAULT interval '30 days')
RETURNS TABLE(bucket_id text, name text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'storage' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  RETURN QUERY
  SELECT o.bucket_id, o.name, o.created_at FROM storage.objects o
   WHERE o.bucket_id IN ('vendor-documents', 'iban-documents') AND o.created_at < now() - _older_than
     AND NOT EXISTS (SELECT 1 FROM public.vendors v WHERE position(o.name IN COALESCE(v.commercial_register_url,'') || ' ' || COALESCE(v.iban_certificate_url,'')) > 0)
     AND NOT EXISTS (SELECT 1 FROM public.vendor_applications a WHERE position(o.name IN COALESCE(a.commercial_register_url,'') || ' ' || COALESCE(a.identity_document_url,'')) > 0)
   ORDER BY o.created_at LIMIT 500;
END $$;
REVOKE ALL ON FUNCTION public.admin_unreferenced_documents(interval) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_unreferenced_documents(interval) TO authenticated;
