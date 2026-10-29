import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_BODY_BYTES, RequestError, isAllowedOrigin, jsonResponse, maskPhone, onlyKeys,
  optEmail, optName, readJsonObject, reqCode, reqPassword, reqPhone, reqUuid, safeLog,
} from "../../functions/_shared/otp-v2/http.ts";
import { generateCode, generateSalt, hashCode } from "../../functions/_shared/otp-v2/crypto.ts";
import { createSmsProvider, disabledSms, sendWithTimeout, type SmsProvider } from "../../functions/_shared/otp-v2/sms.ts";

const post = (body: string, headers: Record<string, string> = { "content-type": "application/json" }) =>
  new Request("http://x/fn", { method: "POST", body, headers });

afterEach(() => vi.restoreAllMocks());

describe("http", () => {
  it("caps body size (declared and actual)", async () => {
    const big = JSON.stringify({ a: "x".repeat(MAX_BODY_BYTES) });
    await expect(readJsonObject(post(big))).rejects.toMatchObject({ status: 413 });
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(big)); c.close(); } });
    const req = new Request("http://x", { method: "POST", body: stream, headers: { "content-type": "application/json" }, duplex: "half" } as RequestInit);
    await expect(readJsonObject(req)).rejects.toMatchObject({ status: 413 });
  });
  it("rejects wrong method, media type, arrays and bad JSON", async () => {
    await expect(readJsonObject(new Request("http://x", { method: "GET" }))).rejects.toMatchObject({ status: 405 });
    await expect(readJsonObject(post("{}", { "content-type": "text/plain" }))).rejects.toMatchObject({ status: 415 });
    await expect(readJsonObject(post("[1]"))).rejects.toMatchObject({ status: 400 });
    await expect(readJsonObject(post("{bad"))).rejects.toMatchObject({ status: 400 });
    expect(await readJsonObject(post('{"a":1}'))).toEqual({ a: 1 });
  });
  it("rejects unknown fields", () => {
    expect(() => onlyKeys({ action: "send", phone: "x", devEcho: true }, ["action", "phone"] as const)).toThrow(RequestError);
  });
  it("validates inputs strictly", () => {
    expect(reqPhone("+966512345678")).toBe("+966512345678");
    for (const bad of ["0512345678", "+96651234567", "+966412345678", 966512345678, "+966512345678 "]) {
      expect(() => reqPhone(bad)).toThrow(RequestError);
    }
    expect(() => reqCode("12345")).toThrow(); expect(() => reqCode("1234567")).toThrow(); expect(reqCode("012345")).toBe("012345");
    expect(() => reqUuid("not-a-uuid")).toThrow();
    expect(reqUuid("2b6f0cc9-0d3a-4c1e-9d6a-0f2a3b4c5d6e")).toBeTruthy();
    expect(() => reqPassword("short1")).toThrow(); expect(() => reqPassword("allletters")).toThrow();
    expect(() => reqPassword("a".repeat(72) + "1")).toThrow(); expect(reqPassword("abcd1234")).toBe("abcd1234");
    expect(optName("  أحمد  ")).toBe("أحمد"); expect(() => optName("a\u202eb")).toThrow(); expect(optName("")).toBeNull();
    expect(optEmail(" A@B.co ")).toBe("a@b.co"); expect(() => optEmail("nope")).toThrow();
  });
  it("CORS allow-list and no-store headers", () => {
    expect(isAllowedOrigin("https://tklh.sa")).toBe(true);
    expect(isAllowedOrigin("https://partner.tklh.sa")).toBe(true);
    expect(isAllowedOrigin("https://evil.tklh.sa.attacker.io")).toBe(false);
    expect(isAllowedOrigin("https://xtklh.sa")).toBe(false);
    const ok = jsonResponse({}, 200, "https://tklh.sa");
    expect(ok.headers.get("cache-control")).toContain("no-store");
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://tklh.sa");
    expect(jsonResponse({}, 200, "https://evil.example").headers.get("access-control-allow-origin")).toBeNull();
  });
  it("logs only masked phone and allow-listed fields", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    safeLog("fn", "ev", { phone: "+966512345678", outcome: "ok" });
    const line = spy.mock.calls[0][0] as string;
    expect(line).not.toContain("512345678");
    expect(JSON.parse(line)).toEqual({ fn: "fn", event: "ev", phone: maskPhone("+966512345678"), outcome: "ok" });
  });
});

