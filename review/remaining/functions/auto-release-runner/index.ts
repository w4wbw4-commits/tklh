// CANDIDATE scheduled runner (under review/, not deployable). Calls run_auto_release (024) as service_role.
// Defaults to a DRY RUN; a real release needs AUTO_RELEASE_LIVE=on, which requires the owner's written
// approval of the release policy. No cron is created by this repository.
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const secret = Deno.env.get("AUTO_RELEASE_SECRET");
  if (!secret || req.headers.get("x-runner-secret") !== secret) return new Response("forbidden", { status: 403 });
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return new Response("not configured", { status: 500 });
  const live = Deno.env.get("AUTO_RELEASE_LIVE") === "on";
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("run_auto_release", { _dry_run: !live });
  if (error) return Response.json({ ok: false, error: "run_failed" }, { status: 500 });
  return Response.json({ ok: true, dry_run: !live, run_id: data });
});
