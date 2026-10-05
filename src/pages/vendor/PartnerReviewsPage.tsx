import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { GoogleMapsReviewsCard } from "@/components/tekillah/vendor/GoogleMapsReviewsCard";
import { VendorReviews } from "@/components/tekillah/vendor/VendorReviews";

const PartnerReviewsPage = () => {
  const { vendor, user, loading } = usePartnerVendor();
  return (
    <PortalLayout>
      <PortalHeader title={L("التقييمات", "Reviews")} subtitle={L("ردود العملاء والتقييمات الواردة", "Customer feedback and incoming reviews")} />
      <PortalSubnav items={REPORTS_SUBNAV} />
      {loading ? (
        <div className="grid place-items-center py-24 text-muted-foreground">{L(L("جارٍ التحميل…", "Loading…"), "Loading…")}</div>
      ) : vendor && user && vendor.approval_status === "approved" ? (
        <div className="space-y-5">
          <GoogleMapsReviewsCard mapsUrl={(vendor as { google_maps_url?: string | null }).google_maps_url ?? null} />
          <VendorReviews vendorId={vendor.id} vendorUserId={user.id} />
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          {L("التقييمات تظهر بعد اعتماد الملف وبدء استلام الحجوزات.", "Reviews appear after profile approval and once bookings start.")}
        </div>
      )}
    </PortalLayout>
  );
};

export default PartnerReviewsPage;
