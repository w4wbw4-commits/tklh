-- Minimal stand-ins for the managed parts of the real backend, so the
-- candidate migration can run on a disposable local PostgreSQL. NEVER run this
-- against the real project database.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  -- Login roles whose session role is the API role (so tests run with exactly its privileges).
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'svc_login') THEN CREATE ROLE svc_login LOGIN IN ROLE service_role; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon_login') THEN CREATE ROLE anon_login LOGIN IN ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_login') THEN CREATE ROLE auth_login LOGIN IN ROLE authenticated; END IF;
END $$;
ALTER ROLE svc_login SET role = 'service_role';
ALTER ROLE anon_login SET role = 'anon';
ALTER ROLE auth_login SET role = 'authenticated';

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Mirrors the real uniqueness of identity emails.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON auth.users (email);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Legacy table exactly as observed in the live schema (columns/defaults/nullability).
CREATE TABLE IF NOT EXISTS public.phone_otp_challenges (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  phone text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_otp_challenges ENABLE ROW LEVEL SECURITY; -- no policies: client roles denied
GRANT ALL ON public.phone_otp_challenges TO service_role;

-- A live legacy challenge (old unsalted sha256 of 123456) that must become unusable.
INSERT INTO public.phone_otp_challenges (id, phone, code_hash, expires_at)
VALUES ('00000000-0000-4000-8000-000000000001', '+966500000099',
        '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', now() + interval '5 minutes');
