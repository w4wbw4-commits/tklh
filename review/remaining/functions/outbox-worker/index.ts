// CANDIDATE edge function (lives under review/, so it cannot be deployed by accident).
// Drains the notification outbox. Invoked by a scheduler with a shared secret; never by browsers.
// Real e-mail delivery is BLOCKED until the owner chooses a provider and adds its credentials:
// EMAIL_PROVIDER must be "mock" here; any other value refuses to run.
import { createClient } from "npm:@supabase/supabase-js@2";
import { MockEmailProvider, runOnce, type OutboxRow } from "../_shared/outboxCore.ts";

Deno.serve(async (req) => {
  const secret = Deno.env.get("OUTBOX_WORKER_SECRET");
  if (!secret || req.headers.get("x-worker-secret") !== secret) return new Response("forbidden", { status: 403 });
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return new Response("not configured", { status: 500 });
  const providerName = Deno.env.get("EMAIL_PROVIDER") ?? "mock";
  if (providerName !== "mock") return new Response("email provider not approved (BLOCKED)", { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false } });
  const call = async <T,>(fn: string, args: Record<string, unknown>) => {
    const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message); return data as T;
  };
  const summary = await runOnce({
    claim: (n) => call<OutboxRow[]>("outbox_claim", { _limit: n }),
    complete: (id) => call<void>("outbox_complete", { _id: id }),
    fail: (id, e) => call<string>("outbox_fail", { _id: id, _error: e }),
    recipient: async (u) => (await call<{ email: string | null; display_name: string | null }[]>("outbox_recipient", { _user_id: u }))?.[0] ?? null,
    email: new MockEmailProvider(),
  });
  return Response.json(summary);   // counts only — no addresses or payloads
});
