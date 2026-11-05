// STAGED CANDIDATE (Phase 1, Task D) — not imported by the app. Uses existing dialog/button styling.
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { DraftConflict } from "./useCustomerDraft";

const summary = (p: Record<string, unknown>) => {
  const step = typeof p.step === "number" ? p.step : null;
  const hasStudio = !!(p.studio || (p.selections as Record<string, unknown> | undefined)?.design);
  return [step ? `الخطوة ${step}` : null, hasStudio ? "يتضمن تصميم الكوشة" : null].filter(Boolean).join(" · ") || "مسودة";
};
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });

export function DraftConflictDialog({ conflict, onChoose }: {
  conflict: DraftConflict | null; onChoose: (keep: "this-device" | "other-device") => void;
}) {
  return (
    <Dialog open={!!conflict}>
      <DialogContent dir="rtl" className="font-arabic">
        <DialogHeader>
          <DialogTitle>لديك مسودتان مختلفتان</DialogTitle>
          <DialogDescription>حُفظت مسودة أخرى من جهاز ثانٍ. اختر أيهما تكمل بها؛ لن تُحذف الأخرى قبل اختيارك.</DialogDescription>
        </DialogHeader>
        {conflict && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-sm font-semibold text-foreground">هذا الجهاز</p>
              <p className="mt-1 text-sm text-foreground/70">{summary(conflict.local.payload)}</p>
              <p className="mt-1 text-xs text-foreground/50">{when(conflict.local.clientUpdatedAt)}</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-sm font-semibold text-foreground">جهاز آخر</p>
              <p className="mt-1 text-sm text-foreground/70">{summary(conflict.server.payload)}</p>
              <p className="mt-1 text-xs text-foreground/50">{when(conflict.server.clientUpdatedAt)}</p>
            </div>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onChoose("other-device")}>أكمل بمسودة الجهاز الآخر</Button>
          <Button onClick={() => onChoose("this-device")}>أكمل بمسودة هذا الجهاز</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
