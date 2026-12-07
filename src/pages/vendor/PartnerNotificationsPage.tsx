import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader } from "@/components/tekillah/vendor/PortalLayout";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalSkeleton } from "@/components/tekillah/vendor/portal/parts";
import { VendorNotifications } from "@/components/tekillah/vendor/VendorNotifications";
import { serviceWording } from "@/components/tekillah/vendor/serviceWording";

const PartnerNotificationsPage = () => {
  const { user, vendor, loading } = usePartnerVendor();
  return (
    <PortalLayout>
      <PortalHeader title={L("الإشعارات", "Notifications")} subtitle={serviceWording(vendor?.category).notificationsSubtitle} />
      {loading || !user ? (
        <PortalSkeleton kind="list" />
      ) : (
        <div className="tkpv tkpv-notifs"><VendorNotifications userId={user.id} /></div>
      )}
    </PortalLayout>
  );
};

export default PartnerNotificationsPage;
