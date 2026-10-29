// Phase 1B: client-address derivation from proxy headers + privacy of digests.
import { describe, expect, it } from "vitest";
import {
  clientAddress, clientNet, describeForwarding, forwardingPolicy, networkKeys, parseIp, phoneTag,
} from "../../functions/_shared/otp-v2/net.ts";
import { boundedMs } from "../../functions/_shared/otp-v2/deps.ts";

const PEPPER = "p".repeat(40);
const H = (h: Record<string, string>) => new Headers(h);
const ONE = { trustedHops: 1, trustCfConnectingIp: false };

describe("parseIp (strict)", () => {
  it("accepts canonical IPv4/IPv6 forms, brackets and IPv4 ports", () => {
    expect(parseIp("203.0.113.9")).toEqual({ v: 4, octets: [203, 0, 113, 9] });
    expect(parseIp("203.0.113.9:4431")).toEqual({ v: 4, octets: [203, 0, 113, 9] });
    expect(parseIp("[2001:db8::1]:443")).toEqual({ v: 6, groups: [0x2001, 0xdb8, 0, 0, 0, 0, 0, 1] });
    expect(parseIp("2001:DB8:0:0:0:0:0:1")).toEqual(parseIp("2001:db8::1"));
    expect(parseIp("::1")).toEqual({ v: 6, groups: [0, 0, 0, 0, 0, 0, 0, 1] });
  });
  it("normalises IPv4-mapped IPv6 to the IPv4 client", () => {
    expect(parseIp("::ffff:203.0.113.9")).toEqual({ v: 4, octets: [203, 0, 113, 9] });
    expect(parseIp("::ffff:cb00:7109")).toEqual({ v: 4, octets: [203, 0, 113, 9] });
  });
  it("rejects garbage, octal-looking, out-of-range, zone ids and multi-:: forms", () => {
    for (const bad of ["", "unknown", "1.2.3", "256.1.1.1", "01.2.3.4", "1.2.3.4.5", "fe80::1%eth0", "1::2::3",
      "2001:db8::g", "1:2:3:4:5:6:7:8:9", "<script>", "1.2.3.4, 5.6.7.8", "x".repeat(80)]) {
      expect(parseIp(bad), bad).toBeNull();
    }
  });
});

describe("clientAddress (trusted hop counting)", () => {
  it("uses the N-th entry from the right; attacker-prepended entries are ignored", () => {
    expect(clientAddress(H({ "x-forwarded-for": "203.0.113.9" }), ONE)).toEqual(parseIp("203.0.113.9"));
    expect(clientAddress(H({ "x-forwarded-for": "6.6.6.6, 7.7.7.7, 203.0.113.9" }), ONE)).toEqual(parseIp("203.0.113.9"));
    expect(clientAddress(H({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 10.0.0.2" }), { trustedHops: 2, trustCfConnectingIp: false }))
      .toEqual(parseIp("203.0.113.9"));
  });
  it("fewer entries than trusted hops, malformed entry, or no header -> unknown", () => {
    expect(clientAddress(H({ "x-forwarded-for": "203.0.113.9" }), { trustedHops: 2, trustCfConnectingIp: false })).toBeNull();
    expect(clientAddress(H({ "x-forwarded-for": "1.1.1.1, not-an-ip" }), ONE)).toBeNull();
    expect(clientAddress(H({}), ONE)).toBeNull();
    expect(clientAddress(H({ "x-forwarded-for": "1.1.1.1, ".repeat(300) + "1.1.1.1" }), ONE)).toBeNull(); // oversize header
  });
  it("CF-Connecting-IP and X-Real-IP are ignored unless explicitly trusted", () => {
    const h = H({ "cf-connecting-ip": "6.6.6.6", "x-real-ip": "6.6.6.6", "x-forwarded-for": "203.0.113.9" });
    expect(clientAddress(h, ONE)).toEqual(parseIp("203.0.113.9"));
    expect(clientAddress(h, { trustedHops: 1, trustCfConnectingIp: true })).toEqual(parseIp("6.6.6.6"));
  });
  it("policy parsing: default 1, bounded 1..5, junk -> 1", () => {
    expect(forwardingPolicy(() => undefined)).toEqual({ trustedHops: 1, trustCfConnectingIp: false });
    expect(forwardingPolicy((n) => (n === "OTP_TRUSTED_PROXY_HOPS" ? "2" : undefined)).trustedHops).toBe(2);
    for (const j of ["0", "9", "-1", "1e3", "two", " "]) {
      expect(forwardingPolicy((n) => (n === "OTP_TRUSTED_PROXY_HOPS" ? j : undefined)).trustedHops, j).toBe(1);
    }
    expect(boundedMs(undefined, 1500)).toBe(1500);
    expect(boundedMs("800", 1500)).toBe(800);
    expect(boundedMs("99999", 1500)).toBe(1500);
    expect(boundedMs("-5", 1500)).toBe(1500);
  });
});

describe("network keys and digests", () => {
  it("IPv4 /32 host + /24 network; IPv6 /64 host + /48 network", () => {
    expect(networkKeys(parseIp("203.0.113.9")!)).toEqual({ host: "4:203.0.113.9", net: "4:203.0.113.0/24" });
    expect(networkKeys(parseIp("2001:db8:1:2:aaaa::1")!)).toEqual({ host: "6:2001:0db8:0001:0002::/64", net: "6:2001:0db8:0001::/48" });
  });
  it("same /64 => same host digest (rotating IPv6 suffixes do not evade); same /24 => same network digest", async () => {
    const a = await clientNet(H({ "x-forwarded-for": "2001:db8:1:2::1" }), ONE, PEPPER);
    const b = await clientNet(H({ "x-forwarded-for": "2001:db8:1:2:ffff::9" }), ONE, PEPPER);
    expect(a.ipHash).toBe(b.ipHash);
    const c = await clientNet(H({ "x-forwarded-for": "203.0.113.9" }), ONE, PEPPER);
    const d = await clientNet(H({ "x-forwarded-for": "203.0.113.200" }), ONE, PEPPER);
    expect(c.ipHash).not.toBe(d.ipHash);
    expect(c.netHash).toBe(d.netHash);
  });
  it("digests are peppered, hex-only, and never contain the address", async () => {
    const n1 = await clientNet(H({ "x-forwarded-for": "203.0.113.9" }), ONE, PEPPER);
    const n2 = await clientNet(H({ "x-forwarded-for": "203.0.113.9" }), ONE, "q".repeat(40));
    expect(n1.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(n1.ipHash).not.toBe(n2.ipHash);
    expect(n1.tag).toBe(n1.ipHash.slice(0, 12));
    expect(JSON.stringify(n1)).not.toContain("203.0.113");
    expect(n1.known).toBe(true);
    expect((await clientNet(H({}), ONE, PEPPER)).known).toBe(false);
    expect(await phoneTag(PEPPER, "+966512345678")).toMatch(/^[0-9a-f]{12}$/);
  });
  it("describeForwarding reports counts only", () => {
    const d = describeForwarding(H({ "x-forwarded-for": "1.1.1.1, 2.2.2.2", "cf-connecting-ip": "3.3.3.3" }));
    expect(d).toEqual({ xffEntries: 2, hasCfConnectingIp: true, hasXRealIp: false });
    expect(JSON.stringify(d)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });
});
