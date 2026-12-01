// ---------------------------------------------------------------------------
// Unified vendor booking feed — the ONLY place that merges platform bookings
// (table `bookings`) with manual calendar bookings (rows in
// `vendor_availability` whose note carries the manual JSON meta).
//
// Every partner screen (overview card, full-year view, bookings list, calendar)
// reads this one normaliser, so a day can never look booked on one screen and
// free on another, and the double-booking guard below is shared too.
// ---------------------------------------------------------------------------

export type SectionKey = "men" | "women" | "both";
export type FeedStatus = "pending" | "confirmed" | "completed" | "cancelled" | "rejected";

export interface UnifiedBooking {
  /** Stable id: platform uuid, or `manual-<availability row id>`. */
  id: string;
  source: "platform" | "manual";
  /** Availability row id for manual entries (needed to edit / delete them). */
  availability_id: string | null;
  event_date: string;
  status: FeedStatus;
  booking_section: SectionKey | null;
  total_price: number | null;
  paid_amount: number;
  guest_count: number | null;
  customer_id: string;
  customer_name: string | null;
  invoice_number: string | null;
  package_label: string | null;
  attendance_confirmed_at: string | null;
  cancellation_reason: string | null;
  cancelled_by_role: string | null;
  cancelled_at: string | null;
  /** Shared event for multi-provider bookings (platform only). */
  event_id?: string | null;
  /** Hourly trades (photography / cars / DJ): booked time window. */
  start_time?: string | null;
  end_time?: string | null;
}

export interface PlatformBookingRecord {
  id: string;
  event_id?: string | null;
  event_date: string;
  start_time?: string | null;
  end_time?: string | null;
  status: string;
  total_price: number | null;
  paid_amount?: number | null;
  guest_count?: number | null;
  customer_id?: string | null;
  attendance_confirmed_at?: string | null;
  booking_section?: SectionKey | null;
  cancellation_reason?: string | null;
  cancelled_by_role?: string | null;
  cancelled_at?: string | null;
  package?: { name: string } | null;
}

export interface AvailabilityRecord {
  id: string;
  date: string;
  status: string;
  note: string | null;
  booking_id: string | null;
  men_status?: string | null;
  women_status?: string | null;
}

export type ManualMetaLite = {
  kind?: string;
  amount?: number;
  section?: SectionKey;
  customer_name?: string;
  invoice_number?: string;
  package_label?: string;
  event_type?: string;
  label?: string;
  deposit_amount?: number;
  final_payment_due_date?: string;
  event_time?: string;
  end_time?: string;
  slots?: Array<{ from: string; to?: string; customer_name?: string; amount?: number; invoice_number?: string }>;
};

/** Manual calendar bookings store their details as JSON inside `note`. */
export const parseManualMeta = (note: string | null): ManualMetaLite | null => {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note) as ManualMetaLite;
    return parsed && parsed.kind === "manual" ? parsed : null;
  } catch {
    return null;
  }
};

export const todayISO = () => new Date().toISOString().slice(0, 10);

/** Statuses that actually hold the date (a held date can't be booked again). */
const HOLDING: FeedStatus[] = ["pending", "confirmed", "completed"];
export const holdsDate = (status: string) => HOLDING.includes(status as FeedStatus);

const normaliseStatus = (status: string): FeedStatus =>
  (["pending", "confirmed", "completed", "cancelled", "rejected"].includes(status)
    ? status
    : "pending") as FeedStatus;

const fromPlatform = (r: PlatformBookingRecord): UnifiedBooking => ({
  id: r.id,
  source: "platform",
  availability_id: null,
  event_date: r.event_date,
  status: normaliseStatus(r.status),
  booking_section: r.booking_section ?? "both",
  total_price: r.total_price ?? null,
  paid_amount: Number(r.paid_amount ?? 0),
  guest_count: r.guest_count ?? null,
  customer_id: r.customer_id ?? "",
  customer_name: null,
  invoice_number: null,
  package_label: r.package?.name ?? null,
  attendance_confirmed_at: r.attendance_confirmed_at ?? null,
  cancellation_reason: r.cancellation_reason ?? null,
  cancelled_by_role: r.cancelled_by_role ?? null,
  cancelled_at: r.cancelled_at ?? null,
  event_id: r.event_id ?? null,
  start_time: r.start_time ? String(r.start_time).slice(0, 5) : null,
  end_time: r.end_time ? String(r.end_time).slice(0, 5) : null,
});

/**
 * One single status rule for manual entries: still pending → pending, past
 * date → completed, otherwise confirmed. Both screens used to disagree here.
 */
