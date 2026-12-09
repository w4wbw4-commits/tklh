-- Visitor idea uploads go through the vision-upload server function (one-file signed ticket),
-- so the browser no longer needs a general insert permission on this bucket.
DROP POLICY IF EXISTS "Anyone can upload new vision refs" ON storage.objects;