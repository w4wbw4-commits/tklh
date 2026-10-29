// Phase 1B integration tests on the isolated local PostgreSQL: REAL candidate
// flows + REAL 001+002 SQL. Concurrency is genuine (separate connections).
// Skipped (reported BLOCKED) when REVIEW_DB_URL is absent.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../../harness/db.ts";
import { rpcStore } from "../../functions/_shared/otp-v2/adapters.ts";
import { customerSignIn, startChallenge, type FlowDeps } from "../../functions/_shared/otp-v2/flows.ts";
import { clientNet } from "../../functions/_shared/otp-v2/net.ts";
import { syntheticEmail, type AuthAdmin, type Profiles } from "../../functions/_shared/otp-v2/ports.ts";
import type { SmsProvider } from "../../functions/_shared/otp-v2/sms.ts";
import { sameNetwork, testNet } from "../helpers/net.ts";

const enabled = !!process.env.REVIEW_DB_URL;
const PEPPER = "integration-test-pepper-0123456789abcdef";
let h: Harness;
let seq = 0;
const nextPhone = () => `+9665${String(20_000_000 + ++seq * 7919).slice(-8)}`;

function sms(): SmsProvider & { codes: Map<string, string>; sends: number } {
  const codes = new Map<string, string>();
  const s = {
    enabled: true, codes, sends: 0,
    async send(to: string, body: string) {
      s.sends++;
      const m = /(\d{6})/.exec(body);
      if (m) codes.set(to, m[1]);
      return { status: "accepted" as const, providerRef: `ref-${s.sends}` };
    },
  };
  return s;
}
function auth(): AuthAdmin {
  return {
    async createPhoneUser(email) {
      try {
        const r = await h.admin`insert into auth.users (email) values (${email}) returning id`;
        return { kind: "created", id: r[0].id as string };
      } catch (e) {
        return (e as { code?: string }).code === "23505" ? { kind: "exists" } : { kind: "error" };
      }
    },
    async sessionTokenHash() { return "tokenhash_" + "a".repeat(32); },
    async setPassword() { return "ok"; },
  };
}
const profiles: Profiles = { get: async () => null, save: async () => true };
const deps = (s = sms()): FlowDeps & { sms: ReturnType<typeof sms> } =>
  ({ store: rpcStore(h.client), sms: s, auth: auth(), profiles, pepper: PEPPER }) as FlowDeps & { sms: ReturnType<typeof sms> };
const events = async (scope: string) =>
  (await h.admin`select count(*)::int n from public.otp_v2_security_events where scope = ${scope}`)[0].n as number;

