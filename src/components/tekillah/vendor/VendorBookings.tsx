import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { EventSchedule } from "@/components/tekillah/EventSchedule";
import { useEffect, useMemo, useState } from "react";
import { RiyalSymbol } from "../RiyalSymbol";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2, Check, X, CalendarDays, Users, Inbox, CheckCircle2, Ban } from "lucide-react";
import { EmptyState } from "@/components/tekillah/EmptyState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { bookingsService, authService } from "@/domain";
import { fmtDate, fmtNumber } from "@/i18n/format";
import { useNavigate } from "react-router-dom";
import { useVendorBookingFeed } from "@/hooks/useVendorBookingFeed";
import type { UnifiedBooking } from "@/domain/bookings/feed";

/** Rows come from the shared vendor booking feed (platform + manual merged). */
type BookingRow = UnifiedBooking;

const SECTION_LABEL: Record<string, string> = {
  men: L("قسم الرجال", "Men's Section"),
  women: L("قسم النساء", "Women's Section"),
  both: L("القسمان معاً", "Both Sections Together"),
};

const sectionBadgeFor = (section: BookingRow["booking_section"]) => {
  if (section === "men") return "border-booking-men bg-booking-men text-booking-men-foreground";
  if (section === "women") return "border-booking-women bg-booking-women text-booking-women-foreground";
  return "border-booking-both bg-booking-both text-booking-both-foreground";
};

const REASON_EN: Record<string, string> = {
  "طلب العميل الإلغاء": "Customer requested cancellation",
  "تعارض في التاريخ": "Date conflict",
  "عدم اكتمال الدفع": "Incomplete payment",
  "ظرف طارئ لدى المزود": "Vendor emergency",
  "سبب آخر": "Other reason",
};

