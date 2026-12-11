import type { Service } from "@/lib/tklhPackages";
import { EXTRA_SERVICES, OTHER_SERVICE } from "./journeyData";

/** Wizard service keys the package catalog can price. */
const SERVICE_MAP: Record<string, Service> = {
  hall: "hall", decor: "decor", dinner: "dinner", hospitality: "hosp",
  photography: "photo", band: "band", audio: "sound", cars: "cars",
};

export const catalogServices = (selected: string[]): Service[] => [
  ...new Set(selected.map((s) => SERVICE_MAP[s]).filter((s): s is Service => !!s)),
];

/**
 * True when the catalog package cannot represent the customer's choices
 * (nothing maps, or a chosen service other than an extra request is outside the catalog) — the wizard
 * then ends at the interest form instead of an empty package.
 */
export const needsInterestForm = (selected: string[]) => {
  // R9: extra requests (perfume corner, specialty coffee, «خدمة أخرى») ride along with a package; they never decide the ending.
  const priced = selected.filter((s) => !EXTRA_SERVICES.includes(s) && s !== OTHER_SERVICE);
  return priced.length === 0 || priced.some((s) => !SERVICE_MAP[s]);
};
