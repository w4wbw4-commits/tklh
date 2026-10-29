// REVIEW-ONLY candidate (P0). Target: supabase/functions/identity-domain-migrate/handler.ts
// One-shot, admin-only operation that runs core/migrate.ts with the server's
// service-role client (the service-role key is never available to people).
// Dry-run unless an exact confirmation phrase is sent. Output: counts + user
// IDs only. Delete the function after the migration window.

import { runMigration, type AdminApi } from "../_shared/identity-domain-migrate.ts";

export const CONFIRM_FORWARD = "MIGRATE phone.tekillah.app TO phone.tklh.sa";
export const CONFIRM_ROLLBACK = "ROLLBACK phone.tklh.sa TO phone.tekillah.app";

const ALLOWED_ORIGINS = [
  /^https:\/\/admin\.tklh\.sa$/,
  /^https:\/\/id-preview--d978ea61-fed9-4b34-bbe9-757c7793d22b\.lovable\.app$/,
];

export interface MigrateDeps {
  admin: AdminApi;
  /** Validates the bearer token with the auth server AND checks has_role(admin) in the database. */
  callerIsAdmin(bearer: string): Promise<boolean>;
  /** From env IDENTITY_LEGACY_DOMAIN_SAFE === "null-mx-verified"; required for rollback only. */
  legacyDomainSafe: boolean;
}

const headers = (origin: string | null): Record<string, string> => {
  const h: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
  if (origin && ALLOWED_ORIGINS.some((r) => r.test(origin))) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "authorization, x-client-info, apikey, content-type";
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  return h;
};
const json = (b: unknown, status: number, origin: string | null) => new Response(JSON.stringify(b), { status, headers: headers(origin) });

export function createMigrateHandler(deps: MigrateDeps) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
    if (origin !== null && !ALLOWED_ORIGINS.some((r) => r.test(origin))) return json({ error: "forbidden_origin" }, 403, null);

    const bearer = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.get("authorization") ?? "")?.[1];
    if (!bearer) return json({ error: "unauthorized" }, 401, origin);
    let isAdmin = false;
    try { isAdmin = await deps.callerIsAdmin(bearer); } catch { isAdmin = false; }
    if (!isAdmin) return json({ error: "forbidden" }, 403, origin);

    let body: Record<string, unknown>;
    try {
      const text = await req.text();
      if (text.length > 1024) return json({ error: "payload_too_large" }, 413, origin);
      body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    } catch { return json({ error: "invalid_body" }, 400, origin); }
    for (const k of Object.keys(body)) if (!["mode", "direction", "confirm"].includes(k)) return json({ error: "unexpected_field" }, 400, origin);

    const direction = body.direction === "rollback" ? "rollback" : body.direction === undefined || body.direction === "forward" ? "forward" : null;
    if (!direction) return json({ error: "invalid_direction" }, 400, origin);
    const execute = body.mode === "execute";
    if (!execute && body.mode !== undefined && body.mode !== "dry-run") return json({ error: "invalid_mode" }, 400, origin);
    if (execute && body.confirm !== (direction === "forward" ? CONFIRM_FORWARD : CONFIRM_ROLLBACK)) {
      return json({ error: "confirmation_required" }, 400, origin);
    }
    if (direction === "rollback" && !deps.legacyDomainSafe) return json({ error: "rollback_refused" }, 409, origin);

    try {
      const r = await runMigration(deps.admin, { execute, direction, legacyDomainControlledWithNullMx: deps.legacyDomainSafe });
      console.log(JSON.stringify({ fn: "identity-domain-migrate", mode: r.mode, direction: r.direction, planned: r.planned,
        migrated: r.migrated, conflicts: r.conflicts.length, unconfirmed: r.unconfirmed.length, failed: r.failed.length }));
      return json({ ok: r.failed.length === 0 && r.conflicts.length === 0, ...r }, 200, origin);
    } catch {
      return json({ error: "migration_failed" }, 500, origin);
    }
  };
}
