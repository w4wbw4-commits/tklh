import { db } from "@/domain/client";
import type { Insert, Update, VendorCategory, VendorRow } from "@/domain/types";

// ---------------------------------------------------------------------------
// vendors domain.
//
// Public (non-sensitive) columns are read directly. Sensitive PII columns
// (iban, phone, certificate URLs) are revoked from the `authenticated` role and
// must go through the SECURITY DEFINER `get_vendor_private` RPC, which returns
// the row only to the owner or an admin.
// ---------------------------------------------------------------------------

export const VENDOR_PUBLIC_COLUMNS =
  "id, user_id, business_name, category, bio, bio_en, city, region, region_en, district, district_en, portfolio_urls, google_maps_url, daily_capacity, starting_price, weekday_price, weekend_price, men_weekday_price, men_weekend_price, women_weekday_price, women_weekend_price, min_deposit, men_capacity, women_capacity, extra_services, extra_services_en, vat_number, logo_url, payment_methods, cancellation_policy, cancellation_policy_status, cancellation_policy_notes, verified, active, approval_status, rejection_reason";

export const getVendorPrivate = async (vendorId: string) => {
  const { data } = await db.rpc("get_vendor_private", { _vendor_id: vendorId });
  return Array.isArray(data) ? data[0] : data;
};

/**
 * Partner phone numbers are revoked from direct reads; owners and admins get
 * them through `get_vendor_private`. Returns vendor_id -> phone.
 */
export const getVendorPhones = async (vendorIds: string[]): Promise<Record<string, string | null>> => {
  const ids = Array.from(new Set(vendorIds.filter(Boolean)));
  const rows = await Promise.all(ids.map(async (id) => [id, (await getVendorPrivate(id))?.phone ?? null] as const));
  return Object.fromEntries(rows);
};

/** Every vendor profile owned by this account (one account can run several). */
export const listMyVendors = async (userId: string) => {
  const { data } = await db
    .from("vendors")
    .select("id, business_name, category, approval_status")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  return (data ?? []) as { id: string; business_name: string; category: string; approval_status: string }[];
};

/**
 * The signed-in user's own vendor profile, with private fields merged in.
 * When the account owns several services, `preferredId` selects which one the
 * portal is currently showing.
 */
