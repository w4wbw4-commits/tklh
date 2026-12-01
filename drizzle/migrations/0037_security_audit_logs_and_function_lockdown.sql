-- ---------------------------------------------------------------------------
-- 1. Append-only security audit log (admin read-only)
-- ---------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  event_type text NOT NULL,
  severity text NOT NULL DEFAULT 'info',
  actor_id uuid,
  actor_role text,
  subject text,
  target_table text,
  target_id text,
  ip_address text,
  user_agent text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);

GRANT SELECT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO service_role;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read audit logs" ON public.audit_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE INDEX audit_logs_created_at_idx ON public.audit_logs (created_at DESC);
CREATE INDEX audit_logs_event_created_idx ON public.audit_logs (event_type, created_at DESC);
CREATE INDEX audit_logs_ip_created_idx ON public.audit_logs (ip_address, created_at DESC);

CREATE OR REPLACE FUNCTION public.audit_logs_block_changes()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END $$;

CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_logs_block_changes();
CREATE TRIGGER audit_logs_no_truncate
  BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_logs_block_changes();

-- Request metadata helpers (never raise) -------------------------------------
CREATE OR REPLACE FUNCTION public.audit_request_header(_name text)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE h text;
BEGIN
  h := current_setting('request.headers', true);
  IF h IS NULL OR h = '' THEN RETURN NULL; END IF;
  RETURN left(h::json ->> _name, 300);
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.audit_write(
  _event text, _severity text, _subject text, _table text, _target text, _details jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  role_name text;
  ip text;
BEGIN
  IF uid IS NULL THEN
    role_name := 'system';
  ELSE
    SELECT CASE
      WHEN bool_or(role = 'admin') THEN 'admin'
      WHEN bool_or(role = 'vendor') THEN 'vendor'
      ELSE 'customer' END
    INTO role_name FROM public.user_roles WHERE user_id = uid;
    role_name := coalesce(role_name, 'user');
  END IF;
  ip := nullif(btrim(split_part(coalesce(public.audit_request_header('x-forwarded-for'), ''), ',', 1)), '');
  INSERT INTO public.audit_logs (event_type, severity, actor_id, actor_role, subject, target_table, target_id, ip_address, user_agent, details)
  VALUES (left(_event, 60), left(coalesce(_severity, 'info'), 10), uid, role_name, left(_subject, 120), _table, left(_target, 80), left(ip, 64),
          left(public.audit_request_header('user-agent'), 300), coalesce(_details, '{}'::jsonb));
END $$;

-- Generic capture trigger: TG_ARGV[0]=event, [1]=severity, [2]=comma list of columns to record
CREATE OR REPLACE FUNCTION public.audit_capture()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rec jsonb;
  old_rec jsonb;
  det jsonb := '{}'::jsonb;
  k text;
BEGIN
  IF TG_OP = 'DELETE' THEN rec := to_jsonb(OLD); ELSE rec := to_jsonb(NEW); END IF;
  IF TG_OP = 'UPDATE' THEN old_rec := to_jsonb(OLD); END IF;
  FOREACH k IN ARRAY string_to_array(coalesce(TG_ARGV[2], ''), ',') LOOP
    IF TG_OP = 'UPDATE' THEN
      IF (old_rec -> k) IS DISTINCT FROM (rec -> k) THEN
        det := det || jsonb_build_object(k, jsonb_build_object('from', old_rec -> k, 'to', rec -> k));
      END IF;
    ELSE
      det := det || jsonb_build_object(k, rec -> k);
    END IF;
  END LOOP;
  IF TG_OP = 'UPDATE' AND det = '{}'::jsonb THEN RETURN NULL; END IF;
  PERFORM public.audit_write(TG_ARGV[0], TG_ARGV[1], NULL, TG_TABLE_NAME, rec ->> 'id', det || jsonb_build_object('op', TG_OP));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Auditing must never block the business write.
  RETURN NULL;
END $$;

CREATE TRIGGER audit_user_roles AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('permission_change', 'warn', 'user_id,role');
CREATE TRIGGER audit_payments AFTER INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('payment_event', 'info', 'status,amount,total_charged,method,booking_id');
CREATE TRIGGER audit_vendors AFTER UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('admin_action', 'info', 'approval_status,verified,active,hidden,cancellation_policy_status');
CREATE TRIGGER audit_platform_settings AFTER UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('admin_action', 'warn', 'commission_percent,vat_percent,auto_release_days,vat_number');
CREATE TRIGGER audit_payout_requests AFTER UPDATE ON public.payout_requests
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('admin_action', 'info', 'status,amount');
CREATE TRIGGER audit_vendor_applications AFTER UPDATE ON public.vendor_applications
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('admin_action', 'info', 'status');
CREATE TRIGGER audit_packages AFTER UPDATE ON public.packages
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('admin_action', 'info', 'approval_status');
CREATE TRIGGER audit_bookings_delete AFTER DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.audit_capture('admin_action', 'warn', 'status,total_price,vendor_id');

-- Sign-in events reported by the app (masked identifier, capped per address) --
CREATE OR REPLACE FUNCTION public.log_auth_event(_event text, _identifier text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ip text := nullif(btrim(split_part(coalesce(public.audit_request_header('x-forwarded-for'), ''), ',', 1)), '');
  digits text := regexp_replace(coalesce(_identifier, ''), '\D', '', 'g');
  masked text;
  recent int;
BEGIN
  IF _event NOT IN ('login_success', 'login_failed', 'logout', 'password_reset_requested', 'password_changed') THEN
    RETURN;
  END IF;
  IF _event IN ('login_success', 'logout', 'password_changed') AND auth.uid() IS NULL THEN
    RETURN;
  END IF;
  SELECT count(*) INTO recent FROM public.audit_logs
   WHERE created_at > now() - interval '1 hour'
     AND ip_address IS NOT DISTINCT FROM ip
     AND event_type IN ('login_success', 'login_failed', 'logout', 'password_reset_requested', 'password_changed');
  IF recent >= 60 THEN RETURN; END IF;
  masked := CASE WHEN length(digits) >= 3 THEN '***' || right(digits, 3) ELSE NULL END;
  PERFORM public.audit_write(_event, CASE WHEN _event = 'login_failed' THEN 'warn' ELSE 'info' END, masked, NULL, NULL, '{"source":"app"}'::jsonb);
EXCEPTION WHEN OTHERS THEN
  RETURN;
END $$;

REVOKE EXECUTE ON FUNCTION public.audit_write(text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_request_header(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_auth_event(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_auth_event(text, text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Lock internal routines: trigger functions are never called directly
-- ---------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prorettype = 'trigger'::regtype
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
  END LOOP;
END $$;

-- Schedule permission checks are used only by signed-in policies.
REVOKE EXECUTE ON FUNCTION public.can_view_event_schedule(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_event_schedule(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.can_edit_schedule_for_vendor(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_edit_schedule_for_vendor(uuid, uuid) TO authenticated, service_role;