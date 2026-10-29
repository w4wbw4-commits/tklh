-- REVIEW-ONLY. Roles the auth server's own migrations expect (mirrors the
-- managed platform image). Run only on the disposable local review server.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN CREATE ROLE postgres SUPERUSER LOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin LOGIN CREATEROLE NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dashboard_user') THEN CREATE ROLE dashboard_user NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'svc_login') THEN CREATE ROLE svc_login LOGIN IN ROLE service_role; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon_login') THEN CREATE ROLE anon_login LOGIN IN ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_login') THEN CREATE ROLE auth_login LOGIN IN ROLE authenticated; END IF;
END $$;
ALTER ROLE svc_login SET role = 'service_role';
ALTER ROLE anon_login SET role = 'anon';
ALTER ROLE auth_login SET role = 'authenticated';
CREATE SCHEMA IF NOT EXISTS auth AUTHORIZATION supabase_auth_admin;
DO $g$ BEGIN EXECUTE format('GRANT CREATE ON DATABASE %I TO supabase_auth_admin', current_database()); END $g$;
ALTER ROLE supabase_auth_admin SET search_path = auth;
