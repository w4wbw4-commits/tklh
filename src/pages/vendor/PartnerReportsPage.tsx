import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useMemo, useState } from "react";
import { bookingsService, expensesService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileSpreadsheet, Plus, Trash2, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const monthKey = (iso: string) => iso.slice(0, 7);
const thisMonth = () => new Date().toISOString().slice(0, 7);

type Booking = { id: string; event_date: string; total_price: number | null; status: string; guest_count: number | null };
type Expense = { id: string; month: string; kind: string; label: string; amount: number; notes: string | null };

const KINDS: Record<string, string> = {
  operating: L("مصروف تشغيلي", "Operating Expense"),
  depreciation: L("إهلاك", "Depreciation"),
  salary: L("رواتب", "Salaries"),
  marketing: L("تسويق", "Marketing"),
  other: L("أخرى", "Other"),
};

const PartnerReportsPage = () => {
  const { vendor } = usePartnerVendor();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [form, setForm] = useState({ month: thisMonth(), kind: "operating", label: "", amount: "" });

  const load = async () => {
    if (!vendor) return;
    const [b, e] = await Promise.all([
      bookingsService.listForVendorSales(vendor.id),
      expensesService.listForVendor(vendor.id),
    ]);
    setBookings(((b.data as unknown) as Booking[]) || []);
    setExpenses(((e.data as unknown) as Expense[]) || []);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [vendor?.id]);

  // Monthly roll-up: revenue counts confirmed + completed bookings only, so a
  // cancelled booking drops out of the report automatically.
  const rows = useMemo(() => {
    type Row = {
      month: string; revenue: number; bookings: number; guests: number;
      operating: number; depreciation: number;
      confirmed: number; completed: number; cancelled: number; pending: number;
      bookedDays: Set<string>;
    };
    const map = new Map<string, Row>();
    const touch = (m: string): Row => {
      if (!map.has(m)) {
        map.set(m, {
          month: m, revenue: 0, bookings: 0, guests: 0, operating: 0, depreciation: 0,
          confirmed: 0, completed: 0, cancelled: 0, pending: 0, bookedDays: new Set<string>(),
        });
      }
      return map.get(m)!;
    };
    bookings.forEach((b) => {
      const r = touch(monthKey(b.event_date));
      if (b.status === "pending") r.pending += 1;
      if (b.status === "cancelled" || b.status === "rejected") r.cancelled += 1;
      if (b.status === "confirmed") r.confirmed += 1;
      if (b.status === "completed") r.completed += 1;
      if (!["confirmed", "completed"].includes(b.status)) return;
      // Revenue only counts confirmed + completed, so a cancelled booking drops
      // out of the report (and out of occupancy) automatically.
      r.revenue += Number(b.total_price ?? 0);
      r.bookings += 1;
      r.guests += Number(b.guest_count ?? 0);
      r.bookedDays.add(b.event_date);
    });
    expenses.forEach((x) => {
      const r = touch(monthKey(x.month));
      if (x.kind === "depreciation") r.depreciation += Number(x.amount);
      else r.operating += Number(x.amount);
    });
    return [...map.values()]
      .map((r) => {
        const [y, m] = r.month.split("-").map(Number);
        const daysInMonth = new Date(y, m, 0).getDate();
        return {
          ...r,
          avgValue: r.bookings > 0 ? r.revenue / r.bookings : 0,
          occupancy: Math.round((r.bookedDays.size / daysInMonth) * 100),
        };
      })
      .sort((a, b) => (a.month < b.month ? 1 : -1));
  }, [bookings, expenses]);

  const totals = rows.reduce(
    (acc, r) => ({
      revenue: acc.revenue + r.revenue,
      operating: acc.operating + r.operating,
      depreciation: acc.depreciation + r.depreciation,
      bookings: acc.bookings + r.bookings,
      confirmed: acc.confirmed + r.confirmed,
      completed: acc.completed + r.completed,
      cancelled: acc.cancelled + r.cancelled,
      pending: acc.pending + r.pending,
    }),
    { revenue: 0, operating: 0, depreciation: 0, bookings: 0, confirmed: 0, completed: 0, cancelled: 0, pending: 0 },
  );
  const net = totals.revenue - totals.operating - totals.depreciation;
  const avgValue = totals.bookings > 0 ? totals.revenue / totals.bookings : 0;
  const avgOccupancy = rows.length > 0 ? Math.round(rows.reduce((a, r) => a + r.occupancy, 0) / rows.length) : 0;

  const addExpense = async () => {
    if (!vendor) return;
    const amount = parseFloat(form.amount);
    if (!form.label.trim()) { toast.error(L("أدخل وصف المصروف", "Enter expense description")); return; }
    if (!amount || amount <= 0) { toast.error(L("أدخل مبلغاً صحيحاً", "Enter a valid amount")); return; }
    const { error } = await expensesService.create({
      vendor_id: vendor.id,
      month: `${form.month}-01`,
      kind: form.kind,
      label: form.label.trim(),
      amount,
    } as never);
    if (error) { toast.error(userMessage(error)); return; }
    toast.success(L("تم تسجيل المصروف", "Expense Recorded"));
    setForm({ month: form.month, kind: form.kind, label: "", amount: "" });
    load();
  };

  const removeExpense = async (id: string) => {
    const { error } = await expensesService.remove(id);
    if (error) { toast.error(userMessage(error)); return; }
    load();
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        rows.map((r) => ({
          [L("الشهر", "Month")]: r.month,
          [L("الإيرادات", "Revenue")]: Math.round(r.revenue),
          [L("عدد الحجوزات", "Number of bookings")]: r.bookings,
          [L("مؤكدة", "Confirmed")]: r.confirmed,
          [L("مكتملة", "Completed")]: r.completed,
          [L("ملغاة/مرفوضة", "Canceled/Rejected")]: r.cancelled,
          [L("بانتظار التأكيد", "Pending Confirmation")]: r.pending,
          [L("متوسط قيمة الحجز", "Average Booking Value")]: Math.round(r.avgValue),
          [L("نسبة الإشغال %", "Occupancy Rate %")]: r.occupancy,
          [L("عدد الضيوف", "Number of guests")]: r.guests,
          [L("المصاريف التشغيلية", "Operational Expenses")]: Math.round(r.operating),
          [L("الإهلاك", "Depreciation")]: Math.round(r.depreciation),
          [L("صافي الربح", "Net profit")]: Math.round(r.revenue - r.operating - r.depreciation),
        })),
      ),
      L("ملخص شهري", "Monthly Summary"),
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        bookings.map((b) => ({
          [L("التاريخ", "Date")]: b.event_date,
          [L("الحالة", "Status")]: b.status,
          [L("عدد الضيوف", "Number of guests")]: b.guest_count ?? 0,
          [L("المبلغ", "Amount")]: Number(b.total_price ?? 0),
        })),
      ),
      L("الحجوزات", "Bookings"),
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        expenses.map((x) => ({
          [L("الشهر", "Month")]: monthKey(x.month),
          [L("النوع", "Type")]: KINDS[x.kind] ?? x.kind,
          [L("الوصف", "Description")]: x.label,
          [L("المبلغ", "Amount")]: Number(x.amount),
        })),
      ),
      L("المصاريف", "Expenses"),
    );
    XLSX.writeFile(wb, `tklh-report-${vendor?.business_name ?? "partner"}-${Date.now()}.xlsx`);
    toast.success(L("تم تصدير ملف Excel", "Excel File Exported"));
  };

  return (
    <PortalLayout>
      <PortalHeader
        title={L("التقارير الشهرية", "Monthly Reports")}
        subtitle={L("الإيرادات والمصاريف التشغيلية والإهلاك وصافي الربح شهراً بشهر", "Revenue, Operating Expenses, Depreciation, and Net Profit Month-by-Month")}
        action={
          <Button onClick={exportExcel} disabled={rows.length === 0}>
            <FileSpreadsheet className="ml-2 h-4 w-4" /> {L("تصدير Excel", "Export Excel")}
          </Button>
        }
      />
      <PortalSubnav items={REPORTS_SUBNAV} />

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="p-5">
          <TrendingUp className="h-5 w-5 text-primary" />
          <div className="mt-3 text-2xl font-black">{fmt(totals.revenue)}</div>
          <div className="mt-1 text-xs font-bold text-muted-foreground">{L(L("إجمالي الإيرادات", "Total Revenue"), "Total Revenue")}</div>
        </Card>
        <Card className="p-5">
          <TrendingDown className="h-5 w-5 text-destructive" />
          <div className="mt-3 text-2xl font-black">{fmt(totals.operating)}</div>
          <div className="mt-1 text-xs font-bold text-muted-foreground">{L(L("المصاريف التشغيلية", "Operational Expenses"), "Operational Expenses")}</div>
        </Card>
        <Card className="p-5">
          <TrendingDown className="h-5 w-5 text-amber-600" />
          <div className="mt-3 text-2xl font-black">{fmt(totals.depreciation)}</div>
          <div className="mt-1 text-xs font-bold text-muted-foreground">{L(L("الإهلاك", "Depreciation"), "Depreciation")}</div>
        </Card>
        <Card className="border-primary bg-primary p-5 text-primary-foreground">
          <Wallet className="h-5 w-5 text-secondary" />
          <div className="mt-3 text-2xl font-black">{fmt(net)}</div>
          <div className="mt-1 text-xs font-bold text-primary-foreground/70">{L(L("صافي الربح", "Net profit"), "Net profit")}</div>
        </Card>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-6">
        {[
          { label: L("مؤكدة", "Confirmed"), value: totals.confirmed },
          { label: L("مكتملة", "Completed"), value: totals.completed },
          { label: L("بانتظار التأكيد", "Pending Confirmation"), value: totals.pending },
          { label: L("ملغاة/مرفوضة", "Canceled/Rejected"), value: totals.cancelled },
          { label: L("متوسط قيمة الحجز", "Average Booking Value"), value: fmt(avgValue) },
          { label: L("متوسط الإشغال", "Average Occupancy"), value: `${avgOccupancy}%` },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <div className="text-lg font-black">{s.value}</div>
            <div className="mt-1 text-[11px] font-bold text-muted-foreground">{s.label}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="stack-table w-full text-sm">
              <thead className="border-b border-border bg-muted/60">
                <tr className="text-right text-xs font-black text-foreground/70">
                  <th className="p-4">{L(L("الشهر", "Month"), "Month")}</th>
                  <th className="p-4">{L(L("الإيرادات", "Revenue"), "Revenue")}</th>
                  <th className="p-4">{L(L("الحجوزات", "Bookings"), "Bookings")}</th>
                  <th className="p-4">{L(L("ملغاة", "Canceled"), "Canceled")}</th>
                  <th className="p-4">{L(L("متوسط الحجز", "Average Booking"), "Average Booking")}</th>
                  <th className="p-4">{L(L("الإشغال", "Occupancy"), "Occupancy")}</th>
                  <th className="p-4">{L(L("تشغيلية", "Operational"), "Operational")}</th>
                  <th className="p-4">{L(L("إهلاك", "Depreciation"), "Depreciation")}</th>
                  <th className="p-4">{L(L("صافي", "Net"), "Net")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr><td colSpan={9} className="p-10 text-center text-muted-foreground">{L(L("لا توجد بيانات بعد.", "No data yet."), "No data yet.")}</td></tr>
                )}
                {rows.map((r) => (
                  <tr key={r.month} className="border-b border-border last:border-0 hover:bg-muted/40">
                    <td data-label={L("الشهر", "Month")} className="p-4 font-mono font-bold text-primary" dir="ltr">{r.month}</td>
                    <td data-label={L("الإيرادات", "Revenue")} className="p-4 font-black">{fmt(r.revenue)}</td>
                    <td data-label={L("الحجوزات", "Bookings")} className="p-4">{r.bookings}</td>
                    <td data-label={L("ملغاة", "Canceled")} className="p-4 text-muted-foreground">{r.cancelled}</td>
                    <td data-label={L("متوسط الحجز", "Average Booking")} className="p-4 text-muted-foreground">{fmt(r.avgValue)}</td>
                    <td data-label={L("الإشغال", "Occupancy")} className="p-4 text-muted-foreground">{r.occupancy}%</td>
                    <td data-label={L("تشغيلية", "Operational")} className="p-4 text-muted-foreground">{fmt(r.operating)}</td>
                    <td data-label={L("إهلاك", "Depreciation")} className="p-4 text-muted-foreground">{fmt(r.depreciation)}</td>
                    <td data-label={L("صافي", "Net")} className="p-4 font-black">{fmt(r.revenue - r.operating - r.depreciation)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="h-fit p-5">
          <h3 className="mb-4 font-black">{L(L("تسجيل مصروف", "Record Expense"), "Record Expense")}</h3>
          <div className="space-y-3">
            <div>
              <Label>{L(L("الشهر", "Month"), "Month")}</Label>
              <Input type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} className="mt-1.5" dir="ltr" />
            </div>
            <div>
              <Label>{L(L("النوع", "Type"), "Type")}</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(KINDS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{L(L("الوصف", "Description"), "Description")}</Label>
              <Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={L("كهرباء، صيانة، إهلاك أثاث…", "Electricity, maintenance, furniture depreciation…")} className="mt-1.5" />
            </div>
            <div>
              <Label>{L(L("المبلغ", "Amount"), "Amount")}</Label>
              <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="mt-1.5" dir="ltr" />
            </div>
            <Button onClick={addExpense} className="w-full"><Plus className="ml-2 h-4 w-4" /> {L(L("إضافة", "Add"), "Add")}</Button>
          </div>

          {expenses.length > 0 && (
            <div className="mt-5 space-y-2 border-t border-border pt-4">
              {expenses.slice(0, 12).map((x) => (
                <div key={x.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 p-3 text-xs">
                  <div>
                    <div className="font-bold">{x.label}</div>
                    <div className="mt-0.5 text-muted-foreground" dir="ltr">
                      {monthKey(x.month)} · {KINDS[x.kind] ?? x.kind} · {fmt(Number(x.amount))}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => removeExpense(x.id)} className="text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </PortalLayout>
  );
};

export default PartnerReportsPage;
