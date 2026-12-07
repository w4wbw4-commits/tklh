import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalEmpty, PortalSkeleton } from "@/components/tekillah/vendor/portal/parts";
import { GoogleMapsReviewsCard } from "@/components/tekillah/vendor/GoogleMapsReviewsCard";
import { VendorReviews } from "@/components/tekillah/vendor/VendorReviews";

const PartnerReviewsPage = () => {
  const { vendor, user, loading } = usePartnerVendor();
  return (
    <PortalLayout>
      <PortalHeader title={L("التقييمات", "Reviews")} subtitle={L("ردود العملاء والتقييمات الواردة", "Customer feedback and incoming reviews")} />
      <PortalSubnav items={REPORTS_SUBNAV} />
      {loading ? (
        <PortalSkeleton kind="list" />
      ) : vendor && user && vendor.approval_status === "approved" ? (
        <div className="tkpv tkpv-reviews">
          <GoogleMapsReviewsCard mapsUrl={(vendor as { google_maps_url?: string | null }).google_maps_url ?? null} />
          <VendorReviews vendorId={vendor.id} vendorUserId={user.id} />
        </div>
      ) : (
        <PortalEmpty title={L("التقييمات تظهر بعد اعتماد الملف وبدء استلام الحجوزات.", "Reviews appear after profile approval and once bookings start.")} />
      )}
    </PortalLayout>
  );
};

export default PartnerReviewsPage;
