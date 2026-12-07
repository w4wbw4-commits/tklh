import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { BOOKINGS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorBookings } from "@/components/tekillah/vendor/VendorBookings";
import { VendorCalendar } from "@/components/tekillah/vendor/VendorCalendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { PortalEmpty, PortalSkeleton } from "@/components/tekillah/vendor/portal/parts";

const PartnerBookingsPage = () => {
  const { vendor, loading } = usePartnerVendor();
  const isApproved = vendor?.approval_status === "approved";
  // ?tab=calendar (with ?date=) deep-links straight into the day manager.
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get("tab");
  const initialTab = urlTab === "calendar" ? urlTab : "requests";

  if (urlTab === "packages") return <Navigate to="/partner/packages" replace />;

  return (
    <PortalLayout>
      <PortalHeader title={L("الحجوزات", "Bookings")} subtitle={L("الطلبات الواردة، التقويم والحجز اليدوي", "Incoming Requests, Calendar & Manual Booking")} />
      <PortalSubnav items={BOOKINGS_SUBNAV} />
      {loading ? (
        <PortalSkeleton kind="list" />
      ) : !vendor ? (
        <PortalEmpty
          title={L("أكمل بياناتك أولاً من تبويب «بياناتي».", "Complete your profile first from the \"My Data\" tab.")}
          action={
            <Link to="/partner/profile" className="tkpp-btn gh">
              {L("بياناتي", "My Data")}
            </Link>
          }
        />
      ) : !isApproved ? (
        <PortalEmpty title={L("الحجوزات تظهر بعد اعتماد ملفك من الإدارة.", "Bookings appear after your profile is approved by administration.")} />
      ) : (
        <Tabs key={initialTab} defaultValue={initialTab} dir={L("rtl", "ltr") as "rtl" | "ltr"} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="requests">
              {L("الطلبات", "Requests")}
            </TabsTrigger>
            <TabsTrigger value="calendar">
              {L("التقويم والحجز اليدوي", "Calendar & Manual Booking")}
            </TabsTrigger>
          </TabsList>
          <div className="mt-5">
            <TabsContent value="requests"><VendorBookings vendorId={vendor.id} /></TabsContent>
            <TabsContent value="calendar">
              <VendorCalendar
                vendorId={vendor.id}
                vendorName={vendor.business_name}
                vendorVatNumber={vendor.vat_number ?? null}
                vendorCrUrl={vendor.commercial_register_url ?? null}
                category={vendor.category}
              />
            </TabsContent>
          </div>
        </Tabs>
      )}
    </PortalLayout>
  );
};

export default PartnerBookingsPage;
