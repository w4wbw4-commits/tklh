import { L } from "@/i18n/bilingual";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { ReactNode, useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { PILLAR_ROUTES } from "@/components/tekillah/vendor/portalSubnav";
import { useAuth } from "@/hooks/useAuth";
import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import {
  LayoutDashboard,
  ListChecks,
  Building2,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  FileSpreadsheet,
  Bell,
  Tags,
  Plus,
} from "lucide-react";
import { Logo } from "@/components/tekillah/Logo";
import { activityService, notificationsService } from "@/domain";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorServiceSwitcher } from "./VendorServiceSwitcher";
import { PartnerRequestAlert } from "@/components/tekillah/vendor/PartnerRequestAlert";
import "@/styles/partner.css";

// Shell of the partner portal: sidebar, top bar, phone tab bar. Look comes from
// `src/styles/partner.css` (paper, ink, wine); the logic below is unchanged.

interface NavItem {
  to: string;
  labelKey: string;
  Icon: typeof LayoutDashboard;
  fallback: string;
}

// Four pillars only (Foodics-style). Each pillar owns a sub-navigation for
// its tools, so the sidebar stays short and calm.
const partnerNav: NavItem[] = [
  { to: "/partner", labelKey: "portal.nav.overview", fallback: L("النظرة العامة", "Overview"), Icon: LayoutDashboard },
  { to: "/partner/bookings", labelKey: "portal.nav.bookingsCalendar", fallback: L("الحجوزات والتقويم", "Bookings & Calendar"), Icon: ListChecks },
  { to: "/partner/reports", labelKey: "portal.nav.finance", fallback: L("المالية والتقارير", "Finance & Reports"), Icon: FileSpreadsheet },
  { to: "/partner/pricing", labelKey: "portal.nav.services", fallback: L("الخدمات والأسعار", "Services & Pricing"), Icon: Tags },
];

const todayISO = () => new Date().toISOString().slice(0, 10);

const SIDEBAR_COLLAPSE_KEY = "tklh_partner_sidebar_collapsed";

