import { useEffect, useMemo, useState } from "react";
import { RiyalSymbol } from "@/components/tekillah/RiyalSymbol";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { availabilityService, bookingsService, reviewsService } from "@/domain";
import { PortalLayout, PortalHeader } from "@/components/tekillah/vendor/PortalLayout";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { YearBookingsDialog, type YearBookingRow } from "@/components/tekillah/vendor/YearBookingsDialog";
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

type BookingLite = {
  id: string;
  event_date: string;
  total_price: number | null;
  status: string;
  booking_section?: "men" | "women" | "both" | null;
};

type AvailabilityLite = {
  id: string;
  date: string;
  status: string;
  note: string | null;
  booking_id: string | null;
};

type YearFilter = "all" | "booked" | "pending" | "free" | "men" | "women";

/** Manual calendar bookings keep their details as JSON in the note field. */
const parseManualMeta = (note: string | null) => {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note) as { kind?: string; amount?: number; section?: "men" | "women" | "both" };
    return parsed?.kind === "manual" ? parsed : null;
  } catch {
    return null;
  }
};

const ACTIVE = ["pending", "confirmed", "completed"];

const monthLabel = (d: Date) => d.toLocaleDateString("ar-SA", { month: "short" });

const PartnerOverview = () => {
  const { vendor, loading, user } = usePartnerVendor();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<BookingLite[]>([]);
  const [rating, setRating] = useState<{ avg: number; count: number }>({ avg: 0, count: 0 });
  const [yearOpen, setYearOpen] = useState(false);
  const [yearFilter, setYearFilter] = useState<YearFilter>("all");

  // Every read below is scoped to this partner's own vendor id, and RLS keeps
  // that scoping authoritative on the server.
  const loadBookings = async (vendorId: string) => {
    const [bk, av] = await Promise.all([
      bookingsService.listForVendorOverview(vendorId),
      availabilityService.listForVendor(vendorId),
    ]);
    const platform = (bk.data as BookingLite[] | null) ?? [];
    // Manual calendar bookings live in vendor_availability, so the full-year
    // view merges them in to show every booking the partner has.
    const manual = ((av.data as AvailabilityLite[] | null) ?? [])
      .filter((r) => !r.booking_id && r.status !== "blocked")
      .map((r) => {
        const meta = parseManualMeta(r.note);
        return {
          id: `manual-${r.id}`,
          event_date: r.date,
          total_price: Number(meta?.amount ?? 0) || null,
          status: r.status === "pending" ? "pending" : "confirmed",
          booking_section: meta?.section ?? "both",
        } satisfies BookingLite;
      });
    return [...platform, ...manual].sort((a, b) => a.event_date.localeCompare(b.event_date));
  };

  useEffect(() => {
    if (!vendor) return;
    let alive = true;
    (async () => {
      const [merged, rv] = await Promise.all([
        loadBookings(vendor.id),
        reviewsService.listForVendor(vendor.id),
      ]);
      if (!alive) return;
      setBookings(merged);
      const rows = (rv.data as { rating: number }[] | null) ?? [];
      setRating({
        avg: rows.length ? rows.reduce((s, r) => s + Number(r.rating || 0), 0) / rows.length : 0,
        count: rows.length,
      });
    })();
    const unsubscribe = bookingsService.subscribeVendorBookings(vendor.id, async () => {
      const merged = await loadBookings(vendor.id);
      if (alive) setBookings(merged);
    });
    const availChannel = availabilityService.subscribeToVendorAvailability(
      `overview-avail-${vendor.id}`,
      vendor.id,
      async () => {
        const merged = await loadBookings(vendor.id);
        if (alive) setBookings(merged);
      },
    );
    return () => {
      alive = false;
      unsubscribe();
      availabilityService.unsubscribe(availChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const b = bookings.find((bk) => bk.event_date === dateStr);
      let status: Cell["status"] = "free";
      if (b?.status === "confirmed" || b?.status === "completed") status = "booked";
      else if (b?.status === "pending") status = "hold";
      cells.push({ day: d, status, section: b?.booking_section ?? null, today: d === now.getDate() });
    }
    return cells;
  }, [bookings]);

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
    { Icon: Plus, label: "حجز يدوي وتقويم", to: "/partner/bookings" },
    { Icon: CreditCard, label: "الباقات والعروض", to: "/partner/bookings" },
    { Icon: FileText, label: "التقارير والفواتير", to: "/partner/reports" },
  ];

  return (
    <PortalLayout>
      <PortalHeader
        title={vendor ? `أهلاً ${vendor.business_name}` : "النظرة العامة"}
        subtitle="نظرة لحظية على أداء قاعتك — العوائد، الحجوزات، والتقويم"
        badge="لوحة الشريك"
      />

      {loading ? (
        <div className="grid place-items-center py-24 text-muted-foreground">جارٍ التحميل…</div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-5"
        >
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="عوائد الشهر" value={`${fmtMoney(stats.monthRevenue)} `} trend={`${stats.mom >= 0 ? "+" : ""}${stats.mom}%`} />
            <Kpi label="حجوزات مؤكدة" value={String(stats.confirmedCount)} trend={`+${stats.confirmedCount}`} />
            <Kpi label="معدل الإشغال" value={`${stats.occupancy}%`} trend={`${stats.occupancy}%`} />
            <Kpi
              label="تقييم العملاء"
              value={rating.count ? rating.avg.toFixed(1) : "—"}
              trend={rating.count ? `${rating.count} تقييم` : "لا تقييمات بعد"}
              soft
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-5">
            {/* Revenue chart */}
            <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-primary">
                    <TrendingUp className="h-5 w-5" />
                    <h3 className="font-black">نمو العوائد الشهرية</h3>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">آخر 7 أشهر — بآلاف <RiyalSymbol /></p>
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
                  <h3 className="font-black">حالة الحجوزات</h3>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date().toLocaleDateString("ar-SA", { month: "long", year: "numeric" })}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-1.5" dir="rtl">
                {["س", "ح", "ن", "ث", "ر", "خ", "ج"].map((d) => (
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
                    { key: "booked", label: "محجوز", dot: "bg-booking-both" },
                    { key: "pending", label: "حجز محتمل", dot: "bg-booking-pending" },
                    { key: "free", label: "متاح", dot: "border border-border bg-booking-free" },
                    { key: "men", label: "حجز قسم الرجال", dot: "bg-booking-men" },
                    { key: "women", label: "حجز قسم النساء", dot: "bg-booking-women" },
                  ] as { key: YearFilter; label: string; dot: string }[]
                ).map(({ key, label, dot }) => (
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
                <span className="ms-auto font-bold text-primary">اعرض السنة كاملة ←</span>
              </div>
            </div>
          </div>

          {/* Upcoming & pending bookings */}
          <div className="grid gap-5 md:grid-cols-2">
            <BookingList
              title="الحجوزات القادمة"
              hint="أقرب المناسبات المحجوزة أو المعلقة"
              rows={upcoming}
              emptyText="لا توجد حجوزات قادمة."
              onOpen={() => navigate("/partner/bookings")}
            />
            <BookingList
              title="طلبات بانتظار ردك"
              hint="أكّد أو اعتذر عن الطلبات المعلقة"
              rows={pending}
              emptyText="لا طلبات معلقة."
              onOpen={() => navigate("/partner/bookings")}
            />
          </div>

          {/* Quick actions */}
          <div className="grid gap-5 md:grid-cols-5">
            <div className="rounded-2xl border border-border bg-card p-5 md:col-span-3">
              <h3 className="font-black text-primary">إجراءات سريعة</h3>
              <p className="mt-1 text-xs text-muted-foreground">كل ما تحتاجه بضغطة وحدة</p>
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
                <h3 className="mt-3 text-lg font-black">صفر حجز مزدوج</h3>
                <p className="mt-2 text-sm leading-relaxed text-primary-foreground/85">
                  مزامنة لحظية للحجوزات تمنع التعارض، مع تحليلات عميقة لسلوك العملاء.
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs font-bold text-secondary">
                  <CircleDot className="h-3 w-3 animate-pulse" />
                  متصل لحظياً
                </div>
              </div>
            </div>
          </div>

          <YearBookingsDialog
            open={yearOpen}
            onOpenChange={setYearOpen}
            initialFilter={yearFilter}
            rows={bookings as YearBookingRow[]}
            // Manage the day inside the partner calendar (add / edit a manual booking).
            onManageDate={(date) => {
              setYearOpen(false);
              navigate(`/partner/bookings?date=${date}`);
            }}
            // Cancelling keeps history; the DB trigger frees the held sections.
            onCancelBooking={async (row, reason) => {
              const manualId = row.id.startsWith("manual-") ? row.id.slice(7) : null;
              const { error } = manualId
                ? await availabilityService.deleteAvailabilityById(manualId)
                : await bookingsService.cancel(row.id, reason, user?.id ?? null, "vendor");
              if (error) {
                toast.error(error.message);
                return;
              }
              toast.success("تم إلغاء الحجز وتحرير التاريخ");
              if (vendor) setBookings(await loadBookings(vendor.id));
            }}
          />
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
  pending: "بانتظار التأكيد",
  confirmed: "مؤكد",
  completed: "مكتمل",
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
  rows: BookingLite[];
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
        عرض الكل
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
