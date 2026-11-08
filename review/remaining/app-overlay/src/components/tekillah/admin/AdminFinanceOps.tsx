// Admin operations candidate (isolated): bounded booking pages, per-booking money (paid / refunded / pending),
// refund ledger actions, audited reassignment, legacy shared-invoice review (read-only + decisions),
// notification queue and diagnostics export. Every action is a server function that re-checks the admin role.
import { useCallback, useEffect, useMemo, useState } from "react";
import { db } from "@/domain/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const rpc = async <T,>(fn: string, args: Record<string, unknown> = {}): Promise<{ data: T | null; error: string | null }> => {
  try {
    const { data, error } = await db.rpc(fn as never, args as never);
    return { data: (data as T) ?? null, error: error?.message ?? null };
  } catch (e) { return { data: null, error: e instanceof Error ? e.message : String(e) }; }
};
const money = (n: unknown) => `${Number(n ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ر.س`;
const newKey = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/[^a-zA-Z0-9-]/g, "");
const ERR: Record<string, string> = {
  not_authorized: "غير مصرّح", refund_exceeds_payment: "المبلغ أكبر من المتبقي القابل للاسترداد", idempotency_conflict: "تعارض في مفتاح الطلب",
  provider_reference_required: "أدخل مرجع التحويل الخارجي", reason_required: "السبب مطلوب", refund_transition_not_allowed: "انتقال غير مسموح",
  refund_pending_on_original: "قرّر الاسترداد المعلّق أولاً", note_required: "الملاحظة مطلوبة",
};
const errText = (e: string | null) => {
  if (!e) return "";
  if (/failed to fetch|network/i.test(e)) return "تعذّر الاتصال — لم يُنفّذ شيء. حاول مرة أخرى.";
  const k = Object.keys(ERR).find((x) => e.includes(x));
  return k ? ERR[k] : "تعذّر التنفيذ";
};

type Row = { id: string; created_at: string; event_date: string; status: string; vendor_name: string; category: string; customer_label: string;
  booking_section: string | null; start_time: string | null; end_time: string | null; total_price: number; paid_amount: number;
  refunded_amount: number; replaced_by_booking_id: string | null; total_count: number };
const STATUS_AR: Record<string, string> = { pending: "بانتظار المزوّد", confirmed: "مؤكد", rejected: "مرفوض", cancelled: "ملغى", completed: "مكتمل" };

export function AdminFinanceOps() {
  return (
    <div className="space-y-10">
      <BookingsPaged />
      <LegacyInvoices />
      <QueueAndDiagnostics />
    </div>
  );
}

