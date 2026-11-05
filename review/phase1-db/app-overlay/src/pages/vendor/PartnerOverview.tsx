import { L } from "@/i18n/bilingual";
import { manualEntries, runManualEntry } from "@/domain/availability/manualCancel";
import { db as supabaseDb } from "@/domain/client";
import { useEffect, useMemo, useState } from "react";
import { RiyalSymbol } from "@/components/tekillah/RiyalSymbol";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { availabilityService, bookingsService, reviewsService } from "@/domain";
import { PortalLayout, PortalHeader } from "@/components/tekillah/vendor/PortalLayout";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { serviceWording, isHourlyCategory } from "@/components/tekillah/vendor/serviceWording";
import { useVendorBookingFeed } from "@/hooks/useVendorBookingFeed";
import { dayState, daySections, type UnifiedBooking } from "@/domain/bookings/feed";
import { YearBookingsDialog, type YearBookingRow } from "@/components/tekillah/vendor/YearBookingsDialog";
import { PartnerPulse } from "@/components/tekillah/vendor/PartnerPulse";
import { VendorCalendar } from "@/components/tekillah/vendor/VendorCalendar";
import { ProfileCompletionCard } from "@/components/tekillah/vendor/ProfileCompletionCard";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  TrendingUp,
  Calendar as CalendarIcon,
  Plus,
  FileText,
  CreditCard,
  ShieldCheck,
  CircleDot,
} from "lucide-react";

const fmtMoney = (n: number) => Math.round(n).toLocaleString("en-US");

type YearFilter = "all" | "booked" | "pending" | "free" | "men" | "women";

const ACTIVE = ["pending", "confirmed", "completed"];

const monthLabel = (d: Date) => d.toLocaleDateString(L("ar-SA", "en-US"), { month: "short" });

