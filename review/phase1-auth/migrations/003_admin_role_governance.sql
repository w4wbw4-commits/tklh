-- ===========================================================================
-- REVIEW-ONLY CANDIDATE (Phase 1B) — NOT APPLIED. Independent of 001/002.
-- Apply only through the migration tool, byte-for-byte, after SEPARATE
-- approval, and only after the pre-checks in PHASE1B_REPORT.md section 6.
--
-- Explicit, auditable admin role management:
--   1. Append-only audit of EVERY user_roles change (any path, any role).
--   2. Baseline: one 'baseline' audit row per existing grant (preserves access;
--      no existing row is changed or removed).
--   3. Admin rows can only be created/removed through admin_grant_role /
--      admin_revoke_role (audited, reason required, last-admin protected).
--      A guard trigger rejects any other path — including SECURITY DEFINER
--      functions, service_role and the legacy auto-grant trigger.
--   4. Clients lose direct write access to user_roles (reads unchanged).
--   5. The hard-coded phone auto-grant trigger + function are removed.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Audit table (append-only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_grants_audit (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at             timestamptz NOT NULL DEFAULT now(),
  action         text NOT NULL CHECK (action IN ('grant', 'revoke', 'baseline')),
  role           public.app_role NOT NULL,
  target_user_id uuid NOT NULL,
  actor_user_id  uuid,                      -- auth.uid() of the caller, NULL for system paths
  db_role        text NOT NULL,             -- current_user at change time
  source         text NOT NULL CHECK (source IN ('admin_rpc', 'system', 'baseline', 'break_glass')),
  reason         text CHECK (reason IS NULL OR length(reason) BETWEEN 3 AND 500)
);
CREATE INDEX IF NOT EXISTS role_grants_audit_target ON public.role_grants_audit (target_user_id, at DESC);

ALTER TABLE public.role_grants_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.role_grants_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.role_grants_audit TO authenticated;   -- filtered by the policy below
GRANT SELECT, INSERT ON public.role_grants_audit TO service_role;
DROP POLICY IF EXISTS "Admins read role audit" ON public.role_grants_audit;
CREATE POLICY "Admins read role audit" ON public.role_grants_audit
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.role_grants_audit_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$ BEGIN RAISE EXCEPTION 'role_grants_audit is append-only' USING ERRCODE = '42501'; END $$;
DROP TRIGGER IF EXISTS role_grants_audit_no_change ON public.role_grants_audit;
CREATE TRIGGER role_grants_audit_no_change
  BEFORE UPDATE OR DELETE ON public.role_grants_audit
  FOR EACH ROW EXECUTE FUNCTION public.role_grants_audit_immutable();
REVOKE ALL ON FUNCTION public.role_grants_audit_immutable() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Baseline existing grants (before any trigger exists, so no duplicates)
-- ---------------------------------------------------------------------------
INSERT INTO public.role_grants_audit (action, role, target_user_id, actor_user_id, db_role, source, reason)
SELECT 'baseline', r.role, r.user_id, NULL, current_user, 'baseline', 'pre-governance grant (provenance unknown)'
  FROM public.user_roles r
 WHERE NOT EXISTS (SELECT 1 FROM public.role_grants_audit a
                    WHERE a.source = 'baseline' AND a.target_user_id = r.user_id AND a.role = r.role);

-- ---------------------------------------------------------------------------
-- 3a. Guard: admin rows only via the audited RPCs (transaction-local flag)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.user_roles_admin_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE v_old boolean := false; v_new boolean := false;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN v_old := OLD.role = 'admin'::public.app_role; END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN v_new := NEW.role = 'admin'::public.app_role; END IF;
  IF TG_OP = 'UPDATE' AND (OLD.user_id IS DISTINCT FROM NEW.user_id OR OLD.role IS DISTINCT FROM NEW.role) THEN
    RAISE EXCEPTION 'user_roles rows are immutable; revoke and grant instead' USING ERRCODE = '42501';
  END IF;
  IF (v_old OR v_new)
     AND coalesce(current_setting('tklh.admin_role_change', true), '') NOT IN ('admin_rpc', 'break_glass') THEN
    RAISE EXCEPTION 'admin role changes must use admin_grant_role / admin_revoke_role' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;
DROP TRIGGER IF EXISTS user_roles_admin_guard ON public.user_roles;
CREATE TRIGGER user_roles_admin_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.user_roles_admin_guard();

-- 3b. Audit every change (any role, any path)
CREATE OR REPLACE FUNCTION public.user_roles_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_src    text := coalesce(nullif(current_setting('tklh.admin_role_change', true), ''), 'system');
  v_reason text := nullif(current_setting('tklh.role_change_reason', true), '');
  v_actor  uuid := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
BEGIN
  IF v_src NOT IN ('admin_rpc', 'break_glass') THEN v_src := 'system'; END IF;
  IF v_actor IS NULL THEN
    BEGIN
      v_actor := nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid;
    EXCEPTION WHEN others THEN v_actor := NULL;
    END;
  END IF;
  INSERT INTO public.role_grants_audit (action, role, target_user_id, actor_user_id, db_role, source, reason)
  VALUES (CASE WHEN TG_OP = 'DELETE' THEN 'revoke' ELSE 'grant' END,
          CASE WHEN TG_OP = 'DELETE' THEN OLD.role ELSE NEW.role END,
          CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END,
          v_actor, session_user || '/' || current_user, v_src, v_reason);
  RETURN NULL;
END
$$;
DROP TRIGGER IF EXISTS user_roles_audit ON public.user_roles;
CREATE TRIGGER user_roles_audit
  AFTER INSERT OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.user_roles_audit();
REVOKE ALL ON FUNCTION public.user_roles_admin_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.user_roles_audit() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3c. Audited admin RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_grant_role(_target uuid, _role public.app_role, _reason text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_caller uuid := auth.uid(); v_rows integer;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF _reason IS NULL OR length(btrim(_reason)) < 3 OR length(_reason) > 500 THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = _target AND u.deleted_at IS NULL
                   AND u.email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'target_not_eligible' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('tklh.admin_role_change', 'admin_rpc', true);
  PERFORM set_config('tklh.role_change_reason', btrim(_reason), true);
  INSERT INTO public.user_roles (user_id, role) VALUES (_target, _role) ON CONFLICT (user_id, role) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  PERFORM set_config('tklh.admin_role_change', '', true);
  PERFORM set_config('tklh.role_change_reason', '', true);
  RETURN v_rows = 1;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_revoke_role(_target uuid, _role public.app_role, _reason text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_caller uuid := auth.uid(); v_rows integer; v_admins integer;
BEGIN
  IF v_caller IS NULL OR NOT public.has_role(v_caller, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF _reason IS NULL OR length(btrim(_reason)) < 3 OR length(_reason) > 500 THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = '22023';
  END IF;
  -- Serialise admin revocations so two admins cannot remove each other at once.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tklh:admin_roles', 0));
  IF _role = 'admin'::public.app_role THEN
    SELECT count(*) INTO v_admins FROM public.user_roles WHERE role = 'admin'::public.app_role;
    IF v_admins <= 1 AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _target AND role = _role) THEN
      RAISE EXCEPTION 'last_admin' USING ERRCODE = '42501';
    END IF;
  END IF;
  PERFORM set_config('tklh.admin_role_change', 'admin_rpc', true);
  PERFORM set_config('tklh.role_change_reason', btrim(_reason), true);
  DELETE FROM public.user_roles WHERE user_id = _target AND role = _role;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  PERFORM set_config('tklh.admin_role_change', '', true);
  PERFORM set_config('tklh.role_change_reason', '', true);
  RETURN v_rows = 1;
END
$$;

REVOKE ALL ON FUNCTION public.admin_grant_role(uuid, public.app_role, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_revoke_role(uuid, public.app_role, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_role(uuid, public.app_role, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_role(uuid, public.app_role, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Clients: read-only on user_roles (the RPCs above are the write path).
--    SECURITY DEFINER paths (handle_new_user, approve_vendor_application,
--    grant_vendor_role_on_approval) keep working for customer/vendor rows.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_roles FROM anon, authenticated;
REVOKE ALL ON public.user_roles FROM anon;

-- ---------------------------------------------------------------------------
-- 5. Remove the hard-coded phone auto-grant (existing rows are untouched).
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_auto_grant_primary_admin ON auth.users;
DROP FUNCTION IF EXISTS public.auto_grant_primary_admin();
