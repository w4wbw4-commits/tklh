import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RiyalSymbol } from "@/components/tekillah/RiyalSymbol";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { fmtMoney, fmtHijriLong, fmtDate } from "@/i18n/format";
import {
  dayIndex,
  dayState as sharedDayState,
  daySections as sharedDaySections,
  dayHalves,
  daySlots,
  dayFreeWindows,
  yearStats,
  type DayState,
  type UnifiedBooking,
} from "@/domain/bookings/feed";
import { isHourlyCategory } from "./serviceWording";

/** Rows come from the shared vendor booking feed. */
export type YearBookingRow = UnifiedBooking;

type Filter = "all" | "booked" | "pending" | "free" | "men" | "women" | "partial";

const SECTION_LABEL: Record<string, string> = {
  both: "رجال & نساء",
  men: "قسم الرجال",
  women: "قسم النساء",
};

const SECTION_SHORT: Record<string, string> = { both: "ر+ن", men: "ر", women: "ن" };

const MONTHS_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

const DOW = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const todayIso = () => {
  const today = new Date();
  return iso(today.getFullYear(), today.getMonth(), today.getDate());
};

const ACTIVE_BOOKED = ["confirmed", "completed"];

export const YearBookingsDialog = ({
  open,
  onOpenChange,
  rows,
  initialYear,
  initialFilter = "all",
  onManageDate,
  onCancelBooking,
  category,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  rows: YearBookingRow[];
  initialYear?: number;
  /** Preselected filter — the overview legend opens straight into one state. */
  initialFilter?: Filter;
  /** Open the day manager (add / edit a booking on this exact date). */
  onManageDate?: (date: string) => void;
  /** Cancel an existing booking — a reason is mandatory and collected here. */
  onCancelBooking?: (row: YearBookingRow, reason: string) => Promise<void> | void;
  /** Line of business — hourly trades get time windows instead of sections. */
  category?: string | null;
}) => {
  const hourly = isHourlyCategory(category);
  const [year, setYear] = useState(initialYear ?? new Date().getFullYear());
  const [calendar, setCalendar] = useState<"greg" | "hijri">("greg");
  const [filter, setFilter] = useState<Filter>(initialFilter);

  // Opening from a legend chip lands directly on that filter.
  useEffect(() => {
    if (open) {
      setFilter(initialFilter);
      setPickedDate(null);
    }
  }, [open, initialFilter]);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<YearBookingRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);

  // Bookings of this year grouped per day by the shared index (cancelled and
  // rejected bookings never hold a day).
  const byDate = useMemo(
    () => dayIndex(rows.filter((r) => r.event_date.startsWith(String(year)))),
    [rows, year],
  );

  const dayState = (date: string): DayState => sharedDayState(byDate.get(date));
  const daySections = (date: string) => sharedDaySections(byDate.get(date));
  const stats = useMemo(() => yearStats(rows, year), [rows, year]);

  const matchesFilter = (date: string) => {
    if (filter === "all") return true;
    const st = dayState(date);
    if (filter === "free") return st === "free";
    if (filter === "partial")
      return st !== "free" && dayFreeWindows(byDate.get(date)).length > 0;
    if (filter === "booked")
      return hourly
        ? st === "booked" && dayFreeWindows(byDate.get(date)).length === 0
        : st === "booked";
    if (filter === "pending") return st === "pending";
    const sec = daySections(date);
    if (filter === "men") return sec === "men" || sec === "both";
    if (filter === "women") return sec === "women" || sec === "both";
    return true;
  };

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, m) => {
        const days = new Date(year, m + 1, 0).getDate();
        const firstDow = new Date(year, m, 1).getDay();
        return { m, days, firstDow };
      }),
    [year],
  );

  // Results list — either the picked day, or every day matching the filter.
  const results = useMemo(() => {
    if (pickedDate) {
      return [{ date: pickedDate, rows: byDate.get(pickedDate) ?? [] }];
    }
    if (filter === "free") {
      const out: { date: string; rows: YearBookingRow[] }[] = [];
      for (const { m, days } of months) {
        for (let d = 1; d <= days; d++) {
          const date = iso(year, m, d);
          if (!byDate.has(date)) out.push({ date, rows: [] });
        }
      }
      return out.slice(0, 200);
    }
    return [...byDate.entries()]
      .filter(([date]) => matchesFilter(date))
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, r]) => ({ date, rows: r }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byDate, filter, pickedDate, months, year]);

  const label = (date: string) =>
    calendar === "hijri" ? fmtHijriLong(date) : fmtDate(date);

  const stateStyle: Record<DayState, string> = {
    booked: "bg-booking-both text-booking-both-foreground border-booking-both",
    pending: "bg-booking-pending text-booking-pending-foreground border-booking-pending",
    free: "bg-booking-free text-booking-free-foreground border-border hover:border-primary",
  };

  const sectionStyle: Record<"men" | "women" | "both", string> = {
    men: "bg-booking-men text-booking-men-foreground border-booking-men",
    women: "bg-booking-women text-booking-women-foreground border-booking-women",
    both: "bg-booking-both text-booking-both-foreground border-booking-both",
  };

  const filterStyle: Record<Filter, string> = {
    all: "border-primary bg-primary text-primary-foreground",
    booked: "border-booking-both bg-booking-both text-booking-both-foreground",
    pending: "border-booking-pending bg-booking-pending text-booking-pending-foreground",
    free: "border-border bg-booking-free text-booking-free-foreground",
    partial: "border-primary bg-primary/25 text-foreground",
    men: "border-booking-men bg-booking-men text-booking-men-foreground",
    women: "border-booking-women bg-booking-women text-booking-women-foreground",
  };

  const filters: { key: Filter; label: string }[] = hourly
    ? [
        { key: "all", label: "كل المواعيد" },
        { key: "booked", label: "أيام ممتلئة" },
        { key: "partial", label: "أيام بها فترات متاحة" },
        { key: "pending", label: "بانتظار التأكيد" },
        { key: "free", label: "أيام شاغرة" },
      ]
    : [
        { key: "all", label: "كل الحجوزات" },
        { key: "booked", label: "محجوز" },
        { key: "pending", label: "حجز محتمل" },
        { key: "free", label: "متاح" },
        { key: "men", label: "حجز قسم الرجال" },
        { key: "women", label: "حجز قسم النساء" },
      ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[96vh] w-[98vw] max-w-[98vw] gap-2 overflow-y-auto p-3"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-primary">
            <CalendarDays className="h-5 w-5" />
            {hourly ? "حالة المواعيد — السنة كاملة" : "حالة الحجوزات — السنة كاملة"}
          </DialogTitle>
        </DialogHeader>

        {/* Year + calendar system */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-background hover:border-primary"
              aria-label="السنة السابقة"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="min-w-[4.5rem] text-center text-lg font-black text-primary">{year}</span>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-background hover:border-primary"
              aria-label="السنة التالية"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
            {([
              { k: "greg", l: "ميلادي" },
              { k: "hijri", l: "هجري" },
            ] as const).map(({ k, l }) => (
              <button
                key={k}
                type="button"
                onClick={() => setCalendar(k)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  calendar === k ? "bg-primary text-primary-foreground" : "text-foreground/70"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Filters (clickable legend) */}
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setFilter(f.key);
                setPickedDate(null);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                filter === f.key && !pickedDate
                  ? filterStyle[f.key]
                  : "border-border bg-background text-foreground/70 hover:border-primary"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Lifecycle counters */}
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {[
            { l: "إجمالي المحجوز", v: stats.total },
            { l: "قادمة", v: stats.upcoming },
            { l: "مكتملة", v: stats.completed },
            { l: "محتملة", v: stats.pending },
            { l: "ملغاة", v: stats.cancelled },
            { l: "نسبة الإشغال", v: `${stats.occupancy}%` },
          ].map((s) => (
            <div key={s.l} className="rounded-lg border border-border bg-card px-2 py-1.5 text-center">
              <div className="text-base font-black text-primary">{s.v}</div>
              <div className="text-[10px] font-bold text-muted-foreground">{s.l}</div>
            </div>
          ))}
        </div>

        {/* Color key */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-foreground/80">
          {(hourly
            ? [
                { c: "bg-booking-both", l: "يوم ممتلئ" },
                { c: "bg-primary/25 ring-1 ring-inset ring-primary", l: "يوجد موعد + فترات متاحة" },
                { c: "bg-booking-pending", l: "بانتظار التأكيد" },
                { c: "bg-booking-free border border-border", l: "يوم شاغر" },
              ]
            : [
                { c: "bg-booking-men", l: "رجال" },
                { c: "bg-booking-women", l: "نساء" },
                { c: "bg-booking-both", l: "القسمان" },
                { c: "bg-booking-pending", l: "محتمل" },
                { c: "bg-booking-free border border-border", l: "متاح" },
              ]
          ).map((k) => (
            <span key={k.l} className="flex items-center gap-1">
              <span className={`h-3 w-3 rounded-sm ${k.c}`} /> {k.l}
            </span>
          ))}
          {hourly ? (
            <span className="text-foreground/60">اضغط أي يوم لعرض مواعيده والفترات المتاحة فيه.</span>
          ) : (
            <span className="flex items-center gap-1">
              <span className="flex h-3 w-3 overflow-hidden rounded-sm">
                <span className="w-1/2 bg-booking-men" /><span className="w-1/2 bg-booking-free" />
              </span>
              نصف المربع = قسم واحد
            </span>
          )}
        </div>

        {/* 12-month grid */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {months.map(({ m, days, firstDow }) => (
            <div key={m} className="rounded-lg border border-border bg-card p-1.5">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="text-xs font-black text-primary">{MONTHS_AR[m]}</span>
                {calendar === "hijri" && (
                  <span className="truncate text-[8px] text-muted-foreground">
                    {fmtHijriLong(iso(year, m, 15))}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {DOW.map((d) => (
                  <div key={d} className="text-center text-[7px] font-bold text-muted-foreground">
                    {d.slice(0, 1)}
                  </div>
                ))}
                {Array.from({ length: firstDow }, (_, i) => <div key={`e${i}`} />)}
                {Array.from({ length: days }, (_, i) => {
                  const d = i + 1;
                  const date = iso(year, m, d);
                  const sec = daySections(date);
                  const h = dayHalves(byDate.get(date));
                  const dimmed = !matchesFilter(date);
                  const free = h.men === "free" && h.women === "free";

                  if (hourly) {
                    // Hourly trades: a day is free, partly booked, or full —
                    // never split into men/women halves.
                    const slots = daySlots(byDate.get(date));
                    const freeWins = dayFreeWindows(byDate.get(date));
                    const st = dayState(date);
                    const cls =
                      slots.length === 0 && st === "free"
                        ? "border-border bg-booking-free text-booking-free-foreground hover:border-primary"
                        : st === "pending"
                          ? "border-booking-pending bg-booking-pending text-booking-pending-foreground"
                          : freeWins.length > 0
                            ? "border-primary bg-primary/25 text-foreground"
                            : "border-booking-both bg-booking-both text-booking-both-foreground";
                    const times = slots
                      .map((s) => `${s.from}${s.to ? `–${s.to}` : ""}`)
                      .join(" · ");
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setPickedDate(pickedDate === date ? null : date)}
                        title={`${label(date)}${times ? ` · ${times}` : " · شاغر"}`}
                        className={`relative flex h-4 min-w-0 items-center justify-center rounded-sm border text-[8px] font-bold transition-all ${cls} ${
                          dimmed ? "opacity-25" : ""
                        } ${pickedDate === date ? "ring-2 ring-[hsl(var(--gold))]" : ""}`}
                      >
                        <span className="relative z-10">{d}</span>
                      </button>
                    );
                  }

                  const halfCls = (side: "men" | "women") =>
                    h[side] === "pending"
                      ? "bg-booking-pending"
                      : h[side] === "booked"
                        ? side === "men" ? "bg-booking-men" : "bg-booking-women"
                        : "bg-booking-free";
                  const textCls = h.whole
                    ? "text-booking-both-foreground"
                    : free
                      ? "text-booking-free-foreground"
                      : "text-booking-men-foreground";
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPickedDate(pickedDate === date ? null : date)}
                      title={`${label(date)}${sec ? ` · ${SECTION_LABEL[sec]}` : ""}`}
                      className={`relative flex h-4 min-w-0 items-center justify-center overflow-hidden rounded-sm border text-[8px] font-bold transition-all ${
                        h.whole ? "border-booking-both bg-booking-both" : free ? "border-border bg-booking-free hover:border-primary" : "border-border/60"
                      } ${textCls} ${dimmed ? "opacity-25" : ""} ${pickedDate === date ? "ring-2 ring-[hsl(var(--gold))]" : ""}`}
                    >
                      {!h.whole && !free && (
                        <>
                          <span className={`absolute inset-y-0 start-0 w-1/2 ${halfCls("men")}`} aria-hidden="true" />
                          <span className={`absolute inset-y-0 end-0 w-1/2 ${halfCls("women")}`} aria-hidden="true" />
                        </>
                      )}
                      <span className="relative z-10 [text-shadow:0_0_2px_rgba(0,0,0,.35)]">{d}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Results */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="font-black text-primary">
              {pickedDate ? `نتائج ${label(pickedDate)}` : "النتائج"}
            </h4>
            <span className="text-xs text-muted-foreground">{results.length} يوم</span>
          </div>
          {results.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">لا نتائج مطابقة.</p>
          ) : (
            <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {results.map(({ date, rows: dayRows }) => {
                const isPast = date < todayIso();
                return (
                <li key={date} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{label(date)}</span>
                    {dayRows.length === 0 ? (
                      <span className="rounded-full border border-border bg-booking-free px-2 py-0.5 text-xs font-bold text-booking-free-foreground">
                        {hourly ? "شاغر — لا مواعيد" : "متاح — لا حجوزات"}
                      </span>
                    ) : hourly && dayFreeWindows(dayRows).length > 0 ? (
                      <span
                        dir="ltr"
                        className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary"
                      >
                        {dayFreeWindows(dayRows)
                          .map((w) => `${w.from}–${w.to}`)
                          .join(" · ")}
                      </span>
                    ) : null}
                    {isPast ? (
                      <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-bold text-muted-foreground">
                        للعرض فقط
                      </span>
                    ) : onManageDate ? (
                      <button
                        type="button"
                        onClick={() => onManageDate(date)}
                        className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground transition-opacity hover:opacity-90"
                      >
                        {dayRows.length === 0
                          ? hourly ? "إضافة موعد" : "إضافة حجز"
                          : "تعديل اليوم"}
                      </button>
                    ) : null}
                  </div>

                  {dayRows.length > 0 && (
                    <ul className="mt-2 space-y-2">
                      {dayRows.map((r) => (
                        <li key={r.id} className="rounded-lg border border-border/70 bg-card px-2.5 py-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`rounded-full px-2 py-0.5 font-bold ${
                                ACTIVE_BOOKED.includes(r.status)
                                  ? "bg-booking-both text-booking-both-foreground"
                                  : "bg-booking-pending text-booking-pending-foreground"
                              }`}
                            >
                              {ACTIVE_BOOKED.includes(r.status)
                                ? hourly ? "موعد مؤكد" : "محجوز"
                                : hourly ? "بانتظار التأكيد" : "حجز محتمل"}
                            </span>
                            {hourly ? (
                              r.start_time ? (
                                <span
                                  dir="ltr"
                                  className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-bold text-primary"
                                >
                                  {r.start_time}
                                  {r.end_time ? ` – ${r.end_time}` : ""}
                                </span>
                              ) : null
                            ) : (
                              <span className={`rounded-full border px-2 py-0.5 font-bold ${sectionStyle[r.booking_section ?? "both"]}`}>
                                {SECTION_LABEL[r.booking_section ?? "both"]}
                              </span>
                            )}
                            <span className="font-bold text-primary">
                              {fmtMoney(Number(r.total_price ?? 0))} <RiyalSymbol />
                            </span>
                            {!isPast && onManageDate && (
                              <button
                                type="button"
                                onClick={() => onManageDate(date)}
                                className="ms-auto rounded-full border border-primary/40 px-2.5 py-0.5 font-bold text-primary hover:bg-primary/10"
                              >
                                تعديل
                              </button>
                            )}
                            {!isPast && onCancelBooking && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelFor(cancelFor?.id === r.id ? null : r);
                                  setCancelReason("");
                                }}
                                className="rounded-full border border-destructive/40 px-2.5 py-0.5 font-bold text-destructive hover:bg-destructive/10"
                              >
                                إلغاء الحجز
                              </button>
                            )}
                          </div>

                          {!isPast && onCancelBooking && cancelFor?.id === r.id && (
                            <div className="mt-2 space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2">
                              <label className="block text-[11px] font-bold text-foreground/80">
                                سبب الإلغاء (إلزامي)
                              </label>
                              <input
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                placeholder="مثال: طلب العميل التأجيل"
                                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={cancelReason.trim().length < 3 || cancelBusy}
                                  onClick={async () => {
                                    setCancelBusy(true);
                                    try {
                                      await onCancelBooking(r, cancelReason.trim());
                                      setCancelFor(null);
                                      setCancelReason("");
                                    } finally {
                                      setCancelBusy(false);
                                    }
                                  }}
                                  className="rounded-full bg-destructive px-3 py-1 text-xs font-bold text-destructive-foreground disabled:opacity-40"
                                >
                                  {cancelBusy ? "جارٍ الإلغاء…" : "تأكيد الإلغاء"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCancelFor(null)}
                                  className="rounded-full border border-border px-3 py-1 text-xs font-bold"
                                >
                                  رجوع
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
