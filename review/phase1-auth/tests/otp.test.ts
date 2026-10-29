import { describe, it, expect, vi } from "vitest";
import { requestCode, verifySignin, findUserByPhone, type Deps } from "../core/otp";

const PHONE = "966500000001";

function makeDeps(over: Partial<Deps> = {}) {
  const challenges: any[] = [];
  const d: Deps = {
    now: () => 1_000_000_000,
    randomCode: () => "123456",
    hash: async (p, purpose, c) => `${p}|${purpose}|${c}`,
    smsConfigured: () => true,
    sendSms: vi.fn(async () => ({ accepted: true as const, messageId: "m1" })),
    recentSends: async () => [],
    insertChallenge: vi.fn(async (row) => { challenges.push({ ...row, id: "c1", attempts: 0 }); return "c1"; }),
    deleteChallenge: vi.fn(async () => {}),
    consume: async (phone, purpose, h) => {
      const c = challenges.find((x) => x.phone === phone && x.purpose === purpose && !x.consumed);
      if (!c) return { ok: false, reason: "invalid" };
      if (c.attempts >= 5) return { ok: false, reason: "locked" };
      if (c.expires_at < d.now()) return { ok: false, reason: "expired" };
      if (c.code_hash !== h) { c.attempts++; return { ok: false, reason: "invalid" }; }
      c.consumed = true; return { ok: true, user_id: c.user_id };
    },
    listUsersPage: async (page) => (page === 1 ? [{ id: "u1", email: `${PHONE}@phone.tekillah.app` }] : []),
    issueSessionTokenHash: vi.fn(async () => "th"),
    ...over,
  };
  return { d, challenges };
}

const noSecrets = (b: Record<string, unknown>) => {
  expect(b).not.toHaveProperty("devCode");
  expect(b).not.toHaveProperty("password");
  expect(JSON.stringify(b)).not.toContain("123456");
};

describe("phase1 OTP core", () => {
  it("fails closed with 503 when SMS is not configured", async () => {
    const { d } = makeDeps({ smsConfigured: () => false });
    const r = await requestCode(d, PHONE, "signin");
    expect(r.status).toBe(503);
    expect(d.insertChallenge).not.toHaveBeenCalled();
  });

  it("deletes challenge and returns 503 when provider does not accept", async () => {
    const { d } = makeDeps({ sendSms: async () => ({ accepted: false }) });
    const r = await requestCode(d, PHONE, "signin");
    expect(r.status).toBe(503);
    expect(d.deleteChallenge).toHaveBeenCalledWith("c1");
    noSecrets(r.body);
  });

  it("never returns code or password on success", async () => {
    const { d } = makeDeps();
    const r = await requestCode(d, PHONE, "signin");
    expect(r.status).toBe(200);
    noSecrets(r.body);
    const v = await verifySignin(d, PHONE, "123456");
    expect(v.body).toEqual({ ok: true, token_hash: "th" });
    noSecrets(v.body);
  });

  it("rejects a code issued for another purpose", async () => {
    const { d } = makeDeps();
    await requestCode(d, PHONE, "reset");
    expect((await verifySignin(d, PHONE, "123456")).status).toBe(400);
  });

  it("rejects expired codes", async () => {
    let t = 1_000_000_000;
    const { d } = makeDeps({ now: () => t });
    await requestCode(d, PHONE, "signin");
    t += 5 * 60_000 + 1;
    expect((await verifySignin(d, PHONE, "123456")).body.error).toBe("expired");
  });

  it("locks after 5 wrong attempts, even with the right code", async () => {
    const { d } = makeDeps();
    await requestCode(d, PHONE, "signin");
    for (let i = 0; i < 5; i++) await verifySignin(d, PHONE, "000000");
    expect((await verifySignin(d, PHONE, "123456")).status).toBe(429);
  });

  it("code is single-use", async () => {
    const { d } = makeDeps();
    await requestCode(d, PHONE, "signin");
    expect((await verifySignin(d, PHONE, "123456")).status).toBe(200);
    expect((await verifySignin(d, PHONE, "123456")).status).toBe(400);
  });

  it("enforces 60s resend cooldown and 3 sends/hour", async () => {
    const now = 1_000_000_000;
    const a = makeDeps({ recentSends: async () => [now - 30_000] });
    expect((await requestCode(a.d, PHONE, "signin")).body.error).toBe("resend_cooldown");
    const b = makeDeps({ recentSends: async () => [now - 9e5, now - 8e5, now - 7e5] });
    expect((await requestCode(b.d, PHONE, "signin")).body.error).toBe("rate_limited");
  });

  it("reset for unknown phone sends nothing and does not reveal absence", async () => {
    const { d } = makeDeps({ listUsersPage: async () => [] });
    const r = await requestCode(d, PHONE, "reset");
    expect(r).toEqual({ status: 200, body: { ok: true } });
    expect(d.sendSms).not.toHaveBeenCalled();
  });

  it("paginated lookup finds a user on page 3", async () => {
    const page = (n: number) => Array.from({ length: 2 }, (_, i) => ({ id: `p${n}-${i}`, email: `x${n}${i}@e` }));
    const { d } = makeDeps({
      listUsersPage: async (p) => (p < 3 ? page(p) : [{ id: "target", email: `${PHONE}@phone.tekillah.app` }]),
    });
    expect((await findUserByPhone(d, PHONE, 2))?.id).toBe("target");
  });
});
