import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { paymentsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalCard, PortalTable, StatusChip } from "@/components/tekillah/vendor/portal/parts";
import type { ChipTone } from "@/components/tekillah/vendor/portal/tones";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Download, Plus, Receipt, TrendingUp, Calendar, Wallet, CheckCircle2, MessageCircle } from "lucide-react";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { renderInvoicePdf } from "@/components/tekillah/vendor/invoicePdf";

type PayState = "paid" | "deposit" | "unpaid" | "cancelled";
const payState = (inv: Invoice): PayState =>
  inv.status === "cancelled"
    ? "cancelled"
    : inv.status === "paid" || inv.status === "fully_paid"
      ? "paid"
      : inv.status === "deposit"
        ? "deposit"
        : "unpaid";
const PAY_LABEL: Record<PayState, string> = {
  paid: L("مدفوعة بالكامل", "Paid in Full"),
  deposit: L("مدفوع عربون", "Deposit Paid"),
  unpaid: L("غير مدفوعة", "Unpaid"),
  cancelled: L("ملغاة", "Canceled"),
};
const PAY_TONE: Record<PayState, ChipTone> = { paid: "confirmed", deposit: "pending", unpaid: "cancelled", cancelled: "plain" };
const remainingOf = (inv: Invoice) => {
  const st = payState(inv);
  if (st === "paid" || st === "cancelled") return 0;
  return Math.max(0, Number(inv.total) - Number(inv.paid_amount ?? 0));
};
const toWaNumber = (phone: string | null) => {
  const d = (phone ?? "").replace(/\D+/g, "");
  if (!d) return undefined;
  if (d.startsWith("966")) return d;
  if (d.startsWith("05")) return "966" + d.slice(1);
  if (d.startsWith("5") && d.length === 9) return "966" + d;
  return d;
};
import { toast } from "sonner";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

type Invoice = {
  id: string; invoice_number: string; customer_name: string | null; customer_phone: string | null;
  issue_date: string; subtotal: number; vat_amount: number; total: number; status: string; source: string; notes: string | null;
  vendor_vat_number?: string | null;
  paid_amount?: number | null; final_payment_due_date?: string | null;
  booking_id?: string | null;
};

