import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { EventSchedule } from "@/components/tekillah/EventSchedule";
import { useMemo, useState, type ReactNode } from "react";
import { RiyalSymbol } from "../RiyalSymbol";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Check, X, CalendarDays, Users, CheckCircle2, Ban } from "lucide-react";
import { Link } from "react-router-dom";
import { PortalEmpty, PortalSkeleton, StatusChip } from "@/components/tekillah/vendor/portal/parts";
import { bookingTone } from "@/components/tekillah/vendor/portal/tones";
import { Button } from "@/components/ui/button";
import { BookingCancelDialog, SECTION_LABEL } from "@/components/tekillah/vendor/BookingCancelDialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { bookingsService, authService } from "@/domain";
import { fmtDate, fmtNumber } from "@/i18n/format";
import { useNavigate } from "react-router-dom";
import { useVendorBookingFeed } from "@/hooks/useVendorBookingFeed";
import type { UnifiedBooking } from "@/domain/bookings/feed";

/** Rows come from the shared vendor booking feed (platform + manual merged). */
type BookingRow = UnifiedBooking;

const isToday = (iso: string) => {
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
};

type TabKey = "new" | "active" | "completed";

export const VendorBookings = ({ vendorId }: { vendorId: string }) => {
  const { t } = useTranslation();
  // Same shared feed the overview card and the full-year view use.
  const { rows: list, loading, reload } = useVendorBookingFeed(vendorId, "bookings");
  const [acting, setActing] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("new");
  // Cancellation dialog — a reason is mandatory before we release the date.
  const [cancelTarget, setCancelTarget] = useState<BookingRow | null>(null);
  const [cancelMode, setCancelMode] = useState<"cancel" | "reject">("cancel");
  const navigate = useNavigate();
  const load = reload;


  const grouped = useMemo(() => {
    const newOnes = list.filter((b) => b.status === "pending");
    const active = list.filter((b) => b.status === "confirmed");
    const completed = list.filter((b) => b.status === "completed" || b.status === "rejected" || b.status === "cancelled");
    return { newOnes, active, completed };
  }, [list]);

  const setStatus = async (id: string, status: "confirmed" | "rejected") => {
    setActing(id);
    const { error } = await bookingsService.setStatus(id, status);
    setActing(null);
    if (error) {
      toast.error(userMessage(error));
      load(); // revert by reloading truth
      return;
    }
    toast.success(t(`vendor.bookings.${status === "confirmed" ? "confirmed" : "rejected"}`));
    if (status === "confirmed") setTab("active");
  };

  const openCancel = (b: BookingRow, mode: "cancel" | "reject") => {
    setCancelTarget(b);
    setCancelMode(mode);
  };

  const confirmAttendance = async (b: BookingRow) => {
    if (!isToday(b.event_date)) return;
    setActing(b.id);
    const { data: auth } = await authService.getUser();
    const { error } = await bookingsService.update(b.id, {
      attendance_confirmed_at: new Date().toISOString(),
      attendance_confirmed_by: auth?.user?.id ?? null,
    });
    setActing(null);
    if (error) { toast.error(t("vendor.bookings.attendanceFailed")); return; }
    toast.success(t("vendor.bookings.attendanceSaved"));
  };

  const renderList = (rows: BookingRow[]) => {
    if (rows.length === 0) {
      return (
        <PortalEmpty
          title={t("vendor.bookings.empty")}
          action={
            <Link to={`/partner/bookings?tab=calendar&date=${new Date().toISOString().slice(0, 10)}`} className="tkpp-btn gh">
              {L("حجز يدوي سريع", "Quick Manual Booking")}
            </Link>
          }
        />
      );
    }
    return (
      <div className="tkpp-list">
        {rows.map((b, i) => (
          <motion.div key={b.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            className="tkpp-card tkpp-bk"
            data-bar={b.status === "pending" ? "pending" : b.booking_section ?? undefined}>
            <div className="top">
              <div>
                <div className="id">#{b.id.slice(0, 8).toUpperCase()}</div>
                <div className="sub">{b.package_label ?? "—"}</div>
                {b.source === "manual" && (
                  <div className="sub">
                    {b.customer_name || L("بدون اسم", "Unnamed")}
                    {b.invoice_number ? L(` · فاتورة ${b.invoice_number}`, ` · Invoice ${b.invoice_number}`) : ""}
                  </div>
                )}
              </div>
              <div className="chips">
                {b.source === "manual" && <StatusChip>{L("حجز يدوي", "Manual Booking")}</StatusChip>}
                {b.booking_section && (
                  <StatusChip tone={b.booking_section}>{SECTION_LABEL[b.booking_section] ?? b.booking_section}</StatusChip>
                )}
                <StatusChip tone={bookingTone(b.status)}>{t(`customer.bookingStatus.${b.status}`)}</StatusChip>
              </div>
            </div>
            {(b.status === "cancelled" || b.status === "rejected") && b.cancellation_reason && (
              <div className="why">
                <b>{L("سبب الإلغاء:", "Cancellation Reason:")} </b>
                {b.cancellation_reason}
                <span className="ms-2">
                  ({b.cancelled_by_role === "customer" ? L("بواسطة العميل", "By customer") : b.cancelled_by_role === "admin" ? L("بواسطة الإدارة", "By management") : L("بواسطة مزود الخدمة", "By service provider")}
                  {b.cancelled_at ? ` · ${fmtDate(b.cancelled_at)}` : ""})
                </span>
              </div>
            )}
            <div className="tkpp-stats">
              <Stat icon={CalendarDays} label={t("vendor.bookings.eventDate")} value={fmtDate(b.event_date)} />
              <Stat icon={Users} label={t("vendor.bookings.guests")} value={fmtNumber(Number(b.guest_count ?? 0))} />
              <Stat label={t("vendor.bookings.amount")} value={<>{fmtNumber(Number(b.total_price ?? 0))} <RiyalSymbol /></>} highlight />
            </div>
            {b.source !== "manual" && b.event_id && (b.status === "pending" || b.status === "confirmed") && (
              <details className="mt-3">
                <summary className="tkpp-link" style={{ display: "inline-flex", cursor: "pointer" }}>{L("جدول يوم المناسبة مع باقي المزودين", "Event day schedule with other providers")}</summary>
                <div className="mt-2"><EventSchedule eventId={b.event_id} vendorId={vendorId} bookingId={b.id} compact /></div>
              </details>
            )}
            {b.source === "manual" && (
              <div className="tkpp-acts">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/partner/bookings?tab=calendar&date=${b.event_date}`)}
                  className="tkpp-btn gh"
                >
                  <CalendarDays /> {L("إدارة اليوم في التقويم", "Manage day in calendar")}
                </Button>
              </div>
            )}
            {b.source !== "manual" && b.status === "pending" && (
              <div className="tkpp-acts">
                <Button size="sm" onClick={() => setStatus(b.id, "confirmed")} disabled={acting === b.id}
                  className="tkpp-btn">
                  <Check /> {t("vendor.bookings.accept")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => openCancel(b, "reject")} disabled={acting === b.id}
                  className="tkpp-btn gh warn">
                  <X /> {t("vendor.bookings.reject")}
                </Button>
              </div>
            )}
            {b.source !== "manual" && b.status === "confirmed" && (
              <div className="tkpp-acts">
                {b.attendance_confirmed_at ? (
                  <StatusChip tone="plain">
                    <CheckCircle2 /> {t("vendor.bookings.attendanceConfirmed")}
                  </StatusChip>
                ) : (
                  <>
                    <Button
                      size="sm"
                      onClick={() => confirmAttendance(b)}
                      disabled={acting === b.id || !isToday(b.event_date)}
                      className="tkpp-btn"
                    >
                      <CheckCircle2 /> {t("vendor.bookings.confirmAttendance")}
                    </Button>
                    {!isToday(b.event_date) && (
                      <span className="hint">{t("vendor.bookings.attendanceLockedHint")}</span>
                    )}
                  </>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openCancel(b, "cancel")}
                  disabled={acting === b.id}
                  className="tkpp-btn gh warn"
                >
                  <Ban /> {L("إلغاء الحجز", "Cancel Booking")}
                </Button>
              </div>
            )}
          </motion.div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h2>{t("vendor.bookings.title")}</h2>
        <p className="tkpp-s">{t("vendor.bookings.subtitle")}</p>
      </div>

      {loading ? (
        <PortalSkeleton kind="list" />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} dir={L("rtl", "ltr") as "rtl" | "ltr"} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger
              value="new"
              className="gap-1"
            >
              {t("vendor.bookings.tabs.new")}
              <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[11px] font-semibold" dir="ltr">
                {fmtNumber(grouped.newOnes.length)}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="active"
              className="gap-1"
            >
              {t("vendor.bookings.tabs.active")}
              <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[11px] font-semibold" dir="ltr">
                {fmtNumber(grouped.active.length)}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="completed"
              className="gap-1"
            >
              {t("vendor.bookings.tabs.completed")}
              <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[11px] font-semibold" dir="ltr">
                {fmtNumber(grouped.completed.length)}
              </span>
            </TabsTrigger>
          </TabsList>

          <div className="mt-4">
            <TabsContent value="new">{renderList(grouped.newOnes)}</TabsContent>
            <TabsContent value="active">{renderList(grouped.active)}</TabsContent>
            <TabsContent value="completed">{renderList(grouped.completed)}</TabsContent>
          </div>
        </Tabs>
      )}

      {/* Cancellation / rejection confirmation: reason is mandatory */}
      <BookingCancelDialog
        target={cancelTarget}
        mode={cancelMode}
        onClose={() => setCancelTarget(null)}
        onDone={() => {
          setCancelTarget(null);
          setTab("completed");
          load();
        }}
      />
    </div>
  );
};

const Stat = ({ icon: Icon, label, value, highlight }: { icon?: typeof CalendarDays; label: string; value: ReactNode; highlight?: boolean }) => (
  <div>
    <span className="k">
      {Icon && <Icon />}
      {label}
    </span>
    <span className={`val ${highlight ? "hi" : ""}`}>{value}</span>
  </div>
);
