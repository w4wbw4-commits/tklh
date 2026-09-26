import { db } from "@/domain/client";
import type { BookingStatus, Insert, Update } from "@/domain/types";

// ---------------------------------------------------------------------------
// bookings domain — customer, partner, and admin reads plus status changes.
// Status side effects (calendar blocking, notifications) stay in the database
// triggers exactly as today; this service only writes the row.
// ---------------------------------------------------------------------------

export const BOOKING_WITH_VENDOR =
  "*, vendor:vendors_public(business_name, category, city)";

export const listForCustomer = (customerId: string) =>
  db
    .from("bookings")
    .select(BOOKING_WITH_VENDOR)
    .eq("customer_id", customerId)
    .order("event_date", { ascending: true });

export const listForEvent = (eventId: string) =>
  db
    .from("bookings")
    .select(BOOKING_WITH_VENDOR)
    .eq("event_id", eventId)
    .order("event_date", { ascending: true });

export const listForVendor = (vendorId: string) =>
  db
    .from("bookings")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("event_date", { ascending: true });

export const getById = (id: string) =>
  db.from("bookings").select("*").eq("id", id).maybeSingle();

export const create = (payload: Insert<"bookings">) =>
  db.from("bookings").insert(payload).select("*").single();

export const createMany = (payloads: Insert<"bookings">[]) =>
  db.from("bookings").insert(payloads).select("id");

export const setStatus = (id: string, status: BookingStatus) =>
  db.from("bookings").update({ status }).eq("id", id);

export const update = (id: string, patch: Update<"bookings">) =>
  db.from("bookings").update(patch).eq("id", id);

/**
 * Cancel a booking without deleting it. The row stays for history; the
 * `cancelled` status makes the database trigger recompute
 * `vendor_availability` for that vendor/date, so the calendar and the
 * customer-facing search free up the exact sections that were held.
 * A reason is mandatory — callers must validate before invoking.
 */
export const cancel = (
  id: string,
  reason: string,
  byUserId: string | null,
  byRole: "vendor" | "customer" | "admin",
) =>
  db
    .from("bookings")
    .update({
      status: "cancelled",
      cancellation_reason: reason,
      cancelled_at: new Date().toISOString(),
      cancelled_by: byUserId,
      cancelled_by_role: byRole,
    } as Update<"bookings">)
    .eq("id", id);

/** Reject a pending request with a stored reason (no phantom hold left behind). */
export const rejectWithReason = (
  id: string,
  reason: string,
  byUserId: string | null,
  byRole: "vendor" | "admin",
) =>
  db
    .from("bookings")
    .update({
      status: "rejected",
      cancellation_reason: reason,
      cancelled_at: new Date().toISOString(),
      cancelled_by: byUserId,
      cancelled_by_role: byRole,
    } as Update<"bookings">)
    .eq("id", id);

export const confirmAttendance = (id: string, byUserId: string) =>
  db
    .from("bookings")
    .update({ attendance_confirmed_at: new Date().toISOString(), attendance_confirmed_by: byUserId })
    .eq("id", id);

export const listChecklists = (bookingId: string) =>
  db
    .from("booking_checklists")
    .select("*")
    .eq("booking_id", bookingId)
    .order("sort_order", { ascending: true });

export const setChecklistDone = (id: string, done: boolean) =>
  db.from("booking_checklists").update({ done }).eq("id", id);

// ---------------------------------------------------------------------------
// Additional selects used by vendor/admin/customer screens. Each is a thin,
// exact-match wrapper around the query previously inlined in the component.
// ---------------------------------------------------------------------------

export const BOOKING_WITH_PACKAGE_FULL =
  "id, event_id, event_date, start_time, end_time, status, total_price, paid_amount, guest_count, customer_id, attendance_confirmed_at, booking_section, cancellation_reason, cancelled_by_role, cancelled_at, package:packages(name)";

export const listForVendorWithPackageAsc = (vendorId: string) =>
  db
    .from("bookings")
    .select(BOOKING_WITH_PACKAGE_FULL)
    .eq("vendor_id", vendorId)
    .order("event_date", { ascending: true });

