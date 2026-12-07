import { useCallback, useEffect, useMemo, useState } from "react";
import { availabilityService, bookingsService } from "@/domain";
import {
  mergeBookingFeed,
  dayIndex,
  type AvailabilityRecord,
  type PlatformBookingRecord,
  type UnifiedBooking,
} from "@/domain/bookings/feed";

/**
 * Single live source for every partner booking screen: platform bookings plus
 * manual calendar bookings, merged by the shared normaliser and refreshed on
 * realtime changes from either table.
 */
export const useVendorBookingFeed = (vendorId?: string | null, channelKey = "feed") => {
  const [rows, setRows] = useState<UnifiedBooking[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!vendorId) return [] as UnifiedBooking[];
    const [bk, av] = await Promise.all([
      bookingsService.listForVendorWithPackageAsc(vendorId),
      availabilityService.listForVendor(vendorId),
    ]);
    const merged = mergeBookingFeed(
      ((bk.data ?? []) as unknown as PlatformBookingRecord[]),
      ((av.data ?? []) as unknown as AvailabilityRecord[]),
    );
    setRows(merged);
    setLoading(false);
    return merged;
  }, [vendorId]);

  useEffect(() => {
    if (!vendorId) return;
    let alive = true;
    const refresh = () => {
      void reload().then(() => {
        if (!alive) return;
      });
    };
    refresh();
    // Unique channel: the overview and the day manager it opens both read this feed at once.
    const unsubscribe = bookingsService.subscribeVendorBookingsUnique(vendorId, refresh);
    const channel = availabilityService.subscribeToVendorAvailability(
      `${channelKey}-avail-${vendorId}`,
      vendorId,
      refresh,
    );
    return () => {
      alive = false;
      unsubscribe();
      availabilityService.unsubscribe(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId, channelKey]);

  const byDate = useMemo(() => dayIndex(rows), [rows]);

  return { rows, byDate, loading, reload };
};
