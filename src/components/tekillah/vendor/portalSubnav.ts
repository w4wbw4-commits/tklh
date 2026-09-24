// Section sub-navigation definitions. Kept out of the layout component file so
// fast refresh stays intact (a module must export only components for HMR).
export const BOOKINGS_SUBNAV = [
  { to: "/partner/bookings", label: "الطلبات والتقويم" },
  { to: "/partner/calendar", label: "التقويم الكامل" },
  { to: "/partner/checklists", label: "قوائم المهام" },
];

export const REPORTS_SUBNAV = [
  { to: "/partner/reports", label: "التقارير الشهرية" },
  { to: "/partner/invoices", label: "الفواتير الضريبية" },
  { to: "/partner/sales", label: "المبيعات" },
  { to: "/partner/analytics", label: "التحليلات" },
  { to: "/partner/reviews", label: "التقييمات" },
  { to: "/partner/activity", label: "سجل العمليات" },
];

export const SERVICES_SUBNAV = [
  { to: "/partner/pricing", label: "التسعير والعروض" },
  { to: "/partner/bookings?tab=packages", label: "الباقات" },
  { to: "/partner/profile", label: "بياناتي" },
];

/** Sidebar pillar → every route that belongs to it (for the active state). */
export const PILLAR_ROUTES: Record<string, string[]> = {
  "/partner": ["/partner"],
  "/partner/bookings": ["/partner/bookings", "/partner/calendar", "/partner/checklists"],
  "/partner/reports": ["/partner/reports", "/partner/invoices", "/partner/sales", "/partner/analytics", "/partner/reviews", "/partner/activity"],
  "/partner/pricing": ["/partner/pricing", "/partner/profile"],
};
