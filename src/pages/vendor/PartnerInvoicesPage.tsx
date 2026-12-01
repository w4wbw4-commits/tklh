import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { paymentsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
const PAY_CLASS: Record<PayState, string> = {
  paid: "bg-primary/10 text-primary",
  deposit: "bg-booking-pending/15 text-booking-pending",
  unpaid: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground line-through",
};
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
  const counts = invoices.reduce((a, inv) => { a[payState(inv)]++; return a; }, { paid: 0, deposit: 0, unpaid: 0 } as Record<PayState, number>);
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
            <DialogTrigger asChild><Button><Plus className="ml-2 h-4 w-4" /> {L(L("فاتورة جديدة", "New invoice"), "New invoice")}</Button></DialogTrigger>
            <DialogContent dir={L("rtl", "ltr")}>
              <DialogHeader><DialogTitle>{L(L("إصدار فاتورة يدوية", "Issue Manual Invoice"), "Issue Manual Invoice")}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>{L(L("اسم العميل", "Client Name"), "Client Name")}</Label><Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>
                <div><Label>{L(L("الجوال", "Mobile"), "Mobile")}</Label><Input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} /></div>
                <div>
                  <Label>{L(L("المبلغ شامل الضريبة ()", "Amount Incl. Tax ()"), "Amount Incl. Tax ()")}</Label>
                  <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                  {form.amount && (
                    <p className="mt-1 text-xs text-muted-foreground">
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
                    <p className="mt-1 text-xs text-muted-foreground">
                      {L("المتبقي:", "Remaining")} {fmt(parseFloat(form.amount) - parseFloat(form.deposit))} {L("ريال", "SAR")}
                    </p>
                  </div>
                )}
                <div><Label>{L(L("ملاحظات", "Notes"), "Notes")}</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
                <Button onClick={create} className="w-full">{L(L("إصدار", "Issue"), "Issue")}</Button>
              </div>
            </DialogContent>
          </Dialog>
        }
      />
      <PortalSubnav items={REPORTS_SUBNAV} />
      <Card className="mb-4 flex flex-wrap items-center gap-2 p-4 text-xs">
        <span className="font-bold text-muted-foreground">{L(L("الرقم الضريبي للمؤسسة", "Organization Tax ID"), "Organization Tax ID")}</span>
        {vendor?.vat_number ? (
          <span dir="ltr" className="font-mono font-black text-primary">{vendor.vat_number}</span>
        ) : (
          <span className="text-muted-foreground">
            {L("غير مسجّل — أضِفه من صفحة «بياناتي» ليظهر تلقائياً في كل فاتورة.", "Not registered — add it from the \"My Data\" page to appear automatically on every invoice.")}
          </span>
        )}
      </Card>
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-5"><Receipt className="h-5 w-5 text-primary" /><div className="mt-3 text-2xl font-black">{fmt(stats.count)}</div><div className="mt-1 text-xs font-bold text-muted-foreground">{L(L("إجمالي الفواتير", "Total Invoices"), "Total Invoices")}</div></Card>
        <Card className="border-primary bg-primary p-5 text-primary-foreground"><TrendingUp className="h-5 w-5 text-secondary" /><div className="mt-3 text-2xl font-black">{fmt(stats.total)} </div><div className="mt-1 text-xs font-bold text-primary-foreground/70">{L(L("إجمالي القيمة", "Total Value"), "Total Value")}</div></Card>
        <Card className="p-5"><Calendar className="h-5 w-5 text-primary" /><div className="mt-3 text-2xl font-black">{fmt(stats.vat)} </div><div className="mt-1 text-xs font-bold text-muted-foreground">{L(L("ضريبة محصلة", "Tax collected"), "Tax collected")}</div></Card>
      </div>
      {receivable > 0 && (
        <Card className="mb-4 flex items-center gap-3 border-booking-pending/40 bg-booking-pending/10 p-4">
          <Wallet className="h-5 w-5 text-booking-pending" />
          <div className="text-sm font-bold">
            {L("لديك", "You have")} {fmt(receivableCount)} {L("فواتير بمتبقي", "invoices with a remaining balance")} <span className="font-black">{fmt(receivable)} {L("ريال", "SAR")}</span> {L("لم يُحصَّل بعد", "uncollected")}
          </div>
        </Card>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        {(["all", "paid", "deposit", "unpaid", "cancelled"] as const).map((k) => (
          <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} onClick={() => setFilter(k)}>
            {k === "all" ? L(`الكل (${invoices.length})`, `All (${invoices.length})`) : `${PAY_LABEL[k]} (${counts[k]})`}
          </Button>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead className="border-b border-border bg-muted/60"><tr className="text-right text-xs font-black text-foreground/70"><th className="p-4">{L(L("رقم الفاتورة", "Invoice number"), "Invoice number")}</th><th className="p-4">{L(L("التاريخ", "Date"), "Date")}</th><th className="p-4">{L(L("العميل", "Client"), "Client")}</th><th className="p-4">{L(L("المبلغ", "Amount"), "Amount")}</th><th className="p-4">{L(L("حالة السداد", "Payment status"), "Payment status")}</th><th className="p-4">{L(L("المصدر", "Source"), "Source")}</th><th className="p-4"></th></tr></thead>
            <tbody>
              {invoices.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-muted-foreground">{L(L("لا توجد فواتير بعد. أصدر أول فاتورة 👆", "No invoices yet. Issue the first invoice 👆"), "No invoices yet. Issue the first invoice 👆")}</td></tr>}
              {shown.map((inv) => (
                <tr key={inv.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                  <td data-label={L("رقم الفاتورة", "Invoice number")} className="p-4 font-mono font-bold text-primary">{inv.invoice_number}</td>
                  <td data-label={L("التاريخ", "Date")} className="p-4 text-muted-foreground">{new Date(inv.issue_date).toLocaleDateString(L("ar-SA", "en-US"))}</td>
                  <td data-label={L("العميل", "Client")} className="p-4">{inv.customer_name || "-"}</td>
                  <td data-label={L("المبلغ", "Amount")} className="p-4 font-black">{fmt(inv.total)} </td>
                  <td data-label={L("حالة السداد", "Payment status")} className="p-4">
                    <span className={`rounded-full px-2 py-1 text-[10px] font-black ${PAY_CLASS[payState(inv)]}`}>{PAY_LABEL[payState(inv)]}</span>
                    {remainingOf(inv) > 0 && (
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {L("المتبقي", "Remaining")} {fmt(remainingOf(inv))}{inv.final_payment_due_date ? L(` · حتى ${inv.final_payment_due_date}`, ` · By ${inv.final_payment_due_date}`) : ""}
                      </div>
                    )}
                  </td>
                  <td data-label={L("المصدر", "Source")} className="p-4"><span className="rounded-full bg-secondary px-2 py-1 text-[10px] font-black text-primary-deep">{inv.source === "auto" ? L("تلقائي", "Automatic") : L("يدوي", "Manual")}</span></td>
                  <td data-label="" className="p-4">
                    <div className="flex flex-wrap gap-1">
                      <Button size="sm" variant="ghost" onClick={() => downloadPDF(inv)} className="text-primary"><Download className="ml-1 h-4 w-4" /> PDF</Button>
                      {inv.customer_phone && (
                        <Button size="sm" variant="ghost" asChild className="text-primary">
                          <a href={waLink(inv)} target="_blank" rel="noopener noreferrer"><MessageCircle className="ml-1 h-4 w-4" /> {L(L("واتساب", "WhatsApp"), "WhatsApp")}</a>
                        </Button>
                      )}
                      {/* Platform invoices are settled by confirmed payments only. */}
                      {remainingOf(inv) > 0 && inv.source === "manual" && (
                        <Button size="sm" variant="outline" onClick={() => markPaid(inv)}><CheckCircle2 className="ml-1 h-4 w-4" /> {L(L("تسجيل سداد المتبقي", "Record Remaining Payment"), "Record Remaining Payment")}</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PortalLayout>
  );
};

export default PartnerInvoicesPage;
