import { useCallback, useEffect, useMemo, useState } from "react";
import { db } from "@/domain/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { summarize, type OpRow, KIND_LABEL, SECTION_LABEL, STATUS_LABEL } from "./operationalRows";

/**
 * Unified operational view (Phase 1 / 015). Reads admin_operational_bookings — admin only on the
 * server. One row per real item (booking, section, slot, closure, history entry), never per day.
 * Display only: nothing here feeds revenue or commission, which stay computed from payments.
 */
export function AdminOperationalBookings() {
  const [rows, setRows] = useState<OpRow[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState<"all" | OpRow["kind"]>("all");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db.rpc("admin_operational_bookings" as never, { _from: from || null, _to: to || null } as never);
    setError(error ? error.message : null);
    setRows(((data ?? []) as OpRow[]).sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)) || a.row_key.localeCompare(b.row_key)));
    setLoading(false);
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => summarize(rows), [rows]);
  const shown = kind === "all" ? rows : rows.filter((r) => r.kind === kind);

  return (
    <section aria-label="سجل الحجوزات التشغيلي" className="space-y-4">
      <div>
        <h2 className="text-lg font-black">سجل الحجوزات التشغيلي</h2>
        <p className="text-xs text-muted-foreground">حجوزات تِكله والحجوزات اليدوية للشركاء والإغلاقات وسجل التعديلات. الحجوزات اليدوية لا تدخل في إيراد أو عمولة المنصة.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {([["customer_booking", counts.platform], ["manual_booking", counts.manual], ["manual_closure", counts.closures], ["manual_history", counts.history]] as const).map(([k, n]) => (
          <Card key={k} className="p-4" data-count={k}>
            <div className="text-xs font-bold text-muted-foreground">{KIND_LABEL[k]}</div>
            <div className="mt-1 text-2xl font-black text-primary">{n}</div>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1"><Label htmlFor="op-from">من تاريخ</Label><Input id="op-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="grid gap-1"><Label htmlFor="op-to">إلى تاريخ</Label><Input id="op-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="grid gap-1">
          <Label htmlFor="op-kind">النوع</Label>
          <select id="op-kind" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="all">الكل</option>
            {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <Button variant="outline" onClick={() => void load()}>تحديث</Button>
      </div>
      {error && <p className="text-sm text-destructive">تعذر تحميل السجل: {error}</p>}
      {!error && !loading && shown.length === 0 && <p className="text-sm text-muted-foreground">لا توجد سجلات في هذه الفترة.</p>}
      {shown.length > 0 && (
        <Card className="overflow-x-auto">
          <Table aria-label="الحجوزات التشغيلية">
            <TableHeader>
              <TableRow>
                <TableHead>الشريك والخدمة</TableHead><TableHead>المصدر</TableHead><TableHead>التاريخ والوقت</TableHead>
                <TableHead>القسم</TableHead><TableHead>الحالة</TableHead><TableHead>العميل</TableHead>
                <TableHead>المبلغ / الفاتورة</TableHead><TableHead>الإنشاء والتعديل</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => (
                <TableRow key={r.row_key} data-kind={r.kind} data-vendor={r.vendor_id}>
                  <TableCell><div className="font-bold">{r.business_name}</div><div className="text-xs text-muted-foreground">{r.package_name ?? r.category}</div></TableCell>
                  <TableCell><Badge variant={r.source === "platform" ? "default" : "outline"}>{KIND_LABEL[r.kind]}</Badge></TableCell>
                  <TableCell dir="ltr" className="text-end">{r.event_date ?? "—"}{r.start_time ? ` · ${r.start_time}${r.end_time ? `–${r.end_time}` : ""}` : ""}</TableCell>
                  <TableCell>{r.section ? SECTION_LABEL[r.section] ?? r.section : "—"}</TableCell>
                  <TableCell>{STATUS_LABEL[r.status] ?? r.status}</TableCell>
                  <TableCell>{r.customer_name ?? "—"}{r.customer_phone && <div dir="ltr" className="text-xs text-muted-foreground">{r.customer_phone}</div>}</TableCell>
                  <TableCell>{r.amount != null ? Number(r.amount).toLocaleString("en-US") : "—"}{r.invoice_number && <div className="text-xs text-muted-foreground">{r.invoice_number}</div>}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.created_at ? new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ") : "—"}
                    {r.updated_at && r.updated_at !== r.created_at && <div>تعديل: {new Date(r.updated_at).toISOString().slice(0, 16).replace("T", " ")}</div>}
                    {r.details?.cancellation_reason && <div>سبب الإلغاء: {String(r.details.cancellation_reason)}</div>}
                    {r.details?.reason && <div>السبب: {String(r.details.reason)}</div>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </section>
  );
}
