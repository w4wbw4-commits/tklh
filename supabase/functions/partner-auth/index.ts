// ---------------------------------------------------------------------------
// Partner authentication — phone + password.
//
//   action = "send-code"      issue a verification code for a phone number
//                             (purpose: "register" | "reset")
//   action = "register"       verify code, create the auth account with the
//                             password the partner chose (NO vendor role yet —
//                             the role is granted only by admin approval)
//   action = "reset-password" verify code, set a new password on an existing
//                             account
//
// The code is stored hashed in `phone_otp_challenges` (single use, 5 min TTL,
// rate limited). Delivery goes through _shared/sms.ts, which has NO provider
// connected: the response then says delivered:false so the UI can be honest,
// and the code is returned only while PHONE_OTP_DEV_ECHO is not "false".
// ---------------------------------------------------------------------------
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { sendSms, smsConfigured } from "../_shared/sms.ts";
import { z } from "npm:zod@4.6.6";
import { withCors } from "../_shared/cors.ts";
import { findUserByEmail, logAudit, maskPhone } from "../_shared/audit.ts";

const BodySchema = z.object({
  action: z.enum(["send-code", "register", "reset-password"]),
  phone: z.string().max(20),
  code: z.string().max(12).optional(),
  challengeId: z.string().uuid().optional(),
  password: z.string().max(200).optional(),
  purpose: z.string().max(20).optional(),
});

// CORS headers are stamped on every response by `withCors`.
const corsHeaders: Record<string, string> = {};

const EMAIL_DOMAIN = "@phone.tekillah.app";
const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const SEND_LIMIT_PER_HOUR = 5;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const sha256 = async (value: string) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

const randomDigits = (length: number) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => String(b % 10)).join("");
};

const phoneToEmail = (phone: string) => `${phone.replace(/\D+/g, "")}${EMAIL_DOMAIN}`;

/** Same rule the UI enforces (src/lib/security/password.ts): 10–72 chars with a lowercase letter, an uppercase letter and a digit. */
const passwordOk = (value: unknown): value is string =>
  typeof value === "string" && value.length >= 10 && value.length <= 72 &&
  /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);