function BookingsPaged() {
  const [status, setStatus] = useState("");
  const [cursors, setCursors] = useState<{ c: string; i: string }[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const PAGE = 10;
  const load = useCallback(async (stack: { c: string; i: string }[]) => {
    setError(null);   // keep the current rows while refreshing so an open booking panel is not unmounted
    const last = stack[stack.length - 1];
    const { data, error } = await rpc<Row[]>("admin_bookings_page", {
      _status: status || null, _after_created: last?.c ?? null, _after_id: last?.i ?? null, _limit: PAGE,
    });
    if (error) { setError(errText(error)); setRows([]); return; }
    setRows(data ?? []);
  }, [status]);
  useEffect(() => { setCursors([]); load([]); }, [load]);
  const total = rows?.[0]?.total_count ?? 0;
  const next = () => { if (!rows?.length) return; const l = rows[rows.length - 1]; const s = [...cursors, { c: l.created_at, i: l.id }]; setCursors(s); load(s); };
  const prev = () => { const s = cursors.slice(0, -1); setCursors(s); load(s); };

  return (
    <Card className="p-5" aria-label="الحجوزات والمالية">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black">الحجوزات والمالية</h2>
        <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => { setCursors([]); load([]); }}>تحديث</Button>
        <select aria-label="تصفية الحالة" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">كل الحالات</option>
          {Object.entries(STATUS_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        </div>
      </div>
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      {rows === null ? <p className="text-sm text-muted-foreground">جارٍ التحميل…</p> : rows.length === 0 && !error ? (
        <p className="text-sm text-muted-foreground">لا توجد حجوزات بهذه التصفية.</p>
      ) : (
        <ul className="space-y-2" aria-label="صفحة الحجوزات">
          {rows.map((r) => (
            <li key={r.id} data-booking={r.id} className="rounded-md border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">{r.vendor_name}</span>
                <Badge variant="outline">{STATUS_AR[r.status] ?? r.status}</Badge>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {r.event_date}{r.booking_section ? ` · ${r.booking_section}` : ""}{r.start_time ? ` · ${r.start_time.slice(0, 5)}–${r.end_time?.slice(0, 5) ?? "؟"}` : ""} · {r.customer_label} · #{r.id.slice(0, 8)}
              </div>
              <div className="mt-1 grid grid-cols-3 gap-2 text-xs">
                <span>الإجمالي: {money(r.total_price)}</span><span>المدفوع (صافي): {money(r.paid_amount)}</span><span>المسترد: {money(r.refunded_amount)}</span>
              </div>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setOpen(open === r.id ? null : r.id)} aria-label={`إدارة ${r.id.slice(0, 8)}`}>
                {open === r.id ? "إغلاق" : "المالية وإعادة الإسناد"}
              </Button>
              {open === r.id && <BookingMoney row={r} onChanged={() => load(cursors)} />}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-between text-xs">
        <span aria-label="عدد النتائج">{total} نتيجة · صفحة {cursors.length + 1}</span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={prev} disabled={!cursors.length}>السابق</Button>
          <Button size="sm" variant="outline" onClick={next} disabled={!rows || rows.length < PAGE}>التالي</Button>
        </div>
      </div>
    </Card>
  );
}

type Money = { paid: number; refunded: number; refund_pending: number; net: number; offline: number; total: number;
  refunds: { id: string; payment_id: string; kind: string; amount: number; status: string; reason: string; provider_reference: string | null }[] };
type Payment = { id: string; amount: number; status: string; method: string; reference: string | null };
const REFUND_AR: Record<string, string> = { requested: "بانتظار الموافقة", approved: "موافق عليه — بانتظار التنفيذ الخارجي", completed: "منفّذ", failed: "فشل", voided: "ملغى" };

function BookingMoney({ row, onChanged }: { row: Row; onChanged: () => void }) {
  const [m, setM] = useState<Money | null>(null);
  const [pays, setPays] = useState<Payment[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [amount, setAmount] = useState(""); const [reason, setReason] = useState(""); const [payId, setPayId] = useState("");
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await rpc<Money[]>("admin_booking_money", { _booking_id: row.id });
    setM(r.data?.[0] ?? null);
    const { data } = await db.from("payments").select("id, amount, status, method, reference").eq("booking_id", row.id);
    const list = (data as Payment[] | null) ?? []; setPays(list); if (list[0]) setPayId((p) => p || list[0].id);
  }, [row.id]);
  useEffect(() => { load(); }, [load]);
  const act = async (fn: string, args: Record<string, unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    const r = await rpc(fn, args); setBusy(false);
    if (r.error) { setMsg(errText(r.error)); return false; }
    setMsg(ok); await load(); onChanged(); return true;
  };
  const request = async () => {
    // the same key is reused until the request succeeds, so a double click or a retry after a timeout never duplicates
    if (await act("request_refund", { _payment_id: payId, _amount: Number(amount), _reason: reason, _idempotency_key: `ui-${key}` }, "سُجّل طلب الاسترداد (لم يُحوَّل أي مبلغ)")) {
      setAmount(""); setReason(""); setKey(newKey());
    }
  };
  return (
    <div className="mt-3 space-y-3 rounded-md bg-secondary/30 p-3" aria-label="مالية الحجز">
      {m && (
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" aria-label="ملخص المبالغ">
          <span>مدفوع عبر المنصة: {money(m.paid)}</span><span>مسترد: {money(m.refunded)}</span>
          <span>استرداد معلّق: {money(m.refund_pending)}</span><span>الصافي: {money(m.net)}</span>
          {Number(m.offline) > 0 && <span>مدفوع خارج المنصة (يسجله الشريك): {money(m.offline)}</span>}
        </div>
      )}
      {m?.refunds?.length ? (
        <ul className="space-y-1 text-xs" aria-label="سجل الاسترداد">
          {m.refunds.map((f) => (
            <li key={f.id} data-refund-status={f.status} className="flex flex-wrap items-center gap-2 rounded border border-border bg-background p-2">
              <span>{f.kind === "chargeback" ? "اعتراض بنكي" : "استرداد"} {money(f.amount)} · {REFUND_AR[f.status]} · {f.reason}</span>
              {f.status === "requested" && <>
                <Button size="sm" disabled={busy} onClick={() => act("decide_refund", { _refund_id: f.id, _to: "approved" }, "تمت الموافقة")}>موافقة</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => act("decide_refund", { _refund_id: f.id, _to: "voided", _note: "ألغاه المسؤول" }, "أُلغي الطلب")}>إلغاء الطلب</Button>
              </>}
              {f.status === "approved" && <RefundComplete id={f.id} busy={busy} act={act} />}
            </li>
          ))}
        </ul>
      ) : null}
      {pays.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2" aria-label="طلب استرداد">
          <select aria-label="الدفعة" className="h-9 rounded-md border border-input bg-background px-2 text-xs" value={payId} onChange={(e) => setPayId(e.target.value)}>
            {pays.map((p) => <option key={p.id} value={p.id}>{money(p.amount)} · {p.method} · {p.status}</option>)}
          </select>
          <Input aria-label="مبلغ الاسترداد" className="h-9 w-28" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="المبلغ" />
          <Input aria-label="سبب الاسترداد" className="h-9 w-56" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="السبب" />
          <Button size="sm" disabled={busy || !(Number(amount) > 0) || reason.trim().length < 3} onClick={request}>طلب استرداد</Button>
        </div>
      ) : <p className="text-xs text-muted-foreground">لا توجد دفعات عبر المنصة لهذا الحجز.</p>}
      {(row.status === "rejected" || row.status === "cancelled") && !row.replaced_by_booking_id && <Reassign row={row} onDone={onChanged} />}
      {row.replaced_by_booking_id && <p className="text-xs">أُعيد إسناده إلى الحجز #{row.replaced_by_booking_id.slice(0, 8)}</p>}
      {msg && <p role="status" aria-label="نتيجة الإجراء" className="text-xs">{msg}</p>}
      <p className="text-[11px] text-muted-foreground">لا يحوّل النظام أي مبلغ: «منفّذ» يعني أن التحويل تم خارج التطبيق وسُجّل مرجعه.</p>
    </div>
  );
}

function RefundComplete({ id, busy, act }: { id: string; busy: boolean; act: (fn: string, a: Record<string, unknown>, ok: string) => Promise<boolean> }) {
  const [ref, setRef] = useState(""); const [why, setWhy] = useState("");
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Input aria-label="مرجع التحويل" className="h-8 w-32" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="مرجع التحويل" />
      <Button size="sm" disabled={busy || ref.trim().length < 2} onClick={() => act("decide_refund", { _refund_id: id, _to: "completed", _provider_reference: ref }, "سُجّل التنفيذ")}>تسجيل التنفيذ</Button>
      <Input aria-label="سبب الفشل" className="h-8 w-32" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="سبب الفشل" />
      <Button size="sm" variant="outline" disabled={busy || why.trim().length < 3} onClick={() => act("decide_refund", { _refund_id: id, _to: "failed", _note: why }, "سُجّل الفشل")}>فشل</Button>
    </span>
  );
}

type Cand = { vendor_id: string; business_name: string; state: string; reason: string };
function Reassign({ row, onDone }: { row: Row; onDone: () => void }) {
  const [cands, setCands] = useState<Cand[] | null>(null); const [to, setTo] = useState(""); const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { rpc<Cand[]>("admin_reassignment_candidates", { _booking_id: row.id }).then((r) => setCands(r.data ?? [])); }, [row.id]);
  const go = async () => {
    setBusy(true); setMsg(null);
    const r = await rpc<string>("admin_reassign_booking", { _booking_id: row.id, _new_vendor_id: to, _reason: reason });
    setBusy(false);
    if (r.error) { setMsg(/held|conflict|blocked|غير متاح/i.test(r.error) ? "المزوّد البديل غير متاح في هذا الموعد" : errText(r.error)); return; }
    setMsg(`أُنشئ حجز جديد #${String(r.data).slice(0, 8)} بانتظار موافقة المزوّد البديل`); onDone();
  };
  return (
    <div className="space-y-2 rounded border border-border bg-background p-2" aria-label="إعادة الإسناد">
      <div className="text-xs font-bold">إعادة الإسناد إلى مزوّد آخر</div>
      {cands === null ? <p className="text-xs">…</p> : cands.length === 0 ? <p className="text-xs text-muted-foreground">لا يوجد مزوّد بديل من الفئة نفسها.</p> : (
        <select aria-label="المزوّد البديل" className="h-9 rounded-md border border-input bg-background px-2 text-xs" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">اختر…</option>
          {cands.map((c) => <option key={c.vendor_id} value={c.vendor_id} disabled={c.state === "unavailable"}>{c.business_name} — {c.state === "available" ? "متاح" : c.state === "unavailable" ? "غير متاح" : "بانتظار التأكيد"}</option>)}
        </select>
      )}
      <Input aria-label="سبب إعادة الإسناد" className="h-9" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="السبب (يُحفظ في السجل)" />
      <Button size="sm" disabled={busy || !to || reason.trim().length < 3} onClick={go}>إعادة الإسناد</Button>
      {Number(row.paid_amount) > 0 && <p className="text-[11px] text-destructive">المبلغ المدفوع يبقى على الحجز الأصلي ويُسجَّل كمتابعة مالية؛ لا يُنقل تلقائياً.</p>}
      {msg && <p role="status" aria-label="نتيجة إعادة الإسناد" className="text-xs">{msg}</p>}
    </div>
  );
}

type Legacy = { invoice_id: string; invoice_number: string; vendor_name: string; day: string; invoice_total: number; invoice_status: string;
  entries: { entry: string; amount: number | null }[]; entry_count: number; proposal_balanced: boolean; latest_decision: string | null };
const DECISION_AR: Record<string, string> = { acknowledged_shared: "إبقاء كفاتورة مشتركة", needs_split_offline: "تقسيم يدوي مع الشريك", false_positive: "ليست مشكلة" };
function LegacyInvoices() {
  const [rows, setRows] = useState<Legacy[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const [dry, setDry] = useState<Record<string, unknown> | null>(null); const [note, setNote] = useState(""); const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await rpc<Legacy[]>("admin_legacy_shared_invoices"); setErr(r.error ? errText(r.error) : null); setRows(r.data ?? []); }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id: string, d: string) => {
    const r = await rpc("admin_record_invoice_reconciliation", { _invoice_id: id, _decision: d, _note: note });
    setMsg(r.error ? errText(r.error) : "سُجّل القرار — لم تتغير أي فاتورة"); if (!r.error) { setNote(""); load(); }
  };
  return (
    <Card className="p-5" aria-label="فواتير يدوية مشتركة قديمة">
      <h2 className="mb-1 text-lg font-black">فواتير يدوية مشتركة قديمة</h2>
      <p className="mb-3 text-xs text-muted-foreground">تقرير للقراءة فقط: فاتورة واحدة مرتبطة بأكثر من فترة/قسم في سجلات قديمة. لا يُعدَّل أو يُقسَّم شيء تلقائياً.</p>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {rows?.length === 0 && !err && <p className="text-sm text-muted-foreground">لا توجد حالات.</p>}
      <ul className="space-y-2">
        {rows?.map((r) => (
          <li key={r.invoice_id} className="rounded-md border border-border p-3 text-sm" data-invoice={r.invoice_number}>
            <div className="flex flex-wrap justify-between gap-2"><b>{r.invoice_number} · {r.vendor_name}</b><span>{money(r.invoice_total)} · {r.entry_count} سجلات</span></div>
            <div className="text-xs text-muted-foreground">{r.day} · {r.proposal_balanced ? "المبالغ تطابق الإجمالي (اقتراح متاح)" : "المبالغ ناقصة أو لا تطابق — قرار يدوي"} · {r.latest_decision ? `القرار: ${DECISION_AR[r.latest_decision] ?? r.latest_decision}` : "بلا قرار"}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={async () => setDry((await rpc<Record<string, unknown>>("admin_reconciliation_dry_run", { _invoice_id: r.invoice_id })).data)}>تجربة بلا تنفيذ</Button>
              <Input aria-label={`ملاحظة ${r.invoice_number}`} className="h-8 w-48" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة" />
              {Object.keys(DECISION_AR).map((d) => <Button key={d} size="sm" variant="outline" disabled={note.trim().length < 3} onClick={() => decide(r.invoice_id, d)}>{DECISION_AR[d]}</Button>)}
            </div>
          </li>
        ))}
      </ul>
      {dry && <pre aria-label="نتيجة التجربة" className="mt-3 max-h-60 overflow-auto rounded bg-secondary/40 p-2 text-[11px]" dir="ltr">{JSON.stringify(dry, null, 2)}</pre>}
      {msg && <p role="status" className="mt-2 text-xs">{msg}</p>}
    </Card>
  );
}

type Out = { id: string; template: string; channel: string; recipient_role: string; status: string; attempts: number; last_error: string | null };
function QueueAndDiagnostics() {
  const [d, setD] = useState<Record<string, unknown> | null>(null); const [q, setQ] = useState<Out[]>([]); const [err, setErr] = useState<string | null>(null);
  const [release, setRelease] = useState<{ payment_id: string; eligible: boolean; reason: string }[]>([]);
  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([rpc<Record<string, unknown>>("admin_diagnostics"), rpc<Out[]>("admin_outbox_overview", { _limit: 30 }),
      rpc<{ payment_id: string; eligible: boolean; reason: string }[]>("admin_preview_auto_release")]);
    setErr(a.error ? errText(a.error) : null); setD(a.data); setQ(b.data ?? []); setRelease(c.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const download = () => {
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `tklh-diagnostics-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  const dead = useMemo(() => q.filter((x) => x.status === "dead"), [q]);
  return (
    <Card className="p-5" aria-label="الإشعارات والتشخيص">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black">الإشعارات والتشخيص</h2>
        <div className="flex gap-2"><Button size="sm" variant="outline" onClick={load}>تحديث</Button><Button size="sm" onClick={download} disabled={!d}>تنزيل التشخيص</Button></div>
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {d && (
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" aria-label="ملخص التشخيص">
          <span>فروقات مالية: {String(d.money_drift_bookings)}</span><span>دفعات محتجزة: {String(d.held_payments)}</span>
          <span>إشعارات فاشلة مفتوحة: {String(d.notification_failures_open)}</span><span>فواتير قديمة بلا قرار: {String(d.legacy_shared_invoices_undecided)}</span>
          <span>متابعات مالية لإعادة الإسناد: {String(d.reassignments_money_followup_open ?? 0)}</span><span>شركاء موقوفون: {String(d.suspended_partners)}</span>
        </div>
      )}
      <h3 className="mt-4 text-sm font-bold">رسائل متوقفة ({dead.length})</h3>
      <ul className="mt-1 space-y-1 text-xs" aria-label="رسائل متوقفة">
        {dead.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-2 rounded border border-border p-2">
            <span>{x.template} · {x.channel} · {x.recipient_role} · {x.attempts} محاولات · {x.last_error ?? ""}</span>
            <Button size="sm" variant="outline" onClick={async () => { await rpc("admin_outbox_requeue", { _id: x.id }); load(); }}>إعادة المحاولة</Button>
          </li>
        ))}
      </ul>
      <h3 className="mt-4 text-sm font-bold">معاينة الإفراج التلقائي (قراءة فقط)</h3>
      <p className="text-[11px] text-muted-foreground">لا يوجد مُشغِّل مجدول مفعّل. المعاينة تعرض ما كان سيُفرج عنه وسبب الاستبعاد.</p>
      <ul className="mt-1 space-y-1 text-xs" aria-label="معاينة الإفراج">
        {release.slice(0, 20).map((r) => <li key={r.payment_id}>#{r.payment_id.slice(0, 8)} · {r.eligible ? "مؤهل" : "مستبعد"} · {r.reason}</li>)}
      </ul>
    </Card>
  );
}
