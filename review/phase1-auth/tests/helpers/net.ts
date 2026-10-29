// Test helper: a fresh, random client-network context (as produced by net.ts
// in production) so tests that are not about IP limits never share a bucket.
import { randomBytes } from "node:crypto";
import type { ClientNet } from "../../functions/_shared/otp-v2/net.ts";

export function testNet(over: Partial<ClientNet> = {}): ClientNet {
  const ipHash = randomBytes(32).toString("hex");
  return { ipHash, netHash: randomBytes(32).toString("hex"), known: true, tag: ipHash.slice(0, 12), ...over };
}

/** Same host, different /24 neighbours share netHash; build them explicitly. */
export function sameNetwork(netHash: string): ClientNet {
  return testNet({ netHash });
}