const PartnerOverview = () => {
  const { vendor, loading, user } = usePartnerVendor();
  const navigate = useNavigate();
  // One shared feed (platform + manual bookings) — same data the bookings list
  // and the full-year view read, so every screen shows identical results.
  const { rows: bookings, byDate, reload } = useVendorBookingFeed(vendor?.id, "overview");
  const [rating, setRating] = useState<{ avg: number; count: number }>({ avg: 0, count: 0 });
  const [yearOpen, setYearOpen] = useState(false);
  const [yearFilter, setYearFilter] = useState<YearFilter>("all");
  // Date picked in the year view — opens the full add/edit booking manager inline.
  const [manageDate, setManageDate] = useState<string | null>(null);

  useEffect(() => {
    if (!vendor) return;
    let alive = true;
    (async () => {
      const rv = await reviewsService.listForVendor(vendor.id);
      if (!alive) return;
      const rows = (rv.data as { rating: number }[] | null) ?? [];
      setRating({
        avg: rows.length ? rows.reduce((s, r) => s + Number(r.rating || 0), 0) / rows.length : 0,
        count: rows.length,
      });
    })();
    return () => {
      alive = false;
    };
  }, [vendor]);

  // === KPIs ===
  const stats = useMemo(() => {
    const now = new Date();
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const endMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
    const monthBookings = bookings.filter(
      (b) => b.event_date >= startMonth && b.event_date <= endMonth,
    );
    const monthRevenue = monthBookings
      .filter((b) => ["confirmed", "completed"].includes(b.status))
      .reduce((s, b) => s + Number(b.total_price ?? 0), 0);
    const confirmedCount = monthBookings.filter((b) => b.status === "confirmed").length;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    // Occupancy counts distinct held days (a day booked twice is still one day).
    const heldDays = new Set(
      monthBookings.filter((b) => ACTIVE.includes(b.status)).map((b) => b.event_date),
    ).size;
    const occupancy = Math.min(100, Math.round((heldDays / daysInMonth) * 100));

    // 7-month chart data (current + previous 6)
    const chart: { month: string; v: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const start = `${y}-${m}-01`;
      const end = new Date(y, d.getMonth() + 1, 0).toISOString().slice(0, 10);
      const sum = bookings
        .filter(
          (b) =>
            b.event_date >= start &&
            b.event_date <= end &&
            ["confirmed", "completed"].includes(b.status),
        )
        .reduce((s, b) => s + Number(b.total_price ?? 0), 0);
      chart.push({ month: monthLabel(d), v: Math.round(sum / 1000) });
    }
    const mom =
      chart.length >= 2 && chart[chart.length - 2].v > 0
        ? Math.round(((chart[chart.length - 1].v - chart[chart.length - 2].v) / chart[chart.length - 2].v) * 100)
        : 0;

    return { monthRevenue, confirmedCount, occupancy, chart, mom };
  }, [bookings]);

  // Upcoming (next held dates) and pending (waiting on the partner's answer).
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = useMemo(
    () =>
      bookings
        .filter((b) => b.event_date >= today && ["pending", "confirmed"].includes(b.status))
        .sort((a, b) => a.event_date.localeCompare(b.event_date))
        .slice(0, 5),
    [bookings, today],
  );
  const pending = useMemo(
    () =>
      bookings
        .filter((b) => b.status === "pending")
        .sort((a, b) => a.event_date.localeCompare(b.event_date))
        .slice(0, 5),
    [bookings],
  );

  // === Calendar grid (current month) ===
  const calendar = useMemo(() => {
    const now = new Date();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const firstDow = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    type Cell = {
      day: number | null;
      status: "free" | "booked" | "hold";
      section: "men" | "women" | "both" | null;
      today: boolean;
    };
    const cells: Cell[] = Array(firstDow)
      .fill(null)
      .map(() => ({ day: null, status: "free", section: null, today: false }));
    for (let d = 1; d <= days; d++) {
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      // A day can hold more than one booking (men + women): the shared index
      // unions them instead of showing only the first row found.
      const list = byDate.get(dateStr);
      const st = dayState(list);
      cells.push({
        day: d,
        status: st === "booked" ? "booked" : st === "pending" ? "hold" : "free",
        section: daySections(list),
        today: d === now.getDate(),
      });
    }
    return cells;
  }, [byDate]);

  const statusStyles: Record<"booked" | "hold" | "free", string> = {
    booked: "bg-booking-both text-booking-both-foreground border-booking-both",
    hold: "bg-booking-pending text-booking-pending-foreground border-booking-pending",
    free: "bg-booking-free text-booking-free-foreground border-border",
  };

  const sectionStyles: Record<"men" | "women" | "both", string> = {
    men: "bg-booking-men text-booking-men-foreground border-booking-men",
    women: "bg-booking-women text-booking-women-foreground border-booking-women",
    both: "bg-booking-both text-booking-both-foreground border-booking-both",
  };

  // SVG chart geometry
  const maxV = Math.max(10, ...stats.chart.map((p) => p.v));
  const chartW = 520;
  const chartH = 180;
  const pad = 28;
  const xAt = (i: number) => pad + (i * (chartW - pad * 2)) / Math.max(1, stats.chart.length - 1);
  const yAt = (v: number) => chartH - pad - (v / maxV) * (chartH - pad * 2);
  const linePath = stats.chart.map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(i)} ${yAt(p.v)}`).join(" ");
  const areaPath =
    `M ${xAt(0)} ${chartH - pad} ` +
    stats.chart.map((p, i) => `L ${xAt(i)} ${yAt(p.v)}`).join(" ") +
    ` L ${xAt(stats.chart.length - 1)} ${chartH - pad} Z`;

  const quickActions = [
    { Icon: Plus, label: L("حجز يدوي وتقويم", "Manual booking & calendar"), to: "/partner/bookings" },
    { Icon: CreditCard, label: L("الباقات والعروض", "Packages & Offers"), to: "/partner/packages" },
    { Icon: FileText, label: L("التقارير والفواتير", "Reports & Invoices"), to: "/partner/reports" },
  ];

  return (
    <PortalLayout>
      <PortalHeader
        title={vendor ? L(`أهلاً ${vendor.business_name}`, `Hello, ${vendor.business_name}`) : L("النظرة العامة", "Overview")}
        subtitle={serviceWording(vendor?.category).overviewSubtitle}
        badge={L("لوحة الشريك", "Partner Dashboard")}
      />

      {loading ? (
        <div className="grid place-items-center py-24 text-muted-foreground">{L(L("جارٍ التحميل…", "Loading…"), "Loading…")}</div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-5"
        >
          <ProfileCompletionCard vendor={vendor} compact />
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label={L("عوائد الشهر", "Monthly revenue")} value={`${fmtMoney(stats.monthRevenue)} `} trend={`${stats.mom >= 0 ? "+" : ""}${stats.mom}%`} />
            <Kpi label={L("حجوزات مؤكدة", "Confirmed bookings")} value={String(stats.confirmedCount)} trend={`+${stats.confirmedCount}`} />
            <Kpi label={L("معدل الإشغال", "Occupancy Rate")} value={`${stats.occupancy}%`} trend={`${stats.occupancy}%`} />
            <Kpi
              label={L("تقييم العملاء", "Customer Reviews")}
              value={rating.count ? rating.avg.toFixed(1) : "—"}
              trend={rating.count ? L(`${rating.count} تقييم`, `${rating.count} reviews`) : L("لا تقييمات بعد", "No reviews yet")}
              soft
            />
          </div>

          {vendor && (
            <PartnerPulse
              vendorId={vendor.id}
              businessName={vendor.business_name}
              bookings={bookings}
              onManageDate={setManageDate}
            />
          )}

          <div className="grid gap-5 lg:grid-cols-5">
            {/* Revenue chart */}
            <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-primary">
                    <TrendingUp className="h-5 w-5" />
                    <h3 className="font-black">{L(L("نمو العوائد الشهرية", "Monthly Revenue Growth"), "Monthly Revenue Growth")}</h3>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{L(L("آخر 7 أشهر — بآلاف", "Last 7 Months — in thousands"), "Last 7 Months — in thousands")} <RiyalSymbol /></p>
                </div>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                  {stats.mom >= 0 ? "+" : ""}
                  {stats.mom}% MoM
                </span>
              </div>
              <div className="mt-4">
                <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-auto w-full">
                  <defs>
                    <linearGradient id="overviewArea" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0.25, 0.5, 0.75].map((g) => (
                    <line
                      key={g}
                      x1={pad}
                      x2={chartW - pad}
                      y1={pad + g * (chartH - pad * 2)}
                      y2={pad + g * (chartH - pad * 2)}
                      stroke="hsl(var(--border))"
                      strokeDasharray="3 4"
                    />
                  ))}
                  <path d={areaPath} fill="url(#overviewArea)" />
                  <path d={linePath} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  {stats.chart.map((p, i) => (
                    <circle key={i} cx={xAt(i)} cy={yAt(p.v)} r="4" fill="hsl(var(--secondary))" stroke="hsl(var(--card))" strokeWidth="2" />
                  ))}
                  {stats.chart.map((p, i) => (
                    <text key={p.month + i} x={xAt(i)} y={chartH - 6} textAnchor="middle" style={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}>
                      {p.month}
                    </text>
                  ))}
                </svg>
              </div>
            </div>

            {/* Calendar — click anywhere to open the full-year view */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setYearFilter("all");
                setYearOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  setYearFilter("all");
                  setYearOpen(true);
                }
              }}
              className="cursor-pointer rounded-2xl border border-border bg-card p-5 text-right transition-colors hover:border-primary lg:col-span-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-primary">
                  <CalendarIcon className="h-5 w-5" />
                  <h3 className="font-black">{L(L("حالة الحجوزات", "Booking status"), "Booking status")}</h3>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date().toLocaleDateString(L("ar-SA", "en-US"), { month: "long", year: "numeric" })}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-1.5" dir={L("rtl", "ltr")}>
                {[L("س", "S"), L("ح", "H"), L("ن", "N"), L("ث", "Th"), L("ر", "R"), L("خ", "Kh"), L("ج", "J")].map((d) => (
                  <div key={d} className="text-center text-[10px] font-bold text-muted-foreground">
                    {d}
                  </div>
                ))}
                {calendar.map((cell, i) =>
                  cell.day === null ? (
                    <div key={`empty-${i}`} />
                  ) : (
                    <div
                      key={i}
                      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-md border text-[11px] font-bold ${
                        cell.status === "booked" && cell.section === "both"
                          ? sectionStyles.both
                          : cell.status === "booked" && cell.section
                            ? "border-border bg-booking-free text-booking-free-foreground"
                            : statusStyles[cell.status]
                      } ${cell.today ? "ring-2 ring-primary/50 ring-offset-1 ring-offset-card" : ""}`}
                    >
                      {cell.status === "booked" && cell.section && cell.section !== "both" && (
                        <span
                          className={`absolute inset-y-0 end-0 w-1/2 ${
                            cell.section === "men" ? sectionStyles.men : sectionStyles.women
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{cell.day}</span>
                    </div>
                  ),
                )}
              </div>
              {/* Clickable legend — each chip opens the full year on that state */}
              <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-foreground/70">
                {(
                  [
                    { key: "booked", label: L("محجوز", "Booked"), dot: "bg-booking-both" },
                    { key: "pending", label: L("حجز محتمل", "Potential booking"), dot: "bg-booking-pending" },
                    { key: "free", label: L("متاح", "Available"), dot: "border border-border bg-booking-free" },
                    { key: "men", label: L("حجز قسم الرجال", "Men's section booking"), dot: "bg-booking-men" },
                    { key: "women", label: L("حجز قسم النساء", "Women's section booking"), dot: "bg-booking-women" },
                  ] as { key: YearFilter; label: string; dot: string }[]
                ).filter((c) => !isHourlyCategory(vendor?.category) || (c.key !== "men" && c.key !== "women")).map(({ key, label, dot }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setYearFilter(key);
                      setYearOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 font-bold transition-colors hover:border-primary hover:text-primary"
                  >
                    <span className={`h-3 w-3 rounded ${dot}`} />
                    {label}
                  </button>
                ))}
                <span className="ms-auto font-bold text-primary">{L(L("اعرض السنة كاملة ←", "View Full Year ←"), "View Full Year ←")}</span>
              </div>
            </div>
          </div>

          {/* Upcoming & pending bookings */}
          <div className="grid gap-5 md:grid-cols-2">
            <BookingList
              title={L("الحجوزات القادمة", "Upcoming Bookings")}
              hint={L("أقرب المناسبات المحجوزة أو المعلقة", "Upcoming Booked or Pending Events")}
              rows={upcoming}
              emptyText={L("لا توجد حجوزات قادمة.", "No upcoming bookings.")}
              onOpen={() => navigate("/partner/bookings")}
            />
            <BookingList
              title={L("طلبات بانتظار ردك", "Requests awaiting your response")}
              hint={L("أكّد أو اعتذر عن الطلبات المعلقة", "Approve or Decline Pending Requests")}
              rows={pending}
              emptyText={L("لا طلبات معلقة.", "No pending requests.")}
              onOpen={() => navigate("/partner/bookings")}
            />
          </div>

          {/* Quick actions */}
          <div className="grid gap-5 md:grid-cols-5">
            <div className="rounded-2xl border border-border bg-card p-5 md:col-span-3">
              <h3 className="font-black text-primary">{L(L("إجراءات سريعة", "Quick Actions"), "Quick Actions")}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{L(L("كل ما تحتاجه بضغطة وحدة", "Everything you need with one click"), "Everything you need with one click")}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {quickActions.map(({ Icon, label, to }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => navigate(to)}
                    className="group flex flex-col items-start gap-3 rounded-xl border border-border bg-background p-4 text-right transition-all hover:-translate-y-0.5 hover:border-primary"
                  >
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-primary-deep transition-transform group-hover:scale-110">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-sm font-bold">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground md:col-span-2">
              <div className="absolute -bottom-12 -start-12 h-40 w-40 rounded-full bg-primary-glow/40 blur-2xl" />
              <div className="relative">
                <ShieldCheck className="h-7 w-7 text-secondary" />
                <h3 className="mt-3 text-lg font-black">{L(L("صفر حجز مزدوج", "Zero double bookings"), "Zero double bookings")}</h3>
                <p className="mt-2 text-sm leading-relaxed text-primary-foreground/85">
                  {L("مزامنة لحظية للحجوزات تمنع التعارض، مع تحليلات عميقة لسلوك العملاء.", "Real-time booking synchronization prevents conflicts, with deep customer behavior analytics.")}
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs font-bold text-secondary">
                  <CircleDot className="h-3 w-3 animate-pulse" />
                  {L("متصل لحظياً", "Online now")}
                </div>
              </div>
            </div>
          </div>

          <YearBookingsDialog
            open={yearOpen}
            onOpenChange={setYearOpen}
            initialFilter={yearFilter}
            rows={bookings as YearBookingRow[]}
            category={vendor?.category}
            // Open the full add/edit booking manager inline on this exact date.
            onManageDate={(date) => {
              setYearOpen(false);
              setManageDate(date);
            }}
            // Cancelling keeps history; the DB trigger frees the held sections.
            onCancelBooking={async (row, reason) => {
              const manualId = row.id.startsWith("manual-") ? row.id.slice(7) : null;
              const { error } = manualId
                ? await (async () => {
                    // targeted cancel (keeps the other section, closures and invoice history)
                    const { data: av } = await supabaseDb.from("vendor_availability")
                      .select("vendor_id,date,status,note,men_status,women_status,booking_id").eq("id", manualId).maybeSingle();
                    // explicit: only a booking is cancelled here; several bookings -> the partner picks one
                    const bookingsOnDay = av ? manualEntries(av as never).filter((e) => e.kind === "booking") : [];
                    if (bookingsOnDay.length > 1) { setYearOpen(false); setManageDate(row.event_date); return { error: { message: L("اختر الحجز المطلوب من التقويم", "Choose the exact booking in the calendar") } }; }
                    return bookingsOnDay[0] ? runManualEntry(bookingsOnDay[0])
                              : { error: { message: "manual_booking_not_found" } };
                  })()
                : await bookingsService.cancel(row.id, reason, user?.id ?? null, "vendor");
              if (error) {
                toast.error(error.message);
                return;
              }
              toast.success(L("تم إلغاء الحجز وتحرير التاريخ", "Booking Cancelled & Date Released"));
              await reload();
            }}
          />

          {/* Full manual-booking manager for the date picked in the year view —
              same 3-step wizard as the calendar page, opened inline. */}
          <Dialog open={!!manageDate} onOpenChange={(v) => !v && setManageDate(null)}>
            <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-black text-primary">
                  {manageDate ? L(`إدارة حجز يوم ${manageDate}`, `Manage booking for ${manageDate}`) : L("إدارة الحجز", "Manage Booking")}
                </DialogTitle>
              </DialogHeader>
              {vendor && manageDate && (
                <VendorCalendar
                  key={manageDate}
                  vendorId={vendor.id}
                  vendorName={vendor.business_name}
                  vendorVatNumber={vendor.vat_number ?? null}
                  vendorCrUrl={vendor.commercial_register_url ?? null}
                  category={vendor.category}
                  initialDate={manageDate}
                />
              )}
            </DialogContent>
          </Dialog>
        </motion.div>
      )}
    </PortalLayout>
  );
};

const Kpi = ({ label, value, trend, soft = false }: { label: string; value: string; trend: string; soft?: boolean }) => (
  <div className="rounded-2xl border border-border bg-card p-4">
    <div className="text-xs font-bold text-muted-foreground">{label}</div>
    <div className="mt-1.5 text-xl font-black text-primary md:text-2xl">{value}</div>
    <div
      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
        soft ? "bg-secondary text-primary-deep" : "bg-primary/10 text-primary"
      }`}
    >
      {trend}
    </div>
  </div>
);

const STATUS_LABEL: Record<string, string> = {
  pending: L("بانتظار التأكيد", "Pending Confirmation"),
  confirmed: L("مؤكد", "Confirmed"),
  completed: L("مكتمل", "Completed"),
};

const BookingList = ({
  title,
  hint,
  rows,
  emptyText,
  onOpen,
}: {
  title: string;
  hint: string;
  rows: UnifiedBooking[];
  emptyText: string;
  onOpen: () => void;
}) => (
  <div className="rounded-2xl border border-border bg-card p-5">
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="font-black text-primary">{title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary transition-colors hover:bg-primary/20"
      >
        {L("عرض الكل", "View All")}
      </button>
    </div>
    {rows.length === 0 ? (
      <p className="mt-5 text-sm text-muted-foreground">{emptyText}</p>
    ) : (
      <ul className="mt-4 space-y-2">
        {rows.map((b) => (
          <li
            key={b.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
          >
            <span className="text-sm font-bold text-foreground">{b.event_date}</span>
            <span className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-secondary px-2 py-0.5 font-bold text-primary-deep">
                {STATUS_LABEL[b.status] ?? b.status}
              </span>
              <span className="font-bold text-primary">
                {fmtMoney(Number(b.total_price ?? 0))} <RiyalSymbol />
              </span>
            </span>
          </li>
        ))}
      </ul>
    )}
  </div>
);


export default PartnerOverview;
