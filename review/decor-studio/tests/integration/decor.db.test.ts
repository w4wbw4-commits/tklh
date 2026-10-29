import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHarness, asUser, type Harness } from "../../harness/db.ts";
import { DESIGN } from "../fixtures.ts";

let h: Harness;
const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", PARTNER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", OTHER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
let vendorA: string, vendorB: string;

async function guestRequest(selections: unknown) {
  const ticket = `TK-26-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X")}`;
  // guests have INSERT only (no RETURNING through RLS) — exactly like the live app
  await h.anon`insert into public.package_requests (ticket, name, phone, tier, event_date, men, women, selections, total)
    values (${ticket}, 'اختبار', '0500000000', 'tklh', '2026-11-19', 100, 100, ${h.anon.json(selections as never)}, 1000)`;
  const [r] = await h.admin`select id from public.package_requests where ticket = ${ticket}`;
  return r.id as string;
}

beforeAll(async () => {
  h = await createHarness();
  await h.admin`insert into public.user_roles (user_id, role) values (${ADMIN}, 'admin')`;
  [{ id: vendorA }] = await h.admin`insert into public.vendors (user_id, business_name) values (${PARTNER}, 'A') returning id`;
  [{ id: vendorB }] = await h.admin`insert into public.vendors (user_id, business_name) values (${OTHER}, 'B') returning id`;
});
afterAll(async () => { await h?.close(); });

describe("candidate 001 on an isolated database", () => {
  it("captures a V2 design from a guest request atomically, ignores V1-only requests", async () => {
    const withV2 = await guestRequest({ studio: { base: "K-H20" }, studioV2: DESIGN, studio_spec: { kind: "tklh.kosha-design-spec" } });
    const v1only = await guestRequest({ studio: { base: "K-H20" } });
    const rows = await h.admin`select package_request_id, design_ref, base_kosha, spec->>'kind' as kind from public.decor_designs`;
    expect(rows.map(r => r.package_request_id)).toEqual([withV2]);
    expect(rows[0]).toMatchObject({ design_ref: "design-test1", base_kosha: "K-H20", kind: "tklh.kosha-design-spec" });
    expect(rows.some(r => r.package_request_id === v1only)).toBe(false);
  });
  it("still saves the request when the design is malformed", async () => {
    const id = await guestRequest({ studioV2: { version: 2, id: "bad id with spaces", baseKosha: "K-H20" } });
    expect((await h.admin`select 1 from public.package_requests where id = ${id}`).length).toBe(1);
    expect((await h.admin`select 1 from public.decor_designs where package_request_id = ${id}`).length).toBe(0);
  });
  it("anon and unassigned users cannot read designs; the assigned partner and admins can", async () => {
    await expect(h.anon`select * from public.decor_designs`).rejects.toThrow(/permission denied/);
    await h.admin`update public.decor_designs set assigned_vendor_id = ${vendorA}, status = 'assigned'`;
    expect((await asUser(h.authed, PARTNER, tx => tx`select id from public.decor_designs`)).length).toBe(1);
    expect((await asUser(h.authed, OTHER, tx => tx`select id from public.decor_designs`)).length).toBe(0);
    expect((await asUser(h.authed, ADMIN, tx => tx`select id from public.decor_designs`)).length).toBe(1);
  });
  it("clients cannot write designs or quotes directly", async () => {
    await expect(asUser(h.authed, PARTNER, tx => tx`update public.decor_designs set server_quote = '{"total":1}'`)).rejects.toThrow(/permission denied/);
    await expect(asUser(h.authed, ADMIN, tx => tx`insert into public.decor_designs (package_request_id, design_ref, base_kosha, design) select id, 'x', 'K-H1', '{"version":"2"}' from public.package_requests limit 1`)).rejects.toThrow(/permission denied/);
  });
  it("partners manage only their own inventory", async () => {
    await asUser(h.authed, PARTNER, tx => tx`insert into public.decor_inventory_items (vendor_id, kind, variant, unit_price) values (${vendorA}, 'prop', 'candles', 150)`);
    await expect(asUser(h.authed, PARTNER, tx => tx`insert into public.decor_inventory_items (vendor_id, kind, variant, unit_price) values (${vendorB}, 'prop', 'candles', 1)`)).rejects.toThrow(/row-level security/);
    expect((await asUser(h.authed, OTHER, tx => tx`select id from public.decor_inventory_items`)).length).toBe(0);
    const upd = await asUser(h.authed, OTHER, tx => tx`update public.decor_inventory_items set unit_price = 0 returning id`);
    expect(upd.length).toBe(0);
    await expect(h.anon`select * from public.decor_inventory_items`).rejects.toThrow(/permission denied/);
    await expect(asUser(h.authed, PARTNER, tx => tx`insert into public.decor_inventory_items (vendor_id, kind, variant, unit_price) values (${vendorA}, 'prop', 'candles', -5)`)).rejects.toThrow(/check constraint/);
  });
  it("availability: booked/blocked dates are unavailable; only the service role may ask", async () => {
    await h.admin`insert into public.vendor_availability (vendor_id, date, status) values (${vendorA}, '2026-11-19', 'booked'), (${vendorA}, '2026-11-20', 'pending')`;
    const [a] = await h.svc`select public.decor_vendor_available(${vendorA}, '2026-11-19') as v`;
    const [b] = await h.svc`select public.decor_vendor_available(${vendorA}, '2026-11-20') as v`;
    const [c] = await h.svc`select public.decor_vendor_available(${vendorA}, '2026-11-21') as v`;
    expect([a.v, b.v, c.v]).toEqual([false, true, true]);
    await expect(asUser(h.authed, PARTNER, tx => tx`select public.decor_vendor_available(${vendorA}, '2026-11-21')`)).rejects.toThrow(/permission denied/);
  });
});

describe("rollback", () => {
  it("removes every object from 001 and leaves package_requests working", async () => {
    const r = await createHarness({ rollback: true });
    try {
      const [o] = await r.admin`select to_regclass('public.decor_designs') d, to_regclass('public.decor_inventory_items') i, (select count(*) from pg_trigger where tgname = 'capture_decor_design')::int t`;
      expect(o).toMatchObject({ d: null, i: null, t: 0 });
      await r.anon`insert into public.package_requests (ticket, name, phone, tier, event_date, men, women, selections, total) values ('TK-26-ROLL', 'اختبار', '0500000000', 'tklh', '2026-11-19', 1, 1, ${r.anon.json({ studioV2: DESIGN } as never)}, 10)`;
      expect((await r.admin`select 1 from public.package_requests`).length).toBe(1);
    } finally { await r.close(); }
  });
});
