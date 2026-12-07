import { db } from "@/domain/client";
import type { Json } from "@/integrations/supabase/types";
import { requestTicket } from "@/domain/packageRequests/service";
import type { CartLine, OrderForm } from "@/lib/order/order";
import { buildRequest, normalizePhone, packageDeal, requestDetails, type Contact, type OrderRequest } from "@/lib/order/request";

/** Why a request was not saved, without any database text: the screen picks its own calm sentence. */
export class RequestSaveError extends Error { constructor(public reason: "save" | "rate") { super(reason); } }

/**
 * Saves a confirmed order through the existing request paths, with existing columns only:
 * an order with a package goes to `package_requests`, an order of services only to `planner_interest`.
 * Visitors may add a request but cannot read it back, so nothing is selected after the insert.
 */
export async function submitOrderRequest(lines: CartLine[], form: OrderForm, contact: Contact, lang: "ar" | "en"): Promise<OrderRequest> {
  const phone = normalizePhone(contact.phone); const name = contact.name.trim(); const at = new Date().toISOString();
  if (!phone || name.length < 2 || !lines.length) throw new RequestSaveError("save");
  const deal = packageDeal(lines);
  if (deal) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const req = buildRequest(lines, form, name, at, requestTicket());
      const { error } = await db.from("package_requests").insert({
        ticket: req.ref, name, phone, tier: deal.tier, event_date: req.date, men: req.men, women: req.women,
        selections: requestDetails(lines, req, contact, lang) as unknown as Json, total: req.total,
      });
      if (!error) return req;
      if (error.code !== "23505") throw new RequestSaveError("save");
    }
    throw new RequestSaveError("save");
  }
  // no human-readable reference column here: the row id is chosen now and shown in short form
  const id = crypto.randomUUID();
  const req = buildRequest(lines, form, name, at, id.slice(0, 8).toUpperCase());
  const { error } = await db.from("planner_interest").insert({ id, full_name: name, phone, details: requestDetails(lines, req, contact, lang) as unknown as Json });
  if (error) throw new RequestSaveError(/rate_limited/.test(error.message ?? "") ? "rate" : "save");
  return req;
}

export interface TeamRequest {
  id: string; source: "package" | "services"; ref: string; at: string; name: string; phone: string; date: string; men: number; women: number; total: number;
  details: Record<string, unknown>;
}
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Read-only list for the team (admins only, through the read access they already have). */
export async function listTeamRequests(): Promise<TeamRequest[]> {
  const [pkg, svc] = await Promise.all([
    db.from("package_requests").select("id, ticket, name, phone, tier, event_date, men, women, selections, total, created_at").order("created_at", { ascending: false }).limit(300),
    db.from("planner_interest").select("id, full_name, phone, details, created_at").eq("details->>kind", "order").order("created_at", { ascending: false }).limit(300),
  ]);
  if (pkg.error) throw pkg.error; if (svc.error) throw svc.error;
  const rows: TeamRequest[] = [
    ...(pkg.data ?? []).map(r => ({ id: r.id, source: "package" as const, ref: r.ticket, at: r.created_at, name: r.name, phone: r.phone, date: r.event_date, men: r.men, women: r.women, total: Number(r.total), details: { ...obj(r.selections), tier: r.tier } })),
    ...(svc.data ?? []).map(r => { const d = obj(r.details); return { id: r.id, source: "services" as const, ref: String(d.ref ?? r.id.slice(0, 8).toUpperCase()), at: r.created_at, name: r.full_name, phone: r.phone, date: String(d.date ?? ""), men: Number(d.menGuests) || 0, women: Number(d.womenGuests) || 0, total: Number(d.total) || 0, details: d }; }),
  ];
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}
