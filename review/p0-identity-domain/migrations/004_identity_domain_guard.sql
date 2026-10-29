-- ===========================================================================
-- REVIEW-ONLY CANDIDATE (P0) — NOT APPLIED. GATE G3: must be applied BEFORE
-- any identity is renamed (see REPORT.md, procedure step 4).
--
-- Why: the live trigger trg_auto_grant_primary_admin grants admin + vendor to
-- whoever holds one of four LEGACY identity emails (on INSERT or on an email
-- change). Renaming the four admins to the official domain frees those legacy
-- emails; with the trigger still present, anyone who later obtains one of
-- them (public sign-up, or an email change confirmed through the legacy
-- domain) would become admin. Existing role rows are NOT touched.
--
-- Idempotent, and identical to step 5 of phase1-auth/migrations/003, so 003
-- can still be applied later unchanged.
-- ===========================================================================
DROP TRIGGER IF EXISTS trg_auto_grant_primary_admin ON auth.users;
DROP FUNCTION IF EXISTS public.auto_grant_primary_admin();
