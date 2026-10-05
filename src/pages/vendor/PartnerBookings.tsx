import { L } from "@/i18n/bilingual";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { BOOKINGS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorBookings } from "@/components/tekillah/vendor/VendorBookings";
import { VendorCalendar } from "@/components/tekillah/vendor/VendorCalendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Navigate, useSearchParams } from "react-router-dom";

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
        <div className="grid place-items-center py-24 text-muted-foreground">{L(L("جارٍ التحميل…", "Loading…"), "Loading…")}</div>
      ) : !vendor ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          {L("أكمل بياناتك أولاً من تبويب «بياناتي».", "Complete your profile first from the \"My Data\" tab.")}
        </div>
      ) : !isApproved ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          {L("الحجوزات تظهر بعد اعتماد ملفك من الإدارة.", "Bookings appear after your profile is approved by administration.")}
        </div>
      ) : (
        <Tabs key={initialTab} defaultValue={initialTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2 rounded-2xl bg-card p-1 shadow-card">
            <TabsTrigger value="requests" className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              {L("الطلبات", "Requests")}
            </TabsTrigger>
            <TabsTrigger value="calendar" className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              {L("التقويم والحجز اليدوي", "Calendar & Manual Booking")}
            </TabsTrigger>
          </TabsList>
          <div className="mt-6">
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
