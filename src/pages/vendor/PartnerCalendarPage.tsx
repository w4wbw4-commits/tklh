import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { BOOKINGS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { VendorCalendar } from "@/components/tekillah/vendor/VendorCalendar";
import { isHourlyCategory } from "@/components/tekillah/vendor/serviceWording";

const PartnerCalendarPage = () => {
  const { vendor, loading } = usePartnerVendor();
  // Hourly trades (photography, cars, DJ) book time windows, not day sections,
  // so the page wording must not talk about booked days.
  const hourly = isHourlyCategory(vendor?.category);
  return (
    <PortalLayout>
      <PortalHeader
        title={hourly ? "تقويم المواعيد" : "تقويم الحجوزات"}
        subtitle={
          hourly
            ? "إدارة مواعيدك بالساعات — اضغط أي يوم لعرض فتراته المشغولة والمتاحة وإضافة موعد"
            : "إدارة الأيام المحجوزة والمحتملة والمتاحة — اضغط أي يوم لإضافة حدث"
        }
        badge="تفاعلي"
      />
      <PortalSubnav items={BOOKINGS_SUBNAV} />
      {loading ? (
        <div className="grid place-items-center py-24 text-muted-foreground">جارٍ التحميل…</div>
      ) : vendor ? (
        <VendorCalendar
          vendorId={vendor.id}
          vendorName={vendor.business_name}
          vendorVatNumber={vendor.vat_number ?? null}
          vendorCrUrl={vendor.commercial_register_url ?? null}
          category={vendor.category}
        />
      ) : (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          أكمل بياناتك أولاً من «بيانات خدمتي» للبدء بإدارة التقويم.
        </div>
      )}
    </PortalLayout>
  );
};

export default PartnerCalendarPage;
