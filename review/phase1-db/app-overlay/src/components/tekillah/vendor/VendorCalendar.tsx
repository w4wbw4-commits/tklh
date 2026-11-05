import { L } from "@/i18n/bilingual";
import { manualEntries, runManualEntry, type ManualEntry } from "@/domain/availability/manualCancel";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { availabilityService, paymentsService, packagesService, vendorsService } from "@/domain";
import { dayBuckets, vendorHasSections } from "@/domain/availability/rules";
import { isHourlyCategory, serviceWording } from "./serviceWording";
import { useVendorBookingFeed } from "@/hooks/useVendorBookingFeed";
import { daySlots, dayFreeWindows } from "@/domain/bookings/feed";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog as Sheet,
  DialogContent as SheetContent,
  DialogHeader as SheetHeader,
  DialogTitle as SheetTitle,
  DialogDescription as SheetDescription,
} from "@/components/ui/dialog";
import {
  Loader2,
  Ban,
  Clock,
  CheckCircle2,
  Trash2,
  Plus,
  Phone,
  User,
  Banknote,
  StickyNote,
  CalendarDays,
  Sparkles,
  Lock,
  Unlock,
} from "lucide-react";

interface Props {
  vendorId: string;
  /** Used on the mandatory invoice created for every manual booking. */
  vendorName?: string;
  vendorVatNumber?: string | null;
  /** CR / freelance certificate reference — printed on the invoice. */
  vendorCrUrl?: string | null;
  /** When embedded (e.g. inside a dialog), open this date's manager directly. */
  initialDate?: string | null;
  /**
   * Line of business. Photographers, DJs and car rentals are booked by the
   * hour (several bookings a day) instead of men/women sections.
   */
  category?: string | null;
}

type ManualSection = "both" | "men" | "women";

const SECTION_LABEL: Record<ManualSection, string> = {
  both: L("رجال & نساء ", "Men & Women"),
  men: L("قسم الرجال", "Men's Section"),
  women: L("قسم النساء", "Women's Section"),
};

const SECTION_EN: Record<ManualSection, string> = {
  both: "Men + Women",
  men: "Men",
  women: "Women",
};

const EVENT_EN: Record<string, string> = { "زواج": "Wedding", "خطوبة": "Engagement", "تخرج": "Graduation", "مؤتمر": "Conference", "عقد قران": "Marriage contract", "مناسبة عامة": "General event" };
const EVENT_TYPES = ["زواج", "خطوبة", "تخرج", "مؤتمر", "عقد قران", "مناسبة عامة"] as const;

type PaymentStatus = "unpaid" | "deposit" | "paid";

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: L("غير مدفوع", "Unpaid"),
  deposit: L("مدفوع عربون", "Deposit Paid"),
  paid: L("مدفوع بالكامل", "Paid in full"),
};

const PAYMENT_EN: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  deposit: "Deposit paid",
  paid: "Paid in full",
};

// We piggy-back on `vendor_availability.note` to store rich event metadata
// (customer name, phone, price, free-form note) as JSON, so a "manual booking"
// can live alongside platform-generated rows without a schema change.
type ManualMeta = {
  kind: "manual"; // marker so we know this came from the calendar UI
  label: string;
  customer_name?: string;
  customer_phone?: string;
  amount?: number;
  text?: string;
  section?: ManualSection;
  invoice_number?: string;
  /** Venues: invoice per section when men and women are booked separately. */
  section_invoices?: Partial<Record<"men" | "women", string>>;
  event_type?: string;
  event_time?: string;
  /** Hourly trades: when the slot ends. */
  end_time?: string;
  /** Hourly trades: every slot already taken on that day. */
  slots?: Array<{ from: string; to?: string; customer_name?: string; amount?: number; invoice_number?: string }>;
  package_label?: string;
  discount?: number;
  discount_percent?: number;
  package_id?: string;
  vat_applicable?: boolean;
  payment_status?: PaymentStatus;
  deposit_amount?: number;
  final_payment_due_date?: string;
};

type SectionStatus = "blocked" | "booked" | "pending" | null;

type Row = {
  id: string;
  vendor_id: string;
  date: string;
  status: "blocked" | "booked" | "pending";
  note: string | null;
  booking_id: string | null;
  men_status?: SectionStatus;
  women_status?: SectionStatus;
};

const formatDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const isPastDate = (date: string | Date) => {
  const value = typeof date === "string" ? date : formatDate(date);
  return value < formatDate(new Date());
};

const fmtAr = (s: string) =>
  new Date(s).toLocaleDateString(L("ar-SA", "en-US"), { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const STATUS_META = {
  blocked: { label: L("محجوب", "Blocked"), color: "bg-foreground/70 text-background", icon: Ban, dot: "bg-foreground/60" },
  pending: { label: L("محتمل", "Potential"), color: "bg-amber-500 text-white", icon: Clock, dot: "bg-amber-500" },
  booked: { label: L("مؤكد", "Confirmed"), color: "bg-primary text-primary-foreground", icon: CheckCircle2, dot: "bg-primary" },
} as const;

// Try to deserialize the note field — old rows are plain text, new rows are JSON.
const parseMeta = (note: string | null): ManualMeta | null => {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note);
    if (parsed && typeof parsed === "object" && parsed.kind === "manual") return parsed as ManualMeta;
  } catch {
    /* not JSON — legacy plain text */
  }
  return null;
};

const PAYMENT_METHOD_EN: Record<string, string> = {
  bank_transfer: "Bank transfer", mada: "mada", visa_mastercard: "Visa / Mastercard",
  apple_pay: "Apple Pay", stc_pay: "STC Pay", sadad: "SADAD", cash: "Cash",
};

/** Load a remote image as a PNG data URL (null if CORS/network fails). */
const loadImageData = (url: string) =>
  new Promise<{ data: string; w: number; h: number } | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d")!.drawImage(img, 0, 0);
        resolve({ data: c.toDataURL("image/png"), w: c.width, h: c.height });
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

/**
 * Render right-to-left Arabic text into an image — jsPDF's built-in fonts
 * can't shape Arabic, the browser canvas can. First line is bold when `bold`
 * or when the text has a title line.
 */
const arabicTextImage = (text: string, width: number, size: number, bold = false) => {
  const scale = 2;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const font = (b: boolean) => `${b ? "bold " : ""}${size * scale}px Tahoma, Arial, sans-serif`;
  const maxW = width * scale;
  const lines: Array<{ t: string; b: boolean }> = [];
  text.split("\n").forEach((para, i) => {
    const b = bold || (i === 0 && text.includes("\n"));
    ctx.font = font(b);
    let cur = "";
    for (const word of para.split(/\s+/)) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxW && cur) { lines.push({ t: cur, b }); cur = word; }
      else cur = test;
    }
    lines.push({ t: cur, b });
  });
  const lh = size * scale * 1.7;
  c.width = maxW;
  c.height = Math.ceil(lines.length * lh + size * scale * 0.6);
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#1f2a24";
  lines.forEach((l, i) => { ctx.font = font(l.b); ctx.fillText(l.t, maxW, i * lh); });
  return { data: c.toDataURL("image/png"), w: c.width, h: c.height };
};

const EMPTY_FORM = {
  status: "pending" as Row["status"],
  customer_name: "",
  customer_phone: "",
  amount: "",
  discount: "",
  label: "",
  text: "",
  section: "both" as ManualSection,
  event_type: EVENT_TYPES[0] as string,
  event_time: "20:00",
  end_time: "23:00",
  package_label: "",
  package_id: "",
  vat_applicable: true,
  payment_status: "unpaid" as PaymentStatus,
  deposit_amount: "",
  final_payment_due_date: "",
};

