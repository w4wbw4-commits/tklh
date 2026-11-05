// Candidate customer search rule (frontend/searchAvailability.candidate.ts) over availability_for_dates_v2().
import { indexSearchDays, isOfferable } from "../../frontend/searchAvailability.candidate";
const i = JSON.parse(await Bun.stdin.text());
const day = indexSearchDays(i.rows ?? []).get(i.vendor);
console.log(isOfferable(day, { category: i.category, section: i.section, start: i.start, end: i.end }) ? "available" : "hidden");
