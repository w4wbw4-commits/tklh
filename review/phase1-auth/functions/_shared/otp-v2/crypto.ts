// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/crypto.ts

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Uniform 6-digit code via rejection sampling (no modulo bias). */
type Fill = (buf: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;
const fillRandom: Fill = (b) => { crypto.getRandomValues(b); return b; };

export function generateCode(random: Fill = fillRandom): string {
  const limit = 4_294_967_296 - (4_294_967_296 % 1_000_000);
  for (;;) {
    const buf = random(new Uint8Array(4));
    const n = ((buf[0] << 24) >>> 0) + (buf[1] << 16) + (buf[2] << 8) + buf[3];
    if (n < limit) return String(n % 1_000_000).padStart(6, "0");
  }
}

/** Per-challenge random salt: 16 bytes, lowercase hex (32 chars). */
export const generateSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));

export const MIN_PEPPER_LENGTH = 32;

/**
 * HMAC-SHA256(pepper, "v2|salt|purpose|phone|code") as lowercase hex.
 * The pepper is a server secret (OTP_PEPPER); a database dump alone cannot
 * brute-force the 10^6 code space.
 */
export async function hashCode(pepper: string, salt: string, purpose: string, phone: string, code: string): Promise<string> {
  return hmacHex(pepper, `v2|${salt}|${purpose}|${phone}|${code}`);
}

/**
 * HMAC-SHA256(pepper, message) as lowercase hex. Callers MUST domain-separate
 * the message with a fixed prefix ("v2|", "net-v1|", "tag-v1|") so one value
 * can never be replayed as another.
 */
export async function hmacHex(pepper: string, message: string): Promise<string> {
  if (pepper.length < MIN_PEPPER_LENGTH) throw new Error("pepper_too_short");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return hex(new Uint8Array(mac));
}
