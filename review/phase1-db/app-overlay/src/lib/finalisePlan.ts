// ---------------------------------------------------------------------------
// Finalise a pending plan into real DB rows
// ---------------------------------------------------------------------------
// Used in two places:
//  1. PlanningWizard.handleFinish — when an authenticated user clicks "Confirm".
//  2. Dashboard mount — when a guest signed in with a snapshot waiting in
//     localStorage. The dashboard hands the snapshot to this helper, then
//     clears storage and redirects to checkout.
// Returns the first booking id so the caller can redirect to /checkout/:id.
// ---------------------------------------------------------------------------


import { eventsService, bookingsService, packagesService, vendorsService } from "@/domain";
import type { PendingPlan } from "@/lib/pendingPlan";
import { serviceAvailability } from "@/domain/availability/scoped";
import type { TFunction } from "i18next";

export interface FinalisePlanInput {
  userId: string;
  plan: PendingPlan;
  t: TFunction;
}

export interface FinalisePlanResult {
  eventId: string;
  bookingIds: string[];
}

export const finalisePlan = async ({
  userId,
  plan,
  t,
}: FinalisePlanInput): Promise<FinalisePlanResult> => {
  const guests = (plan.men ?? 0) + (plan.women ?? 0);
  const visionNote = [plan.vision, (plan.selectedChips ?? []).join(" • ")]
    .filter(Boolean).join("\n");

  // Tag the event when this is a fast-track package booking so the admin can
  // see at a glance which event needs manual vendor assignment.
  const pkgTag = plan.packageSelection
    ? `[PACKAGE_BOOKING:${plan.packageSelection.key}:${plan.packageSelection.price}]`
    : null;
  const composedNotes = [pkgTag, visionNote].filter(Boolean).join("\n") || null;

  // Only forward platform_package_id when the user actually picked an
  // admin-curated package (kind === "admin"); curated tier keys are not UUIDs.
  const platformPackageId =
    plan.packageSelection?.kind === "admin" ? plan.packageSelection.key : null;

  // Phase 1: a restored draft, stale result or direct link is re-checked against live availability
  // BEFORE anything is written. This is a courtesy check for a clear message; the database triggers
  // still validate every inserted booking and remain the final authority.
  const picksToCheck = Object.values(plan.picks ?? {});
  for (const p of picksToCheck) {
    const r = await serviceAvailability(p.vendorId, p.packageId ?? null, { date: plan.date, section: p.section ?? undefined });
    if (r.state === "unavailable") {
      throw new Error("أحد الخيارات المحفوظة لم يعد متاحاً في هذا التاريخ أو القسم. الرجاء اختيار تاريخ أو مزوّد آخر.");
    }
  }

  const { data: ev, error: evErr } = await eventsService.createEventReturningId({
    customer_id: userId,
    title: plan.eventType
      ? t(`eventTypes.${plan.eventType}`)
      : t("customer.create.defaultTitle"),
    event_date: plan.date,
    city: plan.city ? t(`cities.${plan.city}`) : null,
    guest_count: guests,
    total_budget: plan.packageSelection?.price ?? plan.budget,
    theme: plan.selectedChips?.[0] || plan.packageSelection?.name || null,
    notes: composedNotes,
    platform_package_id: platformPackageId,
  });

  if (evErr || !ev) throw new Error(evErr?.message ?? "event_insert_failed");

  const pickList = Object.values(plan.picks ?? {});

  // Fast-track package booking: auto-assign one booking per slot using the
  // first eligible vendor for each requested category.
  let bookingsToInsert: Array<{
    customer_id: string; vendor_id: string; package_id: string | null;
    platform_package_id: string | null; event_id: string; event_date: string;
    guest_count: number; total_price: number; status: "pending";
    booking_section?: "men" | "women" | "both" | null;
  }> = [];


  if (plan.packageSelection?.kind === "admin" && pickList.length === 0) {
    const { data: pkgRow } = await packagesService.getPlatformPackageSlots(plan.packageSelection.key);

    const slots = ((pkgRow?.slots as unknown as Array<{ category: string; count: number; price?: number | null }>) ?? []);
    const eligibleIds = (pkgRow?.eligible_vendor_ids as string[] | null) ?? [];

    if (slots.length > 0 && eligibleIds.length > 0) {
      const { data: vendorRows } = await vendorsService.listApprovedPublicVendorsByIds(eligibleIds);

      const used = new Set<string>();
      const slotPrice = slots.length > 0 ? Number(pkgRow?.price ?? 0) / slots.reduce((s, x) => s + x.count, 0) : 0;
      for (const slot of slots) {
        for (let i = 0; i < slot.count; i++) {
          // first eligible vendor that is not already held on this date (scoped server check)
          let candidate: { id: string } | undefined;
          for (const v of (vendorRows ?? []).filter((v) => v.category === slot.category && !used.has(v.id))) {
            const r = await serviceAvailability(v.id, null, { date: plan.date });
            if (r.state !== "unavailable") { candidate = v; break; }
          }
          if (!candidate) continue;
          used.add(candidate.id);
          bookingsToInsert.push({
            customer_id: userId,
            vendor_id: candidate.id,
            package_id: null,
            platform_package_id: platformPackageId,
            event_id: ev.id,
            event_date: plan.date,
            guest_count: guests,
            total_price: Math.round(slot.price && slot.price > 0 ? Number(slot.price) : slotPrice),
            status: "pending" as const,
          });
        }
      }
    }
  } else {
    bookingsToInsert = pickList.map((p) => ({
      customer_id: userId,
      vendor_id: p.vendorId,
      package_id: p.packageId ?? null,
      platform_package_id: platformPackageId,
      event_id: ev.id,
      event_date: plan.date,
      guest_count: guests,
      total_price: p.price,
      status: "pending" as const,
      // The section the customer actually asked for. Without it the database
      // treats the request as "both" and holds the whole venue.
      booking_section: p.section ?? null,
    }));

  }

  if (bookingsToInsert.length === 0) {
    return { eventId: ev.id, bookingIds: [] };
  }

  const { data: createdBookings, error: bErr } = await bookingsService.createMany(bookingsToInsert);

  if (bErr || !createdBookings) {
    // The database refuses a request whose date/section is already held, so the
    // customer gets a clear message instead of a raw constraint error.
    const raw = bErr?.message ?? "bookings_insert_failed";
    if (["booking_conflict", "date_blocked", "date_held_manually", "time_held_manually", "vendor_suspended", "vendor_not_eligible"].some((k) => raw.includes(k))) {
      throw new Error("هذا التاريخ لم يبقَ متاحاً لدى أحد المزوّدين المختارين. الرجاء اختيار تاريخ أو مزوّد آخر.");
    }
    throw new Error(raw);
  }


  return {
    eventId: ev.id,
    bookingIds: createdBookings.map((b) => b.id),
  };
};
