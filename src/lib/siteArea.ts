import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Marks the page as customer, partner or admin so customer-only style fixes never reach the partner portal or admin. */
export function useSiteArea() {
  const { pathname } = useLocation();
  useEffect(() => {
    const host = window.location.hostname;
    const area = host.startsWith("partner.") || pathname.startsWith("/partner") ? "partner" : host.startsWith("admin.") || pathname.startsWith("/admin") ? "admin" : "customer";
    document.documentElement.setAttribute("data-area", area);
  }, [pathname]);
}
