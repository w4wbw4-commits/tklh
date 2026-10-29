// REVIEW-ONLY candidate (Phase 1B). Target: supabase/functions/_shared/otp-v2/net.ts
//
// Client-network identification for abuse limits. Privacy rules:
//   * raw IP addresses never leave this module: the database and the logs only
//     see HMAC-SHA256(OTP_PEPPER, "net-v1|...") digests, so a database dump
//     cannot be reversed into addresses without the server secret;
//   * logs carry at most a 12-hex "tag" (48 bits) of that digest.
//
// Proxy-header rules (X-Forwarded-For is client-controlled at its left end):
//   * Each trusted proxy APPENDS the address of its peer. With N trusted
//     proxies in front of the function, the client address is the N-th entry
//     from the RIGHT. Entries further left are attacker-supplied and ignored.
//   * N comes from OTP_TRUSTED_PROXY_HOPS (default 1, allowed 1..5). The real
//     value for the hosted runtime is NOT known yet: it must be measured on an
//     isolated deployment before go-live (see PHASE1B_REPORT.md, "IP limits").
//   * CF-Connecting-IP is used only when OTP_TRUST_CF_CONNECTING_IP=true.
//   * Anything missing/malformed => "unknown" network, which has its own
//     strict shared bucket (fail-safe, never fail-open).

import { hmacHex } from "./crypto.ts";

export interface ForwardingPolicy {
  trustedHops: number;
  trustCfConnectingIp: boolean;
}

export interface ClientNet {
  /** Digest of the host key (IPv4 /32, IPv6 /64). */
  ipHash: string;
  /** Digest of the network key (IPv4 /24, IPv6 /48). */
  netHash: string;
  /** false when no trustworthy address could be derived. */
  known: boolean;
  /** First 12 hex chars of ipHash — the only network value allowed in logs. */
  tag: string;
}

type Env = (name: string) => string | undefined;

export function forwardingPolicy(env: Env): ForwardingPolicy {
  const raw = (env("OTP_TRUSTED_PROXY_HOPS") ?? "1").trim();
  const n = /^\d$/.test(raw) ? Number(raw) : NaN;
  return {
    trustedHops: n >= 1 && n <= 5 ? n : 1,
    trustCfConnectingIp: env("OTP_TRUST_CF_CONNECTING_IP") === "true",
  };
}

const hex4 = (n: number) => n.toString(16).padStart(4, "0");

type Parsed = { v: 4; octets: number[] } | { v: 6; groups: number[] };

const V4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const V6_CHARS = /^[0-9a-fA-F:.]{2,45}$/;

function parseV6(input: string): number[] | null {
  if (!V6_CHARS.test(input)) return null;
  let s = input;
  const lastColon = s.lastIndexOf(":");
  if (lastColon < 0) return null;
  const last = s.slice(lastColon + 1);
  if (last.includes(".")) {
    // Embedded IPv4 tail (e.g. ::ffff:192.0.2.1) -> two hex groups.
    const m = V4_RE.exec(last);
    if (!m) return null;
    const o = m.slice(1).map(Number);
    s = s.slice(0, lastColon + 1) + hex4((o[0] << 8) | o[1]) + ":" + hex4((o[2] << 8) | o[3]);
  }
  if (s.split("::").length > 2) return null;
  const side = (x: string) => (x === "" ? [] : x.split(":"));
  let groups: string[];
  if (s.includes("::")) {
    const [l, r] = s.split("::");
    const left = side(l), right = side(r);
    const fill = 8 - left.length - right.length;
    if (fill < 1) return null;
    groups = [...left, ...Array<string>(fill).fill("0"), ...right];
  } else {
    groups = side(s);
  }
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

/** Strict parser: bare IPv4 / IPv6 (optionally [bracketed], optional port on IPv4). */
export function parseIp(input: string): Parsed | null {
  let s = input.trim();
  if (s.length === 0 || s.length > 64) return null;
  const v4port = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(s);
  if (v4port) s = v4port[1];
  const bracket = /^\[([^\]]+)\](?::\d{1,5})?$/.exec(s);
  if (bracket) s = bracket[1];
  const m4 = V4_RE.exec(s);
  if (m4) return { v: 4, octets: m4.slice(1).map(Number) };
  if (s.includes("%")) return null; // zone ids are never valid client addresses
  const g = parseV6(s);
  if (!g) return null;
  // IPv4-mapped (::ffff:a.b.c.d) is the IPv4 client.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    return { v: 4, octets: [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255] };
  }
  return { v: 6, groups: g };
}

/** Picks the client address according to the policy; null = unknown. */
export function clientAddress(headers: Headers, policy: ForwardingPolicy): Parsed | null {
  if (policy.trustCfConnectingIp) {
    const cf = headers.get("cf-connecting-ip");
    if (cf) return parseIp(cf);
  }
  const xff = headers.get("x-forwarded-for");
  if (!xff || xff.length > 2048) return null;
  const entries = xff.split(",").map((e) => e.trim()).filter((e) => e.length > 0);
  if (entries.length < policy.trustedHops) return null;
  return parseIp(entries[entries.length - policy.trustedHops]);
}

/** Host / network keys: IPv4 /32 + /24; IPv6 /64 + /48. */
export function networkKeys(ip: Parsed): { host: string; net: string } {
  if (ip.v === 4) {
    return { host: `4:${ip.octets.join(".")}`, net: `4:${ip.octets.slice(0, 3).join(".")}.0/24` };
  }
  return { host: `6:${ip.groups.slice(0, 4).map(hex4).join(":")}::/64`, net: `6:${ip.groups.slice(0, 3).map(hex4).join(":")}::/48` };
}

export async function clientNet(headers: Headers, policy: ForwardingPolicy, pepper: string): Promise<ClientNet> {
  const ip = clientAddress(headers, policy);
  const keys = ip ? networkKeys(ip) : { host: "unknown", net: "unknown" };
  const ipHash = await hmacHex(pepper, `net-v1|host|${keys.host}`);
  const netHash = await hmacHex(pepper, `net-v1|net|${keys.net}`);
  return { ipHash, netHash, known: ip !== null, tag: ipHash.slice(0, 12) };
}

const ZERO = "0".repeat(64);
/** Net context for a request; a placeholder when the pepper is unusable (flows then fail closed anyway). */
export async function netForRequest(headers: Headers, policy: ForwardingPolicy | undefined, pepper: string | undefined): Promise<ClientNet> {
  if (typeof pepper !== "string" || pepper.length < 32) return { ipHash: ZERO, netHash: ZERO, known: false, tag: ZERO.slice(0, 12) };
  return clientNet(headers, policy ?? { trustedHops: 1, trustCfConnectingIp: false }, pepper);
}

/** 12-hex privacy tag for a phone number (logs / security events only). */
export async function phoneTag(pepper: string, phone: string): Promise<string> {
  return (await hmacHex(pepper, `tag-v1|phone|${phone}`)).slice(0, 12);
}

/**
 * Deployment diagnostic (no addresses): how many XFF entries arrive and
 * whether CF-Connecting-IP is present. Used once on an isolated deployment to
 * measure OTP_TRUSTED_PROXY_HOPS; never returns or logs an address.
 */
export function describeForwarding(headers: Headers): { xffEntries: number; hasCfConnectingIp: boolean; hasXRealIp: boolean } {
  const xff = headers.get("x-forwarded-for") ?? "";
  return {
    xffEntries: xff.split(",").map((e) => e.trim()).filter(Boolean).length,
    hasCfConnectingIp: headers.has("cf-connecting-ip"),
    hasXRealIp: headers.has("x-real-ip"),
  };
}