const CANCEL_REASONS = [
  "طلب العميل الإلغاء",
  "تعارض في التاريخ",
  "عدم اكتمال الدفع",
  "ظرف طارئ لدى المزود",
  "سبب آخر",
];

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
  const [reasonChoice, setReasonChoice] = useState<string>(CANCEL_REASONS[0]);
  const [reasonText, setReasonText] = useState("");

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
    setReasonChoice(CANCEL_REASONS[0]);
    setReasonText("");
  };

  const finalReason = reasonChoice === "سبب آخر" ? reasonText.trim() : reasonChoice;

  const submitCancel = async () => {
    if (!cancelTarget) return;
    if (!finalReason) {
      toast.error(L("يجب إدخال سبب الإلغاء", "Cancellation reason is required"));
      return;
    }
    setActing(cancelTarget.id);
    const { data: auth } = await authService.getUser();
    const uid = auth?.user?.id ?? null;
    const { error } =
      cancelMode === "cancel"
        ? await bookingsService.cancel(cancelTarget.id, finalReason, uid, "vendor")
        : await bookingsService.rejectWithReason(cancelTarget.id, finalReason, uid, "vendor");
    setActing(null);
    if (error) {
      toast.error(userMessage(error));
      return;
    }
    toast.success(cancelMode === "cancel" ? L("تم إلغاء الحجز وإعادة التاريخ متاحاً", "Booking cancelled and date made available") : L("تم رفض الطلب وتحرير التاريخ", "Request rejected and date freed"));
    setCancelTarget(null);
    setTab("completed");
    load();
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
        <EmptyState
          icon={Inbox}
          title={t("vendor.bookings.empty")}
          description={t("vendor.bookings.emptyDesc")}
        />
      );
    }
    return (
      <div className="space-y-3">
        {rows.map((b, i) => (
          <motion.div key={b.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            className={`rounded-2xl border bg-card p-4 shadow-card ${
              b.status === "pending"
                ? "border-booking-pending"
                : b.booking_section === "men"
                  ? "border-booking-men"
                  : b.booking_section === "women"
                    ? "border-booking-women"
                    : b.booking_section === "both"
                      ? "border-booking-both"
                      : "border-border"
            }`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-arabic text-sm font-semibold text-foreground" dir="ltr">
                  #{b.id.slice(0, 8).toUpperCase()}
                </div>
                <div className="text-[11px] text-foreground/55">{b.package_label ?? "—"}</div>
                {b.source === "manual" && (
                  <div className="text-[11px] text-foreground/55">
                    {b.customer_name || L("بدون اسم", "Unnamed")}
                    {b.invoice_number ? L(` · فاتورة ${b.invoice_number}`, ` · Invoice ${b.invoice_number}`) : ""}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {b.source === "manual" && (
                  <Badge variant="outline" className="rounded-full border-primary/30 text-[10px] text-primary">
                    {L("حجز يدوي", "Manual Booking")}
                  </Badge>
                )}
                {b.booking_section && (
                  <Badge variant="outline" className={`rounded-full text-[10px] ${sectionBadgeFor(b.booking_section)}`}>
                    {SECTION_LABEL[b.booking_section] ?? b.booking_section}
                  </Badge>
                )}
                <Badge className={badgeFor(b.status)}>{t(`customer.bookingStatus.${b.status}`)}</Badge>
              </div>
            </div>
            {(b.status === "cancelled" || b.status === "rejected") && b.cancellation_reason && (
              <div className="mt-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-[11px] text-foreground/70">
                <span className="font-bold text-destructive">{L("سبب الإلغاء:", "Cancellation Reason:")} </span>
                {b.cancellation_reason}
                <span className="ms-2 text-foreground/50">
                  ({b.cancelled_by_role === "customer" ? L("بواسطة العميل", "By customer") : b.cancelled_by_role === "admin" ? L("بواسطة الإدارة", "By management") : L("بواسطة مزود الخدمة", "By service provider")}
                  {b.cancelled_at ? ` · ${fmtDate(b.cancelled_at)}` : ""})
                </span>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <Stat icon={CalendarDays} label={t("vendor.bookings.eventDate")} value={fmtDate(b.event_date)} />
              <Stat icon={Users} label={t("vendor.bookings.guests")} value={fmtNumber(Number(b.guest_count ?? 0))} />
              <Stat label={t("vendor.bookings.amount")} value={`${fmtNumber(Number(b.total_price ?? 0))} $<RiyalSymbol />`} highlight />
            </div>
            {b.source !== "manual" && b.event_id && (b.status === "pending" || b.status === "confirmed") && (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-primary">{L("جدول يوم المناسبة مع باقي المزودين", "Event day schedule with other providers")}</summary>
                <div className="mt-2"><EventSchedule eventId={b.event_id} vendorId={vendorId} bookingId={b.id} compact /></div>
              </details>
            )}
            {b.source === "manual" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/partner/bookings?tab=calendar&date=${b.event_date}`)}
                  className="rounded-full border-primary/40 text-primary hover:bg-primary/10"
                >
                  <CalendarDays className="me-1 h-4 w-4" /> {L("إدارة اليوم في التقويم", "Manage day in calendar")}
                </Button>
              </div>
            )}
            {b.source !== "manual" && b.status === "pending" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setStatus(b.id, "confirmed")} disabled={acting === b.id}
                  className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
                  <Check className="me-1 h-4 w-4" /> {t("vendor.bookings.accept")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => openCancel(b, "reject")} disabled={acting === b.id}
                  className="rounded-full text-destructive hover:bg-destructive/10">
                  <X className="me-1 h-4 w-4" /> {t("vendor.bookings.reject")}
                </Button>
              </div>
            )}
            {b.source !== "manual" && b.status === "confirmed" && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {b.attendance_confirmed_at ? (
                  <Badge className="bg-primary/15 text-primary border-primary/20">
                    <CheckCircle2 className="me-1 h-3 w-3" /> {t("vendor.bookings.attendanceConfirmed")}
                  </Badge>
                ) : (
                  <>
                    <Button
                      size="sm"
                      onClick={() => confirmAttendance(b)}
                      disabled={acting === b.id || !isToday(b.event_date)}
                      className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                    >
                      <CheckCircle2 className="me-1 h-4 w-4" /> {t("vendor.bookings.confirmAttendance")}
                    </Button>
                    {!isToday(b.event_date) && (
                      <span className="text-[11px] text-foreground/55">{t("vendor.bookings.attendanceLockedHint")}</span>
                    )}
                  </>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openCancel(b, "cancel")}
                  disabled={acting === b.id}
                  className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/10"
                >
                  <Ban className="me-1 h-4 w-4" /> {L("إلغاء الحجز", "Cancel Booking")}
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
        <h2 className="font-arabic text-2xl font-semibold text-foreground">{t("vendor.bookings.title")}</h2>
        <p className="mt-1 text-sm text-foreground/65">{t("vendor.bookings.subtitle")}</p>
      </div>

      {loading ? (
        <div className="grid place-items-center rounded-2xl border border-border bg-card p-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="w-full">
          <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-card p-1 shadow-card">
            <TabsTrigger
              value="new"
              className="rounded-xl gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("vendor.bookings.tabs.new")}
              <span className="ms-1 rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-semibold" dir="ltr">
                {fmtNumber(grouped.newOnes.length)}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="active"
              className="rounded-xl gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("vendor.bookings.tabs.active")}
              <span className="ms-1 rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-semibold" dir="ltr">
                {fmtNumber(grouped.active.length)}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="completed"
              className="rounded-xl gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("vendor.bookings.tabs.completed")}
              <span className="ms-1 rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-semibold" dir="ltr">
                {fmtNumber(grouped.completed.length)}
              </span>
            </TabsTrigger>
          </TabsList>

          <div className="mt-6">
            <TabsContent value="new">{renderList(grouped.newOnes)}</TabsContent>
            <TabsContent value="active">{renderList(grouped.active)}</TabsContent>
            <TabsContent value="completed">{renderList(grouped.completed)}</TabsContent>
          </div>
        </Tabs>
      )}

      {/* Cancellation / rejection confirmation — reason is mandatory */}
      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          <DialogHeader className="text-start">
            <DialogTitle>{cancelMode === "cancel" ? L("إلغاء الحجز", "Cancel Booking") : L("رفض الطلب", "Reject Request")}</DialogTitle>
            <DialogDescription>
              {cancelTarget?.booking_section
                ? L(`سيعود ${SECTION_LABEL[cancelTarget.booking_section] ?? ""} متاحاً في ${fmtDate(cancelTarget.event_date)}.`, `${SECTION_LABEL[cancelTarget.booking_section] ?? ""} will be available again on ${fmtDate(cancelTarget.event_date)}.`)
                : L("سيعود هذا التاريخ متاحاً للعملاء فوراً.", "This date will be immediately available to customers.")}{" "}
              {L("لن يُحذف الحجز — تبقى بياناته محفوظة في السجل.", "The booking will not be deleted — its data remains saved in the record.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="mb-2 block text-xs font-bold">{L("سبب الإلغاء (إلزامي)", "Cancellation reason (mandatory)")}</Label>
              <div className="grid gap-2">
                {CANCEL_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReasonChoice(r)}
                    className={`rounded-xl border px-3 py-2 text-start text-xs font-bold transition-colors ${
                      reasonChoice === r
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-foreground/70 hover:border-primary/40"
                    }`}
                  >
                    {L(r, REASON_EN[r] ?? r)}
                  </button>
                ))}
              </div>
            </div>
            {reasonChoice === "سبب آخر" && (
              <Textarea
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder={L("اكتب السبب بالتفصيل", "Write the reason in detail")}
                rows={3}
              />
            )}
          </div>
          <DialogFooter className="gap-2 sm:justify-start">
            <Button
              onClick={submitCancel}
              disabled={!finalReason || acting === cancelTarget?.id}
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {acting === cancelTarget?.id && <Loader2 className="me-1 h-4 w-4 animate-spin" />}
              {cancelMode === "cancel" ? L("تأكيد الإلغاء", "Confirm Cancellation") : L("تأكيد الرفض", "Confirm Rejection")}
            </Button>
            <Button variant="outline" className="rounded-full" onClick={() => setCancelTarget(null)}>
              {L("تراجع", "Go back")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const Stat = ({ icon: Icon, label, value, highlight }: { icon?: typeof CalendarDays; label: string; value: string; highlight?: boolean }) => (
  <div>
    <div className="text-[10px] uppercase tracking-wider text-foreground/50 inline-flex items-center gap-1">
      {Icon && <Icon className="h-3 w-3" />}{label}
    </div>
    <div className={`font-arabic ${highlight ? "font-semibold text-primary" : "font-medium text-foreground"}`} dir="ltr">{value}</div>
  </div>
);

const badgeFor = (s: string) => {
  if (s === "confirmed") return "border-booking-both bg-booking-both text-booking-both-foreground";
  if (s === "pending") return "border-booking-pending bg-booking-pending text-booking-pending-foreground";
  if (s === "completed") return "border-booking-both bg-booking-both text-booking-both-foreground";
  return "bg-destructive/15 text-destructive border-destructive/20";
};
