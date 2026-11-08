// bun test review/remaining/tests/unit
import { describe, expect, test } from "bun:test";
import { addHours, isHourlyCategory, mapRequestError, preliminaryPrice, riyadhNow, validateRequest } from "../../app-overlay/src/domain/bookings/hourlyTime";

const NOW = new Date("2031-03-10T09:30:00Z"); // 12:30 in Riyadh (UTC+3)

describe("hourly categories (same list as the database)", () => {
  test("photography, cars, dj, beauty are hourly; hall and decor are not", () => {
    expect(["photography", "cars", "dj", "beauty"].every(isHourlyCategory)).toBe(true);
    expect(isHourlyCategory("hall") || isHourlyCategory("decor") || isHourlyCategory("catering")).toBe(false);
  });
});

describe("Riyadh time", () => {
  test("09:30 UTC is 12:30 in Riyadh on the same date", () => expect(riyadhNow(NOW)).toEqual({ date: "2031-03-10", hm: "12:30" }));
  test("22:30 UTC is already the next day in Riyadh", () => expect(riyadhNow(new Date("2031-03-10T22:30:00Z")).date).toBe("2031-03-11"));
});

describe("interval validation", () => {
  const base = { category: "photography", date: "2031-03-12", now: NOW };
  test("hourly without a time is refused", () => expect(validateRequest({ ...base })).toBe("time_required"));
  test("end before start is refused", () => expect(validateRequest({ ...base, start: "14:00", end: "13:00" })).toBe("end_before_start"));
  test("equal start and end is refused", () => expect(validateRequest({ ...base, start: "14:00", end: "14:00" })).toBe("end_before_start"));
  test("shorter than 30 minutes is refused", () => expect(validateRequest({ ...base, start: "14:00", end: "14:15" })).toBe("too_short"));
  test("longer than 12 hours is refused", () => expect(validateRequest({ ...base, start: "08:00", end: "20:30" })).toBe("too_long"));
  test("a valid 10:00–12:00 passes", () => expect(validateRequest({ ...base, start: "10:00", end: "12:00" })).toBeNull());
  test("today, a time already passed in Riyadh is refused", () => expect(validateRequest({ ...base, date: "2031-03-10", start: "12:00", end: "13:00" })).toBe("time_in_past"));
  test("today, a later time passes", () => expect(validateRequest({ ...base, date: "2031-03-10", start: "13:00", end: "14:00" })).toBeNull());
  test("a past date is refused for every category", () => expect(validateRequest({ category: "hall", date: "2031-03-09", now: NOW })).toBe("date_in_past"));
  test("day-based services need no time", () => expect(validateRequest({ category: "hall", date: "2031-03-12", now: NOW })).toBeNull());
});

describe("duration", () => {
  test("start + 2h", () => expect(addHours("10:00", 2)).toBe("12:00"));
  test("1.5h", () => expect(addHours("10:30", 1.5)).toBe("12:00"));
  test("never crosses midnight", () => expect(addHours("23:00", 2)).toBeNull());
});

describe("preliminary price", () => {
  test("package price wins", () => expect(preliminaryPrice({ packagePrice: 900, weekday: 500, weekend: 600, date: "2031-03-12" })).toBe(900));
  test("Wednesday uses the weekday price", () => expect(preliminaryPrice({ weekday: 500, weekend: 600, date: "2031-03-12" })).toBe(500));
  test("Friday uses the weekend price", () => expect(preliminaryPrice({ weekday: 500, weekend: 600, date: "2031-03-14" })).toBe(600));
  test("Saturday uses the weekend price", () => expect(preliminaryPrice({ weekday: 500, weekend: 600, date: "2031-03-15" })).toBe(600));
  test("no published price → null (no invented price)", () => expect(preliminaryPrice({ date: "2031-03-12" })).toBeNull());
});

describe("error mapping", () => {
  test("offline", () => expect(mapRequestError("TypeError: Failed to fetch").kind).toBe("network"));
  test("manual hold conflict", () => expect(mapRequestError("time_held_manually: 10:00").kind).toBe("conflict"));
  test("suspended partner", () => expect(mapRequestError("vendor_suspended").kind).toBe("suspended"));
  test("price rule", () => expect(mapRequestError("سعر الحجز غير صحيح").kind).toBe("price"));
});
