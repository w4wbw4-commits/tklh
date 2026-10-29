// REVIEW-ONLY candidate (not deployed, not imported by the app).
// Runtime-agnostic OTP core with injected dependencies so it is unit-testable
// without a database or SMS provider. Target: supabase/functions/_shared/otp.ts

export type Purpose = "signin" | "register" | "reset";
export const PURPOSES: Purpose[] = ["signin", "register", "reset"];

export const OTP_TTL_MS = 5 * 60_000;
export const RESEND_COOLDOWN_MS = 60_000;
export const MAX_SENDS_PER_HOUR = 3;
export const MAX_VERIFY_ATTEMPTS = 5;

export type SmsAccept = { accepted: true; messageId: string } | { accepted: false };

export interface Deps {
  now(): number;
  randomCode(): string; // 6 digits
  hash(phone: string, purpose: Purpose, code: string): Promise<string>;
  smsConfigured(): boolean;
  sendSms(phoneE164: string, body: string): Promise<SmsAccept>;
  recentSends(phone: string, purpose: Purpose, sinceMs: number): Promise<number[]>; // created_at ms list
  insertChallenge(row: { phone: string; purpose: Purpose; user_id: string | null; code_hash: string; expires_at: number }): Promise<string>;
  deleteChallenge(id: string): Promise<void>;
  /** Atomic: single UPDATE ... RETURNING via RPC consume_phone_otp. */
  consume(phone: string, purpose: Purpose, codeHash: string): Promise<{ ok: true; user_id: string | null } | { ok: false; reason: "invalid" | "locked" | "expired" }>;
  listUsersPage(page: number, perPage: number): Promise<{ id: string; email?: string | null; phone?: string | null }[]>;
  issueSessionTokenHash(email: string): Promise<string>; // admin.generateLink magiclink → hashed_token
}

export type Result = { status: number; body: Record<string, unknown> };

export const maskPhone = (p: string) => `***${p.slice(-2)}`;

export async function findUserByPhone(deps: Deps, phoneDigits: string, perPage = 1000) {
  const synthetic = `${phoneDigits}@phone.tekillah.app`;
  for (let page = 1; page < 1000; page++) {
    const users = await deps.listUsersPage(page, perPage);
    const hit = users.find((u) => u.email === synthetic || (u.phone ?? "").replace(/\D/g, "") === phoneDigits);
    if (hit) return hit;
    if (users.length < perPage) return null;
  }
  return null;
}

export async function requestCode(deps: Deps, phone: string, purpose: Purpose): Promise<Result> {
  if (!PURPOSES.includes(purpose)) return { status: 400, body: { error: "invalid_purpose" } };
  if (!deps.smsConfigured()) return { status: 503, body: { error: "sms_unavailable" } };

  const now = deps.now();
  const sends = await deps.recentSends(phone, purpose, now - 3_600_000);
  if (sends.length >= MAX_SENDS_PER_HOUR) return { status: 429, body: { error: "rate_limited" } };
  if (sends.some((t) => now - t < RESEND_COOLDOWN_MS)) return { status: 429, body: { error: "resend_cooldown" } };

  const user = await findUserByPhone(deps, phone);
  if (purpose === "reset" && !user) {
    // Do not reveal account existence; no SMS sent.
    return { status: 200, body: { ok: true } };
  }
  if (purpose === "register" && user) return { status: 200, body: { ok: true } };

  const code = deps.randomCode();
  const id = await deps.insertChallenge({
    phone, purpose, user_id: user?.id ?? null,
    code_hash: await deps.hash(phone, purpose, code),
    expires_at: now + OTP_TTL_MS,
  });
  const sent = await deps.sendSms(`+${phone}`, `رمز التحقق تِكلّه: ${code}`);
  if (!sent.accepted) {
    await deps.deleteChallenge(id);
    return { status: 503, body: { error: "sms_unavailable" } };
  }
  return { status: 200, body: { ok: true } };
}

/** Customer sign-in: verify → session token hash only. Never sets/returns a password. */
export async function verifySignin(deps: Deps, phone: string, code: string): Promise<Result> {
  if (!/^\d{6}$/.test(code)) return { status: 400, body: { error: "invalid_code" } };
  const r = await deps.consume(phone, "signin", await deps.hash(phone, "signin", code));
  if (!r.ok) return { status: r.reason === "locked" ? 429 : 400, body: { error: r.reason } };
  const user = await findUserByPhone(deps, phone);
  if (!user?.email) return { status: 404, body: { error: "no_account" } };
  if (r.user_id && r.user_id !== user.id) return { status: 400, body: { error: "invalid" } };
  return { status: 200, body: { ok: true, token_hash: await deps.issueSessionTokenHash(user.email) } };
}
