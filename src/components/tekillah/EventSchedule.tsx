// Shared event-day schedule: every provider booked on the event sees the full
// running order; a provider adds/removes only its own slots (enforced by RLS).
import { userMessage } from "@/lib/security/errors";
import { useEffect, useState } from "react";
import { Clock, Plus, Trash2, Loader2, AlertTriangle, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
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
const mins = (t: string) => { const [h, m] = t.slice(0, 5).split(":").map(Number); return h * 60 + m; };

/** Typical Saudi wedding running order — used as a suggestion for every provider. */
export const SUGGESTED_SEQUENCE: Array<{ cat: string; ar: string; en: string; start: string; end: string }> = [
  { cat: "beauty", ar: "الكوافيرة / خبيرة التجميل — تجهيز العروس", en: "Hair & makeup — bride preparation", start: "13:00", end: "17:00" },
  { cat: "photography", ar: "المصورة النسائية — جلسة التجهيز والفيرست لوك", en: "Female photographer — prep & first look", start: "17:00", end: "19:30" },
  { cat: "hall", ar: "القاعة والضيافة — استقبال الضيوف والعشاء", en: "Venue & catering — guests and dinner", start: "19:30", end: "23:59" },
  { cat: "dj", ar: "الدي جي — الزفة ودخول العروس", en: "DJ — zaffa and bride entrance", start: "21:30", end: "23:59" },
  { cat: "cars", ar: "سيارة الزفة — ختام الحفل", en: "Wedding car — end of night", start: "23:00", end: "23:59" },
];

/** Items from different providers whose time ranges overlap. */
const clashes = (items: ScheduleItem[]) => {
  const ids = new Set<string>();
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (!a.end_time || !b.end_time || a.vendor_id === b.vendor_id) continue;
    if (mins(a.start_time) < mins(b.end_time) && mins(b.start_time) < mins(a.end_time)) { ids.add(a.id); ids.add(b.id); }
  }
  return ids;
};

export const EventSchedule = ({ eventId, vendorId, bookingId, compact }: Props) => {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith("ar");
  const L = (ar: string, en: string) => (isAr ? ar : en);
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
      toast.error(L("اكتب الوصف ووقت البداية", "Enter a description and start time"));
      return;
    }
    if (end && end <= start) { toast.error(L("وقت النهاية يجب أن يكون بعد البداية", "End time must be after start time")); return; }
    setSaving(true);
    const { error } = await eventsService.addScheduleItem({
      event_id: eventId, vendor_id: vendorId, booking_id: bookingId ?? null,
      title: title.trim(), start_time: start, end_time: end || null,
    });
    setSaving(false);
    if (error) { toast.error(userMessage(error)); return; }
    setTitle(""); setStart(""); setEnd("");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await eventsService.deleteScheduleItem(id);
    if (error) { toast.error(userMessage(error)); return; }
    load();
  };

  const clash = clashes(items);

  return (
    <section dir={isAr ? "rtl" : "ltr"} className={`rounded-2xl border border-border bg-card ${compact ? "p-3" : "p-4"}`}>
      <h3 className="mb-3 flex items-center gap-2 font-arabic text-sm font-semibold text-foreground">
        <Clock className="h-4 w-4 text-primary" /> {L("جدول يوم المناسبة", "Event-day schedule")}
      </h3>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
      ) : items.length === 0 ? (
        <p className="text-xs text-foreground/60">{L("لم يحدد المزودون أوقاتهم بعد.", "Providers have not set their times yet.")}</p>
      ) : (
        <ol className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className={`flex items-center justify-between gap-2 rounded-xl border bg-background p-2 text-xs ${clash.has(it.id) ? "border-destructive/60" : "border-border"}`}>
              <div className="min-w-0">
                <div className="font-semibold text-foreground" dir="ltr">
                  {hhmm(it.start_time)}{it.end_time ? ` – ${hhmm(it.end_time)}` : ""}
                </div>
                <div className="text-foreground/80">{it.title}</div>
                {it.vendor?.business_name && <div className="text-[11px] text-foreground/55">{it.vendor.business_name}</div>}
                {clash.has(it.id) && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-destructive">
                    <AlertTriangle className="h-3 w-3" /> {L("يتداخل مع مزود آخر — نسّقوا التسليم", "Overlaps another provider — coordinate the handoff")}
                  </div>
                )}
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
      <details className="mt-3 rounded-xl border border-accent/40 bg-accent/5 p-2 text-xs">
        <summary className="flex cursor-pointer items-center gap-1 font-semibold text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-accent" /> {L("الترتيب المقترح ليوم المناسبة", "Suggested running order")}
        </summary>
        <ol className="mt-2 space-y-1">
          {SUGGESTED_SEQUENCE.map((s) => (
            <li key={s.cat} className="flex items-center justify-between gap-2">
              <span className="text-foreground/80">{isAr ? s.ar : s.en}</span>
              <span className="flex items-center gap-2">
                <span className="font-semibold text-foreground" dir="ltr">{s.start} – {s.end}</span>
                {vendorId && (
                  <button type="button" className="text-[11px] font-semibold text-accent underline"
                    onClick={() => { setTitle(isAr ? s.ar : s.en); setStart(s.start); setEnd(s.end); }}>
                    {L("استخدم", "Use")}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ol>
      </details>
      {vendorId && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Input className="col-span-2" placeholder={L("مثال: وصول فريق التجهيز", "e.g. setup team arrives")} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} aria-label={L("وقت البداية", "Start time")} dir="ltr" />
          <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} aria-label={L("وقت النهاية", "End time")} dir="ltr" />
          <Button size="sm" onClick={add} disabled={saving} className="col-span-2 rounded-full sm:col-span-4">
            <Plus className="me-1 h-4 w-4" /> {L("إضافة وقتي للجدول", "Add my time to the schedule")}
          </Button>
        </div>
      )}
    </section>
  );
};
