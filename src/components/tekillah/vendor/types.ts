import { L } from "@/i18n/bilingual";
export const CATEGORY_LABELS: Record<string, string> = {
  hall: L("قاعة", "Venue"),
  catering: L("ضيافة", "Catering"),
  photography: L("تصوير", "Photography"),
  dj: L("DJ وصوت", "DJ & Sound"),
  decor: L("تنسيق وديكور", "Coordination & Decor"),
  cars: L("سيارات", "Vehicles"),
  beauty: L("تجميل وكوافيرة", "Beauty & Hairdresser"),
};

export const TIER_LABELS: Record<string, string> = {
  basic: L("كلاسيك", "Classic"),
  premium: L("بريميوم", "Premium"),
  royal: L("رويال", "Royal"),
};

export type ApprovalStatus = "pending_approval" | "approved" | "rejected";

export interface VendorRow {
  id: string;
  user_id: string;
  business_name: string;
  category: "hall" | "catering" | "photography" | "dj" | "decor" | "cars" | "beauty";
  bio: string | null;
  bio_en: string | null;
  city: string | null;
  region: string | null;
  region_en: string | null;
  district: string | null;
  district_en: string | null;
  phone: string | null;
  portfolio_urls: string[];
  commercial_register_url: string | null;
  /** Brand logo printed on the partner's invoices. */
  logo_url?: string | null;
  /** Accepted payment methods shown on invoices. */
  payment_methods?: string[];
  /** Refund / penalty policy, reviewed by the admin before it reaches invoices. */
  cancellation_policy?: string | null;
  cancellation_policy_status?: ApprovalStatus | null;
  cancellation_policy_notes?: string | null;
  iban: string | null;
  iban_certificate_url: string | null;
  vat_number: string | null;
  google_maps_url: string | null;
  daily_capacity: number;
  starting_price: number;
  weekday_price: number;
  weekend_price: number;
  men_weekday_price: number | null;
  men_weekend_price: number | null;
  women_weekday_price: number | null;
  women_weekend_price: number | null;
  min_deposit: number;
  men_capacity: number | null;
  women_capacity: number | null;
  extra_services: string[];
  extra_services_en: string[];
  verified: boolean;
  active: boolean;
  approval_status: ApprovalStatus;
  rejection_reason: string | null;
}

/**
 * Optional add-ons offered by venues ("قاعة" only). Stored as text[] in
 * `vendors.extra_services` so admins and vendors can edit the same list.
 * NOTE: per product spec, AC ("تكييف") is intentionally excluded.
 *
 * Each entry also carries a Lucide icon name so the customer-facing UI can
 * render small icon-badges (matches Task 1 of the customer UI spec).
 */
import {
  Lightbulb,
  Utensils,
  Speaker,
  Beef,
  Crown,
  UserCog,
  Wifi,
  ParkingSquare,
  type LucideIcon,
} from "lucide-react";

export const VENUE_EXTRA_SERVICES = [
  { key: "lighting", label: L("إضاءة", "Lighting"), icon: Lightbulb },
  { key: "buffet", label: L("بوفيه", "Buffet"), icon: Utensils },
  { key: "sound", label: L("صوتيات", "Sound System"), icon: Speaker },
  { key: "catering_meat", label: L("ذبائح", "Sacrifice Animals"), icon: Beef },
  { key: "kosha", label: L("كوشة", "Bridal Stage"), icon: Crown },
  { key: "coordinator", label: L("منسق", "Coordinator"), icon: UserCog },
  { key: "wifi", label: L("واي فاي", "Wi-Fi"), icon: Wifi },
  { key: "parking", label: L("مواقف", "Parking"), icon: ParkingSquare },
] as const;

export type VenueExtraServiceKey = (typeof VENUE_EXTRA_SERVICES)[number]["key"];

export const EXTRA_SERVICE_LABELS: Record<string, string> = Object.fromEntries(
  VENUE_EXTRA_SERVICES.map((s) => [s.key, s.label]),
);

export const EXTRA_SERVICE_ICONS: Record<string, LucideIcon> = Object.fromEntries(
  VENUE_EXTRA_SERVICES.map((s) => [s.key, s.icon as LucideIcon]),
);

export interface PackageRow {
  id: string;
  vendor_id: string;
  name: string;
  tier: "basic" | "premium" | "royal";
  price: number;
  description: string | null;
  includes: string[];
  active: boolean;
  approval_status: ApprovalStatus;
  rejection_reason: string | null;
}

export interface AvailabilityRow {
  id: string;
  vendor_id: string;
  date: string;
  status: "blocked" | "booked" | "pending";
  note: string | null;
  booking_id: string | null;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  type: "booking_request" | "booking_confirmed" | "payment_confirmed" | "event_reminder" | "general";
  title: string;
  body: string | null;
  read: boolean;
  created_at: string;
}
