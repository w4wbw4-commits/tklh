import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { vendorsService } from "@/domain";
import type { VendorRow } from "@/components/tekillah/vendor/types";

export interface MyVendorSummary {
  id: string;
  business_name: string;
  category: string;
  approval_status: string;
}

const STORAGE_KEY = "tklh_active_vendor_id";

// Shared hook to fetch the currently signed-in user's vendor profile.
// An account may own several services (hall + catering + photography…), so the
// portal keeps the chosen one and lets the partner switch between them.
export const usePartnerVendor = () => {
  const { user, loading: authLoading } = useAuth();
  const [vendor, setVendor] = useState<VendorRow | null>(null);
  const [vendors, setVendors] = useState<MyVendorSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setVendor(null);
      setVendors([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const owned = await vendorsService.listMyVendors(user.id);
    setVendors(owned);
    const wanted = activeId && owned.some((v) => v.id === activeId) ? activeId : owned[0]?.id ?? null;
    const merged = await vendorsService.getMyVendor(user.id, wanted);
    setVendor(merged);
    setLoading(false);
  }, [user, activeId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Every screen of the portal reads this hook, so a switch made in one place
  // has to reach all of them.
  useEffect(() => {
    const onSwitch = (e: Event) => setActiveId((e as CustomEvent<string>).detail);
    window.addEventListener("tklh-vendor-switch", onSwitch as EventListener);
    return () => window.removeEventListener("tklh-vendor-switch", onSwitch as EventListener);
  }, []);

  const switchVendor = useCallback((id: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* private mode — selection just won't persist */
    }
    window.dispatchEvent(new CustomEvent("tklh-vendor-switch", { detail: id }));
  }, []);

  return { vendor, vendors, switchVendor, loading: authLoading || loading, refresh, user };
};