const PartnerInvoicesPage = () => {
  const { vendor } = usePartnerVendor();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | PayState>("all");
  const [form, setForm] = useState({ customer_name: "", customer_phone: "", amount: "", deposit: "", due_date: "", notes: "" });

  const load = async () => {
    if (!vendor) return;
    const { data } = await paymentsService.listVendorInvoices(vendor.id);
    setInvoices(((data as unknown) as Invoice[]) || []);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [vendor]);

  const stats = invoices.reduce((acc, inv) => ({
    count: acc.count + 1, total: acc.total + Number(inv.total), vat: acc.vat + Number(inv.vat_amount),
  }), { count: 0, total: 0, vat: 0 });

  const receivable = invoices.reduce((a, inv) => a + remainingOf(inv), 0);
  const receivableCount = invoices.filter((inv) => remainingOf(inv) > 0).length;
  const counts = invoices.reduce((a, inv) => { a[payState(inv)]++; return a; }, { paid: 0, deposit: 0, unpaid: 0, cancelled: 0 } as Record<PayState, number>);
  const shown = filter === "all" ? invoices : invoices.filter((inv) => payState(inv) === filter);

  const markPaid = async (inv: Invoice) => {
    // Settles the invoice *and* the booking behind it, so the calendar stops
    // showing the day as "مدفوع عربون".
    const { error } = await paymentsService.settleInvoiceAndBooking(
      inv.id,
      Number(inv.total),
      inv.booking_id ?? null,
    );
    if (error) { toast.error(userMessage(error)); return; }
    toast.success(L("تم تسجيل سداد المتبقي", "Remaining Payment Recorded"));
    load();
  };

  const waLink = (inv: Invoice) => {
    const rem = remainingOf(inv);
    const lines = [
      L(`مرحباً ${inv.customer_name ?? ""}،`, `Hello ${inv.customer_name ?? ""},`),
      L(`فاتورتكم رقم ${inv.invoice_number} من ${vendor?.business_name ?? ""}`, `Your invoice number ${inv.invoice_number} from ${vendor?.business_name ?? ""}`),
      L(`الإجمالي: ${fmt(inv.total)} ريال`, `Total: ${fmt(inv.total)} SAR`),
      L(`الحالة: ${PAY_LABEL[payState(inv)]}`, `Status: ${PAY_LABEL[payState(inv)]}`),
      rem > 0 ? L(`المتبقي: ${fmt(rem)} ريال${inv.final_payment_due_date ? ` · موعد السداد: ${inv.final_payment_due_date}` : ""}`, `Remaining: ${fmt(rem)} SAR${inv.final_payment_due_date ? ` · Due: ${inv.final_payment_due_date}` : ""}`) : null,
      L("شكراً لاختياركم لنا.", "Thank you for choosing us."),
    ].filter(Boolean).join("\n");
    return buildWhatsappLink({ message: lines, number: toWaNumber(inv.customer_phone) ?? "" });
  };

  const create = async () => {
    if (!vendor) return;
    const amt = parseFloat(form.amount);
    if (!amt || amt <= 0) { toast.error(L("أدخل مبلغاً صحيحاً", "Enter a valid amount")); return; }
    const deposit = parseFloat(form.deposit || "0") || 0;
    if (deposit < 0 || deposit > amt) { toast.error(L("مبلغ العربون لا يمكن أن يتجاوز الإجمالي", "Deposit amount cannot exceed total")); return; }
    if (deposit > 0 && deposit < amt && !form.due_date) { toast.error(L("موعد تسليم الدفعة الأخيرة مطلوب", "Final payment due date is required")); return; }
    const subtotal = +(amt / 1.15).toFixed(2);
    const vat = +(amt - subtotal).toFixed(2);
    const { data: numData } = await paymentsService.nextInvoiceNumber();
    const paid = deposit > 0 ? deposit : amt;
    const { error } = await paymentsService.createVendorInvoice({
      vendor_id: vendor.id, invoice_number: numData as unknown as string,
      customer_name: form.customer_name || null, customer_phone: form.customer_phone || null,
      subtotal, vat_amount: vat, total: amt,
      status: paid >= amt ? "paid" : "deposit",
      paid_amount: paid,
      final_payment_due_date: paid < amt ? form.due_date || null : null,
      notes: form.notes || null, source: "manual",
      // Snapshot the vendor's tax number so every invoice carries it automatically
      vendor_vat_number: vendor.vat_number ?? null,
    } as never);
    if (error) { toast.error(userMessage(error)); return; }
    toast.success(L("تم إصدار الفاتورة", "Invoice Issued"));
    setForm({ customer_name: "", customer_phone: "", amount: "", deposit: "", due_date: "", notes: "" });
    setOpen(false); load();
  };

  const downloadPDF = (inv: Invoice) =>
    void renderInvoicePdf(inv, {
      id: vendor!.id,
      business_name: vendor?.business_name ?? "",
      category: vendor?.category,
      vat_number: vendor?.vat_number ?? null,
    }).catch(() => toast.error(L("تعذّر إنشاء ملف الفاتورة", "Failed to Create Invoice File")));

  return (
    <PortalLayout>
      <PortalHeader
        title={L("الفواتير الضريبية", "Tax Invoices")}
        subtitle={L("إصدار وأرشفة الفواتير الضريبية ZATCA", "Issue & Archive ZATCA Tax Invoices")}
        badge={L("ZATCA متوافق", "ZATCA Compliant")}
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><button type="button" className="tkpp-btn"><Plus /> {L(L("فاتورة جديدة", "New invoice"), "New invoice")}</button></DialogTrigger>
            <DialogContent dir={L("rtl", "ltr")}>
              <DialogHeader><DialogTitle>{L(L("إصدار فاتورة يدوية", "Issue Manual Invoice"), "Issue Manual Invoice")}</DialogTitle></DialogHeader>
              <div className="tkpp-form">
                <div><Label>{L(L("اسم العميل", "Client Name"), "Client Name")}</Label><Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>
                <div><Label>{L(L("الجوال", "Mobile"), "Mobile")}</Label><Input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} /></div>
                <div>
                  <Label>{L(L("المبلغ شامل الضريبة ()", "Amount Incl. Tax ()"), "Amount Incl. Tax ()")}</Label>
                  <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                  {form.amount && (
                    <p className="tkpp-hint">
                      {L("صافي:", "Net:")} {fmt(parseFloat(form.amount) / 1.15)} {L(" + ضريبة 15%:", "VAT + 15%:")} {fmt(parseFloat(form.amount) - parseFloat(form.amount) / 1.15)} 
                    </p>
                  )}
                </div>
                <div>
                  <Label>{L(L("مبلغ العربون المستلم — اتركه فارغاً إذا سُدّد كامل المبلغ", "Deposit amount received — Leave blank if full amount paid"), "Deposit amount received — Leave blank if full amount paid")}</Label>
                  <Input type="number" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })} />
                </div>
                {!!parseFloat(form.deposit || "0") && parseFloat(form.deposit) < parseFloat(form.amount || "0") && (
                  <div>
                    <Label>{L(L("موعد تسليم الدفعة الأخيرة", "Final Payment Due Date"), "Final Payment Due Date")}</Label>
                    <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
                    <p className="tkpp-hint">
                      {L("المتبقي:", "Remaining")} {fmt(parseFloat(form.amount) - parseFloat(form.deposit))} {L("ريال", "SAR")}
                    </p>
                  </div>
                )}
                <div><Label>{L(L("ملاحظات", "Notes"), "Notes")}</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
                <button type="button" className="tkpp-btn" onClick={create}>{L(L("إصدار", "Issue"), "Issue")}</button>
              </div>
            </DialogContent>
          </Dialog>
        }
      />
      <PortalSubnav items={REPORTS_SUBNAV} />
      <div className="tkpp-note tkpp-gap">
        <Receipt />
        <span>
          {L(L("الرقم الضريبي للمؤسسة", "Organization Tax ID"), "Organization Tax ID")}{" "}
          {vendor?.vat_number ? (
            <b dir="ltr" className="tkpp-mono">{vendor.vat_number}</b>
          ) : (
            <small>
              {L("غير مسجّل — أضِفه من صفحة «بياناتي» ليظهر تلقائياً في كل فاتورة.", "Not registered — add it from the \"My Data\" page to appear automatically on every invoice.")}
            </small>
          )}
        </span>
      </div>
      <div className="tkpp-kpis three">
        <PortalCard className="tkpp-kpi"><Receipt className="ic" /><span className="v">{fmt(stats.count)}</span><span className="l">{L(L("إجمالي الفواتير", "Total Invoices"), "Total Invoices")}</span></PortalCard>
        <PortalCard className="tkpp-kpi ink"><TrendingUp className="ic" /><span className="v">{fmt(stats.total)} </span><span className="l">{L(L("إجمالي القيمة", "Total Value"), "Total Value")}</span></PortalCard>
        <PortalCard className="tkpp-kpi"><Calendar className="ic" /><span className="v">{fmt(stats.vat)} </span><span className="l">{L(L("ضريبة محصلة", "Tax collected"), "Tax collected")}</span></PortalCard>
      </div>
      {receivable > 0 && (
        <div className="tkpp-note tkpp-gap" data-tone="warn">
          <Wallet />
          <span>
            {L("لديك", "You have")} {fmt(receivableCount)} {L("فواتير بمتبقي", "invoices with a remaining balance")} <b>{fmt(receivable)} {L("ريال", "SAR")}</b> {L("لم يُحصَّل بعد", "uncollected")}
          </span>
        </div>
      )}
      <div className="tkpp-sub">
        {(["all", "paid", "deposit", "unpaid", "cancelled"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>
            {k === "all" ? L(`الكل (${invoices.length})`, `All (${invoices.length})`) : `${PAY_LABEL[k]} (${counts[k]})`}
          </button>
        ))}
      </div>
      <PortalTable>
        <thead><tr><th>{L(L("رقم الفاتورة", "Invoice number"), "Invoice number")}</th><th>{L(L("التاريخ", "Date"), "Date")}</th><th>{L(L("العميل", "Client"), "Client")}</th><th className="num">{L(L("المبلغ", "Amount"), "Amount")}</th><th>{L(L("حالة السداد", "Payment status"), "Payment status")}</th><th>{L(L("المصدر", "Source"), "Source")}</th><th></th></tr></thead>
        <tbody>
          {invoices.length === 0 && <tr className="none"><td colSpan={7}>{L(L("لا توجد فواتير بعد. أصدر أول فاتورة 👆", "No invoices yet. Issue the first invoice 👆"), "No invoices yet. Issue the first invoice 👆")}</td></tr>}
          {shown.map((inv) => (
            <tr key={inv.id}>
              <td data-label={L("رقم الفاتورة", "Invoice number")} className="key">{inv.invoice_number}</td>
              <td data-label={L("التاريخ", "Date")}>{new Date(inv.issue_date).toLocaleDateString(L("ar-SA-u-nu-latn", "en-US"))}</td>
              <td data-label={L("العميل", "Client")}>{inv.customer_name || "-"}</td>
              <td data-label={L("المبلغ", "Amount")} className="num strong">{fmt(inv.total)} </td>
              <td data-label={L("حالة السداد", "Payment status")}>
                <div className="cell">
                  <StatusChip tone={PAY_TONE[payState(inv)]}>{payState(inv) === "cancelled" ? <s>{PAY_LABEL.cancelled}</s> : PAY_LABEL[payState(inv)]}</StatusChip>
                  {remainingOf(inv) > 0 && (
                    <small>
                      {L("المتبقي", "Remaining")} {fmt(remainingOf(inv))}{inv.final_payment_due_date ? L(` · حتى ${inv.final_payment_due_date}`, ` · By ${inv.final_payment_due_date}`) : ""}
                    </small>
                  )}
                </div>
              </td>
              <td data-label={L("المصدر", "Source")}><StatusChip tone="plain">{inv.source === "auto" ? L("تلقائي", "Automatic") : L("يدوي", "Manual")}</StatusChip></td>
              <td data-label="" className="acts">
                <div>
                  <button type="button" className="tkpp-btn gh sm" onClick={() => downloadPDF(inv)}><Download /> PDF</button>
                  {inv.customer_phone && (
                    <a className="tkpp-btn gh sm" href={waLink(inv)} target="_blank" rel="noopener noreferrer"><MessageCircle /> {L(L("واتساب", "WhatsApp"), "WhatsApp")}</a>
                  )}
                  {/* Platform invoices are settled by confirmed payments only. */}
                  {remainingOf(inv) > 0 && inv.source === "manual" && (
                    <button type="button" className="tkpp-btn sm" onClick={() => markPaid(inv)}><CheckCircle2 /> {L(L("تسجيل سداد المتبقي", "Record Remaining Payment"), "Record Remaining Payment")}</button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </PortalTable>
    </PortalLayout>
  );
};

export default PartnerInvoicesPage;