describe("crypto", () => {
  it("codes are 6 digits and rejection sampling discards biased values", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
    const seq = [new Uint8Array([0xff, 0xff, 0xff, 0xff]), new Uint8Array([0, 0, 0, 7])];
    expect(generateCode((b) => { b.set(seq.shift()!); return b; })).toBe("000007");
  });
  it("salt is 32 hex chars and unique", () => {
    const a = generateSalt(); expect(a).toMatch(/^[0-9a-f]{32}$/); expect(generateSalt()).not.toBe(a);
  });
  it("hash binds pepper, salt, purpose, phone, code", async () => {
    const p = "p".repeat(32);
    const base = await hashCode(p, "s", "signin", "+966512345678", "123456");
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashCode(p, "s", "signin", "+966512345678", "123456")).toBe(base);
    for (const h of [
      await hashCode("q".repeat(32), "s", "signin", "+966512345678", "123456"),
      await hashCode(p, "t", "signin", "+966512345678", "123456"),
      await hashCode(p, "s", "reset", "+966512345678", "123456"),
      await hashCode(p, "s", "signin", "+966512345679", "123456"),
      await hashCode(p, "s", "signin", "+966512345678", "123457"),
    ]) expect(h).not.toBe(base);
    await expect(hashCode("short", "s", "signin", "+966512345678", "123456")).rejects.toThrow();
  });
});

describe("sms adapter", () => {
  it("no provider is implemented: every config resolves to disabled", () => {
    expect(createSmsProvider(() => undefined)).toBe(disabledSms);
    expect(createSmsProvider((n) => ({ SMS_PROVIDER: "unifonic", SMS_PROVIDER_API_KEY: "k" } as Record<string, string>)[n])).toBe(disabledSms);
    expect(disabledSms.enabled).toBe(false);
  });
  it("timeout and throw map to unknown; bad ref maps to unknown", async () => {
    const hang: SmsProvider = { enabled: true, send: () => new Promise(() => {}) };
    expect(await sendWithTimeout(hang, "+966512345678", "b", 30)).toEqual({ status: "unknown" });
    const boom: SmsProvider = { enabled: true, send: () => Promise.reject(new Error("net")) };
    expect(await sendWithTimeout(boom, "+966512345678", "b")).toEqual({ status: "unknown" });
    const badRef: SmsProvider = { enabled: true, send: () => Promise.resolve({ status: "accepted", providerRef: "a b<script>" }) };
    expect(await sendWithTimeout(badRef, "+966512345678", "b")).toEqual({ status: "unknown" });
    expect(await sendWithTimeout(disabledSms, "+966512345678", "b")).toEqual({ status: "rejected" });
  });
});

// Phase 1B: SMS cost. Arabic text is UCS-2 (70 chars in one part, 67 per part
// when concatenated). The code SMS must stay in ONE part; the notice in two.
import { NOTICE_BODY, smsBody } from "../../functions/_shared/otp-v2/flows.ts";
describe("Phase 1B: SMS segment budget", () => {
  const parts = (s: string) => (s.length <= 70 ? 1 : Math.ceil(s.length / 67));
  it("code SMS is one UCS-2 part; notice SMS at most two; neither contains a 6-digit code except the code SMS", () => {
    expect(parts(smsBody("123456"))).toBe(1);
    expect(parts(NOTICE_BODY)).toBeLessThanOrEqual(2);
    expect(NOTICE_BODY).not.toMatch(/\d{6}/);
  });
});

