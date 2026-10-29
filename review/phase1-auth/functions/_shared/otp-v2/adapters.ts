// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/adapters.ts
// Maps the ports onto a supabase-js service-role client. Typed structurally so
// it compiles without importing supabase-js (the Deno entrypoints pass the real
// client). The generateLink / verifyOtp(token_hash) contract is a CANDIDATE that
// must be validated against the deployed auth version before application.

import { IDENTITY_MARKER, type AuthAdmin, type CreateUserResult, type OtpStore, type Profiles, type Purpose, type IssueOutcome, type VerifyOutcome } from "./ports.ts";

type RpcResult = { data: unknown; error: { code?: string } | null };
type AuthErr = { code?: string; status?: number } | null;

export interface ProfilesTable {
  from(table: "profiles"): {
    select(cols: string): { eq(col: string, v: string): { maybeSingle(): PromiseLike<{ data: { display_name: string | null; contact_email: string | null } | null; error: unknown }> } };
    upsert(row: Record<string, unknown>, opts: { onConflict: string }): PromiseLike<{ error: unknown }>;
  };
}

export interface ServiceClient extends ProfilesTable {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<RpcResult>;
  auth: {
    admin: {
      createUser(a: { email: string; password?: string; email_confirm: boolean; user_metadata: Record<string, unknown>; app_metadata?: Record<string, unknown> }): PromiseLike<{ data: { user: { id: string } | null }; error: AuthErr }>;
      generateLink(a: { type: "magiclink"; email: string }): PromiseLike<{ data: { properties?: { hashed_token?: string } | null } | null; error: AuthErr }>;
      updateUserById(id: string, a: { password: string }): PromiseLike<{ data: unknown; error: AuthErr }>;
    };
  };
}

export class StoreError extends Error {
  constructor(public readonly stage: string) { super(`store_${stage}`); }
}

const first = (data: unknown): Record<string, unknown> | null =>
  Array.isArray(data) ? ((data[0] as Record<string, unknown>) ?? null) : (data as Record<string, unknown> | null);

export function rpcStore(client: Pick<ServiceClient, "rpc">): OtpStore {
  const call = async (fn: string, args: Record<string, unknown>, stage: string) => {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new StoreError(stage);
    return data;
  };
  return {
    async issue(phone, purpose, salt, codeHash) {
      const row = first(await call("otp_v2_issue", { _phone: phone, _purpose: purpose, _salt: salt, _code_hash: codeHash }, "issue"));
      if (!row) throw new StoreError("issue");
      return {
        outcome: row.outcome as IssueOutcome,
        challengeId: (row.challenge_id as string | null) ?? null,
        retryAfterSeconds: Number(row.retry_after_seconds ?? 60),
      };
    },
    async markDelivery(id, status, providerRef) {
      return (await call("otp_v2_mark_delivery", { _challenge_id: id, _status: status, _provider_ref: providerRef }, "mark")) === true;
    },
    async salt(id, phone, purpose: Purpose) {
      const v = await call("otp_v2_salt", { _challenge_id: id, _phone: phone, _purpose: purpose }, "salt");
      return typeof v === "string" ? v : null;
    },
    async verify(id, phone, purpose, codeHash) {
      const row = first(await call("otp_v2_verify", { _challenge_id: id, _phone: phone, _purpose: purpose, _code_hash: codeHash }, "verify"));
      if (!row) throw new StoreError("verify");
      return {
        outcome: row.outcome as VerifyOutcome,
        accountId: (row.account_id as string | null) ?? null,
        attemptsRemaining: Number(row.attempts_remaining ?? 0),
      };
    },
    async accountForPhone(phone) {
      const v = await call("otp_v2_account_for_phone", { _phone: phone }, "account");
      return typeof v === "string" ? v : null;
    },
    async networkCheck(action, phone, net, phoneTag) {
      const row = first(await call("otp_v2_network_check", {
        _action: action, _phone: phone, _ip_hash: net.ipHash, _net_hash: net.netHash,
        _ip_known: net.known, _phone_tag: phoneTag,
      }, "network"));
      if (!row) throw new StoreError("network");
      return {
        allowed: row.allowed === true,
        scope: (row.scope as string | null) ?? null,
        retryAfterSeconds: Number(row.retry_after_seconds ?? 60),
      };
    },
    async securityEvent(event, ipTag, phoneTag) {
      try {
        await client.rpc("otp_v2_security_event", { _event: event, _ip_tag: ipTag, _phone_tag: phoneTag });
      } catch { /* logging must never break auth */ }
    },
  };
}

const EXISTS_CODES = new Set(["email_exists", "user_already_exists", "phone_exists"]);

export function supabaseAuthAdmin(client: Pick<ServiceClient, "auth">): AuthAdmin {
  return {
    async createPhoneUser(email, opts): Promise<CreateUserResult> {
      try {
        const { data, error } = await client.auth.admin.createUser({
          email,
          ...(opts.password ? { password: opts.password } : {}),
          email_confirm: true,
          user_metadata: { phone: opts.phone, display_name: opts.displayName },
          // app_metadata is writable only with the service role; otp_v2_account_for_phone
          // trusts post-cutoff identities only when this marker is present.
          app_metadata: { ...IDENTITY_MARKER },
        });
        if (error) {
          if (error.code && EXISTS_CODES.has(error.code)) return { kind: "exists" };
          if (error.code === "weak_password") return { kind: "weak_password" };
          return { kind: "error" };
        }
        return data.user ? { kind: "created", id: data.user.id } : { kind: "error" };
      } catch {
        return { kind: "error" };
      }
    },
    async sessionTokenHash(email) {
      try {
        const { data, error } = await client.auth.admin.generateLink({ type: "magiclink", email });
        const token = data?.properties?.hashed_token;
        return !error && typeof token === "string" && /^[A-Za-z0-9_-]{16,256}$/.test(token) ? token : null;
      } catch {
        return null;
      }
    },
    async setPassword(userId, password) {
      try {
        const { error } = await client.auth.admin.updateUserById(userId, { password });
        if (!error) return "ok";
        return error.code === "weak_password" ? "weak_password" : "error";
      } catch {
        return "error";
      }
    },
  };
}

export function supabaseProfiles(client: Pick<ServiceClient, "from">): Profiles {
  return {
    async get(userId) {
      const { data, error } = await client.from("profiles").select("display_name, contact_email").eq("user_id", userId).maybeSingle();
      if (error || !data) return null;
      return { displayName: data.display_name, contactEmail: data.contact_email };
    },
    async save(userId, f) {
      const { error } = await client.from("profiles").upsert({
        user_id: userId,
        phone: f.phone,
        ...(f.displayName ? { display_name: f.displayName } : {}),
        ...(f.contactEmail ? { contact_email: f.contactEmail } : {}),
      }, { onConflict: "user_id" });
      return !error;
    },
  };
}
