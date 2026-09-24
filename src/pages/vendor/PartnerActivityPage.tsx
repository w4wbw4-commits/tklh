import { useEffect, useState } from "react";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { activityService } from "@/domain";
import { LogIn, CalendarPlus, CalendarX, CalendarCheck, Pencil } from "lucide-react";

type Entry = { id: string; action: string; details: Record<string, unknown>; created_at: string };

const ACTION: Record<string, { label: string; Icon: typeof LogIn }> = {
  login: { label: "تسجيل دخول", Icon: LogIn },
  booking_created: { label: "طلب حجز جديد من المنصة", Icon: CalendarPlus },
  booking_confirmed: { label: "تأكيد حجز", Icon: CalendarCheck },
  booking_completed: { label: "اكتمال حجز", Icon: CalendarCheck },
  booking_cancelled: { label: "إلغاء حجز", Icon: CalendarX },
  booking_rejected: { label: "رفض حجز", Icon: CalendarX },
  booking_pending: { label: "حجز بانتظار التأكيد", Icon: Pencil },
  manual_created: { label: "إضافة حجز يدوي", Icon: CalendarPlus },
  manual_updated: { label: "تعديل يوم في التقويم", Icon: Pencil },
  manual_deleted: { label: "حذف حجز يدوي", Icon: CalendarX },
};

const device = (ua?: unknown) => {
  const s = String(ua ?? "");
  if (!s) return "";
  const os = /iPhone|iPad/.test(s) ? "iOS" : /Android/.test(s) ? "Android" : /Mac/.test(s) ? "Mac" : /Windows/.test(s) ? "Windows" : "جهاز";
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
      <PortalHeader title="سجل العمليات" subtitle="مواعيد تسجيل الدخول وكل إضافة أو تعديل أو إلغاء لحجز" />
      <PortalSubnav items={REPORTS_SUBNAV} />
      {loading ? (
        <div className="grid place-items-center py-24 text-muted-foreground">جارٍ التحميل…</div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex gap-2">
            {([["all", "الكل"], ["login", "تسجيلات الدخول"], ["bookings", "الحجوزات"]] as const).map(([k, l]) => (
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
            <p className="py-10 text-center text-sm text-muted-foreground">لا توجد عمليات مسجلة بعد.</p>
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
                        {d.date ? `تاريخ المناسبة ${String(d.date)}` : device(d.user_agent)}
                        {d.reason ? ` · السبب: ${String(d.reason)}` : ""}
                      </div>
                    </div>
                    <time className="shrink-0 text-xs text-muted-foreground" dir="ltr">
                      {new Date(r.created_at).toLocaleString("ar-SA-u-ca-gregory", { dateStyle: "medium", timeStyle: "short" })}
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
