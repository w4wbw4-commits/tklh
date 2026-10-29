// P0 unit tests: identity helpers, migration planning, admin-only migration
// handler, dual-domain partner sign-in. Stubs only (the real auth server is
// exercised in tests/e2e).
import { describe, expect, it, vi } from "vitest";
import {
  IDENTITY_DOMAIN, LEGACY_IDENTITY_DOMAIN, findPhoneIdentity, identityEmail, legacyIdentityEmail,
  listAllUsers, parseIdentityEmail, signInPhonePasswordDual, type AuthUserLite,
} from "../../functions/_shared/identity-domain.ts";
import { planMigration, runMigration, type AdminApi } from "../../functions/_shared/identity-domain-migrate.ts";
import { CONFIRM_FORWARD, CONFIRM_ROLLBACK, createMigrateHandler } from "../../functions/identity-domain-migrate/handler.ts";
import { LEGACY_SYNTHETIC_DOMAIN, SYNTHETIC_DOMAIN } from "../../../phase1-auth/functions/_shared/otp-v2/ports.ts";

const P = "+966512345678";
const L = (n: string) => `9665${n}@${LEGACY_IDENTITY_DOMAIN}`;
const O = (n: string) => `9665${n}@${IDENTITY_DOMAIN}`;

function fakeAdmin(input: AuthUserLite[]): AdminApi & { users: AuthUserLite[]; updates: number } {
  const users = input.map((u) => ({ email_confirmed_at: "2026-01-01T00:00:00Z", ...u }));
  const a = {
    users, updates: 0,
    async listUsers({ page, perPage }: { page: number; perPage: number }) {
      return { data: { users: users.slice((page - 1) * perPage, page * perPage) }, error: null };
    },
    async updateUserById(id: string, attrs: { email: string }) {
      a.updates++;
      if (users.some((u) => u.email === attrs.email && u.id !== id)) return { data: null, error: { code: "email_exists", status: 422 } };
      const u = users.find((x) => x.id === id)!; u.email = attrs.email;
      return { data: { user: u }, error: null };
    },
    async getUserById(id: string) { return { data: { user: users.find((x) => x.id === id) ?? null }, error: null }; },
  };
  return a;
}

describe("identity helpers", () => {
  it("official domain is phone.tklh.sa everywhere (P0 package == Phase 1 candidate)", () => {
    expect(IDENTITY_DOMAIN).toBe("phone.tklh.sa");
    expect(SYNTHETIC_DOMAIN).toBe(IDENTITY_DOMAIN);
    expect(LEGACY_SYNTHETIC_DOMAIN).toBe(LEGACY_IDENTITY_DOMAIN);
    expect(identityEmail(P)).toBe("966512345678@phone.tklh.sa");
    expect(legacyIdentityEmail(P)).toBe("966512345678@phone.tekillah.app");
  });
  it("never builds identities on the bare business domain (Google mail) or for non-Saudi numbers", () => {
    expect(identityEmail(P).endsWith("@tklh.sa")).toBe(false);
    for (const bad of ["+15551234567", "0512345678", "+96651234567", "+9665123456789"]) expect(() => identityEmail(bad)).toThrow();
  });
  it("parses only exact synthetic shapes", () => {
    expect(parseIdentityEmail(L("12345678"))).toEqual({ phone: "+966512345678", legacy: true });
    expect(parseIdentityEmail(O("12345678"))).toEqual({ phone: "+966512345678", legacy: false });
    for (const bad of ["x@phone.tklh.sa", "9665123@phone.tklh.sa", "966512345678@tklh.sa", "966512345678@PHONE.TKLH.SA", null]) {
      expect(parseIdentityEmail(bad)).toBeNull();
    }
  });
  it("lookup is paginated, finds either domain, and reports conflicts", async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `u${i}`, email: `x${i}@example.invalid` }));
    const a = fakeAdmin([...many, { id: "leg", email: L("12345678") }]);
    expect(await listAllUsers(a, 3)).toHaveLength(8);
    expect(await findPhoneIdentity(a, P, 3)).toEqual({ kind: "one", userId: "leg", email: L("12345678"), legacy: true });
    a.users.push({ id: "off", email: O("12345678") });
    expect(await findPhoneIdentity(a, P, 3)).toEqual({ kind: "conflict", userIds: ["leg", "off"] });
    expect(await findPhoneIdentity(a, "+966599999999", 3)).toEqual({ kind: "none" });
  });
});

