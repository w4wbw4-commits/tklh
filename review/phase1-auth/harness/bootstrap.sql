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
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Columns read by 002's trusted-identity rule (same names/types as the real auth schema).
  -- Defaults model an identity created by the v2 service (confirmed + marker).
  email_confirmed_at timestamptz DEFAULT now(),
  banned_until timestamptz,
  raw_app_meta_data jsonb DEFAULT '{"tklh_identity":"phone_v2"}'::jsonb
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- Mirrors the real uniqueness of identity emails.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON auth.users (email);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Minimal role model as observed live (enum values, table, has_role definition).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('customer', 'vendor', 'admin');
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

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
