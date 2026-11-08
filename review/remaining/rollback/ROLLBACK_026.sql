-- Rollback candidate for 026. Usage counters and limits move to an archive schema; nothing is deleted.
CREATE SCHEMA IF NOT EXISTS archive_026;
DROP FUNCTION IF EXISTS public.claim_ai_quota(text, text);
DROP FUNCTION IF EXISTS public.admin_ai_usage();
ALTER TABLE IF EXISTS public.ai_usage_quota SET SCHEMA archive_026;
ALTER TABLE IF EXISTS public.ai_quota_limits SET SCHEMA archive_026;