Deno.serve(withCors(async (req) => {
  if (req.method !== "POST") return json({ error: "unknown_action" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseUrl || !serviceRoleKey) throw new Error("Missing backend configuration");

    const raw = await req.json().catch(() => null);
    if (!raw?.action || !raw?.phone) return json({ error: "missing_fields" }, 400);
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      return json({ error: field === "action" ? "unknown_action" : field === "phone" ? "invalid_phone" : field === "password" ? "weak_password" : "invalid_code" }, 400);
    }
    const body = parsed.data;
    const phone = String(body.phone);
    if (!/^\+9665\d{8}$/.test(phone)) return json({ error: "invalid_phone" }, 400);

    const email = phoneToEmail(phone);
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const findUser = () => findUserByEmail(admin, email);

    // ------------------------------------------------------------ send-code --
    if (body.action === "send-code") {
      const purpose = body.purpose === "reset" ? "reset" : "register";
      // Whether the phone already has an account is NOT revealed here: every
      // valid number gets the same answer, and the account check happens only
      // after the code proves the caller owns the phone.
      void purpose;

      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await admin
        .from("phone_otp_challenges")
        .select("id", { count: "exact", head: true })
        .eq("phone", phone)
        .gte("created_at", since);
      if ((count ?? 0) >= SEND_LIMIT_PER_HOUR) {
        await logAudit(admin, req, { event_type: "blocked_request", severity: "warn", subject: maskPhone(phone), details: { reason: "code_send_limit", flow: "partner" } });
        return json({ error: "rate_limited" }, 429);
      }

      const code = randomDigits(6);
      const { data: created, error } = await admin.from("phone_otp_challenges").insert({
        phone,
        code_hash: await sha256(code),
        expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
      }).select("id").single();
      if (error) throw error;

      const delivery = await sendSms(phone, `رمز تِكله: ${code}`);
      const echo = Deno.env.get("PHONE_OTP_DEV_ECHO") === "true";
      return json({
        ok: true,
        challengeId: created.id,
        delivered: delivery.delivered,
        smsConfigured: smsConfigured(),
        ...(delivery.delivered || !echo ? {} : { devCode: code }),
      });
    }

    // ------------------------------------------- register / reset-password ---
    if (body.action !== "register" && body.action !== "reset-password") {
      return json({ error: "unknown_action" }, 400);
    }
    if (!body.code || !/^\d{6}$/.test(String(body.code))) return json({ error: "invalid_code" }, 400);
    if (!passwordOk(body.password)) return json({ error: "weak_password" }, 400);

    // Only the browser that requested the code holds its reference, so nobody
    // else can spend (and exhaust) this phone's attempts.
    if (!body.challengeId) return json({ error: "invalid_code" }, 400);

    const { data: challenges, error: loadError } = await admin
      .from("phone_otp_challenges")
      .select("id, code_hash, attempts, expires_at")
      .eq("id", body.challengeId)
      .eq("phone", phone)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    if (loadError) throw loadError;

    const challenge = challenges?.[0];
    if (!challenge) return json({ error: "invalid_code" }, 400);
    if (new Date(challenge.expires_at).getTime() < Date.now()) {
      await admin.from("phone_otp_challenges")
        .update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id);
      return json({ error: "code_expired" }, 400);
    }
    if ((challenge.attempts ?? 0) >= MAX_VERIFY_ATTEMPTS) {
      await admin.from("phone_otp_challenges")
        .update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id);
      await logAudit(admin, req, { event_type: "blocked_request", severity: "alert", subject: maskPhone(phone), details: { reason: "too_many_wrong_codes", flow: "partner" } });
      return json({ error: "rate_limited" }, 429);
    }
    if ((await sha256(String(body.code))) !== challenge.code_hash) {
      await admin.from("phone_otp_challenges")
        .update({ attempts: (challenge.attempts ?? 0) + 1 }).eq("id", challenge.id);
      await logAudit(admin, req, { event_type: "login_failed", severity: "warn", subject: maskPhone(phone), details: { reason: "wrong_code", flow: "partner", action: body.action } });
      return json({ error: "invalid_code" }, 400);
    }
    // The challenge is consumed only after the account operation succeeds, so a
    // rejected password does not force the partner to request a new code.
    const consumeChallenge = () =>
      admin.from("phone_otp_challenges")
        .update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id);

    const user = await findUser();

    if (body.action === "register") {
      if (user) return json({ error: "phone_exists" }, 409);
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password: body.password,
        email_confirm: true,
        user_metadata: { phone, display_name: phone },
      });
      if (createError) {
        if ((createError as { code?: string }).code === "weak_password") {
          return json({ error: "pwned_password" }, 400);
        }
        throw createError;
      }
      const newUser = created.user;
      if (!newUser) throw new Error("Unable to create account");
      await admin.from("profiles").upsert(
        { user_id: newUser.id, phone, display_name: phone },
        { onConflict: "user_id" },
      );
      await consumeChallenge();
      await logAudit(admin, req, { event_type: "account_created", actor_id: newUser.id, subject: maskPhone(phone), details: { flow: "partner" } });
      // Deliberately NO vendor role here — approval grants it.
      return json({ ok: true, userId: newUser.id, email });
    }

    if (!user) return json({ error: "no_account" }, 404);
    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      password: body.password,
      ...(user.email_confirmed_at ? {} : { email_confirm: true }),
    });
    if (updateError) {
      if ((updateError as { code?: string }).code === "weak_password") {
        return json({ error: "pwned_password" }, 400);
      }
      throw updateError;
    }
    await consumeChallenge();
    await logAudit(admin, req, { event_type: "password_changed", severity: "warn", actor_id: user.id, subject: maskPhone(phone), details: { flow: "partner", via: "code_reset" } });
    return json({ ok: true, userId: user.id, email });
  } catch (error) {
    console.error("partner-auth failed:", error instanceof Error ? error.message : "error");
    return json({ error: "unexpected_error" }, 500);
  }
}));