describe("migration plan / run", () => {
  it("plans legacy -> official, skips done, reports conflicts and non-synthetic, never touches conflicts", async () => {
    const a = fakeAdmin([
      { id: "a", email: L("00000001") }, { id: "b", email: O("00000002") },
      { id: "c", email: L("00000003") }, { id: "d", email: O("00000003") }, // conflict pair
      { id: "e", email: "owner@example.invalid" }, { id: "f", email: "bad@phone.tekillah.app" },
    ]);
    const plan = planMigration(a.users);
    expect(plan.toMigrate).toEqual([{ userId: "a", target: O("00000001") }]);
    expect([plan.alreadyDone, plan.conflicts, plan.nonSynthetic, plan.malformedSynthetic])
      .toEqual([2, [{ phoneUserIds: ["c", "d"] }], 1, 1]);
    const dry = await runMigration(a, { execute: false });
    expect([dry.planned, dry.migrated, a.updates]).toEqual([1, 0, 0]);
    const run = await runMigration(a, { execute: true });
    expect([run.migrated, run.failed.length]).toEqual([1, 0]);
    expect(a.users.find((u) => u.id === "c")!.email).toBe(L("00000003")); // conflict untouched
    const again = await runMigration(a, { execute: true });
    expect([again.planned, again.migrated]).toEqual([0, 0]); // idempotent
  });
  it("unconfirmed legacy identities are reported, never renamed or confirmed", async () => {
    const a = fakeAdmin([{ id: "u", email: L("00000010"), email_confirmed_at: null }, { id: "c", email: L("00000011") }]);
    const r = await runMigration(a, { execute: true });
    expect([r.planned, r.migrated, r.unconfirmed]).toEqual([1, 1, ["u"]]);
    expect(a.users.find((x) => x.id === "u")!.email).toBe(L("00000010"));
  });
  it("records a failed rename (target claimed concurrently) instead of creating a duplicate", async () => {
    const a = fakeAdmin([{ id: "a", email: L("00000009") }]);
    const real = a.updateUserById.bind(a);
    a.updateUserById = async (id, attrs) => { a.users.push({ id: "racer", email: attrs.email }); return real(id, attrs); };
    const r = await runMigration(a, { execute: true });
    expect(r.failed).toEqual([{ userId: "a", reason: "email_exists" }]);
    expect(a.users.filter((u) => u.email === O("00000009"))).toHaveLength(1);
  });
  it("rollback is refused unless the legacy domain is asserted controlled with a null MX", async () => {
    const a = fakeAdmin([{ id: "a", email: O("00000004") }]);
    await expect(runMigration(a, { execute: true, direction: "rollback" })).rejects.toThrow(/rollback_refused/);
    const r = await runMigration(a, { execute: true, direction: "rollback", legacyDomainControlledWithNullMx: true });
    expect(r.migrated).toBe(1);
    expect(a.users[0].email).toBe(L("00000004"));
  });
});

describe("identity-domain-migrate handler", () => {
  const call = (h: (r: Request) => Promise<Response>, body: unknown, auth = "Bearer " + "t".repeat(40), origin = "https://admin.tklh.sa") =>
    h(new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { authorization: auth, origin, "content-type": "application/json" } }));
  it("requires a valid admin bearer", async () => {
    const h = createMigrateHandler({ admin: fakeAdmin([]), callerIsAdmin: async () => false, legacyDomainSafe: false });
    expect((await call(h, {}, "")).status).toBe(401);
    expect((await call(h, {})).status).toBe(403);
    const throws = createMigrateHandler({ admin: fakeAdmin([]), callerIsAdmin: async () => { throw new Error("x"); }, legacyDomainSafe: false });
    expect((await call(throws, {})).status).toBe(403);
    expect((await call(h, {}, undefined, "https://evil.example")).status).toBe(403);
  });
  it("dry-run by default; execute needs the exact phrase; output has no emails or phones", async () => {
    const a = fakeAdmin([{ id: "11111111-1111-4111-8111-111111111111", email: L("12345678") }]);
    const h = createMigrateHandler({ admin: a, callerIsAdmin: async () => true, legacyDomainSafe: false });
    const dry = await call(h, {});
    const dryBody = await dry.json();
    expect([dry.status, dryBody.mode, dryBody.planned, a.updates]).toEqual([200, "dry-run", 1, 0]);
    expect(dry.headers.get("cache-control")).toBe("no-store");
    expect((await call(h, { mode: "execute" })).status).toBe(400);
    expect((await call(h, { mode: "execute", confirm: "yes" })).status).toBe(400);
    expect((await call(h, { mode: "execute", confirm: CONFIRM_FORWARD, extra: 1 })).status).toBe(400);
    const ex = await call(h, { mode: "execute", confirm: CONFIRM_FORWARD });
    const text = await ex.text();
    expect(JSON.parse(text)).toMatchObject({ ok: true, migrated: 1 });
    expect(text).not.toMatch(/@|9665/);
  });
  it("rollback refused while the legacy domain is not verified safe", async () => {
    const h = createMigrateHandler({ admin: fakeAdmin([]), callerIsAdmin: async () => true, legacyDomainSafe: false });
    expect((await call(h, { mode: "execute", direction: "rollback", confirm: CONFIRM_ROLLBACK })).status).toBe(409);
  });
});

describe("dual-domain partner sign-in (migration window)", () => {
  it("official first; legacy only after an invalid-credentials rejection; one generic failure", async () => {
    const ok = { error: null }; const bad = { error: { status: 400, code: "invalid_credentials" } };
    const s1 = vi.fn(async (e: string) => (e.endsWith(IDENTITY_DOMAIN) ? ok : bad));
    expect(await signInPhonePasswordDual(s1, P, "pw", { legacyFallback: true })).toBe(ok);
    expect(s1).toHaveBeenCalledTimes(1);
    const s2 = vi.fn(async (e: string) => (e.endsWith(LEGACY_IDENTITY_DOMAIN) ? ok : bad));
    expect(await signInPhonePasswordDual(s2, P, "pw", { legacyFallback: true })).toBe(ok);
    const firstBad = { error: { status: 400, code: "invalid_credentials" } };
    const s3 = vi.fn().mockResolvedValueOnce(firstBad).mockResolvedValueOnce({ error: { status: 400, code: "invalid_credentials" } });
    expect(await signInPhonePasswordDual(s3, P, "pw", { legacyFallback: true })).toBe(firstBad);
    const limited = { error: { status: 429, code: "over_request_rate_limit" } };
    const s4 = vi.fn(async () => limited);
    expect(await signInPhonePasswordDual(s4, P, "pw", { legacyFallback: true })).toBe(limited);
    expect(s4).toHaveBeenCalledTimes(1); // no fallback on rate limits / outages
    const s5 = vi.fn(async () => bad);
    await signInPhonePasswordDual(s5, P, "pw", { legacyFallback: false });
    expect(s5).toHaveBeenCalledTimes(1);
  });
});