const fromManual = (r: AvailabilityRecord, today: string): UnifiedBooking => {
  const meta = parseManualMeta(r.note) ?? {};
  const amount = Number(meta.amount ?? 0);
  return {
    id: `manual-${r.id}`,
    source: "manual",
    availability_id: r.id,
    event_date: r.date,
    status: r.status === "pending" ? "pending" : r.date < today ? "completed" : "confirmed",
    booking_section: meta.section ?? "both",
    total_price: amount || null,
    paid_amount: Number(meta.deposit_amount ?? 0),
    guest_count: null,
    customer_id: "",
    customer_name: meta.customer_name ?? null,
    invoice_number: meta.invoice_number ?? null,
    package_label: meta.package_label || meta.event_type || meta.label || "حجز يدوي",
    attendance_confirmed_at: null,
    cancellation_reason: null,
    cancelled_by_role: null,
    cancelled_at: null,
    start_time: meta.event_time ?? null,
    end_time: meta.end_time ?? null,
  };
};

/** Hourly trades store several slots in one day row — expand each slot. */
const fromManualRows = (r: AvailabilityRecord, today: string): UnifiedBooking[] => {
  const base = fromManual(r, today);
  const slots = parseManualMeta(r.note)?.slots ?? [];
  if (slots.length < 2) return [base];
  return slots.map((sl, i) => ({
    ...base,
    id: `${base.id}-${i}`,
    booking_section: null,
    customer_name: sl.customer_name ?? null,
    invoice_number: sl.invoice_number ?? null,
    total_price: sl.amount ?? null,
    paid_amount: i === 0 ? base.paid_amount : 0,
    start_time: sl.from,
    end_time: sl.to ?? null,
  }));
};

/**
 * Merge both sources into one ordered list. Availability rows that mirror a
 * platform booking (`booking_id` set) or are just the partner's own block
 * (`blocked`) are skipped, so nothing is ever counted twice.
 */
export const mergeBookingFeed = (
  platform: PlatformBookingRecord[],
  availability: AvailabilityRecord[],
  today = todayISO(),
): UnifiedBooking[] => {
  const rows = [
    ...platform.map(fromPlatform),
    ...availability.filter((r) => !r.booking_id && r.status !== "blocked").flatMap((r) => fromManualRows(r, today)),
  ];
  return rows.sort(
    (a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time ?? "").localeCompare(b.start_time ?? "") || a.id.localeCompare(b.id),
  );
};

/** Date → bookings that still hold that date (cancelled/rejected excluded). */
export const dayIndex = (rows: UnifiedBooking[]) => {
  const map = new Map<string, UnifiedBooking[]>();
  rows
    .filter((r) => holdsDate(r.status))
    .forEach((r) => {
      const list = map.get(r.event_date) ?? [];
      list.push(r);
      map.set(r.event_date, list);
    });
  return map;
};

export type DayState = "booked" | "pending" | "free";

export const dayState = (list: UnifiedBooking[] | undefined): DayState => {
  if (!list?.length) return "free";
  if (list.some((r) => r.status === "confirmed" || r.status === "completed")) return "booked";
  return "pending";
};

/** Which sections a day holds: men, women, or both (union of its bookings). */
export const daySections = (list: UnifiedBooking[] | undefined): SectionKey | null => {
  if (!list?.length) return null;
  const set = new Set(list.map((r) => r.booking_section ?? "both"));
  if (set.has("both") || (set.has("men") && set.has("women"))) return "both";
  if (set.has("men")) return "men";
  if (set.has("women")) return "women";
  return null;
};

/**
 * Double-booking guard, shared by the calendar before it saves a manual entry.
 * `ignoreId` is the row being edited (a day can always edit itself).
 */
export const sectionConflict = (
  rows: UnifiedBooking[],
  date: string,
  section: SectionKey,
  ignoreId?: string | null,
): UnifiedBooking | null =>
  rows.find(
    (r) =>
      r.event_date === date &&
      holdsDate(r.status) &&
      r.id !== ignoreId &&
      (section === "both" ||
        r.booking_section === "both" ||
        r.booking_section === null ||
        r.booking_section === section),
  ) ?? null;

export type HalfState = "free" | "pending" | "booked";

/**
 * Split-matrix view of one day: the state of each section independently.
 * `whole` = one booking covers both sections (paint the full square green).
 */
export const dayHalves = (list: UnifiedBooking[] | undefined) => {
  const rank = { free: 0, pending: 1, booked: 2 } as const;
  let men: HalfState = "free";
  let women: HalfState = "free";
  let whole = false;
  (list ?? []).forEach((r) => {
    const st: HalfState = r.status === "pending" ? "pending" : "booked";
    const sec = r.booking_section ?? "both";
    if (sec === "both" && st === "booked") whole = true;
    if (sec !== "women" && rank[st] > rank[men]) men = st;
    if (sec !== "men" && rank[st] > rank[women]) women = st;
  });
  return { men: men as HalfState, women: women as HalfState, whole };
};

