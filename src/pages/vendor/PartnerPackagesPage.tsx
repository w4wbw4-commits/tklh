import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { SERVICES_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalEmpty, PortalSkeleton } from "@/components/tekillah/vendor/portal/parts";
import { VendorPackagesManager } from "@/components/tekillah/vendor/VendorPackagesManager";

/** Packages live under "Services & pricing" — bookings stay purely operational. */
const PartnerPackagesPage = () => {
  const { vendor, loading } = usePartnerVendor();
  return (
    <PortalLayout>
      <PortalHeader title={L("الباقات", "Packages")} subtitle={L("أنشئ باقاتك الجاهزة وعدّلها — تظهر للعملاء وفي الحجز اليدوي", "Create and edit your ready-made packages — visible to clients and for manual booking")} />
      <PortalSubnav items={SERVICES_SUBNAV} />
      {loading ? (
        <PortalSkeleton kind="list" />
      ) : !vendor ? (
        <PortalEmpty title={L("أكمل بياناتك أولاً من تبويب «بياناتي».", "Complete your profile first from the \"My Data\" tab.")} />
      ) : vendor.approval_status !== "approved" ? (
        <PortalEmpty title={L("الباقات تُفعّل بعد اعتماد ملفك من الإدارة.", "Packages are activated after your profile is approved by administration.")} />
      ) : (
        <div className="tkpv tkpv-packages"><VendorPackagesManager vendorId={vendor.id} basePrice={Number(vendor.starting_price || 0)} userId={vendor.user_id} /></div>
      )}
    </PortalLayout>
  );
};

export default PartnerPackagesPage;
