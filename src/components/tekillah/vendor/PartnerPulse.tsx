import { L } from "@/i18n/bilingual";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CalendarX, Share2, Wallet } from "lucide-react";
import { bookingsService, paymentsService } from "@/domain";
import { buildWhatsappLink } from "@/lib/whatsapp";
import type { UnifiedBooking } from "@/domain/bookings/feed";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const iso = (d: Date) => d.toISOString().slice(0, 10);

type Inv = { status: string; total: number; paid_amount: number | null; final_payment_due_date: string | null };

interface Props {
  vendorId: string;
  businessName: string;
  bookings: UnifiedBooking[];
  /** Opens the day manager for a date (used to close / open today quickly). */
  onManageDate: (date: string) => void;
}

/** Overview "pulse": urgent requests, receivables due, and one-tap actions. */
export const PartnerPulse = ({ vendorId, businessName, bookings, onManageDate }: Props) => {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Inv[]>([]);

  useEffect(() => {
    let alive = true;
    paymentsService.listVendorInvoices(vendorId).then(({ data }) => {
      if (alive) setInvoices(((data as unknown) as Inv[]) ?? []);
    });
    return () => { alive = false; };
  }, [vendorId]);

  const today = iso(new Date());
  const weekEnd = iso(new Date(Date.now() + 7 * 864e5));

  const receivables = useMemo(() => {
    let dueSoon = 0, dueCount = 0, overdue = 0, total = 0;
    for (const inv of invoices) {
      if (inv.status === "paid" || inv.status === "fully_paid") continue;
      const rem = Math.max(0, Number(inv.total) - Number(inv.paid_amount ?? 0));
      if (rem <= 0) continue;
      total += rem;
      const due = inv.final_payment_due_date;
      if (due && due < today) overdue += rem;
      else if (due && due <= weekEnd) { dueSoon += rem; dueCount++; }
    }
    return { dueSoon, dueCount, overdue, total };
  }, [invoices, today, weekEnd]);

  const pendingCount = bookings.filter((b) => b.status === "pending" && b.event_date >= today).length;

  // How long the oldest request has been waiting — anything past 12 hours is
  // flagged as late instead of a plain reminder.
  const [oldestPendingAt, setOldestPendingAt] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    bookingsService.firstPendingForVendor(vendorId).then(({ data }) => {
      if (alive) setOldestPendingAt((data as { created_at?: string } | null)?.created_at ?? null);
    });
    return () => { alive = false; };
  }, [vendorId, pendingCount]);

  const waitingHours = oldestPendingAt
    ? Math.floor((Date.now() - new Date(oldestPendingAt).getTime()) / 36e5)
    : 0;
  const isLate = waitingHours >= 12;

  const shareLink = buildWhatsappLink({
    number: "",
    message: L(`احجز مناسبتك القادمة مع ${businessName} عبر منصة تِكله 🌿\n${window.location.origin}/v/${vendorId}`, `Book your next event with ${businessName} via Tekillah platform 🌿\n${window.location.origin}/v/${vendorId}`),
  });

  return (
    <div className="space-y-3">
      {pendingCount > 0 && (
        <button
          onClick={() => navigate("/partner/bookings?tab=requests")}
          className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-start ${
            isLate
              ? "border-destructive/40 bg-destructive/10"
              : "border-booking-pending/40 bg-booking-pending/10"
          }`}
        >
          <AlertTriangle className={`h-5 w-5 shrink-0 ${isLate ? "text-destructive" : "text-booking-pending"}`} />
          <span className="text-sm font-bold">
            {isLate
              ? L(`طلب حجز متأخر: بانتظار ردّك منذ ${waitingHours} ساعة (${pendingCount} طلب) — بادر بالرد الآن`, `Late booking request: Awaiting your response for ${waitingHours} hours (${pendingCount} requests) — Respond now`)
              : L(`لديك ${pendingCount} طلب حجز بانتظار ردّك — الرد السريع يحفظ لك العميل`, `You have ${pendingCount} booking requests awaiting your response — Prompt replies retain customers`)}
          </span>
        </button>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <button
          onClick={() => navigate("/partner/invoices")}
          className="rounded-2xl border border-border bg-card p-4 text-start md:col-span-1"
        >
          <div className="flex items-center gap-2 text-primary">
            <Wallet className="h-5 w-5" />
            <span className="text-sm font-black">{L(L("الدفعات المتبقية", "Remaining Payments"), "Remaining Payments")}</span>
          </div>
          <div className="mt-2 text-2xl font-black">{fmt(receivables.total)}</div>
          <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            <div>{L("مستحق هذا الأسبوع:", "Due this week:")} {fmt(receivables.dueSoon)} ({receivables.dueCount} {L("فاتورة)", "Invoice)")}</div>
            {receivables.overdue > 0 && (
              <div className="font-bold text-destructive">{L("متأخر السداد:", "Overdue:")} {fmt(receivables.overdue)}</div>
            )}
          </div>
        </button>

        <button
          onClick={() => onManageDate(today)}
          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-start"
        >
          <CalendarX className="h-5 w-5 text-primary" />
          <div>
            <div className="text-sm font-black">{L(L("إغلاق أو فتح يوم اليوم", "Close or Open Today's Day"), "Close or Open Today's Day")}</div>
            <div className="text-xs text-muted-foreground">{L(L("إدارة توفر اليوم بضغطة", "Manage Day Availability with one click"), "Manage Day Availability with one click")}</div>
          </div>
        </button>

        <a
          href={shareLink}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-start"
        >
          <Share2 className="h-5 w-5 text-primary" />
          <div>
            <div className="text-sm font-black">{L(L("مشاركة عبر واتساب", "Share via WhatsApp"), "Share via WhatsApp")}</div>
            <div className="text-xs text-muted-foreground">{L(L("أرسل رابط الحجز لعملائك", "Send booking link to clients"), "Send booking link to clients")}</div>
          </div>
        </a>
      </div>
    </div>
  );
};
