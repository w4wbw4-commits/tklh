// Applies the REAL customer-search rule (src/domain/availability/rules.ts, as used by StepVendors)
// to availability_for_dates() output. stdin: {rows, vendor, section}
import { indexByVendor, isSectionAvailable } from "../../../../src/domain/availability/rules";
const input = JSON.parse(await Bun.stdin.text());
const map = indexByVendor(input.rows ?? []);
console.log(isSectionAvailable(map.get(input.vendor), input.section) ? "available" : "hidden");
