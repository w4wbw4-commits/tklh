import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalCard, PortalSkeleton } from "@/components/tekillah/vendor/portal/parts";
import { activityService } from "@/domain";
import { LogIn, CalendarPlus, CalendarX, CalendarCheck, Pencil } from "lucide-react";

type Entry = { id: string; action: string; details: Record<string, unknown>; created_at: string };

const ACTION: Record<string, { label: string; Icon: typeof LogIn }> = {
  login: { label: L("تسجيل دخول", "Login"), Icon: LogIn },
  booking_created: { label: L("طلب حجز جديد من المنصة", "New booking request from platform"), Icon: CalendarPlus },
  booking_confirmed: { label: L("تأكيد حجز", "Confirm Booking"), Icon: CalendarCheck },
  booking_completed: { label: L("اكتمال حجز", "Booking Completion"), Icon: CalendarCheck },
  booking_cancelled: { label: L("إلغاء حجز", "Cancel Booking"), Icon: CalendarX },
  booking_rejected: { label: L("رفض حجز", "Reject booking"), Icon: CalendarX },
  booking_pending: { label: L("حجز بانتظار التأكيد", "Booking awaiting confirmation"), Icon: Pencil },
  manual_created: { label: L("إضافة حجز يدوي", "Add Manual Booking"), Icon: CalendarPlus },
  manual_updated: { label: L("تعديل يوم في التقويم", "Edit Day on Calendar"), Icon: Pencil },
  manual_deleted: { label: L("حذف حجز يدوي", "Delete manual booking"), Icon: CalendarX },
};

const device = (ua?: unknown) => {
  const s = String(ua ?? "");
  if (!s) return "";
  const os = /iPhone|iPad/.test(s) ? "iOS" : /Android/.test(s) ? "Android" : /Mac/.test(s) ? "Mac" : /Windows/.test(s) ? "Windows" : L("جهاز", "Device");
  const br = /Edg/.test(s) ? "Edge" : /Chrome/.test(s) ? "Chrome" : /Safari/.test(s) ? "Safari" : /Firefox/.test(s) ? "Firefox" : "";
  return `${os}${br ? ` · ${br}` : ""}`;
};

const PartnerActivityPage = () => {
  const { vendor, loading } = usePartnerVendor();
  const [rows, setRows] = useState<Entry[]>([]);
  const [filter, setFilter] = useState<"all" | "login" | "bookings">("all");

  useEffect(() => {
    if (!vendor?.id) return;
    activityService.listForVendor(vendor.id).then(({ data }) => setRows((data ?? []) as unknown as Entry[]));
  }, [vendor?.id]);

  const shown = rows.filter((r) =>
    filter === "all" ? true : filter === "login" ? r.action === "login" : r.action !== "login",
  );

  return (
    <PortalLayout>
      <PortalHeader title={L("سجل العمليات", "Activity log")} subtitle={L("مواعيد تسجيل الدخول وكل إضافة أو تعديل أو إلغاء لحجز", "Login times and every addition, modification, or cancellation of a booking")} />
      <PortalSubnav items={REPORTS_SUBNAV} />
      {loading ? (
        <PortalSkeleton kind="list" />
      ) : (
        <PortalCard>
          <div className="tkpp-sub tkpv-filter">
            {([["all", L("الكل", "All")], ["login", L("تسجيلات الدخول", "Login Records")], ["bookings", L("الحجوزات", "Bookings")]] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                aria-pressed={filter === k}
                className={filter === k ? "on" : ""}
              >
                {l}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="tkpp-s tkpp-quiet">{L(L("لا توجد عمليات مسجلة بعد.", "No operations recorded yet."), "No operations recorded yet.")}</p>
          ) : (
            <ul className="tkpv-log">
              {shown.map((r) => {
                const a = ACTION[r.action] ?? { label: r.action, Icon: Pencil };
                const d = r.details ?? {};
                return (
                  <li key={r.id}>
                    <i aria-hidden><a.Icon /></i>
                    <div>
                      <b>{a.label}</b>
                      <div className="tkpp-s">
                        {d.date ? L(`تاريخ المناسبة ${String(d.date)}`, `Event date ${String(d.date)}`) : device(d.user_agent)}
                        {d.reason ? L(` · السبب: ${String(d.reason)}`, ` · Reason: ${String(d.reason)}`) : ""}
                      </div>
                    </div>
                    <time dir="ltr">
                      {new Date(r.created_at).toLocaleString(L("ar-SA-u-ca-gregory-nu-latn", "en-US"), { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </PortalCard>
      )}
    </PortalLayout>
  );
};

export default PartnerActivityPage;
