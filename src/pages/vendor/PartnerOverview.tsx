import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { RiyalSymbol } from "@/components/tekillah/RiyalSymbol";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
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
import { PortalSkeleton, StatusChip } from "@/components/tekillah/vendor/portal/parts";
import { BookingCancelDialog, SECTION_LABEL } from "@/components/tekillah/vendor/BookingCancelDialog";
import { useTranslation } from "react-i18next";
import { bookingTone } from "@/components/tekillah/vendor/portal/tones";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  TrendingUp,
  Calendar as CalendarIcon,
  Plus,
  FileText,
  CreditCard,
  ShieldCheck,
  CircleDot,
  Clock,
  CalendarCheck,
  Wallet,
  Star,
  Check,
  X,
  CalendarDays,
  ChevronLeft,
  type LucideIcon,
} from "lucide-react";

const fmtMoney = (n: number) => Math.round(n).toLocaleString("en-US");

type YearFilter = "all" | "booked" | "pending" | "free" | "men" | "women";

const ACTIVE = ["pending", "confirmed", "completed"];

/** Gregorian words with English digits, in the language on screen. */
const dateWords = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(L("ar-SA-u-ca-gregory-nu-latn", "en-US"), options).format(new Date(`${iso}T00:00:00`));
const dayWord = (n: number) => L(n >= 3 && n <= 10 ? "أيام" : "يوم", n === 1 ? "day" : "days");

const monthLabel = (d: Date) => d.toLocaleDateString(L("ar-SA", "en-US"), { month: "short" });

