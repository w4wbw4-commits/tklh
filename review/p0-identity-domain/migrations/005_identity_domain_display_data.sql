-- ===========================================================================
-- REVIEW-ONLY CANDIDATE (P0) — NOT APPLIED. Apply AFTER the identity rename
-- (procedure step 7). Display-only data: application records copied the
-- synthetic identity email when the partner registered. No auth effect.
-- Idempotent; only exact synthetic shapes are rewritten.
-- ===========================================================================
UPDATE public.vendor_applications
   SET email = regexp_replace(email, '@phone\.tekillah\.app$', '@phone.tklh.sa')
 WHERE email ~ '^9665[0-9]{8}@phone\.tekillah\.app$';
