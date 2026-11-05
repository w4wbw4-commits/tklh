// ISOLATED CANDIDATE. Imported by no production code.
import { offerState, type Offer, type SearchDay, type SearchRequest } from "./searchAvailability.candidate";

export interface ServiceOption {
  id: string;
  vendorId?: string;
  category: string;
  active: boolean;
  approved: boolean;
  vendorActive?: boolean;
  archived?: boolean;
  section?: "men" | "women" | "both";
  days?: string[];
  durationHours?: number | null;
}
export interface Scope extends SearchRequest { date?: string }
export interface Decision { state: Offer; reason: string }
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const minutes = (s?: string) => {
  if (!s || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(s)) return null;
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};

/** Unknown inventory/query failures never become a positive availability claim. */
export function evaluateOption(option: ServiceOption, scope: Scope, rows: SearchDay[] | null): Decision {
  if (!option.active || !option.approved || option.archived || option.vendorActive === false)
    return { state: "unavailable", reason: "inactive" };
  if (!scope.date) return { state: "pending_confirmation", reason: "date_required" };
  const date = new Date(`${scope.date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scope.date) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== scope.date)
    return { state: "pending_confirmation", reason: "invalid_date" };
  if (option.days?.length && !option.days.includes(DAYS[date.getUTCDay()]))
    return { state: "unavailable", reason: "service_day" };
  if (option.category === "hall" && option.section && option.section !== "both" && option.section !== (scope.section ?? "both"))
    return { state: "unavailable", reason: "service_section" };
  if (!option.vendorId) return { state: "pending_confirmation", reason: "inventory_unmapped" };
  if (rows === null) return { state: "pending_confirmation", reason: "query_failed" };
  const day = rows.find(r => r.vendor_id === option.vendorId && r.date === scope.date);
  if (day && day.category !== option.category) return { state: "pending_confirmation", reason: "inventory_mismatch" };
  const hourly = ["photography", "cars", "dj", "beauty"].includes(option.category);
  if (hourly) {
    const start = minutes(scope.start), end = minutes(scope.end);
    if (start === null || end === null || end <= start) {
      if (day?.whole_day) return { state: "unavailable", reason: "conflict" };
      return { state: "pending_confirmation", reason: "valid_time_required" };
    }
    if (option.durationHours != null && (end - start) !== option.durationHours * 60)
      return { state: "pending_confirmation", reason: "duration_confirmation" };
  }
  const state = offerState(day, { ...scope, category: option.category });
  return { state, reason: state === "unavailable" ? "conflict" : state === "pending_confirmation" ? "time_required" : "scope_free" };
}

/** Keep pending options discoverable, but separate them from the available-only list. */
export function filterOptions(options: ServiceOption[], scope: Scope, rows: SearchDay[] | null) {
  const evaluated = options.map(option => ({ option, ...evaluateOption(option, scope, rows) }));
  return {
    available: evaluated.filter(x => x.state === "available"),
    pending: evaluated.filter(x => x.state === "pending_confirmation"),
    unavailable: evaluated.filter(x => x.state === "unavailable"),
  };
}

/** A restored selection is checked, never silently replaced or auto-confirmed. */
export const revalidateSelections = (options: ServiceOption[], scope: Scope, rows: SearchDay[] | null) =>
  options.map(option => ({ id: option.id, ...evaluateOption(option, scope, rows) }));