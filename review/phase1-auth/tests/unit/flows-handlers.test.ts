// Orchestration + HTTP contract tests. The store here is a SCRIPTED STUB that
// returns preset outcomes and records calls; it does not re-implement the SQL
// and proves nothing about atomicity (see tests/integration for that).

import { describe, expect, it, vi } from "vitest";
import { createPhoneOtpHandler } from "../../functions/phone-otp/handler.ts";
import { createPartnerAuthHandler } from "../../functions/partner-auth/handler.ts";
import { customerSignIn, partnerReset, startChallenge, type FlowDeps } from "../../functions/_shared/otp-v2/flows.ts";
import type { AuthAdmin, OtpStore, Profiles } from "../../functions/_shared/otp-v2/ports.ts";
import type { SmsProvider } from "../../functions/_shared/otp-v2/sms.ts";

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
      expect(await startChallenge(d, PHONE, "signin")).toEqual({ kind: "sms_unavailable" });
      expect((d.store as ReturnType<typeof stubStore>).calls).toEqual([]);
    }
  });
  it("provider reject/unknown retires the challenge via markDelivery (row kept)", async () => {
    for (const status of ["rejected", "unknown"] as const) {
      const store = stubStore();
      const d = deps({ store, sms: { enabled: true, send: async () => ({ status }) } });
      expect(await startChallenge(d, PHONE, "signin")).toEqual({ kind: "sms_unavailable" });
      expect(store.calls).toEqual(["issue", `mark:${status}`]);
    }
  });
  it("accepted but superseded concurrently -> not reported as sent", async () => {
    const store = stubStore({ markDelivery: vi.fn(async () => false) });
    expect((await startChallenge(deps({ store }), PHONE, "signin")).kind).toBe("sms_unavailable");
  });
  it("suppressed (unknown account on reset) looks like a normal send and sends nothing", async () => {
    const send = vi.fn();
    const store = stubStore({ issue: vi.fn(async () => ({ outcome: "suppressed" as const, challengeId: CID, retryAfterSeconds: 60 })) });
    const r = await startChallenge(deps({ store, sms: { enabled: true, send } }), PHONE, "reset");
    expect(r).toEqual({ kind: "ok", challengeId: CID, resendAfterSeconds: 60 });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("flows: session and recovery", () => {
  it("customer sign-in never touches passwords", async () => {
    const auth = stubAuth();
    const r = await customerSignIn(deps({ auth }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null });
    expect(r.kind).toBe("ok");
    expect(auth.setPassword).not.toHaveBeenCalled();
    expect(auth.createPhoneUser).not.toHaveBeenCalled();
  });
  it("new account: identity created without a password", async () => {
    const auth = stubAuth();
    const store = stubStore({ verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })) });
    await customerSignIn(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null });
    expect(auth.createPhoneUser).toHaveBeenCalledWith("966512345678@phone.tekillah.app", { displayName: PHONE, phone: PHONE });
  });
  it("session token failure after consumption -> session_unavailable, no password fallback", async () => {
    const auth = stubAuth({ sessionTokenHash: vi.fn(async () => null) });
    const r = await customerSignIn(deps({ auth }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null });
    expect(r).toEqual({ kind: "session_unavailable" });
    expect(auth.setPassword).not.toHaveBeenCalled();
  });
  it("reset verified without an account is invalid; setPassword only on verified account", async () => {
    const auth = stubAuth();
    const store = stubStore({ verify: vi.fn(async () => ({ outcome: "verified" as const, accountId: null, attemptsRemaining: 5 })) });
    expect((await partnerReset(deps({ auth, store }), { challengeId: CID, phone: PHONE, code: "123456", password: "abcd1234" })).kind).toBe("invalid");
    expect(auth.setPassword).not.toHaveBeenCalled();
  });
  it("salt missing (wrong phone/purpose/undelivered) -> invalid without verify call", async () => {
    const store = stubStore({ salt: vi.fn(async () => null) });
    const r = await customerSignIn(deps({ store }), { challengeId: CID, phone: PHONE, code: "123456", displayName: null, contactEmail: null });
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
