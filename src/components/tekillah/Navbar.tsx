import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/theme";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { SiteMenuSheet } from "./SiteMenuSheet";
import { useIsAdmin } from "@/hooks/useIsAdmin";

export const Navbar = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const isAr = i18n.language === "ar";
  const welcomedRef = useRef(false);
  const [scrolled, setScrolled] = useState(false);
  const [sectionNav, setNavbarTheme] = useState<"green" | "cream">("green");
  // Dark site: the bar turns beige with dark ink, as in the reference.
  const { dark } = useTheme();
  const navbarTheme = dark ? "cream" : sectionNav;

  // Detect which section is currently behind the fixed navbar and switch theme.
  useEffect(() => {
    const state = new Map<Element, IntersectionObserverEntry>();

    const updateTheme = () => {
      const intersecting = Array.from(state.values()).filter((e) => e.isIntersecting);
      if (!intersecting.length) return;

      const above = intersecting.filter((e) => e.boundingClientRect.top <= 0);
      let active: IntersectionObserverEntry | undefined;
      if (above.length) {
        active = above.sort((a, b) => b.boundingClientRect.top - a.boundingClientRect.top)[0];
      } else {
        active = intersecting.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      }

      const sectionTheme = active.target.getAttribute("data-navbar-theme");
      if (sectionTheme === "dark") setNavbarTheme("cream");
      else if (sectionTheme === "light") setNavbarTheme("green");
    };

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => state.set(entry.target, entry));
        updateTheme();
      },
      { threshold: Array.from({ length: 101 }, (_, i) => i / 100) },
    );

    const observeAll = () => {
      document.querySelectorAll("[data-navbar-theme]").forEach((section) => {
        if (!state.has(section)) io.observe(section);
      });
    };

    observeAll();
    const mo = new MutationObserver(observeAll);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isPrimaryAdmin = useIsAdmin(user);

  // Diagnostic welcome toast — fires once per session for the primary admin.
  useEffect(() => {
    if (!isPrimaryAdmin || welcomedRef.current) return;
    const key = "tekillah:adminWelcomed";
    if (sessionStorage.getItem(key)) {
      welcomedRef.current = true;
      return;
    }
    welcomedRef.current = true;
    sessionStorage.setItem(key, "1");
    const adminName =
      (user?.user_metadata?.full_name as string | undefined)?.trim() ||
      user?.email?.split("@")[0] ||
      (isAr ? "مدير" : "admin");
    toast.success(t("nav.adminWelcome", { name: adminName }), { duration: 6000 });
  }, [isPrimaryAdmin, t, user, isAr]);

  const toggleLang = () => {
    i18n.changeLanguage(isAr ? "en" : "ar");
  };




  return (
    <motion.header
      // R7: the header is painted at once and stays in place between pages (no entrance slide)
      initial={false}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="tk-site-head fixed top-0 left-0 right-0 z-50"
    >
      <div className={`mx-auto px-4 transition-all duration-500 ${scrolled ? "mt-2 max-w-6xl" : "mt-4 max-w-6xl"}`}>
        <div
          className={`flex items-center justify-between gap-2 rounded-full border px-3.5 py-1 transition-all duration-500 sm:px-4 sm:py-1.5 rtl:flex-row-reverse`}
          style={{
            background: dark ? "#F1EBDD" : navbarTheme === "cream" ? "hsl(var(--cream))" : "#163726",
            borderColor:
              navbarTheme === "cream"
                ? scrolled
                  ? "rgba(22, 55, 38, 0.35)"
                  : "rgba(22, 55, 38, 0.18)"
                : scrolled
                  ? "hsl(var(--gold) / 0.55)"
                  : "hsl(var(--gold) / 0.28)",
          }}
        >
          <div className="flex shrink-0 items-center gap-2">
            <Logo
              variant={navbarTheme === "cream" ? "dark" : "light"}
              className={`[&_.logo-mark]:!h-7 sm:[&_.logo-mark]:!h-9${dark ? " [&_.logo-mark]:!bg-[#31361F]" : ""}`}
            />
          </div>


          {/* Home / About live only inside the hamburger menu now — the bar
              stays clean on every breakpoint. */}
          <div className="flex items-center gap-1 sm:gap-2 rtl:flex-row-reverse">


            {isPrimaryAdmin && (
              <Button
                size="sm"
                asChild
                aria-label={t("nav.admin")}
                className={
                  navbarTheme === "cream"
                    ? "hidden h-7 w-7 rounded-full bg-[#163726] p-0 text-[#F1EBDD] hover:bg-[#163726]/90 sm:inline-flex sm:h-8 sm:w-auto sm:px-3"
                    : "hidden h-7 w-7 rounded-full bg-primary-foreground p-0 text-primary hover:bg-primary-foreground/90 sm:inline-flex sm:h-8 sm:w-auto sm:px-3"
                }
              >
                <Link to="/admin">
                  <ShieldCheck className="h-4 w-4 sm:me-1 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">{t("nav.admin")}</span>
                </Link>
              </Button>
            )}


            {/* Language toggle intentionally hidden until the full English
                version ships — a visitor should never see a non-working control. */}


            {/* Hamburger pinned at the very END of the cluster — in RTL this
                renders at the far-right (start edge), which is where the user
                expects the primary menu in Arabic. Visible on every breakpoint. */}
            <ThemeToggle className={navbarTheme === "cream" ? "nav on-cream" : "nav on-green"} />
            <SiteMenuSheet isPrimaryAdmin={isPrimaryAdmin} triggerTheme={navbarTheme === "cream" ? "cream" : "green"} />
          </div>

        </div>
      </div>
    </motion.header>
  );
};