const PartnerOverview = () => {
  const { vendor, loading, user } = usePartnerVendor();
  const navigate = useNavigate();
  const { t } = useTranslation();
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

  const pendingCount = useMemo(() => bookings.filter((b) => b.status === "pending").length, [bookings]);
  // The nearest confirmed booking from today on: the wine card at the top.
  const next = useMemo(
    () =>
      bookings
        .filter((b) => b.event_date >= today && b.status === "confirmed")
        .sort((a, b) => a.event_date.localeCompare(b.event_date))[0] ?? null,
    [bookings, today],
  );
  const daysLeft = next ? Math.round((Date.parse(next.event_date) - Date.parse(today)) / 86_400_000) : 0;
  const dayLink = (date: string) => `/partner/bookings?tab=calendar&date=${date}`;

  // Accept and decline: the same calls and messages as the bookings list.
  const [acting, setActing] = useState<string | null>(null);
  const [declineTarget, setDeclineTarget] = useState<UnifiedBooking | null>(null);
  const accept = async (id: string) => {
    setActing(id);
    const { error } = await bookingsService.setStatus(id, "confirmed");
    setActing(null);
    if (error) {
      toast.error(userMessage(error));
      void reload();
      return;
    }
    toast.success(t("vendor.bookings.confirmed"));
    void reload();
  };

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
        title={L("النظرة العامة", "Overview")}
        subtitle={serviceWording(vendor?.category).overviewSubtitle}
        badge={vendor ? L(`أهلاً ${vendor.business_name}`, `Hello, ${vendor.business_name}`) : L("لوحة الشريك", "Partner Dashboard")}
      />

      {loading ? (
        <PortalSkeleton kind="overview" />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-5"
        >
          <ProfileCompletionCard vendor={vendor} compact />
          {/* Next confirmed booking and the four figures */}
          <div className="tkpp-hero">
            <div className="tkpp-card tkpp-next">
              <i className="mark" aria-hidden />
              <p className="k">{L("أقرب حجز مؤكد", "Next confirmed booking")}</p>
              {next ? (
                <>
                  <div className="row">
                    <div>
                      <span className="big">{daysLeft}</span>
                      <span>{dayWord(daysLeft)}</span>
                    </div>
                    <dl>
                      <dt>{L("التاريخ", "Date")}</dt>
                      <dd>{dateWords(next.event_date, { weekday: "long", day: "numeric", month: "long" })}</dd>
                      <dt>{L("الباقة", "Package")}</dt>
                      <dd>{next.package_label ?? "—"}</dd>
                      {next.booking_section && (
                        <>
                          <dt>{L("القسم", "Section")}</dt>
                          <dd>{SECTION_LABEL[next.booking_section] ?? next.booking_section}</dd>
                        </>
                      )}
                      {next.guest_count != null && (
                        <>
                          <dt>{t("vendor.bookings.guests")}</dt>
                          <dd dir="ltr">{fmtMoney(Number(next.guest_count))}</dd>
                        </>
                      )}
                    </dl>
                  </div>
                  <div className="btns">
                    <Link to={dayLink(next.event_date)} className="tkpp-btn">
                      {L("افتح الحجز", "Open booking")}
                      <ChevronLeft className="flip" />
                    </Link>
                    {next.source !== "manual" && (
                      <Link to="/partner/checklists" className="tkpp-btn gh">
                        {L("قوائم التجهيز", "Checklists")}
                      </Link>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="none">{L("لا توجد حجوزات قادمة.", "No upcoming bookings.")}</p>
                  <div className="btns">
                    <Link to={dayLink(today)} className="tkpp-btn">
                      {L("حجز يدوي سريع", "Quick Manual Booking")}
                    </Link>
                  </div>
                </>
              )}
            </div>

            <div className="tkpp-kpis">
              <Kpi Icon={Clock} label={L("طلبات بانتظار ردك", "Requests awaiting your response")} value={String(pendingCount)} alert />
              <Kpi Icon={CalendarCheck} label={L("حجوزات مؤكدة", "Confirmed bookings")} value={String(stats.confirmedCount)} note={`${L("معدل الإشغال", "Occupancy Rate")} ${stats.occupancy}%`} />
              <Kpi
                Icon={Wallet}
                label={L("عوائد الشهر", "Monthly revenue")}
                value={<>{fmtMoney(stats.monthRevenue)} <RiyalSymbol /></>}
                note={<span dir="ltr">{`${stats.mom >= 0 ? "+" : ""}${stats.mom}% MoM`}</span>}
              />
              <Kpi
                Icon={Star}
                label={L("تقييم العملاء", "Customer Reviews")}
                value={rating.count ? rating.avg.toFixed(1) : "—"}
                note={rating.count ? L(`${rating.count} تقييم`, `${rating.count} reviews`) : L("لا تقييمات بعد", "No reviews yet")}
              />
            </div>
          </div>

          <div className="tkpp-main2">
            {/* Requests waiting for the partner's answer */}
            <div className="tkpp-card">
              <div className="tkpp-ch">
                <h3>
                  {L("يحتاج ردك", "Needs your reply")}
                  {pendingCount > 0 && <StatusChip tone="pending">{pendingCount}</StatusChip>}
                </h3>
                <Link to="/partner/bookings" className="tkpp-link">
                  {L("عرض الكل", "View All")}
                </Link>
              </div>
              {pending.length === 0 ? (
                <p className="tkpp-s tkpp-quiet">{L("لا طلبات معلقة.", "No pending requests.")}</p>
              ) : (
                pending.map((b) => (
                  <div key={b.id} className="tkpp-req">
                    <div className="tkpp-date">
                      <b>{dateWords(b.event_date, { day: "numeric" })}</b>
                      <span>{dateWords(b.event_date, { month: "long" })}</span>
                    </div>
                    <div>
                      <h4>
                        {[b.package_label, b.booking_section ? SECTION_LABEL[b.booking_section] : null].filter(Boolean).join(" · ") || "—"}
                        <StatusChip tone="pending">{STATUS_LABEL.pending}</StatusChip>
                      </h4>
                      <p>
                        {dateWords(b.event_date, { weekday: "long" })}
                        {b.guest_count != null && <> · {t("vendor.bookings.guests")} <span dir="ltr">{fmtMoney(Number(b.guest_count))}</span></>}
                        {" · "}
                        <span className="amt">{fmtMoney(Number(b.total_price ?? 0))} <RiyalSymbol /></span>
                      </p>
                    </div>
                    <div className="a">
                      {b.source === "manual" ? (
                        <Link to={dayLink(b.event_date)} className="tkpp-btn gh sm">
                          <CalendarDays /> {L("إدارة اليوم في التقويم", "Manage day in calendar")}
                        </Link>
                      ) : (
                        <>
                          <button type="button" className="tkpp-btn gh sm" onClick={() => setDeclineTarget(b)} disabled={acting === b.id}>
                            <X /> {t("vendor.bookings.reject")}
                          </button>
                          <button type="button" className="tkpp-btn sm" onClick={() => accept(b.id)} disabled={acting === b.id}>
                            <Check /> {t("vendor.bookings.accept")}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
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
              className="tkpp-card tkpp-cal"
            >
              <div className="tkpp-ch">
                <div>
                  <h3><CalendarIcon />{L(L("حالة الحجوزات", "Booking status"), "Booking status")}</h3>
                </div>
                <span className="tkpp-s">
                  {new Date().toLocaleDateString(L("ar-SA-u-ca-gregory-nu-latn", "en-US"), { month: "long", year: "numeric" })}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-1.5" dir={L("rtl", "ltr")}>
                {[L("ح", "Su"), L("ن", "Mo"), L("ث", "Tu"), L("ر", "We"), L("خ", "Th"), L("ج", "Fr"), L("س", "Sa")].map((d) => (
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
                      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-[12px] border text-[13px] font-bold ${
                        cell.status === "booked" && cell.section === "both"
                          ? sectionStyles.both
                          : cell.status === "booked" && cell.section
                            ? "border-border bg-booking-free text-booking-free-foreground"
                            : statusStyles[cell.status]
                      } ${cell.today ? "tkpp-today" : ""}`}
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
              <div className="tkpp-leg">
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
                  >
                    <span className={dot} />
                    {label}
                  </button>
                ))}
                <span className="today"><span />{L("اليوم", "Today")}</span>
                <b>{L(L("اعرض السنة كاملة ←", "View Full Year ←"), "View Full Year ←")}</b>
              </div>
            </div>
          </div>

          {vendor && (
            <PartnerPulse
              vendorId={vendor.id}
              businessName={vendor.business_name}
              bookings={bookings}
              onManageDate={setManageDate}
            />
          )}

          <div className="tkpp-main2">
            {/* Revenue chart */}
            <div className="tkpp-card">
              <div className="tkpp-ch">
                <div>
                  <div>
                    <h3><TrendingUp />{L(L("نمو العوائد الشهرية", "Monthly Revenue Growth"), "Monthly Revenue Growth")}</h3>
                  </div>
                  <p className="tkpp-s">{L(L("آخر 7 أشهر — بآلاف", "Last 7 Months — in thousands"), "Last 7 Months — in thousands")} <RiyalSymbol /></p>
                </div>
                <StatusChip>
                  {stats.mom >= 0 ? "+" : ""}
                  {stats.mom}% MoM
                </StatusChip>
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
                    <text key={p.month + i} x={xAt(i)} y={chartH - 6} textAnchor="middle" style={{ fontSize: 11, fill: "currentColor" }}>
                      {p.month}
                    </text>
                  ))}
                </svg>
              </div>
            </div>

            <BookingList
              title={L("الحجوزات القادمة", "Upcoming Bookings")}
              hint={L("أقرب المناسبات المحجوزة أو المعلقة", "Upcoming Booked or Pending Events")}
              rows={upcoming}
              emptyText={L("لا توجد حجوزات قادمة.", "No upcoming bookings.")}
              onOpen={() => navigate("/partner/bookings")}
            />
          </div>

          {/* Quick actions */}
          <div className="grid gap-5 md:grid-cols-5">
            <div className="tkpp-card md:col-span-3">
              <h3>{L(L("إجراءات سريعة", "Quick Actions"), "Quick Actions")}</h3>
              <p className="tkpp-s">{L(L("كل ما تحتاجه بضغطة وحدة", "Everything you need with one click"), "Everything you need with one click")}</p>
              <div className="tkpp-qa">
                {quickActions.map(({ Icon, label, to }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => navigate(to)}
                  >
                    <i aria-hidden>
                      <Icon />
                    </i>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tkpp-card ink md:col-span-2">
              <div>
                <ShieldCheck className="h-7 w-7" />
                <h3 className="mt-3">{L(L("صفر حجز مزدوج", "Zero double bookings"), "Zero double bookings")}</h3>
                <p className="mt-2 text-sm leading-relaxed opacity-90">
                  {L("مزامنة لحظية للحجوزات تمنع التعارض، مع تحليلات عميقة لسلوك العملاء.", "Real-time booking synchronization prevents conflicts, with deep customer behavior analytics.")}
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs font-bold">
                  <CircleDot className="h-3 w-3" />
                  {L("متصل لحظياً", "Online now")}
                </div>
              </div>
            </div>
          </div>

          <BookingCancelDialog
            target={declineTarget}
            mode="reject"
            onClose={() => setDeclineTarget(null)}
            onDone={() => {
              setDeclineTarget(null);
              void reload();
            }}
          />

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
                ? await availabilityService.deleteAvailabilityById(manualId)
                : await bookingsService.cancel(row.id, reason, user?.id ?? null, "vendor");
              if (error) {
                toast.error(userMessage(error));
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

const Kpi = ({ Icon, label, value, note, alert }: { Icon: LucideIcon; label: string; value: ReactNode; note?: ReactNode; alert?: boolean }) => (
  <div className={`tkpp-card tkpp-kpi${alert ? " alert" : ""}`}>
    <span className="l"><Icon />{label}</span>
    <b className="v">{value}</b>
    {note && <small>{note}</small>}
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
  <div className="tkpp-card">
    <div className="tkpp-ch">
      <div>
        <h3>{title}</h3>
        <p className="tkpp-s">{hint}</p>
      </div>
      <button type="button" onClick={onOpen} className="tkpp-link">
        {L("عرض الكل", "View All")}
      </button>
    </div>
    {rows.length === 0 ? (
      <p className="tkpp-s" style={{ marginTop: 14 }}>{emptyText}</p>
    ) : (
      <ul className="tkpp-rows">
        {rows.map((b) => (
          <li key={b.id}>
            <b>{b.event_date}</b>
            <span>
              <StatusChip tone={bookingTone(b.status)}>{STATUS_LABEL[b.status] ?? b.status}</StatusChip>
              <span className="amt">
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
