import { db } from "@/domain/client";

// ---------------------------------------------------------------------------
// activity domain — partner audit log. Booking / manual-day changes are
// written by database triggers; the client only records its own sign-in.
// ---------------------------------------------------------------------------

export const listForVendor = (vendorId: string, limit = 200) =>
  db
    .from("partner_activity_log")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("created_at", { ascending: false })
    .limit(limit);

export const logLogin = (vendorId: string, userId: string) =>
  db.from("partner_activity_log").insert({
    vendor_id: vendorId,
    actor_id: userId,
    action: "login",
    details: { user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 300) : null },
  });
