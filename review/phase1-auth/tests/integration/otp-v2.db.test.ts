// Integration tests: REAL candidate flows + REAL candidate SQL on an isolated
// local PostgreSQL. Concurrency here is genuine (separate connections).
// Skipped (reported BLOCKED) when REVIEW_DB_URL is absent.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../../harness/db.ts";
import { rpcStore } from "../../functions/_shared/otp-v2/adapters.ts";
import {
  customerSignIn, partnerRegister, partnerReset, startChallenge, type FlowDeps,
} from "../../functions/_shared/otp-v2/flows.ts";
import type { AuthAdmin, Profiles } from "../../functions/_shared/otp-v2/ports.ts";
import type { SmsOutcome, SmsProvider } from "../../functions/_shared/otp-v2/sms.ts";
import { testNet as net } from "../helpers/net.ts";

const enabled = !!process.env.REVIEW_DB_URL;
const PEPPER = "integration-test-pepper-0123456789abcdef";

let h: Harness;
let phoneSeq = 0;
const nextPhone = () => `+9665${String(10_000_000 + ++phoneSeq * 7919).slice(-8)}`;

type Sms = SmsProvider & { last: Map<string, string>; notices: string[]; mode: "accept" | "reject" | "hang" };
function sms(): Sms {
  const last = new Map<string, string>();
  const s: Sms = {
    enabled: true, last, notices: [], mode: "accept",
    async send(to, body, signal) {
      if (s.mode === "hang") {
        return new Promise<SmsOutcome>((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
      }
      if (s.mode === "reject") return { status: "rejected" };
      const m = /(\d{6})/.exec(body);
      if (m) last.set(to, m[1]); else s.notices.push(to);
      return { status: "accepted", providerRef: `msg-${last.size}-${Date.now()}` };
    },
  };
  return s;
}

/** Fake auth that writes the identity into the DB stub, so uniqueness is enforced by PostgreSQL. */
function auth(opts: { tokenFails?: boolean } = {}): AuthAdmin & { setPasswordCalls: number; created: number } {
  const a = {
    setPasswordCalls: 0, created: 0,
    async createPhoneUser(email: string) {
      try {
        const r = await h.admin`insert into auth.users (email) values (${email}) returning id`;
        a.created++;
        return { kind: "created" as const, id: r[0].id as string };
      } catch (e) {
        return (e as { code?: string }).code === "23505" ? { kind: "exists" as const } : { kind: "error" as const };
      }
    },
    async sessionTokenHash() { return opts.tokenFails ? null : "tokenhash_" + "a".repeat(32); },
    async setPassword() { a.setPasswordCalls++; return "ok" as const; },
  };
  return a;
}
const profiles: Profiles = { get: async () => null, save: async () => true };

function deps(over: Partial<FlowDeps> = {}): FlowDeps & { sms: Sms } {
  return { store: rpcStore(h.client), sms: sms(), auth: auth(), profiles, pepper: PEPPER, ...over } as FlowDeps & { sms: Sms };
}
const row = async (id: string) => (await h.admin`select * from public.phone_otp_challenges where id = ${id}`)[0];
const backdate = (phone: string, secs: number) =>
  h.admin`update public.phone_otp_challenges set created_at = created_at - make_interval(secs => ${secs}) where phone = ${phone}`;

describe.skipIf(!enabled)("phone OTP v2 on isolated PostgreSQL", () => {
  beforeAll(async () => { h = await createHarness(); });
  afterAll(async () => { if (h) await h.close(); });

  it("retires legacy challenges and never accepts them", async () => {
    const legacy = await row("00000000-0000-4000-8000-000000000001");
    expect(legacy.consumed_at).not.toBeNull();
    expect(legacy.consumed_reason).toBe("legacy_retired");
    expect(legacy.purpose).toBeNull();
    const r = await h.client.rpc("otp_v2_verify", {
      _challenge_id: legacy.id, _phone: legacy.phone, _purpose: "signin", _code_hash: "0".repeat(64),
    });
    expect((r.data as { outcome: string }[])[0].outcome).toBe("invalid");
  });

  it("signin: new account, single use, no password calls", async () => {
    const d = deps(); const a = d.auth as ReturnType<typeof auth>;
    const phone = nextPhone();
    const s = await startChallenge(d, phone, "signin", net());
    expect(s.kind).toBe("ok");
    const challengeId = (s as { challengeId: string }).challengeId;
    const code = d.sms.last.get(phone)!;
    const ok = await customerSignIn(d, { challengeId, phone, code, displayName: null, contactEmail: null, net: net() });
    expect(ok.kind).toBe("ok");
    expect(a.created).toBe(1);
    const again = await customerSignIn(d, { challengeId, phone, code, displayName: null, contactEmail: null, net: net() });
    expect(again.kind).toBe("invalid");
    expect(a.setPasswordCalls).toBe(0);
    expect((await row(challengeId)).consumed_reason).toBe("verified");
    expect((await row(challengeId)).code_hash).toBe("");
  });

  it("signin: existing account is bound at issuance", async () => {
    const d = deps(); const a = d.auth as ReturnType<typeof auth>;
    const phone = nextPhone();
    const u = await h.admin`insert into auth.users (email) values (${phone.slice(1) + "@phone.tekillah.app"}) returning id`;
    const s = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    expect((await row(s.challengeId)).account_id).toBe(u[0].id);
    const r = await customerSignIn(d, { challengeId: s.challengeId, phone, code: d.sms.last.get(phone)!, displayName: null, contactEmail: null, net: net() });
    expect(r.kind).toBe("ok");
    expect(a.created).toBe(0);
  });

  it("concurrent valid verifies: exactly one success", async () => {
    const d = deps(); const phone = nextPhone();
    const s = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const code = d.sms.last.get(phone)!;
    const results = await Promise.all(Array.from({ length: 12 }, () =>
      customerSignIn(d, { challengeId: s.challengeId, phone, code, displayName: null, contactEmail: null, net: net() })));
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(1);
    expect(results.filter((r) => r.kind !== "ok").every((r) => r.kind === "invalid")).toBe(true);
  });

  it("concurrent invalid attempts: exactly 5 counted, then locked even for the right code", async () => {
    const d = deps(); const phone = nextPhone();
    const s = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const code = d.sms.last.get(phone)!;
    const wrong = code === "000000" ? "111111" : "000000";
    await Promise.all(Array.from({ length: 15 }, () =>
      customerSignIn(d, { challengeId: s.challengeId, phone, code: wrong, displayName: null, contactEmail: null, net: net() })));
    const r = await row(s.challengeId);
    expect(r.attempts).toBe(5);
    expect(r.consumed_reason).toBe("locked");
    const late = await customerSignIn(d, { challengeId: s.challengeId, phone, code, displayName: null, contactEmail: null, net: net() });
    expect(late.kind).toBe("invalid");
  });

  it("failed attempts persist across separate calls (no rollback)", async () => {
    const d = deps(); const phone = nextPhone();
    const s = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const wrong = d.sms.last.get(phone) === "999999" ? "888888" : "999999";
    await customerSignIn(d, { challengeId: s.challengeId, phone, code: wrong, displayName: null, contactEmail: null, net: net() });
    await customerSignIn(d, { challengeId: s.challengeId, phone, code: wrong, displayName: null, contactEmail: null, net: net() });
    expect((await row(s.challengeId)).attempts).toBe(2);
  });

  it("concurrent sends: one challenge issued, others cooldown, one live row", async () => {
    const d = deps(); const phone = nextPhone();
    const results = await Promise.all(Array.from({ length: 10 }, () => startChallenge(d, phone, "signin", net())));
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(1);
    expect(results.filter((r) => r.kind === "cooldown")).toHaveLength(9);
    const live = await h.admin`select count(*)::int n from public.phone_otp_challenges where phone = ${phone} and schema_version = 2 and consumed_at is null`;
    expect(live[0].n).toBe(1);
  });

  it("resend after cooldown supersedes the old code", async () => {
    const d = deps(); const phone = nextPhone();
    const s1 = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const code1 = d.sms.last.get(phone)!;
    await backdate(phone, 61);
    const s2 = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    expect(s2.challengeId).not.toBe(s1.challengeId);
    expect((await row(s1.challengeId)).consumed_reason).toBe("superseded");
    expect((await customerSignIn(d, { challengeId: s1.challengeId, phone, code: code1, displayName: null, contactEmail: null, net: net() })).kind).toBe("invalid");
    expect((await customerSignIn(d, { challengeId: s2.challengeId, phone, code: d.sms.last.get(phone)!, displayName: null, contactEmail: null, net: net() })).kind).toBe("ok");
  });

  it("hourly cap of 5 per phone, failed deliveries included", async () => {
    const d = deps(); const phone = nextPhone();
    d.sms.mode = "reject";
    for (let i = 0; i < 5; i++) {
      expect((await startChallenge(d, phone, "signin", net())).kind).toBe("sms_unavailable");
      await backdate(phone, 61);
    }
    d.sms.mode = "accept";
    const sixth = await startChallenge(d, phone, "signin", net());
    expect(sixth.kind).toBe("rate_limited");
  });

  it("provider reject / timeout: no usable challenge, row kept for limits", async () => {
    const d = deps({ smsTimeoutMs: 200 }); const phone = nextPhone();
    d.sms.mode = "reject";
    expect((await startChallenge(d, phone, "signin", net())).kind).toBe("sms_unavailable");
    await backdate(phone, 61);
    d.sms.mode = "hang";
    expect((await startChallenge(d, phone, "signin", net())).kind).toBe("sms_unavailable");
    const rows = await h.admin`select delivery_status, consumed_reason, code_hash from public.phone_otp_challenges where phone = ${phone} order by created_at`;
    expect(rows.map((r) => r.delivery_status)).toEqual(["rejected", "unknown"]);
    expect(rows.every((r) => r.code_hash === "" && r.consumed_reason.startsWith("delivery_"))).toBe(true);
  });

  it("expired code is rejected and retired", async () => {
    const d = deps(); const phone = nextPhone();
    const s = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    await h.admin`update public.phone_otp_challenges set expires_at = now() - interval '1 second' where id = ${s.challengeId}`;
    const r = await customerSignIn(d, { challengeId: s.challengeId, phone, code: d.sms.last.get(phone)!, displayName: null, contactEmail: null, net: net() });
    expect(r.kind).toBe("expired");
    expect((await row(s.challengeId)).consumed_reason).toBe("expired");
  });

  it("wrong purpose and wrong phone are rejected", async () => {
    const d = deps(); const phone = nextPhone();
    await h.admin`insert into auth.users (email) values (${phone.slice(1) + "@phone.tekillah.app"})`;
    const s = await startChallenge(d, phone, "reset", net()) as { challengeId: string };
    const code = d.sms.last.get(phone)!;
    expect((await customerSignIn(d, { challengeId: s.challengeId, phone, code, displayName: null, contactEmail: null, net: net() })).kind).toBe("invalid");
    expect((await partnerReset(d, { challengeId: s.challengeId, phone: nextPhone(), code, password: "abc12345", net: net() })).kind).toBe("invalid");
    // still usable for the right purpose + phone
    expect((await partnerReset(d, { challengeId: s.challengeId, phone, code, password: "abc12345", net: net() })).kind).toBe("ok");
  });

  it("wrong account: identity replaced after issuance invalidates the reset code", async () => {
    const d = deps(); const a = d.auth as ReturnType<typeof auth>; const phone = nextPhone();
    const email = phone.slice(1) + "@phone.tekillah.app";
    await h.admin`insert into auth.users (email) values (${email})`;
    const s = await startChallenge(d, phone, "reset", net()) as { challengeId: string };
    await h.admin`update auth.users set deleted_at = now(), email = ${"deleted-" + email} where email = ${email}`;
    await h.admin`insert into auth.users (email) values (${email})`;
    const r = await partnerReset(d, { challengeId: s.challengeId, phone, code: d.sms.last.get(phone)!, password: "abc12345", net: net() });
    expect(r.kind).toBe("invalid");
    expect(a.setPasswordCalls).toBe(0);
    expect((await row(s.challengeId)).consumed_reason).toBe("account_changed");
  });

  it("reset for unknown phone: generic ok, no SMS, row suppressed", async () => {
    const d = deps(); const phone = nextPhone();
    const r = await startChallenge(d, phone, "reset", net());
    expect(r.kind).toBe("ok");
    expect(d.sms.last.has(phone)).toBe(false);
    const rr = await row((r as { challengeId: string }).challengeId);
    expect(rr.delivery_status).toBe("suppressed");
    expect(rr.code_hash).toBe("");
  });

  it("register for an existing account: generic ok + no-code notice SMS (no enumeration); identity creation race-safe", async () => {
    const d = deps(); const phone = nextPhone();
    await h.admin`insert into auth.users (email) values (${phone.slice(1) + "@phone.tekillah.app"})`;
    const r = await startChallenge(d, phone, "register", net());
    expect(r.kind).toBe("ok");
    expect(d.sms.notices).toEqual([phone]);
    expect(d.sms.last.has(phone)).toBe(false);
    const rr = await row((r as { challengeId: string }).challengeId);
    expect([rr.delivery_status, rr.consumed_reason, rr.code_hash]).toEqual(["suppressed", "notice", ""]);

    const p2 = nextPhone(); const a = auth();
    const both = await Promise.all([
      a.createPhoneUser(p2.slice(1) + "@phone.tekillah.app", { displayName: p2, phone: p2 }),
      a.createPhoneUser(p2.slice(1) + "@phone.tekillah.app", { displayName: p2, phone: p2 }),
    ]);
    expect(both.map((x) => x.kind).sort()).toEqual(["created", "exists"]);
  });

  it("register: account created by someone else after issuance -> phone_exists, code spent", async () => {
    const d = deps(); const phone = nextPhone();
    const s = await startChallenge(d, phone, "register", net()) as { challengeId: string };
    await h.admin`insert into auth.users (email) values (${phone.slice(1) + "@phone.tekillah.app"})`;
    const r = await partnerRegister(d, { challengeId: s.challengeId, phone, code: d.sms.last.get(phone)!, password: "abc12345", net: net() });
    expect(r.kind).toBe("account_exists");
  });

  it("session creation failure after consumption: no reuse, no password reset", async () => {
    const a = auth({ tokenFails: true }); const d = deps({ auth: a }); const phone = nextPhone();
    const s = await startChallenge(d, phone, "signin", net()) as { challengeId: string };
    const code = d.sms.last.get(phone)!;
    expect((await customerSignIn(d, { challengeId: s.challengeId, phone, code, displayName: null, contactEmail: null, net: net() })).kind).toBe("session_unavailable");
    expect((await customerSignIn(d, { challengeId: s.challengeId, phone, code, displayName: null, contactEmail: null, net: net() })).kind).toBe("invalid");
    expect(a.setPasswordCalls).toBe(0);
  });

  it("client roles cannot execute v2 functions or read challenges; functions are hardened", async () => {
    for (const conn of [h.anon, h.authed]) {
      await expect(conn`select public.otp_v2_account_for_phone('+966500000001')`).rejects.toMatchObject({ code: "42501" });
      await expect(conn`select * from public.otp_v2_verify(gen_random_uuid(), '+966500000001', 'signin', ${"0".repeat(64)})`).rejects.toMatchObject({ code: "42501" });
      await expect(conn`select * from public.otp_v2_issue('+966500000001', 'signin', ${"0".repeat(32)}, ${"0".repeat(64)})`).rejects.toMatchObject({ code: "42501" });
      await expect(conn`select count(*) from public.phone_otp_challenges`).rejects.toMatchObject({ code: "42501" });
    }
    const fns = await h.admin`
      select p.proname, p.prosecdef, p.proconfig,
             exists (select 1 from aclexplode(p.proacl) x where x.grantee = 0 and x.privilege_type = 'EXECUTE') as public_exec,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as svc_exec
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in
             ('otp_v2_account_for_phone','otp_v2_issue','otp_v2_mark_delivery','otp_v2_salt','otp_v2_verify') order by 1`;
    expect(fns).toHaveLength(5);
    for (const f of fns) {
      expect(f.prosecdef).toBe(true);
      expect(f.proconfig).toEqual(['search_path=""']);
      expect(f.public_exec).toBe(false);
      expect(f.anon_exec).toBe(false);
      expect(f.svc_exec).toBe(true);
    }
  });
});

describe.runIf(!enabled)("phone OTP v2 integration", () => {
  it("is BLOCKED: no isolated database (REVIEW_DB_URL unset)", () => {
    expect(enabled).toBe(false);
  });
});
