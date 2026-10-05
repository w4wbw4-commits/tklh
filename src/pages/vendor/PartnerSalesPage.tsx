import { L } from "@/i18n/bilingual";
import { useEffect, useRef, useState } from "react";
import { bookingsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

type Booking = { id: string; event_date: string; total_price: number | null; status: string; guest_count: number | null };

const PartnerSalesPage = ({ embedded = false }: { embedded?: boolean }) => {
  const { vendor } = usePartnerVendor();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (!vendor) return;
    const { data } = await bookingsService.listForVendorSales(vendor.id);
    setBookings((data as Booking[]) || []);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [vendor]);

  const totals = bookings.reduce((acc, b) => ({
    count: acc.count + 1,
    revenue: acc.revenue + (["confirmed", "completed"].includes(b.status) ? Number(b.total_price ?? 0) : 0),
  }), { count: 0, revenue: 0 });

  const exportExcel = () => {
    const data = bookings.map((b) => ({
      [L("التاريخ", "Date")]: b.event_date, [L("عدد الضيوف", "Number of guests")]: b.guest_count ?? 0,
      [L("المبلغ", "Amount")]: Number(b.total_price ?? 0), [L("الحالة", "Status")]: b.status,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, L("المبيعات", "Sales"));
    XLSX.writeFile(wb, `sales-${vendor?.business_name ?? "venue"}-${Date.now()}.xlsx`);
    toast.success(L("تم تصدير ملف Excel", "Excel File Exported"));
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold"); doc.setFontSize(18);
    doc.text("Sales Report", 105, 18, { align: "center" });
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text(`Vendor: ${vendor?.business_name ?? ""}`, 14, 28);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 34);
    doc.text(`Total bookings: ${totals.count}  |  Revenue: ${fmt(totals.revenue)} SAR`, 14, 40);
    autoTable(doc, {
      startY: 48,
      head: [["Date", "Guests", "Amount (SAR)", "Status"]],
      body: bookings.map((b) => [b.event_date, String(b.guest_count ?? 0), fmt(Number(b.total_price ?? 0)), b.status]),
      theme: "striped", headStyles: { fillColor: [82, 92, 50] }, styles: { fontSize: 9 },
    });
    doc.save(`sales-report-${Date.now()}.pdf`);
    toast.success(L("تم تصدير التقرير", "Report Exported"));
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      [L("التاريخ", "Date"), L("عدد الضيوف", "Number of guests"), L("المبلغ", "Amount")],
      ["2026-06-15", 200, 18000],
      ["2026-07-02", 150, 14500],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "tklh-import-template.xlsx");
  };

  const body = (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Card className="p-5"><div className="text-xs font-bold text-muted-foreground">{L(L("إجمالي الحجوزات", "Total Bookings"), "Total Bookings")}</div><div className="mt-2 text-3xl font-black">{fmt(totals.count)}</div></Card>
        <Card className="border-primary bg-primary p-5 text-primary-foreground"><div className="text-xs font-bold text-primary-foreground/70">{L(L("إجمالي الإيرادات", "Total Revenue"), "Total Revenue")}</div><div className="mt-2 text-3xl font-black">{fmt(totals.revenue)} </div></Card>
        <Card className="border-secondary bg-secondary p-5"><div className="text-xs font-bold text-primary-deep">{L(L("متوسط الحجز", "Average Booking"), "Average Booking")}</div><div className="mt-2 text-3xl font-black text-primary-deep">{fmt(totals.count ? totals.revenue / totals.count : 0)} </div></Card>
      </div>
      <div className="mb-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary-deep"><Upload className="h-6 w-6" /></div>
            <div><h3 className="text-lg font-black">{L(L("قالب الاستيراد", "Import template"), "Import template")}</h3><p className="text-xs text-muted-foreground">{L(L("حمل القالب لتنظيم بياناتك قبل الرفع", "Download template to organize your data before uploading"), "Download template to organize your data before uploading")}</p></div>
          </div>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" />
          <div className="flex gap-2">
            <Button onClick={downloadTemplate} variant="outline" className="flex-1"><Download className="ml-2 h-4 w-4" /> {L(L("قالب جاهز", "Ready template"), "Ready template")}</Button>
          </div>
        </Card>
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary-deep"><Download className="h-6 w-6" /></div>
            <div><h3 className="text-lg font-black">{L(L("تصدير المبيعات", "Export Sales"), "Export Sales")}</h3><p className="text-xs text-muted-foreground">{L(L("للمحاسب أو للأرشيف الشخصي", "For accountant or personal archive"), "For accountant or personal archive")}</p></div>
          </div>
          <div className="flex gap-2">
            <Button onClick={exportExcel} className="flex-1"><FileSpreadsheet className="ml-2 h-4 w-4" /> Excel</Button>
            <Button onClick={exportPDF} variant="outline" className="flex-1"><FileText className="ml-2 h-4 w-4" /> {L(L("تقرير PDF", "PDF Report"), "PDF Report")}</Button>
          </div>
        </Card>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead className="border-b border-border bg-muted/60"><tr className="text-right text-xs font-black text-foreground/70"><th className="p-4">{L(L("التاريخ", "Date"), "Date")}</th><th className="p-4">{L(L("الضيوف", "Guests"), "Guests")}</th><th className="p-4">{L(L("المبلغ", "Amount"), "Amount")}</th><th className="p-4">{L(L("الحالة", "Status"), "Status")}</th></tr></thead>
            <tbody>
              {bookings.length === 0 && <tr><td colSpan={4} className="p-10 text-center text-muted-foreground">{L(L("لا توجد مبيعات بعد.", "No sales yet."), "No sales yet.")}</td></tr>}
              {bookings.slice(0, 50).map((b) => (
                <tr key={b.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                  <td data-label={L("التاريخ", "Date")} className="p-4 text-muted-foreground">{new Date(b.event_date).toLocaleDateString(L("ar-SA", "en-US"))}</td>
                  <td data-label={L("الضيوف", "Guests")} className="p-4 text-muted-foreground">{b.guest_count || 0}</td>
                  <td data-label={L("المبلغ", "Amount")} className="p-4 font-black">{fmt(Number(b.total_price ?? 0))} </td>
                  <td data-label={L("الحالة", "Status")} className="p-4"><span className="rounded-full bg-muted px-2 py-1 text-[10px] font-black text-foreground/70">{({ pending: L("بانتظار", "Pending"), confirmed: L("مؤكد", "Confirmed"), completed: L("مكتمل", "Completed"), cancelled: L("ملغي", "Canceled"), rejected: L("مرفوض", "Rejected") } as Record<string, string>)[b.status] ?? b.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
  if (embedded) return <div className="mt-8"><h2 className="mb-4 text-lg font-black">{L(L("المبيعات — استيراد وتصدير", "Sales — Import & Export"), "Sales — Import & Export")}</h2>{body}</div>;
  return (
    <PortalLayout>
      <PortalHeader title={L("استيراد وتصدير المبيعات", "Import & Export Sales")} subtitle={L("اربط مبيعاتك السابقة وصدر تقاريرك بضغطة", "Link past sales and export reports with one click")} badge={L("ربط شغلك الحالي", "Link your current work")} />
      <PortalSubnav items={REPORTS_SUBNAV} />
      {body}
    </PortalLayout>
  );
};

export default PartnerSalesPage;