export const VendorCalendar = ({ vendorId, vendorName, vendorVatNumber, vendorCrUrl, initialDate, category }: Props) => {
  // Hourly trades (photography, cars, sound) don't split a day into men's and
  // women's sections: they take several time slots in the same day.
  const hourly = isHourlyCategory(category);
  const wording = serviceWording(category);
  // Unified booking feed (platform + manual) — the same source the bookings
  // list and the overview read, so no screen disagrees with another.
  const { byDate: feedByDate } = useVendorBookingFeed(vendorId, "calendar");
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [picked, setPicked] = useState<Date | undefined>();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [deepHandled, setDeepHandled] = useState(false);
  // Quick 3-step flow for a brand-new manual booking:
  // 1) date & section · 2) customer & amount · 3) review & save.
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form state for adding / editing a manual entry
  const [form, setForm] = useState(EMPTY_FORM);

  // Ready-made packages of this partner (any category) for quick selection.
  const [pkgs, setPkgs] = useState<Array<{ id: string; name: string; tier: string; price: number; description: string | null; includes: string[] }>>([]);
  useEffect(() => {
    packagesService.listVendorPackages(vendorId).then(({ data }) => {
      setPkgs(
        ((data ?? []) as any[]).filter((p) => p.active && !p.archived && p.approval_status === "approved"),
      );
    });
  }, [vendorId]);

  // Last invoice issued from this sheet — enables the PDF download button.
  // No WhatsApp/API sending: the partner downloads the file and sends it.
  const [lastInvoice, setLastInvoice] = useState<{
    invoice_number: string;
    issue_date: string;
    customer_name: string | null;
    customer_phone: string | null;
    subtotal: number;
    vat_amount: number;
    total: number;
    discount: number;
    gross: number;
    event_date: string;
    event_time: string;
    event_type: string;
    package_label: string;
    payment_status: PaymentStatus;
    deposit_amount: number;
    final_payment_due_date: string;
    section: ManualSection;
  } | null>(null);


  const load = async () => {
    setLoading(true);
    const { data, error } = await availabilityService.listForVendor(vendorId);
    if (error) toast.error(error.message);
    setItems((data ?? []) as Row[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = availabilityService.subscribeToVendorAvailability(`avail-${vendorId}`, vendorId, load);
    return () => {
      availabilityService.unsubscribe(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId]);

  const byDate = useMemo(() => {
    const m = new Map<string, Row>();
    items.forEach((i) => m.set(i.date, i));
    return m;
  }, [items]);

  const existingForPicked = picked ? byDate.get(formatDate(picked)) : undefined;
  const isPlatformBooking = !!existingForPicked?.booking_id;

  // Open the side sheet for a specific date.
  const openDate = (d: Date) => {
    if (isPastDate(d)) {
      toast.info(L("الحجوزات الماضية متاحة للعرض فقط ولا يمكن تعديلها", "Past bookings are view-only and cannot be edited"));
      return;
    }
    setPicked(d);
    setStep(1);
    const row = byDate.get(formatDate(d));
    const meta = parseMeta(row?.note ?? null);
    setForm({
      ...EMPTY_FORM,
      status: row?.status ?? "pending",
      customer_name: meta?.customer_name ?? "",
      customer_phone: meta?.customer_phone ?? "",
      amount: meta?.amount ? String(meta.amount) : "",
      // `discount` in the form is a percentage; older rows stored an amount.
      discount: meta?.discount_percent
        ? String(meta.discount_percent)
        : meta?.discount && meta?.amount
          ? String(+((meta.discount / meta.amount) * 100).toFixed(2))
          : "",
      label: meta?.label ?? "",
      text: meta?.text ?? (!meta && row?.note ? row.note : ""),
      section: meta?.section ?? "both",
      event_type: meta?.event_type ?? EMPTY_FORM.event_type,
      event_time: meta?.event_time ?? EMPTY_FORM.event_time,
      package_label: meta?.package_label ?? "",
      package_id: meta?.package_id ?? "",
      vat_applicable: meta?.vat_applicable ?? true,
      payment_status: meta?.payment_status ?? "unpaid",
      deposit_amount: meta?.deposit_amount ? String(meta.deposit_amount) : "",
      final_payment_due_date: meta?.final_payment_due_date ?? "",
    });
    setLastInvoice(null);
    setSheetOpen(true);
  };

  // Pricing preview for the sheet — gross price, discount, VAT, final total.
  // Deep link: /partner/bookings?date=YYYY-MM-DD opens that day's manager
  // straight away (used by the full-year view in the overview page).
  useEffect(() => {
    const date = searchParams.get("date");
    if (loading || deepHandled || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const [y, m, d] = date.split("-").map(Number);
    openDate(new Date(y, m - 1, d));
    setDeepHandled(true);
    const next = new URLSearchParams(searchParams);
    next.delete("date");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, deepHandled, searchParams]);

  // Embedded mode: a parent (e.g. the overview's year view) hands us a date
  // and we open its full add/edit manager straight away.
  useEffect(() => {
    if (loading || !initialDate || !/^\d{4}-\d{2}-\d{2}$/.test(initialDate)) return;
    const [y, m, d] = initialDate.split("-").map(Number);
    openDate(new Date(y, m - 1, d));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, initialDate]);

  const pricing = useMemo(() => {
    const gross = form.amount ? Number(form.amount) : 0;
    const pct = form.discount ? Math.min(100, Math.max(0, Number(form.discount))) : 0;
    const discount = +((gross * pct) / 100).toFixed(2);
    const net = Math.max(0, gross - discount);
    const subtotal = form.vat_applicable ? +(net / 1.15).toFixed(2) : net;
    const vat = +(net - subtotal).toFixed(2);
    return { gross, discount, pct, net, subtotal, vat };
  }, [form.amount, form.discount, form.vat_applicable]);

  // Save (insert or update) a manual entry on a date. A manual booking always
  // produces a tax invoice — the partner then downloads the PDF and sends it.
  const wizard = !existingForPicked && !isPlatformBooking && form.status !== "blocked";
  const showStep = (n: 1 | 2 | 3) => !wizard || step === n;
  const nextStep = () => {
    if (step === 2) {
      if (!form.customer_name.trim()) return void toast.error(L("اسم العميل مطلوب", "Customer name is required"));
      if (!form.customer_phone.trim()) return void toast.error(L("جوال العميل مطلوب", "Customer mobile is required"));
      if (!pricing.gross || pricing.gross <= 0) return void toast.error(L("المبلغ مطلوب", "Amount is required"));
      if (pricing.discount < 0 || pricing.discount >= pricing.gross) return void toast.error(L("الخصم يجب أن يكون أقل من المبلغ", "Discount must be less than the amount"));
      const depositAmount = Number(form.deposit_amount);
      if (form.payment_status === "deposit" && (!depositAmount || depositAmount <= 0)) {
        return void toast.error(L("مبلغ العربون مطلوب", "Deposit amount is required"));
      }
      if (form.payment_status === "deposit" && depositAmount > pricing.net) {
        return void toast.error(L("مبلغ العربون لا يمكن أن يتجاوز إجمالي الحجز", "Deposit amount cannot exceed total booking"));
      }
      if (form.payment_status === "deposit" && !form.final_payment_due_date) {
        return void toast.error(L("موعد تسليم الدفعة الأخيرة مطلوب", "Final payment due date is required"));
      }
    }
    setStep((s) => (s + 1) as 2 | 3);
  };

  const save = async (statusOverride?: Row["status"]) => {
    if (!picked) return;
    if (isPastDate(picked)) {
      toast.error(L("لا يمكن إضافة أو تعديل حجز في تاريخ ماضٍ", "Cannot add or edit a booking in the past"));
      return;
    }
    if (isPlatformBooking) {
      toast.error(L("هذا اليوم محجوز عبر المنصة — لا يمكن تعديله يدوياً.", "This day is booked via the platform — cannot be manually edited."));
      return;
    }
    const status = statusOverride ?? form.status;
    const isBooking = status !== "blocked";
    // Phase 1: a NEW booking added to a day that already holds one (another hourly interval, or the
    // other venue section) gets its own invoice, so cancelling one never touches the other's invoice.
    const prevMetaEarly = parseMeta(existingForPicked?.note ?? null);
    const prevHoldsEarly = !!existingForPicked && existingForPicked.status !== "blocked";
    const prevSectionEarly = prevMetaEarly?.section ?? null;
    const addsHourlySlot = hourly && isBooking && prevHoldsEarly && !(prevMetaEarly?.slots ?? []).some((x) => x.from === form.event_time);
    const addsSecondSection = !hourly && isBooking && prevHoldsEarly && form.section !== "both" && !!prevSectionEarly && prevSectionEarly !== "both" && prevSectionEarly !== form.section;
    const addsNewBooking = addsHourlySlot || addsSecondSection;
    // overlap is checked BEFORE any invoice is issued, so a refused interval leaves no orphan invoice
    if (addsHourlySlot && !existingForPicked?.booking_id && (prevMetaEarly?.slots ?? []).some(
      (x) => form.event_time < (x.to ?? "23:59") && (form.end_time || "23:59") > x.from)) {
      toast.error(L("هذا الوقت محجوز مسبقاً في نفس اليوم — اختر وقتاً آخر", "This time is already booked on the same day — choose another time"));
      return;
    }
    const alreadyInvoiced = !!prevMetaEarly?.invoice_number && !addsNewBooking;
    if (isBooking && !alreadyInvoiced) {
      if (!form.customer_name.trim()) {
        toast.error(L("اسم العميل مطلوب لإصدار الفاتورة", "Customer name is required to issue invoice"));
        return;
      }
      if (!form.customer_phone.trim()) {
        toast.error(L("جوال العميل مطلوب لإصدار الفاتورة", "Customer mobile is required to issue invoice"));
        return;
      }
      if (!form.event_type.trim()) {
        toast.error(L("نوع المناسبة مطلوب", "Event type is required"));
        return;
      }
      if (!pricing.gross || pricing.gross <= 0) {
        toast.error(L("المبلغ مطلوب — الفاتورة إلزامية لكل حجز يدوي", "Amount is required — invoice is mandatory for every manual booking"));
        return;
      }
      if (pricing.discount < 0 || pricing.discount >= pricing.gross) {
        toast.error(L("الخصم يجب أن يكون أقل من المبلغ", "Discount must be less than the amount"));
        return;
      }
      const depositAmount = Number(form.deposit_amount);
      if (form.payment_status === "deposit" && (!depositAmount || depositAmount <= 0)) {
        toast.error(L("مبلغ العربون مطلوب", "Deposit amount is required"));
        return;
      }
      if (form.payment_status === "deposit" && depositAmount > pricing.net) {
        toast.error(L("مبلغ العربون لا يمكن أن يتجاوز إجمالي الحجز", "Deposit amount cannot exceed total booking"));
        return;
      }
      if (form.payment_status === "deposit" && !form.final_payment_due_date) {
        toast.error(L("موعد تسليم الدفعة الأخيرة مطلوب", "Final payment due date is required"));
        return;
      }
    }

    setSubmitting(true);

    // 1) Mandatory invoice first, so we can store its number on the day.
    let invoiceNumber = addsNewBooking ? undefined : prevMetaEarly?.invoice_number;
    let issued: typeof lastInvoice = null;
    if (isBooking && !alreadyInvoiced) {
      const { data: numData } = await paymentsService.nextInvoiceNumber();
      const number = (numData as unknown as string) ?? "";
      const { error: invErr } = await paymentsService.createVendorInvoice({
        vendor_id: vendorId,
        invoice_number: number,
        customer_name: form.customer_name.trim() || null,
        customer_phone: form.customer_phone.trim() || null,
        subtotal: pricing.subtotal,
        vat_amount: pricing.vat,
        total: pricing.net,
        status: form.payment_status,
        paid_amount:
          form.payment_status === "paid"
            ? pricing.net
            : form.payment_status === "deposit"
              ? Number(form.deposit_amount) || 0
              : 0,
        final_payment_due_date:
          form.payment_status === "deposit" && form.final_payment_due_date ? form.final_payment_due_date : null,
        notes: [
          L(`حجز يدوي · ${formatDate(picked)} ${form.event_time}`, `Manual Booking · ${formatDate(picked)} ${form.event_time}`),
          `${form.event_type} · ${SECTION_LABEL[form.section]}`,
          form.package_label ? L(`الباقة/الخدمة: ${form.package_label}`, `Package/Service: ${form.package_label}`) : null,
          pricing.discount ? L(`خصم ${pricing.pct}%: ${pricing.discount}`, `Discount ${pricing.pct}%: ${pricing.discount}`) : null,
          L(`حالة الدفع: ${PAYMENT_LABEL[form.payment_status]}`, `Payment Status: ${PAYMENT_LABEL[form.payment_status]}`),
          form.payment_status === "deposit" ? L(`مبلغ العربون: ${Number(form.deposit_amount)}`, `Deposit Amount: ${Number(form.deposit_amount)}`) : null,
          form.payment_status === "deposit" ? L(`موعد الدفعة الأخيرة: ${form.final_payment_due_date}`, `Final Payment Due: ${form.final_payment_due_date}`) : null,
          form.text || null,
        ]
          .filter(Boolean)
          .join(" · "),
        source: "manual",
        vendor_vat_number: vendorVatNumber ?? null,
      } as never);
      if (invErr) {
        setSubmitting(false);
        toast.error(L(`لم يتم إصدار الفاتورة: ${invErr.message}`, `Invoice not issued: ${invErr.message}`));
        return;
      }
      invoiceNumber = number;
      issued = {
        invoice_number: number,
        issue_date: new Date().toISOString().slice(0, 10),
        customer_name: form.customer_name.trim() || null,
        customer_phone: form.customer_phone.trim() || null,
        subtotal: pricing.subtotal,
        vat_amount: pricing.vat,
        total: pricing.net,
        discount: pricing.discount,
        gross: pricing.gross,
        event_date: formatDate(picked),
        event_time: form.event_time,
        event_type: form.event_type,
        package_label: form.package_label,
        payment_status: form.payment_status,
        deposit_amount: form.payment_status === "deposit" ? Number(form.deposit_amount) : 0,
        final_payment_due_date: form.payment_status === "deposit" ? form.final_payment_due_date : "",
        section: form.section,
      };
    }

    // 2) Block the day (and the specific section when the vendor serves both).
    // Anti double-booking: a day already holding one section keeps that hold
    // when the other section is booked, and a "رجال & نساء" booking is refused
    // while one side is still held by another booking.
    const prevMeta = parseMeta(existingForPicked?.note ?? null);
    const prevSection = prevMeta?.section ?? null;
    const prevHolds = !!existingForPicked && existingForPicked.status !== "blocked";
    const isSecondSection =
      isBooking &&
      prevHolds &&
      form.section !== "both" &&
      !!prevSection &&
      prevSection !== "both" &&
      prevSection !== form.section;

    if (!hourly && isBooking && prevHolds && form.section === "both" && prevSection && prevSection !== "both") {
      setSubmitting(false);
      toast.error(
        L(`${SECTION_LABEL[prevSection]} محجوز مسبقاً في هذا التاريخ — لا يمكن حجز القسمين معاً. اختر القسم الآخر.`, `${SECTION_LABEL[prevSection]} is already booked on this date — both sections cannot be booked together. Choose the other section.`),
      );
      return;
    }

    // Hourly trades: several bookings share one day, each with its own slot.
    // A new slot may not overlap a slot already taken.
    const prevSlots = prevMeta?.slots ?? [];
    let slots = prevSlots;
    if (hourly && isBooking) {
      const overlaps = prevSlots.some(
        (s) => form.event_time < (s.to ?? "23:59") && (form.end_time || "23:59") > s.from,
      );
      if (overlaps && !existingForPicked?.booking_id) {
        setSubmitting(false);
        toast.error(L("هذا الوقت محجوز مسبقاً في نفس اليوم — اختر وقتاً آخر", "This time is already booked on the same day — choose another time"));
        return;
      }
      slots = [
        ...prevSlots,
        {
          from: form.event_time,
          to: form.end_time || undefined,
          customer_name: form.customer_name || undefined,
          amount: pricing.gross || undefined,
          invoice_number: invoiceNumber,
        },
      ].sort((a, b) => a.from.localeCompare(b.from));
    }

    const meta: ManualMeta = {
      kind: "manual",
      label: form.label || (isBooking ? L("حجز يدوي", "Manual Booking") : L("محجوب يدوياً", "Manually Blocked")),
      customer_name: form.customer_name || undefined,
      customer_phone: form.customer_phone || undefined,
      amount: isSecondSection || (hourly && prevHolds && isBooking)
        ? (Number(prevMeta?.amount ?? 0) || 0) + (pricing.gross || 0) || undefined
        : pricing.gross || undefined,
      discount: pricing.discount || undefined,
      discount_percent: pricing.pct || undefined,
      package_id: isBooking ? form.package_id || undefined : undefined,
      text: isSecondSection
        ? [prevMeta?.text, L(`حجز ${SECTION_LABEL[prevSection!]}: ${prevMeta?.customer_name ?? "—"}`, `Booking ${SECTION_LABEL[prevSection!]}: ${prevMeta?.customer_name ?? "—"}`), form.text]
            .filter(Boolean)
            .join(" · ")
        : form.text || undefined,
      // The day now holds both sides, so the whole day reads as "both".
      section: isBooking ? (isSecondSection ? "both" : form.section) : undefined,
      invoice_number: invoiceNumber,
      // per-section invoices (venues): keeps each section's own invoice reference
      section_invoices: !hourly && isBooking && form.section !== "both" ? {
        ...(prevMeta?.section_invoices ?? (prevSection && prevSection !== "both" && prevMeta?.invoice_number && isSecondSection ? { [prevSection]: prevMeta.invoice_number } : {})),
        ...(invoiceNumber ? { [form.section]: invoiceNumber } : {}),
      } : undefined,
      event_type: isBooking ? form.event_type : undefined,
      event_time: isBooking ? form.event_time : undefined,
      end_time: isBooking && hourly ? form.end_time : undefined,
      slots: hourly && isBooking ? slots : undefined,
      package_label: form.package_label || undefined,
      vat_applicable: isBooking ? form.vat_applicable : undefined,
      payment_status: isBooking ? form.payment_status : undefined,
      deposit_amount: isBooking && form.payment_status === "deposit" ? Number(form.deposit_amount) : undefined,
      final_payment_due_date:
        isBooking && form.payment_status === "deposit" ? form.final_payment_due_date : undefined,
    };
    const payload: Record<string, unknown> = {
      vendor_id: vendorId,
      date: formatDate(picked),
      status,
      note: JSON.stringify(meta),
    };
    // Per-section hold: only when the partner picked one side. "رجال & نساء"
    // keeps the whole day held, exactly as before.
    if (isBooking && form.section !== "both") {
      const prevMen = existingForPicked?.men_status ?? null;
      const prevWomen = existingForPicked?.women_status ?? null;
      payload.men_status =
        form.section === "men" ? status : isSecondSection ? (prevMen ?? status) : null;
      payload.women_status =
        form.section === "women" ? status : isSecondSection ? (prevWomen ?? status) : null;
    }
    const { error } = await availabilityService.block(payload as never);
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    // Tie the invoice to the calendar day, so removing the hold cancels it.
    if (invoiceNumber) {
      const { data: rows } = await availabilityService.listForVendor(vendorId);
      const row = (rows as Row[] | null)?.find((r) => r.date === formatDate(picked));
      if (row) await paymentsService.linkInvoiceToAvailability(invoiceNumber, row.id);
    }
    if (issued) {
      setLastInvoice(issued);
      toast.success(L(`تم الحجز وإصدار الفاتورة ${issued.invoice_number} — حمّل ملف PDF وأرسله للعميل`, `Booking confirmed and invoice ${issued.invoice_number} issued — download PDF and send to customer`));
    } else {
      toast.success(existingForPicked ? L("تم تحديث اليوم", "Day updated") : L("تمت إضافة الحدث", "Event added"));
      setSheetOpen(false);
    }
    load();
  };


  // Download the invoice PDF (no automatic sending anywhere).
  const downloadInvoicePDF = async () => {
    if (!lastInvoice) return;
    const money = (n: number) => Math.round(n).toLocaleString("en-US");
    const profile = await vendorsService.getVendorInvoiceProfile(vendorId).catch(() => null);
    const doc = new jsPDF();
    // Partner logo in the corner (skipped silently if it can't be loaded).
    if (profile?.logo_url) {
      const logo = await loadImageData(profile.logo_url);
      if (logo) {
        const h = 16;
        const w = Math.min(40, (logo.w / logo.h) * h);
        doc.addImage(logo.data, "PNG", 14, 6, w, h);
      }
    }
    // Provider name always in the invoice corner (drawn as image so Arabic renders).
    const nameImg = vendorName ? arabicTextImage(vendorName, 480, 14, true) : null;
    if (nameImg) doc.addImage(nameImg.data, "PNG", 196 - 60, 7, 60, (nameImg.h / nameImg.w) * 60);
    doc.setFontSize(20);
    doc.text("TAX INVOICE", 105, 22, { align: "center" });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");

    // Provider block
    doc.setFont("helvetica", "bold");
    doc.text("Provider", 14, 34);
    doc.setFont("helvetica", "normal");
    doc.text("Establishment:", 14, 40);
    if (nameImg) doc.addImage(nameImg.data, "PNG", 42, 36.5, 50, (nameImg.h / nameImg.w) * 50);
    doc.text(`VAT No: ${vendorVatNumber || "-"}`, 14, 46);
    doc.text(`CR / Freelance Doc: ${vendorCrUrl ? "On file" : "-"}`, 14, 52);

    // Customer + booking block
    doc.setFont("helvetica", "bold");
    doc.text("Customer & Booking", 110, 34);
    doc.setFont("helvetica", "normal");
    doc.text(`Invoice #: ${lastInvoice.invoice_number}`, 110, 40);
    doc.text(`Booking #: ${lastInvoice.invoice_number}`, 110, 46);
    doc.text(`Issued: ${lastInvoice.issue_date}`, 110, 52);
    doc.text(`Customer: ${lastInvoice.customer_name ?? "-"}`, 110, 58);
    doc.text(`Phone: ${lastInvoice.customer_phone ?? "-"}`, 110, 64);

    doc.text(`Event: ${lastInvoice.event_type}`, 14, 64);
    doc.text(`Date / Time: ${lastInvoice.event_date} ${lastInvoice.event_time}`, 14, 70);
    doc.text(`Section: ${SECTION_EN[lastInvoice.section]}`, 14, 76);
    doc.text(`Payment status: ${PAYMENT_EN[lastInvoice.payment_status]}`, 110, 70);
    if (lastInvoice.payment_status === "deposit") {
      doc.text(`Deposit paid: ${money(lastInvoice.deposit_amount)} SAR`, 110, 76);
      doc.text(`Final payment due: ${lastInvoice.final_payment_due_date}`, 110, 82);
    }

    autoTable(doc, {
      startY: lastInvoice.payment_status === "deposit" ? 92 : 86,
      head: [["Description", "Price", "Discount", "Subtotal", "VAT 15%", "Total (SAR)"]],
      body: [[
        lastInvoice.package_label || `Manual booking (${SECTION_EN[lastInvoice.section]})`,
        money(lastInvoice.gross),
        money(lastInvoice.discount),
        money(lastInvoice.subtotal),
        money(lastInvoice.vat_amount),
        money(lastInvoice.total),
      ]],
      theme: "grid",
      styles: { fontSize: 9 },
      headStyles: { fillColor: [22, 55, 38] },
    });
    let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
    doc.setFont("helvetica", "bold");
    doc.text(`TOTAL: ${money(lastInvoice.total)} SAR`, 196, y, { align: "right" });
    if (lastInvoice.payment_status === "deposit") {
      y += 6;
      doc.setFont("helvetica", "normal");
      doc.text(`Paid (deposit): ${money(lastInvoice.deposit_amount)} SAR`, 196, y, { align: "right" });
      y += 6;
      doc.text(`Remaining: ${money(Math.max(0, lastInvoice.total - lastInvoice.deposit_amount))} SAR`, 196, y, { align: "right" });
    }

    // Payment details: IBAN + accepted methods.
    y += 12;
    doc.setFont("helvetica", "bold");
    doc.text("Payment details", 14, y);
    doc.setFont("helvetica", "normal");
    y += 6;
    doc.text(`IBAN: ${profile?.iban || "-"}`, 14, y);
    const methods = (profile?.payment_methods ?? []).map((m) => PAYMENT_METHOD_EN[m] ?? m).join(", ");
    y += 6;
    doc.text(`Accepted methods: ${methods || "-"}`, 14, y);

    // Approved cancellation / refund / penalty policy.
    if (profile?.policy) {
      y += 10;
      const img = arabicTextImage(`سياسة الإلغاء والاسترجاع والغرامات\n${profile.policy}`, 900, 13);
      if (img) {
        const w = 182;
        let h = (img.h / img.w) * w;
        if (y + h > 278) { doc.addPage(); y = 14; }
        h = Math.min(h, 264);
        doc.addImage(img.data, "PNG", 14, y, w, h);
      }
    }
    doc.setPage(1);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Generated by TKLH", 196, 285, { align: "right" });
    doc.save(`${lastInvoice.invoice_number}.pdf`);
  };

  // Explicit per-record action (Phase 1): the partner picks the exact booking or closure; nothing is inferred.
  const runEntry = async (entry: ManualEntry) => {
    if (!existingForPicked) return;
    if (isPastDate(existingForPicked.date)) {
      toast.error(L("لا يمكن تعديل حجز في تاريخ ماضٍ", "Cannot edit a past booking"));
      return;
    }
    setSubmitting(true);
    const { error } = await runManualEntry(entry);
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success(entry.kind === "booking" ? L("أُلغي الحجز اليدوي", "Manual booking cancelled") : L("أُزيل الإغلاق", "Closure removed"));
    setSheetOpen(false);
    load();
  };
  const entryLabel = (e: ManualEntry) => {
    const sec = e.section === "men" ? L("قسم الرجال", "Men section") : e.section === "women" ? L("قسم النساء", "Women section") : null;
    const slot = e.slot ? `${e.slot.from}–${e.slot.to ?? L("وقت النهاية غير محدد", "end time not set")}` : null;
    return [sec, slot, e.customer, e.invoice].filter(Boolean).join(" · ");
  };
  const pickedEntries = existingForPicked ? manualEntries(existingForPicked) : [];

  // List view: open the day so the partner chooses the exact record (never a blind delete).
  const removeById = (id: string) => {
    const row = items.find((r) => r.id === id);
    if (!row || isPastDate(row.date) || row.booking_id) return;
    const [y, m, d] = row.date.split("-").map(Number);
    openDate(new Date(y, m - 1, d));
  };

  // Confirm a pending (محتمل) manual booking in one tap — flips the day and
  // its section statuses from pending to booked, without touching the invoice.
  const confirmById = async (id: string) => {
    const row = items.find((r) => r.id === id);
    if (!row) return;
    if (isPastDate(row.date)) {
      toast.error(L("لا يمكن تعديل حجز في تاريخ ماضٍ", "Cannot edit a past booking"));
      return;
    }
    if (row.booking_id) {
      toast.error(L("حجوزات المنصة تُؤكد من قائمة الطلبات.", "Platform bookings are confirmed from the orders list."));
      return;
    }
    if (row.status !== "pending") return;
    const patch: Record<string, unknown> = { status: "booked" };
    if (row.men_status === "pending") patch.men_status = "booked";
    if (row.women_status === "pending") patch.women_status = "booked";
    const { error } = await availabilityService.updateAvailabilityById(id, patch as never);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(L("تم تأكيد الحجز", "Booking confirmed"));
    load();
  };

  // Stats for the small header chips
  const stats = useMemo(() => {
    const today = formatDate(new Date());
    const upcoming = items.filter((i) => i.date >= today);
    return {
      booked: upcoming.filter((i) => i.status === "booked").length,
      pending: upcoming.filter((i) => i.status === "pending").length,
      blocked: upcoming.filter((i) => i.status === "blocked").length,
    };
  }, [items]);

  const sortedItems = useMemo(() => [...items].sort((a, b) => a.date.localeCompare(b.date)), [items]);

  // Does this vendor serve men/women sections independently? The database only
  // fills men_status/women_status for dual-section categories (halls,
  // photographers), so the split view follows the data, never a UI guess.
  const hasSections = useMemo(() => vendorHasSections(items), [items]);

  // Day colouring. Section-based trades keep the shared availability rules;
  // hourly trades are coloured from the booking feed, because one two-hour
  // session must never paint the whole day as closed.
  const dayModifiers = useMemo(() => {
    const base = dayBuckets(items, formatDate(new Date()));
    if (!hourly) return base;
    const toDate = (key: string) => {
      const [y, m, d] = key.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const blocked = items.filter((i) => i.status === "blocked" && !i.booking_id).map((i) => toDate(i.date));
    const blockedKeys = new Set(items.filter((i) => i.status === "blocked" && !i.booking_id).map((i) => i.date));
    const booked: Date[] = [];
    const pending: Date[] = [];
    const partial: Date[] = [];
    feedByDate.forEach((list, key) => {
      if (blockedKeys.has(key)) return;
      const free = dayFreeWindows(list);
      const anyConfirmed = list.some((r) => r.status !== "pending");
      if (free.length > 0) partial.push(toDate(key));
      else if (anyConfirmed) booked.push(toDate(key));
      else pending.push(toDate(key));
    });
    return { ...base, blocked, booked, pending, partial, menBooked: [], womenBooked: [], menPending: [], womenPending: [] };
  }, [items, hourly, feedByDate]);

  // Sessions and free windows of the selected day (hourly trades only).
  const pickedKey = picked ? formatDate(picked) : null;
  const pickedSlots = pickedKey ? daySlots(feedByDate.get(pickedKey)) : [];
  const pickedFree = pickedKey ? dayFreeWindows(feedByDate.get(pickedKey)) : [];


  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-arabic text-2xl font-semibold text-foreground">
            {hourly ? (category === "photography" ? L("تقويم الجلسات والمواعيد", "Sessions & Appointments Calendar") : L("تقويم المواعيد", "Appointments Calendar")) : L("تقويم الحجوزات", "Bookings Calendar")}
          </h2>
          <p className="mt-1 text-sm text-foreground/65">
            {hourly ? (
              <>
                {L("اضغط على أي يوم لإضافة", "Click any day to add")} <span className="font-bold text-primary">{L("موعد جديد", "new appointment")}</span> {L("بوقت بداية ونهاية. اليوم\n                يتحمل أكثر من موعد، والنظام يمنع تعارض الأوقات فقط.", "with a start and end time. A day\n                can accommodate multiple appointments, and the system only prevents time conflicts.")}
              </>
            ) : (
              <>
                {L("اضغط على أي يوم لإضافة", "Click any day to add")} <span className="font-bold text-primary">{L("حجز محتمل", "Potential booking")}</span>،{" "}
                <span className="font-bold text-primary">{L("حجز مؤكد", "Confirmed booking")}</span>{L("، أو حجبه. الحجوزات القادمة من المنصة تُضاف\n                تلقائياً ويمكن التعرف عليها بختم خاص.", "or block it. Platform bookings are added\n                automatically and can be identified by a special stamp.")}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge className="gap-1.5 rounded-full bg-primary px-3 py-1.5 text-primary-foreground">
            <CheckCircle2 className="h-3.5 w-3.5" /> {L("مؤكد:", "Confirmed:")} {stats.booked}
          </Badge>
          <Badge className="gap-1.5 rounded-full bg-amber-500 px-3 py-1.5 text-white">
            <Clock className="h-3.5 w-3.5" /> {L("محتمل:", "Potential:")} {stats.pending}
          </Badge>
          <Badge variant="secondary" className="gap-1.5 rounded-full px-3 py-1.5">
            <Ban className="h-3.5 w-3.5" /> {L("محجوب:", "Blocked:")} {stats.blocked}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[auto,1fr]">
        {/* Interactive calendar — click any day to open the sheet */}
        <div className="rounded-3xl border border-border bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarDays className="h-4 w-4 text-primary" />
            {L("اختر اليوم لإدارته", "Select the day to manage it")}
          </div>
          <Calendar
            mode="single"
            selected={picked}
            onSelect={(d) => d && openDate(d)}
            disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
            modifiers={dayModifiers}
            modifiersClassNames={{
              blocked: "!bg-foreground/15 !text-foreground line-through",
              booked: "!bg-primary !text-primary-foreground font-bold",
              pending: "!bg-amber-500/80 !text-white font-bold",
              partial: "!bg-primary/25 !text-foreground ring-1 ring-inset ring-primary font-bold",
              menBooked: "!bg-gradient-to-l !from-blue-500 !from-50% !to-transparent !to-50% font-bold",
              womenBooked: "!bg-gradient-to-r !from-purple-500 !from-50% !to-transparent !to-50% font-bold",
              menPending: "!bg-gradient-to-l !from-amber-500 !from-50% !to-transparent !to-50% font-bold",
              womenPending: "!bg-gradient-to-r !from-orange-400 !from-50% !to-transparent !to-50% font-bold",
              freeToday: "!bg-cream !text-foreground ring-2 ring-inset ring-amber-400 font-bold",
            }}
            classNames={{ day_today: "font-bold" }}

            className="pointer-events-auto rounded-2xl border border-border/60 bg-background p-3"
          />
          <Button
            onClick={() => openDate(new Date())}
            className="mt-4 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="me-2 h-4 w-4" /> {hourly ? L("أضف موعداً اليوم", "Add an appointment today") : L("أضف حدثاً اليوم", "Add an event today")}
          </Button>
          <div className="mt-4 space-y-1.5 text-xs text-foreground/70">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm border border-border bg-background" /> {L("يوم متاح بالكامل", "Day fully available")}
            </div>
            {hourly ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-primary/25 ring-1 ring-inset ring-primary" /> {L("يوجد موعد + فترات\n                  متاحة", "Appointment + available\n                  slots")}
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-primary" /> {L("اليوم ممتلئ بالمواعيد", "Day fully booked")}
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-amber-500/80" /> {L("طلب بانتظار التأكيد", "Request awaiting confirmation")}
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-foreground/20" /> {L("اليوم محجوب يدوياً", "Day manually blocked")}
                </div>
                <p className="pt-1 text-[11px] leading-relaxed text-foreground/55">
                  {L("اليوم الذي فيه موعد يبقى متاحاً لمواعيد أخرى — اضغط على التاريخ لعرض الفترات المشغولة والمتاحة وإضافة\n                  موعد جديد.", "A day with an appointment remains available for other appointments — click the date to view busy and available slots and add\n                  a new appointment.")}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-primary" /> {L("القسمان محجوزان", "Both sections booked")}
                </div>
                {hasSections && (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-gradient-to-l from-blue-500 from-50% to-transparent to-50% ring-1 ring-border" /> {L("قسم الرجال محجوز", "Men's section booked")}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-gradient-to-r from-purple-500 from-50% to-transparent to-50% ring-1 ring-border" /> {L("قسم النساء محجوز", "Women's section booked")}
                    </div>
                  </>
                )}
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-amber-500/80" /> {L("طلب غير مؤكد", "Unconfirmed request")}
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-foreground/20" /> {L("محجوب يدوياً", "Manually blocked")}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Upcoming list */}
        <div className="rounded-3xl border border-border bg-card p-6 shadow-card">
          <div className="mb-4 flex items-center justify-between text-sm">
            <span className="font-semibold text-foreground">{L("التواريخ المُدارة", "Managed dates")}</span>
            <span className="text-xs text-foreground/55">{items.length} {L("عنصر", "item")}</span>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-10 text-foreground/50">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-muted/30 py-12 text-center text-sm text-foreground/55">
              <Sparkles className="mx-auto mb-2 h-5 w-5 text-primary/60" />
              {L("تقويمك مفتوح بالكامل — اضغط أي يوم في التقويم لإضافة حجز.", "Your calendar is fully open — click any day on the calendar to add a booking.")}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              <AnimatePresence initial={false}>
                {sortedItems.map((it) => {
                  const meta = STATUS_META[it.status];
                  const Icon = meta.icon;
                  const detail = parseMeta(it.note);
                  const fromPlatform = !!it.booking_id;
                  const isPast = isPastDate(it.date);
                  return (
                    <motion.li
                      key={it.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="group flex items-center justify-between gap-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!isPast) {
                            const [y, m, d] = it.date.split("-").map(Number);
                            openDate(new Date(y, m - 1, d));
                          }
                        }}
                        disabled={isPast}
                        className="flex flex-1 items-center gap-3 rounded-xl px-2 py-1 text-start transition-colors hover:bg-muted/40 disabled:cursor-default disabled:hover:bg-transparent"
                      >
                        <span className={`grid h-10 w-10 place-items-center rounded-xl ${meta.color}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{fmtAr(it.date)}</span>
                            {fromPlatform && (
                              <Badge variant="outline" className="rounded-full border-primary/40 text-[10px] text-primary">
                                <Sparkles className="me-1 h-2.5 w-2.5" /> {L("من المنصة", "From platform")}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-foreground/60">
                            {detail?.customer_name
                              ? `${detail.customer_name}${detail.amount ? ` · ${detail.amount.toLocaleString("en-US")} ` : ""}`
                              : detail?.label || detail?.text || meta.label}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5">
                        <Badge className={`rounded-full font-normal ${meta.color}`}>{meta.label}</Badge>
                        {isPast && <Badge variant="outline" className="rounded-full text-muted-foreground">{L("للعرض فقط", "View only")}</Badge>}
                        {!isPast && !fromPlatform && it.status === "pending" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => confirmById(it.id)}
                            className="h-8 rounded-full border-primary/40 px-3 text-xs text-primary hover:bg-primary/10"
                          >
                            <CheckCircle2 className="me-1 h-3.5 w-3.5" /> {L("تأكيد الحجز", "Confirm booking")}
                          </Button>
                        )}
                        {!isPast && !fromPlatform && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeById(it.id)}
                            className="h-8 w-8 text-destructive opacity-0 transition-opacity hover:bg-destructive/10 group-hover:opacity-100"
                            aria-label={L("خيارات الإلغاء", "Cancel options")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </div>

      {/* Day editor sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="max-h-[90vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-3xl" dir={L("rtl", "ltr")}>
          <SheetHeader className="text-start">
            <SheetTitle className="flex items-center gap-2 font-arabic text-xl">
              <CalendarDays className="h-5 w-5 text-primary" />
              {picked ? fmtAr(formatDate(picked)) : L("إدارة اليوم", "Manage Day")}
            </SheetTitle>
            <SheetDescription>
              {isPlatformBooking
                ? L("هذا اليوم مرتبط بحجز من منصة TKLH — للعرض فقط.", "This day is linked to a booking from the TKLH platform — view only.")
                : L("اختر نوع الحدث وعب التفاصيل التي تساعدك على متابعة العميل.", "Choose the event type and fill in details to help you track the client.")}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-5">
            {wizard && (
              <ol className="grid grid-cols-3 gap-1.5">
                {[hourly ? "الموعد والتوقيت" : "الموعد والقسم", "العميل والمبلغ", "المراجعة والحفظ"].map((l, i) => (
                  <li
                    key={l}
                    className={`rounded-xl border px-2 py-1.5 text-center text-[11px] font-bold ${
                      step === i + 1
                        ? "border-primary bg-primary text-primary-foreground"
                        : step > i + 1
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border bg-card text-foreground/60"
                    }`}
                  >
                    {i + 1}. {l}
                  </li>
                ))}
              </ol>
            )}
            {/* Hourly trades: what is already booked this day and what is still free */}
            {hourly && showStep(1) && (pickedSlots.length > 0 || pickedFree.length > 0) && (
              <div className="rounded-2xl border border-border bg-background/60 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary" /> {L("مواعيد هذا اليوم", "Appointments for this day")}
                </div>
                {pickedSlots.length === 0 ? (
                  <p className="text-[11px] text-foreground/60">{L("لا توجد مواعيد — اليوم متاح بالكامل.", "No appointments — day is fully available.")}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {pickedSlots.map((s, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 text-[11px] text-foreground/75">
                        <span dir="ltr" className="font-bold text-foreground">
                          {s.from}
                          {s.to ? ` – ${s.to}` : ""}
                        </span>
                        <span className="truncate">{s.label ?? L("موعد", "Appointment")}</span>
                        <Badge
                          variant="outline"
                          className={
                            s.status === "pending"
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-700"
                              : "border-primary/30 bg-primary/10 text-primary"
                          }
                        >
                          {s.status === "pending" ? L("بانتظار التأكيد", "Awaiting confirmation") : L("مؤكد", "Confirmed")}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {pickedFree.length > 0 && (
                  <p className="mt-2 text-[11px] leading-relaxed text-foreground/60">
                    {L("الفترات المتاحة:", "Available slots:")}{" "}
                    {pickedFree.map((w, i) => (
                      <span key={i} dir="ltr" className="font-bold text-primary">
                        {i > 0 ? " · " : ""}
                        {w.from} – {w.to}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            )}
            {showStep(1) && (<>
            {/* Status picker */}
            <div>
              <Label className="mb-2 block text-xs font-semibold text-foreground/70">{L("نوع اليوم", "Day type")}</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["pending", "booked", "blocked"] as const).map((s) => {
                  const m = STATUS_META[s];
                  const active = form.status === s;
                  const Icon = m.icon;
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={isPlatformBooking}
                      onClick={() => setForm((f) => ({ ...f, status: s }))}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 transition-all ${
                        active
                          ? `${m.color} border-transparent shadow-md`
                          : "border-border bg-background text-foreground/70 hover:border-primary/50"
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="text-xs font-bold">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section picker — only for vendors serving men and women separately */}
            {form.status !== "blocked" && !hourly && (
              <div>
                <Label className="mb-2 block text-xs font-semibold text-foreground/70">
                  {L("هل الحجز قسمين (رجال/نساء) أو قسم واحد؟", "Is the booking two sections (men/women) or one section?")}
                </Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["both", "men", "women"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={isPlatformBooking}
                      onClick={() => setForm((f) => ({ ...f, section: s }))}
                      className={`rounded-2xl border p-3 text-xs font-bold transition-all ${
                        form.section === s
                          ? "border-transparent bg-primary text-primary-foreground shadow-md"
                          : "border-border bg-background text-foreground/70 hover:border-primary/50"
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      {SECTION_LABEL[s]}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-foreground/55">
                  {L("«قسم واحد» يحجز اليوم كامل. اختيار الرجال أو النساء يترك القسم الآخر متاحاً للعملاء في نفس التاريخ.", "One section\" books the entire day. Choosing men or women leaves the other section available to clients on the same date.")}
                </p>
              </div>
            )}

            </>)}

            {/* Customer details — hidden when blocked */}
            {showStep(2) && form.status !== "blocked" && (
              <>
                <div>
                  <Label htmlFor="cust-name" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                    <User className="h-3.5 w-3.5" /> {L("اسم العميل", "Client Name")}
                  </Label>
                  <Input
                    id="cust-name"
                    value={form.customer_name}
                    onChange={(e) => setForm((f) => ({ ...f, customer_name: e.target.value }))}
                    placeholder={L("مثال: عائلة الشمري", "Example: Al-Shammari family")}
                    disabled={isPlatformBooking}
                  />
                </div>

                <div className={hourly ? "grid grid-cols-2 gap-3" : "grid grid-cols-1 gap-3"}>
                  <div>
                    <Label htmlFor="cust-phone" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                      <Phone className="h-3.5 w-3.5" /> {L("الجوال", "Mobile")}
                    </Label>
                    <Input
                      id="cust-phone"
                      dir="ltr"
                      inputMode="tel"
                      value={form.customer_phone}
                      onChange={(e) => setForm((f) => ({ ...f, customer_phone: e.target.value }))}
                      placeholder="+9665XXXXXXXX"
                      disabled={isPlatformBooking}
                    />
                  </div>
                  {hourly && (
                  <div>
                    <Label htmlFor="event-time" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                      <Clock className="h-3.5 w-3.5" /> {L("وقت البداية", "Start time")}
                    </Label>
                    <Input
                      id="event-time"
                      type="time"
                      dir="ltr"
                      value={form.event_time}
                      onChange={(e) => setForm((f) => ({ ...f, event_time: e.target.value }))}
                      disabled={isPlatformBooking}
                    />
                  </div>
                  )}
                </div>

                {hourly && (
                  <div>
                    <Label htmlFor="end-time" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                      <Clock className="h-3.5 w-3.5" /> {L("وقت الانتهاء", "End time")}
                    </Label>
                    <Input
                      id="end-time"
                      type="time"
                      dir="ltr"
                      value={form.end_time}
                      onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
                      disabled={isPlatformBooking}
                    />
                    <p className="mt-1.5 text-[11px] text-foreground/55">
                      {L("يمكنك إضافة أكثر من حجز في نفس اليوم بأوقات مختلفة — النظام يمنع تعارض الأوقات.", "You can add more than one booking on the same day at different times — the system prevents time conflicts.")}
                    </p>
                  </div>
                )}

                <div>
                  <Label className="mb-2 block text-xs font-semibold text-foreground/70">{L("نوع المناسبة", "Event type")}</Label>
                  <div className="flex flex-wrap gap-2">
                    {EVENT_TYPES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        disabled={isPlatformBooking}
                        onClick={() => setForm((f) => ({ ...f, event_type: t }))}
                        className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all ${
                          form.event_type === t
                            ? "border-transparent bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground/70 hover:border-primary/50"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        {L(t, EVENT_EN[t] ?? t)}
                      </button>
                    ))}
                  </div>
                </div>

                {pkgs.length > 0 && (
                  <div>
                    <Label className="mb-2 block text-xs font-semibold text-foreground/70">{L("اختر باقة جاهزة", "Choose a ready package")}</Label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {pkgs.map((p) => {
                        const on = form.package_id === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={isPlatformBooking}
                            onClick={() =>
                              setForm((f) =>
                                on
                                  ? { ...f, package_id: "", package_label: "" }
                                  : { ...f, package_id: p.id, package_label: p.name, amount: String(p.price) },
                              )
                            }
                            className={`rounded-2xl border p-3 text-start transition-all ${
                              on ? "border-primary bg-primary/5 ring-2 ring-primary" : "border-border bg-background hover:border-primary/50"
                            } disabled:opacity-60`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-bold text-foreground">{p.name}</span>
                              {on && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
                            </div>
                            <div className="mt-1 text-base font-black text-primary">
                              {Number(p.price).toLocaleString("en-US")} {L("ر.س", "SAR")}
                            </div>
                            <div className="text-[10px] font-semibold text-muted-foreground">
                              {form.vat_applicable ? L("شامل الضريبة 15%", "Including 15% VAT") : L("غير شامل الضريبة", "Excluding VAT")}
                            </div>
                            {p.description && <p className="mt-1 line-clamp-2 text-[11px] text-foreground/60">{p.description}</p>}
                            {p.includes?.length > 0 && (
                              <ul className="mt-1 space-y-0.5 text-[11px] text-foreground/70">
                                {p.includes.slice(0, 4).map((i) => <li key={i}>• {i}</li>)}
                              </ul>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <Label htmlFor="pkg" className="mb-1.5 block text-xs font-semibold text-foreground/70">
                    {L("الباقة / الخدمة", "Package / Service")}
                  </Label>
                  <Input
                    id="pkg"
                    value={form.package_label}
                    onChange={(e) => setForm((f) => ({ ...f, package_label: e.target.value }))}
                    placeholder={L("مثال: باقة رويال + ضيافة", "Example: Royal Package + Hospitality")}
                    disabled={isPlatformBooking}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="amount" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                      <Banknote className="h-3.5 w-3.5" /> {L("السعر", "Price")}
                    </Label>
                    <Input
                      id="amount"
                      type="number"
                      inputMode="numeric"
                      value={form.amount}
                      onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                      placeholder="15000"
                      disabled={isPlatformBooking}
                    />
                  </div>
                  <div>
                    <Label htmlFor="discount" className="mb-1.5 block text-xs font-semibold text-foreground/70">
                      {L("الخصم (%)", "Discount (%)")}
                    </Label>
                    <Input
                      id="discount"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="99"
                      value={form.discount}
                      onChange={(e) => setForm((f) => ({ ...f, discount: e.target.value }))}
                      placeholder="0"
                      disabled={isPlatformBooking}
                    />
                  </div>
                </div>

                <div>
                  <Label className="mb-2 block text-xs font-semibold text-foreground/70">{L("حالة الدفع", "Payment Status")}</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["unpaid", "deposit", "paid"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        disabled={isPlatformBooking}
                        onClick={() => setForm((f) => ({ ...f, payment_status: p }))}
                        className={`rounded-2xl border p-2.5 text-xs font-bold transition-all ${
                          form.payment_status === p
                            ? "border-transparent bg-primary text-primary-foreground shadow-md"
                            : "border-border bg-background text-foreground/70 hover:border-primary/50"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        {PAYMENT_LABEL[p]}
                      </button>
                    ))}
                  </div>
                </div>

                {form.payment_status === "deposit" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="deposit-amount" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                        <Banknote className="h-3.5 w-3.5" /> {L("مبلغ العربون", "Down Payment Amount")}
                      </Label>
                      <Input
                        id="deposit-amount"
                        type="number"
                        min="0"
                        inputMode="numeric"
                        value={form.deposit_amount}
                        onChange={(e) => setForm((f) => ({ ...f, deposit_amount: e.target.value }))}
                        placeholder={L("مثال: 3000", "Example: 3000")}
                        disabled={isPlatformBooking}
                      />
                    </div>
                    <div>
                      <Label htmlFor="final-payment-date" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                        <CalendarDays className="h-3.5 w-3.5" /> {L("موعد تسليم الدفعة الأخيرة", "Final Payment Due Date")}
                      </Label>
                      <Input
                        id="final-payment-date"
                        type="date"
                        dir="ltr"
                        value={form.final_payment_due_date}
                        onChange={(e) => setForm((f) => ({ ...f, final_payment_due_date: e.target.value }))}
                        disabled={isPlatformBooking}
                      />
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-semibold text-foreground/70">
                  <input
                    type="checkbox"
                    checked={form.vat_applicable}
                    disabled={isPlatformBooking}
                    onChange={(e) => setForm((f) => ({ ...f, vat_applicable: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {L("المبلغ شامل ضريبة القيمة المضافة 15%", "Amount includes 15% VAT")}
                </label>

                {pricing.gross > 0 && (
                  <div className="rounded-2xl border border-border bg-muted/40 p-3 text-[11px] font-semibold text-foreground/70">
                    <div className="flex justify-between"><span>{L("السعر", "Price")}</span><span>{pricing.gross.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span>{L("الخصم (", "Discount (")}{pricing.pct}%)</span><span>-{pricing.discount.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span>{L("الصافي قبل الضريبة", "Net before tax")}</span><span>{pricing.subtotal.toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span>{L("ضريبة 15%", "15% VAT")}</span><span>{pricing.vat.toLocaleString("en-US")}</span></div>
                    <div className="mt-1 flex justify-between border-t border-border pt-1 text-xs font-black text-primary">
                      <span>{L("الإجمالي", "Total")}</span><span>{pricing.net.toLocaleString("en-US")}</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {wizard && step === 3 && (
              <div className="rounded-2xl border border-border bg-muted/40 p-3 text-xs font-semibold text-foreground/80">
                <div className="flex justify-between"><span>{L("التاريخ", "Date")}</span><span>{picked ? fmtAr(formatDate(picked)) : "—"}</span></div>
                {hourly ? (
                  <div className="flex justify-between">
                    <span>{L("الفترة الزمنية", "Time Slot")}</span>
                    <span>
                      {form.event_time || "—"}
                      {form.end_time ? ` – ${form.end_time}` : ""}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between"><span>{L("القسم", "Section")}</span><span>{SECTION_LABEL[form.section]}</span></div>
                )}
                <div className="flex justify-between"><span>{L("الحالة", "Status")}</span><span>{STATUS_META[form.status].label}</span></div>
                <div className="flex justify-between"><span>{L("العميل", "Client")}</span><span>{form.customer_name} · {form.customer_phone}</span></div>
                <div className="flex justify-between"><span>{L("المناسبة", "Event")}</span><span>{form.event_type} · {form.event_time}</span></div>
                {form.payment_status === "deposit" && (
                  <>
                    <div className="flex justify-between"><span>{L("مبلغ العربون", "Down Payment Amount")}</span><span>{Number(form.deposit_amount).toLocaleString("en-US")}</span></div>
                    <div className="flex justify-between"><span>{L("موعد الدفعة الأخيرة", "Last Payment Due Date")}</span><span>{form.final_payment_due_date}</span></div>
                  </>
                )}
                <div className="mt-1 flex justify-between border-t border-border pt-1 font-black text-primary"><span>{L("الإجمالي", "Total")}</span><span>{pricing.net.toLocaleString("en-US")}</span></div>
              </div>
            )}

            {showStep(3) && (<>
            <div>
              <Label htmlFor="label" className="mb-1.5 block text-xs font-semibold text-foreground/70">
                {L("عنوان مختصر (اختياري)", "Short title (optional)")}
              </Label>
              <Input
                id="label"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder={L("حجز خاص، صيانة، عرس آل ...", "Private booking, maintenance, ... wedding")}
                disabled={isPlatformBooking}
              />
            </div>

            <div>
              <Label htmlFor="note" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
                <StickyNote className="h-3.5 w-3.5" /> {L("ملاحظات", "Notes")}
              </Label>
              <Textarea
                id="note"
                value={form.text}
                onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
                placeholder={L("تفاصيل إضافية تساعدك على التحضير...", "Additional details to help you prepare...")}
                rows={3}
                disabled={isPlatformBooking}
              />
            </div>

            </>)}

            {/* Mandatory invoice for manual bookings — download only, no sending */}
            {lastInvoice && (
              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
                <div className="text-xs font-bold text-primary">
                  {L("الفاتورة", "Invoice")} {lastInvoice.invoice_number} {L("صادرة بمبلغ", "Issued for")} {Math.round(lastInvoice.total).toLocaleString("en-US")}
                </div>
                <p className="mt-1 text-[11px] text-foreground/60">
                  {L("حمّل ملف PDF وأرسله للعميل عبر واتساب يدوياً.", "Download PDF and send to client via WhatsApp manually.")}
                </p>
                <Button onClick={downloadInvoicePDF} className="mt-3 w-full bg-primary text-primary-foreground hover:bg-primary/90">
                  {L("تحميل الفاتورة PDF", "Download Invoice PDF")}
                </Button>
              </div>
            )}

            {wizard && step < 3 && (
              <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
                {step > 1 ? (
                  <Button variant="outline" onClick={() => setStep((s) => (s - 1) as 1 | 2)}>{L("السابق", "Previous")}</Button>
                ) : (
                  <Button variant="outline" onClick={() => setSheetOpen(false)}>{L("إلغاء", "Cancel")}</Button>
                )}
                <Button onClick={nextStep} className="bg-primary text-primary-foreground hover:bg-primary/90">{L("التالي", "Next")}</Button>
              </div>
            )}

            {/* Footer actions */}
            {(!wizard || step === 3) && (
            <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
              {wizard && (
                <Button variant="ghost" onClick={() => setStep(2)}>{L("السابق", "Previous")}</Button>
              )}
              {!isPlatformBooking && pickedEntries.length > 0 ? (
                <div className="flex flex-col items-start gap-1" data-testid="manual-entry-actions">
                  {pickedEntries.map((e) => (
                    <Button
                      key={e.key}
                      variant="ghost"
                      size="sm"
                      onClick={() => runEntry(e)}
                      disabled={submitting}
                      className="h-auto py-1 text-start text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="me-2 h-4 w-4 shrink-0" />
                      {e.kind === "booking" ? L("إلغاء الحجز اليدوي", "Cancel manual booking") : L("إزالة الإغلاق", "Remove closure")}
                      {entryLabel(e) && <span className="ms-1 text-xs text-muted-foreground">({entryLabel(e)})</span>}
                    </Button>
                  ))}
                </div>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                {existingForPicked && !isPlatformBooking && existingForPicked.status === "pending" && (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      await confirmById(existingForPicked.id);
                      setSheetOpen(false);
                    }}
                    disabled={submitting}
                    className="border-primary/40 text-primary hover:bg-primary/10"
                  >
                    <CheckCircle2 className="me-2 h-4 w-4" /> {L("تأكيد الحجز", "Confirm booking")}
                  </Button>
                )}
                {!isPlatformBooking && form.status !== "blocked" && existingForPicked?.status !== "pending" && (
                  <Button
                    onClick={() => {
                      setForm((f) => ({ ...f, status: "booked" }));
                      void save("booked");
                    }}
                    disabled={submitting}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <CheckCircle2 className="me-2 h-4 w-4" /> {L("تأكيد الحجز", "Confirm booking")}
                  </Button>
                )}
                <Button variant="outline" onClick={() => setSheetOpen(false)}>
                  {L("إلغاء", "Cancel")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => save()}
                  disabled={submitting || isPlatformBooking}
                  className="border-primary/40 text-primary hover:bg-primary/10"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isPlatformBooking ? (
                    <>
                      <Lock className="me-2 h-4 w-4" /> {L("غير قابل للتعديل", "Not editable")}
                    </>
                  ) : existingForPicked ? (
                    <>
                      <Unlock className="me-2 h-4 w-4" /> {L("تحديث", "Update")}
                    </>
                  ) : (
                    <>
                      <Plus className="me-2 h-4 w-4" /> {L("حفظ الحدث", "Save Event")}
                    </>
                  )}
                </Button>
              </div>
            </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};
