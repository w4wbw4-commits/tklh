-- ===========================================================================
-- REVIEW-ONLY ROLLBACK for 003 — NOT APPLIED. Use only if 003 breaks a
-- legitimate admin workflow. It restores client write access exactly as it
-- was observed live, but it NEVER re-creates the hard-coded phone auto-grant
-- trigger, and it KEEPS the audit table and its rows (evidence is not
-- destroyed). No user_roles row is added or removed.
-- ===========================================================================
DROP TRIGGER IF EXISTS user_roles_admin_guard ON public.user_roles;
DROP TRIGGER IF EXISTS user_roles_audit ON public.user_roles;
DROP FUNCTION IF EXISTS public.user_roles_admin_guard();
DROP FUNCTION IF EXISTS public.user_roles_audit();
DROP FUNCTION IF EXISTS public.admin_grant_role(uuid, public.app_role, text);
DROP FUNCTION IF EXISTS public.admin_revoke_role(uuid, public.app_role, text);

-- Live state before 003 (policy + grants as read from the catalog on 2026-10-29).
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
GRANT INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;

-- public.role_grants_audit is intentionally kept (append-only evidence).
-- trg_auto_grant_primary_admin / auto_grant_primary_admin are intentionally NOT restored.
