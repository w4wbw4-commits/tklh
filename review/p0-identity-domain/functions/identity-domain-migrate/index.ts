// REVIEW-ONLY candidate (P0). Target: supabase/functions/identity-domain-migrate/index.ts (Deno entrypoint)
// Requires verify_jwt = true for this function (default) — no config.toml change needed.
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { createMigrateHandler } from "./handler.ts";
import type { AdminApi } from "../_shared/identity-domain-migrate.ts";

const url = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const handler = url && serviceKey
  ? (() => {
      const svc = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const admin: AdminApi = svc.auth.admin;
      return createMigrateHandler({
        admin,
        legacyDomainSafe: Deno.env.get("IDENTITY_LEGACY_DOMAIN_SAFE") === "null-mx-verified",
        async callerIsAdmin(bearer) {
          const { data, error } = await svc.auth.getUser(bearer); // validated by the auth server
          if (error || !data.user) return false;
          const r = await svc.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
          return !r.error && r.data === true;
        },
      });
    })()
  : () => Promise.resolve(new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }));

Deno.serve(handler);
