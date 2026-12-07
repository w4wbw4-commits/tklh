import { L } from "@/i18n/bilingual";
import { BarChart3, Bell, CalendarCheck, CalendarDays, FileSpreadsheet, History, Home, ListChecks, Package, Receipt, Star, Tags, User, type LucideIcon } from "lucide-react";

export type PortalBadge = "pending" | "unread";
export interface PortalMenuItem {
  to: string;
  label: string;
  /** Shorter label for the phone bottom bar. */
  short?: string;
  Icon: LucideIcon;
  badge?: PortalBadge;
}

/** The whole partner menu, grouped as in the approved model: main, your services, your account. */
export const PORTAL_MENU: { title: string | null; items: PortalMenuItem[] }[] = [
  {
    title: null,
    items: [
      { to: "/partner", label: L("نظرة عامة", "Overview"), short: L("الرئيسية", "Home"), Icon: Home },
      { to: "/partner/bookings", label: L("الحجوزات", "Bookings"), Icon: CalendarCheck, badge: "pending" },
      { to: "/partner/calendar", label: L("التقويم", "Calendar"), Icon: CalendarDays },
    ],
  },
  {
    title: L("خدماتك", "Your services"),
    items: [
      { to: "/partner/packages", label: L("الباقات", "Packages"), Icon: Package },
      { to: "/partner/pricing", label: L("الأسعار", "Pricing"), Icon: Tags },
      { to: "/partner/checklists", label: L("قوائم التجهيز", "Checklists"), Icon: ListChecks },
    ],
  },
  {
    title: L("حسابك", "Your account"),
    items: [
      { to: "/partner/reports", label: L("التقارير", "Reports"), Icon: FileSpreadsheet },
      { to: "/partner/invoices", label: L("الفواتير", "Invoices"), Icon: Receipt },
      { to: "/partner/analytics", label: L("التحليلات", "Analytics"), Icon: BarChart3 },
      { to: "/partner/reviews", label: L("التقييمات", "Reviews"), Icon: Star },
      { to: "/partner/activity", label: L("سجل العمليات", "Activity log"), Icon: History },
      { to: "/partner/notifications", label: L("التنبيهات", "Notifications"), Icon: Bell, badge: "unread" },
      { to: "/partner/profile", label: L("الملف", "Profile"), Icon: User },
    ],
  },
];

/** The four screens on the phone bottom bar; everything else sits behind «المزيد». */
export const PORTAL_TABS = ["/partner", "/partner/bookings", "/partner/calendar", "/partner/pricing"];

/** Kicker above a page title: the menu group the screen belongs to. */
export const groupTitle = (pathname: string) =>
  PORTAL_MENU.find((g) => g.items.some((i) => i.to === pathname))?.title ?? L("بوابة الشركاء", "Partner Portal");
