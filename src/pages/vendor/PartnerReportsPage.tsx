import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useMemo, useState } from "react";
import { bookingsService, expensesService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalCard, PortalTable } from "@/components/tekillah/vendor/portal/parts";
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
          <button type="button" className="tkpp-btn" onClick={exportExcel} disabled={rows.length === 0}>
            <FileSpreadsheet /> {L("تصدير Excel", "Export Excel")}
          </button>
        }
      />
      <PortalSubnav items={REPORTS_SUBNAV} />

      <div className="tkpp-kpis">
        <PortalCard className="tkpp-kpi">
          <TrendingUp className="ic" />
          <span className="v">{fmt(totals.revenue)}</span>
          <span className="l">{L(L("إجمالي الإيرادات", "Total Revenue"), "Total Revenue")}</span>
        </PortalCard>
        <PortalCard className="tkpp-kpi">
          <TrendingDown className="ic" />
          <span className="v">{fmt(totals.operating)}</span>
          <span className="l">{L(L("المصاريف التشغيلية", "Operational Expenses"), "Operational Expenses")}</span>
        </PortalCard>
        <PortalCard className="tkpp-kpi">
          <TrendingDown className="ic" />
          <span className="v">{fmt(totals.depreciation)}</span>
          <span className="l">{L(L("الإهلاك", "Depreciation"), "Depreciation")}</span>
        </PortalCard>
        <PortalCard className="tkpp-kpi ink">
          <Wallet className="ic" />
          <span className="v">{fmt(net)}</span>
          <span className="l">{L(L("صافي الربح", "Net profit"), "Net profit")}</span>
        </PortalCard>
      </div>

      <div className="tkpp-minis">
        {[
          { label: L("مؤكدة", "Confirmed"), value: totals.confirmed },
          { label: L("مكتملة", "Completed"), value: totals.completed },
          { label: L("بانتظار التأكيد", "Pending Confirmation"), value: totals.pending },
          { label: L("ملغاة/مرفوضة", "Canceled/Rejected"), value: totals.cancelled },
          { label: L("متوسط قيمة الحجز", "Average Booking Value"), value: fmt(avgValue) },
          { label: L("متوسط الإشغال", "Average Occupancy"), value: `${avgOccupancy}%` },
        ].map((s) => (
          <div key={s.label}>
            <b>{s.value}</b>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      <div className="tkpp-split wide">
        <PortalTable>
          <thead>
            <tr>
              <th>{L(L("الشهر", "Month"), "Month")}</th>
              <th className="num">{L(L("الإيرادات", "Revenue"), "Revenue")}</th>
              <th className="num">{L(L("الحجوزات", "Bookings"), "Bookings")}</th>
              <th className="num">{L(L("ملغاة", "Canceled"), "Canceled")}</th>
              <th className="num">{L(L("متوسط الحجز", "Average Booking"), "Average Booking")}</th>
              <th className="num">{L(L("الإشغال", "Occupancy"), "Occupancy")}</th>
              <th className="num">{L(L("تشغيلية", "Operational"), "Operational")}</th>
              <th className="num">{L(L("إهلاك", "Depreciation"), "Depreciation")}</th>
              <th className="num">{L(L("صافي", "Net"), "Net")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className="none"><td colSpan={9}>{L(L("لا توجد بيانات بعد.", "No data yet."), "No data yet.")}</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.month}>
                <td data-label={L("الشهر", "Month")} className="key" dir="ltr">{r.month}</td>
                <td data-label={L("الإيرادات", "Revenue")} className="num strong">{fmt(r.revenue)}</td>
                <td data-label={L("الحجوزات", "Bookings")} className="num">{r.bookings}</td>
                <td data-label={L("ملغاة", "Canceled")} className="num">{r.cancelled}</td>
                <td data-label={L("متوسط الحجز", "Average Booking")} className="num">{fmt(r.avgValue)}</td>
                <td data-label={L("الإشغال", "Occupancy")} className="num">{r.occupancy}%</td>
                <td data-label={L("تشغيلية", "Operational")} className="num">{fmt(r.operating)}</td>
                <td data-label={L("إهلاك", "Depreciation")} className="num">{fmt(r.depreciation)}</td>
                <td data-label={L("صافي", "Net")} className="num strong">{fmt(r.revenue - r.operating - r.depreciation)}</td>
              </tr>
            ))}
          </tbody>
        </PortalTable>

        <PortalCard>
          <h3>{L(L("تسجيل مصروف", "Record Expense"), "Record Expense")}</h3>
          <div className="tkpp-form">
            <div>
              <Label htmlFor="exp-month">{L(L("الشهر", "Month"), "Month")}</Label>
              <Input id="exp-month" type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} dir="ltr" />
            </div>
            <div>
              <Label htmlFor="exp-kind">{L(L("النوع", "Type"), "Type")}</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger id="exp-kind"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(KINDS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="exp-label">{L(L("الوصف", "Description"), "Description")}</Label>
              <Input id="exp-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={L("كهرباء، صيانة، إهلاك أثاث…", "Electricity, maintenance, furniture depreciation…")} />
            </div>
            <div>
              <Label htmlFor="exp-amount">{L(L("المبلغ", "Amount"), "Amount")}</Label>
              <Input id="exp-amount" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} dir="ltr" />
            </div>
            <button type="button" className="tkpp-btn" onClick={addExpense}><Plus /> {L(L("إضافة", "Add"), "Add")}</button>
          </div>

          {expenses.length > 0 && (
            <ul className="tkpp-rows">
              {expenses.slice(0, 12).map((x) => (
                <li key={x.id}>
                  <div>
                    <b>{x.label}</b>
                    <small dir="ltr">
                      {monthKey(x.month)} · {KINDS[x.kind] ?? x.kind} · {fmt(Number(x.amount))}
                    </small>
                  </div>
                  <button type="button" className="tkpp-ico warn" onClick={() => removeExpense(x.id)} aria-label={L("حذف", "Delete")} title={L("حذف", "Delete")}>
                    <Trash2 />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>
      </div>
    </PortalLayout>
  );
};

export default PartnerReportsPage;
