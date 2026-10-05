import { L } from "@/i18n/bilingual";
// Section sub-navigation definitions. Kept out of the layout component file so
// fast refresh stays intact (a module must export only components for HMR).
export const BOOKINGS_SUBNAV = [
  { to: "/partner/bookings", label: L("الطلبات والتقويم", "Orders and Calendar") },
  { to: "/partner/calendar", label: L("التقويم الكامل", "Full Calendar") },
  { to: "/partner/checklists", label: L("قوائم المهام", "To-Do Lists") },
];

export const REPORTS_SUBNAV = [
  { to: "/partner/reports", label: L("التقارير الشهرية", "Monthly Reports") },
  { to: "/partner/invoices", label: L("الفواتير الضريبية", "Tax Invoices") },
  { to: "/partner/analytics", label: L("التحليلات والمبيعات", "Analytics and Sales") },
  { to: "/partner/reviews", label: L("التقييمات", "Reviews") },
  { to: "/partner/activity", label: L("سجل العمليات", "Activity Log") },
];

export const SERVICES_SUBNAV = [
  { to: "/partner/pricing", label: L("التسعير والعروض", "Pricing and Offers") },
  { to: "/partner/packages", label: L("الباقات", "Packages") },
  { to: "/partner/profile", label: L("بياناتي", "My Data") },
];

/** Sidebar pillar → every route that belongs to it (for the active state). */
export const PILLAR_ROUTES: Record<string, string[]> = {
  "/partner": ["/partner"],
  "/partner/bookings": ["/partner/bookings", "/partner/calendar", "/partner/checklists"],
  "/partner/reports": ["/partner/reports", "/partner/invoices", "/partner/sales", "/partner/analytics", "/partner/reviews", "/partner/activity"],
  "/partner/pricing": ["/partner/pricing", "/partner/packages", "/partner/profile"],
};
