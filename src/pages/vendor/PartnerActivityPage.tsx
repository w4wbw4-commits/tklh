import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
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
        <div className="grid place-items-center py-24 text-muted-foreground">{L(L("جارٍ التحميل…", "Loading…"), "Loading…")}</div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex gap-2">
            {([["all", L("الكل", "All")], ["login", L("تسجيلات الدخول", "Login Records")], ["bookings", L("الحجوزات", "Bookings")]] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-full border px-3 py-1 text-xs font-bold ${
                  filter === k ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground/70"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{L(L("لا توجد عمليات مسجلة بعد.", "No operations recorded yet."), "No operations recorded yet.")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {shown.map((r) => {
                const a = ACTION[r.action] ?? { label: r.action, Icon: Pencil };
                const d = r.details ?? {};
                return (
                  <li key={r.id} className="flex items-start gap-3 py-2.5 text-sm">
                    <a.Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold">{a.label}</div>
                      <div className="text-xs text-muted-foreground">
                        {d.date ? L(`تاريخ المناسبة ${String(d.date)}`, `Event date ${String(d.date)}`) : device(d.user_agent)}
                        {d.reason ? L(` · السبب: ${String(d.reason)}`, ` · Reason: ${String(d.reason)}`) : ""}
                      </div>
                    </div>
                    <time className="shrink-0 text-xs text-muted-foreground" dir="ltr">
                      {new Date(r.created_at).toLocaleString(L("ar-SA-u-ca-gregory", "en-US"), { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </PortalLayout>
  );
};

export default PartnerActivityPage;
