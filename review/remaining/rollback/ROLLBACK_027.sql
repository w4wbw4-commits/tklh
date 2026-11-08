-- Rollback candidate for 027. Removes only the added restrictive policy and helpers; uploaded objects and
-- the original permissive policies are untouched.
DO $$ BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "tklh upload guard" ON storage.objects';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.admin_unreferenced_documents(interval);
DROP FUNCTION IF EXISTS public.storage_upload_allowed(text, text);