export const listForVendorFinancials = (vendorId: string) =>
  db
    .from("bookings")
    .select("id, event_date, status, total_price, paid_amount, customer_id, package:packages(name)")
    .eq("vendor_id", vendorId)
    .order("event_date", { ascending: false });

export const listForVendorOverview = (vendorId: string) =>
  db
    .from("bookings")
    .select("id, event_date, total_price, status, booking_section")
    .eq("vendor_id", vendorId);

export const listForVendorSales = (vendorId: string) =>
  db
    .from("bookings")
    .select("id, event_date, total_price, status, guest_count")
    .eq("vendor_id", vendorId)
    .order("event_date", { ascending: false });

export const listForVendorAnalytics = (vendorId: string) =>
  db
    .from("bookings")
    .select("event_date, total_price, status")
    .eq("vendor_id", vendorId);

export const listUpcomingForVendor = (vendorId: string, fromDate: string) =>
  db
    .from("bookings")
    .select("id, event_date, vendor_id")
    .eq("vendor_id", vendorId)
    .gte("event_date", fromDate)
    .in("status", ["pending", "confirmed"])
    .order("event_date");

export const listPendingWithDetails = () =>
  db
    .from("bookings")
    .select(`
      id, status, total_price, paid_amount, event_id, vendor_id,
      package_id, platform_package_id, event_date, customer_id,
      vendor:vendors(business_name, category, phone, user_id),
      package:packages(name),
      platform_package:platform_packages(name),
      event:events(title, city, guest_count)
    `)
    .or(`status.eq.pending,and(status.eq.rejected,replaced_by_booking_id.is.null,event_id.not.is.null,event_date.gte.${new Date().toISOString().slice(0, 10)})`)
    .order("created_at", { ascending: false });

/**
 * How many booking requests are still waiting on this vendor's answer. Drives
 * the portal's persistent "new request" alert: the alert clears only when the
 * request is actually accepted or rejected, never by reading a notification.
 */
export const countPendingForVendor = (vendorId: string) =>
  db
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", vendorId)
    .eq("status", "pending");

/** Oldest pending request for this vendor — used to deep-link the alert. */
export const firstPendingForVendor = (vendorId: string) =>
  db
    .from("bookings")
    .select("id, event_date, booking_section, created_at")
    .eq("vendor_id", vendorId)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

export const countActive = () =>
  db.from("bookings").select("*", { count: "exact", head: true }).in("status", ["pending", "confirmed"]);

export const listForEventWithVendorTier = (eventId: string) =>
  db
    .from("bookings")
    .select("*, vendor:vendors(business_name, category, city), package:packages(name, tier)")
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });

export const listTimelineForEvent = (eventId: string) =>
  db
    .from("bookings")
    .select(
      "id, status, event_date, attendance_confirmed_at, vendor_id, vendor:vendors(business_name, category, phone), package:packages(name)",
    )
    .eq("event_id", eventId)
    .order("event_date", { ascending: true });

export const getByIdWithVendorAndPackage = (id: string) =>
  db
    .from("bookings")
    .select("*, vendor:vendors(business_name, category), package:packages(name)")
    .eq("id", id)
    .maybeSingle();

export const getByIdInvoiceDetail = (id: string) =>
  db
    .from("bookings")
    .select(
      "*, vendor:vendors(business_name, category, city, vat_number), package:packages(name, description), event:events(title, city, guest_count)",
    )
    .eq("id", id)
    .maybeSingle();

export const listChecklistsByCategory = (bookingId: string) =>
  db.from("booking_checklists").select("*").eq("booking_id", bookingId).order("category");

export const insertChecklists = (items: Insert<"booking_checklists">[]) =>
  db.from("booking_checklists").insert(items).select();

/** Subscribe to any change on a vendor's bookings (used by VendorBookings tab). */
export const subscribeVendorBookings = (vendorId: string, onChange: () => void) => {
  const channel = db
    .channel(`vendor-bookings-${vendorId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "bookings", filter: `vendor_id=eq.${vendorId}` },
      onChange,
    )
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

/**
 * Same as subscribeVendorBookings but on a uniquely named channel, so a
 * layout-level listener and a page-level listener can coexist.
 */
export const subscribeVendorBookingsUnique = (vendorId: string, onChange: () => void) => {
  const channel = db
    .channel(`vendor-bookings-${vendorId}-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "bookings", filter: `vendor_id=eq.${vendorId}` },
      onChange,
    )
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

