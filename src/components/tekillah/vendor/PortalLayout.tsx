import { L } from "@/i18n/bilingual";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useTranslation } from "react-i18next";
import { Bell, LogOut, Menu, PanelRightClose, PanelRightOpen, Plus } from "lucide-react";
import { activityService, notificationsService } from "@/domain";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorServiceSwitcher } from "./VendorServiceSwitcher";
import { CATEGORY_LABELS } from "./types";
import { PartnerRequestAlert } from "@/components/tekillah/vendor/PartnerRequestAlert";
import { PORTAL_MENU, PORTAL_TABS, groupTitle, type PortalMenuItem } from "@/components/tekillah/vendor/portalMenu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import "@/styles/partner.css";

// Shell of the partner portal (R4): a floating side panel on desktop, a floating top bar and
// bottom bar on phones. Look comes from `src/styles/partner.css`; data and actions are unchanged.

/** Bell and quick booking, shown beside each page title on desktop. */
const HeaderActions = createContext<ReactNode>(null);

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

  const title = L("بوابة الشركاء", "Partner Portal");
  const bellLabel = t("portal.nav.notifications", { defaultValue: L("الإشعارات", "Notifications") });
  const logoutLabel = t("common.logout", { defaultValue: L("تسجيل الخروج", "Log Out") });
  const collapseLabel = t("portal.sidebar.collapse", { defaultValue: L("طي القائمة", "Collapse Menu") });
  const expandLabel = t("portal.sidebar.expand", { defaultValue: L("فتح القائمة", "Expand Menu") });
  const quickLabel = L("حجز يدوي سريع", "Quick Manual Booking");
  const moreLabel = L("المزيد", "More");
  const cap = (n: number) => (n > 99 ? "99+" : String(n));

  const [pending, setPending] = useState(0);
  const counts = { pending, unread };
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  useEffect(() => setMoreOpen(false), [pathname]);

  const typeLabel = vendor ? CATEGORY_LABELS[vendor.category] ?? vendor.category : "";
  const initial = vendor?.business_name?.trim().charAt(0) ?? "";
  const allItems = PORTAL_MENU.flatMap((g) => g.items);
  const tabs = PORTAL_TABS.map((to) => allItems.find((i) => i.to === to)!);
  const inMore = !PORTAL_TABS.includes(pathname);

  const item = ({ to, label, Icon, badge }: PortalMenuItem, compact: boolean) => {
    const n = badge ? counts[badge] : 0;
    return (
      <NavLink key={to} to={to} end title={label} aria-label={compact ? label : undefined} className={({ isActive }) => (isActive ? "on" : "")}>
        <Icon />
        {!compact && <span>{label}</span>}
        {n > 0 && <em className="c">{cap(n)}</em>}
      </NavLink>
    );
  };

  const who = (compact: boolean) => (
    <div className="tkpp-who" title={user?.email ?? ""}>
      <i data-ok={isApproved} title={statusLabel} aria-label={statusLabel} role="img">{initial}</i>
      {!compact && (
        <div>
          <b>{vendor?.business_name ?? user?.email}</b>
          {typeLabel && <span>{typeLabel}</span>}
          {!isApproved && (
            <span className="tkpp-live" data-ok={false}>
              <span>{statusLabel}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );

  const actions = (
    <>
      <Link to="/partner/notifications" className="tkpp-ib" aria-label={bellLabel} title={bellLabel}>
        <Bell />
        {unread > 0 && <b>{cap(unread)}</b>}
      </Link>
      <Link to={quickBookingHref} className="tkpp-btn">
        <Plus />
        {quickLabel}
      </Link>
    </>
  );

  return (
    <div dir={L("rtl", "ltr")} className="tk-portal" data-collapsed={collapsed}>
      {/* Desktop: floating side panel */}
      <aside className="tkpp-side" aria-label={L("القائمة", "Menu")}>
        <div className="tkpp-brand">
          {collapsed ? (
            <Link to="/" aria-label={L("تِكله", "Tekillah")} title={L("تِكله", "Tekillah")}>
              <i className="tkpp-mark" aria-hidden />
            </Link>
          ) : (
            <Link to="/partner" aria-label={title}>
              <i className="tkpp-logo" aria-hidden />
              <small>{title}</small>
            </Link>
          )}
          <button type="button" onClick={toggleSidebar} className="tkpp-ico flip" aria-label={collapsed ? expandLabel : collapseLabel} title={collapsed ? expandLabel : collapseLabel} aria-expanded={!collapsed}>
            {collapsed ? <PanelRightOpen /> : <PanelRightClose />}
          </button>
        </div>

        {who(collapsed)}

        <nav className="tkpp-nav" aria-label={L("القائمة", "Menu")}>
          {PORTAL_MENU.map((g, gi) => (
            <div key={gi} role="group" aria-label={g.title ?? title}>
              {g.title && <h6>{g.title}</h6>}
              {g.items.map((i) => item(i, collapsed))}
            </div>
          ))}
        </nav>

        <div className="tkpp-foot">
          <ThemeToggle />
          <button type="button" className="tkpp-tg" onClick={toggleLang} title={langLabel} aria-label={langLabel}>
            {isAr ? "EN" : L("ع", "AR")}
          </button>
          <button type="button" className="tkpp-out" onClick={handleLogout} title={logoutLabel} aria-label={logoutLabel}>
            <LogOut />
            {!collapsed && <span>{L("خروج", "Log out")}</span>}
          </button>
        </div>
      </aside>

      <div className="tkpp-body">
        {/* Phone: floating top bar */}
        <div className="tkpp-top">
          <Link to="/partner" className="who" aria-label={title}>
            <i className="tkpp-logo" aria-hidden />
            <small>{title}</small>
            <span className="tkpp-live" data-ok={isApproved} title={statusLabel} aria-label={statusLabel} role="img">
              <i />
            </span>
          </Link>
          <ThemeToggle />
          <Link to="/partner/notifications" className="tkpp-ico" aria-label={bellLabel} title={bellLabel}>
            <Bell />
            {unread > 0 && <b>{cap(unread)}</b>}
          </Link>
        </div>

        {/* Phone: floating bottom bar, five items */}
        <nav className="tkpp-tabbar" aria-label={L("القائمة", "Menu")}>
          {tabs.map(({ to, label, short, Icon, badge }) => {
            const n = badge ? counts[badge] : 0;
            return (
              <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? "on" : "")}>
                <Icon />
                <span>{short ?? label}</span>
                {n > 0 && <em className="c">{cap(n)}</em>}
              </NavLink>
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
            dir={L("rtl", "ltr")}
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              moreRef.current?.focus();
            }}
          >
            <SheetTitle>{moreLabel}</SheetTitle>
            {who(false)}
            <Link to={quickBookingHref} className="tkpp-btn">
              <Plus />
              {quickLabel}
            </Link>
            <nav className="tkpp-nav" aria-label={moreLabel}>
              {PORTAL_MENU.map((g, gi) => {
                const rest = g.items.filter((i) => !PORTAL_TABS.includes(i.to));
                if (rest.length === 0) return null;
                return (
                  <div key={gi} role="group" aria-label={g.title ?? title}>
                    {g.title && <h6>{g.title}</h6>}
                    {rest.map((i) => item(i, false))}
                  </div>
                );
              })}
            </nav>
            <div className="tkpp-foot">
              <button type="button" className="tkpp-tg" onClick={toggleLang} title={langLabel} aria-label={langLabel}>
                {isAr ? "EN" : L("ع", "AR")}
              </button>
              <button type="button" className="tkpp-out" onClick={handleLogout}>
                <LogOut />
                <span>{L("خروج", "Log out")}</span>
              </button>
            </div>
          </SheetContent>
        </Sheet>

        <main className="tkpp-main">
          <div className="tkpp-wrap">
            <HeaderActions.Provider value={actions}>
              <VendorServiceSwitcher />
              {vendor?.id && <PartnerRequestAlert vendorId={vendor.id} onPending={setPending} />}
              {children}
            </HeaderActions.Provider>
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
}) => {
  const shared = useContext(HeaderActions);
  const { pathname } = useLocation();
  return (
    <div className="tkpp-head">
      <div>
        <span className="tkpp-kick">{badge ?? groupTitle(pathname)}</span>
        <h1>{title}</h1>
        {subtitle && <p className="tkpp-lead">{subtitle}</p>}
      </div>
      {(action || shared) && (
        <div className="tkpp-act">
          {action}
          {shared && <div className="d">{shared}</div>}
        </div>
      )}
    </div>
  );
};

/**
 * Section sub-navigation, kept for the pages that still pass their section links. Since R4 every
 * screen has its own row in the menu (side panel, and «المزيد» on phones), so this draws nothing.
 */
export const PortalSubnav = (_props: { items: { to: string; label: string }[] }) => null;
