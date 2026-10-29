// Orchestration + HTTP contract tests. The store here is a SCRIPTED STUB that
// returns preset outcomes and records calls; it does not re-implement the SQL
// and proves nothing about atomicity (see tests/integration for that).

import { describe, expect, it, vi } from "vitest";
import { createPhoneOtpHandler } from "../../functions/phone-otp/handler.ts";
import { createPartnerAuthHandler } from "../../functions/partner-auth/handler.ts";
import { customerSignIn, partnerRegister, partnerReset, startChallenge, type FlowDeps } from "../../functions/_shared/otp-v2/flows.ts";
import type { AuthAdmin, OtpStore, Profiles } from "../../functions/_shared/otp-v2/ports.ts";
import type { SmsProvider } from "../../functions/_shared/otp-v2/sms.ts";
import { testNet } from "../helpers/net.ts";

const NET = testNet();

const PHONE = "+966512345678";
const CID = "2b6f0cc9-0d3a-4c1e-9d6a-0f2a3b4c5d6e";
const PEPPER = "x".repeat(40);

function stubStore(over: Partial<OtpStore> = {}): OtpStore & { calls: string[] } {
  const calls: string[] = [];
  const s = {
    calls,
    issue: vi.fn(async () => { calls.push("issue"); return { outcome: "send" as const, challengeId: CID, retryAfterSeconds: 60 }; }),
    markDelivery: vi.fn(async (_id: string, status: string) => { calls.push(`mark:${status}`); return true; }),
    salt: vi.fn(async () => { calls.push("salt"); return "a".repeat(32); }),
    verify: vi.fn(async () => { calls.push("verify"); return { outcome: "verified" as const, accountId: "acc-1", attemptsRemaining: 4 }; }),
    accountForPhone: vi.fn(async () => "acc-1"),
    networkCheck: vi.fn(async () => ({ allowed: true, scope: null, retryAfterSeconds: 0 })),
    securityEvent: vi.fn(async () => {}),
    ...over,
  };
  return s;
}
function stubAuth(over: Partial<AuthAdmin> = {}): AuthAdmin {
  return {
    createPhoneUser: vi.fn(async () => ({ kind: "created" as const, id: "acc-new" })),
    sessionTokenHash: vi.fn(async () => "th_" + "b".repeat(30)),
    setPassword: vi.fn(async () => "ok" as const),
    ...over,
  };
}
const profiles: Profiles = { get: async () => ({ displayName: "Name", contactEmail: "a@b.co" }), save: async () => true };
let sentCodes: string[] = [];
const acceptingSms: SmsProvider = {
  enabled: true,
  send: async (_to, body) => { sentCodes.push(/(\d{6})/.exec(body)![1]); return { status: "accepted", providerRef: "ref-1" }; },
};
const deps = (over: Partial<FlowDeps> = {}): FlowDeps => ({
  store: stubStore(), sms: acceptingSms, auth: stubAuth(), profiles, pepper: PEPPER, ...over,
});

const call = (h: (r: Request) => Promise<Response>, body: unknown, origin = "https://tklh.sa") =>
  h(new Request("http://x/fn", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin } }));

const FORBIDDEN_KEYS = ["devCode", "password", "code", "salt", "codeHash", "code_hash", "otp"];
async function assertClean(res: Response) {
  expect(res.headers.get("cache-control")).toContain("no-store");
  const text = await res.clone().text();
  const body = JSON.parse(text) as Record<string, unknown>;
  for (const k of FORBIDDEN_KEYS) expect(body).not.toHaveProperty(k);
  for (const c of sentCodes) expect(text).not.toContain(c);
  return body;
}

