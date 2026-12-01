import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { bookingsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { BOOKINGS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { ChefHat, Sparkles, Users, Truck, Box } from "lucide-react";
import { toast } from "sonner";

type Booking = { id: string; event_date: string; vendor_id: string };
type Item = { id: string; booking_id: string; vendor_id: string; category: "catering" | "decoration" | "staff" | "logistics" | "other"; title: string; done: boolean };

const catIcons = {
  catering: { Icon: ChefHat, label: L("ضيافة", "Hospitality") },
  decoration: { Icon: Sparkles, label: L("ديكور", "Decor") },
  staff: { Icon: Users, label: L("فريق العمل", "Team") },
  logistics: { Icon: Truck, label: L("لوجستيات", "Logistics") },
  other: { Icon: Box, label: L("أخرى", "Other") },
};

const defaultItems = [
  { category: "catering" as const, title: L("تأكيد قائمة الطعام مع العميل", "Confirm Menu with Client") },
  { category: "catering" as const, title: L("حصر عدد الضيوف النهائي", "Final guest count") },
  { category: "decoration" as const, title: L("إعداد قاعة الاستقبال", "Setup Reception Hall") },
  { category: "decoration" as const, title: L("تركيب الإضاءة وممر الزفة", "Install Lighting & Aisle") },
  { category: "staff" as const, title: L("جدول مواعيد الفريق", "Team schedule") },
  { category: "logistics" as const, title: L("تجهيز موقف السيارات", "Prepare Parking") },
];

const PartnerChecklistsPage = () => {
  const { vendor } = usePartnerVendor();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    if (!vendor) return;
    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await bookingsService.listUpcomingForVendor(vendor.id, today);
      const list = (data as Booking[]) || [];
      setBookings(list);
      if (list[0] && !selected) setSelected(list[0].id);
    })();
  // eslint-disable-next-line
  }, [vendor?.id]);

  useEffect(() => {
    if (!selected || !vendor) { setItems([]); return; }
    (async () => {
      const { data } = await bookingsService.listChecklistsByCategory(selected);
      let list = ((data as unknown) as Item[]) || [];
      // Auto-seed defaults if empty
      if (list.length === 0) {
        const seeds = defaultItems.map((d) => ({ ...d, booking_id: selected, vendor_id: vendor.id, done: false }));
        const { data: inserted } = await bookingsService.insertChecklists(seeds as never);
        list = ((inserted as unknown) as Item[]) || [];
      }
      setItems(list);
    })();
  }, [selected, vendor]);

  const toggle = async (item: Item) => {
    setItems(items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)));
    const { error } = await bookingsService.setChecklistDone(item.id, !item.done);
    if (error) { toast.error(userMessage(error)); setItems(items); }
  };

  const grouped = items.reduce<Record<string, Item[]>>((acc, i) => {
    (acc[i.category] = acc[i.category] || []).push(i); return acc;
  }, {});
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  const pct = total ? (done / total) * 100 : 0;

  return (
    <PortalLayout>
      <PortalHeader title={L("قوائم مهام التشغيل", "Operation checklists")} subtitle={L("مهام تحضير لكل مناسبة لتضمن جاهزية الفريق", "Preparation tasks for each event to ensure team readiness")} />
      <PortalSubnav items={BOOKINGS_SUBNAV} />
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-4">
          <h3 className="mb-3 px-2 font-black">{L(L("المناسبات القادمة", "Upcoming Events"), "Upcoming Events")}</h3>
          {bookings.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">{L(L("لا توجد مناسبات قادمة.", "No upcoming events."), "No upcoming events.")}</p>
          ) : (
            <div className="space-y-1.5">
              {bookings.map((b) => (
                <button key={b.id} onClick={() => setSelected(b.id)}
                  className={`w-full rounded-xl border p-3 text-right transition-colors ${selected === b.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-muted/40 hover:border-primary/40"}`}>
                  <div className="text-sm font-bold">{L("حجز #", "Booking #")}{b.id.slice(0, 6)}</div>
                  <div className={`mt-0.5 text-xs ${selected === b.id ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                    {new Date(b.event_date).toLocaleDateString(L("ar-SA", "en-US"), { weekday: "long", day: "numeric", month: "long" })}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card className="p-5 lg:col-span-8">
          {!selected ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{L(L("اختر مناسبة لعرض قائمة المهام.", "Select an event to view tasks."), "Select an event to view tasks.")}</p>
          ) : (
            <>
              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-black">{L(L("التقدم", "Progress"), "Progress")}</span>
                  <span className="text-muted-foreground">{done} / {total} ({Math.round(pct)}%)</span>
                </div>
                <Progress value={pct} className="h-2" />
              </div>
              <div className="space-y-5">
                {Object.entries(grouped).map(([cat, list]) => {
                  const meta = catIcons[cat as keyof typeof catIcons];
                  return (
                    <div key={cat}>
                      <div className="mb-3 flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-secondary text-primary-deep"><meta.Icon className="h-4 w-4" /></span>
                        <h4 className="font-black">{meta.label}</h4>
                      </div>
                      <div className="space-y-1.5 pe-10">
                        {list.map((it) => (
                          <label key={it.id} className="flex cursor-pointer items-center gap-3 rounded-lg p-2.5 hover:bg-muted/60">
                            <Checkbox checked={it.done} onCheckedChange={() => toggle(it)} />
                            <span className={`text-sm ${it.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{it.title}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      </div>
    </PortalLayout>
  );
};

export default PartnerChecklistsPage;
