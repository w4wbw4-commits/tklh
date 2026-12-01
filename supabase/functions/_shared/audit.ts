// ---------------------------------------------------------------------------
// Security audit trail writer for edge functions (service-role insert into the
// append-only `audit_logs` table). Never throws and never stores a full phone
// number, a code or a password.
// ---------------------------------------------------------------------------
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

export const maskPhone = (phone: string): string => `***${phone.replace(/\D+/g, "").slice(-3)}`;

export const clientIp = (req: Request): string | null =>
  (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim().slice(0, 64) || null;

export type AuditEvent = {
  event_type: string;
  severity?: "info" | "warn" | "alert";
  actor_id?: string | null;
  subject?: string | null;
  details?: Record<string, unknown>;
};

// deno-lint-ignore no-explicit-any
export const logAudit = async (admin: SupabaseClient<any, any, any>, req: Request, event: AuditEvent) => {
  try {
    await admin.from("audit_logs").insert({
      event_type: event.event_type,
      severity: event.severity ?? "info",
      actor_id: event.actor_id ?? null,
      actor_role: "system",
      subject: event.subject ?? null,
      ip_address: clientIp(req),
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300) || null,
      details: event.details ?? {},
    });
  } catch (error) {
    console.error("audit log write failed:", error instanceof Error ? error.name : "error");
  }
};

/** Finds an auth user by e-mail, paging through every account. */
// deno-lint-ignore no-explicit-any
export const findUserByEmail = async (admin: SupabaseClient<any, any, any>, email: string) => {
  const wanted = email.toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (hit) return hit;
    if (data.users.length < 1000) break;
  }
  return null;
};
