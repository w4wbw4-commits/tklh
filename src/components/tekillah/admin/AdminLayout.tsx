import { L } from "@/i18n/bilingual";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useTranslation } from "react-i18next";
import {
  ShieldCheck,
  Hourglass,
  Briefcase,
  AlertTriangle,
  AlertOctagon,
  Receipt,
  ListChecks,
  ClipboardList,
  Star,
  PackageOpen,
  LogOut,
  Building2,
  Home,
  UserPlus,
  ScrollText,
  ShieldAlert,
  Menu,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import "@/styles/partner.css";
import { AdminNotificationsBell } from "./AdminNotificationsBell";

export interface AdminNavItem {
  key: string;
  labelKey: string;
  fallback: string;
  Icon: typeof ShieldCheck;
  badge?: number;
  tone?: "default" | "warning" | "danger";
  /** Sidebar section — duplicated tabs were merged into single destinations. */
  section: "clients" | "vendors" | "ops" | "money" | "content";
}

export const adminSections: Array<{ key: AdminNavItem["section"]; ar: string; en: string }> = [
  { key: "clients", ar: "العملاء", en: "Customers" },
  { key: "vendors", ar: "المزودون", en: "Vendors" },
  { key: "ops", ar: "التشغيل", en: "Operations" },
  { key: "money", ar: "المالية", en: "Finance" },
  { key: "content", ar: "المحتوى", en: "Content" },
];

export const adminNav: AdminNavItem[] = [
  // العملاء — كل التسجيلات في مكان واحد (تسجيلات رحلة التخطيط + العملاء المحتملون)
  { key: "interest", labelKey: "admin.tabInterest", fallback: L("تسجيلات رحلة التخطيط", "Planning Journey Logs"), Icon: ClipboardList, tone: "warning", section: "clients" },
  { key: "pending", labelKey: "admin.tabPending", fallback: "الحجوزات المعلقة", Icon: Hourglass, tone: "warning", section: "clients" },
  { key: "requests", labelKey: "admin.tabRequests", fallback: L("الطلبات", "Requests"), Icon: ClipboardList, section: "clients" },
  { key: "survey", labelKey: "admin.tabSurvey", fallback: L("الاستبيان", "Survey"), Icon: ClipboardList, section: "clients" },
  // المزودون
  { key: "applications", labelKey: "admin.tabApplications", fallback: L("طلبات الانضمام", "Join requests"), Icon: UserPlus, tone: "warning", section: "vendors" },
  { key: "verification", labelKey: "admin.tabVerification", fallback: "التحقق", Icon: ShieldCheck, section: "vendors" },
  { key: "policies", labelKey: "admin.tabPolicies", fallback: "سياسات الإلغاء", Icon: ScrollText, tone: "warning", section: "vendors" },
  { key: "vendors", labelKey: "admin.tabVendors", fallback: "المزودون", Icon: Briefcase, section: "vendors" },
  // التشغيل
  { key: "late", labelKey: "admin.tabLate", fallback: "تنبيهات التأخر", Icon: AlertTriangle, tone: "danger", section: "ops" },
  { key: "incidents", labelKey: "admin.tabIncidents", fallback: "البلاغات", Icon: AlertOctagon, section: "ops" },
  { key: "security", labelKey: "admin.tabSecurity", fallback: L("الأمان", "Security"), Icon: ShieldAlert, section: "ops" },
  // المالية
  { key: "payments", labelKey: "admin.tabPayments", fallback: "المدفوعات", Icon: Receipt, section: "money" },
  { key: "bookings", labelKey: "admin.tabBookings", fallback: L("الحجوزات", "Bookings"), Icon: ListChecks, section: "money" },
  // المحتوى — التقييمات والإشراف صارت شاشة واحدة
  { key: "reviews", labelKey: "admin.tabReviews", fallback: "التقييمات والإشراف", Icon: Star, section: "content" },
  { key: "packages", labelKey: "admin.tabPackages", fallback: L("الباقات", "Packages"), Icon: PackageOpen, section: "content" },
];

interface AdminLayoutProps {
  active: string;
  onChange: (key: string) => void;
  badges?: Partial<Record<string, number>>;
  headerAction?: ReactNode;
  children: ReactNode;
}

/** The four screens on the phone bottom bar; everything else sits behind «المزيد». Short labels are display only. */
const ADMIN_TABS: Array<{ key: string; ar: string; en: string }> = [
  { key: "interest", ar: "التسجيلات", en: "Sign-ups" },
  { key: "pending", ar: "المعلقة", en: "Pending" },
  { key: "applications", ar: "الانضمام", en: "Joining" },
  { key: "payments", ar: "المدفوعات", en: "Payments" },
];

// Admin shell in the partner portal look (R6): the same floating side panel, phone bars and page
// header classes from `src/styles/partner.css`. Tabs, badges, actions and their order are unchanged.
export const AdminLayout = ({ active, onChange, badges = {}, headerAction, children }: AdminLayoutProps) => {
  const { user, signOut } = useAuth();
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");
  const tx = (ar: string, en: string) => (isAr ? ar : en);
  const toggleLang = () => i18n.changeLanguage(isAr ? "en" : "ar");
  const langLabel = isAr ? "English" : "Arabic";
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  useEffect(() => setMoreOpen(false), [active]);

  const logout = async () => {
    await signOut();
    window.location.href = "/";
  };

  const title = t("admin.kicker", { defaultValue: tx("لوحة المسؤول", "Admin panel") });
  const logoutLabel = t("common.logout", { defaultValue: tx("تسجيل الخروج", "Log out") });
  const collapseLabel = tx("طي القائمة", "Collapse menu");
  const expandLabel = tx("فتح القائمة", "Expand menu");
  const moreLabel = tx("المزيد", "More");
  const menuLabel = tx("القائمة", "Menu");
  const cap = (n: number) => (n > 99 ? "99+" : String(n));
  const labelOf = (n: AdminNavItem) => t(n.labelKey, { defaultValue: n.fallback });
  const current = adminNav.find((n) => n.key === active);
  const section = adminSections.find((s) => s.key === current?.section);
  const inMore = !ADMIN_TABS.some((x) => x.key === active);
  const initial = (user?.email ?? "").trim().charAt(0).toUpperCase();

  const item = (n: AdminNavItem, compact: boolean) => {
    const count = badges[n.key] ?? 0;
    const label = labelOf(n);
    return (
      <a
        key={n.key}
        href={`#${n.key}`}
        title={label}
        aria-label={compact ? label : undefined}
        aria-current={active === n.key ? "page" : undefined}
        className={active === n.key ? "on" : ""}
        onClick={(e) => { e.preventDefault(); onChange(n.key); }}
      >
        <n.Icon />
        {!compact && <span>{label}</span>}
        {count > 0 && <em className="c">{cap(count)}</em>}
      </a>
    );
  };

  const who = (compact: boolean) => (
    <div className="tkpp-who" title={user?.email ?? ""}>
      <i data-ok aria-hidden>{initial}</i>
      {!compact && (
        <div>
          <b dir="ltr">{user?.email}</b>
          <span>{title}</span>
        </div>
      )}
    </div>
  );

  const groups = (compact: boolean, skip?: (n: AdminNavItem) => boolean) =>
    adminSections.map((sec) => {
      const items = adminNav.filter((n) => n.section === sec.key && !(skip?.(n)));
      if (items.length === 0) return null;
      return (
        <div key={sec.key} role="group" aria-label={isAr ? sec.ar : sec.en}>
          <h6>{isAr ? sec.ar : sec.en}</h6>
          {items.map((n) => item(n, compact))}
        </div>
      );
    });

  const links = (compact: boolean) => (
    <>
      <Link to="/partner" className="tkpp-out" title={t("portal.partnerPortal", { defaultValue: tx("بوابة الشريك", "Partner portal") })}>
        <Building2 />
        {!compact && <span>{t("portal.partnerPortal", { defaultValue: tx("بوابة الشريك", "Partner portal") })}</span>}
      </Link>
      <Link to="/" className="tkpp-out" title={t("common.home", { defaultValue: tx("الرئيسية", "Home") })}>
        <Home />
        {!compact && <span>{t("common.home", { defaultValue: tx("الرئيسية", "Home") })}</span>}
      </Link>
    </>
  );

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="tk-portal tk-admin" data-collapsed={collapsed}>
      {/* Desktop: floating side panel */}
      <aside className="tkpp-side" aria-label={menuLabel}>
        <div className="tkpp-brand">
          {collapsed ? (
            <Link to="/" aria-label={tx("تِكله", "TKLH")} title={tx("تِكله", "TKLH")}>
              <i className="tkpp-mark" aria-hidden />
            </Link>
          ) : (
            <Link to="/" aria-label={title}>
              <i className="tkpp-logo" aria-hidden />
              <small>{title}</small>
            </Link>
          )}
          <button type="button" onClick={() => setCollapsed((v) => !v)} className="tkpp-ico flip" aria-label={collapsed ? expandLabel : collapseLabel} title={collapsed ? expandLabel : collapseLabel} aria-expanded={!collapsed}>
            {collapsed ? <PanelRightOpen /> : <PanelRightClose />}
          </button>
        </div>

        {who(collapsed)}

        <nav className="tkpp-nav" aria-label={menuLabel}>{groups(collapsed)}</nav>

        <div className="tkad-links">{links(collapsed)}</div>
        <div className="tkpp-foot">
          <ThemeToggle />
          <button type="button" className="tkpp-tg" onClick={toggleLang} title={langLabel} aria-label={langLabel}>
            {isAr ? "EN" : "AR"}
          </button>
          <button type="button" className="tkpp-out" onClick={logout} title={logoutLabel} aria-label={logoutLabel}>
            <LogOut />
            {!collapsed && <span>{tx("خروج", "Log out")}</span>}
          </button>
        </div>
      </aside>

      <div className="tkpp-body">
        {/* Phone: floating top bar */}
        <div className="tkpp-top">
          <Link to="/" className="who" aria-label={title}>
            <i className="tkpp-logo" aria-hidden />
            <small>{title}</small>
          </Link>
          <ThemeToggle />
          <span className="tkad-bell"><AdminNotificationsBell onOpenSignups={() => onChange("interest")} /></span>
        </div>

        {/* Phone: floating bottom bar */}
        <nav className="tkpp-tabbar" aria-label={menuLabel}>
          {ADMIN_TABS.map((x) => {
            const n = adminNav.find((a) => a.key === x.key)!;
            const count = badges[x.key] ?? 0;
            return (
              <a key={x.key} href={`#${x.key}`} className={active === x.key ? "on" : ""} aria-current={active === x.key ? "page" : undefined} onClick={(e) => { e.preventDefault(); onChange(x.key); }}>
                <n.Icon />
                <span>{isAr ? x.ar : x.en}</span>
                {count > 0 && <em className="c">{cap(count)}</em>}
              </a>
            );
          })}
          <button ref={moreRef} type="button" className={inMore ? "on" : ""} onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-expanded={moreOpen}>
            <Menu />
            <span>{moreLabel}</span>
          </button>
        </nav>

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent
            side="bottom"
            className="tkpp-more"
            dir={isAr ? "rtl" : "ltr"}
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              moreRef.current?.focus();
            }}
          >
            <SheetTitle>{moreLabel}</SheetTitle>
            {who(false)}
            <nav className="tkpp-nav" aria-label={moreLabel}>{groups(false, (n) => ADMIN_TABS.some((x) => x.key === n.key))}</nav>
            <div className="tkad-links">{links(false)}</div>
            <div className="tkpp-foot">
              <button type="button" className="tkpp-tg" onClick={toggleLang} title={langLabel} aria-label={langLabel}>
                {isAr ? "EN" : "AR"}
              </button>
              <button type="button" className="tkpp-out" onClick={logout}>
                <LogOut />
                <span>{tx("خروج", "Log out")}</span>
              </button>
            </div>
          </SheetContent>
        </Sheet>

        <main className="tkpp-main">
          <div className="tkpp-wrap">
            <div className="tkpp-head">
              <div>
                <span className="tkpp-kick">{section ? (isAr ? section.ar : section.en) : title}</span>
                <h1>{current ? labelOf(current) : t("admin.title", { defaultValue: tx("لوحة التحكم", "Control panel") })}</h1>
                <p className="tkpp-lead">{t("admin.subtitle", { defaultValue: tx("تحكم كامل في عمليات المنصة", "Full control of platform operations") })}</p>
              </div>
              <div className="tkpp-act">
                {headerAction}
                <div className="d tkad-bell"><AdminNotificationsBell onOpenSignups={() => onChange("interest")} /></div>
              </div>
            </div>
            <div className="tkpv tkad">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
};
