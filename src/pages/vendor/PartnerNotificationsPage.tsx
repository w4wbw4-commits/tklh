import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader } from "@/components/tekillah/vendor/PortalLayout";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorNotifications } from "@/components/tekillah/vendor/VendorNotifications";
import { serviceWording } from "@/components/tekillah/vendor/serviceWording";

const PartnerNotificationsPage = () => {
  const { user, vendor, loading } = usePartnerVendor();
  return (
    <PortalLayout>
      <PortalHeader title={L("الإشعارات", "Notifications")} subtitle={serviceWording(vendor?.category).notificationsSubtitle} />
      {loading || !user ? (
        <div className="grid place-items-center py-24 text-muted-foreground">{L(L("جارٍ التحميل…", "Loading…"), "Loading…")}</div>
      ) : (
        <VendorNotifications userId={user.id} />
      )}
    </PortalLayout>
  );
};

export default PartnerNotificationsPage;
