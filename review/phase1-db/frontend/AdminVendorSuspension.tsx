// STAGED CANDIDATE (Phase 1, Tasks A + 2) — not imported by the app.
// In AdminVendorsPanel: replace the Trash2 "delete" confirm with <VendorSuspensionControls/> in the
// same spot, add <SuspendedBadge/> next to the name, and render <SuspendedPendingBookings/> above the list.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Ban, RotateCcw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { suspendVendor, reactivateVendor } from "./vendorsAndCalendar.candidate";

export const SuspendedBadge = ({ active, suspendedAt }: { active: boolean; suspendedAt: string | null }) =>
  !active && suspendedAt ? <Badge variant="destructive">موقوف</Badge> : null;

export function VendorSuspensionControls({ vendor, onChanged }: {
  vendor: { id: string; business_name: string; active: boolean; approval_status: string; suspended_at: string | null };
  onChanged: () => void | Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const suspended = !vendor.active && !!vendor.suspended_at;

  const run = async (fn: () => Promise<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) { toast.error(error.message.includes("vendor_not_eligible") ? "لا يمكن إعادة تفعيل شريك غير معتمد" : error.message); return; }
    toast.success(ok); await onChanged();
  };

  if (suspended) {
    return (
      <Button size="sm" variant="outline" disabled={busy || vendor.approval_status !== "approved"}
        onClick={() => run(() => reactivateVendor(vendor.id), "أُعيد تفعيل الشريك")}>
        <RotateCcw className="h-4 w-4" /> إعادة تفعيل
      </Button>
    );
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-destructive"><Ban className="h-4 w-4" /> إيقاف</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="font-arabic">
        <DialogHeader>
          <DialogTitle>إيقاف {vendor.business_name}</DialogTitle>
          <DialogDescription>
            يختفي الشريك من الموقع ولا يستقبل حجوزات جديدة. تبقى كل الحجوزات والفواتير والدفعات كما هي،
            ويمكن إعادة التفعيل لاحقًا.
          </DialogDescription>
        </DialogHeader>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب الإيقاف (اختياري)" />
        <DialogFooter>
          <Button variant="destructive" disabled={busy}
            onClick={() => run(() => suspendVendor(vendor.id, reason), "أُوقف الشريك")}>تأكيد الإيقاف</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Row = { booking_id: string; business_name: string; event_date: string; status: string; booking_section: string | null; total_price: number | null; paid_amount: number };

/** Live bookings of suspended partners. Nothing here acts automatically; admins use the existing booking tools. */
export function SuspendedPendingBookings() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    (supabase.rpc.bind(supabase) as unknown as (f: string) => Promise<{ data: Row[] | null }>)("admin_suspended_vendor_bookings")
      .then(({ data }) => setRows(data ?? []));
  }, []);
  if (!rows.length) return null;
  return (
    <div className="mb-5 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <AlertTriangle className="h-4 w-4 text-destructive" /> حجوزات لدى شركاء موقوفين تحتاج قرارًا ({rows.length})
      </p>
      <ul className="mt-3 space-y-1 text-sm text-foreground/80">
        {rows.map((r) => (
          <li key={r.booking_id}>
            {r.business_name} · {r.event_date} · {r.status === "pending" ? "بانتظار التأكيد" : "مؤكد"}
            {r.paid_amount > 0 ? ` · مدفوع ${r.paid_amount}` : ""}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-foreground/60">ألغِ الحجز أو استبدل المزود من صفحة الحجوزات؛ لا يُلغى أي حجز تلقائيًا.</p>
    </div>
  );
}