describe.skipIf(!enabled)("Phase 1B: network limits + trusted identity on isolated PostgreSQL", () => {
  beforeAll(async () => { h = await createHarness(); });
  afterAll(async () => { if (h) await h.close(); });

  it("per-IP send cap: 25 concurrent sends to 25 different phones from ONE address -> exactly 10 SMS", async () => {
    const d = deps(); const ip = testNet();
    const results = await Promise.all(Array.from({ length: 25 }, () => startChallenge(d, nextPhone(), "signin", ip)));
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(10);
    expect(results.filter((r) => r.kind === "rate_limited")).toHaveLength(15);
    expect(d.sms.sends).toBe(10);
    expect(await events("send_ip")).toBe(15);
  });

  it("per-network cap: many hosts in one /24 (shared netHash) -> exactly 40 SMS", async () => {
    const d = deps(); const netHash = testNet().netHash;
    const results = await Promise.all(Array.from({ length: 50 }, () => startChallenge(d, nextPhone(), "signin", sameNetwork(netHash))));
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(40);
    expect(d.sms.sends).toBe(40);
  });

  it("combined phone+IP cap: 3 per hour for one phone from one address, even across purposes", async () => {
    const d = deps(); const ip = testNet(); const phone = nextPhone();
    const kinds: string[] = [];
    for (const purpose of ["signin", "register", "signin", "register"] as const) {
      // cooldown is per phone; backdate between tries so only the network rule decides
      await h.admin`update public.phone_otp_challenges set created_at = created_at - interval '61 seconds' where phone = ${phone}`;
      kinds.push((await startChallenge(d, phone, purpose, ip)).kind);
    }
    expect(kinds).toEqual(["ok", "ok", "ok", "rate_limited"]);
    // A different address for the same phone is not blocked by the combined rule.
    await h.admin`update public.phone_otp_challenges set created_at = created_at - interval '61 seconds' where phone = ${phone}`;
    expect((await startChallenge(d, phone, "signin", testNet())).kind).toBe("ok");
  });

  it("network denial happens BEFORE the per-phone budget (an attacker IP cannot burn a victim's hourly budget)", async () => {
    const d = deps(); const attacker = testNet(); const victim = nextPhone();
    for (let i = 0; i < 10; i++) await startChallenge(d, nextPhone(), "signin", attacker); // exhaust attacker host bucket
    for (let i = 0; i < 6; i++) expect((await startChallenge(d, victim, "signin", attacker)).kind).toBe("rate_limited");
    const rows = await h.admin`select count(*)::int n from public.phone_otp_challenges where phone = ${victim}`;
    expect(rows[0].n).toBe(0);
    expect((await startChallenge(d, victim, "signin", testNet())).kind).toBe("ok");
  });

  it("unknown address (missing/forged proxy header) uses one strict shared bucket: 30/h", async () => {
    const d = deps();
    const unknown = await clientNet(new Headers(), { trustedHops: 1, trustCfConnectingIp: false }, PEPPER);
    expect(unknown.known).toBe(false);
    const results = await Promise.all(Array.from({ length: 35 }, () => startChallenge(d, nextPhone(), "signin", unknown)));
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(30);
    expect(await events("send_unknown")).toBe(5);
    const ipUnknown = await h.admin`select count(*)::int n from public.otp_v2_security_events where event = 'ip_unknown'`;
    expect(ipUnknown[0].n).toBe(35);
  });

  it("verify: per-IP cap 30/10min across many challenges; denial does not consume challenge attempts", async () => {
    const d = deps(); const ip = testNet();
    const phones = Array.from({ length: 8 }, () => nextPhone());
    const ids: string[] = [];
    for (const p of phones) ids.push(((await startChallenge(d, p, "signin", testNet())) as { challengeId: string }).challengeId);
    const tries = phones.flatMap((p, i) => Array.from({ length: 4 }, () => ({ p, id: ids[i] }))); // 32 wrong guesses
    const results = await Promise.all(tries.map(({ p, id }) =>
      customerSignIn(d, { challengeId: id, phone: p, code: d.sms.codes.get(p) === "000000" ? "111111" : "000000", displayName: null, contactEmail: null, net: ip })));
    expect(results.filter((r) => r.kind === "rate_limited")).toHaveLength(2);
    const attempts = await h.admin`select coalesce(sum(attempts), 0)::int n from public.phone_otp_challenges where id = any(${ids}::uuid[])`;
    expect(attempts[0].n).toBe(30);
    // The right code from a different address still works (attempts < 5 each).
    const ok = await customerSignIn(d, { challengeId: ids[0], phone: phones[0], code: d.sms.codes.get(phones[0])!, displayName: null, contactEmail: null, net: testNet() });
    expect(ok.kind).toBe("ok");
  });

  it("global send breaker: total sends capped at 300 per 10 min across all addresses", async () => {
    await h.admin`delete from public.otp_v2_rate_buckets where scope = 'send_global'`;
    await h.admin`insert into public.otp_v2_rate_buckets (scope, key_hash, window_start, hits)
                  values ('send_global', 'global', to_timestamp(floor(extract(epoch from now()) / 600) * 600), 298)`;
    const d = deps();
    const results = await Promise.all(Array.from({ length: 5 }, () => startChallenge(d, nextPhone(), "signin", testNet())));
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(2);
    expect(d.sms.sends).toBe(2);
    await h.admin`delete from public.otp_v2_rate_buckets where scope = 'send_global'`;
  });

  it("buckets and events hold digests/tags only — no phone numbers or addresses", async () => {
    const b = await h.admin`select count(*)::int n from public.otp_v2_rate_buckets where key_hash !~ '^[0-9a-f]{64}$' and key_hash <> 'global'`;
    expect(b[0].n).toBe(0);
    const e = await h.admin`select count(*)::int n from public.otp_v2_security_events
                            where (ip_tag is not null and ip_tag !~ '^[0-9a-f]{12}$') or (phone_tag is not null and phone_tag !~ '^[0-9a-f]{12}$')`;
    expect(e[0].n).toBe(0);
    // Look for the actual 12-digit numbers used (a bare '%9665%' pattern also matches
    // random hex digests by chance — that made this check flaky, ~1 in 3 runs).
    const leak = await h.admin`select count(*)::int n from public.otp_v2_rate_buckets b
                               where exists (select 1 from public.phone_otp_challenges c
                                              where position(substr(c.phone, 2) in b.key_hash) > 0)`;
    expect(leak[0].n).toBe(0);
  });

  it("trusted identity: unconfirmed / banned / post-cutoff unmarked synthetic accounts are never adopted", async () => {
    const d = deps();
    const cases: [string, string][] = [
      ["unconfirmed", `insert into auth.users (email, email_confirmed_at) values ($1, null)`],
      ["banned", `insert into auth.users (email, banned_until) values ($1, now() + interval '1 day')`],
      ["unmarked", `insert into auth.users (email, raw_app_meta_data) values ($1, '{"provider":"email"}')`],
    ];
    for (const [label, sql] of cases) {
      const phone = nextPhone();
      await h.admin.unsafe(sql, [syntheticEmail(phone)]); // squatting the OFFICIAL identity the service would create
      const acct = await h.client.rpc("otp_v2_account_for_phone", { _phone: phone });
      expect(acct.data, label).toBeNull();
      const s = await startChallenge(d, phone, "signin", testNet()) as { challengeId: string };
      const r = await customerSignIn(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, displayName: null, contactEmail: null, net: testNet() });
      expect(r.kind, label).toBe("session_unavailable");
    }
    const conflicts = await h.admin`select count(*)::int n from public.otp_v2_security_events where event = 'identity_conflict'`;
    expect(conflicts[0].n).toBe(3);
  });

  it("trusted identity: pre-cutoff legacy accounts (no marker) remain usable", async () => {
    const phone = nextPhone();
    const u = await h.admin`insert into auth.users (email, raw_app_meta_data, created_at)
                            values (${phone.slice(1) + "@phone.tekillah.app"}, '{"provider":"email"}', now() - interval '30 days') returning id`;
    const acct = await h.client.rpc("otp_v2_account_for_phone", { _phone: phone });
    expect(acct.data).toBe(u[0].id);
  });

  it("new 002 objects: client roles cannot execute/read; definer functions hardened", async () => {
    for (const conn of [h.anon, h.authed]) {
      await expect(conn`select * from public.otp_v2_network_check('send', '+966500000001', ${"0".repeat(64)}, ${"0".repeat(64)}, true, ${"0".repeat(12)})`).rejects.toMatchObject({ code: "42501" });
      await expect(conn`select public.otp_v2_security_event('ip_unknown', null, null)`).rejects.toMatchObject({ code: "42501" });
      await expect(conn`select count(*) from public.otp_v2_rate_buckets`).rejects.toMatchObject({ code: "42501" });
      await expect(conn`select count(*) from public.otp_v2_settings`).rejects.toMatchObject({ code: "42501" });
    }
    // authenticated may SELECT security events, but RLS returns nothing to non-admins
    const rows = await h.authed`select count(*)::int n from public.otp_v2_security_events`;
    expect(rows[0].n).toBe(0);
    await expect(h.anon`select count(*) from public.otp_v2_security_events`).rejects.toMatchObject({ code: "42501" });
    const fns = await h.admin`
      select p.proname, p.prosecdef, p.proconfig,
             has_function_privilege('anon', p.oid, 'EXECUTE') a, has_function_privilege('authenticated', p.oid, 'EXECUTE') u
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('otp_v2_hit','otp_v2_network_check','otp_v2_prune','otp_v2_security_event','otp_v2_sha256')`;
    expect(fns).toHaveLength(5);
    for (const f of fns) {
      expect(f.proconfig).toEqual(['search_path=""']);
      expect(f.a).toBe(false);
      expect(f.u).toBe(false);
    }
  });
});