/** Subscribe to any change on a vendor's bookings (used by VendorFinancials). */
export const subscribeVendorFinancials = (vendorId: string, onChange: () => void) => {
  const channel = db
    .channel(`vendor-financials-${vendorId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "bookings", filter: `vendor_id=eq.${vendorId}` },
      onChange,
    )
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

/** Subscribe to booking + payment changes for the admin pending-bookings screen. */
export const subscribeAdminPending = (onChange: () => void) => {
  const channel = db
    .channel("admin-pending-bookings")
    .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, onChange)
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

export const listConfirmedAwaitingAttendance = (uptoDate: string) =>
  db
    .from("bookings")
    .select("id, event_date, attendance_confirmed_at, status, notes, customer_id, vendor:vendors(business_name, category, phone)")
    .eq("status", "confirmed")
    .is("attendance_confirmed_at", null)
    .lte("event_date", uptoDate)
    .order("event_date", { ascending: false });

/** Subscribe to any change on the bookings table (admin late-alerts screen). */
export const subscribeAllBookings = (onChange: () => void) => {
  const channel = db
    .channel("admin-late-alerts")
    .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, onChange)
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

/** Full admin bookings feed for the Admin.tsx "bookings" tab. */
export const listAllForAdmin = () =>
  db
    .from("bookings")
    .select("id, event_date, status, total_price, paid_amount, created_at, vendor:vendors(business_name, category)")
    .order("created_at", { ascending: false });

/** Subscribe to bookings + payments + planner_interest for the admin dashboard shell. */
export const subscribeAdminDashboard = (onChange: () => void, onSignupChange: () => void) => {
  const channel = db
    .channel("admin-realtime")
    .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "planner_interest" }, onSignupChange)
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

export const listConfirmedForEventWithVendorTier = (eventId: string) =>
  db
    .from("bookings")
    .select("*, vendor:vendors(business_name, category, city), package:packages(name, tier)")
    .eq("event_id", eventId)
    .eq("status", "confirmed");

export const listForEventWithVendorTierAsc = (eventId: string) =>
  db
    .from("bookings")
    .select("*, vendor:vendors(business_name, category, city), package:packages(name, tier)")
    .eq("event_id", eventId)
    .order("event_date", { ascending: true });

export const listStatusPriceForEvent = (eventId: string) =>
  db.from("bookings").select("status, total_price, paid_amount").eq("event_id", eventId);

export const listSummaryForEventAsc = (eventId: string) =>
  db
    .from("bookings")
    .select("id, status, total_price, vendor:vendors(business_name, category)")
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });

/** Subscribe to vendors + reviews + review_replies + bookings for the admin control tab. */
export const subscribeAdminGrandControl = (onChange: () => void) => {
  const channel = db
    .channel("admin-grand")
    .on("postgres_changes", { event: "*", schema: "public", table: "vendors" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "reviews" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "review_replies" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, onChange)
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
};

/** Confirmed events for this vendor inside a date window — calendar alerts. */
export const listConfirmedBetween = (vendorId: string, from: string, to: string) =>
  db
    .from("bookings")
    .select("id, event_date, booking_section")
    .eq("vendor_id", vendorId)
    .eq("status", "confirmed")
    .gte("event_date", from)
    .lte("event_date", to)
    .order("event_date", { ascending: true });

/**
 * Confirmed bookings whose collected amount is still below the agreed price —
 * the financial alert in the partner portal.
 */
export const listOutstandingForVendor = (vendorId: string) =>
  db
    .from("bookings")
    .select("id, event_date, total_price, paid_amount")
    .eq("vendor_id", vendorId)
    .eq("status", "confirmed")
    .not("total_price", "is", null);

/** Admin: swap a rejected provider in a joint booking for another of the same trade. */
export const adminReplaceVendor = (bookingId: string, newVendorId: string) =>
  db.rpc("admin_replace_booking_vendor", { _booking_id: bookingId, _new_vendor_id: newVendorId });
