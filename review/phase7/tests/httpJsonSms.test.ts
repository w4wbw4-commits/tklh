// Phase 7 provider-adapter contract tests. Uses ONLY a loopback fake provider (127.0.0.1); no real SMS.
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHttpJsonSms } from "../adapters/httpJsonSms.ts";
import { sendWithTimeout } from "../../phase1-auth/functions/_shared/otp-v2/sms.ts";

type Mode = "ok" | "400" | "401" | "500" | "slow" | "badref" | "noid" | "html" | "redirect";
let mode: Mode = "ok";
const received: Array<{ auth?: string; body: Record<string, string> }> = [];
let server: Server; let base = "";
const KEY = "test-key-0123456789abcdef";

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = ""; req.on("data", (c) => (raw += c));
    req.on("end", () => {
      received.push({ auth: req.headers.authorization, body: raw ? JSON.parse(raw) : {} });
      const send = (code: number, payload: string, type = "application/json") => { res.writeHead(code, { "content-type": type }); res.end(payload); };
      switch (mode) {
        case "ok": return send(200, JSON.stringify({ id: "msg_" + received.length }));
        case "400": return send(400, JSON.stringify({ error: "invalid number" }));
        case "401": return send(401, "{}");
        case "500": return send(500, "{}");
        case "slow": return setTimeout(() => send(200, JSON.stringify({ id: "late" })), 1500);
        case "badref": return send(200, JSON.stringify({ id: "<script>" }));
        case "noid": return send(200, JSON.stringify({ ok: true }));
        case "html": return send(200, "<html>", "text/html");
        case "redirect": res.writeHead(302, { location: "http://127.0.0.1:1/x" }); return res.end();
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const a = server.address(); if (!a || typeof a === "string") throw new Error("no port");
  base = `http://127.0.0.1:${a.port}/send`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const provider = () => createHttpJsonSms({ endpoint: base, apiKey: KEY, sender: "TKLH", allowLoopbackHttp: true });
const TO = "+966500000001";

describe("HTTP JSON SMS adapter (loopback fake provider)", () => {
  it("accepted only with a well-formed provider message id; request carries auth + exact body", async () => {
    mode = "ok"; received.length = 0;
    const out = await sendWithTimeout(provider(), TO, "رمز تِكله: 123456", 1000);
    expect(out).toEqual({ status: "accepted", providerRef: "msg_1" });
    expect(received[0].auth).toBe(`Bearer ${KEY}`);
    expect(received[0].body).toEqual({ to: TO, from: "TKLH", text: "رمز تِكله: 123456" });
  });
  it("4xx -> rejected (invalid number, bad credentials)", async () => {
    mode = "400"; expect((await sendWithTimeout(provider(), TO, "x", 1000)).status).toBe("rejected");
    mode = "401"; expect((await sendWithTimeout(provider(), TO, "x", 1000)).status).toBe("rejected");
  });
  it("5xx, timeout, redirect, unparseable or malformed id -> unknown (never 'accepted')", async () => {
    for (const m of ["500", "badref", "noid", "html", "redirect"] as Mode[]) {
      mode = m; expect((await sendWithTimeout(provider(), TO, "x", 1000)).status, m).toBe("unknown");
    }
    mode = "slow"; expect((await sendWithTimeout(provider(), TO, "x", 200)).status).toBe("unknown");
  });
  it("refuses plain http (non-loopback), short keys, bad sender and credentials in the URL: disabled = fail closed", async () => {
    for (const cfg of [
      { endpoint: "http://sms.example.invalid/send", apiKey: KEY, sender: "TKLH" },
      { endpoint: base, apiKey: KEY, sender: "TKLH" },                      // loopback but flag not set
      { endpoint: "https://sms.example.invalid/send", apiKey: "short", sender: "TKLH" },
      { endpoint: "https://sms.example.invalid/send", apiKey: KEY, sender: "<bad>" },
      { endpoint: "https://u:p@sms.example.invalid/send", apiKey: KEY, sender: "TKLH" },
      { endpoint: "not a url", apiKey: KEY, sender: "TKLH" },
    ]) {
      const p = createHttpJsonSms(cfg);
      expect(p.enabled).toBe(false);
      expect((await sendWithTimeout(p, TO, "x", 500)).status).toBe("rejected");
    }
  });
  it("rejects non-Saudi-mobile destinations and oversized bodies without calling the provider", async () => {
    mode = "ok"; received.length = 0;
    expect((await sendWithTimeout(provider(), "+15550000000", "x", 500)).status).toBe("rejected");
    expect((await sendWithTimeout(provider(), TO, "x".repeat(481), 500)).status).toBe("rejected");
    expect(received.length).toBe(0);
  });
  it("never logs the code, the key or the number", async () => {
    mode = "500";
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    await sendWithTimeout(provider(), TO, "رمز تِكله: 987654", 500);
    const text = spies.flatMap((s) => s.mock.calls.flat()).map(String).join(" ");
    for (const s of ["987654", KEY, TO]) expect(text).not.toContain(s);
    spies.forEach((s) => s.mockRestore());
  });
});
