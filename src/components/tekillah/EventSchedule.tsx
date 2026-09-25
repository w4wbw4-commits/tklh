// Shared event-day schedule: every provider booked on the event sees the full
// running order; a provider adds/removes only its own slots (enforced by RLS).
import { useEffect, useState } from "react";
import { Clock, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { eventsService } from "@/domain";
import type { ScheduleItem } from "@/domain/events/service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  eventId: string;
  /** When set, the viewer is this provider and may add its own slots. */
  vendorId?: string | null;
  bookingId?: string | null;
  compact?: boolean;
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

export const EventSchedule = ({ eventId, vendorId, bookingId, compact }: Props) => {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data } = await eventsService.listSchedule(eventId);
    setItems((data ?? []) as unknown as ScheduleItem[]);
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [eventId]);

  const add = async () => {
    if (!vendorId || !title.trim() || !start) {
      toast.error("اكتب الوصف ووقت البداية");
      return;
    }
    if (end && end <= start) { toast.error("وقت النهاية يجب أن يكون بعد البداية"); return; }
    setSaving(true);
    const { error } = await eventsService.addScheduleItem({
      event_id: eventId, vendor_id: vendorId, booking_id: bookingId ?? null,
      title: title.trim(), start_time: start, end_time: end || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setTitle(""); setStart(""); setEnd("");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await eventsService.deleteScheduleItem(id);
    if (error) { toast.error(error.message); return; }
    load();
  };

  return (
    <section dir="rtl" className={`rounded-2xl border border-border bg-card ${compact ? "p-3" : "p-4"}`}>
      <h3 className="mb-3 flex items-center gap-2 font-arabic text-sm font-semibold text-foreground">
        <Clock className="h-4 w-4 text-primary" /> جدول يوم المناسبة
      </h3>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
      ) : items.length === 0 ? (
        <p className="text-xs text-foreground/60">لم يحدد المزودون أوقاتهم بعد.</p>
      ) : (
        <ol className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-foreground" dir="ltr">
                  {hhmm(it.start_time)}{it.end_time ? ` – ${hhmm(it.end_time)}` : ""}
                </div>
                <div className="text-foreground/80">{it.title}</div>
                {it.vendor?.business_name && <div className="text-[11px] text-foreground/55">{it.vendor.business_name}</div>}
              </div>
              {vendorId && it.vendor_id === vendorId && (
                <Button size="sm" variant="ghost" onClick={() => remove(it.id)} className="text-destructive hover:bg-destructive/10">
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}
      {vendorId && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Input className="col-span-2" placeholder="مثال: وصول فريق التجهيز" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} aria-label="وقت البداية" dir="ltr" />
          <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="وقت النهاية" dir="ltr" />
          <Button size="sm" onClick={add} disabled={saving} className="col-span-2 rounded-full sm:col-span-4">
            <Plus className="me-1 h-4 w-4" /> إضافة وقتي للجدول
          </Button>
        </div>
      )}
    </section>
  );
};
