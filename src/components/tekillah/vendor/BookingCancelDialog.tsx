import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { bookingsService, authService } from "@/domain";
import { fmtDate } from "@/i18n/format";
import type { UnifiedBooking } from "@/domain/bookings/feed";

export const SECTION_LABEL: Record<string, string> = {
  men: L("قسم الرجال", "Men's Section"),
  women: L("قسم النساء", "Women's Section"),
  both: L("القسمان معاً", "Both Sections Together"),
};

const REASON_EN: Record<string, string> = {
  "طلب العميل الإلغاء": "Customer requested cancellation",
  "تعارض في التاريخ": "Date conflict",
  "عدم اكتمال الدفع": "Incomplete payment",
  "ظرف طارئ لدى المزود": "Vendor emergency",
  "سبب آخر": "Other reason",
};

const CANCEL_REASONS = ["طلب العميل الإلغاء", "تعارض في التاريخ", "عدم اكتمال الدفع", "ظرف طارئ لدى المزود", "سبب آخر"];

/**
 * The one place a partner cancels a confirmed booking or declines a request: a reason is
 * mandatory before the date is released. Used by the bookings list and the overview.
 */
export const BookingCancelDialog = ({
  target,
  mode,
  onClose,
  onDone,
}: {
  target: UnifiedBooking | null;
  mode: "cancel" | "reject";
  onClose: () => void;
  onDone: () => void;
}) => {
  const [reasonChoice, setReasonChoice] = useState<string>(CANCEL_REASONS[0]);
  const [reasonText, setReasonText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) return;
    setReasonChoice(CANCEL_REASONS[0]);
    setReasonText("");
  }, [target?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const finalReason = reasonChoice === "سبب آخر" ? reasonText.trim() : reasonChoice;

  const submit = async () => {
    if (!target) return;
    if (!finalReason) {
      toast.error(L("يجب إدخال سبب الإلغاء", "Cancellation reason is required"));
      return;
    }
    setBusy(true);
    const { data: auth } = await authService.getUser();
    const uid = auth?.user?.id ?? null;
    const { error } =
      mode === "cancel"
        ? await bookingsService.cancel(target.id, finalReason, uid, "vendor")
        : await bookingsService.rejectWithReason(target.id, finalReason, uid, "vendor");
    setBusy(false);
    if (error) {
      toast.error(userMessage(error));
      return;
    }
    toast.success(mode === "cancel" ? L("تم إلغاء الحجز وإعادة التاريخ متاحاً", "Booking cancelled and date made available") : L("تم رفض الطلب وتحرير التاريخ", "Request rejected and date freed"));
    onDone();
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir={L("rtl", "ltr")} className="sm:max-w-md">
        <DialogHeader className="text-start">
          <DialogTitle>{mode === "cancel" ? L("إلغاء الحجز", "Cancel Booking") : L("رفض الطلب", "Reject Request")}</DialogTitle>
          <DialogDescription>
            {target?.booking_section
              ? L(`سيعود ${SECTION_LABEL[target.booking_section] ?? ""} متاحاً في ${fmtDate(target.event_date)}.`, `${SECTION_LABEL[target.booking_section] ?? ""} will be available again on ${fmtDate(target.event_date)}.`)
              : L("سيعود هذا التاريخ متاحاً للعملاء فوراً.", "This date will be immediately available to customers.")}{" "}
            {L("لن يُحذف الحجز — تبقى بياناته محفوظة في السجل.", "The booking will not be deleted — its data remains saved in the record.")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="mb-2 block text-xs font-bold">{L("سبب الإلغاء (إلزامي)", "Cancellation reason (mandatory)")}</Label>
            <div className="grid gap-2">
              {CANCEL_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReasonChoice(r)}
                  aria-pressed={reasonChoice === r}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-start text-sm font-medium transition-colors ${
                    reasonChoice === r ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/70 hover:border-primary/40"
                  }`}
                >
                  {L(r, REASON_EN[r] ?? r)}
                </button>
              ))}
            </div>
          </div>
          {reasonChoice === "سبب آخر" && (
            <Textarea value={reasonText} onChange={(e) => setReasonText(e.target.value)} placeholder={L("اكتب السبب بالتفصيل", "Write the reason in detail")} rows={3} />
          )}
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={submit} disabled={!finalReason || busy} className="tkpp-btn">
            {busy && <Loader2 className="me-1 h-4 w-4 animate-spin" />}
            {mode === "cancel" ? L("تأكيد الإلغاء", "Confirm Cancellation") : L("تأكيد الرفض", "Confirm Rejection")}
          </Button>
          <Button variant="outline" className="tkpp-btn gh" onClick={onClose}>
            {L("تراجع", "Go back")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