describe("flows: fail closed", () => {
  it("disabled SMS or missing/short pepper -> no challenge created", async () => {
    for (const d of [deps({ sms: { enabled: false, send: vi.fn() } }), deps({ pepper: undefined }), deps({ pepper: "short" })]) {
      expect(await startChallenge(d, PHONE, "signin", NET)).toEqual({ kind: "sms_unavailable" });
      expect((d.store as ReturnType<typeof stubStore>).calls).toEqual([]);
    }
  });
  it("provider reject/unknown retires the challenge via markDelivery (row kept)", async () => {
    for (const status of ["rejected", "unknown"] as const) {
      const store = stubStore();
      const d = deps({ store, sms: { enabled: true, send: async () => ({ status }) } });
      expect(await startChallenge(d, PHONE, "signin", NET)).toEqual({ kind: "sms_unavailable" });
      expect(store.calls).toEqual(["issue", `mark:${status}`]);
    }
  });
  it("accepted but superseded concurrently -> not reported as sent", async () => {
    const store = stubStore({ markDelivery: vi.fn(async () => false) });
    expect((await startChallenge(deps({ store }), PHONE, "signin", NET)).kind).toBe("sms_unavailable");
  });
  it("suppressed (unknown account on reset) looks like a normal send and sends nothing", async () => {
    const send = vi.fn();
    const store = stubStore({ issue: vi.fn(async () => ({ outcome: "suppressed" as const, challengeId: CID, retryAfterSeconds: 60 })) });
    const r = await startChallenge(deps({ store, sms: { enabled: true, send } }), PHONE, "reset", NET);
    expect(r).toEqual({ kind: "ok", challengeId: CID, resendAfterSeconds: 60 });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("flows: session and recovery", () => {
  it("customer sign-in never touches passwords", async () => {
    const auth = stubAuth();
    const r = await customerSignIn(deps({ auth }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(r.kind).toBe("ok");
    expect(auth.setPassword).not.toHaveBeenCalled();
    expect(auth.createPhoneUser).not.toHaveBeenCalled();
  });
  it("new account: identity created without a password", async () => {
    const auth = stubAuth();
    const store = stubStore({ verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })) });
    await customerSignIn(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(auth.createPhoneUser).toHaveBeenCalledWith("966512345678@phone.tekillah.app", { displayName: PHONE, phone: PHONE });
  });
  it("session token failure after consumption -> session_unavailable, no password fallback", async () => {
    const auth = stubAuth({ sessionTokenHash: vi.fn(async () => null) });
    const r = await customerSignIn(deps({ auth }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(r).toEqual({ kind: "session_unavailable" });
    expect(auth.setPassword).not.toHaveBeenCalled();
  });
  it("reset verified without an account is invalid; setPassword only on verified account", async () => {
    const auth = stubAuth();
    const store = stubStore({ verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })) });
    expect((await partnerReset(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", password: "abcd1234", net: NET })).kind).toBe("invalid");
    expect(auth.setPassword).not.toHaveBeenCalled();
  });
  it("salt missing (wrong phone/purpose/undelivered) -> invalid without verify call", async () => {
    const store = stubStore({ salt: vi.fn(async () => null) });
    const r = await customerSignIn(deps({ store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(r.kind).toBe("invalid");
    expect(store.verify).not.toHaveBeenCalled();
  });
});

describe("HTTP handlers", () => {
  it("phone-otp send/verify bodies never carry secrets and are no-store", async () => {
    sentCodes = [];
    const h = createPhoneOtpHandler(deps());
    const s = await call(h, { action: "send", phone: PHONE });
    expect(s.status).toBe(200);
    expect(await assertClean(s)).toEqual({ ok: true, challengeId: CID, resendAfterSeconds: 60 });
    const v = await call(h, { action: "verify", phone: PHONE, challengeId: CID, code: sentCodes[0] });
    expect(v.status).toBe(200);
    const body = await assertClean(v);
    expect(Object.keys(body).sort()).toEqual(["contactEmail", "displayName", "needsProfile", "ok", "tokenHash"]);
  });
  it("rejects foreign origins, unknown fields and oversize bodies", async () => {
    const h = createPhoneOtpHandler(deps());
    expect((await call(h, { action: "send", phone: PHONE }, "https://evil.example")).status).toBe(403);
    expect((await call(h, { action: "send", phone: PHONE, echo: true })).status).toBe(400);
    expect((await call(h, { action: "send", phone: PHONE, pad: "x".repeat(5000) })).status).toBe(413);
    expect((await call(h, { action: "nope", phone: PHONE })).status).toBe(400);
  });
  it("maps errors without leaking internals; 500 body is generic", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const store = stubStore({ issue: vi.fn(async () => { throw new Error("connection string postgres://secret@host"); }) });
    const res = await call(createPhoneOtpHandler(deps({ store })), { action: "send", phone: PHONE });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "unexpected_error" });
    expect(spy.mock.calls.flat().join(" ")).not.toContain("secret");
    expect(spy.mock.calls.flat().join(" ")).not.toContain("512345678");
    spy.mockRestore();
  });
  it("503 when SMS unavailable, 429 with retry on cooldown", async () => {
    expect((await call(createPhoneOtpHandler(deps({ pepper: undefined })), { action: "send", phone: PHONE })).status).toBe(503);
    const store = stubStore({ issue: vi.fn(async () => ({ outcome: "cooldown" as const, challengeId: null, retryAfterSeconds: 42 })) });
    const r = await call(createPhoneOtpHandler(deps({ store })), { action: "send", phone: PHONE });
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "resend_cooldown", retryAfterSeconds: 42 });
  });
  it("partner: weak password rejected before the code is spent; ok bodies are minimal", async () => {
    const store = stubStore();
    const h = createPartnerAuthHandler(deps({ store }));
    const weak = await call(h, { action: "register", phone: PHONE, challengeId: CID, code: "123456", password: "short" });
    expect(weak.status).toBe(400);
    expect(store.verify).not.toHaveBeenCalled();
    const store2 = stubStore({ verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })) });
    const ok = await call(createPartnerAuthHandler(deps({ store: store2 })), { action: "register", phone: PHONE, challengeId: CID, code: "123456", password: "abcd1234" });
    expect(ok.status).toBe(200);
    expect(await assertClean(ok)).toEqual({ ok: true });
  });
  it("partner reset send is generic for unknown accounts", async () => {
    const store = stubStore({ issue: vi.fn(async () => ({ outcome: "suppressed" as const, challengeId: CID, retryAfterSeconds: 60 })) });
    const r = await call(createPartnerAuthHandler(deps({ store })), { action: "send-code", phone: PHONE, purpose: "reset" });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, challengeId: CID, resendAfterSeconds: 60 });
  });
});

