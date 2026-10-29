// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/http.ts
// Runtime-neutral (Web Fetch API only) so it runs under Deno and Vitest.

export const MAX_BODY_BYTES = 2048;

const ALLOWED_ORIGINS: RegExp[] = [
  /^https:\/\/(www\.|partner\.|admin\.)?tklh\.sa$/,
  /^https:\/\/tklh\.lovable\.app$/,
  /^https:\/\/id-preview--d978ea61-fed9-4b34-bbe9-757c7793d22b\.lovable\.app$/,
  /^https:\/\/d978ea61-fed9-4b34-bbe9-757c7793d22b\.lovableproject\.com$/,
  /^http:\/\/localhost:8080$/,
];

export const isAllowedOrigin = (origin: string | null): origin is string =>
  !!origin && ALLOWED_ORIGINS.some((re) => re.test(origin));

export const responseHeaders = (origin: string | null): Record<string, string> => {
  const h: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Pragma: "no-cache",
    Expires: "0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin",
  };
  if (isAllowedOrigin(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "authorization, x-client-info, apikey, content-type";
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
};

export const jsonResponse = (body: Record<string, unknown>, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: responseHeaders(origin) });

export const preflight = (origin: string | null) =>
  new Response(null, { status: isAllowedOrigin(origin) ? 204 : 403, headers: responseHeaders(origin) });

export class RequestError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(code);
  }
}

/** Reads a small JSON object body. Rejects non-POST, wrong type, oversize, non-object. */
export async function readJsonObject(req: Request, maxBytes = MAX_BODY_BYTES): Promise<Record<string, unknown>> {
  if (req.method !== "POST") throw new RequestError(405, "method_not_allowed");
  const type = req.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(type)) throw new RequestError(415, "unsupported_media_type");
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw new RequestError(413, "payload_too_large");

  const reader = req.body?.getReader();
  if (!reader) throw new RequestError(400, "invalid_body");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new RequestError(413, "payload_too_large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new RequestError(400, "invalid_body");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new RequestError(400, "invalid_body");
  }
  return parsed as Record<string, unknown>;
}

/** Rejects unknown keys; returns the object typed as only the allowed keys. */
export function onlyKeys<K extends string>(obj: Record<string, unknown>, allowed: readonly K[]): Partial<Record<K, unknown>> {
  for (const key of Object.keys(obj)) {
    if (!(allowed as readonly string[]).includes(key)) throw new RequestError(400, "unexpected_field");
  }
  return obj as Partial<Record<K, unknown>>;
}

// ---- validators ------------------------------------------------------------
const PHONE_RE = /^\+9665\d{8}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CODE_RE = /^\d{6}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,63}$/;
// deno-lint-ignore no-control-regex
// eslint-disable-next-line no-control-regex -- intentional: reject control/bidi characters
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/;

export const reqPhone = (v: unknown): string => {
  if (typeof v !== "string" || !PHONE_RE.test(v)) throw new RequestError(400, "invalid_phone");
  return v;
};
export const reqUuid = (v: unknown): string => {
  if (typeof v !== "string" || !UUID_RE.test(v)) throw new RequestError(400, "invalid_challenge");
  return v;
};
export const reqCode = (v: unknown): string => {
  if (typeof v !== "string" || !CODE_RE.test(v)) throw new RequestError(400, "invalid_code");
  return v;
};
/** Same rule the partner UI enforces: 8–72 chars, a letter and a digit. */
export const reqPassword = (v: unknown): string => {
  if (typeof v !== "string" || v.length < 8 || v.length > 72 ||
      !/[A-Za-z\u0600-\u06FF]/.test(v) || !/\d/.test(v) || CONTROL_RE.test(v)) {
    throw new RequestError(400, "weak_password");
  }
  return v;
};
export const optName = (v: unknown): string | null => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new RequestError(400, "invalid_name");
  const s = v.trim();
  if (s.length < 2 || s.length > 120 || CONTROL_RE.test(s)) throw new RequestError(400, "invalid_name");
  return s;
};
export const optEmail = (v: unknown): string | null => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new RequestError(400, "invalid_email");
  const s = v.trim().toLowerCase();
  if (s.length > 254 || !EMAIL_RE.test(s) || CONTROL_RE.test(s)) throw new RequestError(400, "invalid_email");
  return s;
};

// ---- logging -----------------------------------------------------------------
export const maskPhone = (p: string) => (p.length > 4 ? `+***${p.slice(-2)}` : "***");

type LogValue = string | number | boolean | null;
/**
 * Structured log with an explicit allow-list of fields. Never pass codes,
 * hashes, salts, token hashes, passwords, raw errors or full phone numbers.
 */
export function safeLog(fn: string, event: string, fields: { phone?: string; status?: number; outcome?: string; reason?: string; ipTag?: string } = {}) {
  const out: Record<string, LogValue> = { fn, event };
  if (fields.phone) out.phone = maskPhone(fields.phone);
  // Only a 12-hex HMAC tag of the network — never an address.
  if (fields.ipTag && /^[0-9a-f]{12}$/.test(fields.ipTag)) out.ip = fields.ipTag;
  if (fields.status !== undefined) out.status = fields.status;
  if (fields.outcome) out.outcome = String(fields.outcome).slice(0, 40);
  if (fields.reason) out.reason = String(fields.reason).slice(0, 40);
  console.log(JSON.stringify(out));
}
