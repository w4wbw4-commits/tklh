// CANDIDATE ONLY — review/decor-studio. Not deployed. Requires migration 001 and a separate approval.
// POST { designId: uuid, vendorId?: uuid }  (Authorization: Bearer <user JWT>)
// Caller must be an admin, or the partner owning the assigned vendor. Prices come only from the
// partner's inventory in the database; the browser's totals are never read.
import { createClient } from "npm:@supabase/supabase-js@2";
import { computeQuote, readDesign, type InventoryItem } from "../../core/quote.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method" });
  const url = Deno.env.get("SUPABASE_URL")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "auth" });
  const db = createClient(url, service, { auth: { persistSession: false } });
  const { data: who, error: authErr } = await db.auth.getUser(token);
  if (authErr || !who?.user) return json(401, { error: "auth" });

  let body: { designId?: unknown; vendorId?: unknown };
  try { body = await req.json(); } catch { return json(400, { error: "body" }); }
  if (typeof body.designId !== "string" || !UUID.test(body.designId)) return json(400, { error: "designId" });
  if (body.vendorId != null && (typeof body.vendorId !== "string" || !UUID.test(body.vendorId))) return json(400, { error: "vendorId" });

  const { data: row } = await db.from("decor_designs").select("id, design, assigned_vendor_id, package_request_id").eq("id", body.designId).maybeSingle();
  if (!row) return json(404, { error: "design" });
  const { data: isAdmin } = await db.rpc("has_role", { _user_id: who.user.id, _role: "admin" });
  const vendorId = (isAdmin && typeof body.vendorId === "string" ? body.vendorId : row.assigned_vendor_id) as string | null;
  if (!vendorId) return json(409, { error: "no vendor assigned" });
  if (!isAdmin) {
    const { data: v } = await db.from("vendors").select("id").eq("id", vendorId).eq("user_id", who.user.id).maybeSingle();
    if (!v || vendorId !== row.assigned_vendor_id) return json(403, { error: "forbidden" });
  }
  const design = readDesign(row.design);
  if (!design) return json(422, { error: "invalid design" });
  const { data: reqRow } = await db.from("package_requests").select("event_date").eq("id", row.package_request_id).single();
  const eventDate = String(reqRow?.event_date ?? "");
  const [{ data: available }, { data: inventory }] = await Promise.all([
    db.rpc("decor_vendor_available", { _vendor_id: vendorId, _date: eventDate }),
    db.from("decor_inventory_items").select("*").eq("vendor_id", vendorId).eq("active", true),
  ]);
  const quote = computeQuote({ design, vendorId, eventDate, available: available === true, inventory: (inventory ?? []) as InventoryItem[] });
  // Only an admin quote for the assigned vendor (or the assigned partner) is persisted.
  if (vendorId === row.assigned_vendor_id) await db.from("decor_designs").update({ server_quote: quote, quoted_at: quote.computedAt, status: "quoted" }).eq("id", row.id);
  return json(200, quote);
});