export const PortalLayout = ({ children }: { children: ReactNode }) => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");
  const toggleLang = () => i18n.changeLanguage(isAr ? "en" : "ar");
  const langLabel = isAr ? "English" : L("العربية", "Arabic");
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "true";
  });

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(collapsed));
  }, [collapsed]);

  const toggleSidebar = () => setCollapsed((v) => !v);
  const { pathname } = useLocation();
  const pillarActive = (to: string) => (PILLAR_ROUTES[to] ?? [to]).includes(pathname);
  const quickBookingHref = `/partner/bookings?tab=calendar&date=${todayISO()}`;

  // Account status light: green when the profile is approved, red otherwise.
  const { vendor } = usePartnerVendor();
  const isApproved = vendor?.approval_status === "approved";
  const statusLabel = isApproved
    ? t("portal.status.active", { defaultValue: L("حسابك مفعل ويظهر للعملاء", "Your account is active and visible to customers") })
    : t("portal.status.inactive", { defaultValue: L("حسابك غير مفعل", "Your account is inactive") });

  // One sign-in entry per browser session for the activity log.
  useEffect(() => {
    if (!vendor?.id || !user?.id) return;
    const key = `tklh_login_logged_${user.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    void activityService.logLogin(vendor.id, user.id);
  }, [vendor?.id, user?.id]);

  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    const refresh = async () => {
      const res = await notificationsService.listForVendorUser(user.id, 50);
      if (!alive) return;
      if (!res.error && res.data) setUnread(res.data.filter((n) => !n.read).length);
    };
    refresh();
    const unsubscribe = notificationsService.subscribeUnique(user.id, () => refresh());
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [user?.id]);

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  const title = t("portal.title", { defaultValue: L("لوحة تحكم الشريك", "Partner Dashboard") });
  const bellLabel = t("portal.nav.notifications", { defaultValue: L("الإشعارات", "Notifications") });
  const logoutLabel = t("common.logout", { defaultValue: L("تسجيل الخروج", "Log Out") });
  const collapseLabel = t("portal.sidebar.collapse", { defaultValue: L("طي القائمة", "Collapse Menu") });
  const expandLabel = t("portal.sidebar.expand", { defaultValue: L("فتح القائمة", "Expand Menu") });
  const quickLabel = L("حجز يدوي سريع", "Quick Manual Booking");
  const badge = unread > 0 ? <b>{unread > 99 ? "99+" : unread}</b> : null;

  return (
    <div dir={L("rtl", "ltr")} className="tk-portal">
      {/* Desktop sidebar */}
      <aside className="tkpp-side" data-collapsed={collapsed}>
        <div className="tkpp-brand">
          {!collapsed && (
            <Link to="/partner">
              <Logo tone="olive" />
              <small>{title}</small>
            </Link>
          )}
          {collapsed && (
            <Link to="/" aria-label={L("تِكله", "Tekillah")} title={L("تِكله", "Tekillah")}>
              <i className="tkpp-mark" aria-hidden />
            </Link>
          )}
          {!collapsed && (
            <button type="button" onClick={toggleSidebar} className="tkpp-ico flip" aria-label={collapseLabel} title={collapseLabel}>
              <PanelRightClose />
            </button>
          )}
        </div>

        {collapsed && (
          <button type="button" onClick={toggleSidebar} className="tkpp-ico flip" aria-label={expandLabel} title={expandLabel}>
            <PanelRightOpen />
          </button>
        )}

        <Link to={quickBookingHref} title={quickLabel} aria-label={quickLabel} className="tkpp-btn">
          <Plus />
          {!collapsed && quickLabel}
        </Link>

        <nav className="tkpp-nav">
          {partnerNav.map(({ to, labelKey, fallback, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              title={t(labelKey, { defaultValue: fallback })}
              aria-label={t(labelKey, { defaultValue: fallback })}
              className={() => (pillarActive(to) ? "on" : "")}
            >
              <Icon />
              {!collapsed && <span>{t(labelKey, { defaultValue: fallback })}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="tkpp-foot">
          {collapsed ? (
            <span className="tkpp-live" data-ok={isApproved} title={statusLabel} aria-label={statusLabel} role="img">
              <i />
            </span>
          ) : (
            <>
              <span className="tkpp-live" data-ok={isApproved} title={statusLabel}>
                <i aria-hidden />
                <span className="truncate">{statusLabel}</span>
              </span>
              <span className="tkpp-mail" title={user?.email ?? ""}>
                {user?.email}
              </span>
            </>
          )}
          {collapsed ? (
            <>
              <button type="button" className="tkpp-ico" onClick={toggleLang} title={langLabel} aria-label={langLabel}>
                <Languages />
              </button>
              <button type="button" className="tkpp-ico" onClick={handleLogout} title={logoutLabel} aria-label={logoutLabel}>
                <LogOut />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="tkpp-btn gh" onClick={toggleLang} title={langLabel} aria-label={langLabel}>
                <Languages />
                {langLabel}
              </button>
              <button type="button" className="tkpp-btn gh" onClick={handleLogout} title={logoutLabel}>
                <LogOut />
                {logoutLabel}
              </button>
            </>
          )}
        </div>
      </aside>

      <div className="tkpp-body">
        {/* Top bar: account status and the notifications bell on every page */}
        <div className="tkpp-top">
          <Link to="/partner" className="who">
            <Logo tone="olive" />
            <small>{title}</small>
            <span className="tkpp-live" data-ok={isApproved} title={statusLabel} aria-label={statusLabel} role="img">
              <i />
            </span>
          </Link>
          <span className="tkpp-live d" data-ok={isApproved}>
            <i aria-hidden />
            <span>{statusLabel}</span>
          </span>
          <Link to="/partner/notifications" className="tkpp-ico" aria-label={bellLabel} title={bellLabel}>
            <Bell />
            {badge}
          </Link>
          <ThemeToggle className="tkpp-ico plain" />
          <button type="button" onClick={toggleLang} title={langLabel} aria-label={langLabel} className="tkpp-ico lang m">
            <Languages />
            <span>{isAr ? "EN" : L("ع", "AR")}</span>
          </button>
          <button type="button" onClick={handleLogout} title={logoutLabel} aria-label={logoutLabel} className="tkpp-ico m">
            <LogOut />
          </button>
        </div>

        {/* Phone tab bar */}
        <nav className="tkpp-tabbar">
          {partnerNav.slice(0, 6).map(({ to, labelKey, fallback, Icon }) => (
            <NavLink key={to} to={to} end className={() => (pillarActive(to) ? "on" : "")}>
              <Icon />
              <span>{t(labelKey, { defaultValue: fallback })}</span>
            </NavLink>
          ))}
        </nav>

        {/* Phone quick manual booking */}
        <Link to={quickBookingHref} aria-label={quickLabel} className="tkpp-btn tkpp-fab">
          <Plus /> {L("حجز يدوي", "Manual Booking")}
        </Link>

        <main className="tkpp-main">
          <div className="tkpp-wrap">
            <VendorServiceSwitcher />
            {vendor?.id && <PartnerRequestAlert vendorId={vendor.id} />}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export const PortalHeader = ({
  title,
  subtitle,
  badge,
  action,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  action?: ReactNode;
}) => (
  <div className="tkpp-head">
    <div>
      {badge && <span className="tkpp-kick">{badge}</span>}
      <h1>{title}</h1>
      {subtitle && <p className="tkpp-lead">{subtitle}</p>}
    </div>
    {action}
  </div>
);

/**
 * Section sub-navigation. The sidebar stays at five entries, so tools that used
 * to own a sidebar row (invoices, sales, analytics, pricing, checklists, the
 * full calendar) are reached from the section they belong to.
 */
export const PortalSubnav = ({
  items,
}: {
  items: { to: string; label: string }[];
}) => (
  <nav className="tkpp-sub">
    {items.map(({ to, label }) => (
      <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? "on" : "")}>
        {label}
      </NavLink>
    ))}
  </nav>
);
