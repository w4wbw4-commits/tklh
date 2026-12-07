import { L } from "@/i18n/bilingual";
import { useEffect, useRef, useState } from "react";
import { bookingsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalCard, PortalTable, StatusChip } from "@/components/tekillah/vendor/portal/parts";
import { bookingTone } from "@/components/tekillah/vendor/portal/tones";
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
      <div className="tkpp-kpis three">
        <PortalCard className="tkpp-kpi"><span className="l">{L(L("إجمالي الحجوزات", "Total Bookings"), "Total Bookings")}</span><span className="v">{fmt(totals.count)}</span></PortalCard>
        <PortalCard className="tkpp-kpi ink"><span className="l">{L(L("إجمالي الإيرادات", "Total Revenue"), "Total Revenue")}</span><span className="v">{fmt(totals.revenue)} </span></PortalCard>
        <PortalCard className="tkpp-kpi"><span className="l">{L(L("متوسط الحجز", "Average Booking"), "Average Booking")}</span><span className="v">{fmt(totals.count ? totals.revenue / totals.count : 0)} </span></PortalCard>
      </div>
      <div className="tkpp-two">
        <PortalCard>
          <div className="tkpp-ch">
            <div><h3><Upload />{L(L("قالب الاستيراد", "Import template"), "Import template")}</h3><p className="tkpp-s">{L(L("حمل القالب لتنظيم بياناتك قبل الرفع", "Download template to organize your data before uploading"), "Download template to organize your data before uploading")}</p></div>
          </div>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" />
          <div className="tkpp-acts">
            <button type="button" onClick={downloadTemplate} className="tkpp-btn gh"><Download /> {L(L("قالب جاهز", "Ready template"), "Ready template")}</button>
          </div>
        </PortalCard>
        <PortalCard>
          <div className="tkpp-ch">
            <div><h3><Download />{L(L("تصدير المبيعات", "Export Sales"), "Export Sales")}</h3><p className="tkpp-s">{L(L("للمحاسب أو للأرشيف الشخصي", "For accountant or personal archive"), "For accountant or personal archive")}</p></div>
          </div>
          <div className="tkpp-acts">
            <button type="button" onClick={exportExcel} className="tkpp-btn"><FileSpreadsheet /> Excel</button>
            <button type="button" onClick={exportPDF} className="tkpp-btn gh"><FileText /> {L(L("تقرير PDF", "PDF Report"), "PDF Report")}</button>
          </div>
        </PortalCard>
      </div>
      <PortalTable>
        <thead><tr><th>{L(L("التاريخ", "Date"), "Date")}</th><th className="num">{L(L("الضيوف", "Guests"), "Guests")}</th><th className="num">{L(L("المبلغ", "Amount"), "Amount")}</th><th>{L(L("الحالة", "Status"), "Status")}</th></tr></thead>
        <tbody>
          {bookings.length === 0 && <tr className="none"><td colSpan={4}>{L(L("لا توجد مبيعات بعد.", "No sales yet."), "No sales yet.")}</td></tr>}
          {bookings.slice(0, 50).map((b) => (
            <tr key={b.id}>
              <td data-label={L("التاريخ", "Date")}>{new Date(b.event_date).toLocaleDateString(L("ar-SA-u-nu-latn", "en-US"))}</td>
              <td data-label={L("الضيوف", "Guests")} className="num">{b.guest_count || 0}</td>
              <td data-label={L("المبلغ", "Amount")} className="num strong">{fmt(Number(b.total_price ?? 0))} </td>
              <td data-label={L("الحالة", "Status")}><StatusChip tone={bookingTone(b.status)}>{({ pending: L("بانتظار", "Pending"), confirmed: L("مؤكد", "Confirmed"), completed: L("مكتمل", "Completed"), cancelled: L("ملغي", "Canceled"), rejected: L("مرفوض", "Rejected") } as Record<string, string>)[b.status] ?? b.status}</StatusChip></td>
            </tr>
          ))}
        </tbody>
      </PortalTable>
    </>
  );
  if (embedded) return <div className="tkpp-sect"><h2>{L(L("المبيعات — استيراد وتصدير", "Sales — Import & Export"), "Sales — Import & Export")}</h2>{body}</div>;
  return (
    <PortalLayout>
      <PortalHeader title={L("استيراد وتصدير المبيعات", "Import & Export Sales")} subtitle={L("اربط مبيعاتك السابقة وصدر تقاريرك بضغطة", "Link past sales and export reports with one click")} badge={L("ربط شغلك الحالي", "Link your current work")} />
      <PortalSubnav items={REPORTS_SUBNAV} />
      {body}
    </PortalLayout>
  );
};

export default PartnerSalesPage;
