// Phase 2: customer display of admin-linked catalog items (pure rule). Isolated overlay code.
import { describe, expect, it, vi } from "vitest";
vi.mock("@/domain/client", () => ({ db: {} }));
vi.mock("@/domain/availability/scoped", () => ({ serviceAvailability: vi.fn() }));
import { applyMapping, toItemState, MAPPED_AVAILABLE, MAPPED_UNAVAILABLE } from "../../phase1-db/app-overlay/src/lib/providers/mappedAvailability";

const base = { id: "v-amaken", category: "hall", name: "x", provider: "", description: "", price: 1, unit: "", slot: "hall", value: "amaken",
  images: [], available: true, reason: "التوفر النهائي يؤكده المنسق", availability: "pending_confirmation", tags: [] } as never;
const map = { catalog_item_id: "venue:amaken", mapping_id: "m", vendor_id: "v", package_id: null, managed_by: "partner" } as const;

describe("mapped catalog availability", () => {
  it("unlinked item stays pending even if a vendor state is passed", () => {
    const r = applyMapping(base, undefined, "available");
    expect(r.availability).toBe("pending_confirmation"); expect(r.available).toBe(true); expect(r.managedBy).toBeUndefined();
  });
  it("linked + server says available -> preliminary available", () => {
    const r = applyMapping(base, map, "available");
    expect(r.availability).toBe("available"); expect(r.reason).toBe(MAPPED_AVAILABLE); expect(r.managedBy).toBe("partner");
  });
  it("linked + unavailable -> cannot be added", () => {
    const r = applyMapping(base, map, "unavailable");
    expect(r.available).toBe(false); expect(r.reason).toBe(MAPPED_UNAVAILABLE);
  });
  it("linked + failed/unknown check -> pending, never available", () => {
    expect(applyMapping(base, map, undefined).availability).toBe("pending_confirmation");
    expect(applyMapping(base, map, toItemState("pending_confirmation")).availability).toBe("pending_confirmation");
  });
  it("catalog rule (e.g. Friday) wins over a link", () => {
    const fri = { ...(base as object), available: false, availability: "unavailable", reason: "متاحة وسط الأسبوع فقط" } as never;
    expect(applyMapping(fri, map, "available").available).toBe(false);
  });
});
