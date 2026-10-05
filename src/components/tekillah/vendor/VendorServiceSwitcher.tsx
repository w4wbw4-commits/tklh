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
    <div className="-mx-1 mb-5 flex items-center gap-2 overflow-x-auto px-1 pb-1 md:pe-16 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* pe-16 on desktop keeps the last chip clear of the fixed notifications bell. */}
      <span className="shrink-0 text-xs font-black text-muted-foreground">{L("خدماتك", "Your Services")}</span>
      {vendors.map((v) => {
        const active = v.id === vendor?.id;
        return (
          <button
            key={v.id}
            type="button"
            onClick={() => switchVendor(v.id)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground/70 hover:border-primary hover:text-primary"
            }`}
          >
            {v.business_name}
            <span className={`ms-1.5 ${active ? "opacity-70" : "text-muted-foreground"}`}>
              {CATEGORY_LABELS[v.category] ?? v.category}
            </span>
          </button>
        );
      })}
    </div>
  );
};