export const getMyVendor = async (userId: string, preferredId?: string | null): Promise<VendorRow | null> => {
  const { data: rows } = await db
    .from("vendors")
    .select(VENDOR_PUBLIC_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  const list = (rows ?? []) as unknown as VendorRow[];
  const data = (preferredId ? list.find((v) => v.id === preferredId) : null) ?? list[0] ?? null;



  let merged = (data as VendorRow | null) ?? null;
  if (merged) {
    const row = await getVendorPrivate(merged.id);
    if (row) {
      merged = {
        ...merged,
        iban: row.iban ?? null,
        iban_certificate_url: row.iban_certificate_url ?? null,
        commercial_register_url: row.commercial_register_url ?? null,
        phone: row.phone ?? null,
      };
    }
  }
  return merged;
};

export const listPendingVerifications = () =>
  db.rpc("admin_list_pending_vendor_verifications");

export const listPendingDocs = () => db.rpc("admin_list_pending_vendor_docs");

export const getVendorRatingsSummary = (vendorId: string) =>
  db.from("vendor_ratings_summary").select("*").eq("vendor_id", vendorId).maybeSingle();

export const listAllRatingsSummaries = () =>
  db.from("vendor_ratings_summary").select("vendor_id, avg_rating, reviews_count, completed_bookings");

export const listPortfolioItems = (vendorId: string) =>
  db
    .from("vendor_portfolio_items")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("sort_order", { ascending: true });

/** Ordered by sort_order then created_at — used by the vendor's own portfolio manager. */
export const listPortfolioItemsOrdered = (vendorId: string) =>
  db
    .from("vendor_portfolio_items")
    .select("*")
    .eq("vendor_id", vendorId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

export const listPortfolioItemsForVendors = (vendorIds: string[]) =>
  db
    .from("vendor_portfolio_items")
    .select("vendor_id, url, media_type, caption, sort_order")
    .in("vendor_id", vendorIds)
    .order("sort_order", { ascending: true });

export const listLatestVideoPortfolioItem = (vendorId: string) =>
  db
    .from("vendor_portfolio_items")
    .select("id, url, duration_seconds, caption")
    .eq("vendor_id", vendorId)
    .eq("media_type", "video")
    .order("created_at", { ascending: false })
    .limit(1);

export const insertPortfolioItem = (payload: Insert<"vendor_portfolio_items">) =>
  db.from("vendor_portfolio_items").insert(payload);

export const insertPortfolioItemReturning = (payload: Insert<"vendor_portfolio_items">) =>
  db.from("vendor_portfolio_items").insert(payload).select("id, url, duration_seconds, caption").maybeSingle();

export const deletePortfolioItem = (id: string) =>
  db.from("vendor_portfolio_items").delete().eq("id", id);

export const deletePortfolioVideosForVendor = (vendorId: string) =>
  db.from("vendor_portfolio_items").delete().eq("vendor_id", vendorId).eq("media_type", "video");

export const updatePortfolioItemCaption = (id: string, caption: string | null) =>
  db.from("vendor_portfolio_items").update({ caption }).eq("id", id);

// ---------------------------------------------------------------------------
// Admin vendor management
// ---------------------------------------------------------------------------

export interface VendorListRow {
  id: string;
  business_name: string;
  category: string;
  city: string | null;
  created_at: string;
  hidden: boolean;
  hidden_until: string | null;
}

export const listApprovedVendorsBasic = () =>
  db
    .from("vendors")
    .select("id, business_name, category, city, created_at, hidden, hidden_until")
    .eq("approval_status", "approved")
    .order("created_at", { ascending: false });

export const updateVendorVisibility = (
  id: string,
  payload: { hidden: boolean; hidden_until: string | null },
) => db.from("vendors").update(payload).eq("id", id);

export const updateVendorStatus = (id: string, patch: Update<"vendors">) =>
  db.from("vendors").update(patch).eq("id", id);

export const updateVendorFields = (id: string, patch: Update<"vendors">) =>
  db.from("vendors").update(patch).eq("id", id);

export const insertVendor = (payload: Insert<"vendors">) =>
  db.from("vendors").insert(payload).select("id").maybeSingle();

export const insertVendorReturning = (payload: Insert<"vendors">, returnCols: string) =>
  db.from("vendors").insert(payload).select(returnCols).single();

export const updateVendorReturning = (id: string, patch: Update<"vendors">, returnCols: string) =>
  db.from("vendors").update(patch).eq("id", id).select(returnCols).single();

export const getVendorEditFields = (vendorId: string) =>
  db
    .from("vendors")
    .select(
      "id, user_id, business_name, category, bio, bio_en, city, region, region_en, district, district_en, weekday_price, weekend_price, min_deposit, men_capacity, women_capacity, portfolio_urls, extra_services, extra_services_en",
    )
    .eq("id", vendorId)
    .maybeSingle();

export const listEligibleVendorsForPackages = () =>
  db
    .from("vendors")
    .select("id, business_name, category, city")
    .eq("approval_status", "approved")
    .eq("active", true)
    .order("business_name", { ascending: true });

/**
 * Permanently delete a vendor and every record that references them. Order
 * matters: child rows are cleared before the parent vendor row, otherwise FK
 * constraints reject the delete. Returns the failing step label + error, or
 * null on full success.
 */
export const deleteVendorCascade = async (
  id: string,
): Promise<{ label: string; error: { message?: string } } | null> => {
  const steps: Array<[string, () => Promise<{ error: { message?: string } | null }>]> = [
    ["media", async () => await db.from("vendor_portfolio_items").delete().eq("vendor_id", id)],
    ["availability", async () => await db.from("vendor_availability").delete().eq("vendor_id", id)],
    ["packages", async () => await db.from("packages").delete().eq("vendor_id", id)],
    ["bookings", async () => await db.from("bookings").delete().eq("vendor_id", id)],
    ["vendor", async () => await db.from("vendors").delete().eq("id", id)],
  ];
  for (const [label, run] of steps) {
    const { error } = await run();
    if (error) return { label, error };
  }
  return null;
};

// ---------------------------------------------------------------------------
// Public catalog (wizard) — vendors_public view joined with packages.
// ---------------------------------------------------------------------------

export const listPublicVendorsForWizard = (categories: VendorCategory[] | string[]) =>
  db
    .from("vendors_public")
    .select(
      "id, business_name, bio, bio_en, category, city, region, region_en, district, district_en, starting_price, weekday_price, weekend_price, men_capacity, women_capacity, extra_services, extra_services_en, verified, portfolio_urls, packages(id, name, tier, price, description, active, approval_status)",
    )
    .eq("active", true)
    .eq("approval_status", "approved")
    .in("category", categories as VendorCategory[]);

/**
 * A single partner's own public page — the link the partner shares over
 * WhatsApp. Reads only approved, active, non-hidden profiles.
 */
export const getPublicVendorPage = (vendorId: string) =>
  db
    .from("vendors_public")
    .select(
      "id, business_name, bio, category, city, region, district, starting_price, weekday_price, weekend_price, min_deposit, men_capacity, women_capacity, extra_services, verified, portfolio_urls, google_maps_url, packages(id, name, tier, price, description, includes, active, approval_status, image_url)",
    )
    .eq("id", vendorId)
    .eq("active", true)
    .eq("approval_status", "approved")
    .maybeSingle();

// ---------------------------------------------------------------------------
// Realtime helpers
// ---------------------------------------------------------------------------

export const subscribeToVendorsTable = (channelName: string, onChange: () => void) =>
  db
    .channel(channelName)
    .on("postgres_changes", { event: "*", schema: "public", table: "vendors" }, onChange)
    .subscribe();

/** Multi-table listener used by the public wizard catalog. */
export const subscribeToPublicVendorsListing = (channelName: string, onChange: () => void) =>
  db
    .channel(channelName)
    .on("postgres_changes", { event: "*", schema: "public", table: "vendors" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "packages" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "vendor_portfolio_items" }, onChange)
    .subscribe();

export const unsubscribe = (channel: ReturnType<typeof db.channel>) => db.removeChannel(channel);

/** Narrow existence/status projection for the partner onboarding page. */
export const getMyVendorStatus = (userId: string) =>
  db
    .from("vendors")
    .select("id, user_id, business_name, approval_status, active")
    .eq("user_id", userId)
    .maybeSingle();

/** Approved+active public vendors by id, used for auto-filling package slots. */
export const listApprovedPublicVendorsByIds = (ids: string[]) =>
  db
    .from("vendors_public")
    .select("id, category")
    .in("id", ids)
    .eq("approval_status", "approved")
    .eq("active", true);

/** Admin: vendors with a submitted cancellation policy, pending first. */
export const listVendorPolicies = () =>
  db
    .from("vendors")
    .select("id, business_name, category, city, cancellation_policy, cancellation_policy_status, cancellation_policy_notes, updated_at")
    .not("cancellation_policy_status", "is", null)
    .order("updated_at", { ascending: false });

/** Admin: approve or reject a vendor's cancellation policy (DB trigger stamps reviewer). */
export const reviewVendorPolicy = (id: string, status: "approved" | "rejected", notes: string | null) =>
  db.from("vendors").update({ cancellation_policy_status: status, cancellation_policy_notes: notes }).eq("id", id);

/** Branding + payment details printed on a partner's invoices. */
export const getVendorInvoiceProfile = async (vendorId: string) => {
  const { data } = await db
    .from("vendors")
    .select("logo_url, payment_methods, cancellation_policy, cancellation_policy_status")
    .eq("id", vendorId)
    .maybeSingle();
  const priv = await getVendorPrivate(vendorId);
  return {
    logo_url: (data?.logo_url as string | null) ?? null,
    payment_methods: (data?.payment_methods as string[] | null) ?? [],
    // Only an admin-approved policy reaches the invoice.
    policy: data?.cancellation_policy_status === "approved" ? (data?.cancellation_policy as string | null) : null,
    iban: (priv?.iban as string | null) ?? null,
  };
};

/** Approved, visible providers of one trade — replacement candidates for the admin. */
export const listApprovedByCategory = (category: string) =>
  db
    .from("vendors_public")
    .select("id, business_name, city")
    .eq("category", category as never)
    .eq("approval_status", "approved")
    .eq("active", true)
    .order("business_name");
