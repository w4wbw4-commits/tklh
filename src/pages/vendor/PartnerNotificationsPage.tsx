import { PortalLayout, PortalHeader } from "@/components/tekillah/vendor/PortalLayout";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorNotifications } from "@/components/tekillah/vendor/VendorNotifications";
import { serviceWording } from "@/components/tekillah/vendor/serviceWording";

const PartnerNotificationsPage = () => {
  const { user, vendor, loading } = usePartnerVendor();
  return (
    <PortalLayout>
      <PortalHeader title="الإشعارات" subtitle={serviceWording(vendor?.category).notificationsSubtitle} />
      {loading || !user ? (
        <div className="grid place-items-center py-24 text-muted-foreground">جارٍ التحميل…</div>
      ) : (
        <VendorNotifications userId={user.id} />
      )}
    </PortalLayout>
  );
};

export default PartnerNotificationsPage;