/** Lifecycle counters for one year (all screens share the same maths). */
export const yearStats = (rows: UnifiedBooking[], year: number, today = todayISO()) => {
  const inYear = rows.filter((r) => r.event_date.startsWith(String(year)));
  const booked = inYear.filter((r) => r.status === "confirmed" || r.status === "completed");
  const days = new Set(booked.map((r) => r.event_date)).size;
  const total = new Date(year, 1, 29).getDate() === 29 ? 366 : 365;
  return {
    total: booked.length,
    completed: inYear.filter((r) => r.status === "completed" || (r.status === "confirmed" && r.event_date < today)).length,
    upcoming: inYear.filter((r) => r.status === "confirmed" && r.event_date >= today).length,
    pending: inYear.filter((r) => r.status === "pending").length,
    cancelled: inYear.filter((r) => r.status === "cancelled" || r.status === "rejected").length,
    revenue: booked.reduce((s, r) => s + Number(r.total_price ?? 0), 0),
    occupancy: Math.round((days / total) * 100),
  };
};

// ---------------------------------------------------------------------------
// Hourly trades (photography, cars, DJ): a day is never "closed" just because
// one session is booked. These helpers describe a day as time slots instead of
// men/women sections.
// ---------------------------------------------------------------------------

export type DaySlot = {
  from: string;
  to: string | null;
  label: string | null;
  status: FeedStatus;
  row: UnifiedBooking;
};

/** Booked sessions of one day, ordered by start time. */
export const daySlots = (list: UnifiedBooking[] | undefined): DaySlot[] =>
  (list ?? [])
    .filter((r) => holdsDate(r.status))
    .map((r) => ({
      from: r.start_time ?? "",
      to: r.end_time ?? null,
      label: r.customer_name ?? r.package_label ?? null,
      status: r.status,
      row: r,
    }))
    .sort((a, b) => a.from.localeCompare(b.from));

const toMinutes = (t?: string | null) => {
  if (!t) return null;
  const [h, m] = t.split(":");
  const n = Number(h) * 60 + Number(m ?? 0);
  return Number.isFinite(n) ? n : null;
};

/** Free windows of an hourly day inside the given working hours. */
export const dayFreeWindows = (
  list: UnifiedBooking[] | undefined,
  dayStart = "08:00",
  dayEnd = "24:00",
) => {
  const hhmm = (n: number) =>
    `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const slots = daySlots(list);
  // A platform booking without a set time holds the whole day.
  if (slots.some((s) => s.row.source === "platform" && (!s.from || !s.to))) return [];
  const busy = slots
    .map((s) => [toMinutes(s.from), toMinutes(s.to)] as const)
    .filter((p): p is readonly [number, number] => p[0] !== null && p[1] !== null)
    .sort((a, b) => a[0] - b[0]);
  const out: Array<{ from: string; to: string }> = [];
  let cursor = toMinutes(dayStart) ?? 0;
  const end = toMinutes(dayEnd) ?? 1440;
  busy.forEach(([s, e]) => {
    if (s > cursor) out.push({ from: hhmm(cursor), to: hhmm(Math.min(s, end)) });
    cursor = Math.max(cursor, e);
  });
  if (cursor < end) out.push({ from: hhmm(cursor), to: hhmm(end) });
  return out.filter((w) => w.from !== w.to);
};

/** Booked minutes of an hourly day — drives the "partly booked" indicator. */
export const dayBookedMinutes = (list: UnifiedBooking[] | undefined) =>
  daySlots(list).reduce((sum, s) => {
    const a = toMinutes(s.from);
    const b = toMinutes(s.to);
    return sum + (a !== null && b !== null && b > a ? b - a : 0);
  }, 0);

/** Overlap guard for hourly bookings: same day, intersecting time ranges. */
export const timeConflict = (
  rows: UnifiedBooking[],
  date: string,
  from: string,
  to: string,
  ignoreId?: string | null,
): UnifiedBooking | null => {
  const a = toMinutes(from);
  const b = toMinutes(to);
  if (a === null || b === null) return null;
  return (
    rows.find((r) => {
      if (r.event_date !== date || !holdsDate(r.status) || r.id === ignoreId) return false;
      const s = toMinutes(r.start_time);
      const e = toMinutes(r.end_time);
      if (s === null || e === null) return false;
      return a < e && s < b;
    }) ?? null
  );
};
