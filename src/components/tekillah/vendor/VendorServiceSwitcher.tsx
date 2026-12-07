import { L } from "@/i18n/bilingual";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { CATEGORY_LABELS } from "./types";

/**
 * One account can own several services (a hall plus catering plus a photo
 * studio). This bar lets the partner pick which service the whole portal is
 * showing; it hides itself for single-service accounts.
 */
export const VendorServiceSwitcher = () => {
  const { vendor, vendors, switchVendor } = usePartnerVendor();
  if (vendors.length < 2) return null;

  return (
    <div className="tkpp-sub">
      <span>{L("خدماتك", "Your Services")}</span>
      {vendors.map((v) => {
        const active = v.id === vendor?.id;
        return (
          <button key={v.id} type="button" onClick={() => switchVendor(v.id)} aria-pressed={active} className={active ? "on" : ""}>
            {v.business_name}
            <em>{CATEGORY_LABELS[v.category] ?? v.category}</em>
          </button>
        );
      })}
    </div>
  );
};
