import type { Service } from "@/lib/tklhPackages";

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
 * (nothing maps, or any chosen service is outside the catalog) — the wizard
 * then ends at the interest form instead of an empty package.
 */
export const needsInterestForm = (selected: string[]) =>
  selected.length === 0 || selected.some((s) => !SERVICE_MAP[s]);
