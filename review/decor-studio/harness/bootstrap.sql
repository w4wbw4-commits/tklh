-- Minimal stand-ins for the managed backend so candidate 001 runs on a DISPOSABLE local PostgreSQL.
-- Shapes copied from read-only inspection of the live schema (enum values, has_role definition,
-- package_requests constraints + policies). NEVER run this against the real project database.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'svc_login') THEN CREATE ROLE svc_login LOGIN IN ROLE service_role; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon_login') THEN CREATE ROLE anon_login LOGIN IN ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_login') THEN CREATE ROLE auth_login LOGIN IN ROLE authenticated; END IF;
END $$;
ALTER ROLE svc_login SET role = 'service_role';
ALTER ROLE anon_login SET role = 'anon';
ALTER ROLE auth_login SET role = 'authenticated';

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE TYPE public.app_role AS ENUM ('customer', 'vendor', 'admin');
CREATE TYPE public.availability_status AS ENUM ('blocked', 'booked', 'pending');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

CREATE TABLE public.vendors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, business_name text NOT NULL, active boolean NOT NULL DEFAULT true);
GRANT SELECT ON public.vendors TO authenticated; GRANT ALL ON public.vendors TO service_role;

CREATE TABLE public.vendor_availability (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL REFERENCES public.vendors(id), date date NOT NULL, status public.availability_status NOT NULL);
GRANT ALL ON public.vendor_availability TO service_role;

-- package_requests as observed live: insert-only for guests, admin-only reads.
CREATE TABLE public.package_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket text NOT NULL UNIQUE CHECK (ticket ~ '^TK-[0-9]{2}-[A-Z0-9]{4}$'),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  phone text NOT NULL CHECK (phone ~ '^05[0-9]{8}$'),
  tier text NOT NULL CHECK (tier IN ('basic','tklh','premium')),
  event_date date NOT NULL,
  men int NOT NULL CHECK (men BETWEEN 0 AND 10000), women int NOT NULL CHECK (women BETWEEN 0 AND 10000),
  selections jsonb NOT NULL CHECK (jsonb_typeof(selections) = 'object'),
  total numeric NOT NULL CHECK (total > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (men + women > 0)
);
GRANT INSERT ON public.package_requests TO anon, authenticated;
GRANT SELECT ON public.package_requests TO authenticated;
GRANT ALL ON public.package_requests TO service_role;
ALTER TABLE public.package_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can submit a package request" ON public.package_requests FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Only administrators can read package requests" ON public.package_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
