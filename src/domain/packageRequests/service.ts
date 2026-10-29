import { db } from "@/domain/client";
import type { Json } from "@/integrations/supabase/types";
import { grand, venueState, type PackageState, type Tier } from "@/lib/tklhPackages";
import { CATALOG } from "@/data/tklhCatalog";
import { designSpec } from "@/lib/decor/spec";

export function requestTicket() {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return `TK-${String(new Date().getFullYear()).slice(-2)}-${bytes[0].toString(36).toUpperCase().padStart(4, "0").slice(-4)}`;
}
export async function submitPackageRequest(name: string, phone: string, tier: Tier, state: PackageState) {
  const hall = CATALOG.venues.find(v => v.id === state.selections.hall);
  if (state.services.includes("hall") && (!hall || !venueState(hall, state.event).ok)) throw new Error("اختر قاعة تناسب العدد والتاريخ");
  if (grand(state) <= 0 || state.event.men + state.event.women <= 0) throw new Error("أكمل تفاصيل باقتك");
  for (let attempt = 0; attempt < 3; attempt++) {
    const ticket = requestTicket();
    const v2 = state.selections.studioV2 && state.selections.studio && state.selections.studioV2.baseKosha === state.selections.studio.base ? state.selections.studioV2 : undefined;
    const selections: Json = { ...state.selections, studio: state.selections.studio ? { ...state.selections.studio } : undefined, studioV2: v2 ? (JSON.parse(JSON.stringify(v2)) as Json) : undefined, studio_spec: v2 ? (JSON.parse(JSON.stringify(designSpec(v2))) as Json) : undefined, decorCall: state.selections.decorCall ? { ...state.selections.decorCall } : undefined, services: state.services, quantities: state.quantities, event_type: state.event.type };
    const { error } = await db.from("package_requests").insert({ ticket, name: name.trim(), phone, tier, event_date: state.event.date, men: state.event.men, women: state.event.women, selections, total: grand(state) });
    if (!error) return ticket;
    if (error.code !== "23505") throw error;
  }
  throw new Error("تعذّر حفظ الطلب، حاول مرة أخرى.");
}