describe("Phase 1B: network guard, notice, identity conflict, timing", () => {
  it("network denial on send: no challenge, no SMS, 429 rate_limited", async () => {
    const send = vi.fn();
    const store = stubStore({ networkCheck: vi.fn(async () => ({ allowed: false, scope: "send_ip", retryAfterSeconds: 120 })) });
    const r = await startChallenge(deps({ store, sms: { enabled: true, send } }), PHONE, "signin", NET);
    expect(r).toEqual({ kind: "rate_limited", retryAfterSeconds: 120 });
    expect(store.issue).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    const res = await call(createPhoneOtpHandler(deps({ store })), { action: "send", phone: PHONE });
    expect(res.status).toBe(429);
  });
  it("network denial on verify: salt/verify never called (attempts untouched)", async () => {
    const store = stubStore({ networkCheck: vi.fn(async () => ({ allowed: false, scope: "verify_ip", retryAfterSeconds: 60 })) });
    const r = await customerSignIn(deps({ store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(r.kind).toBe("rate_limited");
    expect(store.salt).not.toHaveBeenCalled();
    expect(store.verify).not.toHaveBeenCalled();
  });
  it("register for existing account: notice SMS without a code, response identical to a real send", async () => {
    const bodies: string[] = [];
    const sms: SmsProvider = { enabled: true, send: async (_t, b) => { bodies.push(b); return { status: "accepted", providerRef: "r1" }; } };
    const store = stubStore({ issue: vi.fn(async () => ({ outcome: "notice" as const, challengeId: CID, retryAfterSeconds: 60 })) });
    const res = await call(createPartnerAuthHandler(deps({ store, sms })), { action: "send-code", phone: PHONE, purpose: "register" });
    const real = await call(createPartnerAuthHandler(deps({ sms })), { action: "send-code", phone: PHONE, purpose: "register" });
    expect(res.status).toBe(200);
    expect(real.status).toBe(200);
    expect(await res.json()).toEqual(await real.json());
    expect(bodies[0]).not.toMatch(/\d{6}/);
    expect(store.markDelivery).not.toHaveBeenCalled();
  });
  it("untrusted pre-existing identity is never adopted: session_unavailable + identity_conflict event", async () => {
    const auth = stubAuth({ createPhoneUser: vi.fn(async () => ({ kind: "exists" as const })) });
    const store = stubStore({
      verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })),
      accountForPhone: vi.fn(async () => null),
    });
    const r = await customerSignIn(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(r).toEqual({ kind: "session_unavailable" });
    expect(auth.sessionTokenHash).not.toHaveBeenCalled();
    expect(store.securityEvent).toHaveBeenCalledWith("identity_conflict", NET.tag, expect.stringMatching(/^[0-9a-f]{12}$/));
  });
  it("send-code responses are padded to minSendMs for every outcome (sent and suppressed alike)", async () => {
    const suppressed = stubStore({ issue: vi.fn(async () => ({ outcome: "suppressed" as const, challengeId: CID, retryAfterSeconds: 60 })) });
    for (const store of [stubStore(), suppressed]) {
      const t0 = Date.now();
      const res = await call(createPartnerAuthHandler(deps({ store, minSendMs: 250 })), { action: "send-code", phone: PHONE, purpose: "reset" });
      expect(res.status).toBe(200);
      expect(Date.now() - t0).toBeGreaterThanOrEqual(245);
    }
  });
  it("handler derives the network from the RIGHT-most trusted X-Forwarded-For entry; logs only a 12-hex tag", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const seen: string[] = [];
    const store = stubStore({ networkCheck: vi.fn(async (_a: string, _p: string, n: { ipHash: string }) => { seen.push(n.ipHash); return { allowed: true, scope: null, retryAfterSeconds: 0 }; }) });
    const h = createPhoneOtpHandler(deps({ store, forwarding: { trustedHops: 1, trustCfConnectingIp: false } }));
    const req = (xff: string) => h(new Request("http://x/fn", { method: "POST", body: JSON.stringify({ action: "send", phone: PHONE }),
      headers: { "content-type": "application/json", origin: "https://tklh.sa", "x-forwarded-for": xff } }));
    await req("203.0.113.9");
    await req("198.51.100.77, 203.0.113.9"); // spoofed left entry must be ignored
    await req("10.0.0.1, 192.0.2.44");
    expect(seen[0]).toBe(seen[1]);
    expect(seen[2]).not.toBe(seen[0]);
    const logs = spy.mock.calls.flat().join(" ");
    expect(logs).not.toContain("203.0.113.9");
    expect(logs).not.toContain("198.51.100.77");
    expect(logs).toMatch(/"ip":"[0-9a-f]{12}"/);
    spy.mockRestore();
  });
  it("concurrent-duplicate loser (generic create error) adopts the trusted account instead of failing", async () => {
    const auth = stubAuth({ createPhoneUser: vi.fn(async () => ({ kind: "error" as const })) });
    const store = stubStore({
      verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })),
      accountForPhone: vi.fn(async () => "acc-race-winner"),
    });
    const r = await customerSignIn(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null, net: NET });
    expect(r.kind).toBe("ok");
    expect(store.securityEvent).not.toHaveBeenCalledWith("identity_conflict", expect.anything(), expect.anything());
    const reg = await partnerRegister(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", password: "abcd1234", net: NET });
    expect(reg.kind).toBe("account_exists");
    const none = stubStore({ verify: store.verify, accountForPhone: vi.fn(async () => null) });
    expect((await partnerRegister(deps({ auth, store: none }), { challengeId: CID, phone: PHONE, code: "123456", password: "abcd1234", net: NET })).kind).toBe("unavailable");
  });
});