describe.skipIf(!enabled)("P0: dual identity domain lookup on isolated PostgreSQL", () => {
  beforeAll(async () => { h = await createHarness(); });
  afterAll(async () => { if (h) await h.close(); });
  const acct = async (phone: string) => (await h.client.rpc("otp_v2_account_for_phone", { _phone: phone })).data;

  it("finds a trusted LEGACY identity (not yet renamed) and an OFFICIAL one", async () => {
    const p1 = nextPhone(); const p2 = nextPhone();
    const a = await h.admin`insert into auth.users (email, created_at) values (${p1.slice(1) + "@phone.tekillah.app"}, now() - interval '30 days') returning id`;
    const b = await h.admin`insert into auth.users (email, raw_app_meta_data) values (${syntheticEmail(p2)}, '{"tklh_identity":"phone_v2"}') returning id`;
    expect(await acct(p1)).toBe(a[0].id);
    expect(await acct(p2)).toBe(b[0].id);
    expect(syntheticEmail(p2).endsWith("@phone.tklh.sa")).toBe(true);
  });
  it("two trusted identities for one phone (legacy + official) -> NULL; sign-in fails closed with identity_conflict", async () => {
    const phone = nextPhone();
    await h.admin`insert into auth.users (email, created_at) values (${phone.slice(1) + "@phone.tekillah.app"}, now() - interval '30 days')`;
    await h.admin`insert into auth.users (email, raw_app_meta_data) values (${syntheticEmail(phone)}, '{"tklh_identity":"phone_v2"}')`;
    expect(await acct(phone)).toBeNull();
    const d = deps();
    const s = await startChallenge(d, phone, "signin", testNet()) as { challengeId: string };
    const r = await customerSignIn(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, displayName: null, contactEmail: null, net: testNet() });
    expect(r.kind).toBe("session_unavailable");
  });
  it("a renamed identity keeps its bound challenge valid (same user id, new email)", async () => {
    const phone = nextPhone(); const d = deps();
    const u = await h.admin`insert into auth.users (email, created_at) values (${phone.slice(1) + "@phone.tekillah.app"}, now() - interval '30 days') returning id`;
    const s = await startChallenge(d, phone, "signin", testNet()) as { challengeId: string };
    await h.admin`update auth.users set email = ${syntheticEmail(phone)} where id = ${u[0].id}`; // the rename
    const r = await customerSignIn(d, { challengeId: s.challengeId, phone, code: d.sms.codes.get(phone)!, displayName: null, contactEmail: null, net: testNet() });
    expect(r.kind).toBe("ok");
    const n = await h.admin`select count(*)::int n from auth.users where email in (${syntheticEmail(phone)}, ${phone.slice(1) + "@phone.tekillah.app"})`;
    expect(n[0].n).toBe(1);
  });
});

describe.runIf(!enabled)("Phase 1B network integration", () => {
  it("is BLOCKED: no isolated database (REVIEW_DB_URL unset)", () => {
    expect(enabled).toBe(false);
  });
});
