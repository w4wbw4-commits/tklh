import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { bookingsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { BOOKINGS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { PortalCard, PortalEmpty } from "@/components/tekillah/vendor/portal/parts";
import { Checkbox } from "@/components/ui/checkbox";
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
      <div className="tkpp-split">
        <PortalCard>
          <h3>{L(L("المناسبات القادمة", "Upcoming Events"), "Upcoming Events")}</h3>
          {bookings.length === 0 ? (
            <p className="tkpp-s tkpp-quiet">{L(L("لا توجد مناسبات قادمة.", "No upcoming events."), "No upcoming events.")}</p>
          ) : (
            <div className="tkpp-pick">
              {bookings.map((b) => (
                <button key={b.id} type="button" onClick={() => setSelected(b.id)} aria-pressed={selected === b.id} className={selected === b.id ? "on" : ""}>
                  <b>{L("حجز #", "Booking #")}{b.id.slice(0, 6)}</b>
                  <small>
                    {new Date(b.event_date).toLocaleDateString(L("ar-SA-u-nu-latn", "en-US"), { weekday: "long", day: "numeric", month: "long" })}
                  </small>
                </button>
              ))}
            </div>
          )}
        </PortalCard>
        {!selected ? (
          <PortalEmpty title={L(L("اختر مناسبة لعرض قائمة المهام.", "Select an event to view tasks."), "Select an event to view tasks.")} />
        ) : (
          <PortalCard>
            <div className="tkpp-progress flat" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={L("التقدم", "Progress")}>
              <span>{L(L("التقدم", "Progress"), "Progress")}</span>
              <i><i style={{ width: `${pct}%` }} /></i>
              <em>{done} / {total} ({Math.round(pct)}%)</em>
            </div>
            <div className="tkpp-tasks">
              {Object.entries(grouped).map(([cat, list]) => {
                const meta = catIcons[cat as keyof typeof catIcons];
                return (
                  <section key={cat}>
                    <h4><i><meta.Icon /></i>{meta.label}</h4>
                    {list.map((it) => (
                      <label key={it.id} data-done={it.done}>
                        <Checkbox checked={it.done} onCheckedChange={() => toggle(it)} />
                        <span>{it.title}</span>
                      </label>
                    ))}
                  </section>
                );
              })}
            </div>
          </PortalCard>
        )}
      </div>
    </PortalLayout>
  );
};

export default PartnerChecklistsPage;
