import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BellRing, CalendarClock, TagIcon, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { availabilityService, bookingsService } from "@/domain";

type SideAlert = { key: string; to: string; icon: typeof Wallet; title: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);



/**
 * Persistent "new booking request" alert for the partner portal.
 *
 * The attention state is derived from the bookings table (status = pending),
 * not from notification read state — so it keeps ringing until the partner
 * actually accepts or rejects the request. Realtime keeps the count live.
 */
export const PartnerRequestAlert = ({ vendorId, onPending }: { vendorId: string; onPending?: (count: number) => void }) => {
  const { t } = useTranslation();
  const [pending, setPending] = useState(0);
  const [side, setSide] = useState<SideAlert[]>([]);

  // The menu badge reads the same count, so the shell needs no query of its own.
  useEffect(() => {
    onPending?.(pending);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const { count, error } = await bookingsService.countPendingForVendor(vendorId);
      if (!alive || error) return;
      setPending(count ?? 0);
    };
    void refresh();
    const unsubscribe = bookingsService.subscribeVendorBookingsUnique(vendorId, () => void refresh());
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [vendorId]);

  // Offer-expiry, calendar and financial alerts (derived, read-only).
  useEffect(() => {
    let alive = true;
    void (async () => {
      const today = new Date();
      const soon = new Date(today);
      soon.setDate(soon.getDate() + 7);
      const [offers, upcoming, outstanding] = await Promise.all([
        availabilityService.listExpiredActiveOffers(vendorId, iso(today)),
        bookingsService.listConfirmedBetween(vendorId, iso(today), iso(soon)),
        bookingsService.listOutstandingForVendor(vendorId),
      ]);
      if (!alive) return;
      const next: SideAlert[] = [];
      const expired = offers.data?.length ?? 0;
      if (expired > 0) {
        next.push({
          key: "offers",
          to: "/partner/pricing",
          icon: TagIcon,
          title: t("portal.alerts.offerExpiry", {
            defaultValue: L("لديك {{count}} عرض موسمي منتهي وما زال مفعّلاً", "You have {{count}} expired seasonal offer(s) still active"),
            count: expired,
          }),
        });
      }
      const events = upcoming.data?.length ?? 0;
      if (events > 0) {
        next.push({
          key: "calendar",
          to: "/partner/calendar",
          icon: CalendarClock,
          title: t("portal.alerts.calendar", {
            defaultValue: L("{{count}} مناسبة مؤكدة خلال الأيام السبعة القادمة", "{{count}} confirmed event(s) in the next 7 days"),
            count: events,
          }),
        });
      }
      const due = (outstanding.data ?? []).filter(
        (b) => Number(b.total_price ?? 0) - Number(b.paid_amount ?? 0) > 0,
      );
      if (due.length > 0) {
        const amount = due.reduce(
          (sum, b) => sum + (Number(b.total_price ?? 0) - Number(b.paid_amount ?? 0)),
          0,
        );
        next.push({
          key: "finance",
          to: "/partner/reports",
          icon: Wallet,
          title: t("portal.alerts.finance", {
            defaultValue: L("مبالغ متبقية غير محصّلة: {{amount}} ر.س على {{count}} حجز", "Outstanding amounts due: {{amount}} SAR from {{count}} booking(s)"),
            amount: amount.toLocaleString("en-US"),
            count: due.length,
          }),
        });
      }
      setSide(next);
    })();
    return () => {
      alive = false;
    };
  }, [vendorId, t]);

  if (pending === 0 && side.length === 0) return null;

  const sideStrip = side.length > 0 && (
    <div className="tkpp-notes">
      {side.map(({ key, to, icon: Icon, title }) => (
        <Link
          key={key}
          to={to}
          className="tkpp-note"
        >
          <Icon />
          <span className="min-w-0">{title}</span>
        </Link>
      ))}
    </div>
  );

  if (pending === 0) return <>{sideStrip}</>;

  return (
    <>
    <Link
      to="/partner/bookings"
      role="alert"
      aria-live="polite"
      className="tkpp-note"
      data-tone="late"
      style={{ marginBottom: 8 }}
    >
      <BellRing />
      <div className="min-w-0">
        <div>
          {t("portal.alerts.pendingTitle", {
            defaultValue: L("لديك {{count}} طلب حجز بانتظار ردك", "You have {{count}} booking request(s) awaiting your response"),
            count: pending,
          })}
        </div>
        <small>
          {t("portal.alerts.pendingBody", {
            defaultValue: L("التنبيه يبقى ظاهراً حتى تقبل الطلب أو ترفضه.", "This alert will remain visible until you accept or reject the request."),
          })}
        </small>
      </div>
    </Link>
    {sideStrip}
    </>
  );

};
